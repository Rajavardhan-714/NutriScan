from datetime import datetime, timezone
import os
import time
from typing import Any, Dict, List, Optional
import uuid
from pydantic import BaseModel, Field

from backend.app.domain.models import ParsedItem, ScanResult

DEFAULT_SCAN_STORE_TTL_SECONDS = 3600
DEFAULT_SCAN_STORE_MAX_ENTRIES = 500


class ScanRecord(BaseModel):
    id: str = Field(default_factory=lambda: f"scan-{uuid.uuid4().hex[:12]}")
    user_id: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    status: str = "pending"
    raw_text: Optional[str] = None
    result: Optional[ScanResult] = None
    explanations: Dict[str, str] = Field(default_factory=dict)
    undo_stack: List[Dict[str, Any]] = Field(default_factory=list)
    # Transient in-memory image buffer; discarded immediately after OCR
    image_bytes: Optional[bytes] = None
    mime_type: str = "image/jpeg"


class ScanStore:
    def __init__(
        self,
        ttl_seconds: Optional[int] = None,
        max_entries: Optional[int] = None,
    ):
        self._scans: Dict[str, ScanRecord] = {}
        self._cached_at: Dict[str, float] = {}
        self._ttl_seconds = ttl_seconds
        self._max_entries = max_entries

    def _effective_ttl(self) -> int:
        if self._ttl_seconds is not None:
            return self._ttl_seconds
        try:
            return int(os.environ.get("SCAN_STORE_TTL_SECONDS", str(DEFAULT_SCAN_STORE_TTL_SECONDS)))
        except ValueError:
            return DEFAULT_SCAN_STORE_TTL_SECONDS

    def _effective_max_entries(self) -> int:
        if self._max_entries is not None:
            return self._max_entries
        try:
            return int(os.environ.get("SCAN_STORE_MAX_ENTRIES", str(DEFAULT_SCAN_STORE_MAX_ENTRIES)))
        except ValueError:
            return DEFAULT_SCAN_STORE_MAX_ENTRIES

    def _prune(self) -> None:
        ttl = self._effective_ttl()
        now = time.monotonic()
        if ttl > 0:
            cutoff = now - ttl
            expired = [
                sid for sid in list(self._scans.keys())
                if sid in self._cached_at and self._cached_at[sid] < cutoff
            ]
            for sid in expired:
                self._scans.pop(sid, None)
                self._cached_at.pop(sid, None)

        max_entries = self._effective_max_entries()
        if max_entries > 0 and len(self._scans) > max_entries:
            overflow = len(self._scans) - max_entries
            oldest_ids = [
                sid for sid, _ in sorted(
                    ((sid, self._cached_at.get(sid, 0.0)) for sid in self._scans),
                    key=lambda kv: kv[1],
                )[:overflow]
            ]
            for sid in oldest_ids:
                self._scans.pop(sid, None)
                self._cached_at.pop(sid, None)

    def put_scan(self, scan: ScanRecord) -> None:
        self._scans[scan.id] = scan
        self._cached_at[scan.id] = time.monotonic()
        self._prune()

    def create_scan(
        self, image_bytes: bytes, mime_type: str, user_id: Optional[str] = None
    ) -> ScanRecord:
        scan = ScanRecord(
            image_bytes=image_bytes,
            mime_type=mime_type,
            status="pending",
            user_id=user_id,
        )
        self.put_scan(scan)
        return scan

    def get_scan(
        self, scan_id: str, user_id: Optional[str] = None
    ) -> Optional[ScanRecord]:
        self._prune()
        scan = self._scans.get(scan_id)
        if not scan:
            return None
        if user_id is not None and scan.user_id is not None and scan.user_id != user_id:
            return None
        return scan

    def discard_image(self, scan_id: str):
        """Zero-storage policy: clear raw image bytes from memory immediately after OCR."""
        if scan_id in self._scans:
            self._scans[scan_id].image_bytes = None

    def list_scans(self, user_id: Optional[str] = None) -> List[ScanRecord]:
        scans = list(self._scans.values())
        if user_id is not None:
            scans = [s for s in scans if s.user_id == user_id]
        return sorted(scans, key=lambda s: s.created_at, reverse=True)

    def delete_scan(self, scan_id: str, user_id: Optional[str] = None) -> bool:
        if scan_id in self._scans:
            scan = self._scans[scan_id]
            if user_id is not None and scan.user_id is not None and scan.user_id != user_id:
                return False
            del self._scans[scan_id]
            return True
        return False


scan_store = ScanStore()
