from typing import Dict, Optional
from backend.app.domain.models import CanonicalIngredient, SeverityTier


class KnowledgeBase:
    def __init__(self):
        self._ingredients: Dict[str, CanonicalIngredient] = {}
        self._alias_map: Dict[str, str] = {}  # alias_lower -> canonical_id
        self._load_seed_data()

    def _load_seed_data(self):
        seed_ingredients = [
            CanonicalIngredient(
                id="ing-sugar",
                canonical_name="sugar",
                tier=SeverityTier.MODERATE,
                sugar_related=True,
                aliases=["sucrose", "table sugar", "cane sugar", "white sugar"],
            ),
            CanonicalIngredient(
                id="ing-palm-oil",
                canonical_name="palm oil",
                tier=SeverityTier.LOW,
                aliases=["fractionated palm oil", "elaeis guineensis oil"],
            ),
            CanonicalIngredient(
                id="ing-msg",
                canonical_name="monosodium glutamate",
                tier=SeverityTier.MODERATE,
                aliases=["e621", "msg", "monosodium l-glutamate", "glutamate"],
            ),
            CanonicalIngredient(
                id="ing-e150d",
                canonical_name="E150d",
                tier=SeverityTier.MODERATE,
                aliases=["caramel iv", "sulphite ammonia caramel", "sulfite ammonia caramel"],
            ),
            CanonicalIngredient(
                id="ing-soy-lecithin",
                canonical_name="soy lecithin",
                tier=SeverityTier.LOW,
                allergen_tag="soy",
                aliases=["soya lecithin", "e322", "lecithin (soy)"],
            ),
            CanonicalIngredient(
                id="ing-natural-flavour",
                canonical_name="natural flavour",
                tier=SeverityTier.LOW,
                aliases=["natural flavor", "natural flavoring", "natural flavorings"],
            ),
            CanonicalIngredient(
                id="ing-cocoa-butter",
                canonical_name="cocoa butter",
                tier=SeverityTier.LOW,
                aliases=["cacao butter"],
            ),
            CanonicalIngredient(
                id="ing-milk",
                canonical_name="milk",
                tier=SeverityTier.LOW,
                allergen_tag="milk",
                animal_derived=True,
                aliases=["whole milk", "milk powder", "skim milk", "dairy", "milkfat"],
            ),
            CanonicalIngredient(
                id="ing-gelatin",
                canonical_name="gelatin",
                tier=SeverityTier.MODERATE,
                animal_derived=True,
                aliases=["gelatine"],
            ),
            CanonicalIngredient(
                id="ing-hfcs",
                canonical_name="high fructose corn syrup",
                tier=SeverityTier.HIGH,
                sugar_related=True,
                aliases=["hfcs", "glucose-fructose syrup"],
            ),
            CanonicalIngredient(
                id="ing-peanut",
                canonical_name="peanut",
                tier=SeverityTier.LOW,
                allergen_tag="peanut",
                aliases=["peanuts", "groundnut", "peanut butter", "peanut oil"],
            ),
        ]

        for ing in seed_ingredients:
            self.register(ing)

    def register(self, ingredient: CanonicalIngredient):
        self._ingredients[ingredient.id] = ingredient
        self._alias_map[ingredient.canonical_name.strip().lower()] = ingredient.id
        for alias in ingredient.aliases:
            self._alias_map[alias.strip().lower()] = ingredient.id

    def lookup(self, query: str) -> Optional[CanonicalIngredient]:
        cleaned = query.strip().lower()
        # Direct match in alias map
        if cleaned in self._alias_map:
            ing_id = self._alias_map[cleaned]
            return self._ingredients[ing_id]

        # Check punctuation-stripped or normalized E-number (e.g. E-621 -> e621)
        normalized = cleaned.replace("-", "").replace(" ", "")
        for alias, ing_id in self._alias_map.items():
            if alias.replace("-", "").replace(" ", "") == normalized:
                return self._ingredients[ing_id]

        return None
