"""
Tests for Uncurated Tier Scoring Integration & Incomplete Analysis Advisory (Ticket 03)
"""
import pytest
from backend.app.domain.models import (
    DietaryProfile,
    ParsedItem,
    SeverityTier,
)
from backend.app.domain.scoring import ScoringEngine


@pytest.fixture
def scoring_engine() -> ScoringEngine:
    return ScoringEngine()


def test_uncurated_tier_has_zero_base_penalty(scoring_engine):
    """Ingredients with tier == UNCURATED must incur 0 penalty points."""
    items = [
        ParsedItem(
            raw_name="xanthan gum",
            canonical_name="xanthan gum",
            tier=SeverityTier.UNCURATED,
            parent=None,
        )
    ]
    result = scoring_engine.calculate_score(items)
    assert result.score == 100
    assert result.items[0].penalty == 0
    assert "Unreviewed" in result.items[0].flags


def test_uncurated_items_trigger_incomplete_analysis_at_30_percent(scoring_engine):
    """When >= 30% of items are uncurated or unknown, incomplete_analysis must be True."""
    # 3 items: 1 Low (-2 penalty), 1 High (-20 penalty), 1 Uncurated (0 penalty, 33% uncurated)
    items = [
        ParsedItem(raw_name="apple", canonical_name="apple", tier=SeverityTier.LOW),
        ParsedItem(raw_name="preservative", canonical_name="preservative", tier=SeverityTier.HIGH),
        ParsedItem(raw_name="thickener", canonical_name="thickener", tier=SeverityTier.UNCURATED),
    ]
    result = scoring_engine.calculate_score(items)
    # Penalties: 2 + 20 + 0 = 22. Score = 100 - 22 = 78.
    assert result.score == 78
    assert result.incomplete_analysis is True, "Expected incomplete_analysis=True for 33% uncurated items"


def test_uncurated_items_with_allergens_still_trigger_allergy_cap(scoring_engine):
    """If an uncurated item carries an allergen tag matching user profile, allergy cap applies."""
    items = [
        ParsedItem(
            raw_name="peanut flour",
            canonical_name="peanut flour",
            tier=SeverityTier.UNCURATED,
            allergen_tag="peanuts",
        )
    ]
    profile = DietaryProfile(allergies=["peanuts"])
    result = scoring_engine.calculate_score(items, profile)
    # Allergen alert caps score at 40
    assert result.score == 40
    assert "peanuts" in result.allergen_alerts
    assert any("Allergen conflict" in f for f in result.items[0].flags)
