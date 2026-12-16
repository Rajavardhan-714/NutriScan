from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status

from backend.app.auth import AuthenticatedUser, get_optional_user
from backend.app.domain.models import ParsedItem, SeverityTier
from backend.app.repositories.scan_repository import scan_repository
from backend.app.services.scan_store import ScanRecord, scan_store

router = APIRouter(prefix="/api/compare", tags=["compare"])


def _find_scan(scan_id: str, user_id: Optional[str]) -> ScanRecord:
    """Locate a scan in scan_store or scan_repository and enforce user isolation."""
    scan = scan_store.get_scan(scan_id) or scan_repository.get_scan(scan_id)
    if not scan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan not found")
    if scan.user_id and scan.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    return scan


def _is_flagged(item: ParsedItem) -> bool:
    """Return True if an ingredient carries a severity penalty, tier warning, or dietary flag."""
    effective_tier = item.tier_applied or item.tier
    return (
        bool(item.flags)
        or item.penalty > 0
        or effective_tier in (SeverityTier.LOW, SeverityTier.MODERATE, SeverityTier.HIGH)
    )


def _unique_ordered(values: List[str]) -> List[str]:
    """Deduplicate strings while preserving first-seen order."""
    seen = set()
    ordered: List[str] = []
    for val in values:
        if val not in seen:
            seen.add(val)
            ordered.append(val)
    return ordered


def _serialize_side(scan: ScanRecord) -> dict:
    assert scan.result is not None
    return {
        "scan_id": scan.id,
        "created_at": scan.created_at.isoformat(),
        "score": scan.result.score,
        "allergen_alerts": list(scan.result.allergen_alerts),
        "items": [item.model_dump() for item in scan.result.items],
        "explanations": dict(scan.explanations),
    }


@router.get("")
def compare_scans(
    left: str,
    right: str,
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
):
    if left == right:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot compare a scan with itself",
        )

    user_id = user.user_id if user else None
    left_scan = _find_scan(left, user_id)
    right_scan = _find_scan(right, user_id)

    if (
        left_scan.status != "completed"
        or left_scan.result is None
        or right_scan.status != "completed"
        or right_scan.result is None
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Both scans must be completed to compare",
        )

    score_delta = left_scan.result.score - right_scan.result.score
    if score_delta > 0:
        winner = "left"
    elif score_delta < 0:
        winner = "right"
    else:
        winner = "tie"

    left_names = _unique_ordered([item.canonical_name for item in left_scan.result.items])
    right_name_set = {item.canonical_name for item in right_scan.result.items}
    shared_ingredients = [name for name in left_names if name in right_name_set]

    left_flagged = _unique_ordered(
        [item.canonical_name for item in left_scan.result.items if _is_flagged(item)]
    )
    right_flagged = _unique_ordered(
        [item.canonical_name for item in right_scan.result.items if _is_flagged(item)]
    )
    left_flagged_set = set(left_flagged)
    right_flagged_set = set(right_flagged)

    left_only_flagged = [name for name in left_flagged if name not in right_flagged_set]
    right_only_flagged = [name for name in right_flagged if name not in left_flagged_set]

    left_allergens = _unique_ordered(list(left_scan.result.allergen_alerts))
    right_allergens = _unique_ordered(list(right_scan.result.allergen_alerts))
    left_allergen_set = set(left_allergens)
    right_allergen_set = set(right_allergens)

    left_only_allergens = [a for a in left_allergens if a not in right_allergen_set]
    right_only_allergens = [a for a in right_allergens if a not in left_allergen_set]

    return {
        "left": _serialize_side(left_scan),
        "right": _serialize_side(right_scan),
        "diff": {
            "score_delta": score_delta,
            "winner": winner,
            "shared_ingredients": shared_ingredients,
            "left_only_flagged": left_only_flagged,
            "right_only_flagged": right_only_flagged,
            "left_only_allergens": left_only_allergens,
            "right_only_allergens": right_only_allergens,
        },
    }
