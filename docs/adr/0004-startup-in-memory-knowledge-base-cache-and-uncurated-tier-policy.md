# 4. Startup In-Memory Knowledge Base Cache and Uncurated Tier Policy

Date: 2026-10-30

## Status

Accepted

## Context

NutriScan has populated Supabase with 5,405 canonical ingredients and 7,914 aliases ingested from Open Food Facts. Per PRD Section 8, scanning operations demand strict latency (first result stage within 3s, full scan within 8s) and sub-50ms instant patch and undo re-scoring. Querying Supabase over HTTP for 20+ nested ingredients during every scan or patch would add 200–800ms of cumulative network latency and introduces rate-limiting failure risks.

Additionally, per PRD A3 and A4, all ingested ingredients strictly have `tier = NULL` until manually curated by nutritionists. The scoring engine requires a deterministic rule for how `tier = NULL` affects scoring and user risk feedback.

## Decision

1. **In-Memory Startup Cache**:
   - The FastAPI backend loads canonical ingredients and aliases from Supabase into an in-memory dictionary cache upon application startup (`@asynccontextmanager` lifespan event).
   - All ingredient matching executes against this in-memory cache in `< 1ms`, eliminating database network latency from the critical scan pipeline.
   - If Supabase credentials are missing or the database is unreachable, the engine gracefully falls back to local static seed data so development, offline testing, and CI suites remain unaffected.

2. **Uncurated Tier Policy**:
   - Ingested ingredients where `tier == NULL` are classified as **Uncurated** with 0 penalty points and an "Unreviewed" badge.
   - To prevent false reassurance, any uncurated ingredient counts toward the 30% "Incomplete Analysis" advisory ceiling, warning the user that a high score reflects absence of data rather than certified safety.

3. **Offline OCR Recall Benchmark**:
   - Before exposing live Gemini Vision image uploads in the API, structured JSON extraction accuracy must be benchmarked offline using the 30-product test set (`data/test_set.csv`) to verify the PRD §8 $\ge 90\%$ recall threshold.

## Consequences

- Ingredient matching achieves sub-millisecond execution times, easily satisfying the sub-50ms patch & undo requirement.
- Zero per-scan database egress costs or HTTP connection pooling overhead during active user scanning.
- Uncurated Open Food Facts data cannot artificially penalize foods or falsely lower safety scores.
- Memory footprint is minimal (~5–10MB RAM for ~13K records in Python dictionaries).
