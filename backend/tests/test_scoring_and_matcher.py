import pytest
from backend.app.domain.models import CanonicalIngredient, DietaryProfile, SeverityTier
from backend.app.domain.knowledge_base import KnowledgeBase
from backend.app.domain.parser import IngredientParser
from backend.app.domain.scoring import ScoringEngine


def test_alias_resolution():
    kb = KnowledgeBase()
    parser = IngredientParser(kb)

    # E621, MSG, and monosodium glutamate must all resolve to the same canonical ingredient
    item_e621 = parser.parse_item("E621")
    item_msg = parser.parse_item("MSG")
    item_full = parser.parse_item("monosodium glutamate")

    assert item_e621.canonical_name == "monosodium glutamate"
    assert item_msg.canonical_name == "monosodium glutamate"
    assert item_full.canonical_name == "monosodium glutamate"
    assert item_e621.tier == SeverityTier.MODERATE


def test_recursive_nested_parenthetical_unpacking():
    kb = KnowledgeBase()
    parser = IngredientParser(kb)

    raw_text = "Milk Chocolate (sugar, cocoa butter, milk, soy lecithin)"
    parsed_items = parser.parse_label(raw_text)

    # The parser should extract child ingredients with parent hierarchy
    names = [item.raw_name for item in parsed_items]
    assert "sugar" in names
    assert "cocoa butter" in names
    assert "milk" in names
    assert "soy lecithin" in names

    # Verify parent context is retained
    milk_item = next(item for item in parsed_items if item.raw_name == "milk")
    assert milk_item.parent == "Milk Chocolate"
    assert milk_item.allergen_tag == "milk"


def test_prd_worked_example_baseline_score():
    """PRD Section 5 worked example:
    sugar (Moderate), palm oil (Low), E621 (Moderate), E150d (Moderate),
    soy lecithin (Low), natural flavour (Low).
    Penalties: 8 + 2 + 8 + 8 + 2 + 2 = 30 -> Score = 70
    """
    kb = KnowledgeBase()
    parser = IngredientParser(kb)
    engine = ScoringEngine(kb)

    ingredients = ["sugar", "palm oil", "E621", "E150d", "soy lecithin", "natural flavour"]
    items = [parser.parse_item(ing) for ing in ingredients]

    result = engine.calculate_score(items, profile=DietaryProfile())
    assert result.score == 70
    assert len(result.allergen_alerts) == 0
    assert result.incomplete_analysis is False


def test_prd_worked_example_diabetic_profile():
    """Diabetic profile:
    Sugar rises from Moderate (8) to High (20).
    Penalties: 20 + 2 + 8 + 8 + 2 + 2 = 42 -> Score = 58
    """
    kb = KnowledgeBase()
    parser = IngredientParser(kb)
    engine = ScoringEngine(kb)

    ingredients = ["sugar", "palm oil", "E621", "E150d", "soy lecithin", "natural flavour"]
    items = [parser.parse_item(ing) for ing in ingredients]

    profile = DietaryProfile(is_diabetic=True)
    result = engine.calculate_score(items, profile=profile)

    assert result.score == 58


def test_prd_worked_example_soy_allergy_profile():
    """Soy allergy:
    Soy lecithin matches allergen, score is capped at 40 and raises an allergen alert.
    """
    kb = KnowledgeBase()
    parser = IngredientParser(kb)
    engine = ScoringEngine(kb)

    ingredients = ["sugar", "palm oil", "E621", "E150d", "soy lecithin", "natural flavour"]
    items = [parser.parse_item(ing) for ing in ingredients]

    profile = DietaryProfile(allergies=["soy"])
    result = engine.calculate_score(items, profile=profile)

    assert result.score == 40
    assert "soy" in result.allergen_alerts or "Soy" in result.allergen_alerts


def test_non_inflating_allergy_cap():
    """If base score is below 40 due to high penalties,
    having an allergen must NOT boost the score to 40.
    Score = min(40, max(0, 100 - penalties))
    """
    kb = KnowledgeBase()
    parser = IngredientParser(kb)
    engine = ScoringEngine(kb)

    # 4 high severity ingredients (4 x 20 = 80 penalty) + 1 soy allergen (low, 2 penalty)
    # Total penalties = 82 -> Uncapped score = 18.
    # Result must be 18, NOT 40!
    ingredients = [
        "high risk chemical 1",
        "high risk chemical 2",
        "high risk chemical 3",
        "high risk chemical 4",
        "soy lecithin"
    ]
    # Register high risk chemicals as High tier using standard register method
    for i in range(1, 5):
        kb.register(CanonicalIngredient(
            id=f"test-chem-{i}",
            canonical_name=f"high risk chemical {i}",
            tier=SeverityTier.HIGH,
        ))

    items = [parser.parse_item(ing) for ing in ingredients]
    profile = DietaryProfile(allergies=["soy"])
    result = engine.calculate_score(items, profile=profile)

    assert result.score == 18
    assert len(result.allergen_alerts) > 0


def test_vegan_toggle_penalty():
    """Vegan toggle adds 15 points penalty and flags Not vegan."""
    kb = KnowledgeBase()
    parser = IngredientParser(kb)
    engine = ScoringEngine(kb)

    # gelatin is animal-derived, tier Moderate (8)
    items = [parser.parse_item("gelatin"), parser.parse_item("palm oil")]
    profile = DietaryProfile(is_vegan=True)

    # gelatin (8 + 15 = 23) + palm oil (2) = 25 penalty -> 75
    result = engine.calculate_score(items, profile=profile)

    assert result.score == 75
    assert any("Not vegan" in item.flags for item in result.items)


def test_incomplete_analysis_trigger():
    """>= 30% uncataloged ingredients triggers incomplete_analysis = True"""
    kb = KnowledgeBase()
    parser = IngredientParser(kb)
    engine = ScoringEngine(kb)

    # 3 unknown out of 6 ingredients = 50% >= 30%
    ingredients = [
        "sugar",
        "palm oil",
        "E621",
        "unknown_chem_x",
        "unknown_chem_y",
        "unknown_chem_z"
    ]
    items = [parser.parse_item(ing) for ing in ingredients]
    result = engine.calculate_score(items, profile=DietaryProfile())

    assert result.incomplete_analysis is True
    # Unknown ingredients should have tier UNKNOWN and 0 penalty
    assert result.score == 100 - (8 + 2 + 8)  # 82


def test_precautionary_allergen_statement():
    """Precautionary statements ('May contain traces of peanuts') trigger Allergen Alert and score cap."""
    kb = KnowledgeBase()
    parser = IngredientParser(kb)
    engine = ScoringEngine(kb)

    # Label with direct sugar and precautionary peanut warning
    raw_text = "sugar, palm oil, May contain traces of peanuts"
    items = parser.parse_label(raw_text)

    profile = DietaryProfile(allergies=["peanut"])
    result = engine.calculate_score(items, profile=profile)

    assert "peanut" in result.allergen_alerts
    assert result.score == 40  # 100 - (8 + 2) = 90 capped to 40
    precautionary_item = next(item for item in result.items if "peanut" in item.raw_name.lower())
    assert "Precautionary / Traces" in precautionary_item.flags

