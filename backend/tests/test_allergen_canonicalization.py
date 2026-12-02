"""Allergen canonicalization: unit and integration tests.

Safety-critical: a missed allergen match can cause anaphylaxis. These tests pin
the mapping between the frontend chip ids, the Gemini/knowledge-base tags, and
the Open Food Facts ingest tags so every FDA Major 9 selection is detected.
"""

import pytest

from backend.app.domain.allergens import (
    ALLERGEN_ALIASES,
    CANONICAL_ALLERGENS,
    canonicalize_allergen,
    canonicalize_allergens,
    is_valid_allergen,
    normalize_allergen_key,
    normalize_profile_allergies,
)
from backend.app.domain.models import DietaryProfile, ParsedItem, SeverityTier
from backend.app.domain.scoring import ScoringEngine


MAJOR_9 = {
    "milk",
    "egg",
    "fish",
    "shellfish",
    "tree nut",
    "peanut",
    "wheat",
    "soy",
    "sesame",
}

# frontend chip id -> canonical tag
FRONTEND_TO_CANONICAL = {
    "milk": "milk",
    "eggs": "egg",
    "fish": "fish",
    "crustaceans": "shellfish",
    "tree nuts": "tree nut",
    "peanuts": "peanut",
    "wheat": "wheat",
    "soybeans": "soy",
    "sesame": "sesame",
}


# ---------------------------------------------------------------------------
# Unit tests: vocabulary + canonicalize_allergen
# ---------------------------------------------------------------------------


def test_canonical_vocabulary_is_exactly_the_fda_major_9():
    assert set(CANONICAL_ALLERGENS) == MAJOR_9
    assert len(CANONICAL_ALLERGENS) == 9


@pytest.mark.parametrize("chip_id,expected", sorted(FRONTEND_TO_CANONICAL.items()))
def test_canonicalize_frontend_chip_id(chip_id, expected):
    assert canonicalize_allergen(chip_id) == expected


@pytest.mark.parametrize("canonical", sorted(MAJOR_9))
def test_canonicalize_is_idempotent_for_canonical_tags(canonical):
    assert canonicalize_allergen(canonical) == canonical


@pytest.mark.parametrize(
    "alias,expected",
    [
        ("eggs", "egg"),
        ("crustaceans", "shellfish"),
        ("crustacean shellfish", "shellfish"),
        ("tree nuts", "tree nut"),
        ("nuts", "tree nut"),
        ("peanuts", "peanut"),
        ("groundnut", "peanut"),
        ("groundnuts", "peanut"),
        ("soybeans", "soy"),
        ("soya", "soy"),
        ("sesame seeds", "sesame"),
        ("gluten", "wheat"),
        ("dairy", "milk"),
    ],
)
def test_canonicalize_off_and_legacy_aliases(alias, expected):
    assert canonicalize_allergen(alias) == expected


@pytest.mark.parametrize(
    "raw,expected",
    [
        ("  PEANUTS  ", "peanut"),
        ("Tree   Nuts", "tree nut"),
        ("tree-nuts", "tree nut"),
        ("tree_nuts", "tree nut"),
        ("Soy-Bean", "soy"),
        ("\tSesame\n", "sesame"),
    ],
)
def test_canonicalize_ignores_case_whitespace_and_separators(raw, expected):
    assert canonicalize_allergen(raw) == expected


@pytest.mark.parametrize("raw", [None, "", "   ", "strawberry", "not an allergen"])
def test_canonicalize_returns_none_for_blank_or_unknown(raw):
    assert canonicalize_allergen(raw) is None


def test_normalize_allergen_key_collapses_separators():
    assert normalize_allergen_key("  Tree--Nuts ") == "tree nuts"
    assert normalize_allergen_key("SOY_BEANS") == "soy beans"


def test_aliases_map_onto_canonical_tags_only():
    assert set(ALLERGEN_ALIASES.values()) == MAJOR_9


# ---------------------------------------------------------------------------
# Unit tests: canonicalize_allergens / is_valid_allergen / normalize_profile
# ---------------------------------------------------------------------------


def test_canonicalize_allergens_dedupes_and_skips_invalid():
    result = canonicalize_allergens(
        ["peanuts", "peanut", "  PEANUT ", "soybeans", "strawberry", ""]
    )
    assert result == ["peanut", "soy"]


def test_canonicalize_allergens_accepts_empty_iterable():
    assert canonicalize_allergens([]) == []


def test_canonicalize_allergens_treats_a_bare_string_as_one_value():
    assert canonicalize_allergens("peanuts") == ["peanut"]


def test_normalize_profile_allergies_treats_a_bare_string_as_one_value():
    assert normalize_profile_allergies("peanuts") == ["peanut"]


@pytest.mark.parametrize(
    "value,expected",
    [
        ("peanuts", True),
        ("PEANUT", True),
        ("crustaceans", True),
        ("strawberry", False),
        ("", False),
        (None, False),
    ],
)
def test_is_valid_allergen(value, expected):
    assert is_valid_allergen(value) is expected


def test_normalize_profile_allergies_canonicalizes_and_dedupes():
    assert normalize_profile_allergies(["Peanuts", "peanut", "Soybeans"]) == [
        "peanut",
        "soy",
    ]


def test_normalize_profile_allergies_allows_empty_list():
    assert normalize_profile_allergies([]) == []


def test_normalize_profile_allergies_rejects_unknown_with_actionable_message():
    with pytest.raises(ValueError) as excinfo:
        normalize_profile_allergies(["peanuts", "strawberry"])
    message = str(excinfo.value)
    assert "Invalid allergen" in message
    assert "strawberry" in message
    assert "Major 9" in message


# ---------------------------------------------------------------------------
# Integration: ScoringEngine must alert across every vocabulary pair
# ---------------------------------------------------------------------------


def _allergen_item(tag: str) -> ParsedItem:
    return ParsedItem(
        raw_name="test ingredient",
        canonical_name="test ingredient",
        tier=SeverityTier.LOW,
        allergen_tag=tag,
    )


@pytest.mark.parametrize("chip_id,canonical_tag", sorted(FRONTEND_TO_CANONICAL.items()))
def test_scoring_detects_frontend_selection_against_gemini_tag(chip_id, canonical_tag):
    """The bug: 'Peanuts' selected in the UI must match the 'peanut' KB tag."""
    engine = ScoringEngine()
    result = engine.calculate_score(
        [_allergen_item(canonical_tag)],
        profile=DietaryProfile(allergies=[chip_id]),
    )

    assert result.allergen_alerts, f"{chip_id} did not alert on tag {canonical_tag!r}"
    assert result.cap_applied is True
    assert result.score == 40


@pytest.mark.parametrize(
    "chip_id,off_tag",
    [
        ("eggs", "eggs"),
        ("crustaceans", "crustaceans"),
        ("tree nuts", "tree nuts"),
        ("peanuts", "peanuts"),
        ("soybeans", "soy"),
    ],
)
def test_scoring_detects_frontend_selection_against_off_ingest_tag(chip_id, off_tag):
    engine = ScoringEngine()
    result = engine.calculate_score(
        [_allergen_item(off_tag)],
        profile=DietaryProfile(allergies=[chip_id]),
    )

    assert result.allergen_alerts
    assert result.score == 40


@pytest.mark.parametrize("chip_id,canonical_tag", sorted(FRONTEND_TO_CANONICAL.items()))
def test_scoring_detects_legacy_profile_values(chip_id, canonical_tag):
    """Profiles saved before the fix may contain any accepted spelling."""
    engine = ScoringEngine()
    result = engine.calculate_score(
        [_allergen_item(canonical_tag)],
        profile=DietaryProfile(allergies=[chip_id.upper()]),
    )

    assert result.allergen_alerts
    assert result.score == 40


def test_scoring_matches_when_item_tag_and_profile_have_different_casing():
    engine = ScoringEngine()
    result = engine.calculate_score(
        [_allergen_item("  Peanuts ")],
        profile=DietaryProfile(allergies=["Peanut"]),
    )

    assert result.allergen_alerts == ["  Peanuts "]
    assert result.score == 40


def test_scoring_does_not_raise_false_positive_for_different_allergen():
    engine = ScoringEngine()
    result = engine.calculate_score(
        [_allergen_item("peanut")],
        profile=DietaryProfile(allergies=["milk"]),
    )

    assert result.allergen_alerts == []
    assert result.cap_applied is False
    assert result.score == 98


def test_scoring_ignores_blank_and_unknown_profile_allergens():
    engine = ScoringEngine()
    result = engine.calculate_score(
        [_allergen_item("peanut")],
        profile=DietaryProfile(allergies=["   ", "strawberry"]),
    )

    assert result.allergen_alerts == []
    assert result.score == 98


def test_scoring_dedupes_alerts_across_equivalent_tags():
    engine = ScoringEngine()
    result = engine.calculate_score(
        [_allergen_item("peanut"), _allergen_item("peanuts")],
        profile=DietaryProfile(allergies=["peanuts"]),
    )

    # Both items match; the set of alerts contains both raw spellings.
    assert set(result.allergen_alerts) == {"peanut", "peanuts"}
    assert all("Allergen conflict" in f for item in result.items for f in item.flags)
