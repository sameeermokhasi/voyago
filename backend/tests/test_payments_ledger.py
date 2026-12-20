"""
Phase 2 Test Suite: Ledger, Idempotency & Razorpay Webhooks
"""
import hashlib
import hmac
import json
import os

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

os.environ.setdefault("DEBUG", "true")
os.environ.setdefault("SECRET_KEY", "test_secret_key_for_pytest_only_32bytes_min")
os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")

from app.config import settings
from app.database import Base, get_db
from app.models import PaymentOrder, User, UserRole, WalletEntry
from app.routers.payments import _credit_wallet, _debit_wallet
from main import app

# StaticPool ensures all connections share the same in-memory SQLite DB
engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(autouse=True)
def setup_db(monkeypatch):
    Base.metadata.create_all(bind=engine)
    monkeypatch.setattr(settings, "razorpay_webhook_secret", "test_webhook_secret_123")
    monkeypatch.setattr(settings, "debug", True)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def test_user():
    db = TestingSessionLocal()
    user = User(
        name="Test Rider",
        age=24,
        phone="+919876543210",
        role=UserRole.RIDER,
        wallet_balance=100.0,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    db.close()
    return user


def test_ledger_credit_and_debit_integrity(test_user):
    db = TestingSessionLocal()
    user = db.query(User).filter(User.id == test_user.id).first()

    new_bal = _credit_wallet(
        db, user, 500.0, "Test recharge", "recharge", "test_ref_1", "pay_test123"
    )
    assert new_bal == 600.0
    assert user.wallet_balance == 600.0

    entry1 = db.query(WalletEntry).filter(WalletEntry.reference_id == "test_ref_1").first()
    assert entry1 is not None
    assert entry1.amount == 500.0
    assert entry1.balance_after == 600.0

    new_bal2 = _debit_wallet(db, user, 250.0, "Ride fare", "ride", "ride_99")
    assert new_bal2 == 350.0
    assert user.wallet_balance == 350.0

    entries = db.query(WalletEntry).filter(WalletEntry.user_id == user.id).all()
    assert sum(e.amount for e in entries) == 250.0
    db.close()


def test_overdraft_prevention(test_user):
    db = TestingSessionLocal()
    user = db.query(User).filter(User.id == test_user.id).first()

    with pytest.raises(HTTPException) as exc_info:
        _debit_wallet(db, user, 150.0, "Expensive ride", "ride", "ride_overdraft")

    assert exc_info.value.status_code == 402
    assert user.wallet_balance == 100.0
    db.close()


def test_webhook_signature_and_idempotency(test_user):
    db = TestingSessionLocal()
    order_id = "order_test_webhook_001"
    db.add(
        PaymentOrder(
            user_id=test_user.id,
            gateway_order_id=order_id,
            idempotency_key="key_001",
            amount=200.0,
            currency="INR",
            purpose="wallet_recharge",
            status="created",
        )
    )
    db.commit()
    db.close()

    payload = {
        "event": "payment.captured",
        "payload": {
            "payment": {
                "entity": {
                    "id": "pay_xyz123",
                    "order_id": order_id,
                    "amount": 20000,
                    "status": "captured",
                }
            }
        },
    }
    raw_body = json.dumps(payload).encode("utf-8")

    with TestClient(app) as client:
        # 1. Invalid signature rejected
        res_bad = client.post(
            "/api/payments/webhook",
            content=raw_body,
            headers={"X-Razorpay-Signature": "invalid_sig"},
        )
        assert res_bad.status_code == 400

        # 2. Valid signature credits once
        sig = hmac.new(
            settings.razorpay_webhook_secret.encode("utf-8"), raw_body, hashlib.sha256
        ).hexdigest()
        res_good = client.post(
            "/api/payments/webhook",
            content=raw_body,
            headers={"X-Razorpay-Signature": sig},
        )
        assert res_good.status_code == 200
        assert res_good.json()["status"] == "ok"

        # 3. Duplicate replay ignored
        res_replay = client.post(
            "/api/payments/webhook",
            content=raw_body,
            headers={"X-Razorpay-Signature": sig},
        )
        assert res_replay.status_code == 200
        assert res_replay.json()["status"] == "already_processed"

    db = TestingSessionLocal()
    user = db.query(User).filter(User.id == test_user.id).first()
    assert user.wallet_balance == 300.0
    po = db.query(PaymentOrder).filter(PaymentOrder.gateway_order_id == order_id).first()
    assert po.status == "paid"
    db.close()


def test_webhook_rejects_empty_secret(monkeypatch):
    monkeypatch.setattr(settings, "razorpay_webhook_secret", "")
    with TestClient(app) as client:
        res = client.post("/api/payments/webhook", content=b"{}", headers={"X-Razorpay-Signature": "x"})
        assert res.status_code == 503


def test_travel_buddy_requires_auth():
    with TestClient(app) as client:
        res = client.post("/api/travel-buddy/generate", json={"city": "Bengaluru"})
        assert res.status_code == 401


def test_cannot_self_register_as_admin():
    with TestClient(app) as client:
        res = client.post(
            "/api/auth/register",
            json={
                "name": "Evil Admin",
                "age": 30,
                "phone": "+919876500001",
                "otp": "1234",
                "role": "admin",
            },
        )
        assert res.status_code in (403, 422)
