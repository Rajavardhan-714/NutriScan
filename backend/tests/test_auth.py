import io
import pytest
from httpx import AsyncClient, ASGITransport

from backend.app.auth import create_access_token, get_current_user, get_optional_user
from backend.app.main import app


@pytest.fixture
def clean_auth():
    """Remove dependency overrides so real JWT verification executes."""
    app.dependency_overrides.pop(get_current_user, None)
    app.dependency_overrides.pop(get_optional_user, None)
    yield
    app.dependency_overrides.pop(get_current_user, None)
    app.dependency_overrides.pop(get_optional_user, None)


@pytest.mark.anyio
async def test_auth_missing_header_returns_401(clean_auth):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.get("/api/profile")
        assert res.status_code == 401
        assert "authorization header" in res.json()["detail"].lower()

        res = await ac.get("/api/scans")
        assert res.status_code == 401


@pytest.mark.anyio
async def test_auth_invalid_token_returns_401(clean_auth):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        headers = {"Authorization": "Bearer not-a-valid-jwt-token"}
        res = await ac.get("/api/profile", headers=headers)
        assert res.status_code == 401
        assert "invalid token" in res.json()["detail"].lower()


@pytest.mark.anyio
async def test_auth_expired_token_returns_401(clean_auth):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        expired_token = create_access_token(user_id="user-exp", expires_in=-120)
        headers = {"Authorization": f"Bearer {expired_token}"}
        res = await ac.get("/api/profile", headers=headers)
        assert res.status_code == 401
        assert "expired" in res.json()["detail"].lower()


@pytest.mark.anyio
async def test_auth_valid_token_returns_200(clean_auth):
    token = create_access_token(user_id="valid-user-123", email="user@nutriscan.test")
    headers = {"Authorization": f"Bearer {token}"}

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.get("/api/profile", headers=headers)
        assert res.status_code == 200
        data = res.json()
        assert "allergies" in data

        res = await ac.get("/api/scans", headers=headers)
        assert res.status_code == 200
        assert isinstance(res.json(), list)


@pytest.mark.anyio
async def test_user_isolation_scans_and_profiles(clean_auth):
    user_a_token = create_access_token(user_id="user-aaa", email="a@nutriscan.test")
    user_b_token = create_access_token(user_id="user-bbb", email="b@nutriscan.test")
    headers_a = {"Authorization": f"Bearer {user_a_token}"}
    headers_b = {"Authorization": f"Bearer {user_b_token}"}

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # 1. Profile isolation
        # User A updates profile
        res_put_a = await ac.put(
            "/api/profile",
            json={"allergies": ["peanut"], "is_diabetic": True, "is_vegan": False},
            headers=headers_a,
        )
        assert res_put_a.status_code == 200

        # User B profile remains default empty
        res_b_prof = await ac.get("/api/profile", headers=headers_b)
        assert res_b_prof.status_code == 200
        assert res_b_prof.json()["allergies"] == []
        assert res_b_prof.json()["is_diabetic"] is False

        # User A profile reflects their saved preferences
        res_a_prof = await ac.get("/api/profile", headers=headers_a)
        assert res_a_prof.status_code == 200
        assert res_a_prof.json()["allergies"] == ["peanut"]
        assert res_a_prof.json()["is_diabetic"] is True

        # 2. Scan isolation
        # User A uploads a scan
        fake_img = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"image_content_user_a")
        files = {"file": ("label.jpg", fake_img, "image/jpeg")}
        up_res = await ac.post("/api/scans", files=files, headers=headers_a)
        assert up_res.status_code == 200
        scan_id = up_res.json()["scan_id"]

        # User A can access their scan details
        details_a = await ac.get(f"/api/scans/{scan_id}/details", headers=headers_a)
        assert details_a.status_code == 200
        assert details_a.json()["scan_id"] == scan_id

        # User B cannot access User A's scan details -> 403 Forbidden
        details_b = await ac.get(f"/api/scans/{scan_id}/details", headers=headers_b)
        assert details_b.status_code == 403
        assert "access denied" in details_b.json()["detail"].lower()

        # User B cannot stream User A's scan -> 403 Forbidden
        stream_b = await ac.get(f"/api/scans/{scan_id}/stream", headers=headers_b)
        assert stream_b.status_code == 403

        # User B cannot delete User A's scan -> 403 Forbidden
        del_b = await ac.delete(f"/api/scans/{scan_id}", headers=headers_b)
        assert del_b.status_code == 403

        # User A can delete their own scan -> 200 OK
        del_a = await ac.delete(f"/api/scans/{scan_id}", headers=headers_a)
        assert del_a.status_code == 200
        assert del_a.json()["deleted"] is True


@pytest.mark.anyio
async def test_guest_upload_scan_without_auth_returns_200(clean_auth):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        fake_img = io.BytesIO(b"\xff\xd8\xff\xe0\x00\x10JFIF" + b"guest_image_content")
        files = {"file": ("label.jpg", fake_img, "image/jpeg")}
        up_res = await ac.post("/api/scans", files=files)
        assert up_res.status_code == 200
        assert "scan_id" in up_res.json()

        # History and profile still require authentication
        assert (await ac.get("/api/scans")).status_code == 401
        assert (await ac.get("/api/profile")).status_code == 401


@pytest.mark.anyio
async def test_auto_confirm_and_signup_disabled_in_production(monkeypatch):
    from backend.app.rate_limit import rate_limiter

    rate_limiter.clear()
    monkeypatch.setenv("ENV", "production")
    monkeypatch.delenv("ALLOW_AUTO_CONFIRM", raising=False)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        confirm_res = await ac.post("/api/auth/confirm", json={"email": "user@example.com"})
        assert confirm_res.status_code == 403

        signup_res = await ac.post(
            "/api/auth/signup",
            json={"email": "user@example.com", "password": "strongpassword123"},
        )
        assert signup_res.status_code == 403
    rate_limiter.clear()

