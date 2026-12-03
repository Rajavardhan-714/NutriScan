import pytest
from backend.app.api.scans import scan_store
from backend.app.auth import AuthenticatedUser, get_current_user, get_optional_user
from backend.app.domain.knowledge_base import KnowledgeBase, default_knowledge_base
from backend.app.domain.models import DietaryProfile
from backend.app.main import app
from backend.app.repositories.profile_repository import profile_repository
from backend.app.repositories.scan_repository import scan_repository
from backend.app.services.gemini import GeminiVisionClient
from backend.app.services.profile_store import profile_store

TEST_USER_ID = "00000000-0000-0000-0000-000000000001"
TEST_USER_EMAIL = "test@nutriscan.local"

ORIGINAL_KB_RELOAD = KnowledgeBase.reload


def _reset_default_kb_to_seed() -> None:
    default_knowledge_base._ingredients.clear()
    default_knowledge_base._alias_map.clear()
    default_knowledge_base._sorted_aliases.clear()
    default_knowledge_base._load_seed_data()


def mock_get_current_user() -> AuthenticatedUser:
    return AuthenticatedUser(
        user_id=TEST_USER_ID,
        email=TEST_USER_EMAIL,
        role="authenticated",
    )


@pytest.fixture(autouse=True)
def hermetic_isolation(request, monkeypatch):
    """Enforce hermetic isolation (no live Supabase, no Gemini network calls) for all non-live tests."""
    if request.node.get_closest_marker("live") is not None:
        yield
        return

    monkeypatch.setenv("SCORING_VERSION", "v1")

    # (a) Seed-only KnowledgeBase + stubbed reload / Supabase client
    _reset_default_kb_to_seed()

    async def _stub_kb_reload(self) -> int:
        return len(self._ingredients)

    def _forbid_supabase_client(*_args, **_kwargs):
        raise AssertionError("unmocked Supabase call in test")

    monkeypatch.setattr(KnowledgeBase, "reload", _stub_kb_reload)
    monkeypatch.setattr("supabase.create_client", _forbid_supabase_client)

    # (b) Force in-memory fallbacks for repositories & curation remote sync
    monkeypatch.setattr(profile_repository, "_get_client", lambda: None)
    monkeypatch.setattr(scan_repository, "_get_client", lambda: None)

    # (c) Strip GEMINI_API_KEY and forbid unmocked GeminiVisionClient network methods
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    async def _forbid_gemini(self, *_args, **_kwargs):
        raise AssertionError("unmocked Gemini call in test")

    for method_name in (
        "extract_ingredients",
        "extract_from_text",
        "classify_ingredient",
        "classify_ingredients_batch",
        "explain_ingredient",
        "explain_product",
    ):
        monkeypatch.setattr(GeminiVisionClient, method_name, _forbid_gemini)

    yield

    _reset_default_kb_to_seed()


@pytest.fixture(autouse=True)
def reset_stores_and_auth():
    app.dependency_overrides[get_current_user] = mock_get_current_user
    app.dependency_overrides[get_optional_user] = mock_get_current_user
    profile_store._profile = DietaryProfile()
    scan_store._scans.clear()
    profile_repository._fallback.clear()
    scan_repository._fallback_scans.clear()
    scan_repository._scan_users.clear()
    scan_repository._user_scans.clear()
    yield
    app.dependency_overrides.clear()
    profile_store._profile = DietaryProfile()
    scan_store._scans.clear()
    profile_repository._fallback.clear()
    scan_repository._fallback_scans.clear()
    scan_repository._scan_users.clear()
    scan_repository._user_scans.clear()
