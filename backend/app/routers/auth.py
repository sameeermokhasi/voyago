"""
Auth Router — secure implementation.
Fixes:
- No self-registration as admin (403)
- Brute-force lockout via KV store (Redis in prod, memory fallback in DEBUG only)
- 15-min access tokens + rotating refresh tokens
- Hashed OTPs with 5-min expiry, 60s send cooldown, 3 max attempts
- Single-use 60s WebSocket tickets
- Clean RefreshRequest (removed duplicate class)
"""
import uuid
import smtplib
from datetime import datetime, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.auth import (
    create_access_token,
    create_refresh_token,
    generate_secure_otp,
    get_current_active_user,
    get_password_hash,
    hash_otp,
    hash_refresh_token,
    revoke_all_tokens,
    store_refresh_token,
    verify_otp_hash,
    verify_password,
)
from app.config import settings
from app.database import get_db
from app.models import DriverProfile, LoyaltyPoints, RefreshToken, User, UserRole
from app.redis_client import get_kv, store_ws_ticket
from app.schemas import (
    DriverProfileCreate,
    EmailOTP,
    OTPVerify,
    Token,
    UserCreate,
    VerifyEmailOTP,
    WSTicketResponse,
)

router = APIRouter()

MAX_LOGIN_ATTEMPTS = 5
LOCKOUT_SECONDS = 900  # 15 min
OTP_SALT_PREFIX = "otp_salt"
OTP_HASH_PREFIX = "otp_hash"
OTP_ATTEMPTS_PREFIX = "otp_attempts"
OTP_EXPIRY_SECONDS = 300  # 5 min
OTP_MAX_ATTEMPTS = 3
WS_TICKET_TTL = 60  # seconds


class RefreshRequest(BaseModel):
    refresh_token: str
    device_id: Optional[str] = None


def _check_lockout(kv, key: str):
    attempts = kv.get(key)
    if attempts and int(attempts) >= MAX_LOGIN_ATTEMPTS:
        ttl = kv.ttl(key)
        raise HTTPException(
            status_code=429,
            detail=f"Too many attempts. Try again in {max(ttl, 1)} seconds.",
        )


def _record_failed(kv, key: str):
    pipe = kv.pipeline()
    pipe.incr(key)
    pipe.expire(key, LOCKOUT_SECONDS)
    pipe.execute()


def _clear_lockout(kv, key: str):
    kv.delete(key)


@router.post("/register", response_model=Token, status_code=status.HTTP_201_CREATED)
async def register(user_data: UserCreate, db: Session = Depends(get_db)):
    if user_data.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot self-register as admin",
        )

    email = user_data.email.lower().strip()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    new_user = User(
        name=user_data.name.strip(),
        email=email,
        phone=user_data.phone,
        password=get_password_hash(user_data.password),
        role=user_data.role,
        is_active=True,
        is_verified=False,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    if new_user.role == UserRole.RIDER:
        db.add(LoyaltyPoints(user_id=new_user.id))
        db.commit()

    if new_user.role == UserRole.DRIVER:
        db.add(
            DriverProfile(
                user_id=new_user.id,
                license_number=f"LIC{new_user.id:06d}",
                is_available=False,
            )
        )
        db.commit()

    access_token = create_access_token({"sub": new_user.email})
    raw_refresh = create_refresh_token()
    store_refresh_token(db, new_user.id, raw_refresh)
    return {
        "access_token": access_token,
        "refresh_token": raw_refresh,
        "token_type": "bearer",
        "user": new_user,
    }


@router.post("/login", response_model=Token)
async def login(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    kv = get_kv()
    email = form_data.username.lower().strip()
    lock_key = f"login_fail:{email}"
    _check_lockout(kv, lock_key)

    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(form_data.password, user.password):
        _record_failed(kv, lock_key)
        raise HTTPException(
            status_code=401,
            detail="Invalid credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account disabled")

    _clear_lockout(kv, lock_key)
    access_token = create_access_token({"sub": user.email})
    raw_refresh = create_refresh_token()
    store_refresh_token(db, user.id, raw_refresh)
    return {
        "access_token": access_token,
        "refresh_token": raw_refresh,
        "token_type": "bearer",
        "user": user,
    }


@router.post("/refresh", response_model=Token)
async def refresh_access_token(body: RefreshRequest, db: Session = Depends(get_db)):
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
    access_token = create_access_token({"sub": user.email})
    return {
        "access_token": access_token,
        "refresh_token": new_raw,
        "token_type": "bearer",
        "user": user,
    }


@router.post("/logout", status_code=204)
async def logout(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    revoke_all_tokens(db, current_user.id)


@router.post("/driver/register", response_model=Token, status_code=status.HTTP_201_CREATED)
async def register_driver(
    user_data: UserCreate,
    driver_data: DriverProfileCreate,
    db: Session = Depends(get_db),
):
    email = user_data.email.lower().strip()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    if (
        db.query(DriverProfile)
        .filter(DriverProfile.license_number == driver_data.license_number)
        .first()
    ):
        raise HTTPException(status_code=400, detail="License number already registered")

    new_user = User(
        name=user_data.name.strip(),
        email=email,
        phone=user_data.phone,
        password=get_password_hash(user_data.password),
        role=UserRole.DRIVER,
        is_active=True,
        is_verified=False,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    db.add(
        DriverProfile(
            user_id=new_user.id,
            license_number=driver_data.license_number,
            vehicle_type=driver_data.vehicle_type,
            vehicle_model=driver_data.vehicle_model,
            vehicle_plate=driver_data.vehicle_plate,
            vehicle_color=driver_data.vehicle_color,
            city=driver_data.city,
            is_available=False,
        )
    )
    db.commit()

    access_token = create_access_token({"sub": new_user.email})
    raw_refresh = create_refresh_token()
    store_refresh_token(db, new_user.id, raw_refresh)
    return {
        "access_token": access_token,
        "refresh_token": raw_refresh,
        "token_type": "bearer",
        "user": new_user,
    }


def _verify_and_consume_otp(kv, email: str, entered_otp: str):
    attempts_key = f"{OTP_ATTEMPTS_PREFIX}:{email}"
    attempts = int(kv.get(attempts_key) or 0)
    if attempts >= OTP_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=429,
            detail="Too many invalid attempts. Request a new OTP.",
        )

    stored_hash = kv.get(f"{OTP_HASH_PREFIX}:{email}")
    salt = kv.get(f"{OTP_SALT_PREFIX}:{email}")
    if not stored_hash or not salt:
        raise HTTPException(status_code=400, detail="No OTP pending or OTP expired")

    if not verify_otp_hash(entered_otp, stored_hash, salt):
        kv.incr(attempts_key)
        kv.expire(attempts_key, OTP_EXPIRY_SECONDS)
        remaining = max(0, OTP_MAX_ATTEMPTS - attempts - 1)
        raise HTTPException(
            status_code=400,
            detail=f"Invalid OTP. {remaining} attempt(s) remaining.",
        )

    kv.delete(f"{OTP_HASH_PREFIX}:{email}")
    kv.delete(f"{OTP_SALT_PREFIX}:{email}")
    kv.delete(attempts_key)


@router.post("/send-email-otp")
def send_email_otp(data: EmailOTP):
    kv = get_kv()
    email = data.email.lower().strip()
    rate_key = f"otp_send_rate:{email}"
    if kv.get(rate_key):
        raise HTTPException(
            status_code=429,
            detail="OTP already sent. Wait 60 seconds before retrying.",
        )

    otp = generate_secure_otp()
    salt = uuid.uuid4().hex
    kv.setex(f"{OTP_HASH_PREFIX}:{email}", OTP_EXPIRY_SECONDS, hash_otp(otp, salt))
    kv.setex(f"{OTP_SALT_PREFIX}:{email}", OTP_EXPIRY_SECONDS, salt)
    kv.delete(f"{OTP_ATTEMPTS_PREFIX}:{email}")
    kv.setex(rate_key, 60, "1")

    if settings.email_username and settings.email_password:
        try:
            msg = MIMEMultipart()
            msg["From"] = settings.email_from
            msg["To"] = email
            msg["Subject"] = "Your Voyago Verification Code"
            msg.attach(
                MIMEText(
                    f"<h2>Your OTP: <b>{otp}</b></h2><p>Expires in 5 minutes. Do not share.</p>",
                    "html",
                )
            )
            with smtplib.SMTP(settings.email_host, settings.email_port) as s:
                s.starttls()
                s.login(settings.email_username, settings.email_password)
                s.send_message(msg)
        except Exception:
            raise HTTPException(status_code=500, detail="Failed to send OTP email")
        return {"message": "OTP sent"}

    raise HTTPException(status_code=503, detail="Email service not configured")


@router.post("/verify-email-otp")
def verify_email_otp(data: VerifyEmailOTP, db: Session = Depends(get_db)):
    email = data.email.lower().strip()
    _verify_and_consume_otp(get_kv(), email, data.otp)
    user = db.query(User).filter(User.email == email).first()
    if user:
        user.is_verified = True
        db.commit()
    return {"message": "Email verified successfully"}


@router.post("/verify-otp", response_model=Token)
def verify_otp(verify_data: OTPVerify, db: Session = Depends(get_db)):
    """Verify hashed OTP for account verification and return fresh tokens."""
    email = verify_data.email.lower().strip()
    _verify_and_consume_otp(get_kv(), email, verify_data.otp)

    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.is_verified = True
    user.is_active = True
    db.commit()
    db.refresh(user)

    access_token = create_access_token({"sub": user.email})
    raw_refresh = create_refresh_token()
    store_refresh_token(db, user.id, raw_refresh)
    return {
        "access_token": access_token,
        "refresh_token": raw_refresh,
        "token_type": "bearer",
        "user": user,
    }


@router.post("/ws-ticket", response_model=WSTicketResponse)
async def generate_ws_ticket(current_user: User = Depends(get_current_active_user)):
    """Single-use 60s ticket for WS handshake; never expose raw JWT in URL."""
    ticket = uuid.uuid4().hex
    store_ws_ticket(ticket, current_user.id, WS_TICKET_TTL)
    return {"ticket": ticket, "expires_in": WS_TICKET_TTL}
