from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import and_
from typing import List, Optional

from app.database import get_db
from app.models import User, DriverProfile, UserRole, Ride, RideStatus, Transaction, PaymentMethod
from app.schemas import (
    UserResponse, DriverProfileResponse, DriverProfileUpdate, DriverWithProfile,
    PublicDriverResponse, LocationUpdate, UserUpdate, TransactionResponse,
    PaymentMethodResponse, WalletRechargeRequest,
)
from app.auth import get_current_active_user
from app.websocket import manager
from app.utils import (
    LOCAL_DISPATCH_RADIUS_KM,
    calculate_distance,
    cities_match,
    has_valid_coords,
    normalize_vehicle_type,
)

router = APIRouter()

@router.get("/me", response_model=DriverWithProfile)
def get_current_user_info(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Get current user information"""
    # If user is a driver, fetch their profile
    if current_user.role == UserRole.DRIVER:
        driver_profile = db.query(DriverProfile).filter(
            DriverProfile.user_id == current_user.id
        ).first()
        
        # Create a dict from the user model
        user_dict = UserResponse.from_orm(current_user).dict()
        
        if driver_profile:
            user_dict['driver_profile'] = DriverProfileResponse.from_orm(driver_profile).dict()
        else:
            user_dict['driver_profile'] = None
            
        return user_dict
        
    return current_user

@router.get("/me/debug", response_model=UserResponse)
def get_current_user_debug(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Get current user with debug information"""
    print(f"=== USER DEBUG ===")
    print(f"User ID: {current_user.id}")
    print(f"User Phone: {current_user.phone}")
    print(f"User Role: {current_user.role}")
    print(f"User Role Type: {type(current_user.role)}")
    print(f"UserRole.DRIVER: {UserRole.DRIVER}")
    print(f"UserRole.DRIVER Type: {type(UserRole.DRIVER)}")
    print(f"UserRole.DRIVER.value: {UserRole.DRIVER.value}")
    print(f"UserRole.DRIVER.value Type: {type(UserRole.DRIVER.value)}")
    print(f"Role comparison: {str(current_user.role) == str(UserRole.DRIVER.value)}")
    print(f"=== END USER DEBUG ===")
    
    # Also check if user has a driver profile
    driver_profile = db.query(DriverProfile).filter(
        DriverProfile.user_id == current_user.id
    ).first()
    
    print(f"Driver profile exists: {driver_profile is not None}")
    if driver_profile:
        print(f"Driver profile available: {driver_profile.is_available}")
    
    return current_user

@router.get("/drivers", response_model=List[PublicDriverResponse])
def get_drivers(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
    available_only: bool = False,
    vehicle_type: Optional[str] = None,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    radius_km: float = LOCAL_DISPATCH_RADIUS_KM,
    city: Optional[str] = None,
):
    """Get public nearby drivers filtered strictly by availability, vehicle tier, GPS radius or city."""
    safe_radius = max(0.1, min(float(radius_km or LOCAL_DISPATCH_RADIUS_KM), 50.0))
    target_vt = normalize_vehicle_type(vehicle_type) if vehicle_type else ""
    filter_by_coords = has_valid_coords(lat, lng)

    drivers = (
        db.query(User)
        .options(joinedload(User.driver_profile))
        .filter(User.role == UserRole.DRIVER, User.is_active == True)
        .all()
    )

    result = []
    for driver in drivers:
        dp = driver.driver_profile
        if available_only and (not dp or not dp.is_available):
            continue
        if target_vt:
            if not dp or normalize_vehicle_type(dp.vehicle_type) != target_vt:
                continue
        if filter_by_coords:
            if not dp or not has_valid_coords(dp.current_lat, dp.current_lng):
                continue
            if calculate_distance(float(lat), float(lng), float(dp.current_lat), float(dp.current_lng)) > safe_radius:
                continue
        elif city:
            if not dp or not cities_match(dp.city, city):
                continue

        result.append(driver)

    return result

@router.patch("/driver/location", response_model=UserResponse)
async def update_driver_location(
    location_data: LocationUpdate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Update driver's current location"""
    if current_user.role.value != UserRole.DRIVER.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only drivers can update their location"
        )
    
    # Get or create driver profile
    driver_profile = db.query(DriverProfile).filter(
        DriverProfile.user_id == current_user.id
    ).first()
    
    if not driver_profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Driver profile not found"
        )
    
    # Update location
    driver_profile.current_lat = location_data.lat
    driver_profile.current_lng = location_data.lng
    
    db.commit()
    db.refresh(driver_profile)
    db.refresh(current_user)
    
    # Send WebSocket update to all riders with active rides with this driver
    active_rides = db.query(Ride).filter(
        and_(
            Ride.driver_id == current_user.id,
            Ride.status.in_([RideStatus.ACCEPTED, RideStatus.IN_PROGRESS])
        )
    ).all()
    
    for ride in active_rides:
        # Send location update to rider
        await manager.send_personal_message({
            "type": "driver_location_update",
            "ride_id": ride.id,
            "lat": location_data.lat,
            "lng": location_data.lng
        }, int(ride.rider_id))
    
    return current_user

@router.patch("/driver/availability", response_model=DriverWithProfile)
def toggle_driver_availability(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Toggle driver availability status"""
    
    # Check if user is a driver
    if current_user.role != UserRole.DRIVER:  # Use direct enum comparison
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only drivers can update their availability"
        )
    
    # Get or create driver profile
    driver_profile = db.query(DriverProfile).filter(
        DriverProfile.user_id == current_user.id
    ).first()
    
    if not driver_profile:
        # Create driver profile if it doesn't exist
        driver_profile = DriverProfile(
            user_id=current_user.id,
            license_number=f"LIC{current_user.id:06d}",  # Generate a default license number
            is_available=True
        )
        db.add(driver_profile)
        try:
            db.commit()
        except Exception as e:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to create driver profile: {str(e)}"
            )
        db.refresh(driver_profile)
    
    # Toggle availability
    # Toggle availability
    current_status = driver_profile.is_available
    if isinstance(current_status, str):
        current_status = current_status.lower() == 'true'
    
    driver_profile.is_available = not current_status
    
    try:
        db.commit()
        db.refresh(driver_profile)
        db.refresh(current_user)
        print(f"Driver {current_user.id} availability toggled to: {driver_profile.is_available}")
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update availability: {str(e)}"
        )
    
    # Create response with driver profile
    user_dict = UserResponse.from_orm(current_user).dict()
    user_dict['driver_profile'] = DriverProfileResponse.from_orm(driver_profile).dict()
    
    return user_dict

@router.get("/transactions", response_model=List[TransactionResponse])
def get_transactions(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Get user's transaction history"""
    transactions = db.query(Transaction).filter(
        Transaction.user_id == current_user.id
    ).order_by(Transaction.created_at.desc()).all()
    return transactions

@router.put("/me/driver", response_model=DriverProfileResponse)
def update_driver_profile(
    profile_update: DriverProfileUpdate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Update driver profile"""
    if current_user.role != UserRole.DRIVER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only drivers can update their driver profile"
        )
    
    driver_profile = db.query(DriverProfile).filter(
        DriverProfile.user_id == current_user.id
    ).first()
    
    if not driver_profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Driver profile not found"
        )
    
    if profile_update.vehicle_type is not None:
        driver_profile.vehicle_type = profile_update.vehicle_type
    if profile_update.vehicle_model is not None:
        driver_profile.vehicle_model = profile_update.vehicle_model
    if profile_update.vehicle_plate is not None:
        driver_profile.vehicle_plate = profile_update.vehicle_plate if profile_update.vehicle_plate.strip() else None
    if profile_update.vehicle_color is not None:
        driver_profile.vehicle_color = profile_update.vehicle_color
    if profile_update.license_number is not None:
        driver_profile.license_number = profile_update.license_number if profile_update.license_number.strip() else None
    if profile_update.city is not None:
        driver_profile.city = profile_update.city
        
    db.commit()
    db.refresh(driver_profile)
    return driver_profile

@router.put("/me", response_model=UserResponse)
def update_user_profile(
    user_update: UserUpdate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Update user profile"""
    if user_update.name is not None:
        current_user.name = user_update.name.strip()
    if user_update.age is not None:
        current_user.age = user_update.age
    if user_update.phone is not None:
        from app.utils import normalize_phone
        try:
            normalized = normalize_phone(user_update.phone)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
        existing_user = db.query(User).filter(User.phone == normalized).first()
        if existing_user and existing_user.id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Phone number already registered",
            )
        current_user.phone = normalized
    if user_update.address is not None:
        current_user.address = user_update.address
    if user_update.profile_picture is not None:
        current_user.profile_picture = user_update.profile_picture
        
    db.commit()
    db.refresh(current_user)
    return current_user

@router.get("/payment-methods", response_model=List[PaymentMethodResponse])
def get_payment_methods(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Get user's saved payment methods (gateway tokens only, no card data)"""
    methods = db.query(PaymentMethod).filter(
        PaymentMethod.user_id == current_user.id
    ).order_by(PaymentMethod.created_at.desc()).all()
    return methods

@router.delete("/payment-methods/{method_id}", status_code=204)
def delete_payment_method(
    method_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Delete a payment method (also detaches from gateway in Phase 2)"""
    method = db.query(PaymentMethod).filter(
        PaymentMethod.id == method_id,
        PaymentMethod.user_id == current_user.id  # IDOR guard
    ).first()
    if not method:
        raise HTTPException(status_code=404, detail="Payment method not found")
    db.delete(method)
    db.commit()