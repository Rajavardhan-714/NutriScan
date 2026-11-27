import pytest
from backend.app.api.scans import scan_store
from backend.app.auth import AuthenticatedUser, get_current_user, get_optional_user
from backend.app.domain.models import DietaryProfile
from backend.app.main import app
from backend.app.repositories.profile_repository import profile_repository
from backend.app.repositories.scan_repository import scan_repository
from backend.app.services.profile_store import profile_store

TEST_USER_ID = "00000000-0000-0000-0000-000000000001"
TEST_USER_EMAIL = "test@nutriscan.local"


def mock_get_current_user() -> AuthenticatedUser:
    return AuthenticatedUser(
        user_id=TEST_USER_ID,
        email=TEST_USER_EMAIL,
        role="authenticated",
    )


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
