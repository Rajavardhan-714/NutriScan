import io
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from httpx import ASGITransport, AsyncClient

from backend.app.auth import get_optional_user
from backend.app.domain.avoid_list import (
    AVOID_FLAG,
    find_avoid_match,
    normalize_avoid_ingredients,
)
from backend.app.domain.knowledge_base import default_knowledge_base
from backend.app.domain.models import DietaryProfile, ParsedItem, SeverityTier
from backend.app.domain.parser import IngredientParser
from backend.app.domain.scoring import ScoringEngine
from backend.app.main import app
from backend.app.repositories.profile_repository import SupabaseProfileRepository
from backend.app.services.gemini import GeminiVisionClient


@pytest.fixture
def mock_gemini():
    client = GeminiVisionClient(api_key="test-key")
    client.extract_ingredients = AsyncMock(
        return_value={
            "raw_text": "Ingredients: sugar, palm oil, E621, water",
            "extracted_ingredients": [
                {"raw_name": "sugar", "sub_ingredients": []},
                {"raw_name": "palm oil", "sub_ingredients": []},
                {"raw_name": "E621", "sub_ingredients": []},
                {"raw_name": "water", "sub_ingredients": []},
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


def _items():
    parser = IngredientParser(default_knowledge_base)
    return [parser.parse_item(name) for name in ("sugar", "palm oil", "E621", "water")]


# ---------------------------------------------------------------------------
# Normalization and matching
# ---------------------------------------------------------------------------


def test_normalize_avoid_ingredients_lowercases_dedupes_and_preserves_order():
    assert normalize_avoid_ingredients(["  Palm Oil ", "E621", "palm   oil", "", "MSG"]) == [
        "palm oil",
        "e621",
        "msg",
    ]
    assert normalize_avoid_ingredients(None) == []


def test_find_avoid_match_matches_alias_and_e_number():
    parser = IngredientParser(default_knowledge_base)
    palm_oil = parser.parse_item("palm oil")
    msg = parser.parse_item("E621")

    assert find_avoid_match(palm_oil, ["palm oil"]) == "palm oil"
    assert find_avoid_match(msg, ["e621"]) == "e621"
    # Free-text alias resolves through the knowledge base to the item canonical name.
    assert find_avoid_match(msg, ["msg"], default_knowledge_base) == "msg"
    assert find_avoid_match(parser.parse_item("water"), ["palm oil"]) is None


def test_avoid_list_does_not_match_partial_words():
    item = ParsedItem(
        raw_name="sugar",
        canonical_name="sugar",
        tier=SeverityTier.MODERATE,
    )
    assert find_avoid_match(item, ["gar"]) is None
    assert find_avoid_match(item, ["sugar"]) == "sugar"


# ---------------------------------------------------------------------------
# Scoring behavior
# ---------------------------------------------------------------------------


def test_avoid_list_flags_without_changing_score_by_default():
    engine = ScoringEngine(default_knowledge_base)
    items = _items()
    baseline = engine.calculate_score(items, profile=DietaryProfile())
    with_avoids = engine.calculate_score(
        items,
        profile=DietaryProfile(avoid_ingredients=["palm oil", "E621"]),
    )

    assert with_avoids.score == baseline.score
    assert with_avoids.cap_applied is False
    assert with_avoids.avoid_matches == ["e621", "palm oil"]

    flagged = {
        item.canonical_name
        for item in with_avoids.items
        if AVOID_FLAG in item.flags
    }
    assert flagged == {"palm oil", "monosodium glutamate"}
    water = next(item for item in with_avoids.items if item.canonical_name == "water")
    assert AVOID_FLAG not in water.flags


def test_avoid_strict_mode_applies_40_point_cap():
    engine = ScoringEngine(default_knowledge_base)
    items = _items()
    baseline = engine.calculate_score(items, profile=DietaryProfile())
    assert baseline.score > 40

    strict = engine.calculate_score(
        items,
        profile=DietaryProfile(avoid_ingredients=["palm oil"], avoid_strict=True),
    )
    assert strict.score == 40
    assert strict.cap_applied is True
    assert strict.avoid_matches == ["palm oil"]


def test_avoid_strict_mode_without_match_does_not_cap():
    engine = ScoringEngine(default_knowledge_base)
    result = engine.calculate_score(
        _items(),
        profile=DietaryProfile(avoid_ingredients=["artificial colours"], avoid_strict=True),
    )
    assert result.score > 40
    assert result.cap_applied is False
    assert result.avoid_matches == []


def test_allergy_behavior_wins_when_item_is_also_avoided():
    engine = ScoringEngine(default_knowledge_base)
    parser = IngredientParser(default_knowledge_base)
    items = [parser.parse_item("sugar"), parser.parse_item("milk"), parser.parse_item("water")]

    result = engine.calculate_score(
        items,
        profile=DietaryProfile(
            allergies=["milk"],
            avoid_ingredients=["milk"],
        ),
    )

    milk = next(item for item in result.items if item.canonical_name == "milk")
    assert "Allergen conflict: milk" in milk.flags
    assert AVOID_FLAG in milk.flags
    assert result.allergen_alerts == ["milk"]
    assert result.score == 40
    assert result.cap_applied is True


# ---------------------------------------------------------------------------
# API: guest scan query params + rescore
# ---------------------------------------------------------------------------


@pytest.mark.anyio
async def test_stream_guest_avoid_params_flag_and_cap(mock_gemini, monkeypatch):
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)
    app.dependency_overrides[get_optional_user] = lambda: None

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"img")
        up_res = await ac.post("/api/scans", files={"file": ("label.jpg", fake_image, "image/jpeg")})
        assert up_res.status_code == 200
        scan_id = up_res.json()["scan_id"]

        stream_res = await ac.get(
            f"/api/scans/{scan_id}/stream",
            params={"avoid_ingredients": "palm oil,E621", "avoid_strict": "true"},
        )
        assert stream_res.status_code == 200
        events = _parse_sse_events(stream_res.text)
        score_event = next(e for e in events if e["event"] == "score_computed")
        result = score_event["data"]

        assert result["score"] == 40
        assert result["cap_applied"] is True
        assert sorted(result["avoid_matches"]) == ["e621", "palm oil"]
        assert result["allergen_alerts"] == []
        flagged = {
            item["canonical_name"]
            for item in result["items"]
            if AVOID_FLAG in item["flags"]
        }
        assert flagged == {"palm oil", "monosodium glutamate"}


@pytest.mark.anyio
async def test_stream_guest_avoid_params_without_strict_leave_score_unchanged(mock_gemini, monkeypatch):
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)
    app.dependency_overrides[get_optional_user] = lambda: None

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"img")
        up_res = await ac.post("/api/scans", files={"file": ("label.jpg", fake_image, "image/jpeg")})
        scan_id = up_res.json()["scan_id"]

        stream_res = await ac.get(f"/api/scans/{scan_id}/stream")
        baseline = next(
            e for e in _parse_sse_events(stream_res.text) if e["event"] == "score_computed"
        )["data"]

        up_res_2 = await ac.post("/api/scans", files={"file": ("label.jpg", fake_image, "image/jpeg")})
        scan_id_2 = up_res_2.json()["scan_id"]
        stream_res_2 = await ac.get(
            f"/api/scans/{scan_id_2}/stream",
            params={"avoid_ingredients": "palm oil,E621"},
        )
        with_avoids = next(
            e for e in _parse_sse_events(stream_res_2.text) if e["event"] == "score_computed"
        )["data"]

        assert with_avoids["score"] == baseline["score"]
        assert with_avoids["cap_applied"] is False
        assert sorted(with_avoids["avoid_matches"]) == ["e621", "palm oil"]


@pytest.mark.anyio
async def test_rescore_toggles_avoid_strict_cap_on_and_off(mock_gemini, monkeypatch):
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)
    app.dependency_overrides[get_optional_user] = lambda: None

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"img")
        up_res = await ac.post("/api/scans", files={"file": ("label.jpg", fake_image, "image/jpeg")})
        scan_id = up_res.json()["scan_id"]

        stream_res = await ac.get(f"/api/scans/{scan_id}/stream")
        initial = next(
            e for e in _parse_sse_events(stream_res.text) if e["event"] == "score_computed"
        )["data"]
        assert initial["score"] > 40

        # Add avoid list in non-strict mode: flagged, score unchanged.
        flagged = await ac.post(
            f"/api/scans/{scan_id}/rescore",
            json={"allergies": [], "avoid_ingredients": ["palm oil", "E621"], "avoid_strict": False},
        )
        assert flagged.status_code == 200
        flagged_result = flagged.json()["result"]
        assert flagged_result["score"] == initial["score"]
        assert flagged_result["cap_applied"] is False
        assert sorted(flagged_result["avoid_matches"]) == ["e621", "palm oil"]

        # Strict on: caps at 40.
        strict = await ac.post(
            f"/api/scans/{scan_id}/rescore",
            json={"allergies": [], "avoid_ingredients": ["palm oil", "E621"], "avoid_strict": True},
        )
        assert strict.status_code == 200
        strict_result = strict.json()["result"]
        assert strict_result["score"] == 40
        assert strict_result["cap_applied"] is True

        # Strict off again: score restored and flags retained.
        relaxed = await ac.post(
            f"/api/scans/{scan_id}/rescore",
            json={"allergies": [], "avoid_ingredients": ["palm oil", "E621"], "avoid_strict": False},
        )
        relaxed_result = relaxed.json()["result"]
        assert relaxed_result["score"] == initial["score"]
        assert relaxed_result["cap_applied"] is False
        assert sorted(relaxed_result["avoid_matches"]) == ["e621", "palm oil"]


# ---------------------------------------------------------------------------
# Profile persistence
# ---------------------------------------------------------------------------


@pytest.mark.anyio
async def test_profile_round_trips_avoid_list():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        put_res = await ac.put(
            "/api/profile",
            json={
                "allergies": [],
                "is_diabetic": False,
                "is_vegan": False,
                "avoid_ingredients": [" Palm Oil ", "E621", "palm oil"],
                "avoid_strict": True,
            },
        )
        assert put_res.status_code == 200
        saved = put_res.json()
        assert saved["avoid_ingredients"] == ["palm oil", "e621"]
        assert saved["avoid_strict"] is True

        get_res = await ac.get("/api/profile")
        assert get_res.status_code == 200
        assert get_res.json()["avoid_ingredients"] == ["palm oil", "e621"]
        assert get_res.json()["avoid_strict"] is True


class _FakeTable:
    def __init__(self, client):
        self._client = client

    def select(self, *_args, **_kwargs):
        return self

    def eq(self, *_args, **_kwargs):
        return self

    def upsert(self, payload, on_conflict=None):
        self._client.upserts.append((on_conflict, payload))
        return self

    def execute(self):
        return SimpleNamespace(data=self._client.rows)


class _FakeSupabaseClient:
    def __init__(self, rows=None):
        self.rows = rows or []
        self.upserts = []

    def table(self, _name):
        return _FakeTable(self)


def test_repository_persists_and_reads_avoid_list():
    client = _FakeSupabaseClient(rows=[])
    repo = SupabaseProfileRepository(supabase_client=client)

    repo.save_profile(
        "user-1",
        DietaryProfile(avoid_ingredients=["Palm Oil", "E621"], avoid_strict=True),
    )
    assert len(client.upserts) == 1
    assert client.upserts[0][1]["avoid_ingredients"] == ["palm oil", "e621"]
    assert client.upserts[0][1]["avoid_strict"] is True

    reader = SupabaseProfileRepository(
        supabase_client=_FakeSupabaseClient(
            rows=[
                {
                    "allergies": [],
                    "is_diabetic": False,
                    "is_vegan": False,
                    "avoid_ingredients": ["Palm Oil", "E621"],
                    "avoid_strict": True,
                }
            ]
        )
    )
    profile = reader.get_profile("user-1")
    assert profile.avoid_ingredients == ["palm oil", "e621"]
    assert profile.avoid_strict is True


@pytest.mark.anyio
async def test_stream_signed_in_user_uses_saved_avoid_profile(mock_gemini, monkeypatch):
    monkeypatch.setattr("backend.app.api.scans.gemini_client", mock_gemini)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        put_res = await ac.put(
            "/api/profile",
            json={
                "allergies": [],
                "is_diabetic": False,
                "is_vegan": False,
                "avoid_ingredients": ["palm oil", "E621"],
                "avoid_strict": True,
            },
        )
        assert put_res.status_code == 200

        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"img")
        up_res = await ac.post("/api/scans", files={"file": ("label.jpg", fake_image, "image/jpeg")})
        scan_id = up_res.json()["scan_id"]

        stream_res = await ac.get(f"/api/scans/{scan_id}/stream")
        assert stream_res.status_code == 200
        result = next(
            e for e in _parse_sse_events(stream_res.text) if e["event"] == "score_computed"
        )["data"]
        assert result["score"] == 40
        assert result["cap_applied"] is True
        assert sorted(result["avoid_matches"]) == ["e621", "palm oil"]
