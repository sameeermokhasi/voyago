"""
Hardened main.py:
- Strict CORS allow-list (no "*")
- Security headers middleware (HSTS, CSP, X-Frame-Options, etc.)
- WS endpoint uses single-use ticket-based auth (P0#7)
- Rate limiting via slowapi (Redis in prod; memory fallback in DEBUG only)
- All active routers mounted (including intercity, travel_stream, payments, referrals)
"""
import json
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from sqlalchemy import inspect, text

from app.config import settings
from app.database import Base, engine
from app.redis_client import get_limiter_storage_uri, redis_mode
from app.routers import (
    admin,
    auth,
    intercity,
    messages,
    payments,
    referrals,
    rides,
    travel_buddy,
    travel_stream,
    users,
    vacation,
    vacation_scheduler,
)
from app.websocket import manager

limiter = Limiter(key_func=get_remote_address, storage_uri=get_limiter_storage_uri())

ALLOWED_ORIGINS = [o.strip().rstrip("/") for o in settings.allowed_origins.split(",") if o.strip()]


def _run_ddl(sql: str, label: str):
    """Run a single DDL statement in its own transaction so one failure never rolls back others."""
    try:
        with engine.begin() as conn:
            conn.execute(text(sql))
    except Exception as exc:
        print(f"--- SCHEMA STEP SKIPPED ({label}): {type(exc).__name__}: {exc} ---", flush=True)


def _ensure_schema_columns():
    """
    Idempotently add new columns / relax legacy constraints on pre-existing DBs
    (e.g. Supabase) when Render starts uvicorn directly without `alembic upgrade head`.
    Each statement runs independently so legacy duplicate rows never block column migrations.
    """
    try:
        inspector = inspect(engine)
        tables = set(inspector.get_table_names())
        is_pg = engine.dialect.name == "postgresql"

        if "users" in tables:
            user_cols = {c["name"] for c in inspector.get_columns("users")}
            if "age" not in user_cols:
                _run_ddl(
                    "ALTER TABLE users ADD COLUMN IF NOT EXISTS age INTEGER"
                    if is_pg
                    else "ALTER TABLE users ADD COLUMN age INTEGER",
                    "users.age",
                )
            if is_pg:
                _run_ddl("ALTER TABLE users ALTER COLUMN email DROP NOT NULL", "users.email nullable")
                _run_ddl("ALTER TABLE users ALTER COLUMN password DROP NOT NULL", "users.password nullable")
                _run_ddl(
                    "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_phone_unique "
                    "ON users (phone) WHERE phone IS NOT NULL AND phone <> ''",
                    "users.phone unique index",
                )

        if "driver_profiles" in tables:
            cols = {c["name"] for c in inspector.get_columns("driver_profiles")}
            if "kyc_status" not in cols:
                if is_pg:
                    _run_ddl(
                        "DO $$ BEGIN "
                        "CREATE TYPE kycstatus AS ENUM ('PENDING', 'VERIFIED', 'REJECTED'); "
                        "EXCEPTION WHEN duplicate_object THEN NULL; "
                        "END $$;",
                        "kycstatus enum",
                    )
                    _run_ddl(
                        "ALTER TABLE driver_profiles "
                        "ADD COLUMN IF NOT EXISTS kyc_status kycstatus NOT NULL DEFAULT 'PENDING'",
                        "driver_profiles.kyc_status",
                    )
                else:
                    _run_ddl(
                        "ALTER TABLE driver_profiles "
                        "ADD COLUMN kyc_status VARCHAR(32) NOT NULL DEFAULT 'pending'",
                        "driver_profiles.kyc_status",
                    )
            if "kyc_reference_id" not in cols:
                _run_ddl(
                    "ALTER TABLE driver_profiles ADD COLUMN IF NOT EXISTS kyc_reference_id VARCHAR(128)"
                    if is_pg
                    else "ALTER TABLE driver_profiles ADD COLUMN kyc_reference_id VARCHAR(128)",
                    "driver_profiles.kyc_reference_id",
                )
            if "kyc_verified_at" not in cols:
                col_type = "TIMESTAMPTZ" if is_pg else "DATETIME"
                _run_ddl(
                    f"ALTER TABLE driver_profiles ADD COLUMN IF NOT EXISTS kyc_verified_at {col_type}"
                    if is_pg
                    else f"ALTER TABLE driver_profiles ADD COLUMN kyc_verified_at {col_type}",
                    "driver_profiles.kyc_verified_at",
                )
    except Exception as exc:
        print(f"--- SCHEMA CHECK WARNING: {type(exc).__name__}: {exc} ---", flush=True)


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        Base.metadata.create_all(bind=engine)
        _ensure_schema_columns()
    except Exception as exc:
        print(f"--- DB INIT WARNING: {type(exc).__name__}: {exc} ---", flush=True)
    await manager.initialize()
    yield
    await manager.shutdown()


app = FastAPI(
    title="Voyago API",
    version="2.0.0",
    docs_url="/docs" if settings.debug else None,
    redoc_url=None,
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Requested-With"],
    max_age=600,
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    import time
    t0 = time.monotonic()
    response: Response = await call_next(request)
    elapsed_ms = (time.monotonic() - t0) * 1000
    if elapsed_ms > 2000:
        print(f"--- SLOW REQUEST: {request.method} {request.url.path} {response.status_code} {elapsed_ms:.0f}ms ---", flush=True)
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains; preload"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(self), camera=(self)"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "script-src 'self' https://checkout.razorpay.com; "
        "frame-src https://api.razorpay.com https://checkout.razorpay.com; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: https:; "
        "connect-src 'self' wss: https:;"
    )
    if request.url.path.startswith(("/api/auth", "/api/users/wallet", "/api/payments")):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"
    return response


for prefix, router in [
    ("/api/auth", auth.router),
    ("/api/rides", rides.router),
    ("/api/users", users.router),
    ("/api/admin", admin.router),
    ("/api/vacation", vacation.router),
    ("/api/scheduler", vacation_scheduler.router),
    ("/api/messages", messages.router),
    ("/api/travel-buddy", travel_buddy.router),
    ("/api/intercity", intercity.router),
    ("/api/payments", payments.router),
]:
    app.include_router(router, prefix=prefix)

app.include_router(referrals.router)
app.include_router(travel_stream.router)


@app.api_route("/", methods=["GET", "HEAD"])
async def root():
    return {"status": "ok", "service": "voyago-api"}


@app.get("/health")
async def health():
    return {"status": "ok", "redis": redis_mode()}


@app.get("/ping")
async def ping():
    return "pong"


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, ticket: str = ""):
    """Ticket-based WS auth. Client calls POST /api/auth/ws-ticket first."""
    if not ticket:
        await websocket.close(code=4001)
        return

    user_id = await manager.authenticate_ticket(ticket)
    if not user_id:
        await websocket.close(code=4003)
        return

    connected = await manager.connect(websocket, user_id)
    if not connected:
        return

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
                if msg.get("type") == "SAFETY_ALERT":
                    await manager.broadcast(msg)
                else:
                    await manager.send_personal_message({"type": "echo", "data": raw}, user_id)
            except Exception:
                pass
    except WebSocketDisconnect:
        manager.disconnect(websocket, user_id)


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=settings.debug)
