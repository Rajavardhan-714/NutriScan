import os
import time
from typing import Optional
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from pydantic import BaseModel

DEFAULT_DEV_JWT_SECRET = "nutriscan-development-jwt-secret-key-at-least-32-chars-long"
security = HTTPBearer(auto_error=False)


class AuthenticatedUser(BaseModel):
    user_id: str
    email: Optional[str] = None
    role: str = "authenticated"


def get_jwt_secret() -> str:
    return os.environ.get("SUPABASE_JWT_SECRET") or DEFAULT_DEV_JWT_SECRET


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


def _decode_user(token: str) -> AuthenticatedUser:
    """Decode and validate a Supabase JWT token, returning AuthenticatedUser."""
    secret = get_jwt_secret()

    try:
        payload = jwt.decode(
            token,
            secret,
            algorithms=["HS256"],
            options={"verify_aud": False},
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid token: {str(exc)}",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token payload missing subject ('sub') claim",
            headers={"WWW-Authenticate": "Bearer"},
        )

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
