import asyncio
import os
import re
from typing import Dict, List, Optional
from backend.app.domain.models import CanonicalIngredient, SeverityTier


class KnowledgeBase:
    def __init__(self):
        self._ingredients: Dict[str, CanonicalIngredient] = {}
        self._alias_map: Dict[str, str] = {}  # alias_lower -> canonical_id
        self._sorted_aliases: List[tuple] = []  # List of (alias, ing_id) sorted by len desc
        self._load_seed_data()

    def _rebuild_sorted_aliases(self):
        self._sorted_aliases = sorted(self._alias_map.items(), key=lambda x: len(x[0]), reverse=True)

    async def reload(self) -> int:
        """Asynchronously loads ingredients and aliases from Supabase with fallback.

        The Supabase client is synchronous, so the blocking network work runs in a
        worker thread to keep the event loop responsive during startup and/admin reloads.
        """
        return await asyncio.to_thread(self._reload_blocking)

    def _reload_blocking(self) -> int:
        url = os.environ.get("SUPABASE_URL")
        key = os.environ.get("SUPABASE_SERVICE_KEY") or os.environ.get("SUPABASE_ANON_KEY")
        if not url or not key:
            for env_candidate in [".env", os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), ".env")]:
                if os.path.exists(env_candidate):
                    with open(env_candidate, "r", encoding="utf-8") as f:
                        for line in f:
                            line = line.strip()
                            if line and not line.startswith("#") and "=" in line:
                                k, v = line.split("=", 1)
                                os.environ.setdefault(k.strip(), v.strip().strip("'\""))
                    url = os.environ.get("SUPABASE_URL")
                    key = os.environ.get("SUPABASE_SERVICE_KEY") or os.environ.get("SUPABASE_ANON_KEY")
                    break

        if not url or not key:
            return len(self._ingredients)

        try:
            from supabase import create_client
            client = create_client(url, key)

            ingredients_rows = []
            start = 0
            chunk = 1000
            while True:
                resp = client.table("ingredients").select("id,canonical_name,tier,allergen_tag,animal_derived,sugar_related").range(start, start + chunk - 1).execute()
                if not resp.data:
                    break
                ingredients_rows.extend(resp.data)
                if len(resp.data) < chunk:
                    break
                start += chunk

            if not ingredients_rows:
                return len(self._ingredients)

            aliases_rows = []
            start = 0
            while True:
                resp = client.table("ingredient_aliases").select("alias,ingredient_id").range(start, start + chunk - 1).execute()
                if not resp.data:
                    break
                aliases_rows.extend(resp.data)
                if len(resp.data) < chunk:
                    break
                start += chunk

            # Preserve baseline curated seed ingredients
            seed_curated_by_name = {
                ing.canonical_name.strip().lower(): ing
                for ing in self._ingredients.values()
                if ing.tier in (SeverityTier.HARMLESS, SeverityTier.LOW, SeverityTier.MODERATE, SeverityTier.HIGH)
            }
            seed_curated_by_alias = {
                alias: self._ingredients[ing_id]
                for alias, ing_id in self._alias_map.items()
                if ing_id in self._ingredients and self._ingredients[ing_id].tier in (SeverityTier.HARMLESS, SeverityTier.LOW, SeverityTier.MODERATE, SeverityTier.HIGH)
            }

            new_ingredients: Dict[str, CanonicalIngredient] = {}
            new_alias_map: Dict[str, str] = {}

            # Start by populating with existing seed data
            for seed_id, seed_ing in self._ingredients.items():
                new_ingredients[seed_id] = seed_ing.model_copy(deep=True)
            for alias, ing_id in self._alias_map.items():
                new_alias_map[alias] = ing_id

            for r in ingredients_rows:
                raw_tier = r.get("tier")
                tier_enum = SeverityTier.UNCURATED
                canonical_lower = r["canonical_name"].strip().lower()

                seed_match = seed_curated_by_name.get(canonical_lower) or seed_curated_by_alias.get(canonical_lower)
                # If Supabase has explicit tier, use it; however, curated HARMLESS seed whole-foods
                # should not be downgraded to Low by prior auto-classifications.
                if raw_tier:
                    try:
                        tier_enum = SeverityTier(raw_tier)
                    except ValueError:
                        tier_enum = SeverityTier.UNCURATED
                    if seed_match and seed_match.tier == SeverityTier.HARMLESS and tier_enum == SeverityTier.LOW:
                        tier_enum = SeverityTier.HARMLESS
                elif seed_match:
                    tier_enum = seed_match.tier

                allergen_tag = r.get("allergen_tag") or (seed_match.allergen_tag if seed_match else None)
                animal_derived = bool(r.get("animal_derived")) or (seed_match.animal_derived if seed_match else False)
                sugar_related = bool(r.get("sugar_related")) or (seed_match.sugar_related if seed_match else False)

                ing = CanonicalIngredient(
                    id=r["id"],
                    canonical_name=r["canonical_name"],
                    tier=tier_enum,
                    allergen_tag=allergen_tag,
                    animal_derived=animal_derived,
                    sugar_related=sugar_related,
                    aliases=[],
                )
                new_ingredients[ing.id] = ing
                new_alias_map[canonical_lower] = ing.id

            for al in aliases_rows:
                alias_clean = al["alias"].strip().lower()
                ing_id = al["ingredient_id"]
                if ing_id in new_ingredients:
                    seed_match = seed_curated_by_name.get(alias_clean) or seed_curated_by_alias.get(alias_clean)
                    if new_ingredients[ing_id].tier == SeverityTier.UNCURATED and seed_match:
                        new_ingredients[ing_id].tier = seed_match.tier
                        if not new_ingredients[ing_id].allergen_tag and seed_match.allergen_tag:
                            new_ingredients[ing_id].allergen_tag = seed_match.allergen_tag
                        if seed_match.animal_derived:
                            new_ingredients[ing_id].animal_derived = True
                        if seed_match.sugar_related:
                            new_ingredients[ing_id].sugar_related = True

                    if alias_clean in seed_curated_by_alias and new_ingredients[ing_id].tier == SeverityTier.UNCURATED:
                        pass
                    else:
                        new_alias_map[alias_clean] = ing_id
                    if al["alias"] not in new_ingredients[ing_id].aliases:
                        new_ingredients[ing_id].aliases.append(al["alias"])

            self._ingredients = new_ingredients
            self._alias_map = new_alias_map
            self._rebuild_sorted_aliases()
            return len(self._ingredients)
        except Exception:
            self._rebuild_sorted_aliases()
            return len(self._ingredients)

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
                # Cocoa butter is plant-derived (cocoa bean fat). Explicit False
                # documents the correction of the known historical data error
                # where the persisted row was flagged animal_derived=True.
                animal_derived=False,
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
            CanonicalIngredient(
                id="ing-e270",
                canonical_name="lactic acid",
                tier=SeverityTier.LOW,
                aliases=["270", "e270", "ins 270", "ins270"],
            ),
            CanonicalIngredient(
                id="ing-e332",
                canonical_name="potassium citrates",
                tier=SeverityTier.LOW,
                aliases=["332", "e332", "ins 332", "ins332", "potassium citrate"],
            ),
            CanonicalIngredient(
                id="ing-water",
                canonical_name="water",
                tier=SeverityTier.HARMLESS,
                aliases=["purified water", "filtered water", "spring water", "carbonated water", "aqua"],
            ),
            CanonicalIngredient(
                id="ing-live-cultures",
                canonical_name="live cultures",
                tier=SeverityTier.HARMLESS,
                aliases=["active cultures", "probiotic cultures", "yogurt cultures", "yoghurt cultures"],
            ),
            CanonicalIngredient(
                id="ing-lactase",
                canonical_name="lactase",
                tier=SeverityTier.HARMLESS,
                aliases=["enzyme (lactase)", "lactase enzyme"],
            ),
            CanonicalIngredient(
                id="ing-oats",
                canonical_name="oats",
                tier=SeverityTier.HARMLESS,
                aliases=["instant oats", "rolled oats", "whole grain oats", "steel cut oats", "oatmeal", "whole oats"],
            ),
            CanonicalIngredient(
                id="ing-almonds",
                canonical_name="almonds",
                tier=SeverityTier.HARMLESS,
                allergen_tag="tree nut",
                aliases=["almond", "roasted almonds", "california almonds"],
            ),
            CanonicalIngredient(
                id="ing-pumpkin-seeds",
                canonical_name="pumpkin seeds",
                tier=SeverityTier.HARMLESS,
                aliases=["pumpkin seed", "pepitas"],
            ),
            CanonicalIngredient(
                id="ing-chia-seeds",
                canonical_name="chia seeds",
                tier=SeverityTier.HARMLESS,
                aliases=["chia seed"],
            ),
            CanonicalIngredient(
                id="ing-flax-seeds",
                canonical_name="flax seeds",
                tier=SeverityTier.HARMLESS,
                aliases=["flax seed", "flaxseed", "linseed"],
            ),
            CanonicalIngredient(
                id="ing-black-currant",
                canonical_name="black currant",
                tier=SeverityTier.HARMLESS,
                aliases=["black currants", "blackcurrant", "blackcurrants"],
            ),
            CanonicalIngredient(
                id="ing-strawberry-powder",
                canonical_name="strawberry powder",
                tier=SeverityTier.HARMLESS,
                aliases=["strawberries", "strawberry", "dried strawberries", "freeze dried strawberries"],
            ),
            CanonicalIngredient(
                id="ing-rosemary-extract",
                canonical_name="rosemary extract",
                tier=SeverityTier.HARMLESS,
                aliases=["rosemary"],
            ),
        ]

        for ing in seed_ingredients:
            self.register(ing)
        self._rebuild_sorted_aliases()

    def register(self, ingredient: CanonicalIngredient):
        self._ingredients[ingredient.id] = ingredient
        self._alias_map[ingredient.canonical_name.strip().lower()] = ingredient.id
        for alias in ingredient.aliases:
            self._alias_map[alias.strip().lower()] = ingredient.id
        self._rebuild_sorted_aliases()

    def find_ingredient(self, query: str) -> Optional[CanonicalIngredient]:
        """Two-Stage Matcher per ADR 0005:
        Stage 1: O(1) Exact lowercase hash lookup.
        Stage 2: Whole-word boundary lookup (\b<alias>\b) longest-first.
        """
        if not query or not query.strip():
            return None

        cleaned = query.strip().lower()

        # Stage 1: Exact O(1) hash lookup
        if cleaned in self._alias_map:
            ing_id = self._alias_map[cleaned]
            return self._ingredients.get(ing_id)

        # Check punctuation-stripped or normalized E/INS-number (e.g. E-621 -> e621, 332 -> e332)
        normalized = cleaned.replace("-", "").replace(" ", "")
        ins_match = re.fullmatch(r"(?:e|ins)?(\d{3,4}[a-z]?)", normalized)
        candidate_keys = (
            [normalized, ins_match.group(1), f"e{ins_match.group(1)}", f"ins{ins_match.group(1)}"]
            if ins_match
            else [normalized]
        )
        for key in candidate_keys:
            if key in self._alias_map:
                return self._ingredients.get(self._alias_map[key])
        for alias, ing_id in self._alias_map.items():
            alias_norm = alias.replace("-", "").replace(" ", "")
            if (len(alias) >= 4 or ins_match) and alias_norm in candidate_keys:
                return self._ingredients.get(ing_id)

        # Stage 2: Whole-word boundary lookup (\b<alias>\b) sorted longest-first
        for alias, ing_id in self._sorted_aliases:
            if len(alias) < 3:
                continue
            if re.search(r"\b" + re.escape(alias) + r"\b", cleaned):
                return self._ingredients.get(ing_id)

        return None

    def curate_ingredient(
        self,
        ingredient_id: str,
        new_tier: SeverityTier,
        curator_id: str,
        citation_url: str,
        notes: Optional[str] = None,
    ) -> bool:
        """In-place hot update of canonical ingredient tier in memory."""
        if ingredient_id in self._ingredients:
            self._ingredients[ingredient_id].tier = new_tier
            return True
        return False

    def increment_scan_frequency(self, ingredient_id: str, count: int = 1) -> None:
        """Increment scan_frequency counter in memory."""
        if ingredient_id in self._ingredients:
            self._ingredients[ingredient_id].scan_frequency += count

    def persist_ingredients_to_supabase(self, targets: List[CanonicalIngredient]) -> None:
        """Batch-persist multiple CanonicalIngredient rows to Supabase if configured."""
        if not targets:
            return
        url = os.environ.get("SUPABASE_URL")
        key = os.environ.get("SUPABASE_SERVICE_KEY")
        if url and key:
            try:
                from supabase import create_client
                client = create_client(url, key)
                payload = [
                    {
                        "id": t.id,
                        "canonical_name": t.canonical_name,
                        "tier": t.tier.value if t.tier else None,
                        "allergen_tag": t.allergen_tag,
                        "animal_derived": t.animal_derived,
                        "sugar_related": t.sugar_related,
                    }
                    for t in targets
                ]
                client.table("ingredients").upsert(payload).execute()
            except Exception:
                pass

    def persist_ingredient_to_supabase(self, target: CanonicalIngredient) -> None:
        """Persist a single CanonicalIngredient row to Supabase if configured."""
        self.persist_ingredients_to_supabase([target])

    def save_gemini_classification(
        self,
        canonical_name: str,
        tier: SeverityTier,
        sugar_related: bool = False,
        animal_derived: bool = False,
        allergen_tag: Optional[str] = None,
        persist: bool = True,
    ) -> CanonicalIngredient:
        """Persist a Gemini-reviewed ingredient tier in memory and (optionally) Supabase."""
        import hashlib

        existing = self.find_ingredient(canonical_name)
        if existing:
            existing.tier = tier
            if sugar_related:
                existing.sugar_related = True
            if animal_derived:
                existing.animal_derived = True
            if allergen_tag and not existing.allergen_tag:
                existing.allergen_tag = allergen_tag
            target = existing
        else:
            slug = re.sub(r"[^a-z0-9]+", "-", canonical_name.strip().lower()).strip("-")[:32] or "item"
            digest = hashlib.sha1(canonical_name.strip().lower().encode("utf-8")).hexdigest()[:6]
            target = CanonicalIngredient(
                id=f"ing-{slug}-{digest}",
                canonical_name=canonical_name.strip().lower(),
                tier=tier,
                allergen_tag=allergen_tag,
                animal_derived=animal_derived,
                sugar_related=sugar_related,
                aliases=[],
            )
            self.register(target)

        if persist:
            self.persist_ingredient_to_supabase(target)

        return target

    # Backward-compatible alias
    lookup = find_ingredient


default_knowledge_base = KnowledgeBase()


def get_knowledge_base() -> KnowledgeBase:
    return default_knowledge_base
