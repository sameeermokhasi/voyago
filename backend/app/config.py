from pydantic_settings import BaseSettings, SettingsConfigDict
from functools import lru_cache

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    secret_key: str
    algorithm: str = "HS256"
    redis_url: str = "redis://localhost:6379"
    allowed_origins: str = "http://localhost:5173,http://localhost:5000,http://localhost:6001,http://localhost:7001"
    debug: bool = False

    # SMS OTP Settings (no Gmail/SMTP used)
    sms_provider: str = ""  # "fast2sms" | "msg91" | "2factor"
    fast2sms_api_key: str = ""
    fast2sms_route: str = "otp"  # "otp" | "q" | "dlt"
    fast2sms_sender_id: str = ""
    fast2sms_message_id: str = ""
    msg91_auth_key: str = ""
    msg91_template_id: str = ""
    twofactor_api_key: str = ""
    # Explicit opt-in ONLY for closed free beta / local dev before SMS credits are added.
    # MUST be false in public production with real users/money.
    allow_demo_otp: bool = False

    # Razorpay (Phase 2)
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""

@lru_cache()
def get_settings():
    return Settings()

settings = get_settings()
