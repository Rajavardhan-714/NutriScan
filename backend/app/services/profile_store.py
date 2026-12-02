from typing import Set
from backend.app.domain.allergens import ALLERGEN_ALIASES, normalize_profile_allergies
from backend.app.domain.models import DietaryProfile

# Backwards-compatible set of accepted spellings. Kept for callers that still
# import it; canonicalization itself lives in backend.app.domain.allergens.
VALID_ALLERGENS: Set[str] = set(ALLERGEN_ALIASES.keys())


class ProfileStore:
    def __init__(self):
        self._profile = DietaryProfile()

    def get_profile(self) -> DietaryProfile:
        return self._profile

    def save_profile(self, profile: DietaryProfile) -> DietaryProfile:
        # Validate and store the canonical Major 9 tag, never the UI spelling.
        canonical = normalize_profile_allergies(profile.allergies)
        self._profile = profile.model_copy(update={"allergies": canonical})
        return self._profile


profile_store = ProfileStore()
