from fastapi import APIRouter, HTTPException, status
from backend.app.domain.models import DietaryProfile
from backend.app.services.profile_store import profile_store

router = APIRouter(prefix="/api/profile", tags=["profile"])


@router.get("", response_model=DietaryProfile)
def get_profile():
    return profile_store.get_profile()


@router.put("", response_model=DietaryProfile)
def update_profile(profile: DietaryProfile):
    try:
        return profile_store.save_profile(profile)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
