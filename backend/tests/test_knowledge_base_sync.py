"""
Tests for Knowledge Base Preload, Sync, and Admin Reload Seam (Ticket 01)
"""
import pytest
from httpx import AsyncClient, ASGITransport
from backend.app.domain.knowledge_base import KnowledgeBase
from backend.app.main import app
from backend.tests.conftest import ORIGINAL_KB_RELOAD

MOCK_INGREDIENT_ROWS = [
    {
        "id": "ing-mock-sugar",
        "canonical_name": "sugar",
        "tier": "Moderate",
        "allergen_tag": None,
        "animal_derived": False,
        "sugar_related": True,
    },
    {
        "id": "ing-mock-red40",
        "canonical_name": "red 40",
        "tier": "High",
        "allergen_tag": None,
        "animal_derived": False,
        "sugar_related": False,
    },
]

MOCK_ALIAS_ROWS = [
    {"alias": "cane sugar", "ingredient_id": "ing-mock-sugar"},
    {"alias": "allura red", "ingredient_id": "ing-mock-red40"},
]


def _make_mock_supabase_client():
    class _Resp:
        def __init__(self, data):
            self.data = data

    class _Query:
        def __init__(self, table_name):
            self.table_name = table_name

        def select(self, *_args, **_kwargs):
            return self

        def range(self, start, _end):
            if start > 0:
                self._empty = True
            else:
                self._empty = False
            return self

        def execute(self):
            if getattr(self, "_empty", False):
                return _Resp([])
            if self.table_name == "ingredients":
                return _Resp(MOCK_INGREDIENT_ROWS)
            if self.table_name == "ingredient_aliases":
                return _Resp(MOCK_ALIAS_ROWS)
            return _Resp([])

    class _Client:
        def table(self, name):
            return _Query(name)

    return _Client()


@pytest.mark.anyio
async def test_knowledge_base_has_reload_method(monkeypatch):
    """KnowledgeBase must expose an async reload() method for preloading and live sync."""
    monkeypatch.setenv("SUPABASE_URL", "https://mock.supabase.co")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "mock-anon-key")
    monkeypatch.setattr(KnowledgeBase, "reload", ORIGINAL_KB_RELOAD)
    monkeypatch.setattr("supabase.create_client", lambda *_a, **_kw: _make_mock_supabase_client())

    kb = KnowledgeBase()
    assert hasattr(kb, "reload"), "KnowledgeBase must have a reload() method"
    initial_count = len(kb._ingredients)
    assert initial_count > 0, "Seed data must be populated"

    loaded_count = await kb.reload()
    assert loaded_count >= len(MOCK_INGREDIENT_ROWS)
    assert kb.find_ingredient("cane sugar") is not None
    assert kb.find_ingredient("allura red") is not None


@pytest.mark.anyio
async def test_admin_reload_endpoint(monkeypatch):
    """POST /api/admin/reload-knowledge-base must refresh the knowledge base and return status."""
    monkeypatch.setenv("SUPABASE_URL", "https://mock.supabase.co")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "mock-anon-key")
    monkeypatch.setattr(KnowledgeBase, "reload", ORIGINAL_KB_RELOAD)
    monkeypatch.setattr("supabase.create_client", lambda *_a, **_kw: _make_mock_supabase_client())

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        unauth_response = await client.post("/api/admin/reload-knowledge-base")
        assert unauth_response.status_code == 401

        response = await client.post(
            "/api/admin/reload-knowledge-base",
            headers={"X-Admin-Key": "dev-curator-secret"},
        )
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ok"
        assert data["ingredients_count"] >= len(MOCK_INGREDIENT_ROWS)
        assert data["aliases_count"] >= len(MOCK_ALIAS_ROWS)


@pytest.mark.live
@pytest.mark.anyio
async def test_live_knowledge_base_reload():
    """Opt-in live test (-m live) exercising real Supabase reload."""
    kb = KnowledgeBase()
    initial_count = len(kb._ingredients)
    loaded_count = await kb.reload()
    assert loaded_count >= initial_count
