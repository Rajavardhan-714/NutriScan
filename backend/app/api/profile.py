from fastapi import APIRouter, Depends, HTTPException, status
from backend.app.auth import AuthenticatedUser, get_current_user
from backend.app.domain.models import DietaryProfile
from backend.app.repositories.profile_repository import profile_repository
from backend.app.services.profile_store import profile_store

router = APIRouter(prefix="/api/profile", tags=["profile"])


@router.get("", response_model=DietaryProfile)
def get_profile(user: AuthenticatedUser = Depends(get_current_user)):
    return profile_repository.get_profile(user.user_id)


@router.put("", response_model=DietaryProfile)
def update_profile(
    profile: DietaryProfile,
    user: AuthenticatedUser = Depends(get_current_user),
):
    try:
        saved = profile_repository.save_profile(user.user_id, profile)
        profile_store._profile = saved
        return saved
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
