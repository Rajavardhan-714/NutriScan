"""
Tests for Knowledge Base Preload, Sync, and Admin Reload Seam (Ticket 01)
"""
import pytest
from httpx import AsyncClient, ASGITransport
from backend.app.domain.knowledge_base import KnowledgeBase
from backend.app.main import app


@pytest.mark.anyio
async def test_knowledge_base_has_reload_method():
    """KnowledgeBase must expose an async reload() method for preloading and live sync."""
    kb = KnowledgeBase()
    assert hasattr(kb, "reload"), "KnowledgeBase must have a reload() method"
    initial_count = len(kb._ingredients)
    assert initial_count > 0, "Seed data or DB data must be populated"
    
    # Executing reload should succeed without error
    loaded_count = await kb.reload()
    assert loaded_count >= initial_count


@pytest.mark.anyio
async def test_admin_reload_endpoint():
    """POST /api/admin/reload-knowledge-base must refresh the knowledge base and return status."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post("/api/admin/reload-knowledge-base")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ok"
        assert "ingredients_count" in data
        assert "aliases_count" in data
        assert data["ingredients_count"] > 0
