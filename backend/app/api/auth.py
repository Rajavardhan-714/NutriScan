import os
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/auth", tags=["auth"])


class SignupRequest(BaseModel):
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=8)


class ConfirmRequest(BaseModel):
    email: str = Field(..., min_length=3)


@router.post("/confirm")
async def confirm_existing_user(payload: ConfirmRequest):
    """Auto-confirm an existing unconfirmed user so sign-in succeeds without email verification."""
    url = os.environ.get("SUPABASE_URL")
    service_key = os.environ.get("SUPABASE_SERVICE_KEY")
    if not url or not service_key:
        raise HTTPException(status_code=503, detail="Auto-confirm is not configured.")

    email = payload.email.strip().lower()
    try:
        from supabase import create_client

        client = create_client(url, service_key)
        users_resp = client.auth.admin.list_users(page=1, per_page=1000)
        users = getattr(users_resp, "users", users_resp) or []
        target = next((u for u in users if (getattr(u, "email", "") or "").lower() == email), None)
        if not target:
            raise HTTPException(status_code=404, detail="User not found.")
        client.auth.admin.update_user_by_id(target.id, {"email_confirm": True})
        return {"status": "ok", "email": email}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/signup")
async def signup_auto_confirm(payload: SignupRequest):
    """Create a Supabase Auth user with email_confirm=True so no verification email is needed."""
    url = os.environ.get("SUPABASE_URL")
    service_key = os.environ.get("SUPABASE_SERVICE_KEY")
    if not url or not service_key:
        raise HTTPException(status_code=503, detail="Auto-confirm signup is not configured.")

    email = payload.email.strip().lower()
    if "@" not in email:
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
        raise HTTPException(status_code=400, detail=str(exc))
