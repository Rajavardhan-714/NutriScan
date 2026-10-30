# 03: Instant Ingredient Edit & Undo (<50ms)

**What to build:** An instant ingredient patch and recalculation endpoint. Enables users to fix OCR misreads, delete unwanted items, or add missing ingredients, updating the score and flags within 50ms in-memory with full undo capability.

**Blocked by:** 01: Core Deterministic Scoring & Knowledge Base Matcher, 02: Vision Extraction Seam & SSE Streaming Pipeline Endpoint

**Status:** completed

- [x] `PATCH /api/scans/{id}/ingredients` accepts an updated list of ingredient strings.
- [x] Executes synchronous in-memory re-matching and re-scoring in FastAPI in under 50 milliseconds without invoking external AI services for existing ingredients.
- [x] Only calls Gemini on demand if a newly added ingredient is flagged and requires an explanation card.
- [x] Supports undo operations by retaining the prior ingredient list and score snapshot.
- [x] Automated integration tests verify that patch requests recompute the exact correct score and return the updated scan payload within the 50ms budget.
