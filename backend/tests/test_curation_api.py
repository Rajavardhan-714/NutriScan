"""
Tests for Admin Curation API Endpoints and In-Memory Scoring Propagation (Ticket 02)
"""
import pytest
from httpx import AsyncClient, ASGITransport
from backend.app.main import app
from backend.app.domain.knowledge_base import default_knowledge_base
from backend.app.domain.models import SeverityTier
from backend.app.domain.parser import IngredientParser
from backend.app.domain.scoring import ScoringEngine


@pytest.mark.anyio
async def test_curation_endpoints_require_admin_key():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Queue without key -> 401
        res = await client.get("/api/admin/curation/queue")
        assert res.status_code == 401
        assert "Missing or invalid" in res.json()["detail"]

        # 2. Put without key -> 401
        put_res = await client.put(
            "/api/admin/curation/ing-sugar",
            json={
                "tier": "High",
                "curator_id": "c1",
                "citation_url": "https://example.com",
            },
        )
        assert put_res.status_code == 401


@pytest.mark.anyio
async def test_curation_queue_returns_uncurated_ingredients():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        headers = {"X-Admin-Key": "dev-curator-secret"}
        res = await client.get("/api/admin/curation/queue", headers=headers)
        assert res.status_code == 200
        data = res.json()
        assert "items" in data
        assert "total" in data
        assert isinstance(data["items"], list)


@pytest.mark.anyio
async def test_curation_put_updates_tier_and_hot_reloads_scoring():
    # Setup test uncurated ingredient in memory
    from backend.app.domain.models import CanonicalIngredient
    test_ing = CanonicalIngredient(
        id="ing-test-additive-x",
        canonical_name="additive x",
        tier=SeverityTier.UNCURATED,
        aliases=["chemical x", "food dye x"],
    )
    default_knowledge_base.register(test_ing)

    # Initial score evaluation: additive x has 0 penalty (Unreviewed)
    parser = IngredientParser(default_knowledge_base)
    scoring = ScoringEngine(default_knowledge_base)
    item_before = parser.parse_item("additive x")
    assert item_before.tier == SeverityTier.UNCURATED
    score_before = scoring.calculate_score([item_before])
    assert score_before.score == 100

    # Execute curation via API: assign Moderate tier
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        headers = {"X-Admin-Key": "dev-curator-secret"}
        payload = {
            "tier": "Moderate",
            "curator_id": "dr_smith@nutrition.org",
            "citation_url": "https://efsa.europa.eu/en/efsajournal/pub/test",
            "notes": "Verified additive with moderate sensitivity profile.",
        }
        res = await client.put(
            f"/api/admin/curation/{test_ing.id}",
            json=payload,
            headers=headers,
        )
        assert res.status_code == 200
        resp_data = res.json()
        assert resp_data["status"] == "ok"
        assert resp_data["ingredient"]["tier"] == "Moderate"

    # Immediate in-memory re-scoring check (NO SERVER RELOAD)
    item_after = parser.parse_item("additive x")
    assert item_after.tier == SeverityTier.MODERATE
    score_after = scoring.calculate_score([item_after])
    # 100 - 8 = 92
    assert score_after.score == 92
