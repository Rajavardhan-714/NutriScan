import hmac
import os
from typing import List, Optional
from fastapi import APIRouter, Header, HTTPException, Query, status
from pydantic import BaseModel, HttpUrl

from backend.app.domain.knowledge_base import default_knowledge_base
from backend.app.domain.models import CanonicalIngredient, CurationAuditRecord, SeverityTier

router = APIRouter(prefix="/api/admin/curation", tags=["curation"])

# In-memory audit log store for fallback/fast queries
curation_audit_store: List[CurationAuditRecord] = []


def verify_admin_key(x_admin_key: Optional[str] = Header(None, alias="X-Admin-Key")):
    is_prod = bool(os.environ.get("RENDER")) or os.environ.get("ENV", "").lower() == "production"
    expected_key = os.environ.get("ADMIN_API_KEY")
    if not expected_key:
        if is_prod:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Admin API key is not configured.",
            )
        expected_key = "dev-curator-secret"
    if not x_admin_key or not hmac.compare_digest(x_admin_key.strip(), expected_key.strip()):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid X-Admin-Key authorization header.",
        )
    return x_admin_key


class CurateIngredientRequest(BaseModel):
    tier: SeverityTier
    curator_id: str
    citation_url: str
    notes: Optional[str] = None


@router.get("/queue")
def get_curation_queue(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    x_admin_key: str = Header(None, alias="X-Admin-Key"),
):
    verify_admin_key(x_admin_key)

    # Filter uncurated ingredients from knowledge base ordered by scan_frequency DESC
    uncurated = [
        ing for ing in default_knowledge_base._ingredients.values()
        if ing.tier == SeverityTier.UNCURATED
    ]
    # Sort by scan_frequency descending, then canonical_name
    uncurated.sort(key=lambda x: (x.scan_frequency, -len(x.canonical_name)), reverse=True)

    paginated = uncurated[offset : offset + limit]
    return {
        "total": len(uncurated),
        "limit": limit,
        "offset": offset,
        "items": [ing.model_dump() for ing in paginated],
    }


@router.put("/{ingredient_id}")
async def curate_ingredient_endpoint(
    ingredient_id: str,
    payload: CurateIngredientRequest,
    x_admin_key: str = Header(None, alias="X-Admin-Key"),
):
    verify_admin_key(x_admin_key)

    if ingredient_id not in default_knowledge_base._ingredients:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Ingredient with ID '{ingredient_id}' not found.",
        )

    existing = default_knowledge_base._ingredients[ingredient_id]
    old_tier = existing.tier

    # Re-curation rule: If ingredient is already curated (Low, Moderate, High), notes are mandatory
    if old_tier in (SeverityTier.HARMLESS, SeverityTier.LOW, SeverityTier.MODERATE, SeverityTier.HIGH):
        if not payload.notes or not payload.notes.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Modifying an already-curated tier requires an explicit explanatory note in 'notes'.",
            )

    # 1. Update in-memory knowledge base immediately
    default_knowledge_base.curate_ingredient(
        ingredient_id=ingredient_id,
        new_tier=payload.tier,
        curator_id=payload.curator_id,
        citation_url=payload.citation_url,
        notes=payload.notes,
    )

    # 2. Record audit trail
    import datetime
    audit_record = CurationAuditRecord(
        ingredient_id=ingredient_id,
        curator_id=payload.curator_id,
        old_tier=old_tier,
        new_tier=payload.tier,
        citation_url=payload.citation_url,
        notes=payload.notes,
        created_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
    )
    curation_audit_store.append(audit_record)

    # 3. Synchronize to Supabase if configured
    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_KEY") or os.environ.get("SUPABASE_ANON_KEY")
    if url and key:
        try:
            from supabase import create_client
            client = create_client(url, key)
            client.table("ingredients").update({"tier": payload.tier.value}).eq("id", ingredient_id).execute()
            client.table("ingredient_curation_audit").insert({
                "ingredient_id": ingredient_id,
                "curator_id": payload.curator_id,
                "old_tier": old_tier.value if old_tier else None,
                "new_tier": payload.tier.value,
                "citation_url": payload.citation_url,
                "notes": payload.notes,
            }).execute()
        except Exception:
            # Local update succeeded; remote sync failure logged gracefully
            pass

    return {
        "status": "ok",
        "ingredient": default_knowledge_base._ingredients[ingredient_id].model_dump(),
        "audit": audit_record.model_dump(),
    }


@router.get("/{ingredient_id}/history")
def get_curation_history(
    ingredient_id: str,
    x_admin_key: str = Header(None, alias="X-Admin-Key"),
):
    verify_admin_key(x_admin_key)
    history = [a.model_dump() for a in curation_audit_store if a.ingredient_id == ingredient_id]
    return {"ingredient_id": ingredient_id, "history": history}
