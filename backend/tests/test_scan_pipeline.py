import io
import json
import pytest
from httpx import AsyncClient, ASGITransport
from unittest.mock import AsyncMock

from backend.app.main import app
from backend.app.services.gemini import GeminiVisionClient


@pytest.fixture
def mock_gemini():
    client = GeminiVisionClient(api_key="test-key")
    # Mock structured OCR extraction
    client.extract_ingredients = AsyncMock(return_value={
        "raw_text": "Ingredients: sugar, palm oil, E621, E150d, soy lecithin, natural flavour",
        "extracted_ingredients": [
            {"raw_name": "sugar", "sub_ingredients": []},
            {"raw_name": "palm oil", "sub_ingredients": []},
            {"raw_name": "E621", "sub_ingredients": []},
            {"raw_name": "E150d", "sub_ingredients": []},
            {"raw_name": "soy lecithin", "sub_ingredients": []},
            {"raw_name": "natural flavour", "sub_ingredients": []},
        ]
    })
    # Mock explanations
    client.explain_ingredient = AsyncMock(return_value="Common flavor enhancer used in savory foods.")
    client.explain_product = AsyncMock(return_value="Mock product summary.")
    return client


@pytest.mark.anyio
async def test_upload_scan_accepts_valid_image(mock_gemini, monkeypatch):
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"x" * 100)
        files = {"file": ("test_label.jpg", fake_image, "image/jpeg")}

        response = await ac.post("/api/scans", files=files)
        assert response.status_code == 200
        data = response.json()
        assert "scan_id" in data
        assert data["status"] == "pending"


@pytest.mark.anyio
async def test_upload_rejects_unsupported_file_type():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        fake_text = io.BytesIO(b"Hello world text file")
        files = {"file": ("test.txt", fake_text, "text/plain")}

        response = await ac.post("/api/scans", files=files)
        assert response.status_code == 400
        assert "Unsupported file type" in response.json()["detail"]


@pytest.mark.anyio
async def test_upload_rejects_oversized_file():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # Create bytes > 10MB
        oversized = io.BytesIO(b"x" * (10 * 1024 * 1024 + 10))
        files = {"file": ("huge.jpg", oversized, "image/jpeg")}

        response = await ac.post("/api/scans", files=files)
        assert response.status_code == 413
        assert "exceeds 10 MB" in response.json()["detail"]


@pytest.mark.anyio
async def test_sse_stream_emits_5_stages(mock_gemini, monkeypatch):
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # 1. Upload scan
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"image_bytes")
        files = {"file": ("label.png", fake_image, "image/png")}
        up_res = await ac.post("/api/scans", files=files)
        scan_id = up_res.json()["scan_id"]

        # 2. Stream SSE events
        stream_res = await ac.get(f"/api/scans/{scan_id}/stream")
        assert stream_res.status_code == 200
        assert "text/event-stream" in stream_res.headers["content-type"]

        body_text = stream_res.text
        lines = body_text.strip().split("\n\n")

        events = []
        for line in lines:
            if not line.strip():
                continue
            event_type = None
            data = None
            for subline in line.split("\n"):
                if subline.startswith("event: "):
                    event_type = subline.replace("event: ", "").strip()
                elif subline.startswith("data: "):
                    data = json.loads(subline.replace("data: ", "").strip())
            if event_type:
                events.append((event_type, data))

        event_names = [e[0] for e in events]
        assert "ocr_extracted" in event_names
        assert "ingredients_parsed" in event_names
        assert "score_computed" in event_names
        assert "explanation_generated" in event_names
        assert "completed" in event_names

        # Verify score_computed event matches worked example (70)
        score_event = next(e[1] for e in events if e[0] == "score_computed")
        assert score_event["score"] == 70


@pytest.mark.anyio
async def test_sse_stream_retake_prompt_when_fewer_than_2_ingredients(mock_gemini, monkeypatch):
    # Mock Gemini returning only 1 ingredient
    mock_gemini.extract_ingredients = AsyncMock(return_value={
        "raw_text": "Water",
        "extracted_ingredients": [{"raw_name": "water", "sub_ingredients": []}]
    })
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"blurry_image")
        files = {"file": ("blurry.jpg", fake_image, "image/jpeg")}
        up_res = await ac.post("/api/scans", files=files)
        scan_id = up_res.json()["scan_id"]

        stream_res = await ac.get(f"/api/scans/{scan_id}/stream")
        assert stream_res.status_code == 200

        body_text = stream_res.text
        assert "event: retake_prompt" in body_text
        assert "event: score_computed" not in body_text


@pytest.mark.anyio
async def test_scan_pipeline_direct_interface(mock_gemini):
    from backend.app.services.pipeline import ScanPipeline
    from backend.app.services.scan_store import scan_store

    scan = scan_store.create_scan(image_bytes=b"direct_test_img", mime_type="image/jpeg")
    pipeline = ScanPipeline(gemini_client=mock_gemini, scan_store=scan_store)

    events = [event async for event in pipeline.stream_scan(scan.id)]
    event_types = [e.event_type for e in events]

    assert "ocr_extracted" in event_types
    assert "ingredients_parsed" in event_types
    assert "score_computed" in event_types
    assert "completed" in event_types

    # Verify zero-storage invariant: image bytes discarded
    assert scan.image_bytes is None
    assert scan.status == "completed"


@pytest.mark.anyio
async def test_sse_stream_zero_ingredients_emits_retake_prompt(mock_gemini, monkeypatch):
    """Zero extracted ingredients must produce retake_prompt, never 500 or score 100."""
    mock_gemini.extract_ingredients = AsyncMock(return_value={
        "raw_text": "",
        "extracted_ingredients": [],
    })
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"blank_image")
        files = {"file": ("blank.jpg", fake_image, "image/jpeg")}
        up_res = await ac.post("/api/scans", files=files)
        scan_id = up_res.json()["scan_id"]

        stream_res = await ac.get(f"/api/scans/{scan_id}/stream")
        assert stream_res.status_code == 200
        assert "event: retake_prompt" in stream_res.text
        assert "event: score_computed" not in stream_res.text
        assert "event: error" not in stream_res.text

