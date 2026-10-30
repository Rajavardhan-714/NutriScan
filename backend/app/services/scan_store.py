from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import uuid
from pydantic import BaseModel, Field

from backend.app.domain.models import ParsedItem, ScanResult


class ScanRecord(BaseModel):
    id: str = Field(default_factory=lambda: f"scan-{uuid.uuid4().hex[:12]}")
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

    def create_scan(self, image_bytes: bytes, mime_type: str) -> ScanRecord:
        scan = ScanRecord(
            image_bytes=image_bytes,
            mime_type=mime_type,
            status="pending",
        )
        self._scans[scan.id] = scan
        return scan

    def get_scan(self, scan_id: str) -> Optional[ScanRecord]:
        return self._scans.get(scan_id)

    def discard_image(self, scan_id: str):
        """Zero-storage policy: clear raw image bytes from memory immediately after OCR."""
        if scan_id in self._scans:
            self._scans[scan_id].image_bytes = None

    def list_scans(self) -> List[ScanRecord]:
        return sorted(self._scans.values(), key=lambda s: s.created_at, reverse=True)

    def delete_scan(self, scan_id: str) -> bool:
        if scan_id in self._scans:
            del self._scans[scan_id]
            return True
        return False


scan_store = ScanStore()
