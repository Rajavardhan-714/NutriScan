import io
import pytest
from httpx import AsyncClient, ASGITransport
from unittest.mock import AsyncMock

from backend.app.main import app
from backend.app.services.gemini import GeminiVisionClient


@pytest.fixture
def mock_gemini():
    client = GeminiVisionClient(api_key="test-key")
    client.extract_ingredients = AsyncMock(return_value={
        "raw_text": "Ingredients: sugar, palm oil, soy lecithin",
        "extracted_ingredients": [
            {"raw_name": "sugar", "sub_ingredients": []},
            {"raw_name": "palm oil", "sub_ingredients": []},
            {"raw_name": "soy lecithin", "sub_ingredients": []},
        ]
    })
    client.explain_ingredient = AsyncMock(return_value="Soy-derived emulsifier.")
    client.explain_product = AsyncMock(return_value="Mock product summary.")
    return client


@pytest.mark.anyio
async def test_get_default_profile():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.get("/api/profile")
        assert res.status_code == 200
        data = res.json()
        assert data["allergies"] == []
        assert data["is_diabetic"] is False
        assert data["is_vegan"] is False


@pytest.mark.anyio
async def test_put_profile_updates_preferences():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        payload = {
            "allergies": ["peanut", "soy"],
            "is_diabetic": True,
            "is_vegan": False,
        }
        res = await ac.put("/api/profile", json=payload)
        assert res.status_code == 200
        data = res.json()
        assert "soy" in data["allergies"]
        assert "peanut" in data["allergies"]
        assert data["is_diabetic"] is True
        assert data["is_vegan"] is False


@pytest.mark.anyio
async def test_put_profile_validates_allergens():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # Invalid allergen outside Major 9
        payload = {
            "allergies": ["unrecognized_allergen_xyz"],
            "is_diabetic": False,
            "is_vegan": False,
        }
        res = await ac.put("/api/profile", json=payload)
        assert res.status_code == 400
        assert "Invalid allergen" in res.json()["detail"]


@pytest.mark.anyio
async def test_scan_scoring_uses_saved_profile(mock_gemini, monkeypatch):
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # 1. Set profile to soy allergy and diabetic
        await ac.put("/api/profile", json={
            "allergies": ["soy"],
            "is_diabetic": True,
            "is_vegan": False,
        })

        # 2. Upload scan with: sugar (sugar-related), palm oil (low), soy lecithin (soy allergen)
        # Without profile: sugar (8) + palm oil (2) + soy lecithin (2) = 12 penalty -> score 88
        # With diabetic + soy allergy:
        # - Sugar elevates Moderate (8) -> High (20)
        # - Soy lecithin matches soy -> allergen alert raised
        # - Score is capped at 40!
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"img")
        files = {"file": ("label.jpg", fake_image, "image/jpeg")}
        up_res = await ac.post("/api/scans", files=files)
        scan_id = up_res.json()["scan_id"]

        stream_res = await ac.get(f"/api/scans/{scan_id}/stream")
        assert stream_res.status_code == 200

        body = stream_res.text
        assert "event: score_computed" in body

        # Extract score_computed event data
        import json
        for line in body.strip().split("\n\n"):
            if "event: score_computed" in line:
                for sub in line.split("\n"):
                    if sub.startswith("data: "):
                        score_data = json.loads(sub.replace("data: ", ""))
                        assert score_data["score"] == 40
                        assert "soy" in score_data["allergen_alerts"] or "Soy" in score_data["allergen_alerts"]
