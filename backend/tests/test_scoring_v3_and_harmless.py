import pytest
from unittest.mock import AsyncMock, MagicMock

from backend.app.domain.knowledge_base import KnowledgeBase
from backend.app.domain.models import DietaryProfile, SeverityTier
from backend.app.domain.parser import IngredientParser
from backend.app.domain.scoring import ScoringEngine
from backend.app.repositories.scan_repository import SupabaseScanRepository
from backend.app.services.pipeline import ScanPipeline
from backend.app.services.scan_store import ScanStore


def test_harmless_tier_has_zero_penalty():
    kb = KnowledgeBase()
    parser = IngredientParser(kb)
    engine = ScoringEngine(kb)

    items = [parser.parse_item(name) for name in ["Water", "Live Cultures", "Lactase"]]
    assert all(item.tier == SeverityTier.HARMLESS for item in items)

    result = engine.calculate_score(items, profile=DietaryProfile())
    assert result.score == 100
    assert result.penalty_total == 0
    assert all(item.penalty == 0 for item in result.items)


def test_bare_ins_codes_resolve_in_knowledge_base():
    kb = KnowledgeBase()
    for code in ("332", "INS 332", "E332", "270", "INS 270", "E270"):
        matched = kb.find_ingredient(code)
        assert matched is not None, f"Expected {code} to match in KnowledgeBase"
        assert matched.tier == SeverityTier.LOW


def test_v3_position_weighted_scoring(monkeypatch):
    monkeypatch.setenv("SCORING_VERSION", "v3")
    kb = KnowledgeBase()
    parser = IngredientParser(kb)
    engine = ScoringEngine(kb)

    # 4 items: index 0 (top 25% -> 1.25x), index 1-2 (mid -> 1.0x), index 3 (bottom 25% -> 0.75x)
    items = [parser.parse_item(n) for n in ["sugar", "water", "palm oil", "E621"]]
    result = engine.calculate_score(items, profile=DietaryProfile())

    assert result.scoring_version == "v3"
    # sugar (Moderate=8 * 1.25 = 10), water (Harmless=0), palm oil (Low=2 * 1.0 = 2), E621 (Moderate=8 * 0.75 = 6)
    # max_weighted_penalty = 20 * (1.25 + 1.0 + 1.0 + 0.75) = 80 -> round(100 * (1 - 18/80)) = 78
    penalties = [item.penalty for item in result.items]
    assert penalties == [10, 0, 2, 6]
    assert result.penalty_total == 18
    assert result.score == 78
    assert result.score_min == 78
    assert result.score_max == 78


def test_v3_long_list_never_drops_to_zero_on_low_ingredients(monkeypatch):
    monkeypatch.setenv("SCORING_VERSION", "v3")
    kb = KnowledgeBase()
    parser = IngredientParser(kb)
    engine = ScoringEngine(kb)

    items = [parser.parse_item("palm oil") for _ in range(25)]
    result = engine.calculate_score(items, profile=DietaryProfile())

    assert result.scoring_version == "v3"
    assert result.score == 90


@pytest.mark.anyio
async def test_pipeline_preserves_cream_from_milk_qualifier():
    kb = KnowledgeBase()
    store = ScanStore()
    scan = store.create_scan(b"fake-bytes", "image/jpeg")

    mock_gemini = MagicMock()
    mock_gemini.extract_ingredients = AsyncMock(
        return_value={
            "raw_text": "Skim Milk, Cream (From Milk), Water",
            "extracted_ingredients": [
                {"raw_name": "Skim Milk", "sub_ingredients": []},
                {"raw_name": "Cream", "sub_ingredients": ["From Milk"]},
                {"raw_name": "Water", "sub_ingredients": []},
            ],
        }
    )
    mock_gemini.classify_ingredients_batch = AsyncMock(return_value={})
    mock_gemini.explain_ingredient = AsyncMock(return_value="Plain explanation.")
    mock_gemini.explain_product = AsyncMock(return_value="Product summary.")

    repo = SupabaseScanRepository()
    repo.save_scan = AsyncMock(return_value=True)

    pipeline = ScanPipeline(
        scan_store=store,
        gemini_client=mock_gemini,
        knowledge_base=kb,
        scan_repository=repo,
    )

    events = [ev async for ev in pipeline.stream_scan(scan.id, profile=DietaryProfile())]
    parsed_event = next(ev for ev in events if ev.event_type == "ingredients_parsed")
    raw_names = [item["raw_name"] for item in parsed_event.data["items"]]

    assert "Cream (From Milk)" in raw_names
    assert "From Milk" not in raw_names


def test_v3_allergy_cap_applies_only_when_selected(monkeypatch):
    monkeypatch.setenv("SCORING_VERSION", "v3")
    kb = KnowledgeBase()
    parser = IngredientParser(kb)
    engine = ScoringEngine(kb)

    items = [parser.parse_item(n) for n in ["water", "soy lecithin", "sugar"]]
    res_none = engine.calculate_score(items, profile=DietaryProfile())
    assert res_none.allergen_alerts == []
    assert res_none.cap_applied is False
    assert res_none.score > 40

    res_soy = engine.calculate_score(items, profile=DietaryProfile(allergies=["soybeans"]))
    assert res_soy.allergen_alerts == ["soy"]
    assert res_soy.cap_applied is True
    assert res_soy.score == 40
    assert res_soy.score_max == 40
    assert res_soy.score_min <= 40


def test_cocoa_butter_is_plant_derived_not_animal_derived():
    """Cocoa butter is cocoa-bean fat; the old animal_derived=True flag was a data error."""
    kb = KnowledgeBase()
    matched = kb.find_ingredient("cocoa butter")
    assert matched is not None
    assert matched.canonical_name == "cocoa butter"
    assert matched.animal_derived is False

    parser = IngredientParser(kb)
    item = parser.parse_item("cocoa butter")
    assert item.animal_derived is False
    assert "Animal derived" not in item.flags


def test_v3_cocoa_butter_is_not_flagged_not_vegan(monkeypatch):
    monkeypatch.setenv("SCORING_VERSION", "v3")
    kb = KnowledgeBase()
    parser = IngredientParser(kb)
    engine = ScoringEngine(kb)

    item = parser.parse_item("cocoa butter")
    result = engine.calculate_score([item], profile=DietaryProfile(is_vegan=True))
    assert result.items[0].animal_derived is False
    assert "Not vegan" not in result.items[0].flags


def test_whole_foods_oats_nuts_seeds_fruits_are_harmless():
    kb = KnowledgeBase()
    parser = IngredientParser(kb)
    engine = ScoringEngine(kb)

    items = [
        parser.parse_item(n)
        for n in ["Instant Oats (56%)", "almonds", "Pumpkin Seeds", "Chia Seeds", "Black Currant", "Strawberry Powder"]
    ]
    assert all(item.tier == SeverityTier.HARMLESS for item in items)

    result = engine.calculate_score(items, profile=DietaryProfile())
    assert result.score == 100
    assert result.penalty_total == 0
