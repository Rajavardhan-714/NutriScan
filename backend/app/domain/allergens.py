"""Canonical allergen vocabulary and normalization.

The frontend, the knowledge base, and Gemini do not speak the same dialect for
the FDA Major 9 allergens:

* Frontend chip ids (what a user selects): ``eggs``, ``crustaceans``,
  ``tree nuts``, ``peanuts``, ``soybeans``.
* Gemini / seed knowledge base tags: ``egg``, ``shellfish``, ``tree nut``,
  ``peanut``, ``soy``.
* Open Food Facts ingest tags: ``eggs``, ``crustaceans``, ``tree nuts``,
  ``peanuts``, ``soy``.

Comparing those strings directly makes allergen detection silently miss
matches. This module is the single source of truth that maps every accepted
spelling onto one canonical tag before any comparison or persistence.
"""

from typing import Dict, Iterable, List, Optional, Tuple

# Canonical tags emitted by Gemini and stored in the curated knowledge base.
CANONICAL_ALLERGENS: Tuple[str, ...] = (
    "milk",
    "egg",
    "fish",
    "shellfish",
    "tree nut",
    "peanut",
    "wheat",
    "soy",
    "sesame",
)

# Accepted spellings (normalized to lowercase, single spaces) -> canonical tag.
ALLERGEN_ALIASES: Dict[str, str] = {
    # milk
    "milk": "milk",
    "dairy": "milk",
    "cow milk": "milk",
    "cows milk": "milk",
    # egg
    "egg": "egg",
    "eggs": "egg",
    # fish
    "fish": "fish",
    # shellfish / crustaceans
    "shellfish": "shellfish",
    "shell fish": "shellfish",
    "crustacean": "shellfish",
    "crustaceans": "shellfish",
    "crustacean shellfish": "shellfish",
    # tree nuts
    "tree nut": "tree nut",
    "tree nuts": "tree nut",
    "nuts": "tree nut",
    # peanuts
    "peanut": "peanut",
    "peanuts": "peanut",
    "groundnut": "peanut",
    "groundnuts": "peanut",
    # wheat
    "wheat": "wheat",
    "gluten": "wheat",
    # soy
    "soy": "soy",
    "soya": "soy",
    "soy bean": "soy",
    "soybean": "soy",
    "soybeans": "soy",
    # sesame
    "sesame": "sesame",
    "sesame seed": "sesame",
    "sesame seeds": "sesame",
}

_INVALID_ALLERGEN_MESSAGE = (
    "Invalid allergen: '{value}'. Only FDA Major 9 allergens are supported: "
    "Milk, Eggs, Fish, Crustaceans, Tree Nuts, Peanuts, Wheat, Soybeans, Sesame."
)


def normalize_allergen_key(value: str) -> str:
    """Normalize free-form allergen text into a lookup key."""
    return " ".join(
        value.strip().lower().replace("_", " ").replace("-", " ").split()
    )


def canonicalize_allergen(value: Optional[str]) -> Optional[str]:
    """Return the canonical Major 9 tag for ``value``, or ``None`` if unknown."""
    if not isinstance(value, str):
        return None
    key = normalize_allergen_key(value)
    if not key:
        return None
    return ALLERGEN_ALIASES.get(key)


def _iter_values(values: Iterable[str]) -> Iterable[str]:
    """Treat a bare string as a single value, not an iterable of characters."""
    if isinstance(values, str):
        return [values]
    return values or []


def canonicalize_allergens(values: Iterable[str]) -> List[str]:
    """Canonicalize, drop invalid/blank entries, and de-duplicate in order."""
    canonical: List[str] = []
    for value in _iter_values(values):
        tag = canonicalize_allergen(value)
        if tag is not None and tag not in canonical:
            canonical.append(tag)
    return canonical


def is_valid_allergen(value: Optional[str]) -> bool:
    """Whether ``value`` maps to one of the FDA Major 9 allergens."""
    return canonicalize_allergen(value) is not None


def normalize_profile_allergies(values: Iterable[str]) -> List[str]:
    """Validate and canonicalize a user's profile allergy selections.

    Raises:
        ValueError: if any selection is not a recognized Major 9 spelling.
    """
    canonical: List[str] = []
    for value in _iter_values(values):
        tag = canonicalize_allergen(value)
        if tag is None:
            raise ValueError(_INVALID_ALLERGEN_MESSAGE.format(value=value))
        if tag not in canonical:
            canonical.append(tag)
    return canonical
