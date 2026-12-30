import json
from unittest.mock import AsyncMock
import httpx
import pytest
from httpx import ASGITransport, AsyncClient

from backend.app.main import app
from backend.app.services.gemini import GeminiVisionClient
from backend.app.services.open_food_facts import OpenFoodFactsClient
from backend.app.services.scan_store import scan_store


@pytest.fixture
def mock_gemini_explanations(monkeypatch):
    client = GeminiVisionClient(api_key="test-key")
    # Note: extract_ingredients is intentionally NOT mocked (remains forbidden by conftest)
    # to prove barcode scans skip Gemini Vision OCR completely.
    client.explain_ingredient = AsyncMock(return_value="Ingredient explanation.")
    client.explain_product = AsyncMock(return_value="Overall product summary.")
    client.classify_ingredients_batch = AsyncMock(return_value={})
    monkeypatch.setattr("backend.app.api.scans.gemini_client", client)
    return client


@pytest.mark.anyio
async def test_open_food_facts_client_extracts_product_and_falls_back_to_ingredients_text():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/api/v2/product/3017620422003.json"
        return httpx.Response(
            200,
            json={
                "status": 1,
                "product": {
                    "product_name": "Nutella",
                    "brands": "Ferrero",
                    "ingredients_text": "Sugar, Palm oil, Hazelnuts, Cocoa, Soy lecithin",
                },
            },
        )

    client = OpenFoodFactsClient(transport=httpx.MockTransport(handler))
    product = await client.fetch_product("3017620422003")

    assert product is not None
    assert product.barcode == "3017620422003"
    assert product.product_name == "Nutella"
    assert product.brands == "Ferrero"
    assert product.ingredients_text == "Sugar, Palm oil, Hazelnuts, Cocoa, Soy lecithin"


@pytest.mark.anyio
async def test_open_food_facts_client_prefers_ingredients_text_en():
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "status": 1,
                "product": {
                    "product_name": "Sparkling Water",
                    "brands": "BrandX",
                    "ingredients_text_en": "Carbonated water, Natural flavour",
                    "ingredients_text": "Eau gazéifiée, Arôme naturel",
                },
            },
        )

    client = OpenFoodFactsClient(transport=httpx.MockTransport(handler))
    product = await client.fetch_product("12345678")

    assert product is not None
    assert product.ingredients_text == "Carbonated water, Natural flavour"


@pytest.mark.anyio
async def test_open_food_facts_client_handles_not_found():
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(404, json={"status": 0, "status_verbose": "product not found"})

    client = OpenFoodFactsClient(transport=httpx.MockTransport(handler))
    assert await client.fetch_product("00000000") is None


@pytest.mark.anyio
async def test_barcode_scan_to_sse_stream_scores_without_ocr(
    mock_gemini_explanations, monkeypatch
):
    def off_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "status": 1,
                "product": {
                    "product_name": "Sweet Soda",
                    "brands": "TestBrand",
                    "ingredients_text_en": "sugar, palm oil, E621, E150d, soy lecithin, natural flavour",
                },
            },
        )

    off_client = OpenFoodFactsClient(transport=httpx.MockTransport(off_handler))
    monkeypatch.setattr("backend.app.api.scans.open_food_facts_client", off_client)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.post("/api/scans/barcode", json={"barcode": "5449000000996"})
        assert res.status_code == 200
        data = res.json()
        scan_id = data["scan_id"]
        assert data["status"] == "pending"
        assert data["product_name"] == "Sweet Soda"

        stored = scan_store.get_scan(scan_id)
        assert stored is not None
        assert stored.image_bytes == b""
        assert stored.mime_type == "text/plain"
        assert stored.raw_text == "sugar, palm oil, E621, E150d, soy lecithin, natural flavour"

        stream_res = await ac.get(f"/api/scans/{scan_id}/stream")
        assert stream_res.status_code == 200

        events = []
        for block in stream_res.text.strip().split("\n\n"):
            if not block.strip():
                continue
            event_type = None
            event_data = None
            for line in block.split("\n"):
                if line.startswith("event: "):
                    event_type = line[len("event: "):].strip()
                elif line.startswith("data: "):
                    event_data = json.loads(line[len("data: "):].strip())
            if event_type:
                events.append((event_type, event_data))

        event_names = [e[0] for e in events]
        assert "ocr_extracted" in event_names
        assert "ingredients_parsed" in event_names
        assert "score_computed" in event_names
        assert "explanation_generated" in event_names
        assert "completed" in event_names

        ocr_event = next(e[1] for e in events if e[0] == "ocr_extracted")
        assert ocr_event["raw_text"] == "sugar, palm oil, E621, E150d, soy lecithin, natural flavour"
        assert ocr_event["extracted_count"] == 6

        score_event = next(e[1] for e in events if e[0] == "score_computed")
        assert score_event["score"] == 70


@pytest.mark.anyio
@pytest.mark.parametrize("bad_barcode", ["", "123", "1234567", "123456789012345", "1234abcd"])
async def test_barcode_scan_rejects_invalid_format(bad_barcode):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.post("/api/scans/barcode", json={"barcode": bad_barcode})
        assert res.status_code == 400


@pytest.mark.anyio
async def test_barcode_scan_returns_404_when_product_not_found(monkeypatch):
    def off_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(404, json={"status": 0})

    off_client = OpenFoodFactsClient(transport=httpx.MockTransport(off_handler))
    monkeypatch.setattr("backend.app.api.scans.open_food_facts_client", off_client)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.post("/api/scans/barcode", json={"barcode": "12345678"})
        assert res.status_code == 404


@pytest.mark.anyio
async def test_open_food_facts_client_rejects_invalid_barcode():
    off_client = OpenFoodFactsClient(
        transport=httpx.MockTransport(lambda _req: httpx.Response(200, json={"status": 1}))
    )
    with pytest.raises(ValueError, match="Invalid barcode"):
        await off_client.fetch_product("../admin")


@pytest.mark.anyio
async def test_barcode_scan_returns_404_when_ingredients_missing(monkeypatch):
    def off_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "status": 1,
                "product": {
                    "product_name": "Mystery Item",
                    "brands": "NoLabel",
                    "ingredients_text_en": "   ",
                },
            },
        )

    off_client = OpenFoodFactsClient(transport=httpx.MockTransport(off_handler))
    monkeypatch.setattr("backend.app.api.scans.open_food_facts_client", off_client)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.post("/api/scans/barcode", json={"barcode": "12345678"})
        assert res.status_code == 404
