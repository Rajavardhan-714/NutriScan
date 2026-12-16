import logging
import os
from typing import List, Optional
from backend.app.domain.allergens import canonicalize_allergen, canonicalize_allergens
from backend.app.domain.avoid_list import (
    AVOID_FLAG,
    find_avoid_match,
    normalize_avoid_ingredients,
)
from backend.app.domain.knowledge_base import KnowledgeBase
from backend.app.domain.models import (
    DietaryProfile,
    ParsedItem,
    ScanResult,
    SeverityTier,
    TIER_PENALTIES,
)

logger = logging.getLogger(__name__)

# Worst-case assumption used in scoring v2 for unknown/unreviewed ingredients.
UNKNOWN_WORST_CASE_TIER = SeverityTier.HIGH


def get_scoring_version() -> str:
    """Read SCORING_VERSION at call time ('v1' default, 'v2'/'v3' opt-in)."""
    raw = os.environ.get("SCORING_VERSION", "v1").strip().lower()
    if raw in ("v1", "v2", "v3"):
        return raw
    logger.warning("Invalid SCORING_VERSION=%r; falling back to 'v1'.", raw)
    return "v1"


def _position_weight(index: int, total: int) -> float:
    """Descending-weight multiplier: top ingredients weigh more than trace ingredients."""
    if total < 4:
        return 1.0
    ratio = index / max(1, total - 1)
    if ratio <= 0.25:
        return 1.25
    if ratio >= 0.75:
        return 0.75
    return 1.0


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

        version = get_scoring_version()
        is_v2 = version == "v2"
        is_v3 = version == "v3"
        has_range = is_v2 or is_v3

        total_penalties = 0
        allergen_alerts = set()
        # Canonicalize both sides of the comparison: the UI, Gemini, and the
        # knowledge base each spell the Major 9 allergens differently.
        user_allergies = set(canonicalize_allergens(profile.allergies))
        has_user_allergies = bool(user_allergies)
        avoid_terms = normalize_avoid_ingredients(profile.avoid_ingredients)
        avoid_matched_terms = set()
        avoid_matched_any = False

        processed_items: List[ParsedItem] = []
        unknown_count = 0
        total_items = len(items)
        max_weighted_penalty = 0.0

        for idx, original_item in enumerate(items):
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
            base_penalty = TIER_PENALTIES.get(applied_tier, 0)
            if is_v3:
                weight = _position_weight(idx, total_items)
                if applied_tier not in (SeverityTier.UNKNOWN, SeverityTier.UNCURATED):
                    max_weighted_penalty += TIER_PENALTIES[UNKNOWN_WORST_CASE_TIER] * weight
                item_penalty = max(1, round(base_penalty * weight)) if base_penalty > 0 else 0
            else:
                item_penalty = base_penalty

            # 2. Vegan adjustment: Animal-derived items get "Not vegan" flag;
            #    v1 also adds +15 penalty, v2/v3 leave the score unaffected.
            if profile.is_vegan and item.animal_derived:
                if not has_range:
                    item_penalty += 15
                if "Not vegan" not in item.flags:
                    item.flags.append("Not vegan")

            # 3. Allergy check (canonical tags on both sides)
            item_allergen = canonicalize_allergen(item.allergen_tag)
            if item_allergen is not None and item_allergen in user_allergies:
                allergen_alerts.add(item.allergen_tag)
                if f"Allergen conflict: {item.allergen_tag}" not in item.flags:
                    item.flags.append(f"Allergen conflict: {item.allergen_tag}")

            # 4. Personal avoid-list check (preference, not a medical allergy)
            matched_avoid_term = find_avoid_match(item, avoid_terms, self.kb) if avoid_terms else None
            if matched_avoid_term:
                avoid_matched_any = True
                avoid_matched_terms.add(matched_avoid_term)
                if AVOID_FLAG not in item.flags:
                    item.flags.append(AVOID_FLAG)

            item.may_contain_allergens = bool(
                has_user_allergies and applied_tier in (SeverityTier.UNCURATED, SeverityTier.UNKNOWN)
            )
            item.penalty = item_penalty
            total_penalties += item_penalty
            processed_items.append(item)

        # Base score calculation:
        # - v1/v2: 100 - sum(penalties), clamped to [0, 100]
        # - v3: normalized percentage safety across known items (0% to 100%, never negative on long lists)
        if is_v3:
            if max_weighted_penalty > 0:
                base_score = max(0, min(100, round(100 * (1 - (total_penalties / max_weighted_penalty)))))
            else:
                base_score = 100
        else:
            base_score = max(0, min(100, 100 - total_penalties))

        # Allergy cap (and optional strict avoid-list cap): v1 and v3 cap at 40 when
        # base_score > 40; v2 treats allergens/avoids as a gate only, never a cap.
        avoid_cap_requested = bool(profile.avoid_strict and avoid_matched_any)
        if has_range:
            if is_v3:
                cap_applied = bool((allergen_alerts or avoid_cap_requested) and base_score > 40)
                final_score = 40 if cap_applied else base_score
            else:
                cap_applied = False
                final_score = base_score
            score_max: Optional[int] = final_score
            worst_case_penalty = total_penalties + (
                unknown_count * TIER_PENALTIES[UNKNOWN_WORST_CASE_TIER]
            )
            if is_v3:
                worst_case_max = max_weighted_penalty + (
                    unknown_count * TIER_PENALTIES[UNKNOWN_WORST_CASE_TIER]
                )
                score_min: Optional[int] = (
                    max(0, min(100, round(100 * (1 - (worst_case_penalty / worst_case_max)))))
                    if worst_case_max > 0
                    else 100
                )
                if cap_applied:
                    score_min = min(score_min, final_score)
            else:
                score_min = max(0, min(100, 100 - worst_case_penalty))
        else:
            cap_applied = bool((allergen_alerts or avoid_cap_requested) and base_score > 40)
            final_score = 40 if cap_applied else base_score
            score_min = None
            score_max = None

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
            avoid_matches=sorted(avoid_matched_terms),
            incomplete_analysis=incomplete_analysis,
            scoring_version=version,
            score_min=score_min,
            score_max=score_max,
        )
