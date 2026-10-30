"""
Tests for Open Food Facts Ingestion Pipeline
Verifies PRD data model compliance, invariants, allergen mappings, and alias deduplication.
"""
from typing import Any, Dict, List
import pytest
from data.ingest_off import (
    process_ingredients_and_aliases,
    create_test_set,
    make_ingredient_id,
    ALLERGEN_TAG_MAP,
)


@pytest.fixture
def sample_products() -> List[Dict[str, Any]]:
    return [
        {
            "code": "8901030000001",
            "ingredients_text": "Milk solids, sugar, cocoa butter, emulsifier (soy lecithin)",
            "countries_tags": ["en:india"],
            "allergens_tags": ["en:milk", "en:soybeans"],
            "ingredients_analysis_tags": ["en:vegetarian"],
            "ingredients_tags": ["en:milk-solids", "en:sugar", "en:cocoa-butter"],
        },
        {
            "code": "8901030000002",
            "ingredients_text": "Wheat flour, palm oil, salt, yeast, raising agent",
            "countries_tags": ["en:india"],
            "allergens_tags": ["en:gluten"],
            "ingredients_analysis_tags": ["en:vegan"],
            "ingredients_tags": ["en:wheat-flour", "en:palm-oil", "en:salt"],
        },
        {
            "code": "8901030000003",
            "ingredients_text": "Peanuts, glucose syrup, almonds, whey protein concentrate, gelatin",
            "countries_tags": ["en:india"],
            "allergens_tags": ["en:peanuts", "en:nuts"],
            "ingredients_analysis_tags": ["en:non-vegetarian"],
            "ingredients_tags": ["en:peanuts", "en:glucose-syrup", "en:almonds", "en:whey-protein", "en:gelatin"],
        },
    ]


def test_tier_is_always_null_for_all_ingredients(sample_products):
    """PRD A3 & A4: The LLM and ingestion never set tiers. Must strictly be NULL."""
    ingredients, _ = process_ingredients_and_aliases(sample_products)
    assert len(ingredients) > 0
    for ing in ingredients:
        assert ing["tier"] is None, f"Ingredient {ing['canonical_name']} had non-null tier: {ing['tier']}"


def test_alias_uniqueness_invariant(sample_products):
    """Postgres 21000 guard: Each alias string must appear strictly once in aliases_list."""
    _, aliases = process_ingredients_and_aliases(sample_products)
    alias_names = [a["alias"] for a in aliases]
    assert len(alias_names) == len(set(alias_names)), "Duplicate alias keys found in aliases_list!"


def test_canonical_self_aliases_exist(sample_products):
    """Every canonical ingredient must have an alias pointing to its own ingredient_id."""
    ingredients, aliases = process_ingredients_and_aliases(sample_products)
    alias_map = {a["alias"]: a["ingredient_id"] for a in aliases}
    for ing in ingredients:
        c_name = ing["canonical_name"]
        assert c_name in alias_map, f"Missing self-alias for canonical ingredient: {c_name}"
        assert alias_map[c_name] == ing["id"], f"Self-alias for {c_name} does not match ing id: {ing['id']}"


def test_allergen_tag_mapping(sample_products):
    """Verifies that allergen tags from Major 9 map correctly."""
    ingredients, _ = process_ingredients_and_aliases(sample_products)
    ing_map = {ing["canonical_name"]: ing for ing in ingredients}

    # Milk should be tagged as milk allergen
    milk_matches = [ing for name, ing in ing_map.items() if "milk" in name]
    assert any(m["allergen_tag"] == "milk" for m in milk_matches)

    # Peanuts should be tagged as peanuts allergen
    peanut_matches = [ing for name, ing in ing_map.items() if "peanut" in name]
    assert any(m["allergen_tag"] == "peanuts" for m in peanut_matches)


def test_animal_derived_detection(sample_products):
    """Known animal sources (whey, gelatin, milk) must be tagged True; plant sources must not guess True."""
    ingredients, _ = process_ingredients_and_aliases(sample_products)
    ing_map = {ing["canonical_name"]: ing for ing in ingredients}

    # Gelatin is strictly animal-derived
    gelatin_matches = [ing for name, ing in ing_map.items() if "gelatin" in name]
    assert any(m["animal_derived"] is True for m in gelatin_matches)

    # Salt is mineral, not animal derived
    salt_matches = [ing for name, ing in ing_map.items() if "salt" in name]
    if salt_matches:
        assert salt_matches[0]["animal_derived"] is None


def test_sugar_related_detection(sample_products):
    """Sugar and syrup ingredients must be marked sugar_related=True."""
    ingredients, _ = process_ingredients_and_aliases(sample_products)
    ing_map = {ing["canonical_name"]: ing for ing in ingredients}

    sugar_matches = [ing for name, ing in ing_map.items() if "sugar" in name]
    assert any(m["sugar_related"] is True for m in sugar_matches)

    syrup_matches = [ing for name, ing in ing_map.items() if "syrup" in name]
    assert any(m["sugar_related"] is True for m in syrup_matches)


def test_create_test_set_reproducibility():
    """Test set generator must deterministically yield exactly 30 rows with non-empty text."""
    dummy_products = [
        {"code": f"code_{i}", "ingredients_text": f"Ingredient list #{i}"}
        for i in range(100)
    ]
    test_set_1 = create_test_set(dummy_products, count=30, seed=42)
    test_set_2 = create_test_set(dummy_products, count=30, seed=42)

    assert len(test_set_1) == 30
    assert test_set_1 == test_set_2
    for item in test_set_1:
        assert item["ingredients_text"].strip()
