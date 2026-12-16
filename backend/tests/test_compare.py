from datetime import datetime, timezone
from typing import Optional
import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from backend.app.api.compare import router as compare_router
from backend.app.auth import AuthenticatedUser, get_optional_user
from backend.app.domain.models import ParsedItem, ScanResult, SeverityTier
from backend.app.services.scan_store import ScanRecord, scan_store


def _build_test_app(current_user: Optional[AuthenticatedUser]) -> FastAPI:
    app = FastAPI()
    app.include_router(compare_router)
    app.dependency_overrides[get_optional_user] = lambda: current_user
    return app


def _make_item(
    name: str,
    tier: SeverityTier = SeverityTier.HARMLESS,
    penalty: int = 0,
    flags: Optional[list[str]] = None,
    allergen_tag: Optional[str] = None,
) -> ParsedItem:
    return ParsedItem(
        raw_name=name.lower(),
        canonical_name=name,
        tier=tier,
        tier_applied=tier,
        penalty=penalty,
        flags=flags or [],
        allergen_tag=allergen_tag,
    )


def _make_scan(
    scan_id: str,
    score: int,
    items: list[ParsedItem],
    allergen_alerts: Optional[list[str]] = None,
    user_id: Optional[str] = "user-1",
    status: str = "completed",
    explanations: Optional[dict[str, str]] = None,
) -> ScanRecord:
    result = (
        ScanResult(
            score=score,
            items=items,
            allergen_alerts=allergen_alerts or [],
        )
        if status == "completed"
        else None
    )
    record = ScanRecord(
        id=scan_id,
        user_id=user_id,
        created_at=datetime(2026, 1, 1, tzinfo=timezone.utc),
        status=status,
        result=result,
        explanations=explanations or {},
    )
    scan_store._scans[scan_id] = record
    return record


@pytest.fixture(autouse=True)
def clean_scan_store():
    original = dict(scan_store._scans)
    scan_store._scans.clear()
    yield
    scan_store._scans.clear()
    scan_store._scans.update(original)


@pytest.mark.anyio
async def test_compare_success_left_wins_and_allergen_diff():
    _make_scan(
        "scan-left",
        score=88,
        items=[
            _make_item("Water", SeverityTier.HARMLESS, penalty=0),
            _make_item("Sugar", SeverityTier.MODERATE, penalty=8),
            _make_item("Soy Lecithin", SeverityTier.LOW, penalty=2, allergen_tag="Soy", flags=["Allergen conflict: Soy"]),
        ],
        allergen_alerts=["Soy"],
        explanations={"Sugar": "Added sweetener."},
    )
    _make_scan(
        "scan-right",
        score=70,
        items=[
            _make_item("Water", SeverityTier.HARMLESS, penalty=0),
            _make_item("Sugar", SeverityTier.MODERATE, penalty=8),
            _make_item("Red 40", SeverityTier.HIGH, penalty=20),
            _make_item("Whey", SeverityTier.LOW, penalty=2, allergen_tag="Milk", flags=["Allergen conflict: Milk"]),
        ],
        allergen_alerts=["Milk"],
        explanations={"Red 40": "Synthetic dye."},
    )

    app = _build_test_app(AuthenticatedUser(user_id="user-1"))
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get("/api/compare", params={"left": "scan-left", "right": "scan-right"})

    assert res.status_code == 200
    body = res.json()

    assert body["left"]["scan_id"] == "scan-left"
    assert body["left"]["score"] == 88
    assert body["left"]["allergen_alerts"] == ["Soy"]
    assert body["left"]["explanations"] == {"Sugar": "Added sweetener."}
    assert len(body["left"]["items"]) == 3

    assert body["right"]["scan_id"] == "scan-right"
    assert body["right"]["score"] == 70
    assert body["right"]["allergen_alerts"] == ["Milk"]

    diff = body["diff"]
    assert diff["score_delta"] == 18
    assert diff["winner"] == "left"
    assert diff["shared_ingredients"] == ["Water", "Sugar"]
    assert diff["left_only_flagged"] == ["Soy Lecithin"]
    assert diff["right_only_flagged"] == ["Red 40", "Whey"]
    assert diff["left_only_allergens"] == ["Soy"]
    assert diff["right_only_allergens"] == ["Milk"]


@pytest.mark.anyio
async def test_compare_right_wins_and_tie():
    _make_scan("scan-a", score=65, items=[_make_item("Corn Syrup", SeverityTier.HIGH, penalty=20)])
    _make_scan("scan-b", score=92, items=[_make_item("Oats", SeverityTier.HARMLESS, penalty=0)])
    _make_scan("scan-c", score=92, items=[_make_item("Oats", SeverityTier.HARMLESS, penalty=0)])

    app = _build_test_app(AuthenticatedUser(user_id="user-1"))
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res_right = await ac.get("/api/compare", params={"left": "scan-a", "right": "scan-b"})
        assert res_right.status_code == 200
        assert res_right.json()["diff"]["score_delta"] == -27
        assert res_right.json()["diff"]["winner"] == "right"

        res_tie = await ac.get("/api/compare", params={"left": "scan-b", "right": "scan-c"})
        assert res_tie.status_code == 200
        assert res_tie.json()["diff"]["score_delta"] == 0
        assert res_tie.json()["diff"]["winner"] == "tie"


@pytest.mark.anyio
async def test_compare_same_id_returns_400():
    _make_scan("scan-1", score=80, items=[_make_item("Water")])
    app = _build_test_app(AuthenticatedUser(user_id="user-1"))
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get("/api/compare", params={"left": "scan-1", "right": "scan-1"})
    assert res.status_code == 400


@pytest.mark.anyio
async def test_compare_incomplete_scan_returns_400():
    _make_scan("scan-done", score=90, items=[_make_item("Water")])
    _make_scan("scan-pending", score=0, items=[], status="pending")

    app = _build_test_app(AuthenticatedUser(user_id="user-1"))
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get("/api/compare", params={"left": "scan-done", "right": "scan-pending"})
    assert res.status_code == 400


@pytest.mark.anyio
async def test_compare_cross_user_isolation_returns_403():
    _make_scan("scan-mine", score=90, items=[_make_item("Water")], user_id="user-1")
    _make_scan("scan-theirs", score=80, items=[_make_item("Sugar", SeverityTier.MODERATE, penalty=8)], user_id="user-2")

    app = _build_test_app(AuthenticatedUser(user_id="user-1"))
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get("/api/compare", params={"left": "scan-mine", "right": "scan-theirs"})
    assert res.status_code == 403


@pytest.mark.anyio
async def test_compare_missing_scan_returns_404():
    _make_scan("scan-exists", score=90, items=[_make_item("Water")])

    app = _build_test_app(AuthenticatedUser(user_id="user-1"))
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res_left = await ac.get("/api/compare", params={"left": "missing-id", "right": "scan-exists"})
        res_right = await ac.get("/api/compare", params={"left": "scan-exists", "right": "missing-id"})
    assert res_left.status_code == 404
    assert res_right.status_code == 404
