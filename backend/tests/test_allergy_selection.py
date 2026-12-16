import io
import json
from unittest.mock import AsyncMock

import pytest
from httpx import ASGITransport, AsyncClient

from backend.app.auth import AuthenticatedUser, get_optional_user
from backend.app.domain.models import DietaryProfile, ScanResult
from backend.app.main import app
from backend.app.repositories.profile_repository import profile_repository
from backend.app.services.gemini import GeminiVisionClient
from backend.app.services.scan_store import scan_store


@pytest.fixture
def mock_gemini():
    client = GeminiVisionClient(api_key="test-key")
    client.extract_ingredients = AsyncMock(
        return_value={
            "raw_text": "Ingredients: water, peanuts",
            "extracted_ingredients": [
                {"raw_name": "water", "sub_ingredients": []},
                {"raw_name": "peanuts", "sub_ingredients": []},
            ],
        }
    )
    client.explain_ingredient = AsyncMock(return_value="Mock ingredient explanation.")
    client.explain_product = AsyncMock(return_value="Mock product summary.")
    client.classify_ingredient = AsyncMock(return_value=None)
    return client


def _parse_sse_events(body: str) -> list[dict]:
    events = []
    for block in body.strip().split("\n\n"):
        event_type = None
        data = None
        for line in block.splitlines():
            if line.startswith("event: "):
                event_type = line[len("event: ") :]
            elif line.startswith("data: "):
                data = json.loads(line[len("data: ") :])
        if event_type is not None:
            events.append({"event": event_type, "data": data})
    return events


@pytest.mark.anyio
async def test_stream_prescan_allergies_guest_caps_score(mock_gemini, monkeypatch):
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)
    app.dependency_overrides[get_optional_user] = lambda: None

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"img")
        up_res = await ac.post("/api/scans", files={"file": ("label.jpg", fake_image, "image/jpeg")})
        assert up_res.status_code == 200
        scan_id = up_res.json()["scan_id"]

        stream_res = await ac.get(f"/api/scans/{scan_id}/stream?allergies=peanuts")
        assert stream_res.status_code == 200

        events = _parse_sse_events(stream_res.text)
        score_event = next(e for e in events if e["event"] == "score_computed")
        result = score_event["data"]

        assert result["score"] <= 40
        assert result["cap_applied"] is True
        assert len(result["allergen_alerts"]) >= 1
        assert any("peanut" in a.lower() for a in result["allergen_alerts"])


@pytest.mark.anyio
async def test_stream_prescan_allergies_preserves_authenticated_flags(mock_gemini, monkeypatch):
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)
    mock_gemini.extract_ingredients = AsyncMock(
        return_value={
            "raw_text": "Ingredients: sugar, peanuts",
            "extracted_ingredients": [
                {"raw_name": "sugar", "sub_ingredients": []},
                {"raw_name": "peanuts", "sub_ingredients": []},
            ],
        }
    )
    user_id = "00000000-0000-0000-0000-000000000001"
    profile_repository.save_profile(
        user_id,
        DietaryProfile(allergies=["milk"], is_diabetic=True, is_vegan=False),
    )

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"img")
        up_res = await ac.post("/api/scans", files={"file": ("label.jpg", fake_image, "image/jpeg")})
        scan_id = up_res.json()["scan_id"]

        stream_res = await ac.get(f"/api/scans/{scan_id}/stream?allergies=peanuts")
        assert stream_res.status_code == 200

        events = _parse_sse_events(stream_res.text)
        score_event = next(e for e in events if e["event"] == "score_computed")
        result = score_event["data"]

        assert result["score"] <= 40
        assert result["cap_applied"] is True
        assert any("peanut" in a.lower() for a in result["allergen_alerts"])
        sugar_item = next(i for i in result["items"] if i["canonical_name"] == "sugar")
        assert "Diabetic: elevated to High" in sugar_item["flags"]


@pytest.mark.anyio
async def test_rescore_adds_and_removes_allergen_cap(mock_gemini, monkeypatch):
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)
    mock_gemini.extract_ingredients = AsyncMock(
        return_value={
            "raw_text": "Ingredients: sugar, milk",
            "extracted_ingredients": [
                {"raw_name": "sugar", "sub_ingredients": []},
                {"raw_name": "milk", "sub_ingredients": []},
            ],
        }
    )

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"img")
        up_res = await ac.post("/api/scans", files={"file": ("label.jpg", fake_image, "image/jpeg")})
        scan_id = up_res.json()["scan_id"]

        stream_res = await ac.get(f"/api/scans/{scan_id}/stream")
        assert stream_res.status_code == 200
        initial_score_event = next(
            e for e in _parse_sse_events(stream_res.text) if e["event"] == "score_computed"
        )
        initial_score = initial_score_event["data"]["score"]
        assert initial_score > 40
        assert initial_score_event["data"]["allergen_alerts"] == []

        # Post-scan rescore with milk allergy -> caps score <= 40 and adds alert
        rescore_res = await ac.post(
            f"/api/scans/{scan_id}/rescore",
            json={"allergies": ["milk"]},
        )
        assert rescore_res.status_code == 200
        rescore_data = rescore_res.json()
        assert rescore_data["scan_id"] == scan_id
        assert rescore_data["result"]["score"] <= 40
        assert rescore_data["result"]["cap_applied"] is True
        assert any("milk" in a.lower() or "dairy" in a.lower() for a in rescore_data["result"]["allergen_alerts"])

        # Post-scan rescore with empty allergies -> removes cap and restores higher score
        clear_res = await ac.post(
            f"/api/scans/{scan_id}/rescore",
            json={"allergies": []},
        )
        assert clear_res.status_code == 200
        clear_data = clear_res.json()
        assert clear_data["result"]["score"] == initial_score
        assert clear_data["result"]["cap_applied"] is False
        assert clear_data["result"]["allergen_alerts"] == []


@pytest.mark.anyio
async def test_rescore_error_cases(mock_gemini, monkeypatch):
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # 404: scan does not exist
        not_found_res = await ac.post(
            "/api/scans/nonexistent-scan-id/rescore",
            json={"allergies": ["peanuts"]},
        )
        assert not_found_res.status_code == 404

        # 400: scan exists but has no result/items yet
        scan = scan_store.create_scan(
            image_bytes=b"img",
            mime_type="image/jpeg",
            user_id="00000000-0000-0000-0000-000000000001",
        )
        no_items_res = await ac.post(
            f"/api/scans/{scan.id}/rescore",
            json={"allergies": ["peanuts"]},
        )
        assert no_items_res.status_code == 400
        assert no_items_res.json()["detail"] == "Scan has no ingredients to rescore."

        # Also 400 when result exists with empty items
        scan.result = ScanResult(score=100, items=[])
        empty_items_res = await ac.post(
            f"/api/scans/{scan.id}/rescore",
            json={"allergies": ["peanuts"]},
        )
        assert empty_items_res.status_code == 400

        # 403: scan belongs to another user
        app.dependency_overrides[get_optional_user] = lambda: AuthenticatedUser(
            user_id="00000000-0000-0000-0000-000000000099",
            email="other@nutriscan.local",
            role="authenticated",
        )
        forbidden_res = await ac.post(
            f"/api/scans/{scan.id}/rescore",
            json={"allergies": ["peanuts"]},
        )
        assert forbidden_res.status_code == 403
