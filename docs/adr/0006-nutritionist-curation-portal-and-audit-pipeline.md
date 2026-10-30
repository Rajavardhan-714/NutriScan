# 0006: Nutritionist Curation Portal & Frequency-Prioritized Audit Pipeline

Date: 2026-10-30

## Status

Accepted

## Context

NutriScan has populated 5,405 canonical ingredients with `tier = NULL` per ADR 0004. While uncurated ingredients incur 0 base penalty points, having 30% or more uncurated items in a scan triggers an "Incomplete Analysis" advisory banner. To systematically reduce incomplete analyses on real grocery products, human nutritionists require a workflow to curate ingredients, assign canonical tiers (Low, Moderate, High), and attach scientific or regulatory citations.

## Decision

1. **Dedicated Curation API & UI Route**:
   - Provide `GET /api/admin/curation/queue` to query uncurated ingredients ordered by real-world scan frequency and additive category.
   - Provide `PUT /api/admin/curation/{ingredient_id}` accepting `tier`, `citation_url`, and `notes`.
   - Access to curation endpoints is protected via `X-Admin-Key` header, validating against `ADMIN_API_KEY` configured in `.env`.
   - Provide a dedicated, keyboard-friendly Next.js triage interface at `/curator` for rapid 1-click tier assignments.

2. **Append-Only Curation Audit Table**:
   - Introduce migration `supabase/migrations/002_curation.sql` adding `scan_frequency INT DEFAULT 0` to `ingredients`.
   - Create `ingredient_curation_audit` with foreign key referencing `ingredients(id)` storing `curator_id`, `old_tier`, `new_tier`, `citation_url`, `notes`, and `created_at`.
   - The canonical `ingredients.tier` field updates atomically in PostgreSQL.

3. **In-Memory Cache Hot-Reloading**:
   - Successful curation automatically updates the local in-memory knowledge base cache without requiring a full container restart, keeping user scan latencies sub-millisecond.

4. **Operational & Edge Case Rules**:
   - **Background Frequency Tracking**: Matched canonical ingredients increment `scan_frequency` asynchronously during scan streaming via non-blocking background tasks, imposing 0 latency overhead on shoppers.
   - **Re-Curation Overwrite Policy**: Updating an already-curated ingredient requires a non-empty `notes` rationale field, recording previous and updated tiers in the immutable audit log.
   - **Fault Isolation**: If Supabase is unreachable during curation submission, the API returns `503 Service Unavailable` and the UI preserves the curator's uncommitted form inputs.

## Consequences

- Curated ingredients immediately receive deterministic scoring penalties and badges on subsequent consumer scans.
- Frequency prioritization guarantees that the most prevalent food additives (emulsifiers, colorants, preservatives) are curated first, rapidly driving down "Incomplete Analysis" warnings.
- Immutable audit records ensure medical/nutritional accountability and traceability for every assigned severity tier.
