import logging
import pytest

from backend.app.domain.models import DietaryProfile, ParsedItem, SeverityTier
from backend.app.domain.scoring import ScoringEngine


def _item(
    raw_name: str,
    tier: SeverityTier,
    *,
    allergen_tag: str | None = None,
    animal_derived: bool = False,
    sugar_related: bool = False,
    flags: list[str] | None = None,
) -> ParsedItem:
    return ParsedItem(
        raw_name=raw_name,
        canonical_name=raw_name.lower(),
        tier=tier,
        allergen_tag=allergen_tag,
        animal_derived=animal_derived,
        sugar_related=sugar_related,
        flags=list(flags) if flags else [],
    )


V1_BASELINE_CASES = [
    (
        "clean_low",
        [_item("water", SeverityTier.LOW), _item("oats", SeverityTier.LOW)],
        DietaryProfile(),
        {
            "score": 96,
            "penalty_total": 4,
            "cap_applied": False,
            "allergen_alerts": [],
            "incomplete_analysis": False,
            "item_tiers_applied": [SeverityTier.LOW, SeverityTier.LOW],
            "item_penalties": [2, 2],
            "item_flags": [[], []],
            "item_may_contain": [False, False],
        },
    ),
    (
        "mixed_tiers",
        [
            _item("sugar", SeverityTier.MODERATE, sugar_related=True),
            _item("red 40", SeverityTier.HIGH),
            _item("salt", SeverityTier.LOW),
        ],
        DietaryProfile(),
        {
            "score": 70,
            "penalty_total": 30,
            "cap_applied": False,
            "allergen_alerts": [],
            "incomplete_analysis": False,
            "item_tiers_applied": [SeverityTier.MODERATE, SeverityTier.HIGH, SeverityTier.LOW],
            "item_penalties": [8, 20, 2],
            "item_flags": [[], [], []],
            "item_may_contain": [False, False, False],
        },
    ),
    (
        "allergen_capped",
        [
            _item("milk", SeverityTier.LOW, allergen_tag="milk", animal_derived=True),
            _item("sugar", SeverityTier.MODERATE, sugar_related=True),
        ],
        DietaryProfile(allergies=["milk"]),
        {
            "score": 40,
            "penalty_total": 10,
            "cap_applied": True,
            "allergen_alerts": ["milk"],
            "incomplete_analysis": False,
            "item_tiers_applied": [SeverityTier.LOW, SeverityTier.MODERATE],
            "item_penalties": [2, 8],
            "item_flags": [["Allergen conflict: milk"], []],
            "item_may_contain": [False, False],
        },
    ),
    (
        "allergen_uncapped_below_40",
        [
            _item("milk", SeverityTier.LOW, allergen_tag="milk", animal_derived=True),
            _item("a", SeverityTier.HIGH),
            _item("b", SeverityTier.HIGH),
            _item("c", SeverityTier.HIGH),
        ],
        DietaryProfile(allergies=["milk"]),
        {
            "score": 38,
            "penalty_total": 62,
            "cap_applied": False,
            "allergen_alerts": ["milk"],
            "incomplete_analysis": False,
            "item_tiers_applied": [
                SeverityTier.LOW,
                SeverityTier.HIGH,
                SeverityTier.HIGH,
                SeverityTier.HIGH,
            ],
            "item_penalties": [2, 20, 20, 20],
            "item_flags": [["Allergen conflict: milk"], [], [], []],
            "item_may_contain": [False, False, False, False],
        },
    ),
    (
        "vegan_animal",
        [
            _item("whey", SeverityTier.LOW, allergen_tag="milk", animal_derived=True),
            _item("sugar", SeverityTier.MODERATE, sugar_related=True),
        ],
        DietaryProfile(is_vegan=True),
        {
            "score": 75,
            "penalty_total": 25,
            "cap_applied": False,
            "allergen_alerts": [],
            "incomplete_analysis": False,
            "item_tiers_applied": [SeverityTier.LOW, SeverityTier.MODERATE],
            "item_penalties": [17, 8],
            "item_flags": [["Not vegan"], []],
            "item_may_contain": [False, False],
        },
    ),
    (
        "diabetic_sugar",
        [
            _item("honey", SeverityTier.LOW, sugar_related=True),
            _item("hfcs", SeverityTier.MODERATE, sugar_related=True),
        ],
        DietaryProfile(is_diabetic=True),
        {
            "score": 72,
            "penalty_total": 28,
            "cap_applied": False,
            "allergen_alerts": [],
            "incomplete_analysis": False,
            "item_tiers_applied": [SeverityTier.MODERATE, SeverityTier.HIGH],
            "item_penalties": [8, 20],
            "item_flags": [["Diabetic: elevated to Moderate"], ["Diabetic: elevated to High"]],
            "item_may_contain": [False, False],
        },
    ),
    (
        "incomplete_with_precautionary",
        [
            _item("water", SeverityTier.LOW),
            _item("mystery", SeverityTier.UNKNOWN),
            _item("traces of nuts", SeverityTier.UNKNOWN, flags=["Precautionary / Traces"]),
        ],
        DietaryProfile(allergies=["peanut"]),
        {
            "score": 98,
            "penalty_total": 2,
            "cap_applied": False,
            "allergen_alerts": [],
            "incomplete_analysis": True,
            "item_tiers_applied": [SeverityTier.LOW, SeverityTier.UNKNOWN, SeverityTier.UNKNOWN],
            "item_penalties": [2, 0, 0],
            "item_flags": [[], [], ["Precautionary / Traces"]],
            "item_may_contain": [False, True, True],
        },
    ),
    (
        "six_high_floor",
        [_item(f"h{i}", SeverityTier.HIGH) for i in range(6)],
        DietaryProfile(),
        {
            "score": 0,
            "penalty_total": 120,
            "cap_applied": False,
            "allergen_alerts": [],
            "incomplete_analysis": False,
            "item_tiers_applied": [SeverityTier.HIGH] * 6,
            "item_penalties": [20] * 6,
            "item_flags": [[]] * 6,
            "item_may_contain": [False] * 6,
        },
    ),
]


@pytest.mark.parametrize("case_id,items,profile,expected", V1_BASELINE_CASES, ids=[c[0] for c in V1_BASELINE_CASES])
def test_v1_identity_parametrized(monkeypatch, case_id, items, profile, expected):
    monkeypatch.delenv("SCORING_VERSION", raising=False)
    engine = ScoringEngine()
    res = engine.calculate_score(items, profile=profile)

    assert res.score == expected["score"]
    assert res.penalty_total == expected["penalty_total"]
    assert res.cap_applied == expected["cap_applied"]
    assert res.allergen_alerts == expected["allergen_alerts"]
    assert res.incomplete_analysis == expected["incomplete_analysis"]
    assert [it.tier_applied for it in res.items] == expected["item_tiers_applied"]
    assert [it.penalty for it in res.items] == expected["item_penalties"]
    assert [it.flags for it in res.items] == expected["item_flags"]
    assert [it.may_contain_allergens for it in res.items] == expected["item_may_contain"]
    assert res.scoring_version == "v1"
    assert res.score_min is None
    assert res.score_max is None


def test_v2_allergen_match_is_gate_only(monkeypatch):
    monkeypatch.setenv("SCORING_VERSION", "v2")
    engine = ScoringEngine()
    items = [
        _item("milk", SeverityTier.LOW, allergen_tag="milk", animal_derived=True),
        _item("sugar", SeverityTier.MODERATE, sugar_related=True),
    ]
    no_allergy = engine.calculate_score(items, profile=DietaryProfile())
    with_allergy = engine.calculate_score(items, profile=DietaryProfile(allergies=["milk"]))

    assert with_allergy.score == no_allergy.score == 90
    assert with_allergy.cap_applied is False
    assert with_allergy.allergen_alerts == ["milk"]
    assert "Allergen conflict: milk" in with_allergy.items[0].flags
    assert with_allergy.scoring_version == "v2"


def test_v2_vegan_no_penalty_keeps_flag(monkeypatch):
    monkeypatch.setenv("SCORING_VERSION", "v2")
    engine = ScoringEngine()
    items = [
        _item("whey", SeverityTier.LOW, allergen_tag="milk", animal_derived=True),
        _item("sugar", SeverityTier.MODERATE, sugar_related=True),
    ]
    res = engine.calculate_score(items, profile=DietaryProfile(is_vegan=True))

    assert res.score == 90
    assert res.penalty_total == 10
    assert "Not vegan" in res.items[0].flags
    assert res.items[0].penalty == 2


def test_v2_range_with_unknowns(monkeypatch):
    monkeypatch.setenv("SCORING_VERSION", "v2")
    engine = ScoringEngine()
    items = [
        _item("sugar", SeverityTier.MODERATE),
        _item("red 40", SeverityTier.HIGH),
        _item("salt", SeverityTier.LOW),
        _item("mystery 1", SeverityTier.UNKNOWN),
        _item("mystery 2", SeverityTier.UNCURATED),
    ]
    res = engine.calculate_score(items, profile=DietaryProfile())

    assert res.penalty_total == 30
    assert res.score == 70
    assert res.score_max == 70
    assert res.score_min == 30  # 100 - (30 + 2 * 20)


def test_v2_range_zero_unknowns_min_equals_max(monkeypatch):
    monkeypatch.setenv("SCORING_VERSION", "v2")
    engine = ScoringEngine()
    items = [_item("water", SeverityTier.LOW), _item("sugar", SeverityTier.MODERATE)]
    res = engine.calculate_score(items, profile=DietaryProfile())

    assert res.score == 90
    assert res.score_min == 90
    assert res.score_max == 90


def test_v2_precautionary_excluded_from_range(monkeypatch):
    monkeypatch.setenv("SCORING_VERSION", "v2")
    engine = ScoringEngine()
    items = [
        _item("water", SeverityTier.LOW),
        _item("mystery", SeverityTier.UNKNOWN),
        _item("traces of nuts", SeverityTier.UNKNOWN, flags=["Precautionary / Traces"]),
    ]
    res = engine.calculate_score(items, profile=DietaryProfile())

    assert res.score == 98
    assert res.score_max == 98
    assert res.score_min == 78  # U=1 (not 2) -> 100 - (2 + 20)


def test_v2_six_high_floor(monkeypatch):
    monkeypatch.setenv("SCORING_VERSION", "v2")
    engine = ScoringEngine()
    items = [_item(f"h{i}", SeverityTier.HIGH) for i in range(6)]
    res = engine.calculate_score(items, profile=DietaryProfile())

    assert res.score == 0
    assert res.score_min == 0
    assert res.score_max == 0


def test_v2_diabetic_bump_still_applies(monkeypatch):
    monkeypatch.setenv("SCORING_VERSION", "v2")
    engine = ScoringEngine()
    items = [
        _item("honey", SeverityTier.LOW, sugar_related=True),
        _item("hfcs", SeverityTier.MODERATE, sugar_related=True),
    ]
    res = engine.calculate_score(items, profile=DietaryProfile(is_diabetic=True))

    assert res.score == 72
    assert res.penalty_total == 28
    assert res.items[0].tier_applied == SeverityTier.MODERATE
    assert res.items[1].tier_applied == SeverityTier.HIGH


def test_invalid_scoring_version_falls_back_to_v1_with_warning(monkeypatch, caplog):
    monkeypatch.setenv("SCORING_VERSION", "v99")
    engine = ScoringEngine()
    items = [_item("milk", SeverityTier.LOW, allergen_tag="milk")]

    with caplog.at_level(logging.WARNING):
        res = engine.calculate_score(items, profile=DietaryProfile(allergies=["milk"]))

    assert res.scoring_version == "v1"
    assert res.score == 40
    assert res.cap_applied is True
    assert res.score_min is None
    assert res.score_max is None
    assert "Invalid SCORING_VERSION" in caplog.text


def test_scoring_version_read_at_call_time(monkeypatch):
    engine = ScoringEngine()
    items = [_item("milk", SeverityTier.LOW, allergen_tag="milk")]
    prof = DietaryProfile(allergies=["milk"])

    monkeypatch.setenv("SCORING_VERSION", "v1")
    res_v1 = engine.calculate_score(items, profile=prof)
    assert res_v1.scoring_version == "v1"
    assert res_v1.score == 40
    assert res_v1.cap_applied is True

    monkeypatch.setenv("SCORING_VERSION", "v2")
    res_v2 = engine.calculate_score(items, profile=prof)
    assert res_v2.scoring_version == "v2"
    assert res_v2.score == 98
    assert res_v2.cap_applied is False


def _make_fake_supabase_client(scan_row: dict, item_rows: list[dict]):
    class _Resp:
        def __init__(self, data):
            self.data = data

    class _Query:
        def __init__(self, table_name):
            self.table_name = table_name

        def select(self, *_args, **_kwargs):
            return self

        def eq(self, *_args, **_kwargs):
            return self

        def order(self, *_args, **_kwargs):
            return self

        def execute(self):
            if self.table_name == "scans":
                return _Resp([scan_row])
            if self.table_name == "scan_items":
                return _Resp(item_rows)
            return _Resp([])

    class _Client:
        def table(self, name):
            return _Query(name)

    return _Client()


def test_reopened_v1_capped_scan_under_v2_stays_v1_with_no_range(monkeypatch):
    from backend.app.repositories.scan_repository import SupabaseScanRepository

    monkeypatch.setenv("SCORING_VERSION", "v2")
    repo = SupabaseScanRepository()
    fake_client = _make_fake_supabase_client(
        scan_row={
            "id": "scan-v1-capped",
            "user_id": "user-1",
            "status": "completed",
            "score": 40,
            "raw_text": "milk, mystery",
            "created_at": "2026-12-01T00:00:00+00:00",
            "mime_type": "image/jpeg",
        },
        item_rows=[
            {
                "raw_name": "milk",
                "canonical_name": "milk",
                "tier_applied": "Low",
                "allergen_tag": "milk",
                "animal_derived": True,
                "sugar_related": False,
                "flags": ["Allergen conflict: milk"],
                "penalty": 2,
            },
            {
                "raw_name": "mystery",
                "canonical_name": "mystery",
                "tier_applied": "Not in database",
                "flags": [],
                "penalty": 0,
            },
        ],
    )
    monkeypatch.setattr(repo, "_get_client", lambda: fake_client)

    rec = repo.get_scan("scan-v1-capped", user_id="user-1")
    assert rec is not None and rec.result is not None
    assert rec.result.score == 40
    assert rec.result.scoring_version == "v1"
    assert rec.result.cap_applied is True
    assert rec.result.score_min is None
    assert rec.result.score_max is None


def test_reopened_consistent_scan_under_v2_returns_v2_and_range(monkeypatch):
    from backend.app.repositories.scan_repository import SupabaseScanRepository

    monkeypatch.setenv("SCORING_VERSION", "v2")
    repo = SupabaseScanRepository()
    fake_client = _make_fake_supabase_client(
        scan_row={
            "id": "scan-v2-ok",
            "user_id": "user-1",
            "status": "completed",
            "score": 98,
            "raw_text": "water, mystery",
            "created_at": "2026-12-01T00:00:00+00:00",
            "mime_type": "image/jpeg",
        },
        item_rows=[
            {
                "raw_name": "water",
                "canonical_name": "water",
                "tier_applied": "Low",
                "flags": [],
                "penalty": 2,
            },
            {
                "raw_name": "mystery",
                "canonical_name": "mystery",
                "tier_applied": "Unreviewed",
                "flags": ["Unreviewed"],
                "penalty": 0,
            },
        ],
    )
    monkeypatch.setattr(repo, "_get_client", lambda: fake_client)

    rec = repo.get_scan("scan-v2-ok", user_id="user-1")
    assert rec is not None and rec.result is not None
    assert rec.result.score == 98
    assert rec.result.scoring_version == "v2"
    assert rec.result.cap_applied is False
    assert rec.result.score_max == 98
    assert rec.result.score_min == 78


@pytest.mark.anyio
async def test_patch_and_undo_return_consistent_v2_range(monkeypatch):
    from httpx import ASGITransport, AsyncClient
    from unittest.mock import AsyncMock
    from backend.app.main import app
    from backend.app.api.scans import scan_store, gemini_client
    from backend.app.domain.models import ScanResult

    monkeypatch.setenv("SCORING_VERSION", "v2")
    monkeypatch.setattr(gemini_client, "api_key", "test-key")
    monkeypatch.setattr(gemini_client, "explain_ingredient", AsyncMock(return_value="Mock explanation."))

    scan = scan_store.create_scan(b"fake", "image/jpeg")
    scan.status = "completed"
    scan.result = ScanResult(
        score=98,
        penalty_total=2,
        cap_applied=False,
        items=[_item("water", SeverityTier.LOW)],
        allergen_alerts=[],
        incomplete_analysis=False,
        scoring_version="v2",
        score_min=98,
        score_max=98,
    )

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        patch_res = await ac.patch(
            f"/api/scans/{scan.id}/ingredients",
            json={"ingredients": ["water", "completelyunknownxyz123"]},
        )
        assert patch_res.status_code == 200
        patched = patch_res.json()["result"]
        unknown_count = sum(
            1
            for it in patched["items"]
            if it["tier"] in ("Not in database", "Unreviewed")
            and "Precautionary / Traces" not in it["flags"]
        )
        assert unknown_count >= 1
        assert patched["scoring_version"] == "v2"
        assert patched["score_max"] == patched["score"]
        assert patched["score_min"] == max(0, patched["score"] - 20 * unknown_count)

        undo_res = await ac.post(f"/api/scans/{scan.id}/undo")
        assert undo_res.status_code == 200
        undone = undo_res.json()["result"]
        assert undone["scoring_version"] == "v2"
        assert undone["score_min"] == 98
        assert undone["score_max"] == 98
