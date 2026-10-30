# 07: Scan History, Revisit & Deletion Lifecycle

**What to build:** The Scan History interface and backend persistence layer. Allows users to view date-ordered past scans, reopen any previous scan to review its full breakdown, and permanently delete scans with immediate UI update and Row-Level Security isolation.

**Blocked by:** 02: Vision Extraction Seam & SSE Streaming Pipeline Endpoint, 05: Next.js Scanning UI, Progressive Stream Consumer & Apple HIG Feedback

**Status:** completed

- [x] `GET /api/scans` returns a date-ordered list of historical scans for the authenticated user within 2 seconds.
- [x] `GET /api/scans/{id}/details` fetches full ingredient details and scores for a specific historical scan.
- [x] `DELETE /api/scans/{id}` permanently deletes a scan record and its associated scan items.
- [x] History UI renders card list showing scan date, thumbnail status, score badge, and quick-open actions.
- [x] Deleting a scan removes it immediately from the list with responsive UI feedback.
- [x] Data isolation guarantees users can only query, view, and delete their own scans.
