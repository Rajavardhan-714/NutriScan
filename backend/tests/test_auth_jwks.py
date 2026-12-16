import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from httpx import ASGITransport, AsyncClient

from backend.app import auth
from backend.app.auth import get_current_user, get_optional_user
from backend.app.main import app


class _FakeSigningKey:
    def __init__(self, key):
        self.key = key


class _FakeJWKClient:
    def __init__(self, public_key):
        self._public_key = public_key

    def get_signing_key_from_jwt(self, _token: str) -> _FakeSigningKey:
        return _FakeSigningKey(self._public_key)


@pytest.fixture
def clean_auth():
    """Remove dependency overrides so real JWT verification executes."""
    app.dependency_overrides.pop(get_current_user, None)
    app.dependency_overrides.pop(get_optional_user, None)
    yield
    app.dependency_overrides.pop(get_current_user, None)
    app.dependency_overrides.pop(get_optional_user, None)


@pytest.fixture
def es256_keys():
    private_key = ec.generate_private_key(ec.SECP256R1())
    return private_key, private_key.public_key()


@pytest.fixture
def jwks_configured(monkeypatch, es256_keys):
    """Point auth at a fake Supabase project whose JWKS returns the test public key."""
    _, public_key = es256_keys
    monkeypatch.setattr(auth, "get_supabase_url", lambda: "https://test.supabase.co")
    monkeypatch.setattr(auth, "_get_jwks_client", lambda _url: _FakeJWKClient(public_key))


def _es256_token(
    private_key,
    *,
    user_id: str = "es256-user",
    expires_in: int = 3600,
    iat_offset: int = 0,
) -> str:
    now = int(time.time())
    return jwt.encode(
        {
            "sub": user_id,
            "aud": "authenticated",
            "role": "authenticated",
            "iat": now + iat_offset,
            "exp": now + expires_in,
        },
        private_key,
        algorithm="ES256",
    )


@pytest.mark.anyio
async def test_es256_token_verified_via_jwks(clean_auth, jwks_configured, es256_keys):
    private_key, _ = es256_keys
    token = _es256_token(private_key, user_id="es256-user-123")

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.get(
            "/api/profile",
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 200
    assert "allergies" in res.json()


@pytest.mark.anyio
async def test_es256_expired_token_returns_401(clean_auth, jwks_configured, es256_keys):
    private_key, _ = es256_keys
    token = _es256_token(private_key, expires_in=-120)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.get(
            "/api/profile",
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 401
    assert "expired" in res.json()["detail"].lower()


@pytest.mark.anyio
async def test_es256_future_iat_within_leeway_is_accepted(
    clean_auth, jwks_configured, es256_keys
):
    private_key, _ = es256_keys
    # Simulates clock skew where Supabase issues the token slightly ahead of local time.
    token = _es256_token(private_key, iat_offset=30)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.get(
            "/api/profile",
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 200


@pytest.mark.anyio
async def test_jwks_connection_error_returns_503(clean_auth, monkeypatch, es256_keys):
    private_key, _ = es256_keys
    token = _es256_token(private_key)

    class _FailingJWKClient:
        def get_signing_key_from_jwt(self, _token: str):
            raise jwt.PyJWKClientConnectionError("network down")

    monkeypatch.setattr(auth, "get_supabase_url", lambda: "https://test.supabase.co")
    monkeypatch.setattr(auth, "_get_jwks_client", lambda _url: _FailingJWKClient())

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.get(
            "/api/profile",
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 503
    assert "temporarily unavailable" in res.json()["detail"].lower()


@pytest.mark.anyio
async def test_es256_token_signed_with_wrong_key_returns_401(clean_auth, jwks_configured):
    wrong_private_key = ec.generate_private_key(ec.SECP256R1())
    token = _es256_token(wrong_private_key)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.get(
            "/api/profile",
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 401
    assert "invalid token" in res.json()["detail"].lower()


@pytest.mark.anyio
async def test_es256_token_without_supabase_url_returns_401(
    clean_auth, monkeypatch, es256_keys
):
    private_key, _ = es256_keys
    token = _es256_token(private_key)
    monkeypatch.setattr(auth, "get_supabase_url", lambda: None)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.get(
            "/api/profile",
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 401
    assert "asymmetric signing key" in res.json()["detail"].lower()


@pytest.mark.anyio
async def test_hs256_dev_token_still_verified_with_local_secret(clean_auth):
    token = auth.create_access_token(user_id="legacy-hs256-user")

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.get(
            "/api/profile",
            headers={"Authorization": f"Bearer {token}"},
        )

    assert res.status_code == 200


def test_unsupported_algorithm_rejected():
    token = jwt.encode({"sub": "user"}, "secret", algorithm="HS512")

    with pytest.raises(Exception) as exc_info:
        auth._decode_user(token)

    assert "unsupported algorithm" in str(exc_info.value).lower()
