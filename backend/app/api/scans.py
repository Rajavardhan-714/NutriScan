import asyncio
import json
import re
from typing import AsyncGenerator, Optional
from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from backend.app.auth import AuthenticatedUser, get_current_user, get_optional_user
from backend.app.rate_limit import enforce_rate_limit
from backend.app.domain.knowledge_base import default_knowledge_base
from backend.app.domain.models import DietaryProfile, ParsedItem, SeverityTier
from backend.app.domain.parser import IngredientParser
from backend.app.domain.scoring import ScoringEngine
from backend.app.repositories.profile_repository import profile_repository
from backend.app.repositories.scan_repository import scan_repository
from backend.app.services.gemini import GeminiVisionClient
from backend.app.services.open_food_facts import OpenFoodFactsClient, OpenFoodFactsError
from backend.app.services.scan_store import ScanRecord, scan_store
from backend.app.services.profile_store import profile_store
from backend.app.services.pipeline import ScanPipeline

router = APIRouter(prefix="/api/scans", tags=["scans"])

# Use the Supabase-preloaded singleton — NOT a fresh KnowledgeBase()
kb = default_knowledge_base
parser = IngredientParser(kb)
scoring_engine = ScoringEngine(kb)
gemini_client = GeminiVisionClient()
open_food_facts_client = OpenFoodFactsClient()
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
    scan = scan_store.get_scan(scan_id)
    if not scan:
        scan = scan_repository.get_scan(scan_id)
        if scan:
            scan_store.put_scan(scan)
    if not scan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found")
    if scan.user_id and scan.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    return scan


@router.post("", status_code=status.HTTP_200_OK)
async def upload_scan(
    request: Request,
    file: UploadFile = File(...),
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
):
    enforce_rate_limit("scan_upload", request, user, "SCAN_RATE_LIMIT_PER_MIN", default_limit=20)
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


class BarcodeScanRequest(BaseModel):
    barcode: str


@router.post("/barcode", status_code=status.HTTP_200_OK)
async def create_barcode_scan(
    request: Request,
    payload: BarcodeScanRequest,
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
):
    enforce_rate_limit("scan_barcode", request, user, "SCAN_RATE_LIMIT_PER_MIN", default_limit=20)
    barcode = payload.barcode.strip()
    if not re.fullmatch(r"\d{8,14}", barcode):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid barcode format. Must be 8 to 14 digits.",
        )

    try:
        product = await open_food_facts_client.fetch_product(barcode)
    except OpenFoodFactsError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    if not product or not product.ingredients_text:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product or ingredients not found in Open Food Facts.",
        )

    scan = scan_store.create_scan(
        image_bytes=b"",
        mime_type="text/plain",
        user_id=user.user_id if user else None,
    )
    scan.raw_text = product.ingredients_text
    return {
        "scan_id": scan.id,
        "status": scan.status,
        "product_name": product.product_name,
    }


def _split_csv_param(value: Optional[str]) -> list[str]:
    if value is None:
        return []
    return [part.strip() for part in value.split(",") if part.strip()]


@router.get("/{scan_id}/stream")
async def stream_scan(
    request: Request,
    scan_id: str,
    allergies: Optional[str] = Query(default=None),
    is_diabetic: Optional[bool] = Query(default=None),
    is_vegan: Optional[bool] = Query(default=None),
    avoid_ingredients: Optional[str] = Query(default=None),
    avoid_strict: Optional[bool] = Query(default=None),
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
):
    enforce_rate_limit("scan_stream", request, user, "PATCH_RATE_LIMIT_PER_MIN", default_limit=40)
    user_id = user.user_id if user else None
    scan = _find_scan(scan_id, user_id)

    has_any_override = any(
        value is not None
        for value in (allergies, is_diabetic, is_vegan, avoid_ingredients, avoid_strict)
    )
    if user_id and (
        not has_any_override
        or allergies is None
        or is_diabetic is None
        or is_vegan is None
        or avoid_ingredients is None
        or avoid_strict is None
    ):
        user_profile = profile_repository.get_profile(user_id)
    else:
        user_profile = DietaryProfile()

    if has_any_override:
        parsed_allergies = (
            _split_csv_param(allergies)
            if allergies is not None
            else user_profile.allergies
        )
        parsed_avoids = (
            _split_csv_param(avoid_ingredients)
            if avoid_ingredients is not None
            else user_profile.avoid_ingredients
        )
        user_profile = DietaryProfile(
            allergies=parsed_allergies,
            is_diabetic=is_diabetic if is_diabetic is not None else user_profile.is_diabetic,
            is_vegan=is_vegan if is_vegan is not None else user_profile.is_vegan,
            avoid_ingredients=parsed_avoids,
            avoid_strict=avoid_strict if avoid_strict is not None else user_profile.avoid_strict,
        )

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
    ingredients: list[str] = Field(..., max_length=150)


@router.patch("/{scan_id}/ingredients")
async def patch_ingredients(
    request: Request,
    scan_id: str,
    payload: PatchIngredientsRequest,
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
):
    enforce_rate_limit("scan_patch", request, user, "PATCH_RATE_LIMIT_PER_MIN", default_limit=40)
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


class RescoreRequest(BaseModel):
    allergies: list[str] = Field(..., max_length=30)
    is_diabetic: Optional[bool] = None
    is_vegan: Optional[bool] = None
    avoid_ingredients: Optional[list[str]] = Field(default=None, max_length=100)
    avoid_strict: Optional[bool] = None


@router.post("/{scan_id}/rescore")
async def rescore_scan(
    scan_id: str,
    payload: RescoreRequest,
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
):
    user_id = user.user_id if user else None
    scan = _find_scan(scan_id, user_id)

    if not scan.result or not scan.result.items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Scan has no ingredients to rescore.",
        )

    needs_base_profile = (
        payload.is_diabetic is None
        or payload.is_vegan is None
        or payload.avoid_ingredients is None
        or payload.avoid_strict is None
    )
    if user_id and needs_base_profile:
        base_profile = profile_repository.get_profile(user_id)
    else:
        base_profile = DietaryProfile()
    effective_profile = DietaryProfile(
        allergies=[a.strip() for a in payload.allergies if a.strip()],
        is_diabetic=payload.is_diabetic if payload.is_diabetic is not None else base_profile.is_diabetic,
        is_vegan=payload.is_vegan if payload.is_vegan is not None else base_profile.is_vegan,
        avoid_ingredients=(
            payload.avoid_ingredients
            if payload.avoid_ingredients is not None
            else base_profile.avoid_ingredients
        ),
        avoid_strict=(
            payload.avoid_strict
            if payload.avoid_strict is not None
            else base_profile.avoid_strict
        ),
    )

    items = [parser.parse_item(item.raw_name) for item in scan.result.items]
    new_result = scoring_engine.calculate_score(items, profile=effective_profile)
    scan.result = new_result

    if user_id and gemini_client.api_key != "test-key":
        async def _persist_rescore():
            scan_repository.save_completed_scan(scan, user_id=user_id)

        asyncio.create_task(_persist_rescore())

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
