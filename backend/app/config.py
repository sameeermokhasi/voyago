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

    # Email Settings (SMTP)
    email_host: str = "smtp.gmail.com"
    email_port: int = 587
    email_username: str = ""
    email_password: str = ""
    email_from: str = "noreply@voyago.com"

    # Razorpay (Phase 2)
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""

@lru_cache()
def get_settings():
    return Settings()

settings = get_settings()
