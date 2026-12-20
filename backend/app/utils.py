import math
import re
from typing import Optional, Set

from app.constants import CITY_COORDINATES

LOCAL_DISPATCH_RADIUS_KM = 3.0
VACATION_CITY_RADIUS_KM = 60.0

CITY_ALIASES = {
    "bangalore": "bengaluru",
    "bengaluru": "bengaluru",
    "blr": "bengaluru",
    "bombay": "mumbai",
    "mumbai": "mumbai",
    "bom": "mumbai",
    "calcutta": "kolkata",
    "kolkata": "kolkata",
    "ccu": "kolkata",
    "madras": "chennai",
    "chennai": "chennai",
    "maa": "chennai",
    "delhi": "delhi",
    "new delhi": "delhi",
    "del": "delhi",
    "hubli": "hubballi",
    "hubballi": "hubballi",
    "mysore": "mysuru",
    "mysuru": "mysuru",
    "mangalore": "mangaluru",
    "mangaluru": "mangaluru",
    "goa": "goa",
    "panaji": "goa",
    "panjim": "goa",
    "margao": "goa",
    "calangute": "goa",
    "baga": "goa",
    "vasco": "goa",
    "mapusa": "goa",
    "anjuna": "goa",
    "hyderabad": "hyderabad",
    "secunderabad": "hyderabad",
    "kochi": "kochi",
    "cochin": "kochi",
    "ernakulam": "kochi",
    "kashmir": "kashmir",
    "srinagar": "kashmir",
    "leh": "ladakh",
    "ladakh": "ladakh",
    "coorg": "coorg",
    "kodagu": "coorg",
    "gokarna": "gokarna",
    "jaipur": "jaipur",
    "udaipur": "udaipur",
}

_GENERIC_LOCATION_WORDS: Set[str] = {
    "road", "main", "cross", "street", "lane", "city", "north", "south",
    "east", "west", "india", "airport", "hotel", "near", "layout", "nagar",
    "station", "junction", "corporation", "circle", "phase", "sector",
    "block", "area", "international", "railway", "terminal", "the", "and",
}


def calculate_fare(distance_km: float, vehicle_type: str) -> float:
    """Calculate ride fare based on distance and vehicle type"""
    base_fare = {
        "economy": 50,
        "premium": 100,
        "suv": 120,
        "luxury": 200,
    }
    per_km_rate = {
        "economy": 10,
        "premium": 15,
        "suv": 18,
        "luxury": 25,
    }
    base = base_fare.get(vehicle_type, 50)
    rate = per_km_rate.get(vehicle_type, 10)
    return base + (distance_km * rate)


def calculate_distance(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Calculate distance between two coordinates using Haversine formula"""
    R = 6371
    lat1_rad = math.radians(lat1)
    lat2_rad = math.radians(lat2)
    delta_lat = math.radians(lat2 - lat1)
    delta_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(delta_lat / 2) ** 2
        + math.cos(lat1_rad) * math.cos(lat2_rad) * math.sin(delta_lng / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c


def normalize_phone(raw_phone: Optional[str]) -> str:
    """Normalize Indian mobile number to +91XXXXXXXXXX format."""
    if not raw_phone:
        raise ValueError("Phone number is required")
    digits = re.sub(r"\D", "", str(raw_phone))
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if len(digits) != 10 or digits[0] not in "6789":
        raise ValueError("Enter a valid 10-digit Indian mobile number")
    return f"+91{digits}"


def normalize_vehicle_type(vehicle_type) -> str:
    """Normalize enum or string vehicle tier to lowercase string."""
    if vehicle_type is None:
        return ""
    val = vehicle_type.value if hasattr(vehicle_type, "value") else vehicle_type
    return str(val).strip().lower()


def has_valid_coords(lat, lng) -> bool:
    """Return True if lat/lng are finite non-(0,0) coordinates."""
    if lat is None or lng is None:
        return False
    try:
        flat, flng = float(lat), float(lng)
    except (TypeError, ValueError):
        return False
    if not (math.isfinite(flat) and math.isfinite(flng)):
        return False
    if flat == 0.0 and flng == 0.0:
        return False
    return -90.0 <= flat <= 90.0 and -180.0 <= flng <= 180.0


def extract_canonical_cities(text: Optional[str]) -> Set[str]:
    """Extract canonical city keys (e.g. 'bangalore'/'bengaluru' -> 'bengaluru')."""
    if not text:
        return set()
    lowered = str(text).lower()
    found: Set[str] = set()
    if "new delhi" in lowered:
        found.add("delhi")
    for token in re.split(r"[^a-z0-9]+", lowered):
        if len(token) < 3:
            continue
        if token in CITY_ALIASES:
            found.add(CITY_ALIASES[token])
    return found


def cities_match(driver_city: Optional[str], address: Optional[str]) -> bool:
    """Strict city match normalizing Indian city aliases (e.g. Bangalore <-> Bengaluru)."""
    if not driver_city or not address:
        return False

    driver_cities = extract_canonical_cities(driver_city)
    addr_cities = extract_canonical_cities(address)

    if driver_cities:
        return bool(driver_cities.intersection(addr_cities))

    def significant_tokens(val: str) -> Set[str]:
        return {
            w for w in re.split(r"[^a-z0-9]+", str(val).lower())
            if len(w) > 2 and w not in _GENERIC_LOCATION_WORDS
        }

    return bool(significant_tokens(driver_city).intersection(significant_tokens(address)))


def is_driver_eligible_for_ride(
    driver_profile,
    ride_vehicle_type,
    pickup_address: Optional[str],
    pickup_lat,
    pickup_lng,
    radius_km: float = LOCAL_DISPATCH_RADIUS_KM,
) -> bool:
    """Strict vehicle-tier + 3 km GPS radius check (city fallback ONLY when GPS is missing)."""
    if driver_profile is None:
        return False

    driver_vt = normalize_vehicle_type(driver_profile.vehicle_type)
    ride_vt = normalize_vehicle_type(ride_vehicle_type)
    if not driver_vt or not ride_vt or driver_vt != ride_vt:
        return False

    d_lat = driver_profile.current_lat
    d_lng = driver_profile.current_lng

    if has_valid_coords(d_lat, d_lng) and has_valid_coords(pickup_lat, pickup_lng):
        distance = calculate_distance(
            float(d_lat), float(d_lng), float(pickup_lat), float(pickup_lng)
        )
        return distance <= radius_km

    return cities_match(driver_profile.city, pickup_address)


def is_driver_eligible_for_vacation(driver_profile, vacation) -> bool:
    """Strict vehicle-tier + destination-city match for vacation bookings."""
    if driver_profile is None or vacation is None:
        return False

    driver_vt = normalize_vehicle_type(driver_profile.vehicle_type)
    vac_vt = normalize_vehicle_type(vacation.vehicle_type)
    if not driver_vt or not vac_vt or driver_vt != vac_vt:
        return False

    if driver_profile.city:
        return cities_match(driver_profile.city, vacation.destination)

    if has_valid_coords(driver_profile.current_lat, driver_profile.current_lng):
        dest_cities = extract_canonical_cities(vacation.destination)
        for city_key in dest_cities:
            coords = CITY_COORDINATES.get(city_key)
            if not coords:
                continue
            dist = calculate_distance(
                float(driver_profile.current_lat),
                float(driver_profile.current_lng),
                float(coords[0]),
                float(coords[1]),
            )
            if dist <= VACATION_CITY_RADIUS_KM:
                return True

    return False
