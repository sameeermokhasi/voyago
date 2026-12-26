"""
Auth Router — Passwordless Phone + 4-Digit OTP authentication (zero email/Gmail, zero passwords).

Security controls for 4-digit OTPs:
- CSPRNG secrets.randbelow(10000) formatted as 4 digits
- Salted + server-peppered SHA-256 hash stored in Redis/KV (never plaintext in DB)
- 5-minute TTL
- Max 3 wrong guesses, then OTP is invalidated immediately
- 60s send cooldown per phone + 5 sends/15 min per phone + 10 sends/15 min per IP
- Short-lived 15-min access JWT (sub = user.id) + rotating hashed refresh tokens
- No admin self-registration (role field rejected strictly)
"""
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.auth import (
    create_access_token,
    create_refresh_token,
    generate_secure_otp,
    get_current_active_user,
    hash_otp,
    hash_refresh_token,
    revoke_all_tokens,
    store_refresh_token,
    verify_otp_hash,
)
from app.database import get_db
from app.models import DriverProfile, LoyaltyPoints, RefreshToken, User, UserRole
from app.redis_client import get_kv, store_ws_ticket
from app.schemas import (
    DriverRegisterRequest,
    OTPVerify,
    RiderRegisterRequest,
    SendOTPRequest,
    SendOTPResponse,
    Token,
    UserResponse,
    WSTicketResponse,
)
from app.services.sms_service import send_sms_otp
from app.utils import normalize_phone

router = APIRouter()

OTP_LENGTH = 4
OTP_EXPIRY_SECONDS = 300       # 5 min
OTP_COOLDOWN_SECONDS = 60      # 60s resend cooldown
OTP_MAX_ATTEMPTS = 3           # Invalidate OTP after 3 wrong guesses
OTP_PHONE_WINDOW_MAX = 5       # Max 5 OTP sends per phone per 15 min
OTP_IP_WINDOW_MAX = 10         # Max 10 OTP sends per IP per 15 min
OTP_WINDOW_SECONDS = 900       # 15 min
WS_TICKET_TTL = 60

OTP_HASH_PREFIX = "phone_otp_hash"
OTP_SALT_PREFIX = "phone_otp_salt"
OTP_ATTEMPTS_PREFIX = "phone_otp_attempts"
OTP_COOLDOWN_PREFIX = "phone_otp_cd"
OTP_PHONE_COUNT_PREFIX = "phone_otp_cnt"
OTP_IP_COUNT_PREFIX = "ip_otp_cnt"


class RefreshRequest(BaseModel):
    refresh_token: str
    device_id: Optional[str] = None


def _safe_phone(raw_phone: str) -> str:
    try:
        return normalize_phone(raw_phone)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


def _find_user_by_phone(db: Session, normalized_phone: str) -> Optional[User]:
    """Match exact +91XXXXXXXXXX first, then legacy 10-digit / 91XXXXXXXXXX rows."""
    exact = db.query(User).filter(User.phone == normalized_phone).first()
    if exact:
        return exact
    digits = normalized_phone.replace("+91", "")
    return db.query(User).filter(User.phone.in_([digits, f"91{digits}"])).first()


def _issue_tokens(db: Session, user: User) -> dict:
    role_val = user.role.value if hasattr(user.role, "value") else str(user.role)
    access_token = create_access_token({"sub": str(user.id), "role": role_val})
    raw_refresh = create_refresh_token()
    store_refresh_token(db, user.id, raw_refresh)
    # Validate serialization early inside try/except so errors keep CORS headers
    user_out = UserResponse.model_validate(user)
    return {
        "access_token": access_token,
        "refresh_token": raw_refresh,
        "token_type": "bearer",
        "user": user_out,
    }


def _bump_window_counter(kv, key: str, limit: int, label: str):
    current = int(kv.get(key) or 0)
    if current >= limit:
        ttl = kv.ttl(key)
        raise HTTPException(
            status_code=429,
            detail=f"Too many OTP requests ({label}). Try again in {max(ttl, 1)} seconds.",
        )
    pipe = kv.pipeline()
    pipe.incr(key)
    pipe.expire(key, OTP_WINDOW_SECONDS)
    pipe.execute()


def _verify_and_consume_otp(kv, phone: str, entered_otp: str):
    attempts_key = f"{OTP_ATTEMPTS_PREFIX}:{phone}"
    hash_key = f"{OTP_HASH_PREFIX}:{phone}"
    salt_key = f"{OTP_SALT_PREFIX}:{phone}"

    attempts = int(kv.get(attempts_key) or 0)
    if attempts >= OTP_MAX_ATTEMPTS:
        kv.delete(hash_key)
        kv.delete(salt_key)
        raise HTTPException(
            status_code=429,
            detail="Too many invalid attempts. Please request a new 4-digit OTP.",
        )

    stored_hash = kv.get(hash_key)
    salt = kv.get(salt_key)
    if not stored_hash or not salt:
        raise HTTPException(
            status_code=400,
            detail="OTP expired or not requested. Tap Send OTP to get a fresh 4-digit code.",
        )

    if not verify_otp_hash(entered_otp, stored_hash, salt):
        new_attempts = attempts + 1
        kv.incr(attempts_key)
        kv.expire(attempts_key, OTP_EXPIRY_SECONDS)
        if new_attempts >= OTP_MAX_ATTEMPTS:
            kv.delete(hash_key)
            kv.delete(salt_key)
            raise HTTPException(
                status_code=429,
                detail="Too many wrong guesses — OTP invalidated. Request a new 4-digit OTP.",
            )
        remaining = OTP_MAX_ATTEMPTS - new_attempts
        raise HTTPException(
            status_code=400,
            detail=f"Incorrect OTP. {remaining} attempt(s) left.",
        )

    kv.delete(hash_key)
    kv.delete(salt_key)
    kv.delete(attempts_key)


@router.post("/send-otp", response_model=SendOTPResponse)
def send_otp(data: SendOTPRequest, request: Request, db: Session = Depends(get_db)):
    """Send a 4-digit OTP to an Indian mobile number for login or registration."""
    phone = _safe_phone(data.phone)
    existing = _find_user_by_phone(db, phone)

    if data.purpose == "login":
        if not existing:
            raise HTTPException(
                status_code=404,
                detail="No account found with this phone number. Please sign up first.",
            )
        if not existing.is_active:
            raise HTTPException(status_code=403, detail="Account disabled")
    else:
        if existing:
            raise HTTPException(
                status_code=400,
                detail="Phone number already registered. Please sign in instead.",
            )

    kv = get_kv()
    cooldown_key = f"{OTP_COOLDOWN_PREFIX}:{phone}"
    if kv.get(cooldown_key):
        ttl = kv.ttl(cooldown_key)
        raise HTTPException(
            status_code=429,
            detail=f"Please wait {max(ttl, 1)}s before requesting another OTP.",
        )

    client_ip = request.client.host if request.client else "unknown"
    _bump_window_counter(kv, f"{OTP_IP_COUNT_PREFIX}:{client_ip}", OTP_IP_WINDOW_MAX, "IP limit")
    _bump_window_counter(kv, f"{OTP_PHONE_COUNT_PREFIX}:{phone}", OTP_PHONE_WINDOW_MAX, "phone limit")

    otp = generate_secure_otp(OTP_LENGTH)
    salt = uuid.uuid4().hex
    sms_result = send_sms_otp(phone, otp)

    kv.setex(f"{OTP_HASH_PREFIX}:{phone}", OTP_EXPIRY_SECONDS, hash_otp(otp, salt))
    kv.setex(f"{OTP_SALT_PREFIX}:{phone}", OTP_EXPIRY_SECONDS, salt)
    kv.delete(f"{OTP_ATTEMPTS_PREFIX}:{phone}")
    kv.setex(cooldown_key, OTP_COOLDOWN_SECONDS, "1")

    demo_mode = bool(sms_result.get("demo_mode"))
    return {
        "message": (
            "Demo OTP generated (SMS provider not configured yet)"
            if demo_mode
            else "4-digit OTP sent to your phone"
        ),
        "phone": phone,
        "expires_in": OTP_EXPIRY_SECONDS,
        "cooldown": OTP_COOLDOWN_SECONDS,
        "demo_mode": demo_mode,
        "demo_otp": otp if demo_mode else None,
    }


@router.post("/verify-otp", response_model=Token)
def verify_otp_login(verify_data: OTPVerify, db: Session = Depends(get_db)):
    """Verify 4-digit OTP and sign in existing Rider, Driver, or Admin."""
    phone = _safe_phone(verify_data.phone)
    user = _find_user_by_phone(db, phone)
    if not user:
        raise HTTPException(status_code=404, detail="No account found with this phone number")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account disabled")

    kv = get_kv()
    _verify_and_consume_otp(kv, phone, verify_data.otp)

    try:
        needs_update = False
        if not user.is_verified:
            user.is_verified = True
            needs_update = True
        if user.phone != phone:
            conflict = db.query(User).filter(User.phone == phone, User.id != user.id).first()
            if not conflict:
                user.phone = phone
                needs_update = True
        if needs_update:
            db.commit()
            db.refresh(user)
        return _issue_tokens(db, user)
    except HTTPException:
        raise
    except Exception as exc:
        db.rollback()
        print(f"--- VERIFY_OTP ERROR: {type(exc).__name__}: {exc} ---", flush=True)
        raise HTTPException(
            status_code=500,
            detail=f"Login failed during token setup ({type(exc).__name__}). Please try again.",
        )


@router.post("/register", response_model=Token, status_code=status.HTTP_201_CREATED)
def register_rider(rider_data: RiderRegisterRequest, db: Session = Depends(get_db)):
    """Complete Rider signup with full name, age, phone number & verified 4-digit OTP."""
    phone = _safe_phone(rider_data.phone)
    if _find_user_by_phone(db, phone):
        raise HTTPException(status_code=400, detail="Phone number already registered")

    _verify_and_consume_otp(get_kv(), phone, rider_data.otp)

    new_user = User(
        name=rider_data.name.strip(),
        age=rider_data.age,
        phone=phone,
        email=None,
        password=None,
        role=UserRole.RIDER,
        is_active=True,
        is_verified=True,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    db.add(LoyaltyPoints(user_id=new_user.id))
    db.commit()

    return _issue_tokens(db, new_user)


@router.post("/driver/register", response_model=Token, status_code=status.HTTP_201_CREATED)
def register_driver(driver_data: DriverRegisterRequest, db: Session = Depends(get_db)):
    """Complete Driver signup with vehicle details, license, name, phone & verified 4-digit OTP."""
    phone = _safe_phone(driver_data.phone)
    license_num = driver_data.license_number.strip().upper()
    plate_num = driver_data.vehicle_plate.strip().upper()

    if _find_user_by_phone(db, phone):
        raise HTTPException(status_code=400, detail="Phone number already registered")
    if db.query(DriverProfile).filter(DriverProfile.license_number == license_num).first():
        raise HTTPException(status_code=400, detail="License number already registered")

    # Verify OTP only after uniqueness checks pass so a typo does not burn the OTP
    _verify_and_consume_otp(get_kv(), phone, driver_data.otp)

    new_user = User(
        name=driver_data.name.strip(),
        phone=phone,
        email=None,
        password=None,
        role=UserRole.DRIVER,
        is_active=True,
        is_verified=True,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    db.add(
        DriverProfile(
            user_id=new_user.id,
            license_number=license_num,
            vehicle_type=driver_data.vehicle_type,
            vehicle_model=driver_data.vehicle_model or None,
            vehicle_plate=plate_num,
            vehicle_color=driver_data.vehicle_color or None,
            city=driver_data.city.strip(),
            is_available=False,
        )
    )
    db.commit()
    db.refresh(new_user)

    return _issue_tokens(db, new_user)


@router.post("/refresh", response_model=Token)
def refresh_access_token(body: RefreshRequest, db: Session = Depends(get_db)):
    old_hash = hash_refresh_token(body.refresh_token)
    rt = (
        db.query(RefreshToken)
        .filter(
            RefreshToken.token_hash == old_hash,
            RefreshToken.revoked == False,
        )
        .first()
    )
    if not rt:
        raise HTTPException(status_code=401, detail="Invalid refresh token")

    exp = rt.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Refresh token expired")

    rt.revoked = True
    db.commit()

    user = db.query(User).filter(User.id == rt.user_id).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="Account inactive or not found")

    new_raw = create_refresh_token()
    store_refresh_token(db, rt.user_id, new_raw, body.device_id)
    access_token = create_access_token({"sub": str(user.id), "role": user.role.value})
    return {
        "access_token": access_token,
        "refresh_token": new_raw,
        "token_type": "bearer",
        "user": user,
    }


@router.post("/logout", status_code=204)
def logout(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    revoke_all_tokens(db, current_user.id)


@router.post("/ws-ticket", response_model=WSTicketResponse)
def generate_ws_ticket(current_user: User = Depends(get_current_active_user)):
    """Single-use 60s ticket for WS handshake; never expose raw JWT in URL."""
    ticket = uuid.uuid4().hex
    store_ws_ticket(ticket, current_user.id, WS_TICKET_TTL)
    return {"ticket": ticket, "expires_in": WS_TICKET_TTL}
