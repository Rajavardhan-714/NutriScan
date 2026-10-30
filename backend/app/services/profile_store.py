from typing import Set
from backend.app.domain.models import DietaryProfile

# Canonical FDA Major 9 Allergens and common variants
VALID_ALLERGENS: Set[str] = {
    "milk",
    "eggs",
    "fish",
    "crustaceans",
    "crustacean shellfish",
    "tree nuts",
    "peanuts",
    "peanut",
    "wheat",
    "soybeans",
    "soy",
    "sesame",
}


class ProfileStore:
    def __init__(self):
        self._profile = DietaryProfile()

    def get_profile(self) -> DietaryProfile:
        return self._profile

    def save_profile(self, profile: DietaryProfile) -> DietaryProfile:
        # Validate that all requested allergies belong to the Major 9 taxonomy
        for allergy in profile.allergies:
            cleaned = allergy.strip().lower()
            if cleaned not in VALID_ALLERGENS:
                raise ValueError(
                    f"Invalid allergen: '{allergy}'. Only FDA Major 9 allergens are supported: "
                    "Milk, Eggs, Fish, Crustaceans, Tree Nuts, Peanuts, Wheat, Soybeans, Sesame."
                )

        self._profile = profile
        return self._profile


profile_store = ProfileStore()
