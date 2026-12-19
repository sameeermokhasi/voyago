"""
Phase 2: Razorpay Payment Router (India-first: UPI, cards, wallets, UPI AutoPay)
PCI-DSS SAQ-A: card data never touches this server. Razorpay Checkout JS handles it.
Wallet mutation ONLY via verified HMAC-SHA256 webhook.
"""
import hashlib
import hmac
import json
import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth import get_current_active_user
from app.config import settings
from app.database import get_db
from app.models import PaymentMethod, PaymentOrder, Transaction, User, WalletEntry
from app.schemas import PaymentMethodResponse, WalletEntryResponse, WalletRechargeRequest
from app.websocket import manager

router = APIRouter()


class AttachPaymentMethodRequest(BaseModel):
    razorpay_customer_id: str = Field(..., min_length=4, max_length=128)
    razorpay_token: str = Field(..., min_length=4, max_length=128)
    method_type: str = Field(..., pattern="^(card|upi|mandate)$")
    card_brand: Optional[str] = Field(default=None, max_length=32)
    last4: Optional[str] = Field(default=None, pattern="^[0-9]{4}$")


class PayoutRequest(BaseModel):
    amount: float = Field(..., ge=100.0, le=100000.0)


def _rz_client():
    if not settings.razorpay_key_id or not settings.razorpay_key_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Payment gateway is not configured yet.",
        )
    try:
        import razorpay
    except ImportError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="razorpay SDK not installed on server.",
        )
    return razorpay.Client(auth=(settings.razorpay_key_id, settings.razorpay_key_secret))


def _credit_wallet(
    db: Session,
    user: User,
    amount: float,
    description: str,
    ref_type: str,
    ref_id: str,
    gateway_payment_id: str,
) -> float:
    """Atomic double-entry wallet credit. Only called from verified webhook."""
    locked_user = db.query(User).filter(User.id == user.id).with_for_update().first()
    new_balance = round((locked_user.wallet_balance or 0.0) + amount, 2)
    locked_user.wallet_balance = new_balance

    db.add(
        WalletEntry(
            user_id=locked_user.id,
            amount=amount,
            balance_after=new_balance,
            description=description,
            reference_type=ref_type,
            reference_id=ref_id,
            gateway_payment_id=gateway_payment_id,
        )
    )
    db.add(
        Transaction(
            user_id=locked_user.id,
            amount=amount,
            type="credit",
            description=description,
        )
    )
    db.commit()
    return new_balance


def _debit_wallet(
    db: Session,
    user: User,
    amount: float,
    description: str,
    ref_type: str,
    ref_id: str,
) -> float:
    """Atomic double-entry wallet debit with overdraft guard."""
    locked_user = db.query(User).filter(User.id == user.id).with_for_update().first()
    if (locked_user.wallet_balance or 0.0) < amount:
        raise HTTPException(status_code=402, detail="Insufficient wallet balance")
    new_balance = round(locked_user.wallet_balance - amount, 2)
    locked_user.wallet_balance = new_balance

    db.add(
        WalletEntry(
            user_id=locked_user.id,
            amount=-amount,
            balance_after=new_balance,
            description=description,
            reference_type=ref_type,
            reference_id=str(ref_id),
        )
    )
    db.add(
        Transaction(
            user_id=locked_user.id,
            amount=amount,
            type="debit",
            description=description,
        )
    )
    db.commit()
    return new_balance


@router.get("/wallet/entries", response_model=List[WalletEntryResponse])
async def get_wallet_entries(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """List immutable double-entry ledger entries for the current user."""
    return (
        db.query(WalletEntry)
        .filter(WalletEntry.user_id == current_user.id)
        .order_by(WalletEntry.created_at.desc())
        .limit(100)
        .all()
    )


@router.post("/wallet/order")
async def create_wallet_recharge_order(
    body: WalletRechargeRequest,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Create Razorpay order. Wallet is credited ONLY via verified webhook."""
    idempotency_key = f"wallet_{current_user.id}_{uuid.uuid4().hex}"
    rz = _rz_client()
    amount_paise = int(round(body.amount * 100))

    order_data = rz.order.create(
        {
            "amount": amount_paise,
            "currency": "INR",
            "receipt": idempotency_key[:40],
            "notes": {"user_id": str(current_user.id), "purpose": "wallet_recharge"},
        }
    )

    po = PaymentOrder(
        user_id=current_user.id,
        gateway_order_id=order_data["id"],
        idempotency_key=idempotency_key,
        amount=body.amount,
        currency="INR",
        purpose="wallet_recharge",
    )
    db.add(po)
    db.commit()

    return {
        "razorpay_order_id": order_data["id"],
        "amount_paise": amount_paise,
        "currency": "INR",
        "key_id": settings.razorpay_key_id,
    }


@router.post("/webhook", status_code=200)
async def razorpay_webhook(request: Request, db: Session = Depends(get_db)):
    """Signature-verified, idempotent Razorpay webhook handler."""
    if not settings.razorpay_webhook_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Webhook secret not configured",
        )

    body_bytes = await request.body()
    received_sig = request.headers.get("X-Razorpay-Signature", "")
    expected_sig = hmac.new(
        settings.razorpay_webhook_secret.encode("utf-8"),
        body_bytes,
        hashlib.sha256,
    ).hexdigest()

    if not received_sig or not hmac.compare_digest(expected_sig, received_sig):
        raise HTTPException(status_code=400, detail="Invalid webhook signature")

    event = json.loads(body_bytes)
    event_type = event.get("event")
    entity = event.get("payload", {}).get("payment", {}).get("entity", {})

    gateway_payment_id = entity.get("id")
    gateway_order_id = entity.get("order_id")
    amount_paise = entity.get("amount", 0)

    if event_type == "payment.captured" and gateway_order_id:
        order = (
            db.query(PaymentOrder)
            .filter(PaymentOrder.gateway_order_id == gateway_order_id)
            .with_for_update()
            .first()
        )
        if not order:
            return {"status": "unknown_order"}
        if order.status == "paid":
            return {"status": "already_processed"}

        order.status = "paid"
        order.gateway_payment_id = gateway_payment_id
        db.commit()

        user = db.query(User).filter(User.id == order.user_id).first()
        if not user:
            return {"status": "user_not_found"}

        amount_inr = round(amount_paise / 100.0, 2)
        if order.purpose == "wallet_recharge":
            new_balance = _credit_wallet(
                db,
                user,
                amount_inr,
                "Wallet recharge via Razorpay",
                "recharge",
                order.idempotency_key,
                gateway_payment_id,
            )
            await manager.send_personal_message(
                {
                    "type": "wallet_credited",
                    "amount": amount_inr,
                    "balance": new_balance,
                },
                user.id,
            )
        elif order.purpose == "ride_payment" and order.reference_id:
            _credit_wallet(
                db,
                user,
                amount_inr,
                f"Ride #{order.reference_id} payment",
                "ride",
                str(order.reference_id),
                gateway_payment_id,
            )

    elif event_type == "payment.failed" and gateway_order_id:
        order = (
            db.query(PaymentOrder)
            .filter(PaymentOrder.gateway_order_id == gateway_order_id)
            .first()
        )
        if order and order.status == "created":
            order.status = "failed"
            db.commit()

    return {"status": "ok"}


@router.post("/payment-methods/attach", response_model=PaymentMethodResponse)
async def attach_payment_method(
    body: AttachPaymentMethodRequest,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Attach a Razorpay payment token (never raw card data)."""
    if (
        db.query(PaymentMethod)
        .filter(PaymentMethod.gateway_token == body.razorpay_token)
        .first()
    ):
        raise HTTPException(status_code=400, detail="Payment method already added")

    pm = PaymentMethod(
        user_id=current_user.id,
        gateway="razorpay",
        gateway_customer_id=body.razorpay_customer_id,
        gateway_token=body.razorpay_token,
        method_type=body.method_type,
        card_brand=body.card_brand,
        last4=body.last4,
        is_default=False,
    )
    db.add(pm)
    db.commit()
    db.refresh(pm)
    return pm


@router.post("/driver/payout")
async def request_driver_payout(
    body: PayoutRequest,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db),
):
    """Request driver payout (min ₹100). Production requires Razorpay X onboarding."""
    role_val = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
    if role_val != "driver":
        raise HTTPException(status_code=403, detail="Only drivers can request payouts")

    new_balance = _debit_wallet(
        db,
        current_user,
        body.amount,
        f"Driver payout request of ₹{body.amount:.2f}",
        "payout",
        f"payout_{uuid.uuid4().hex[:12]}",
    )
    return {
        "status": "payout_initiated",
        "amount": body.amount,
        "remaining_balance": new_balance,
        "note": "Bank transfer typically arrives within 24 hours (IMPS/NEFT).",
    }
