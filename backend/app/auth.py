import os
import threading
import time
from typing import Optional

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient, PyJWKClientConnectionError, PyJWKClientError
from pydantic import BaseModel

DEFAULT_DEV_JWT_SECRET = "nutriscan-development-jwt-secret-key-at-least-32-chars-long"
ASYMMETRIC_ALGORITHMS = frozenset({"ES256", "RS256"})
JWKS_CACHE_TTL_SECONDS = 600
JWKS_TIMEOUT_SECONDS = 10
# Supabase and the local machine clocks can drift by a few seconds. Without
# leeway a freshly issued token whose "iat" is slightly ahead of local time is
# rejected, which shows up as intermittent "session expired" or failed profile
# and history loads right after sign-in or token refresh.
JWT_LEEWAY_SECONDS = 60

security = HTTPBearer(auto_error=False)

_jwks_clients: dict[str, PyJWKClient] = {}
_jwks_lock = threading.Lock()


class AuthenticatedUser(BaseModel):
    user_id: str
    email: Optional[str] = None
    role: str = "authenticated"


def _is_production() -> bool:
    return bool(os.environ.get("RENDER")) or os.environ.get("ENV", "").lower() == "production"


def get_jwt_secret() -> str:
    secret = os.environ.get("SUPABASE_JWT_SECRET")
    if secret:
        return secret
    if _is_production():
        return ""
    return DEFAULT_DEV_JWT_SECRET


def get_supabase_url() -> Optional[str]:
    url = os.environ.get("SUPABASE_URL")
    if not url:
        return None
    return url.rstrip("/")


def get_jwks_url() -> Optional[str]:
    supabase_url = get_supabase_url()
    if not supabase_url:
        return None
    return f"{supabase_url}/auth/v1/.well-known/jwks.json"


def _get_jwks_client(jwks_url: str) -> PyJWKClient:
    """Return a cached JWKS client so signing keys are not re-fetched per request.

    The client is kept for the life of the process: it caches the JWK set and
    resolved signing keys internally, so a transient JWKS outage does not turn
    into a wave of authentication failures.
    """
    with _jwks_lock:
        client = _jwks_clients.get(jwks_url)
        if client is None:
            client = PyJWKClient(
                jwks_url,
                cache_keys=True,
                lifespan=JWKS_CACHE_TTL_SECONDS,
                timeout=JWKS_TIMEOUT_SECONDS,
            )
            _jwks_clients[jwks_url] = client
        return client


def create_access_token(
    user_id: str,
    email: Optional[str] = None,
    role: str = "authenticated",
    expires_in: int = 3600,
    secret: Optional[str] = None,
) -> str:
    """Helper to generate JWT tokens for testing and local development."""
    signing_secret = secret or get_jwt_secret()
    now = int(time.time())
    payload = {
        "sub": user_id,
        "aud": "authenticated",
        "role": role,
        "iat": now,
        "exp": now + expires_in,
    }
    if email:
        payload["email"] = email
    return jwt.encode(payload, signing_secret, algorithm="HS256")


def _unauthorized(detail: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def _resolve_verification_key(algorithm: str, token: str) -> tuple[object, list[str]]:
    """Pick the key/algorithm pair for a token header.

    Supabase projects that use asymmetric signing keys issue ES256/RS256 tokens
    that must be verified against the project JWKS. Legacy projects and local
    dev/test tokens are signed with HS256 and use SUPABASE_JWT_SECRET.
    """
    if algorithm in ASYMMETRIC_ALGORITHMS:
        jwks_url = get_jwks_url()
        if not jwks_url:
            raise _unauthorized("Invalid token: asymmetric signing key is not configured")
        try:
            signing_key = _get_jwks_client(jwks_url).get_signing_key_from_jwt(token)
        except PyJWKClientConnectionError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Authentication service temporarily unavailable",
                headers={"WWW-Authenticate": "Bearer"},
            ) from exc
        except jwt.PyJWTError as exc:
            raise _unauthorized(f"Invalid token: {exc}") from exc
        return signing_key.key, [algorithm]

    if algorithm == "HS256":
        secret = get_jwt_secret()
        if not secret:
            raise _unauthorized("Invalid token: symmetric signing key is not configured")
        return secret, ["HS256"]

    raise _unauthorized(f"Invalid token: unsupported algorithm '{algorithm}'")


def _decode_user(token: str) -> AuthenticatedUser:
    """Decode and validate a Supabase JWT token, returning AuthenticatedUser."""
    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as exc:
        raise _unauthorized(f"Invalid token: {exc}") from exc

    key, algorithms = _resolve_verification_key(str(header.get("alg", "")), token)

    try:
        payload = jwt.decode(
            token,
            key,
            algorithms=algorithms,
            audience="authenticated",
            leeway=JWT_LEEWAY_SECONDS,
        )
    except jwt.ExpiredSignatureError as exc:
        raise _unauthorized("Token has expired") from exc
    except jwt.PyJWTError as exc:
        raise _unauthorized(f"Invalid token: {exc}") from exc

    user_id = payload.get("sub")
    if not user_id:
        raise _unauthorized("Token payload missing subject ('sub') claim")

    return AuthenticatedUser(
        user_id=str(user_id),
        email=payload.get("email"),
        role=payload.get("role", "authenticated"),
    )


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> AuthenticatedUser:
    """FastAPI dependency to verify Supabase JWT token and extract authenticated user."""
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or empty authorization header",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return _decode_user(credentials.credentials)


async def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> Optional[AuthenticatedUser]:
    """FastAPI dependency that returns AuthenticatedUser if a valid token is present, or None for guests."""
    if not credentials or not credentials.credentials:
        return None
    return _decode_user(credentials.credentials)
