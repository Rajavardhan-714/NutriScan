import io
import time
import pytest
from httpx import AsyncClient, ASGITransport
from unittest.mock import AsyncMock, MagicMock

from backend.app.main import app
from backend.app.domain.models import DietaryProfile
from backend.app.services.gemini import GeminiVisionClient


@pytest.fixture
def mock_gemini():
    client = GeminiVisionClient(api_key="test-key")
    client.extract_ingredients = AsyncMock(return_value={
        "raw_text": "Ingredients: sugar, palm oil, E621",
        "extracted_ingredients": [
            {"raw_name": "sugar", "sub_ingredients": []},
            {"raw_name": "palm oil", "sub_ingredients": []},
            {"raw_name": "E621", "sub_ingredients": []},
        ]
    })
    client.explain_ingredient = AsyncMock(return_value="Flavor enhancer explanation.")
    client.explain_product = AsyncMock(return_value="Mock product summary.")
    client.classify_ingredient = AsyncMock(return_value=None)
    return client


@pytest.mark.anyio
async def test_patch_ingredients_recalculates_under_50ms(mock_gemini, monkeypatch):
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)
    # Bypass Supabase profile lookup so PATCH handler stays in-memory
    monkeypatch.setattr(
        "backend.app.api.scans.profile_repository.get_profile",
        lambda user_id: DietaryProfile(),
    )

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # 1. Create and complete a scan
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"image_data")
        files = {"file": ("label.jpg", fake_image, "image/jpeg")}
        up_res = await ac.post("/api/scans", files=files)
        scan_id = up_res.json()["scan_id"]

        # Run stream to complete scan: sugar (8), palm oil (2), E621 (8) -> penalties 18 -> score 82
        await ac.get(f"/api/scans/{scan_id}/stream")

        # 2. Patch: remove E621 (Moderate 8), so penalties are sugar (8) + palm oil (2) = 10 -> score 90
        start_time = time.perf_counter()
        patch_res = await ac.patch(
            f"/api/scans/{scan_id}/ingredients",
            json={"ingredients": ["sugar", "palm oil"]},
        )
        elapsed_ms = (time.perf_counter() - start_time) * 1000

        assert patch_res.status_code == 200
        data = patch_res.json()
        assert data["result"]["score"] == 90
        assert len(data["result"]["items"]) == 2
        # Verify sub-50ms budget for in-memory patch
        assert elapsed_ms < 50.0


@pytest.mark.anyio
async def test_patch_adds_new_flagged_ingredient_and_undo_restores(mock_gemini, monkeypatch):
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # 1. Create initial scan: sugar (8), palm oil (2) -> score 90
        mock_gemini.extract_ingredients = AsyncMock(return_value={
            "raw_text": "sugar, palm oil",
            "extracted_ingredients": [
                {"raw_name": "sugar", "sub_ingredients": []},
                {"raw_name": "palm oil", "sub_ingredients": []},
            ]
        })
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"img")
        files = {"file": ("label.jpg", fake_image, "image/jpeg")}
        up_res = await ac.post("/api/scans", files=files)
        scan_id = up_res.json()["scan_id"]
        await ac.get(f"/api/scans/{scan_id}/stream")

        # 2. User adds High-tier ingredient "hfcs" (high fructose corn syrup, penalty 20)
        # Score becomes 100 - (8 + 2 + 20) = 70
        patch_res = await ac.patch(
            f"/api/scans/{scan_id}/ingredients",
            json={"ingredients": ["sugar", "palm oil", "hfcs"]},
        )
        assert patch_res.status_code == 200
        patch_data = patch_res.json()
        assert patch_data["result"]["score"] == 70

        # 3. User triggers Undo -> restores previous state (score 90, 2 items)
        undo_res = await ac.post(f"/api/scans/{scan_id}/undo")
        assert undo_res.status_code == 200
        undo_data = undo_res.json()
        assert undo_data["result"]["score"] == 90
        assert len(undo_data["result"]["items"]) == 2
        assert [item["raw_name"] for item in undo_data["result"]["items"]] == ["sugar", "palm oil"]


@pytest.mark.anyio
async def test_undo_when_stack_empty_returns_400():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"img")
        files = {"file": ("label.jpg", fake_image, "image/jpeg")}
        up_res = await ac.post("/api/scans", files=files)
        scan_id = up_res.json()["scan_id"]

        # No edits were made, so undo should return 400
        undo_res = await ac.post(f"/api/scans/{scan_id}/undo")
        assert undo_res.status_code == 400
        assert "Nothing to undo" in undo_res.json()["detail"]


@pytest.mark.anyio
async def test_patch_empty_ingredients_returns_no_ingredients_error(mock_gemini, monkeypatch):
    """Removing all ingredients via PATCH returns 400 no_ingredients (never 100) and keeps undo_stack intact."""
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"img")
        files = {"file": ("label.jpg", fake_image, "image/jpeg")}
        up_res = await ac.post("/api/scans", files=files)
        scan_id = up_res.json()["scan_id"]
        await ac.get(f"/api/scans/{scan_id}/stream")

        patch_res = await ac.patch(
            f"/api/scans/{scan_id}/ingredients",
            json={"ingredients": []},
        )
        assert patch_res.status_code == 400
        assert patch_res.json()["detail"] == {
            "code": "no_ingredients",
            "message": "At least one ingredient is required.",
        }

        # Undo stack must remain empty since no valid edit occurred
        undo_res = await ac.post(f"/api/scans/{scan_id}/undo")
        assert undo_res.status_code == 400

