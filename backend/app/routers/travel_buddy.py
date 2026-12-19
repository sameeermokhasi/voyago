"""
Travel Buddy Agent Router (VOYO)
P0#4 fix: requires authenticated active user + per-user daily quota + strict input bounds.
"""
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.auth import get_current_active_user
from app.models import User
from app.redis_client import get_kv
from app.services.travel_buddy_agent import travel_buddy_agent

router = APIRouter()

DAILY_AI_QUOTA = 10


class TravelBuddyRequest(BaseModel):
    city: str = Field(..., min_length=2, max_length=64, description="Destination city name")
    budget: float = Field(default=10000.0, ge=500.0, le=500000.0, description="Total budget amount")
    days: int = Field(default=3, ge=1, le=14, description="Duration in days")
    currency: str = Field(default="INR", pattern="^(INR|USD|EUR|GBP)$")
    travel_style: str = Field(
        default="explorer", pattern="^(explorer|foodie|relaxed|adventure)$"
    )


class TravelBuddyResponse(BaseModel):
    success: bool
    markdown: str
    steps: List[Dict[str, Any]]
    data: Dict[str, Any]
    remaining_daily_quota: Optional[int] = None


@router.post("/generate", response_model=TravelBuddyResponse, status_code=status.HTTP_200_OK)
async def generate_travel_guide(
    request: TravelBuddyRequest,
    current_user: User = Depends(get_current_active_user),
):
    """Execute VOYO concierge with auth + per-user daily quota."""
    kv = get_kv()
    quota_key = f"quota:travel_buddy:{current_user.id}"
    count = kv.incr(quota_key)
    if count == 1:
        kv.expire(quota_key, 86400)
    if count > DAILY_AI_QUOTA:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Daily AI concierge limit of {DAILY_AI_QUOTA} queries reached.",
        )

    try:
        result = travel_buddy_agent.execute(
            city=request.city.strip(),
            budget=request.budget,
            days=request.days,
            currency=request.currency,
            travel_style=request.travel_style,
        )
        result["remaining_daily_quota"] = max(0, DAILY_AI_QUOTA - count)
        return result
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate travel guide",
        )


@router.get("/health")
async def health_check():
    return {
        "status": "operational",
        "agent": "The Travel Buddy Agent",
        "version": "2.0.0",
        "tools": [
            "Weather Forecaster (Live Open-Meteo API)",
            "Top 3 Affordable Restaurants Radar",
            "Local Events & Happenings Radar",
            "LangChain Markdown Synthesizer",
        ],
    }
