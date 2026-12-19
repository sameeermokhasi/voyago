import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from jose import JWTError, jwt
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import User, RefreshToken

try:
    pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
except AttributeError:
    pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto", bcrypt__backends=["bcrypt"])

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/auth/login")

ACCESS_TOKEN_EXPIRE_MINUTES = 15      # P0: short-lived (was 1440)
REFRESH_TOKEN_EXPIRE_DAYS = 30

# ── Password ──────────────────────────────────────────────────────────────────

def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)

def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)

# ── OTP helpers (P0#8: hashed, never plaintext) ───────────────────────────────

def generate_secure_otp(length: int = 6) -> str:
    return "".join(secrets.choice("0123456789") for _ in range(length))

def hash_otp(otp: str, salt: str) -> str:
    return hashlib.sha256(f"{otp}{salt}".encode()).hexdigest()

def verify_otp_hash(entered: str, stored_hash: str, salt: str) -> bool:
    return secrets.compare_digest(hash_otp(entered, salt), stored_hash)

# ── JWT access token ──────────────────────────────────────────────────────────

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire, "jti": str(uuid.uuid4())})
    return jwt.encode(to_encode, settings.secret_key, algorithm=settings.algorithm)

def decode_access_token(token: str) -> Optional[dict]:
    try:
        return jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
    except JWTError:
        return None

# ── Refresh tokens (stored hashed) ───────────────────────────────────────────

def create_refresh_token() -> str:
    """Return raw (unhashed) refresh token; caller stores hash in DB."""
    return secrets.token_urlsafe(64)

def hash_refresh_token(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()

def store_refresh_token(db: Session, user_id: int, raw_token: str, device_id: Optional[str] = None):
    hashed = hash_refresh_token(raw_token)
    rt = RefreshToken(
        user_id=user_id,
        token_hash=hashed,
        device_id=device_id,
        expires_at=datetime.now(timezone.utc) + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS),
    )
    db.add(rt)
    db.commit()
    return rt

def rotate_refresh_token(db: Session, old_raw: str, user_id: int, device_id: Optional[str] = None):
    """Revoke old token, issue a new one (rotation). Returns raw new token."""
    old_hash = hash_refresh_token(old_raw)
    old_rt = db.query(RefreshToken).filter(
        RefreshToken.user_id == user_id,
        RefreshToken.token_hash == old_hash,
        RefreshToken.revoked == False,
    ).first()
    if not old_rt or old_rt.expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")
    old_rt.revoked = True
    db.commit()
    new_raw = create_refresh_token()
    store_refresh_token(db, user_id, new_raw, device_id)
    return new_raw

def revoke_all_tokens(db: Session, user_id: int):
    db.query(RefreshToken).filter(
        RefreshToken.user_id == user_id,
        RefreshToken.revoked == False,
    ).update({"revoked": True})
    db.commit()

# ── Current user dependency ───────────────────────────────────────────────────

async def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    exc = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    payload = decode_access_token(token)
    if not payload:
        raise exc
    email: str = payload.get("sub")
    if not email:
        raise exc
    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise exc
    return user

async def get_current_active_user(current_user: User = Depends(get_current_user)) -> User:
    if not current_user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user")
    return current_user

def require_roles(*roles):
    """Dependency factory: require_roles('admin') or require_roles('rider','driver')"""
    async def checker(current_user: User = Depends(get_current_active_user)) -> User:
        user_role = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
        if user_role not in [r.value if hasattr(r, "value") else r for r in roles]:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return current_user
    return checker
