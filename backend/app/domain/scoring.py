from typing import List, Optional
from backend.app.domain.models import (
    DietaryProfile,
    ParsedItem,
    ScanResult,
    SeverityTier,
    TIER_PENALTIES,
)
from backend.app.domain.knowledge_base import KnowledgeBase


class ScoringEngine:
    def __init__(self, knowledge_base: Optional[KnowledgeBase] = None):
        self.kb = knowledge_base

    def calculate_score(
        self,
        items: List[ParsedItem],
        profile: Optional[DietaryProfile] = None,
    ) -> ScanResult:
        if not items:
            raise ValueError("no_ingredients")

        if profile is None:
            profile = DietaryProfile()

        total_penalties = 0
        allergen_alerts = set()
        user_allergies = [a.strip().lower() for a in profile.allergies if a.strip()]
        has_user_allergies = len(user_allergies) > 0

        processed_items: List[ParsedItem] = []
        unknown_count = 0

        for original_item in items:
            item = original_item.model_copy(deep=True)
            applied_tier = item.tier

            if (item.tier in (SeverityTier.UNKNOWN, SeverityTier.UNCURATED)) and "Precautionary / Traces" not in item.flags:
                unknown_count += 1

            if item.tier == SeverityTier.UNCURATED and "Unreviewed" not in item.flags:
                item.flags.append("Unreviewed")

            # 1. Diabetic adjustment: Sugar-related ingredients move up one tier
            if profile.is_diabetic and item.sugar_related:
                if applied_tier == SeverityTier.LOW:
                    applied_tier = SeverityTier.MODERATE
                    item.flags.append("Diabetic: elevated to Moderate")
                elif applied_tier == SeverityTier.MODERATE:
                    applied_tier = SeverityTier.HIGH
                    item.flags.append("Diabetic: elevated to High")

            item.tier_applied = applied_tier
            item_penalty = TIER_PENALTIES.get(applied_tier, 0)

            # 2. Vegan adjustment: Animal-derived ingredients get +15 penalty and "Not vegan" flag
            if profile.is_vegan and item.animal_derived:
                item_penalty += 15
                if "Not vegan" not in item.flags:
                    item.flags.append("Not vegan")

            # 3. Allergy check
            if item.allergen_tag and item.allergen_tag.strip().lower() in user_allergies:
                allergen_alerts.add(item.allergen_tag)
                if f"Allergen conflict: {item.allergen_tag}" not in item.flags:
                    item.flags.append(f"Allergen conflict: {item.allergen_tag}")

            item.may_contain_allergens = bool(
                has_user_allergies and applied_tier in (SeverityTier.UNCURATED, SeverityTier.UNKNOWN)
            )
            item.penalty = item_penalty
            total_penalties += item_penalty
            processed_items.append(item)

        # Base score calculation: 100 - sum(penalties), clamped to [0, 100]
        base_score = max(0, min(100, 100 - total_penalties))

        # Allergy cap: Non-inflating cap min(40, max(0, 100 - penalties))
        cap_applied = bool(allergen_alerts and base_score > 40)
        final_score = 40 if cap_applied else base_score

        # Incomplete analysis check: >= 30% unknown
        incomplete_analysis = False
        if len(items) > 0:
            unknown_ratio = unknown_count / len(items)
            if unknown_ratio >= 0.30:
                incomplete_analysis = True

        return ScanResult(
            score=final_score,
            penalty_total=total_penalties,
            cap_applied=cap_applied,
            items=processed_items,
            allergen_alerts=sorted(list(allergen_alerts)),
            incomplete_analysis=incomplete_analysis,
        )
