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
        "raw_text": "sugar, palm oil",
        "extracted_ingredients": [
            {"raw_name": "sugar", "sub_ingredients": []},
            {"raw_name": "palm oil", "sub_ingredients": []},
        ]
    })
    client.explain_ingredient = AsyncMock(return_value="Plain explanation.")
    client.explain_product = AsyncMock(return_value="Mock product summary.")
    return client


@pytest.mark.anyio
async def test_list_and_delete_scans(mock_gemini, monkeypatch):
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # 1. Create a scan and complete it
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"img")
        files = {"file": ("label.jpg", fake_image, "image/jpeg")}
        up_res = await ac.post("/api/scans", files=files)
        scan_id = up_res.json()["scan_id"]
        await ac.get(f"/api/scans/{scan_id}/stream")

        # 2. List scans
        list_res = await ac.get("/api/scans")
        assert list_res.status_code == 200
        scans = list_res.json()
        assert len(scans) >= 1
        assert any(s["scan_id"] == scan_id for s in scans)

        # 3. Fetch single scan details
        details_res = await ac.get(f"/api/scans/{scan_id}/details")
        assert details_res.status_code == 200
        assert details_res.json()["result"]["score"] == 90

        # 4. Delete scan
        del_res = await ac.delete(f"/api/scans/{scan_id}")
        assert del_res.status_code == 200
        assert del_res.json()["deleted"] is True

        # 5. Verify scan is no longer in list
        list_res_after = await ac.get("/api/scans")
        assert not any(s["scan_id"] == scan_id for s in list_res_after.json())
