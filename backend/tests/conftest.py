import pytest
from backend.app.services.profile_store import profile_store
from backend.app.domain.models import DietaryProfile
from backend.app.api.scans import scan_store


@pytest.fixture(autouse=True)
def reset_stores():
    # Reset profile store before each test
    profile_store._profile = DietaryProfile()
    # Reset scan store before each test
    scan_store._scans.clear()
    yield
    profile_store._profile = DietaryProfile()
    scan_store._scans.clear()
