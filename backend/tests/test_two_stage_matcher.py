"""
Tests for Two-Stage Matcher (Ticket 02)
Stage 1: O(1) Exact Hash Lookup
Stage 2: Whole-word boundary lookup (\b<alias>\b) longest-first
"""
import pytest
from backend.app.domain.knowledge_base import KnowledgeBase
from backend.app.domain.models import CanonicalIngredient, SeverityTier


@pytest.fixture
def test_kb() -> KnowledgeBase:
    kb = KnowledgeBase()
    # Explicitly register known ingredients to test collision edge cases
    kb.register(
        CanonicalIngredient(
            id="ing-nut",
            canonical_name="tree nut",
            tier=SeverityTier.LOW,
            allergen_tag="tree nuts",
            aliases=["nut", "nuts"],
        )
    )
    kb.register(
        CanonicalIngredient(
            id="ing-peanut",
            canonical_name="peanut",
            tier=SeverityTier.LOW,
            allergen_tag="peanuts",
            aliases=["peanuts", "roasted peanuts"],
        )
    )
    kb.register(
        CanonicalIngredient(
            id="ing-chicken",
            canonical_name="chicken",
            tier=SeverityTier.UNCURATED,
            animal_derived=True,
            aliases=["chicken meat", "poultry"],
        )
    )
    kb.register(
        CanonicalIngredient(
            id="ing-oil",
            canonical_name="cooking oil",
            tier=SeverityTier.LOW,
            aliases=["oil"],
        )
    )
    return kb


def test_stage_1_exact_lookup(test_kb):
    """Exact verbatim match executes in Stage 1 O(1) lookup."""
    res = test_kb.find_ingredient("peanut")
    assert res is not None
    assert res.canonical_name == "peanut"
    assert res.allergen_tag == "peanuts"

    res_alias = test_kb.find_ingredient("peanuts")
    assert res_alias is not None
    assert res_alias.canonical_name == "peanut"


def test_stage_2_word_boundary_fallback(test_kb):
    """Descriptive text matches via word-boundary fallback without substring collisions."""
    # 'organic roasted peanuts' should match 'roasted peanuts' -> peanut
    res = test_kb.find_ingredient("organic roasted peanuts")
    assert res is not None
    assert res.canonical_name == "peanut"
    assert res.allergen_tag == "peanuts"

    # 'boiled chicken breast' should match 'chicken'
    res_chicken = test_kb.find_ingredient("boiled chicken breast")
    assert res_chicken is not None
    assert res_chicken.canonical_name == "chicken"
    assert res_chicken.animal_derived is True


def test_substring_trap_peanuts_never_matches_nuts(test_kb):
    """Peanuts contains 'nuts' as substring, but word boundary matching must prevent collision."""
    res = test_kb.find_ingredient("peanuts")
    assert res is not None
    assert res.canonical_name == "peanut"
    assert res.allergen_tag == "peanuts"
    assert res.allergen_tag != "tree nuts"


def test_substring_trap_boiled_never_matches_oil(test_kb):
    """'boiled' contains 'oil', but word-boundary must NOT match cooking oil."""
    res = test_kb.find_ingredient("boiled eggs")
    if res is not None:
        assert res.canonical_name != "cooking oil"
