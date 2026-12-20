"""
Pluggable SMS OTP adapter (zero Gmail/SMTP dependency).
Supports:
- fast2sms (https://www.fast2sms.com — supports Quick/OTP routes in India)
- msg91    (https://msg91.com — DLT-compliant production OTP flow)
- 2factor  (https://2factor.in — India transactional OTP API)

If no real provider credentials are configured:
- Only when settings.allow_demo_otp is explicitly True (closed beta/dev),
  returns (sent=False, demo_mode=True) so the API can surface the test OTP.
- Otherwise raises 503 Service Unavailable (NEVER leaks OTP in public prod).
"""
import requests
from fastapi import HTTPException

from app.config import settings


def send_sms_otp(phone_e164: str, otp: str) -> dict:
    provider = (settings.sms_provider or "").strip().lower()
    digits_10 = phone_e164.replace("+91", "").replace("+", "")

    if provider == "fast2sms" and settings.fast2sms_api_key:
        try:
            resp = requests.post(
                "https://www.fast2sms.com/dev/bulkV2",
                headers={"authorization": settings.fast2sms_api_key},
                json={
                    "route": "otp",
                    "variables_values": otp,
                    "numbers": digits_10,
                },
                timeout=10,
            )
            if resp.status_code != 200 or not resp.json().get("return", False):
                raise RuntimeError(f"Fast2SMS status={resp.status_code}")
            return {"demo_mode": False, "provider": "fast2sms"}
        except Exception as exc:
            print(f"--- SMS ERROR (fast2sms): {type(exc).__name__} ---", flush=True)
            raise HTTPException(status_code=502, detail="Failed to send OTP SMS. Please try again.")

    if provider == "msg91" and settings.msg91_auth_key and settings.msg91_template_id:
        try:
            resp = requests.post(
                "https://control.msg91.com/api/v5/otp",
                headers={"authkey": settings.msg91_auth_key, "content-type": "application/json"},
                json={
                    "template_id": settings.msg91_template_id,
                    "mobile": f"91{digits_10}",
                    "otp": otp,
                },
                timeout=10,
            )
            if resp.status_code >= 400:
                raise RuntimeError(f"MSG91 status={resp.status_code}")
            return {"demo_mode": False, "provider": "msg91"}
        except Exception as exc:
            print(f"--- SMS ERROR (msg91): {type(exc).__name__} ---", flush=True)
            raise HTTPException(status_code=502, detail="Failed to send OTP SMS. Please try again.")

    if provider == "2factor" and settings.twofactor_api_key:
        try:
            url = f"https://2factor.in/API/V1/{settings.twofactor_api_key}/SMS/{digits_10}/{otp}/OTP"
            resp = requests.get(url, timeout=10)
            if resp.status_code != 200 or resp.json().get("Status") != "Success":
                raise RuntimeError(f"2Factor status={resp.status_code}")
            return {"demo_mode": False, "provider": "2factor"}
        except Exception as exc:
            print(f"--- SMS ERROR (2factor): {type(exc).__name__} ---", flush=True)
            raise HTTPException(status_code=502, detail="Failed to send OTP SMS. Please try again.")

    if settings.allow_demo_otp:
        return {"demo_mode": True, "provider": "demo"}

    raise HTTPException(
        status_code=503,
        detail="SMS OTP service is not configured yet. Set SMS_PROVIDER and API key (or ALLOW_DEMO_OTP=true for private testing).",
    )
