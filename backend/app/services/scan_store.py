from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import uuid
from pydantic import BaseModel, Field

from backend.app.domain.models import ParsedItem, ScanResult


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
    def __init__(self):
        self._scans: Dict[str, ScanRecord] = {}

    def create_scan(
        self, image_bytes: bytes, mime_type: str, user_id: Optional[str] = None
    ) -> ScanRecord:
        scan = ScanRecord(
            image_bytes=image_bytes,
            mime_type=mime_type,
            status="pending",
            user_id=user_id,
        )
        self._scans[scan.id] = scan
        return scan

    def get_scan(
        self, scan_id: str, user_id: Optional[str] = None
    ) -> Optional[ScanRecord]:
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
