# Ingredient Citation "Source" Link Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **HARD STOP STATUS:** **TRIGGERED.** Fewer than half of knowledge-base entries have a citation (`0` of `26,413` live Supabase entries / `0` of `9` seed entries = `0%`). Per instructions, implementation is **stopped after this plan** pending user decision.

**Goal:** Show an optional `"Source: <hostname>"` external link in the expanded `IngredientRow` when the knowledge base has an `https://` `citation_url` for that ingredient, without changing any score, tier, penalty, or DB schema.

**Architecture:** Add `citation_url: Optional[str] = None` to `CanonicalIngredient` and `ParsedItem` (backend) and `ParsedItem` (frontend `types.ts`), filter through an `https`-only sanitizer in `IngredientParser.parse_item()` and `SupabaseScanRepository.get_scan()` (using `O(1)` in-memory `default_knowledge_base.find_ingredient()` lookup at read time), and render the link in `IngredientRow.tsx` with a second client-side `URL` `https:` guard.

**Tech Stack:** FastAPI / Pydantic (Python), Next.js 16.4.6, React 19.3.0, TypeScript 5, Tailwind CSS v4.

---

## Step 1: Read-Only Investigation Findings

### (a) Where knowledge-base entries live and whether each stores a `citation_url`
- **Supabase `ingredients` table** (`supabase/migrations/001_ingredients.sql:4-12`, `002_curation.sql:5`): stores `id`, `canonical_name`, `tier`, `allergen_tag`, `animal_derived`, `sugar_related`, `scan_frequency`, `created_at`. **No `citation_url` column.**
- **In-memory `KnowledgeBase`** (`backend/app/domain/knowledge_base.py:9,45,107-116,148-224`): holds `CanonicalIngredient` (`backend/app/domain/models.py:29-37`). **No `citation_url` field** on `CanonicalIngredient`; seed entries (`knowledge_base.py:149-223`) store none.
- **Curation audit table** (`supabase/migrations/002_curation.sql:9-18`, `backend/app/api/curation.py:12,112-119`): `ingredient_curation_audit` defines `citation_url TEXT NOT NULL`, and `curation_audit_store` stores `CurationAuditRecord` in memory.

### (b) How many entries have a `citation_url`
- **Seed entries (`backend/app/domain/knowledge_base.py:149-223`):** `0` of `9`.
- **Live Supabase `ingredients` table:** `26,413` total rows (`SELECT` count via service key), `0` with `citation_url` (column does not exist in `001_ingredients.sql`).
- **Live Supabase `ingredient_curation_audit` table:** `PGRST205` (`Could not find the table 'public.ingredient_curation_audit' in the schema cache`) — migration `002_curation.sql` is not applied in the live Supabase instance, so `0` audit rows exist there.
- **Total coverage:** **`0` / `26,413` (`0.0%`)** — triggers the **HARD STOP**.

### (c) Where the matcher creates each `ParsedItem` and whether the matched KB row is available
- `IngredientParser.parse_item()` (`backend/app/domain/parser.py:11-54`) calls `matched = self.kb.lookup(lookup_target)` (`parser.py:23`) and constructs `ParsedItem(...)` directly from `matched` (`parser.py:36-45`). The matched `CanonicalIngredient` is available there.

### (d) How citation data reaches reopened scans without a schema change, and its cost
- `SupabaseScanRepository.get_scan()` (`backend/app/repositories/scan_repository.py:170-195`) reconstructs `ParsedItem`s from stored `scan_items` rows (`scan_items` has no `citation_url` column).
- Without schema changes, `get_scan()` can call `default_knowledge_base.find_ingredient(canonical_name)` in memory for each item. Cost: `O(1)` hash lookup per item in memory (~microseconds, `0` extra DB queries). However, because the KB itself currently has `0` citations, reopened scans would still get `None` until citations are loaded into `KnowledgeBase`.

### (e) What the Curator flow validates about `citation_url` today
- `backend/app/api/curation.py:4` imports `HttpUrl` from `pydantic`, **but never uses it**. `CurateIngredientRequest.citation_url` (`curation.py:28`) is typed as plain `str`, so any non-empty (or even empty) string is accepted by the API without URL or scheme validation.

---

## Proposed Design (If Approved to Proceed Despite `0%` Coverage)

### Exact New Field & URL-Safety Rule
- **Backend (`backend/app/domain/models.py`):**
  - Add `citation_url: Optional[str] = None` to `CanonicalIngredient` and `ParsedItem`.
  - Add helper `sanitize_https_url(url: Optional[str]) -> Optional[str]` using `urllib.parse.urlparse`: returns stripped URL **only** if `scheme.lower() == "https"` and `netloc` is non-empty; otherwise `None` (blocks `http:`, `javascript:`, `data:`, etc.).
- **Frontend (`frontend/src/app/types.ts`):**
  - Additive field on `ParsedItem`: `citation_url?: string | null`.
- **Frontend URL safety (`frontend/src/app/components/IngredientRow.tsx`):**
  - Parse `item.citation_url` with `new URL(...)` in a `try/catch`; render the link **only** when `parsed.protocol === 'https:'` and `parsed.hostname` is non-empty. Otherwise render nothing.

### Proposed UI Copy (Flagged: Not from Stitch)
- **Copy:** `"Source: <hostname>"` (e.g., `Source: fda.gov`) — **proposed label, not from Stitch** (`hostname` derived from `new URL(citation_url).hostname.replace(/^www\./, '')`).
- **Placement & Styling:** Inside expanded `IngredientRow` (`isExpanded === true` only), below the AI explanation block; external-link SVG line icon, `target="_blank" rel="noopener noreferrer"`, `min-h-[44px] inline-flex items-center gap-1.5 text-deep-teal underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tangerine rounded-inner`.

### Assumptions
1. No database migrations are permitted, so live Supabase `ingredients` rows will continue to have `citation_url = None` unless populated in memory (e.g., via `curate_ingredient` hot-update or tests).
2. Reopened scans in `SupabaseScanRepository.get_scan()` will resolve `citation_url` via `O(1)` in-memory `default_knowledge_base.find_ingredient()` lookup and `sanitize_https_url()`, returning `None` when absent.
3. `dev-preview` states will be added in `frontend/src/app/dev-preview/sections/ResultsSectionsB.tsx` (and `fixtures.ts`) since `dev-preview/page.tsx` was previously modularized.

---

## Files to Touch (Pending Approval)
- `backend/app/domain/models.py`
- `backend/app/domain/knowledge_base.py` (populate `citation_url` on `curate_ingredient` if present)
- `backend/app/domain/parser.py`
- `backend/app/repositories/scan_repository.py`
- `backend/tests/test_citation_url.py` (new test file)
- `frontend/src/app/types.ts`
- `frontend/src/app/components/IngredientRow.tsx`
- `frontend/src/app/dev-preview/fixtures.ts` & `frontend/src/app/dev-preview/sections/ResultsSectionsB.tsx`

---

## Tasks (Do Not Execute Until User Overrides HARD STOP)

### Task 1: Backend `citation_url` field, sanitizer, parser, and reopened-scan lookup
- [ ] Add `sanitize_https_url` and `citation_url: Optional[str] = None` to `CanonicalIngredient` and `ParsedItem` in `backend/app/domain/models.py`.
- [ ] Populate `citation_url=sanitize_https_url(matched.citation_url)` in `IngredientParser.parse_item()` (`backend/app/domain/parser.py`).
- [ ] In `SupabaseScanRepository.get_scan()`, look up `default_knowledge_base.find_ingredient(canonical_name)` and set `citation_url=sanitize_https_url(...)`.
- [ ] Add `backend/tests/test_citation_url.py` testing `https://` pass-through, `None` when absent, `http://` and `javascript:` stripped to `None`, and identical `ScoringEngine` results with/without `citation_url`.

### Task 2: Frontend `types.ts`, `IngredientRow.tsx`, and `dev-preview` states
- [ ] Add `citation_url?: string | null` to `ParsedItem` in `frontend/src/app/types.ts`.
- [ ] Render `"Source: <hostname>"` link in `IngredientRow.tsx` only when expanded and `new URL()` validates `https:`.
- [ ] Add `dev-preview` states (with `https` citation, without citation, and with `http`/`javascript:` invalid scheme) and verify `/dev-preview` returns `404` in production build and `200` in dev via `curl`.
