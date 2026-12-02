"""Profile persistence must store canonical allergen tags.

The profile API is the write path for user allergen selections. If it stores
the frontend chip id (e.g. ``peanuts``) verbatim, downstream scoring has to
re-normalize every read. These tests pin canonicalization at the boundary so
the database, the pipeline, and the UI all agree on one vocabulary.
"""

from types import SimpleNamespace

import pytest
from httpx import ASGITransport, AsyncClient

from backend.app.domain.allergens import CANONICAL_ALLERGENS
from backend.app.domain.models import DietaryProfile
from backend.app.domain.scoring import ScoringEngine
from backend.app.main import app
from backend.app.repositories.profile_repository import (
    SupabaseProfileRepository,
    profile_repository,
)
from backend.app.services.profile_store import ProfileStore
from backend.tests.conftest import TEST_USER_ID


@pytest.mark.anyio
async def test_put_profile_canonicalizes_every_frontend_chip_id():
    payload = {
        "allergies": [
            "milk",
            "eggs",
            "fish",
            "crustaceans",
            "tree nuts",
            "peanuts",
            "wheat",
            "soybeans",
            "sesame",
        ],
        "is_diabetic": False,
        "is_vegan": False,
    }

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        put_res = await ac.put("/api/profile", json=payload)
        assert put_res.status_code == 200
        saved = put_res.json()["allergies"]
        assert saved == list(CANONICAL_ALLERGENS)

        get_res = await ac.get("/api/profile")
        assert get_res.status_code == 200
        assert get_res.json()["allergies"] == list(CANONICAL_ALLERGENS)


@pytest.mark.anyio
async def test_put_profile_dedupes_case_and_whitespace_variants():
    payload = {
        "allergies": ["Peanuts", " peanut ", "SOYBEANS", "soy"],
        "is_diabetic": False,
        "is_vegan": False,
    }

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.put("/api/profile", json=payload)
        assert res.status_code == 200
        assert res.json()["allergies"] == ["peanut", "soy"]


@pytest.mark.anyio
async def test_put_profile_rejects_unknown_allergen():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.put(
            "/api/profile",
            json={
                "allergies": ["peanuts", "strawberry"],
                "is_diabetic": False,
                "is_vegan": False,
            },
        )
        assert res.status_code == 400
        detail = res.json()["detail"]
        assert "Invalid allergen" in detail
        assert "strawberry" in detail
        assert "Major 9" in detail


@pytest.mark.anyio
async def test_put_profile_rejects_blank_allergen():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.put(
            "/api/profile",
            json={"allergies": ["   "], "is_diabetic": False, "is_vegan": False},
        )
        assert res.status_code == 400
        assert "Invalid allergen" in res.json()["detail"]


def test_repository_save_profile_canonicalizes_and_round_trips():
    repo = SupabaseProfileRepository()

    saved = repo.save_profile(
        "user-1",
        DietaryProfile(allergies=["peanuts", "soybeans", "EGGS"]),
    )

    assert saved.allergies == ["peanut", "soy", "egg"]
    assert repo.get_profile("user-1").allergies == ["peanut", "soy", "egg"]


def test_repository_rejects_unknown_allergen():
    repo = SupabaseProfileRepository()
    with pytest.raises(ValueError, match="Invalid allergen"):
        repo.save_profile("user-1", DietaryProfile(allergies=["strawberry"]))


def test_profile_store_save_canonicalizes():
    store = ProfileStore()
    saved = store.save_profile(DietaryProfile(allergies=["Peanuts", "Soybeans"]))
    assert saved.allergies == ["peanut", "soy"]
    assert store.get_profile().allergies == ["peanut", "soy"]


@pytest.mark.anyio
async def test_saved_plural_selection_alerts_against_singular_kb_tag():
    """End-to-end safety check: the exact bug this change fixes."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.put(
            "/api/profile",
            json={
                "allergies": ["peanuts"],
                "is_diabetic": False,
                "is_vegan": False,
            },
        )
        assert res.status_code == 200

    saved = profile_repository.get_profile(TEST_USER_ID)
    assert saved.allergies == ["peanut"]

    from backend.app.domain.models import ParsedItem, SeverityTier

    result = ScoringEngine().calculate_score(
        [
            ParsedItem(
                raw_name="peanut flour",
                canonical_name="peanut flour",
                tier=SeverityTier.LOW,
                allergen_tag="peanut",
            )
        ],
        profile=saved,
    )

    assert result.allergen_alerts == ["peanut"]
    assert result.score == 40


# ---------------------------------------------------------------------------
# Supabase-backed repository branches (fake client, no network)
# ---------------------------------------------------------------------------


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
        if self._client.fail:
            raise RuntimeError("supabase unavailable")
        return SimpleNamespace(data=self._client.rows)


class _FakeSupabaseClient:
    def __init__(self, rows=None, fail=False):
        self.rows = rows or []
        self.fail = fail
        self.upserts = []

    def table(self, _name):
        return _FakeTable(self)


def test_repository_canonicalizes_legacy_rows_read_from_supabase():
    client = _FakeSupabaseClient(
        rows=[
            {
                "allergies": ["peanuts", "soybeans", "Eggs"],
                "is_diabetic": True,
                "is_vegan": False,
            }
        ]
    )
    repo = SupabaseProfileRepository(supabase_client=client)

    profile = repo.get_profile("user-1")

    assert profile.allergies == ["peanut", "soy", "egg"]
    assert profile.is_diabetic is True
    assert profile.is_vegan is False


def test_repository_writes_canonical_tags_to_supabase():
    client = _FakeSupabaseClient(rows=[])
    repo = SupabaseProfileRepository(supabase_client=client)

    repo.save_profile("user-1", DietaryProfile(allergies=["peanuts", "Soybeans"]))

    assert len(client.upserts) == 1
    on_conflict, payload = client.upserts[0]
    assert on_conflict == "user_id"
    assert payload["user_id"] == "user-1"
    assert payload["allergies"] == ["peanut", "soy"]
    assert "updated_at" in payload


def test_repository_survives_supabase_read_and_write_failures():
    client = _FakeSupabaseClient(fail=True)
    repo = SupabaseProfileRepository(supabase_client=client)

    saved = repo.save_profile("user-1", DietaryProfile(allergies=["peanuts"]))
    assert saved.allergies == ["peanut"]

    # Read failure must fall back to the locally saved canonical profile.
    assert repo.get_profile("user-1").allergies == ["peanut"]


def test_repository_returns_default_profile_when_no_row_and_no_fallback():
    repo = SupabaseProfileRepository(supabase_client=_FakeSupabaseClient(rows=[]))
    assert repo.get_profile("missing-user").allergies == []


def test_repository_has_no_client_without_supabase_env(monkeypatch):
    for name in ("SUPABASE_URL", "SUPABASE_SERVICE_KEY", "SUPABASE_ANON_KEY"):
        monkeypatch.delenv(name, raising=False)
    repo = SupabaseProfileRepository()
    assert repo._get_client() is None

