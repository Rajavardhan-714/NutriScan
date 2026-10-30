# 02: Admin Curation API Endpoints & Live In-Memory Cache Hot-Reloading

**What to build:**
A dedicated FastAPI router `backend/app/api/curation.py` mounted at `/api/admin/curation`. Exposes `GET /queue` returning uncurated ingredients ordered by `scan_frequency DESC`, and `PUT /{ingredient_id}` to update an ingredient's tier with mandatory citation URL, curator ID, and notes. Directly mutates the in-memory `default_knowledge_base` singleton so subsequent consumer scans immediately reflect the new tier without server reload.

**Blocked by:** 01-curation-schema-and-audit.md

**Status:** closed

- [x] Authenticates with `X-Admin-Key` header, validating against `ADMIN_API_KEY` with dev fallback
- [x] `GET /api/admin/curation/queue` returns list of uncurated ingredients with aliases and frequency
- [x] `PUT /api/admin/curation/{ingredient_id}` updates database tier, writes audit record, and hot-updates in-memory cache
- [x] Mandatory `citation_url` validation and mandatory `notes` on re-curation of already-reviewed ingredients
- [x] Automated tests verify auth gating, payload validation, audit creation, and scoring engine penalty propagation
