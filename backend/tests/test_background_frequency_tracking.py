"""
Tests for Background Scan Frequency Tracking in Consumer Pipeline (Ticket 03)
"""
import pytest
from backend.app.domain.knowledge_base import KnowledgeBase
from backend.app.domain.models import CanonicalIngredient, SeverityTier
from backend.app.domain.parser import IngredientParser
from backend.app.domain.scoring import ScoringEngine
from backend.app.services.pipeline import ScanPipeline
from backend.app.services.scan_store import ScanStore


@pytest.mark.anyio
async def test_pipeline_increments_scan_frequency_in_background():
    kb = KnowledgeBase()
    # Add test ingredient with scan_frequency = 0
    test_ing = CanonicalIngredient(
        id="ing-freq-test",
        canonical_name="freq additive",
        tier=SeverityTier.UNCURATED,
        scan_frequency=0,
    )
    kb.register(test_ing)

    scan_store = ScanStore()
    scan = scan_store.create_scan(image_bytes=b"dummy", mime_type="image/jpeg")

    # Mock gemini client returning our test ingredient
    from unittest.mock import AsyncMock
    mock_gemini = AsyncMock()
    mock_gemini.extract_ingredients = AsyncMock(return_value={
        "raw_text": "Ingredients: freq additive, sugar",
        "extracted_ingredients": [
            {"raw_name": "freq additive", "sub_ingredients": []},
            {"raw_name": "sugar", "sub_ingredients": []},
        ],
    })

    pipeline = ScanPipeline(
        scan_store=scan_store,
        gemini_client=mock_gemini,
        parser=IngredientParser(kb),
        scoring_engine=ScoringEngine(kb),
        knowledge_base=kb,
    )

    events = []
    async for event in pipeline.stream_scan(scan.id):
        events.append(event)

    # Verify stream completed
    assert any(e.event_type == "completed" for e in events)

    # Verify scan_frequency was incremented on our test ingredient
    relooked = kb.find_ingredient("freq additive")
    assert relooked is not None
    assert relooked.scan_frequency >= 1
