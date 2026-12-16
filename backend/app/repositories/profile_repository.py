from datetime import datetime, timezone
import logging
import os
from typing import Dict, Optional
from backend.app.domain.allergens import canonicalize_allergens, normalize_profile_allergies
from backend.app.domain.avoid_list import normalize_avoid_ingredients
from backend.app.domain.models import DietaryProfile

logger = logging.getLogger(__name__)


class SupabaseProfileRepository:
    """Supabase repository for user dietary profiles with Major 9 allergen validation and in-memory fallback."""

    def __init__(self, supabase_client=None):
        self._client = supabase_client
        self._fallback: Dict[str, DietaryProfile] = {}

    def _get_client(self):
        if self._client is not None:
            return self._client
        url = os.environ.get("SUPABASE_URL")
        key = os.environ.get("SUPABASE_SERVICE_KEY") or os.environ.get("SUPABASE_ANON_KEY")
        if not url or not key:
            return None
        try:
            from supabase import create_client

            return create_client(url, key)
        except Exception as exc:
            logger.warning("Could not initialize Supabase client for ProfileRepository: %s", exc)
            return None

    def get_profile(self, user_id: str) -> DietaryProfile:
        """Fetch dietary profile for user_id from Supabase or fallback store."""
        client = self._get_client()
        if client:
            try:
                res = client.table("profiles").select("*").eq("user_id", user_id).execute()
                if res.data and len(res.data) > 0:
                    row = res.data[0]
                    profile = DietaryProfile(
                        allergies=canonicalize_allergens(row.get("allergies") or []),
                        is_diabetic=row.get("is_diabetic", False),
                        is_vegan=row.get("is_vegan", False),
                        avoid_ingredients=normalize_avoid_ingredients(row.get("avoid_ingredients") or []),
                        avoid_strict=bool(row.get("avoid_strict", False)),
                    )
                    self._fallback[user_id] = profile
                    return profile
            except Exception as exc:
                logger.warning("Failed to query profile from Supabase for user %s: %s", user_id, exc)

        if user_id in self._fallback:
            return self._fallback[user_id]

        return DietaryProfile()

    def save_profile(self, user_id: str, profile: DietaryProfile) -> DietaryProfile:
        """Validate and persist dietary profile for user_id to Supabase and fallback store."""
        # Validate that all requested allergies belong to the Major 9 taxonomy
        # and store the canonical tag (e.g. "peanuts" -> "peanut").
        canonical = normalize_profile_allergies(profile.allergies)
        normalized = profile.model_copy(
            update={
                "allergies": canonical,
                "avoid_ingredients": normalize_avoid_ingredients(profile.avoid_ingredients),
                "avoid_strict": bool(profile.avoid_strict),
            }
        )

        self._fallback[user_id] = normalized

        client = self._get_client()
        if client:
            try:
                payload = {
                    "user_id": user_id,
                    "allergies": normalized.allergies,
                    "is_diabetic": normalized.is_diabetic,
                    "is_vegan": normalized.is_vegan,
                    "avoid_ingredients": normalized.avoid_ingredients,
                    "avoid_strict": normalized.avoid_strict,
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                }
                client.table("profiles").upsert(payload, on_conflict="user_id").execute()
            except Exception as exc:
                logger.warning("Failed to persist profile to Supabase for user %s: %s", user_id, exc)

        return normalized


profile_repository = SupabaseProfileRepository()
