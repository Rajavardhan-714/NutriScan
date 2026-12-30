import os
import re
from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, Field

from backend.app.rate_limit import enforce_rate_limit

router = APIRouter(prefix="/api/auth", tags=["auth"])

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _is_production() -> bool:
    return bool(os.environ.get("RENDER")) or os.environ.get("ENV", "").lower() == "production"


def _auto_confirm_enabled() -> bool:
    raw = os.environ.get("ALLOW_AUTO_CONFIRM")
    if raw is not None:
        return raw.strip().lower() in ("1", "true", "yes")
    return not _is_production()


def _require_auto_confirm_enabled() -> None:
    if not _auto_confirm_enabled():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Auto-confirm is disabled. Please verify your email using the confirmation link.",
        )


class SignupRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    password: str = Field(..., min_length=8, max_length=128)


class ConfirmRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)


@router.post("/confirm")
def confirm_existing_user(request: Request, payload: ConfirmRequest):
    """Auto-confirm an existing unconfirmed user when explicitly allowed."""
    enforce_rate_limit("auth_confirm", request, None, "AUTH_RATE_LIMIT_PER_MIN", default_limit=10)
    _require_auto_confirm_enabled()

    url = os.environ.get("SUPABASE_URL")
    service_key = os.environ.get("SUPABASE_SERVICE_KEY")
    if not url or not service_key:
        raise HTTPException(status_code=503, detail="Auto-confirm is not configured.")

    email = payload.email.strip().lower()
    if not EMAIL_REGEX.fullmatch(email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    try:
        from supabase import create_client

        client = create_client(url, service_key)
        users_resp = client.auth.admin.list_users(page=1, per_page=1000)
        users = getattr(users_resp, "users", users_resp) or []
        target = next((u for u in users if (getattr(u, "email", "") or "").lower() == email), None)
        if target:
            client.auth.admin.update_user_by_id(target.id, {"email_confirm": True})
        return {"status": "ok"}
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=400, detail="Unable to confirm account.")


@router.post("/signup")
def signup_auto_confirm(request: Request, payload: SignupRequest):
    """Create a Supabase Auth user with email_confirm=True when explicitly allowed."""
    enforce_rate_limit("auth_signup", request, None, "AUTH_RATE_LIMIT_PER_MIN", default_limit=10)
    _require_auto_confirm_enabled()

    url = os.environ.get("SUPABASE_URL")
    service_key = os.environ.get("SUPABASE_SERVICE_KEY")
    if not url or not service_key:
        raise HTTPException(status_code=503, detail="Auto-confirm signup is not configured.")

    email = payload.email.strip().lower()
    if not EMAIL_REGEX.fullmatch(email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    try:
        from supabase import create_client

        client = create_client(url, service_key)
        res = client.auth.admin.create_user(
            {
                "email": email,
                "password": payload.password,
                "email_confirm": True,
            }
        )
        user_id = getattr(getattr(res, "user", None), "id", None)
        return {"status": "ok", "user_id": user_id, "email": email}
    except Exception as exc:
        msg = str(exc).lower()
        if "already" in msg or "exists" in msg or "registered" in msg or "duplicate" in msg:
            raise HTTPException(
                status_code=409,
                detail="An account with this email already exists. Please sign in instead.",
            )
        raise HTTPException(status_code=400, detail="Unable to create account.")
