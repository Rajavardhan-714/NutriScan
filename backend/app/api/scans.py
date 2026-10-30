import json
from typing import AsyncGenerator
from fastapi import APIRouter, File, HTTPException, UploadFile, status
from fastapi.responses import StreamingResponse

from backend.app.domain.knowledge_base import default_knowledge_base
from backend.app.domain.models import ParsedItem, SeverityTier
from backend.app.domain.parser import IngredientParser
from backend.app.domain.scoring import ScoringEngine
from backend.app.services.gemini import GeminiVisionClient
from backend.app.services.scan_store import scan_store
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
)

ALLOWED_MIME_TYPES = {"image/jpeg", "image/png", "image/jpg"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB


@router.post("", status_code=status.HTTP_200_OK)
async def upload_scan(file: UploadFile = File(...)):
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
    scan = scan_store.create_scan(image_bytes=content, mime_type=file.content_type)
    return {"scan_id": scan.id, "status": scan.status}


@router.get("/{scan_id}/stream")
async def stream_scan(scan_id: str):
    scan = scan_store.get_scan(scan_id)
    if not scan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found")

    pipeline = ScanPipeline(
        scan_store=scan_store,
        gemini_client=gemini_client,
        parser=parser,
        scoring_engine=scoring_engine,
        profile_store=profile_store,
    )

    async def event_generator() -> AsyncGenerator[str, None]:
        async for event in pipeline.stream_scan(scan_id):
            yield f"event: {event.event_type}\ndata: {json.dumps(event.data)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )


from pydantic import BaseModel


class PatchIngredientsRequest(BaseModel):
    ingredients: list[str]


@router.patch("/{scan_id}/ingredients")
async def patch_ingredients(scan_id: str, payload: PatchIngredientsRequest):
    scan = scan_store.get_scan(scan_id)
    if not scan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found")

    # 1. Save current snapshot to undo stack
    if scan.result:
        scan.undo_stack.append({
            "result": scan.result.model_copy(deep=True),
            "explanations": dict(scan.explanations),
        })

    # 2. Parse new ingredients list synchronously in-memory
    new_items = [parser.parse_item(name) for name in payload.ingredients if name.strip()]

    # 3. Calculate deterministic score synchronously in-memory
    new_result = scoring_engine.calculate_score(new_items, profile=profile_store.get_profile())

    # 4. Fetch explanation only for newly added flagged ingredients not already cached
    for item in new_result.items:
        if item.tier in (SeverityTier.MODERATE, SeverityTier.HIGH):
            if item.canonical_name not in scan.explanations:
                expl = await gemini_client.explain_ingredient(item.canonical_name, item.tier.value)
                scan.explanations[item.canonical_name] = expl

    scan.result = new_result
    scan.status = "completed"

    return {
        "scan_id": scan.id,
        "result": scan.result.model_dump(),
        "explanations": scan.explanations,
    }


@router.post("/{scan_id}/undo")
async def undo_patch(scan_id: str):
    scan = scan_store.get_scan(scan_id)
    if not scan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found")

    if not scan.undo_stack:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Nothing to undo")

    snapshot = scan.undo_stack.pop()
    scan.result = snapshot["result"]
    scan.explanations = snapshot["explanations"]

    return {
        "scan_id": scan.id,
        "result": scan.result.model_dump(),
        "explanations": scan.explanations,
    }


@router.get("", response_model=list[dict])
def list_history():
    scans = scan_store.list_scans()
    return [
        {
            "scan_id": s.id,
            "created_at": s.created_at.isoformat(),
            "status": s.status,
            "score": s.result.score if s.result else None,
            "ingredient_count": len(s.result.items) if s.result else 0,
            "allergen_alerts": s.result.allergen_alerts if s.result else [],
        }
        for s in scans
        if s.status == "completed"
    ]


@router.get("/{scan_id}/details")
def get_scan_details(scan_id: str):
    scan = scan_store.get_scan(scan_id)
    if not scan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found")
    return {
        "scan_id": scan.id,
        "created_at": scan.created_at.isoformat(),
        "status": scan.status,
        "raw_text": scan.raw_text,
        "result": scan.result.model_dump() if scan.result else None,
        "explanations": scan.explanations,
    }


@router.delete("/{scan_id}")
def delete_scan(scan_id: str):
    deleted = scan_store.delete_scan(scan_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found")
    return {"deleted": True, "scan_id": scan_id}


