from pydantic import BaseModel, ConfigDict, Field
from typing import Literal, Optional, List
from datetime import datetime
from app.models import UserRole, RideStatus, VehicleType, KYCStatus

# ── Passwordless Phone + 4-Digit OTP Auth Schemas (zero email / password) ────

class UserBase(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    phone: Optional[str] = None
    age: Optional[int] = Field(default=None, ge=18, le=100)

class SendOTPRequest(BaseModel):
    phone: str = Field(min_length=10, max_length=16)
    purpose: Literal["login", "register_rider", "register_driver"] = "login"

class SendOTPResponse(BaseModel):
    message: str
    phone: str
    expires_in: int
    cooldown: int
    demo_mode: bool = False
    demo_otp: Optional[str] = None

class OTPVerify(BaseModel):
    phone: str = Field(min_length=10, max_length=16)
    otp: str = Field(pattern=r"^\d{4}$")

class RiderRegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=2, max_length=100)
    age: int = Field(ge=18, le=100)
    phone: str = Field(min_length=10, max_length=16)
    otp: str = Field(pattern=r"^\d{4}$")

class DriverRegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=10, max_length=16)
    otp: str = Field(pattern=r"^\d{4}$")
    vehicle_type: VehicleType = VehicleType.ECONOMY
    city: str = Field(min_length=2, max_length=60)
    vehicle_plate: str = Field(min_length=4, max_length=20)
    license_number: str = Field(min_length=4, max_length=32)
    vehicle_model: Optional[str] = None
    vehicle_color: Optional[str] = None

# Driver Profile Schemas
class DriverProfileCreate(BaseModel):
    license_number: str = Field(min_length=4, max_length=32)
    vehicle_type: VehicleType = VehicleType.ECONOMY
    vehicle_model: Optional[str] = None
    vehicle_plate: Optional[str] = None
    vehicle_color: Optional[str] = None
    city: str

class DriverProfileUpdate(BaseModel):
    vehicle_type: Optional[VehicleType] = None
    vehicle_model: Optional[str] = None
    vehicle_plate: Optional[str] = None
    vehicle_color: Optional[str] = None
    license_number: Optional[str] = None
    city: Optional[str] = None

class DriverProfileResponse(BaseModel):
    id: int
    user_id: int
    license_number: Optional[str] = None
    kyc_status: Optional[KYCStatus] = KYCStatus.PENDING
    vehicle_type: Optional[VehicleType] = VehicleType.ECONOMY
    vehicle_model: Optional[str] = None
    vehicle_plate: Optional[str] = None
    vehicle_color: Optional[str] = None
    city: Optional[str] = None
    rating: Optional[float] = 5.0
    total_rides: Optional[int] = 0
    is_available: Optional[bool] = False
    current_lat: Optional[float] = None
    current_lng: Optional[float] = None

    class Config:
        from_attributes = True

class UserResponse(BaseModel):
    id: int
    name: str
    phone: Optional[str] = None
    age: Optional[int] = None
    role: UserRole
    is_active: Optional[bool] = True
    is_verified: Optional[bool] = False
    profile_picture: Optional[str] = None
    wallet_balance: Optional[float] = 0.0
    address: Optional[str] = None
    created_at: Optional[datetime] = None
    driver_profile: Optional[DriverProfileResponse] = None

    class Config:
        from_attributes = True

class DriverWithProfile(UserResponse):
    pass

class PublicDriverProfile(BaseModel):
    vehicle_type: VehicleType
    vehicle_model: Optional[str] = None
    vehicle_plate: Optional[str] = None
    vehicle_color: Optional[str] = None
    city: Optional[str] = None
    rating: float = 5.0
    total_rides: int = 0
    is_available: bool = False
    current_lat: Optional[float] = None
    current_lng: Optional[float] = None

    class Config:
        from_attributes = True

class PublicDriverResponse(BaseModel):
    id: int
    name: str
    driver_profile: Optional[PublicDriverProfile] = None

    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str = "bearer"
    user: UserResponse

class WSTicketResponse(BaseModel):
    ticket: str
    expires_in: int

class UserUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    age: Optional[int] = Field(default=None, ge=18, le=100)
    phone: Optional[str] = None
    address: Optional[str] = None
    profile_picture: Optional[str] = None

# P0#2: WalletAdd removed (no direct balance mutation via REST)
# Wallet credited only through verified payment webhooks

class TransactionResponse(BaseModel):
    id: int
    user_id: int
    amount: float
    type: str
    description: str
    created_at: datetime

    class Config:
        from_attributes = True

# Payment method schemas (P0#1: tokens only, never card numbers)
class PaymentMethodResponse(BaseModel):
    id: int
    gateway: str
    method_type: str
    card_brand: Optional[str]
    last4: Optional[str]
    is_default: bool
    created_at: datetime

    class Config:
        from_attributes = True

class WalletRechargeRequest(BaseModel):
    amount: float = Field(gt=10.0, le=10000.0, description="INR amount between 10 and 10,000")

class WalletEntryResponse(BaseModel):
    id: int
    amount: float
    balance_after: float
    description: str
    reference_type: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True

# Ride Schemas
class RideCreate(BaseModel):
    pickup_address: str
    pickup_lat: float
    pickup_lng: float
    destination_address: str
    destination_lat: float
    destination_lng: float
    vehicle_type: VehicleType = VehicleType.ECONOMY
    scheduled_time: Optional[datetime] = None

class RideResponse(BaseModel):
    id: int
    rider_id: int
    driver_id: Optional[int] = None
    vacation_id: Optional[int] = None
    pickup_address: str
    pickup_lat: float
    pickup_lng: float
    destination_address: str
    destination_lat: float
    destination_lng: float
    status: RideStatus
    vehicle_type: VehicleType
    distance_km: Optional[float] = None
    duration_minutes: Optional[int] = None
    estimated_fare: Optional[float] = None
    final_fare: Optional[float] = None
    rating: Optional[int] = None
    feedback: Optional[str] = None
    scheduled_time: Optional[datetime] = None
    created_at: Optional[datetime] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    
    # Nested objects for frontend display
    rider: Optional[UserResponse] = None
    driver: Optional[UserResponse] = None
    
    class Config:
        from_attributes = True

class RideUpdate(BaseModel):
    status: Optional[RideStatus] = None
    driver_id: Optional[int] = None
    final_fare: Optional[float] = None

class RideRating(BaseModel):
    rating: int = Field(ge=1, le=5)
    feedback: Optional[str] = None

# Location Update Schema
class LocationUpdate(BaseModel):
    lat: float
    lng: float

# Intercity Ride Schemas
class IntercityRideCreate(BaseModel):
    origin_city_id: int
    destination_city_id: int
    pickup_address: str
    dropoff_address: str
    scheduled_date: datetime
    vehicle_type: VehicleType = VehicleType.ECONOMY
    passengers: int = 1

class IntercityRideResponse(BaseModel):
    id: int
    rider_id: int
    driver_id: Optional[int]
    origin_city_id: int
    destination_city_id: int
    pickup_address: str
    dropoff_address: str
    scheduled_date: datetime
    status: RideStatus
    vehicle_type: VehicleType
    distance_km: Optional[float]
    estimated_duration_hours: Optional[float]
    price: float
    passengers: int
    created_at: datetime
    
    class Config:
        from_attributes = True

# City Schemas
class CityCreate(BaseModel):
    name: str
    state: Optional[str] = None
    country: str = "India"
    lat: Optional[float] = None
    lng: Optional[float] = None

class CityResponse(BaseModel):
    id: int
    name: str
    state: Optional[str]
    country: str
    lat: Optional[float]
    lng: Optional[float]
    is_active: bool
    
    class Config:
        from_attributes = True

# Vacation Schemas
class VacationCreate(BaseModel):
    destination: str
    hotel_name: Optional[str] = None
    hotel_address: Optional[str] = None
    start_date: datetime
    end_date: datetime
    vehicle_type: VehicleType = VehicleType.ECONOMY
    passengers: int = 1
    ride_included: bool = True
    hotel_included: bool = True
    is_fixed_package: bool = False
    total_price: Optional[float] = None
    # New fields for automated schedule-based trip planner
    schedule: Optional[str] = None  # JSON string containing the full trip schedule
    flight_details: Optional[str] = None  # JSON string containing flight/train details
    activities: Optional[str] = None  # JSON string containing activities schedule
    meal_preferences: Optional[str] = None  # JSON string containing meal timings

class VacationResponse(BaseModel):
    id: int
    user_id: int
    destination: str
    hotel_name: Optional[str]
    hotel_address: Optional[str]
    start_date: datetime
    end_date: datetime
    total_price: float
    ride_included: bool
    hotel_included: bool
    is_fixed_package: bool
    vehicle_type: VehicleType
    passengers: int
    status: str
    booking_reference: Optional[str]
    created_at: datetime
    # New fields for automated schedule-based trip planner
    schedule: Optional[str] = None  # JSON string containing the full trip schedule
    flight_details: Optional[str] = None  # JSON string containing flight/train details
    activities: Optional[str] = None  # JSON string containing activities schedule
    meal_preferences: Optional[str] = None  # JSON string containing meal timings
    completed_rides_count: int = 0  # Number of completed rides for this vacation
    has_active_ride: bool = False  # Whether there is currently an active ride
    
    # Nested object
    user: Optional[UserResponse] = None
    
    class Config:
        from_attributes = True

# Admin Schemas
class AdminStats(BaseModel):
    total_users: int
    total_drivers: int
    total_riders: int
    total_rides: int
    active_rides: int
    completed_rides: int
    total_revenue: float
