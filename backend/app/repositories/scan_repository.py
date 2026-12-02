from datetime import datetime, timezone
import logging
import os
from typing import Dict, List, Optional, Set
from backend.app.domain.models import ParsedItem, ScanResult, SeverityTier, TIER_PENALTIES
from backend.app.domain.scoring import UNKNOWN_WORST_CASE_TIER, get_scoring_version
from backend.app.services.scan_store import ScanRecord

logger = logging.getLogger(__name__)


class SupabaseScanRepository:
    """Supabase-backed repository for scans, items, and explanations with in-memory fallback."""

    def __init__(self, supabase_client=None):
        self._client = supabase_client
        self._fallback_scans: Dict[str, ScanRecord] = {}
        self._scan_users: Dict[str, str] = {}
        self._user_scans: Dict[str, Set[str]] = {}

    def _get_client(self):
        if self._client is not None:
            return self._client
        url = os.environ.get("SUPABASE_URL")
        key = os.environ.get("SUPABASE_SERVICE_KEY") or os.environ.get("SUPABASE_ANON_KEY")
        if not url or not key:
            return None
        try:
            from supabase import create_client

            return create_client(url, key)
        except Exception as exc:
            logger.warning("Could not initialize Supabase client for ScanRepository: %s", exc)
            return None

    def save_completed_scan(
        self, scan_record: ScanRecord, user_id: Optional[str] = None
    ) -> bool:
        """Persists a completed scan along with its items and explanations."""
        uid = user_id or getattr(scan_record, "user_id", None) or self._scan_users.get(scan_record.id)
        if uid is not None:
            if "user_id" in getattr(scan_record, "model_fields", {}):
                setattr(scan_record, "user_id", uid)
            self._scan_users[scan_record.id] = uid
            self._user_scans.setdefault(uid, set()).add(scan_record.id)

        # Store in fallback
        self._fallback_scans[scan_record.id] = scan_record

        client = self._get_client()
        if client and uid:
            try:
                # 1. Upsert scan record (Zero-storage invariant: image_bytes never persisted)
                created_iso = (
                    scan_record.created_at.isoformat()
                    if hasattr(scan_record.created_at, "isoformat")
                    else str(scan_record.created_at)
                )
                scan_payload = {
                    "id": scan_record.id,
                    "user_id": uid,
                    "created_at": created_iso,
                    "status": scan_record.status,
                    "raw_text": scan_record.raw_text,
                    "score": scan_record.result.score if scan_record.result else None,
                    "mime_type": scan_record.mime_type,
                }
                client.table("scans").upsert(scan_payload, on_conflict="id").execute()

                # 2. Persist scan items
                if scan_record.result and scan_record.result.items:
                    client.table("scan_items").delete().eq("scan_id", scan_record.id).execute()
                    item_rows = []
                    for idx, item in enumerate(scan_record.result.items):
                        tier_applied = (
                            item.tier_applied.value
                            if hasattr(item.tier_applied, "value")
                            else str(
                                item.tier_applied
                                or (item.tier.value if hasattr(item.tier, "value") else item.tier)
                            )
                        )
                        item_rows.append(
                            {
                                "scan_id": scan_record.id,
                                "position": idx,
                                "raw_name": item.raw_name,
                                "canonical_name": item.canonical_name,
                                "tier_applied": tier_applied,
                                "flags": item.flags,
                                "penalty": item.penalty,
                                "allergen_tag": item.allergen_tag,
                                "animal_derived": item.animal_derived,
                                "sugar_related": item.sugar_related,
                                "parent": item.parent,
                            }
                        )
                    if item_rows:
                        client.table("scan_items").insert(item_rows).execute()

                # 3. Persist scan explanations
                if scan_record.explanations:
                    client.table("scan_explanations").delete().eq(
                        "scan_id", scan_record.id
                    ).execute()
                    expl_rows = []
                    for ing_name, expl_text in scan_record.explanations.items():
                        tier_name = "Unreviewed"
                        if scan_record.result and scan_record.result.items:
                            for itm in scan_record.result.items:
                                if (
                                    itm.canonical_name == ing_name
                                    or itm.raw_name == ing_name
                                ):
                                    tier_name = (
                                        itm.tier.value
                                        if hasattr(itm.tier, "value")
                                        else str(itm.tier)
                                    )
                                    break
                        expl_rows.append(
                            {
                                "scan_id": scan_record.id,
                                "canonical_name": ing_name,
                                "explanation": expl_text,
                                "tier": tier_name,
                            }
                        )
                    if expl_rows:
                        client.table("scan_explanations").insert(expl_rows).execute()

                return True
            except Exception as exc:
                logger.warning(
                    "Failed to persist scan %s to Supabase: %s", scan_record.id, exc
                )

        return True

    def get_scan(
        self, scan_id: str, user_id: Optional[str] = None
    ) -> Optional[ScanRecord]:
        """Fetch scan by scan_id, checking in-memory cache and Supabase."""
        # Check in-memory fallback
        if scan_id in self._fallback_scans:
            scan = self._fallback_scans[scan_id]
            scan_uid = getattr(scan, "user_id", None) or self._scan_users.get(scan_id)
            if user_id is not None and scan_uid is not None and scan_uid != user_id:
                return None
            return scan

        client = self._get_client()
        if client:
            try:
                q = client.table("scans").select("*").eq("id", scan_id)
                if user_id:
                    q = q.eq("user_id", user_id)
                res = q.execute()
                if res.data and len(res.data) > 0:
                    row = res.data[0]
                    # Fetch items
                    items_res = (
                        client.table("scan_items")
                        .select("*")
                        .eq("scan_id", scan_id)
                        .order("position")
                        .execute()
                    )
                    items: List[ParsedItem] = []
                    allergen_alerts: Set[str] = set()
                    for r in items_res.data or []:
                        tier_str = r.get("tier_applied") or "Unreviewed"
                        try:
                            tier_enum = SeverityTier(tier_str)
                        except ValueError:
                            tier_enum = SeverityTier.UNCURATED

                        flags = r.get("flags") or []
                        for f in flags:
                            if f.startswith("Allergen conflict: "):
                                allergen_alerts.add(f.replace("Allergen conflict: ", ""))

                        items.append(
                            ParsedItem(
                                raw_name=r.get("raw_name") or "",
                                canonical_name=r.get("canonical_name") or "",
                                tier=tier_enum,
                                parent=r.get("parent"),
                                allergen_tag=r.get("allergen_tag"),
                                animal_derived=bool(r.get("animal_derived", False)),
                                sugar_related=bool(r.get("sugar_related", False)),
                                flags=flags,
                                tier_applied=tier_enum,
                                penalty=int(r.get("penalty", 0)),
                            )
                        )

                    # Fetch explanations
                    expl_res = (
                        client.table("scan_explanations")
                        .select("*")
                        .eq("scan_id", scan_id)
                        .execute()
                    )
                    explanations = {
                        r["canonical_name"]: r["explanation"]
                        for r in (expl_res.data or [])
                    }

                    scan_result = None
                    if row.get("score") is not None or items:
                        stored_score = int(row.get("score") or 0)
                        penalty_total = sum(i.penalty for i in items)
                        base_score = max(0, min(100, 100 - penalty_total))
                        unknown_count = sum(
                            1
                            for i in items
                            if i.tier in (SeverityTier.UNKNOWN, SeverityTier.UNCURATED)
                            and "Precautionary / Traces" not in i.flags
                        )

                        # Reopened-scan rule: never recompute stored_score.
                        # If stored_score is inconsistent with clamp(100 - penalty_total, 0..100)
                        # (e.g. a v1 allergen-capped scan), keep scoring_version="v1" and no range.
                        active_version = get_scoring_version()
                        if active_version == "v2" and stored_score == base_score:
                            res_version = "v2"
                            cap_applied = False
                            score_max: Optional[int] = stored_score
                            worst_case = penalty_total + (
                                unknown_count * TIER_PENALTIES[UNKNOWN_WORST_CASE_TIER]
                            )
                            score_min: Optional[int] = max(0, min(100, 100 - worst_case))
                        else:
                            res_version = "v1"
                            cap_applied = bool(allergen_alerts and base_score > 40)
                            score_min = None
                            score_max = None

                        scan_result = ScanResult(
                            score=stored_score,
                            penalty_total=penalty_total,
                            cap_applied=cap_applied,
                            items=items,
                            allergen_alerts=sorted(list(allergen_alerts)),
                            scoring_version=res_version,
                            score_min=score_min,
                            score_max=score_max,
                        )

                    try:
                        created_dt = datetime.fromisoformat(row["created_at"])
                    except Exception:
                        created_dt = datetime.now(timezone.utc)

                    scan = ScanRecord(
                        id=row["id"],
                        created_at=created_dt,
                        status=row.get("status", "completed"),
                        raw_text=row.get("raw_text"),
                        result=scan_result,
                        explanations=explanations,
                        mime_type=row.get("mime_type", "image/jpeg"),
                    )
                    if "user_id" in getattr(scan, "model_fields", {}):
                        setattr(scan, "user_id", row.get("user_id"))
                    self._scan_users[scan.id] = row.get("user_id")
                    self._fallback_scans[scan.id] = scan
                    return scan
            except Exception as exc:
                logger.warning("Failed to fetch scan %s from Supabase: %s", scan_id, exc)

        return None

    def list_scans(self, user_id: Optional[str] = None) -> List[ScanRecord]:
        """List all scans for a user ordered by created_at descending."""
        client = self._get_client()
        if client and user_id:
            try:
                res = (
                    client.table("scans")
                    .select("id")
                    .eq("user_id", user_id)
                    .order("created_at", desc=True)
                    .execute()
                )
                scans = []
                for row in res.data or []:
                    s = self.get_scan(row["id"], user_id=user_id)
                    if s:
                        scans.append(s)
                if scans:
                    return scans
            except Exception as exc:
                logger.warning("Failed to list scans from Supabase: %s", exc)

        # Fallback to in-memory store
        records = list(self._fallback_scans.values())
        if user_id is not None:
            records = [
                r
                for r in records
                if getattr(r, "user_id", None) == user_id
                or self._scan_users.get(r.id) == user_id
                or r.id in self._user_scans.get(user_id, set())
            ]
        return sorted(records, key=lambda s: s.created_at, reverse=True)

    def delete_scan(self, scan_id: str, user_id: Optional[str] = None) -> bool:
        """Delete scan from database and in-memory cache, enforcing user isolation."""
        deleted = False

        if scan_id in self._fallback_scans:
            scan = self._fallback_scans[scan_id]
            scan_uid = getattr(scan, "user_id", None) or self._scan_users.get(scan_id)
            if user_id is not None and scan_uid is not None and scan_uid != user_id:
                return False
            del self._fallback_scans[scan_id]
            if scan_id in self._scan_users:
                del self._scan_users[scan_id]
            if scan_uid and scan_uid in self._user_scans:
                self._user_scans[scan_uid].discard(scan_id)
            deleted = True

        client = self._get_client()
        if client:
            try:
                q = client.table("scans").delete().eq("id", scan_id)
                if user_id:
                    q = q.eq("user_id", user_id)
                res = q.execute()
                if res.data and len(res.data) > 0:
                    deleted = True
            except Exception as exc:
                logger.warning("Failed to delete scan %s from Supabase: %s", scan_id, exc)

        return deleted


scan_repository = SupabaseScanRepository()
