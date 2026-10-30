# Specification: Nutritionist Curation Portal & Frequency-Prioritized Audit Pipeline

## Problem Statement

NutriScan contains over 5,400 ingested Open Food Facts ingredients marked as uncurated (`tier = NULL`). Although these ingredients incur 0 base penalty points, when 30% or more of the ingredients on a scanned grocery label are uncurated or unrecognized, the consumer receives an "Incomplete Analysis" advisory. This leaves shoppers uncertain whether a high score reflects genuine product safety or simply an absence of reviewed data.

Furthermore, nutritionists and domain experts currently have no dedicated interface or secure workflow to review uncurated additives, assign certified severity tiers (Low, Moderate, High), link regulatory citations, and publish updates live to consumer scans.

## Solution

The Nutritionist Curation Portal & Frequency-Prioritized Audit Pipeline provides an administrative interface (`/curator`) and dedicated backend service enabling certified nutritionists to triage uncurated ingredients.

The system dynamically tracks scan frequency so that the most prevalent food additives (colorants, emulsifiers, preservatives) appear at the top of the curation queue. Curators review an item, view known aliases, input a regulatory or scientific citation URL, and assign a severity tier with 1 click or keyboard shortcut. Every update is recorded in an immutable, append-only audit trail and immediately hot-reloaded into the backend's in-memory knowledge base cache, updating consumer scan results in real time without server restarts.

## User Stories

1. As a certified nutritionist, I want to view a prioritized Curation Queue of uncurated ingredients, so that I can focus my review on the additives most frequently encountered by shoppers.
2. As a curator, I want to authenticate into the curation portal using a secure Curator Token (`X-Admin-Key`), so that unauthorized users cannot alter ingredient safety classifications.
3. As a curator, I want to see the canonical name and all existing aliases for an ingredient during review, so that I have complete context on how the additive appears on labels.
4. As a curator, I want to assign a severity tier (Low, Moderate, or High) with a single click or keyboard shortcut (1, 2, 3), so that I can rapidly triage high volumes of ingredients.
5. As a curator, I want to attach a mandatory regulatory or scientific citation URL (e.g. FDA, EFSA, Codex Alimentarius) to my review, so that every severity tier is supported by public scientific evidence.
6. As a curator, I want to add optional clinical rationale notes when categorizing complex additives, so that fellow nutritionists understand the context behind the classification.
7. As an auditor, I want every tier assignment to be permanently recorded in an append-only audit log with timestamp, curator ID, prior tier, new tier, and citation, so that our data meets medical-grade accountability standards.
8. As a curator modifying an already-curated ingredient, I want the system to require an explicit rationale in the notes field, so that existing tiers are not accidentally overwritten.
9. As a shopper scanning food in a grocery aisle, I want newly curated ingredients to reflect in my scan score immediately without server downtime, so that I get the latest safety insights.
10. As a shopper scanning an ingredient list containing newly curated additives, I want the "Incomplete Analysis" warning to disappear once fewer than 30% of items remain uncurated, so that I have full confidence in my score.
11. As a system operator, I want ingredient scan frequencies to increment asynchronously in the background during scan streaming, so that tracking popularity never degrades shopper scan performance.
12. As a curator encountering a database outage, I want the portal to preserve my uncommitted form inputs and return an informative error message, so that I never lose typed citations or notes.
13. As an administrator, I want to query the curation audit history for any specific ingredient, so that I can review past decisions and track changes over time.
14. As a curator navigating the queue, I want the portal to automatically advance to the next highest-priority ingredient upon submission, so that my review workflow is uninterrupted.
15. As a mobile or desktop curator, I want a clean, responsive interface adhering to WCAG 2.1 AA accessibility standards, so that I can review ingredients comfortably on any device.

## Implementation Decisions

### Architectural Topology
- **Admin/Curator Route (`frontend/src/app/curator/page.tsx`)**: A dedicated Next.js client route protected by Curator Token session storage, offering high-throughput keyboard triage.
- **Backend Curation API Router (`backend/app/api/curation.py`)**: Endpoints for queue retrieval, tier updates, and audit log inspection.
- **Database Schema Migration (`supabase/migrations/002_curation.sql`)**: Adds `scan_frequency` to `ingredients` and establishes `ingredient_curation_audit`.
- **In-Memory Cache Hot-Reloading**: Direct in-place mutation of the `default_knowledge_base` singleton upon successful curation, updating `_ingredients` and `_alias_map` in memory.

### API Contracts
- `GET /api/admin/curation/queue`:
  - Headers: `X-Admin-Key: <token>`
  - Query Params: `limit` (default 50), `offset` (default 0), `category` (optional)
  - Returns: List of canonical ingredients where `tier == SeverityTier.UNCURATED`, ordered by `scan_frequency DESC`, each containing `id`, `canonical_name`, `aliases`, `scan_frequency`, and existing tags.
- `PUT /api/admin/curation/{ingredient_id}`:
  - Headers: `X-Admin-Key: <token>`
  - Body:
    ```json
    {
      "tier": "Low" | "Moderate" | "High",
      "curator_id": "string",
      "citation_url": "string (url)",
      "notes": "string (optional unless re-curating existing tier)"
    }
    ```
  - Returns: Updated canonical ingredient object and audit log entry.
- `GET /api/admin/curation/{ingredient_id}/history`:
  - Headers: `X-Admin-Key: <token>`
  - Returns: Chronological list of audit records for the ingredient.

### Asynchronous Frequency Incrementing
- During `ScanPipeline.stream_scan()`, after Stage 4 scoring, an `asyncio.create_task` job fires to increment `scan_frequency` for all recognized canonical IDs in Supabase. Errors in the frequency task are logged but never fail the shopper's scan stream.

## Testing Decisions

### Seams Under Test
1. **Seam 1 (Admin Curation API Endpoint)**:
   - Interface: `GET /api/admin/curation/queue` and `PUT /api/admin/curation/{id}`.
   - What it catches: Authentication validation (`401`/`403`), payload validation, database updates, audit record creation, and cache hot-reloading.
   - What it misses: Frontend keyboard event handlers.
2. **Seam 2 (In-Memory Hot Reloading & Scoring Propagation)**:
   - Interface: Curate an ingredient from `Unreviewed` to `Moderate` -> immediately score a label containing that ingredient with `ScoringEngine`.
   - What it catches: Verification that the in-memory cache reflects the new tier instantly without calling `KnowledgeBase.reload()`, and that scoring penalties correctly update from 0 to 8 points.
   - What it misses: External network failures.
3. **Seam 3 (Curator Portal UI Flow)**:
   - Interface: Next.js page at `/curator`.
   - What it catches: Token entry, queue loading, 1-click tier submission, and automatic queue progression.

## Out of Scope

- Public crowdsourced voting or unauthenticated user submissions.
- Automatic scraping or AI-driven generation of regulatory citation URLs.
- Multi-curator peer review quorum (single curator with audit log is sufficient for this milestone).

## Further Notes

- The system relies on the existing `default_knowledge_base` singleton established in ADR 0004 and verified in `CODING_STANDARDS.md`.
- Default curation authorization secret will fall back to `dev-curator-secret` in local development if `ADMIN_API_KEY` is omitted from `.env`.
