from datetime import datetime, timedelta, timezone
import io

from fastapi import HTTPException
from httpx import ASGITransport, AsyncClient
import pytest

from backend.app.main import app
from backend.app.rate_limit import RateLimiter, rate_limiter
from backend.app.services.scan_store import ScanStore


def test_rate_limiter_enforces_limit_and_retry_after():
    limiter = RateLimiter()
    limiter.check("scan:ip:1.2.3.4", limit=2, window_seconds=60)
    limiter.check("scan:ip:1.2.3.4", limit=2, window_seconds=60)
    # Different key is independent
    limiter.check("scan:ip:5.6.7.8", limit=2, window_seconds=60)

    with pytest.raises(HTTPException) as exc:
        limiter.check("scan:ip:1.2.3.4", limit=2, window_seconds=60)
    assert exc.value.status_code == 429
    assert int(exc.value.headers["Retry-After"]) >= 1


def test_scan_store_prunes_ttl_and_max_entries():
    store = ScanStore(ttl_seconds=60, max_entries=2)
    s1 = store.create_scan(b"a", "image/jpeg")
    store._cached_at[s1.id] -= 120

    s2 = store.create_scan(b"b", "image/jpeg")
    assert store.get_scan(s1.id) is None
    assert store.get_scan(s2.id) is not None

    s3 = store.create_scan(b"c", "image/jpeg")
    s4 = store.create_scan(b"d", "image/jpeg")
    # max_entries=2 evicts oldest (s2)
    assert store.get_scan(s2.id) is None
    assert store.get_scan(s3.id) is not None
    assert store.get_scan(s4.id) is not None


@pytest.mark.anyio
async def test_upload_scan_rate_limited(monkeypatch):
    rate_limiter.clear()
    monkeypatch.setenv("SCAN_RATE_LIMIT_PER_MIN", "2")
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        for _ in range(2):
            files = {"file": ("label.jpg", io.BytesIO(b"\xff\xd8\xff\xe0img"), "image/jpeg")}
            res = await ac.post("/api/scans", files=files)
            assert res.status_code == 200

        files = {"file": ("label.jpg", io.BytesIO(b"\xff\xd8\xff\xe0img"), "image/jpeg")}
        blocked = await ac.post("/api/scans", files=files)
        assert blocked.status_code == 429
        assert "Retry-After" in blocked.headers
    rate_limiter.clear()


@pytest.mark.anyio
async def test_patch_and_rescore_reject_oversized_lists():
    rate_limiter.clear()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        patch_res = await ac.patch(
            "/api/scans/scan-any/ingredients",
            json={"ingredients": [f"item-{i}" for i in range(151)]},
        )
        assert patch_res.status_code == 422

        rescore_res = await ac.post(
            "/api/scans/scan-any/rescore",
            json={"allergies": [f"a-{i}" for i in range(31)]},
        )
        assert rescore_res.status_code == 422
