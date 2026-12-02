import asyncio
import json
from typing import AsyncGenerator, Optional
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from backend.app.auth import AuthenticatedUser, get_current_user, get_optional_user
from backend.app.domain.knowledge_base import default_knowledge_base
from backend.app.domain.models import DietaryProfile, ParsedItem, SeverityTier
from backend.app.domain.parser import IngredientParser
from backend.app.domain.scoring import ScoringEngine
from backend.app.repositories.profile_repository import profile_repository
from backend.app.repositories.scan_repository import scan_repository
from backend.app.services.gemini import GeminiVisionClient
from backend.app.services.scan_store import ScanRecord, scan_store
from backend.app.services.profile_store import profile_store
from backend.app.services.pipeline import ScanPipeline

router = APIRouter(prefix="/api/scans", tags=["scans"])

# Use the Supabase-preloaded singleton — NOT a fresh KnowledgeBase()
kb = default_knowledge_base
parser = IngredientParser(kb)
scoring_engine = ScoringEngine(kb)
gemini_client = GeminiVisionClient()
scan_pipeline = ScanPipeline(
    scan_store=scan_store,
    gemini_client=gemini_client,
    parser=parser,
    scoring_engine=scoring_engine,
    profile_store=profile_store,
    scan_repository=scan_repository,
)

ALLOWED_MIME_TYPES = {"image/jpeg", "image/png", "image/jpg"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB


def _find_scan(scan_id: str, user_id: Optional[str]) -> ScanRecord:
    """Helper to locate scan in scan_store or scan_repository and enforce user isolation."""
    scan = scan_store.get_scan(scan_id) or scan_repository.get_scan(scan_id)
    if not scan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found")
    if scan.user_id and scan.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    return scan


@router.post("", status_code=status.HTTP_200_OK)
async def upload_scan(
    file: UploadFile = File(...),
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
):
    # 1. Validate MIME type
    if file.content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type: {file.content_type}. Only JPG and PNG are accepted.",
        )

    # 2. Read bytes and validate size
    content = await file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"File exceeds 10 MB maximum allowed size ({len(content)} bytes).",
        )

    # 3. Store temporarily in-memory for extraction
    scan = scan_store.create_scan(
        image_bytes=content,
        mime_type=file.content_type,
        user_id=user.user_id if user else None,
    )
    return {"scan_id": scan.id, "status": scan.status}


@router.get("/{scan_id}/stream")
async def stream_scan(
    scan_id: str,
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
):
    user_id = user.user_id if user else None
    scan = _find_scan(scan_id, user_id)

    user_profile = profile_repository.get_profile(user_id) if user_id else DietaryProfile()

    pipeline = ScanPipeline(
        scan_store=scan_store,
        gemini_client=gemini_client,
        parser=parser,
        scoring_engine=scoring_engine,
        profile_store=profile_store,
        scan_repository=scan_repository,
    )

    async def event_generator() -> AsyncGenerator[str, None]:
        async for event in pipeline.stream_scan(
            scan_id,
            profile=user_profile,
            user_id=user_id,
        ):
            yield f"event: {event.event_type}\ndata: {json.dumps(event.data)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


class PatchIngredientsRequest(BaseModel):
    ingredients: list[str]


@router.patch("/{scan_id}/ingredients")
async def patch_ingredients(
    scan_id: str,
    payload: PatchIngredientsRequest,
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
):
    user_id = user.user_id if user else None
    scan = _find_scan(scan_id, user_id)

    # 1. Parse new ingredients list synchronously in-memory before mutating undo_stack
    new_items = [parser.parse_item(name) for name in payload.ingredients if name.strip()]
    if not new_items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "no_ingredients", "message": "At least one ingredient is required."},
        )

    # 2. Save current snapshot to undo stack
    if scan.result:
        scan.undo_stack.append({
            "result": scan.result.model_copy(deep=True),
            "explanations": dict(scan.explanations),
        })

    # 3. Calculate deterministic score synchronously in-memory with user profile
    user_profile = profile_repository.get_profile(user_id) if user_id else DietaryProfile()
    new_result = scoring_engine.calculate_score(new_items, profile=user_profile)

    # 4. Fetch explanations for newly added ingredients not already cached + refresh product summary
    missing_items = []
    seen_missing = set()
    for item in new_result.items:
        if item.canonical_name not in scan.explanations and item.canonical_name not in seen_missing:
            seen_missing.add(item.canonical_name)
            missing_items.append(item)

    if missing_items:
        sem = asyncio.Semaphore(5)

        async def _explain_missing(item: ParsedItem):
            tier_val = (item.tier_applied or item.tier).value
            async with sem:
                expl = await gemini_client.explain_ingredient(item.canonical_name, tier_val)
            return item.canonical_name, expl

        for ing_name, expl in await asyncio.gather(*[_explain_missing(it) for it in missing_items]):
            scan.explanations[ing_name] = expl

    if gemini_client.api_key and gemini_client.api_key != "test-key":
        async def _refresh_summary():
            scan.explanations["__product_summary__"] = await gemini_client.explain_product(
                score=new_result.score,
                items=[i.model_dump() for i in new_result.items],
                allergen_alerts=new_result.allergen_alerts,
                profile=user_profile.model_dump(),
            )
            if user_id:
                scan_repository.save_completed_scan(scan, user_id=user_id)

        asyncio.create_task(_refresh_summary())

    scan.result = new_result
    scan.status = "completed"
    if user_id and not scan.user_id:
        scan.user_id = user_id

    # Persist updated scan to repository only for authenticated users (background, non-blocking)
    if user_id and gemini_client.api_key != "test-key":
        async def _persist_patch():
            scan_repository.save_completed_scan(scan, user_id=user_id)
        asyncio.create_task(_persist_patch())

    return {
        "scan_id": scan.id,
        "result": scan.result.model_dump(),
        "explanations": scan.explanations,
    }


@router.post("/{scan_id}/undo")
async def undo_patch(
    scan_id: str,
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
):
    user_id = user.user_id if user else None
    scan = _find_scan(scan_id, user_id)

    if not scan.undo_stack:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Nothing to undo")

    snapshot = scan.undo_stack.pop()
    scan.result = snapshot["result"]
    scan.explanations = snapshot["explanations"]

    # Persist updated scan to repository only for authenticated users
    if user_id:
        scan_repository.save_completed_scan(scan, user_id=user_id)

    return {
        "scan_id": scan.id,
        "result": scan.result.model_dump(),
        "explanations": scan.explanations,
    }


@router.get("", response_model=list[dict])
def list_history(
    user: AuthenticatedUser = Depends(get_current_user),
):
    repo_scans = scan_repository.list_scans(user_id=user.user_id)
    store_scans = scan_store.list_scans(user_id=user.user_id)

    seen_ids = set()
    combined_scans = []
    for s in store_scans:
        if s.id not in seen_ids:
            seen_ids.add(s.id)
            combined_scans.append(s)
    for s in repo_scans:
        if s.id not in seen_ids:
            seen_ids.add(s.id)
            combined_scans.append(s)

    combined_scans.sort(key=lambda s: s.created_at, reverse=True)

    return [
        {
            "scan_id": s.id,
            "created_at": s.created_at.isoformat(),
            "status": s.status,
            "score": s.result.score if s.result else None,
            "ingredient_count": len(s.result.items) if s.result else 0,
            "allergen_alerts": s.result.allergen_alerts if s.result else [],
        }
        for s in combined_scans
        if s.status == "completed"
    ]


@router.get("/{scan_id}/details")
def get_scan_details(
    scan_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    scan = _find_scan(scan_id, user.user_id)
    return {
        "scan_id": scan.id,
        "created_at": scan.created_at.isoformat(),
        "status": scan.status,
        "raw_text": scan.raw_text,
        "result": scan.result.model_dump() if scan.result else None,
        "explanations": scan.explanations,
    }


@router.delete("/{scan_id}")
def delete_scan(
    scan_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
):
    scan = _find_scan(scan_id, user.user_id)
    scan_store.delete_scan(scan_id, user_id=user.user_id)
    scan_repository.delete_scan(scan_id, user_id=user.user_id)
    return {"deleted": True, "scan_id": scan_id}
