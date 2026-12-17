# NutriScan — Complete Project Details

> Companion to [`PROJECT_SUMMARY.md`](./PROJECT_SUMMARY.md). This document is the exhaustive reference for NutriScan's product intent, architecture, backend, frontend, data, design system, testing, deployment, process, and known gaps. It reflects the repository as inspected on **2026-12-16** (branch `master`, HEAD `9d2c164`), including the Personal Avoid List, Supabase ES256/JWKS auth verification, auth resilience fixes, and the Profile drawer flicker fix.

---

## Table of Contents

1. [Project Identity & Purpose](#1-project-identity--purpose)
2. [Product Requirements & Scope](#2-product-requirements--scope)
3. [Domain Glossary & Rules](#3-domain-glossary--rules)
4. [System Architecture](#4-system-architecture)
5. [Backend Deep Dive](#5-backend-deep-dive)
6. [Scoring Engine & Versions](#6-scoring-engine--versions)
7. [Parsing, Matching & Allergen Canonicalization](#7-parsing-matching--allergen-canonicalization)
8. [Knowledge Base & AI (Gemini) Services](#8-knowledge-base--ai-gemini-services)
9. [API Reference](#9-api-reference)
10. [Data Model, Migrations & Row-Level Security](#10-data-model-migrations--row-level-security)
11. [Frontend Architecture & Components](#11-frontend-architecture--components)
12. [Design System & Accessibility](#12-design-system--accessibility)
13. [Data Pipeline & Curation Tooling](#13-data-pipeline--curation-tooling)
14. [Configuration, Environment & Deployment](#14-configuration-environment--deployment)
15. [Testing & QA](#15-testing--qa)
16. [Engineering Process, Docs & Agent Tooling](#16-engineering-process-docs--agent-tooling)
17. [Complete Repository Map](#17-complete-repository-map)
18. [Git History & Current Working Tree](#18-git-history--current-working-tree)
19. [Known Gaps, Limitations & Deferred Work](#19-known-gaps-limitations--deferred-work)
20. [Reference Index](#20-reference-index)

---

## 1. Project Identity & Purpose

- **Name:** NutriScan (🥑🔍 in README; emojis are prohibited in the product UI itself)
- **Category:** Food-label safety scanner / nutrition transparency web app
- **Platform:** Responsive mobile web (375 px–1440 px); no native app
- **Primary docs:** `README.md`, `PRODUCT.md`, `DESIGN.md`, `GLOSSARY.md`, `docs/prd.md`, `docs/spec.md`, `docs/adr/0001–0006`
- **Status in PRD:** MVP (Draft v0.1, 22 Oct 2026) with most Phase 1 and several Phase 2 features implemented
- **Disclaimer:** Informational only; never medical advice, diagnosis, or clinical recommendations

### Problem Statement (`docs/spec.md`)

Shoppers managing allergies, diabetes, or vegan diets face cognitive load and physical risk in grocery aisles. Labels are dense, tiny, and full of chemical aliases/E-numbers (e.g., E621, E150d). Barcode-only apps fail on unindexed/regional items, and unverified AI can hallucinate safety ratings. NutriScan addresses this with a photo-first, deterministic, explainable scan.

### Positioning (`PRODUCT.md`)

- **Deterministic scoring, AI explanations** — tiers (`Low`, `Moderate`, `High`, plus `Harmless`, `Unreviewed`, `Not in database`) and profile adjustments scored by rules only.
- **Zero-storage photo privacy** — raw label image bytes are discarded immediately after OCR.
- **Operating context** — mobile 375 px in-store and desktop 1440 px at home.
- **Core flow** — Home/Scanner (`/`) → SSE 5-stage analysis → Results with editable ingredients & undo → optional Supabase History and Profile drawers.
- **Separate internal curation surface** — `/curator`.

### Product Principles (`PRODUCT.md`)

1. Deterministic & transparent — scores reproducible from ingredient list + dietary profile; explain why an ingredient was flagged.
2. Privacy by default — never store uploaded label photos.
3. Fast, forgiving scanning — clear recovery for unreadable labels, oversize/invalid files, network drops, expired sessions (pending photo preserved in memory).
4. Accessible & mobile-first — touch targets ≥44 px, `prefers-reduced-motion`, WCAG AA readability.

### Brand Commitments

- Approved **Stitch** palette: Cream, Sand, Deep Teal, Muted Teal, Tangerine, Leaf, Honey Yellow (see §12 for exact values).
- Flat surfaces, no emoji in UI copy, inline SVG icons only.
- Brand voice: knowledgeable friend — clear, calm, honest; never sensationalizes risk; "Contains peanuts" not "DANGER".

---

## 2. Product Requirements & Scope

### 2.1 Assumptions (`docs/prd.md` A1–A9)

| ID | Assumption |
|---|---|
| A1 | Default stack: Next.js + FastAPI + Gemini + Supabase |
| A2 | English labels only for MVP |
| A3 | Score computed by transparent rules; LLM only explains, never sets/changes scores |
| A4 | Ingredient knowledge base curated by team; regulatory status marked `[uncertain]` until verified against FSSAI/FDA |
| A5 | Login required (Supabase email auth); no guest scanning in PRD (implementation allows optional-user uploads/streams while history/profile require auth) |
| A6 | Uploaded images processed and discarded; only extracted text/results stored |
| A7 | Responsive web 375–1440 px; no native app |
| A8 | Results streamed stage-by-stage via SSE |
| A9 | Initial severity weights are tunable starting values |

### 2.2 Functional Requirements (PRD §4)

| ID | Requirement | Acceptance Criterion | Phase | Implementation Status |
|---|---|---|---|---|
| F1 | Capture/upload label via camera or file picker | JPG/PNG ≤10 MB accepted; others rejected visibly | MVP | Implemented (`ScannerCard`, `useScanStream`, `scans.py`) |
| F2 | Extract ingredient text via Gemini | ≥90% printed ingredients recalled on 30-label set | MVP | Implemented + benchmark harness (`backend/tests/eval_ocr_recall.py`) |
| F3 | Split and normalize aliases to canonical ingredient | E621/MSG/monosodium glutamate resolve to same canonical | MVP | Implemented (`parser.py`, `knowledge_base.py`) |
| F4 | Match to KB; show tier + plain explanation per flagged item | Flagged items show tier + explanation; missing items show "Not in database" with no guessed tier | MVP | Implemented (Gemini explanations now cover all unique ingredients; classification persists) |
| F5 | Compute 0–100 score with §5 rules | Deterministic; worked example reproduces 70/58/40 | MVP | Implemented (v1 default) |
| F6 | Dietary profile: allergies, diabetic, vegan | Profile changes score/flags; 100% allergen alert rate | MVP | Implemented (Major 9, canonical tags) |
| F7 | Scan history: list, open, delete | Appears in History within 2 s; deleted gone after refresh | MVP | Implemented (Supabase + in-memory fallback, undo delete) |
| F8 | Edit/remove/add ingredients with undo | Re-runs analysis/updates score; Undo restores | MVP | Implemented (`PATCH /ingredients`, `POST /undo`, local empty-list guard) |
| F9 | Non-medical notice on every Result screen; retake prompt when unreliable | Notice visible without scrolling; <2 ingredients → retake prompt | MVP | Implemented (`retake_prompt` SSE event, ResultsView disclaimer) |
| P1 | Barcode fallback via Open Food Facts | Valid barcode returns ingredients or clear "not found" | Phase 2 | Implemented (`/api/scans/barcode`, manual entry + BarcodeDetector camera) |
| P2 | Per-ingredient OCR confidence score | Confidence value; below threshold "uncertain" state | Phase 2 | Not implemented |
| P3 | Side-by-side comparison of two products | Two scans show scores/flags in one view | Phase 2 | Implemented (`GET /api/compare`, `CompareView`) |
| P4 | Healthier alternative suggestions | Each suggestion cites ingredient difference | Phase 2 | Not implemented |

### 2.3 Out of Scope (PRD §11 / Spec)

Native apps; non-English/multi-language OCR; medical advice/diagnosis/treatment; storing uploaded images; guest scanning (PRD); social/sharing/user-submitted data; barcode (deferred in original spec but since implemented); per-ingredient OCR confidence; comparisons/alternatives (since implemented: comparison).

### 2.4 Success Metrics (PRD §10)

- ≥90% ingredient recall on 30-label set
- 100% allergen test cases raise alert
- Full result within 8 s for 95% of test scans
- Lighthouse accessibility ≥90 on all five screens
- Five test users complete scan, profile setup, history review unassisted

### 2.5 Milestones (PRD §12)

1. Knowledge base & parser (alias resolution + worked example tests)
2. Pipeline end to end (upload, OCR, match, score, explain, stream; 30-label benchmark + latency)
3. Frontend & profile (five screens, profile scoring, 375/1440 responsive, accessibility)
4. History, edit, hardening (all MVP acceptance criteria)

### 2.6 User Stories (Spec, 24 total summarized)

Camera capture; desktop upload JPG/PNG ≤10 MB; clear invalid/oversize errors; progressive SSE stages; nested parenthetical unpacking; precautionary statements trigger alerts; allergen cap at 40; non-inflating cap below 40 for additive-heavy items; diabetic tier escalation; vegan "Not vegan" flag + penalty; baseline score for general shoppers; unknown ingredients marked "Not in database" with 0 penalty; "Incomplete Analysis" at ≥30% unknown; ≤40-word plain explanations; tap-to-edit/delete/add ingredients; <50 ms re-score; Undo; retake prompt when <2 ingredients; visible non-medical disclaimer; History; delete history; one-time profile setup; tactile pointer/spring mobile UX; WCAG 2.1 AA accessibility.

### 2.7 PRD Scoring Worked Example

Inputs: sugar (Moderate), palm oil (Low), E621 (Moderate), E150d (Moderate), soy lecithin (Low), natural flavour (Low).

| Scenario | Calculation | Score |
|---|---|---|
| No profile | 8+2+8+8+2+2 = 30 penalty | 70 |
| Diabetic | Sugar → High (20), total 42 | 58 |
| Soy allergy | Soy lecithin matches, cap applied | 40 + allergen alert |

---

## 3. Domain Glossary & Rules (`GLOSSARY.md`)

- **Canonical Ingredient:** standardized normalized name (e.g., `monosodium glutamate`); all aliases/codes/translations map to it.
- **Ingredient Alias:** alternate representation, commercial name, shorthand, regulatory code (e.g., `E621`, `MSG`).
- **Severity Tier:**
  - `Harmless`: 0 penalty (neutral essentials and whole/minimally processed foods)
  - `Low`: 2 penalty (minor additives/common ingredients)
  - `Moderate`: 8 penalty
  - `High`: 20 penalty
  - `Uncurated`/`Unreviewed` (`tier == NULL`): 0 penalty, "Unreviewed" badge, counts toward Incomplete Analysis
  - `Not in database`: 0 penalty, flagged unknown
- **Safety Score:** deterministic 0–100 from base penalties + profile adjustments; LLM never computes it.
- **Dietary Profile:** allergies (canonical allergen tags), `is_diabetic`, `is_vegan`.
- **Allergen Alert:** high-priority warning when an ingredient matches a profile allergy tag.
- **Scan:** one submission (photo/upload/barcode) progressing through OCR, parsing, matching, scoring, explanation.
- **Scan Item:** extracted ingredient record (raw text, position, canonical match, applied tier, flags).
- **Nested Ingredient:** constituent inside parentheses; evaluated independently while retaining parent hierarchy. Avoid "sub-item"/"child chemical".
- **Precautionary Allergen Statement:** advisory ("May contain traces…", "Manufactured on shared equipment…") treated with safety-first rigor: triggers alert and the 40-point ceiling. Avoid "may-contain warning"/"trace alert".
- **Incomplete Analysis:** advisory when ≥30% of extracted ingredients are unrecognized/uncurated.
- **Pipeline Stage Event:** typed SSE event (`ocr_extracted`, `ingredients_parsed`, `score_computed`, `explanation_generated`, `completed`, `retake_prompt`, `error`).
- **Scan Pipeline:** deep module orchestrating OCR, image discard, parenthetical parsing, deterministic scoring, explanations.
- **Major 9 Allergens:** Milk, Eggs, Fish, Crustaceans, Tree Nuts, Peanuts, Wheat, Soybeans, Sesame.
- **Canonical Allergen Tag:** `milk`, `egg`, `fish`, `shellfish`, `tree nut`, `peanut`, `wheat`, `soy`, `sesame`; frontend chip ids (`eggs`, `crustaceans`, `tree nuts`, `peanuts`, `soybeans`) and Gemini/OFF variants mapped by `backend/app/domain/allergens.py`.
- **Sugar-Related Ingredient:** simple sugars/syrups/high-glycemic sweeteners. Diabetic: Low→Moderate, Moderate→High (High stays 20).
- **Scan Patch:** user modification to ingredient list evaluated instantly without re-running OCR.
- **Two-Stage Matcher:** Stage 1 exact O(1) lowercase dictionary lookup; Stage 2 regex whole-word boundary `\b<alias>\b` longest-alias-first to avoid substring collisions ("nuts" in "peanuts").
- **OCR Recall Benchmark:** extraction-rate evaluation against `data/test_set.csv`, target ≥90% recall.
- **Curator:** certified nutritionist/authorized admin reviewing uncurated records, assigning tiers and citations.
- **Curation Audit Record:** append-only log (curator ID, timestamp, old/new tier, citation URL).
- **Curation Queue:** uncurated ingredients ordered by scan frequency/category (preservatives, colorants, emulsifiers first).
- **Curator Token:** pre-shared `X-Admin-Key` secret for curation API and `/curator`.

---

## 4. System Architecture

### 4.1 High-Level Topology

```
┌────────────────────────────┐        HTTPS / SSE        ┌────────────────────────────────┐
│ Next.js 16 Frontend        │ ────────────────────────▶ │ FastAPI Backend (Python)       │
│ • App Router + Turbopack   │ ◀──────────────────────── │ • /api/scans, /api/profile     │
│ • React 19 + TS + Tailwind │   JSON / text/event-stream│ • /api/compare, /api/admin/... │
│ • Supabase SSR client      │                           │ • /api/auth, /health           │
│ • apiFetch (Bearer JWT)    │                           │ • ScanPipeline (SSE generator) │
└────────────┬───────────────┘                           └───────┬──────────────┬─────────┘
             │ Supabase Auth (email/password, JWT sessions)       │              │
             ▼                                                     │              ▼
┌────────────────────────────┐                           ┌─────────▼──────┐  ┌──────────────────────┐
│ Supabase PostgreSQL        │ ◀──────────────────────── │ In-memory KB   │  │ Google Gemini API    │
│ • profiles+avoids, scans,  │   preload at startup,     │ (ingredients + │  │ • OCR extraction     │
│   scan_items,              │   async persistence       │  aliases)      │  │ • classification     │
│   scan_explanations        │                           └────────────────┘  │ • explanations       │
│ • ingredients,             │                                               └──────────────────────┘
│   ingredient_aliases,      │                           ┌──────────────────────┐
│   ingredient_curation_audit│                           │ Open Food Facts API  │
│ • RLS on user tables       │                           │ (barcode fallback)   │
└────────────────────────────┘                           └──────────────────────┘
```

### 4.2 Key Architectural Tenets (`README.md`)

1. Deterministic rule engine — never LLM scoring.
2. Non-inflating allergy cap: `min(40, max(0, 100 − penalties))`.
3. Zero-storage privacy — image bytes in memory only during OCR, discarded immediately.
4. Sub-50 ms patch & undo — in-memory re-parse/re-score.
5. Apple HIG tactile experience — 375–1440 px, springs (`damping: 1.0`, `response: 0.35s`), 5-stage SSE progressive animation, persistent non-medical notice.

### 4.3 Pipeline Stages (`docs/prd.md` §7)

| # | Stage | Component | Output |
|---|---|---|---|
| 1 | Capture & upload | Next.js | Image sent to API |
| 2 | OCR | Gemini | Raw ingredient text + structured items |
| 3 | Parse & normalize | FastAPI | Canonical ingredient list |
| 4 | Match | Knowledge base (in-memory from Supabase) | Tier + flags per ingredient |
| 5 | Score | FastAPI rules | 0–100 score |
| 6 | Explain | Gemini | Plain-language explanations + product summary |
| 7 | Persist & stream | Supabase + SSE | Saved scan, progressive results |

### 4.4 Backend Package Layout

```
backend/
├── Dockerfile
├── requirements.txt
├── app/
│   ├── main.py                  FastAPI app, .env loader, lifespan KB preload, CORS, health, admin reload
│   ├── auth.py                  Supabase JWT verification (JWKS ES256/RS256 + HS256 fallback) + dev token helper
│   ├── api/
│   │   ├── scans.py             Upload, barcode, SSE stream, patch, rescore, undo, history, details, delete
│   │   ├── profile.py           GET/PUT dietary profile incl. My Avoids (authenticated)
│   │   ├── curation.py          Admin-key curation queue, curate, history
│   │   ├── compare.py           Side-by-side comparison of two completed scans
│   │   └── auth.py              Auto-confirm signup / confirm endpoints (service-role)
│   ├── domain/
│   │   ├── models.py            Pydantic models/enums & TIER_PENALTIES (incl. avoid fields)
│   │   ├── scoring.py           ScoringEngine v1/v2/v3 (allergy + avoid-list matching/caps)
│   │   ├── parser.py            IngredientParser (parenthetical + precautionary parsing)
│   │   ├── avoid_list.py        Avoid-term normalization, KB-aware phrase matching, AVOID_FLAG
│   │   ├── knowledge_base.py    In-memory KB, seed data, reload, matcher, classification save
│   │   └── allergens.py         Canonical Major 9 vocabulary & normalization
│   ├── services/
│   │   ├── pipeline.py          ScanPipeline — 6-stage async SSE orchestrator
│   │   ├── gemini.py            GeminiVisionClient (OCR, classify, explain, product summary)
│   │   ├── open_food_facts.py   Async OFF v2 client
│   │   ├── scan_store.py        In-memory ScanStore + ScanRecord (transient image bytes, undo stack)
│   │   └── profile_store.py     In-memory single-profile store (legacy/fallback)
│   └── repositories/
│       ├── scan_repository.py   SupabaseScanRepository + in-memory fallback
│       └── profile_repository.py SupabaseProfileRepository + fallback
└── tests/                       22 pytest files + eval_ocr_recall.py + conftest.py
```

### 4.5 Request Lifecycle Notes

- **`.env` loading:** `main.py` manually parses repo-root `.env` into `os.environ` via `setdefault` before importing routers. `gemini.py`, `knowledge_base.py` also fall back to reading `.env`.
- **Startup/lifespan:** creates background task `default_knowledge_base.reload()` so health checks are instant; on shutdown cancels task and closes pooled Gemini HTTP client (`aclose()`).
- **CORS:** `allow_origins=["*"]`, credentials/methods/headers all allowed.
- **Persistence strategy:** scan execution uses in-memory `ScanStore`; completed scans for authenticated users are saved through `SupabaseScanRepository` (also caches in `_fallback_scans`). `_find_scan` checks `scan_store` first, then repo and rehydrates `scan_store`.
- **User isolation:** `_find_scan` returns 403 if scan has a `user_id` different from requester; repo methods enforce user_id filters; RLS enforced in Supabase tables.
- **Gemini optimization:** persistent `httpx.AsyncClient` per event loop; model fallback order with 60 s cooldown after 429/503/404; `thinkingBudget: 0`; explanation cache keyed `(lower_name, tier)`; batched explanations in one call, harmless items skipped; batch classification; product summary generated in parallel (`asyncio.gather`).

---

## 5. Backend Deep Dive

### 5.1 `backend/app/main.py`

- Manually loads root `.env`.
- FastAPI title "NutriScan API", description "Deterministic ingredient label analysis and safety scoring engine", version `0.1.0`.
- Routers: scans, profile, curation, auth, compare.
- `GET /health` → `{"status":"ok","app":"NutriScan API"}`.
- `POST /api/admin/reload-knowledge-base` → reloads from Supabase, returns `ingredients_count` and alias count. (No admin-key guard on this endpoint in code.)

### 5.2 Authentication (`backend/app/auth.py`, `api/auth.py`)

- `HTTPBearer(auto_error=False)`; JWT algorithm is selected from the token header:
  - **Asymmetric (Supabase default for new projects):** `ES256`/`RS256` tokens are verified via the project JWKS at `{SUPABASE_URL}/auth/v1/.well-known/jwks.json` using `PyJWKClient` (`cache_keys=True`, 600 s JWKS lifespan, 10 s timeout). The client is cached per URL for the process lifetime so a transient JWKS outage does not force a refetch on every request. Requires `cryptography` (added to `backend/requirements.txt`).
  - **Legacy/dev:** `HS256` tokens are verified with `SUPABASE_JWT_SECRET` or `DEFAULT_DEV_JWT_SECRET = "nutriscan-development-jwt-secret-key-at-least-32-chars-long"`. `SUPABASE_JWT_SECRET` is now optional in `.env.example`.
  - Any other algorithm → 401 `Invalid token: unsupported algorithm`.
- `_decode_user` validates signature, expiration, `iat`/`nbf`, and presence of `sub`, with **`JWT_LEEWAY_SECONDS = 60`** to tolerate clock skew between Supabase and the backend (a freshly issued token with `iat` slightly in the future is accepted). Extracts `email`, `role` (default `authenticated`); `aud` verification disabled (`verify_aud: False`).
- JWKS connection failures (`PyJWKClientConnectionError`) return **503 `Authentication service temporarily unavailable`** (not 401) so the frontend does not treat a temporary network outage as an expired session. Invalid keys/signatures/tokens return 401.
- `get_current_user` → 401 if missing/invalid/expired; `get_optional_user` → returns user or `None`.
- `create_access_token` helper (HS256) for tests/local dev (default 1 h expiry).
- `api/auth.py`:
  - `POST /api/auth/signup` (`email` ≥3 chars, `password` ≥8): uses Supabase service key + `auth.admin.create_user(email_confirm=True)` so no verification email is needed; 409 on existing account, 400 on invalid/other, 503 if not configured.
  - `POST /api/auth/confirm`: lists up to 1000 users, finds matching email, sets `email_confirm=True`; used by frontend sign-in flow when "confirm" error appears.

### 5.3 Scan Pipeline (`backend/app/services/pipeline.py`)

`ScanPipeline(scan_store, gemini_client, parser, scoring_engine, profile_store, knowledge_base, scan_repository)`.

**`_extract_from_raw_text(raw_text)`:** strips leading `Ingredients:`; splits top-level respecting parentheses; percentage-only parentheses like `(60%)` kept as part of parent name rather than sub-ingredients.

**`stream_scan(scan_id, profile, user_id)` event flow:**

1. Look up scan in `scan_store`; missing → `error` event `Scan not found`.
2. Determine effective user/profile (`profile` param or global `profile_store.get_profile()`).
3. **Stage 1 (zero-storage):** read `scan.image_bytes` + `mime_type`; `scan_store.discard_image(scan.id)` immediately.
4. **Stage 2 (OCR):** if `scan.raw_text` already populated (barcode/raw-text scans) skip Gemini OCR and derive extraction from text; otherwise `gemini_client.extract_ingredients(image_bytes, mime_type)`.
5. Emit `ocr_extracted` `{raw_text, extracted_count}`.
6. **Retake validation:** `<2` extracted → emit `retake_prompt` `{message, raw_text}` and stop.
7. **Stage 3 (parse):** for each extracted item:
   - Single sub-ingredient starting with `from`, `of`, `derived from` → recombine `parent (sub)` as one item.
   - Multiple subs → parse each as `parse_item(sub, parent=raw_name)`.
   - Otherwise → `parse_item(raw_name)`.
8. **Stage 3b (classify unknowns):** items with tier `Unreviewed`/`Not in database` and not `Precautionary / Traces`:
   - If custom single `classify_ingredient` or no batch method: gather with semaphore(5); else `classify_ingredients_batch`.
   - Valid result tier in Harmless/Low/Moderate/High → `kb.save_gemini_classification(..., persist=False)`, updates item tier, sugar/animal/allergen fields, registers in memory immediately.
   - Persist all newly classified items to Supabase in a background task (`asyncio.create_task`, `to_thread(persist_ingredients_to_supabase)`).
9. Emit `ingredients_parsed` `{items: [ParsedItem dicts]}`.
10. **Stage 4 (score):** `scoring_engine.calculate_score(parsed_items, profile=active_profile)`. `ValueError("no_ingredients")` → `retake_prompt` ("No ingredients were detected…") and stop. Sets `scan.raw_text`, `scan.result`. Emit `score_computed` with `ScanResult` dump.
11. **Frequency tracking:** iterate result items, `kb.find_ingredient(canonical_name)` → `kb.increment_scan_frequency(id)` (in-memory).
12. **Stage 5 (explanations):** dedupe unique canonical items; start `explain_product(score, items, allergen_alerts, profile)` in parallel.
    - Batch path: `explain_ingredients_batch([(canonical_name, tier_applied or tier)])`; missing fallback `"{name} is a whole or neutral ingredient with no safety penalty."`
    - Single path: semaphore(5), Harmless short-circuits, else `explain_ingredient(name, tier_val)`.
    - Each unique item yields `explanation_generated` `{ingredient, tier, explanation}`; then product summary yields `explanation_generated` `{ingredient: "__product_summary__", tier: "Product", explanation}`.
13. **Stage 6 (complete):** `scan.status="completed"`, store raw_text/result/explanations, set user_id; if repository and effective_user_id → `save_completed_scan(scan, user_id)`. Emit `completed` `{scan_id, score}`.
14. Exceptions → emit `error` `{detail: str(e)}`.

`PipelineEvent(event_type, data)` is the event model; API serializes as `event: <type>\ndata: <json>\n\n`.

### 5.4 Services

- **`scan_store.py`:** `ScanRecord` fields: `id` (`scan-` + 12 hex chars), `user_id`, `created_at` (UTC), `status` (default `pending`), `raw_text`, `result: ScanResult?`, `explanations: dict`, `undo_stack: list[dict]`, `image_bytes` (transient, never persisted; comment says zero-storage), `mime_type` (default `image/jpeg`). `ScanStore`: `create_scan`, `get_scan(user_id)` isolation, `discard_image`, `list_scans(user_id)` newest-first, `delete_scan`.
- **`profile_store.py`:** single in-memory `DietaryProfile`; `save_profile` validates/canonicalizes allergies; `VALID_ALLERGENS` backwards-compatible set from `ALLERGEN_ALIASES`.
- **`open_food_facts.py`:** `OpenFoodFactsClient` base `https://world.openfoodfacts.org/api/v2/product`, timeout 10 s, user agent `NutriScan/1.0 (https://github.com/nutriscan)`; fetches `{base}/{barcode}.json`; returns `None` on 404/status≠1/non-dict product; prefers `product_name_en` / `ingredients_text_en`; raises `OpenFoodFactsError` on transport/HTTP errors.
- **`repositories/scan_repository.py`:** `save_completed_scan` upserts `scans` (`id,user_id,created_at,status,raw_text,score,mime_type` — never image bytes), deletes+inserts `scan_items` (position, raw_name, canonical_name, tier_applied, flags, penalty, allergen_tag, animal_derived, sugar_related, parent), deletes+inserts `scan_explanations`. `get_scan` reconstructs `ScanResult` from stored rows, infers allergen alerts from `"Allergen conflict: "` flags, never overwrites stored score; v2 consistency logic described in §6. `list_scans`, `delete_scan` with user isolation.
- **`repositories/profile_repository.py`:** `get_profile` canonicalizes stored allergies and normalizes `avoid_ingredients`/`avoid_strict`; `save_profile` validates allergies via `normalize_profile_allergies` (raises `ValueError` → 400), normalizes avoid terms via `normalize_avoid_ingredients`, and upserts `profiles` (`user_id`, `allergies`, `is_diabetic`, `is_vegan`, `avoid_ingredients`, `avoid_strict`, `updated_at`); falls back to in-memory `_fallback` when Supabase absent.
- **`domain/avoid_list.py`:** `normalize_avoid_term` (lowercase, collapse whitespace, trim, max 60 chars), `normalize_avoid_ingredients` (normalize + dedupe preserving order), `find_avoid_match` (matches canonical/raw item names by exact or word-boundary phrase for terms ≥3 chars, and resolves aliases/E-numbers such as `E621`/`MSG` → `monosodium glutamate` through the KB), and `AVOID_FLAG = "On avoid list"`.

---

## 6. Scoring Engine & Versions

### 6.1 Models (`backend/app/domain/models.py`)

```python
class SeverityTier(str, Enum):
    HARMLESS = "Harmless"; LOW = "Low"; MODERATE = "Moderate"; HIGH = "High"
    UNCURATED = "Unreviewed"; UNKNOWN = "Not in database"

TIER_PENALTIES = {Harmless:0, Low:2, Moderate:8, High:20, Unreviewed:0, Not in database:0}
```

Other models:
- `DietaryProfile`: `allergies: list[str]`, `is_diabetic`, `is_vegan`, `avoid_ingredients: list[str]`, `avoid_strict: bool`
- `CanonicalIngredient`: `id`, `canonical_name`, `tier` (default Unreviewed), `allergen_tag`, `animal_derived`, `sugar_related`, `scan_frequency`, `aliases`
- `CurationAuditRecord`: `id`, `ingredient_id`, `curator_id`, `old_tier`, `new_tier`, `citation_url`, `notes`, `created_at`
- `ParsedItem`: `raw_name`, `canonical_name`, `tier`, `parent`, `allergen_tag`, `animal_derived`, `sugar_related`, `flags`, `tier_applied`, `penalty`, `may_contain_allergens`
- `ScanResult`: `score`, `penalty_total`, `cap_applied`, `items`, `allergen_alerts`, `avoid_matches: list[str]`, `incomplete_analysis`, `scoring_version` (default `"v1"`), `score_min`, `score_max`

### 6.2 Version Selection

`get_scoring_version()` reads env `SCORING_VERSION` at call time, lowercases/strips; accepts `v1`, `v2`, `v3`; invalid logs warning and falls back to `v1`. Code default is **v1** when the env var is unset; the local deployment `.env` sets `SCORING_VERSION=v3`, so this checkout runs the position-weighted v3 engine. `UNKNOWN_WORST_CASE_TIER = HIGH`.

### 6.3 Common Processing per Item

For each `ParsedItem` (deep-copied):
1. Count unknown if `tier ∈ {UNKNOWN, UNCURATED}` and flags lack `"Precautionary / Traces"`.
2. Add `"Unreviewed"` flag if `tier == UNCURATED` and missing.
3. **Diabetic:** if `is_diabetic` and `sugar_related`: `Low→Moderate` (flag `"Diabetic: elevated to Moderate"`), `Moderate→High` (flag `"Diabetic: elevated to High"`). `High` stays `High`; `Harmless`/`Uncurated`/`Unknown` unchanged.
4. `tier_applied = applied_tier`; base penalty from `TIER_PENALTIES`.
5. **Vegan:** if `is_vegan` and `animal_derived`: add `"Not vegan"` flag; v1 also `+15` penalty per item; v2/v3 score unaffected (flag only).
6. **Allergy:** canonicalize item `allergen_tag` and compare against canonicalized user allergies; match → add alert tag + flag `"Allergen conflict: <tag>"`.
7. **Personal avoid list (preference, not a medical allergy):** normalize `profile.avoid_ingredients`; if `find_avoid_match` matches the item's canonical/raw name or KB alias, add flag `"On avoid list"` (deduped), mark `avoid_matched_any`, and collect the matched term into `result.avoid_matches` (sorted). Matching never changes tier/penalty by itself; allergy flags remain separate and take precedence when an item hits both.
8. `may_contain_allergens = bool(has_user_allergies and applied_tier in (UNCURATED, UNKNOWN))`.
9. `penalty` set; accumulate into `total_penalties`.

### 6.4 Version Differences

| Aspect | v1 (default) | v2 (opt-in) | v3 (opt-in) |
|---|---|---|---|
| Base score | `clamp(0,100, 100 − Σ penalties)` | Same | Normalized percentage across known items with position weights |
| Position weighting | None | None | `_position_weight(index, total)`: total<4 → 1.0; ratio≤0.25 → 1.25; ratio≥0.75 → 0.75; else 1.0. Weighted penalty = `max(1, round(base*weight))` when base>0; `max_weighted_penalty += 20*weight` for known items |
| v3 base score | — | — | `round(100 * (1 − total_penalties / max_weighted_penalty))` clamped 0–100; 100 if no max |
| Vegan | +15/item, "Not vegan" flag | Flag only, no penalty | Flag only, no penalty |
| Allergy cap | If alerts and base > 40 → 40 | **No cap** (`cap_applied=False`), gate only | If alerts and base > 40 → 40 (same as v1) |
| Avoid-list strict mode | If `avoid_strict` and any avoid match and base > 40 → 40 | No cap (flag/alert only) | Same as v1 (40 cap when strict + match) |
| `score_min`/`score_max` | `None`/`None` | `score_min = clamp(0,100,100 − (penalties + unknown*20))`; `score_max = score` | `worst_case_max = max_weighted_penalty + unknown*20`; `score_min = round(100*(1 − worst_penalty/worst_max))` clamped; if cap, `score_min = min(score_min, 40)`; `score_max = score` |
| Unknown worst-case constant | n/a | `UNKNOWN_WORST_CASE_TIER=HIGH` (20) | Same |

- `incomplete_analysis = (len(items) > 0 and unknown_count / len(items) >= 0.30)` applies to all versions.
- Reopened scans (`get_scan`): never recomputes `stored_score`. Under v2, if `stored_score == clamp(100 − penalty_total)` it sets `scoring_version="v2"`, `cap_applied=False`, `score_max=stored_score`, computes `score_min` from stored unknown count; otherwise returns v1 semantics (`score_min/max=None`). v3 stored-scan reconstruction not explicitly special-cased (active version check is `== "v2"`).
- Frontend handling: `ScorePanel` detects `scoring_version === 'v2'` for range line + "Not for your profile"/"Not vegan" chips; `useScanStream.rescoreAllergies` does optimistic local cap logic consistent with v1/v3 cap; last commits added v3 normalized percentage + Harmless tier, v3 allergy cap on selection, etc.
- `.env.example` currently documents only `v1`/`v2` with a deployment guard warning for v2.

**Worked v3 example — why Sugar shows −10:** Sugar is `Moderate`, base penalty `8`. Under v3, a list of 4+ items applies `_position_weight`: an item at index ratio ≤ 0.25 (early/top of the ingredient list) gets `1.25`, so the displayed per-item penalty is `max(1, round(8 × 1.25)) = 10` and the UI shows `−10`. The same Sugar later in the list shows `−8` (middle, `×1.0`) or `−6` (late, `×0.75`); lists with fewer than 4 items always use `×1.0`. This is expected v3 position weighting, not a v1 fixed penalty and not a duplicate rule. v1 would always show `−8` for Sugar.

**Known data correction — Cocoa Butter is plant-derived:** Cocoa butter is cocoa-bean fat, not an animal product. The seed entry in `backend/app/domain/knowledge_base.py` now explicitly sets `animal_derived=False`, and the live Supabase row `ing-cocoa-butter-a50404` was corrected from `true` to `false`. The old `true` value is documented as a known data error: it produced a false "Animal-derived" chip and, with a vegan profile, a false "Not vegan" flag. Broader caveat: dozens of auto-generated compound rows whose names merely contain `cocoa butter` also carry `animal_derived=true`; some include milk/egg/whey and may legitimately be animal-derived, so that cleanup requires curation rather than a blanket update.

---

## 7. Parsing, Matching & Allergen Canonicalization

### 7.1 `IngredientParser` (`domain/parser.py`)

- **Precautionary regex:** `(?:may contain traces of|contains traces of|traces of|may contain|manufactured (?:in|on)|processed in|shared equipment)\s+(.+)` (case-insensitive). If matched, strips prefix for KB lookup, marks `"Precautionary / Traces"`, and forces tier `UNKNOWN` even if matched (while retaining allergen/animal/sugar metadata and `Contains <tag>` flag).
- **Avoid-list matching (`avoid_list.find_avoid_match`):** matches normalized avoid terms against normalized raw/canonical names (exact; or whole-word phrase when term length ≥3), then falls back to resolving the term through `KnowledgeBase.find_ingredient` so aliases/E-numbers map to the same canonical item (e.g. avoid term `E621` matches `monosodium glutamate`). Terms are trimmed, lowercased, whitespace-collapsed, capped at 60 chars, and deduped.
- **Matched item flags:** `Precautionary / Traces`, `Animal derived`, `Sugar related`, `Contains <allergen_tag>`.
- **Unmatched:** tier `UNKNOWN`, flag `"Not in database"` (or `"Precautionary / Traces"`).
- **`parse_label`:** splits top-level by `,`/`;` ignoring commas inside `()`/`[]`; parenthetical token `Parent (children)` flattened into child items with `parent=Parent`; nested sub-splits handled by `_split_top_level`.
- **`parse_ingredient_hierarchy(label_text, kb)`:** returns list of `{raw_name, sub_ingredients:[{raw_name}]}` used for raw-text extraction fallback and OCR benchmark ground truth.
- Pipeline special case: single sub-ingredient starting with `from `/`of `/`derived from ` is merged back into the parent name.

### 7.2 Allergens (`domain/allergens.py`)

- `CANONICAL_ALLERGENS = ("milk","egg","fish","shellfish","tree nut","peanut","wheat","soy","sesame")`
- `ALLERGEN_ALIASES` maps accepted spellings (e.g., `dairy`→milk, `eggs`→egg, `crustaceans`→shellfish, `nuts`→tree nut, `groundnuts`→peanut, `gluten`→wheat, `soya`/`soybean`/`soybeans`→soy, `sesame seed(s)`→sesame) after lowercase, underscore/hyphen→space normalization.
- `canonicalize_allergen`, `canonicalize_allergens` (dedupe preserving order, drops invalid), `is_valid_allergen`, `normalize_profile_allergies` (raises `ValueError` with Major 9 list message for unknown values).
- Used in profile save/get and scoring (both sides canonicalized before compare).

### 7.3 Two-Stage Matcher (`KnowledgeBase.find_ingredient`)

1. Strip/lowercase; exact lookup in `_alias_map` → O(1).
2. E/INS-number normalization: remove `-` and spaces; regex `(?:e|ins)?(\d{3,4}[a-z]?)`; candidate keys `[normalized, number, e+number, ins+number]`; also scans alias map normalized forms (`len(alias) >= 4` or INS match).
3. Whole-word boundary regex over aliases sorted longest-first (skips aliases shorter than 3 chars).
4. `lookup` is backward-compatible alias.

---

## 8. Knowledge Base & AI (Gemini) Services

### 8.1 KnowledgeBase (`domain/knowledge_base.py`)

- Singleton `default_knowledge_base = KnowledgeBase()`; `get_knowledge_base()` accessor. **Coding standard mandates using the singleton.**
- **Seed data (24 ingredients)** loaded on init: sugar (Moderate, sugar_related, aliases sucrose/table sugar/cane sugar/white sugar), palm oil (Low), monosodium glutamate (Moderate; e621/msg/monosodium l-glutamate/glutamate), E150d (Moderate; caramel iv/sulphite ammonia caramel/sulfite ammonia caramel), soy lecithin (Low, allergen soy, e322, etc.), natural flavour (Low; flavor variants), cocoa butter (Low), milk (Low, allergen milk, animal_derived), gelatin (Moderate, animal_derived), high fructose corn syrup (High, sugar_related; hfcs/glucose-fructose syrup), peanut (Low, allergen peanut), lactic acid (Low; 270/e270/ins 270/ins270), potassium citrates (Low; 332/e332/ins332…), water (Harmless), live cultures (Harmless), lactase (Harmless), oats (Harmless), almonds (Harmless, allergen tree nut), pumpkin seeds (Harmless), chia seeds (Harmless), flax seeds (Harmless), black currant (Harmless), strawberry powder (Harmless), rosemary extract (Harmless).
- **`reload()`:** reads `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` or `SUPABASE_ANON_KEY` (with `.env` fallback); paginates `ingredients` (id, canonical_name, tier, allergen_tag, animal_derived, sugar_related) and `ingredient_aliases` in 1000-row chunks; preserves curated seed tiers; never downgrades curated Harmless seed to Low; applies seed metadata as fallback; builds `_alias_map` + sorted aliases; on any exception silently keeps current state and returns count. ADR 0004 mentions 5,405 ingredients / 7,914 aliases; a later plan doc observed 26,413 live ingredients rows with 0 citations.
- **`curate_ingredient(id, new_tier, …)`:** updates in-memory tier only.
- **`increment_scan_frequency(id, count=1)`:** in-memory counter (not persisted back to Supabase by this method).
- **`persist_ingredients_to_supabase(targets)`:** upserts rows when service key configured; swallows exceptions.
- **`save_gemini_classification(...)`:** finds existing or creates new canonical ingredient with deterministic slug id `ing-<slug>-<sha1[:6]>`, registers in memory, optionally persists.
- **`register(ingredient)`:** stores canonical name + aliases in map and rebuilds sorted aliases.

### 8.2 GeminiVisionClient (`services/gemini.py`)

- Base URL `https://generativelanguage.googleapis.com/v1beta`; API key from explicit arg, env `GEMINI_API_KEY`, or root `.env`.
- **`_post_generate(payload, timeout)`:** model list `["gemini-3.1-flash-lite-preview","gemini-3-flash-preview","gemini-2.5-flash"]`; skips cooled-down models; on HTTP 429/503/404 or timeout puts model on 60 s cooldown and tries next; raises last exception if all fail.
- **Persistent client:** `_get_http_client(timeout)` reuses `httpx.AsyncClient` per event loop; `aclose()` on shutdown.
- **`extract_ingredients(image_bytes, mime_type)`:** no API key → mock response (`Ingredients: sugar, palm oil, E621, natural flavour` with 4 items). Otherwise base64 inline image + prompt enforcing JSON schema `{raw_text, extracted_ingredients:[{raw_name, sub_ingredients}]}`; unpacks compound parentheticals; keeps source/origin qualifiers (`Cream (From Milk)`, `1422 (From Maize)`) merged; `response_mime_type: application/json`, `thinkingBudget: 0`, timeout 12 s.
- **`extract_from_text(raw_text)`:** no key → deterministic `parse_ingredient_hierarchy`; else Gemini structured parse (timeout 12 s).
- **`explain_ingredient(name, tier, flags)`:** deterministic fallback text for low/moderate/high/other when no key or key `"test-key"`; cache by `(lower_name, tier)`; prompt requests 2–4 sentences (~60–110 words): what it is, why used, safety/usage, never medical advice; timeout 12 s; any exception → fallback.
- **`explain_ingredients_batch(items)`:** skips `harmless` with fixed sentence; uses cache; no key → per-item fallback; else single JSON call asking 1–2 sentences (<40 words) each; expects array or `{items:[…]}`; timeout via `wait_for(_post_generate(timeout=10), 14)`; fills missing individually.
- **`classify_ingredient(name)` / `classify_ingredients_batch(names)`:** returns tier in `Harmless/Low/Moderate/High`, `sugar_related`, `animal_derived`, `allergen_tag` (canonical tags or null). Tier definitions in prompt: Harmless = 0-penalty neutral essentials/whole minimally processed foods; Low = culinary staples/safe natural additives; Moderate = refined sugars/oils/common processed additives; High = artificial sweeteners, synthetic dyes, nitrites, trans fats, controversial preservatives. Single timeout 15 s; batch `wait_for(_post_generate(5), 6)`. No key or `"test-key"` → `None`/`{}`.
- **`explain_product(score, items, allergen_alerts, profile)`:** fallback verdict by score (≥80 clean, ≥50 mixed/moderation, else higher-concern/limited) + bullet summary of low/mod/high counts, top items, allergen alerts. Real call prompt includes score, profile, alerts, up to 30 ingredient lines with tier+flags; asks 3–5 sentences (~90–150 words): verdict, bulk makeup, score drivers; never medical advice; timeout 15 s.
- Note: `.env.example` calls Gemini only "Vision OCR extraction"; actual implementation uses it for OCR, classification, ingredient explanations, and product summary.

---

## 9. API Reference

Base URL local: `http://localhost:8000`. Auth header: `Authorization: Bearer <Supabase access token>` (optional or required per endpoint; dependency-overridden in tests).

### 9.1 Scans (`/api/scans`)

| Method & Path | Auth | Description |
|---|---|---|
| `POST /api/scans` | optional | Multipart `file`. Validates MIME ∈ `image/jpeg, image/png, image/jpg` (400 otherwise); size ≤ `10*1024*1024` bytes (413 otherwise). Creates pending scan in memory, returns `{scan_id, status}`. |
| `POST /api/scans/barcode` | optional | JSON `{barcode}` matching `^\d{8,14}$` (400 otherwise). Fetches OFF product (502 on `OpenFoodFactsError`); 404 if product/ingredients missing; creates scan with empty bytes + `raw_text=ingredients_text`, returns `{scan_id, status, product_name}`. |
| `GET /api/scans/{scan_id}/stream` | optional | SSE. Query params `allergies` (comma-separated), `is_diabetic`, `is_vegan`, `avoid_ingredients` (comma-separated), `avoid_strict`. Resolves profile from repo if authenticated and params omitted; explicit params override individual fields; otherwise empty profile. Returns `text/event-stream` with headers `Cache-Control: no-cache`, `Connection: keep-alive`, `X-Accel-Buffering: no`. Events: `ocr_extracted`, `retake_prompt`, `ingredients_parsed`, `score_computed`, `explanation_generated`, `completed`, `error`. |
| `PATCH /api/scans/{scan_id}/ingredients` | optional | JSON `{ingredients: list[str]}`. Re-parses synchronously (`parse_item`), 400 `{code:"no_ingredients", message}` if empty. Pushes previous result+explanations onto `undo_stack`. Re-scores with user's saved profile (authenticated) or default. Explains newly missing ingredients (semaphore 5); if real Gemini key, refreshes product summary in background and persists; returns `{scan_id, result, explanations}`. Persist patch in background for authenticated real-key users. |
| `POST /api/scans/{scan_id}/rescore` | optional | JSON `{allergies: list[str], is_diabetic?, is_vegan?, avoid_ingredients?: list[str], avoid_strict?: bool}`. Missing fields fall back to the authenticated user's saved profile (or defaults). 400 if no result/items. Re-parses from `raw_name` and recalculates with effective profile; background persist when authenticated + real key. Returns `{scan_id, result, explanations}`. |
| `POST /api/scans/{scan_id}/undo` | optional | Pops `undo_stack` snapshot (400 "Nothing to undo" if empty), restores result+explanations; persists if authenticated; returns same shape. |
| `GET /api/scans` | required | Lists completed scans merged from memory store + repo, deduped by id, sorted `created_at` desc. Each: `scan_id, created_at, status, score, ingredient_count, allergen_alerts`. |
| `GET /api/scans/{scan_id}/details` | required | Returns `{scan_id, created_at, status, raw_text, result, explanations}` with user isolation. |
| `DELETE /api/scans/{scan_id}` | required | Deletes from memory store and repo; returns `{deleted: true, scan_id}`. |

**404/403 behavior:** `_find_scan` raises 404 `Scan not found` or 403 `Access denied` when scan belongs to another user.

**Barcode UI error copy:** 404 adds "You can scan the ingredient label photo instead."; 400 surfaces format guidance.

### 9.2 Profile (`/api/profile`)

| Method | Auth | Description |
|---|---|---|
| `GET /api/profile` | required | Returns user's `DietaryProfile` from repository (canonical allergies, normalized `avoid_ingredients`, `avoid_strict`). |
| `PUT /api/profile` | required | Body `DietaryProfile` (allergies, diabetic/vegan, `avoid_ingredients`, `avoid_strict`); validates Major 9 via repo (400 on invalid allergen), normalizes avoid terms, upserts profile; updates `profile_store._profile` too; returns saved profile. |

### 9.3 Curation (`/api/admin/curation`)

All require `X-Admin-Key` header equal to env `ADMIN_API_KEY` or default `"dev-curator-secret"`; otherwise 401.

| Method & Path | Description |
|---|---|
| `GET /queue?limit=50&offset=0` (limit 1–200) | Uncurated (`tier == Unreviewed`) ingredients sorted by `(scan_frequency, -len(canonical_name))` desc; returns `{total, limit, offset, items}`. |
| `PUT /{ingredient_id}` | Body `{tier, curator_id, citation_url, notes?}`. 404 if unknown id. Re-curating an already-curated ingredient (`Harmless/Low/Moderate/High`) requires non-empty `notes` (400 otherwise). Updates in-memory KB immediately, appends in-memory `CurationAuditRecord` (UTC ISO timestamp), and if Supabase configured updates `ingredients.tier` + inserts into `ingredient_curation_audit` (errors swallowed). Returns `{status:"ok", ingredient, audit}`. |
| `GET /{ingredient_id}/history` | Returns in-memory audit records for that ingredient: `{ingredient_id, history}`. |

Note: ADR 0006 describes 503 fault isolation when Supabase is unreachable, but the current endpoint catches remote errors silently and still returns 200; the `/curator` UI handles API failures with its own banner and preserves form inputs.

### 9.4 Compare (`/api/compare`)

`GET /api/compare?left=<id>&right=<id>` (optional auth; user isolation):

- `left == right` → 400 `Cannot compare a scan with itself`.
- Either missing/incomplete/no result → 404/400 `Both scans must be completed to compare`.
- Returns `{left, right, diff}` where each side is `{scan_id, created_at, score, allergen_alerts, items, explanations}` and `diff` is:
  - `score_delta = left.score − right.score` (positive favors left), `winner`: `left|right|tie`
  - `shared_ingredients` (dedup, left order)
  - `left_only_flagged`, `right_only_flagged` (dedup; flagged if item has any flags, penalty > 0, or effective tier in Low/Moderate/High)
  - `left_only_allergens`, `right_only_allergens`

### 9.5 Auth (`/api/auth`) & Health

| Method & Path | Description |
|---|---|
| `POST /api/auth/signup` | Auto-confirmed Supabase signup; 409 duplicate; 400 invalid; 503 unconfigured. |
| `POST /api/auth/confirm` | Marks existing unconfirmed user email as confirmed; returns `{"status":"ok"}`. |
| `GET /health` | `{"status":"ok","app":"NutriScan API"}`. |
| `POST /api/admin/reload-knowledge-base` | Reloads KB from Supabase, returns counts. |

### 9.6 Persisted Scan Data

Only for authenticated users and non-test Gemini keys (`api_key != "test-key"`); non-authenticated scans remain in memory only. Failure to persist logs warning and still returns success.

---

## 10. Data Model, Migrations & Row-Level Security

### 10.1 `supabase/migrations/001_ingredients.sql`

- `ingredients`: `id TEXT PK`, `canonical_name TEXT NOT NULL`, `tier TEXT NULL` (NULL until curated), `allergen_tag TEXT NULL`, `animal_derived BOOLEAN NULL`, `sugar_related BOOLEAN NULL`, `created_at TIMESTAMPTZ DEFAULT NOW()`.
- `ingredient_aliases`: `alias TEXT PK`, `ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE`, `created_at`.
- Indexes: `LOWER(canonical_name)`, `LOWER(alias)`, `ingredient_id`.

### 10.2 `supabase/migrations/002_curation.sql`

- `ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS scan_frequency INT DEFAULT 0` + descending index.
- `ingredient_curation_audit`: `id UUID PK DEFAULT gen_random_uuid()`, `ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE`, `curator_id TEXT NOT NULL`, `old_tier TEXT NULL`, `new_tier TEXT NOT NULL`, `citation_url TEXT NOT NULL`, `notes TEXT NULL`, `created_at TIMESTAMPTZ DEFAULT NOW()`.
- Indexes on `ingredient_id`, `created_at DESC`, `curator_id`.
- Note from archived citation plan: `ingredient_curation_audit` was not present in the live Supabase schema cache at that time (migration not applied live).

### 10.3 `supabase/migrations/003_auth_and_history.sql`

- `profiles`: `id UUID PK`, `user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE`, `allergies TEXT[] NOT NULL DEFAULT '{}'`, `is_diabetic BOOLEAN NOT NULL DEFAULT FALSE`, `is_vegan BOOLEAN NOT NULL DEFAULT FALSE`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`.
- `scans`: `id TEXT PK`, `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`, `created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`, `status TEXT NOT NULL DEFAULT 'pending'`, `raw_text TEXT`, `score INTEGER`, `mime_type TEXT NOT NULL DEFAULT 'image/jpeg'`. (No image bytes column — zero-storage.)
- `scan_items`: `id UUID PK`, `scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE`, `position INTEGER NOT NULL`, `raw_name TEXT NOT NULL`, `canonical_name TEXT NOT NULL`, `tier_applied TEXT NOT NULL`, `flags TEXT[] NOT NULL DEFAULT '{}'`, `penalty INTEGER NOT NULL DEFAULT 0`, `allergen_tag TEXT`, `animal_derived BOOLEAN NOT NULL DEFAULT FALSE`, `sugar_related BOOLEAN NOT NULL DEFAULT FALSE`, `parent TEXT`.
- `scan_explanations`: `id UUID PK`, `scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE`, `canonical_name TEXT NOT NULL`, `explanation TEXT NOT NULL`, `tier TEXT NOT NULL`.
- **RLS enabled** on all four tables:
  - `profiles`: `auth.uid() = user_id` for read/write.
  - `scans`: `auth.uid() = user_id`.
  - `scan_items`: access via `scan_id IN (SELECT id FROM scans WHERE user_id = auth.uid())` for `USING` and `WITH CHECK`.
  - `scan_explanations`: same subquery policy.
- Indexes: `scans(user_id)`, `scans(created_at DESC)`, `scans(user_id, created_at DESC)`, `scan_items(scan_id)`, `scan_items(scan_id, position)`, `scan_explanations(scan_id)`, `profiles(user_id)`.

**Note:** RLS policies use `CREATE POLICY` without `IF NOT EXISTS`/drop; rerunning on existing DB requires care. Earlier commit `3f74ccc` hardened RLS policies with `(SELECT auth.uid())` wrapping.

### 10.4 `supabase/migrations/004_avoid_list.sql`

- Adds `avoid_ingredients TEXT[] NOT NULL DEFAULT '{}'` and `avoid_strict BOOLEAN NOT NULL DEFAULT FALSE` to `profiles`.
- Additive migration with defaults, preserving existing rows and the zero-storage invariant (no image bytes).

### 10.5 PRD Conceptual Data Model (§7)

`profiles(id, user_id, allergies[], is_diabetic, is_vegan)`; `ingredients(id, canonical_name, tier, allergen_tag, animal_derived, sugar_related)`; `ingredient_aliases(alias, ingredient_id)`; `scans(id, user_id, created_at, raw_text, score, status)`; `scan_items(scan_id, position, raw_text, ingredient_id nullable, tier_applied, flags[])`. Implementation extends with `scan_explanations`, curation audit, frequency, `mime_type`, and profile avoid-list columns (`avoid_ingredients`, `avoid_strict`).

---

## 11. Frontend Architecture & Components

### 11.1 Stack & Config

- **Next.js 16.4.6** App Router, `cacheComponents: true`, `partialPrefetching: true`, Turbopack CSS rule with `@tailwindcss/turbopack`.
- **React 19.3.0**, React DOM 19.3.0, TypeScript 5, ESLint 9 + `eslint-config-next`.
- Dependencies: `@supabase/ssr ^0.12.7`, `@supabase/supabase-js ^2.119.2`, Next, React. Dev: Playwright `^1.65.2`, Tailwind v4.
- Scripts: `dev`, `build`, `start`, `lint`, `test:e2e`.
- Fonts: `Inter` via `next/font/google` with CSS variables plus fallback system stack.
- Metadata: title "NutriScan — Privacy-First Food Label Safety Scanner", description "Instant, transparent food label safety scoring. Your photo is not stored.", icons (favicon, SVG, 192/512 PNG, apple-touch-icon), `metadataBase` from `NEXT_PUBLIC_SITE_URL` (default `https://nutriscan.app`), normalized scheme. Also `opengraph-image.tsx`.
- Client API base: `frontend/src/app/config.ts` exports `API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'`.

### 11.2 Routes / Pages

| Route | File | Purpose |
|---|---|---|
| `/` | `src/app/page.tsx` | Main single-screen scan app + drawers + compare state |
| `/how-it-works` | `src/app/how-it-works/page.tsx` | Static server-rendered explanation page (pipeline, tiers, scoring, privacy) |
| `/terms` | `src/app/terms/page.tsx` | Public terms/privacy/disclaimer page (placeholder for account deletion contact) |
| `/curator` | `src/app/curator/page.tsx` | Admin-key-gated tier curation portal |
| `/dev-preview` | `src/app/dev-preview/*` | Development-only component state gallery (guarded by `notFound()` outside dev) |
| not found | `src/app/not-found.tsx` | Custom 404 |
| OG image | `src/app/opengraph-image.tsx` | Generated social image |

### 11.3 Client State & Data Flow (`page.tsx` + `useScanStream.ts`)

**`useScanStream` hook state:** `stage` (`idle | uploading | ocr_extracted | ingredients_parsed | score_computed | explanation_generated | completed | retake_prompt | error`), `scanId`, `rawText`, `parsedItems`, `scanResult`, `explanations`, `retakeMessage`, `errorMessage`, `createdAt`, `isProcessing`; refs: abort controller, `uncappedScoreRef`, `rescoreSeqRef`.

**Hook functions:**
- `startScan(file, allergies?, profileFlags?)`: validates client-side size ≤10 MB and MIME; `POST /api/scans`; consumes SSE via `consumeScanStream`.
- `startBarcodeScan(barcode, allergies?, profileFlags?)`: validates `^\d{8,14}$` after stripping whitespace/hyphens; `POST /api/scans/barcode`; friendly 404/400 errors; consumes SSE.
- `consumeScanStream`: `apiFetch` to `/api/scans/{id}/stream` with query params `allergies` (comma-joined), `is_diabetic`, `is_vegan`, `avoid_ingredients` (comma-joined), `avoid_strict`; reads stream with `TextDecoder`, parses SSE blocks split on `\n\n`; updates state on each event type. On `score_computed`, records uncapped score when `cap_applied` is false. `explanation_generated` merges into map including `__product_summary__`.
- `patchIngredients(list)`: `PATCH /api/scans/{id}/ingredients`; returns boolean; updates result+explanations.
- `undoPatch()`: `POST /api/scans/{id}/undo`.
- `rescoreAllergies(allergies, profileFlags?)`: optimistic local recompute (strips/re-adds `Allergen conflict:` flags, computes `may_contain_allergens`, cap at 40 if uncapped base > 40 and any alert) then `POST /api/scans/{id}/rescore` (forwards `avoid_ingredients`/`avoid_strict` from `profileFlags`); sequence guard prevents stale responses; returns boolean.
- `loadScanDetails(id)`: `GET /api/scans/{id}/details`; sets scan result/explanations/createdAt; stage `completed`.
- `reset()` / `abortController` abort.

**`page.tsx` orchestration:**
- Pre-warms backend health on mount (`GET /health`, module-level `healthWarmed`/`healthReady` flags) to handle Render free-tier cold start; passes `isBackendWaking={!backendReady}` to `ScannerCard`.
- `pendingFileRef` keeps selected File in memory only (never localStorage/sessionStorage/IndexedDB/cache). On 401 during scan, `scanHad401Ref` marks it; after successful sign-in (`signInSuccessCount` increments) shows Retry banner if file still pending; non-401 errors clear pending file.
- `handleScan`, `handleBarcodeScan`, `handleRetryScan`, `handleCancel`, `handleSelectHistoryScan`, `handleCompareScans`.
- Profile state: `savedProfileRef`, `scanTimeProfileRef`, `profileChangedSinceScan`, `selectedAllergies`, `isRescoringAllergies`, `hasCustomizedAllergiesRef`, `initialIngredients`. Saving a profile that differs from scan-time profile sets `profileChangedSinceScan` (banner shown in Results, no auto-rescore).
- Avoid-list state: `selectedAvoids`, `avoidStrict`, `isRescoringAvoids`, `hasCustomizedAvoidsRef`. Guests load/save via `loadGuestAvoidList()`/`saveGuestAvoidList()` (`localStorage` key `nutriscan_avoid_list_v1`); signed-in users load from their profile and changes are PUT to `/api/profile` (`persistProfileAvoids`). Pre-scan avoid changes update local state/storage; post-scan changes call `rescoreAllergies` with the new avoid list/strict flag. Profile load applies saved avoids only when the user has not already customized them.
- Pre-scan allergy selector updates selected allergies; post-scan selector calls `rescoreAllergies`.
- Drawer close handlers (`handleCloseHistory`, `handleCloseProfile`) are memoized with `useCallback` and passed to the drawers. `handleProfileLoaded`/`handleProfileSaved` update allergy/avoid state from loaded/saved profiles.
- `auth:signed-out` window event resets file, flags, profile/banner state, drawers, compare, and scan state.
- Sample scan explorer: `sampleScan` from `LandingShowcase` renders ResultsView read-only (no patch/undo/rescore callbacks).
- Renders `Header`, optional intro heading, `ScannerCard` + `AllergySelector`, `LandingShowcase` (idle), `ResultsView`, `CompareView`, `ProfileDrawer`, `HistoryDrawer`, `AuthSheet`, `SiteFooter`.

### 11.4 Components (`frontend/src/app/components/`)

| Component | Size | Responsibility / Notable Behaviors |
|---|---|---|
| `Header.tsx` | 5.7 KB | Top bar with user email pill, Sign In/Sign Out, History/Profile triggers (gated by auth sheet when signed out). |
| `ScannerCard.tsx` | 40.6 KB | Camera capture with live viewfinder (`getUserMedia`), file upload input `accept="image/jpeg,image/png,image/jpg"`, drag/drop, client validation, resize guard before upload (commit notes smaller payloads), barcode manual input (8–14 digits) + native `BarcodeDetector` camera scanning when supported, cold-start waking hint, progress/error/retake states, retry banner, cancel/reset. |
| `AllergySelector.tsx` | 3.6 KB | Optional pre-scan Major 9 allergy chip selector; title "Select your allergies (optional)", subtitle "Selected allergies are flagged and capped immediately when you scan." |
| `AvoidListSelector.tsx` | 8.0 KB | Reusable "My Avoids" editor: preset chips (Palm oil, Artificial sweeteners, Synthetic dyes, MSG / E621, Nitrite preservatives, Added sugars), free-text add (max 60 chars, placeholder e.g. `palm oil, E621`), removable term chips, count/empty states, optional strict-mode toggle ("Strict mode: cap score at 40 on matches", off by default). Used pre-scan, post-scan in `ResultsView`, and in `ProfileDrawer`. |
| `LandingShowcase.tsx` | 15.2 KB | Interactive sample explorer + bento principles for idle state; selecting sample opens read-only ResultsView. |
| `ResultsView.tsx` | ~19 KB | Results layout: loading skeleton, `ScorePanel` (allergen + avoid-list alerts), incomplete analysis banner, `TierLegend`, `IngredientList`, profile-changed banner, post-scan `AvoidListSelector` (rescoring on change), sticky mobile score chip, empty-list state guard, edit/undo toast. |
| `ScorePanel.tsx` | ~21.5 KB | Score gauge/arc, score color ring, v2 range line (`Could be as low as {min} if {n} unreviewed or unknown ingredient(s) turn out to be High.`), v2 chips `Not for your profile` / `Not vegan`, v1 `Capped at 40`, allergen banner, amber avoid-list summary card (lists matching raw names; explains preference vs strict cap), penalty breakdown (`Total` = `result.penalty_total`, per-tier subtotals only if they sum to total), sr-only `aria-live` score announcement suppressing initial render. |
| `TierLegend.tsx` | 1.4 KB | Severity tier legend with non-color-only markers (dot shapes + labels). |
| `IngredientList.tsx` | 6.3 KB | List wrapper for ingredient rows. |
| `IngredientRow.tsx` | 13.1 KB | Expandable row: tier badge, flags, penalty, rule chip (`Rule: {tier} = {base}` when penalty equals base), explanation text, edit-name/remove/add interactions and re-check states; 44px targets. |
| `ProfileDrawer.tsx` | 19.7 KB | `DrawerSheet` title "Profile" with user email; loads/saves `/api/profile`; sections for Dietary profile (Diabetic/Vegan switches), Major 9 Allergy tags, My Avoids (`AvoidListSelector` incl. strict mode), privacy line, Save spinner, "Profile saved" toast, "Discard changes?" confirm, Sign Out. `onClose`/`onProfileLoaded` are stored in refs so `fetchProfile` is referentially stable and the load effect only depends on `[isOpen]` — preventing a loading↔content flicker loop; 401 closes the drawer via latest `onClose`; sign-out listener resets state. Exports `ProfileDrawerContent`, `ProfileDrawerFooter`, `DEFAULT_PROFILE`, `normalizeProfile`, `areProfilesEqual` (compares avoid lists/strict too), `normalizeAllergyToChipId`. |
| `HistoryDrawer.tsx` | 17.4 KB | Drawer listing scans grouped by date, refresh, loading/empty/error states, select scan, delete with confirm (desktop) or swipe-left (mobile), optimistic removal with 7 s "Scan deleted."+"Undo" toast deferring `DELETE` until expiry/close/next delete/unmount, multi-select compare action passing two ids. Exports `HistoryDrawerContent`. |
| `HistoryRow.tsx` | 10.7 KB | Score ring, ingredient count, local time, "Allergen alert" chip, open button + separate 44px delete button, swipe gesture with guards (no open after swipe, closes on scroll/other row touch), reduced-motion safe. |
| `AuthSheet.tsx` | 14.5 KB | In-place Apple HIG auth sheet (Sign In / Create Account tabs), email/password validation, inline errors, confirm-email resend, duplicate account, session-expired reason, focus trap + Escape + backdrop dismiss + focus restore, `role="dialog"` `aria-modal`. |
| `CompareView.tsx` | 15.4 KB | Side-by-side comparison from `GET /api/compare`: scores, winner, delta, shared ingredients, flagged-only and allergen-only differences, loading/error/retry/back. |
| `InfoPageShell.tsx` | 2.4 KB | Shared shell for static info pages: header wordmark + "Back to scanner", `max-w-[720px]` main, footer. |
| `SiteFooter.tsx` | 1.2 KB | Minimal footer links (How it works, Terms, non-medical notice). |
| `ui/Alert.tsx`, `Button.tsx`, `Chip.tsx`, `ConfirmDialog.tsx`, `DrawerSheet.tsx`, `Panel.tsx`, `Skeleton.tsx`, `Switch.tsx`, `Toast.tsx`, `index.ts` | — | Shared primitives: alert variants, primary/secondary buttons, severity/status/allergy chips, confirm modal, drawer/sheet with focus trap & Escape, panel, skeleton, switch, toast with pause-on-hover timer & action button. |

**Legacy note:** earlier batch plans reference `Scanner.tsx`, `ProgressivePipeline.tsx`, `ResultCard.tsx`; the current codebase uses `ScannerCard.tsx`, `ResultsView.tsx`, `ScorePanel.tsx`, etc.

### 11.5 Auth Integration

- `lib/supabase.ts`: `createBrowserClient` from `@supabase/ssr`; uses placeholder URL/key with console warning if `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY` missing so `npm run build` never fails.
- `lib/apiFetch.ts`: singleton browser client; attaches `Authorization: Bearer <access_token>` unless header already set; on 401 (unless `skipAuthRedirect`) dispatches `window` CustomEvent `auth:required` with `reason: 'session_expired'`; used by all API calls including SSE and curator (curator uses `skipAuthRedirect: true`). Because a backend 503 (e.g. JWKS temporarily unreachable) is not a 401, it does not trigger the session-expired banner/flow.
- Backend profile/history 401s from real Supabase ES256 tokens were originally caused by HS256-only verification; fixed via JWKS verification, then hardened with 60 s JWT leeway (clock skew) and process-lifetime JWKS client caching + 503 mapping on JWKS connection failures. Restart the backend after pulling auth changes.
- `providers/AuthProvider.tsx`: manages `user`, `session`, `isLoading`, `authSheetOpen`, `authReason`, `signInSuccessCount`; initializes via `getSession()` + `onAuthStateChange`; closes sheet on session acquisition; listens for `auth:required`.
  - `signIn`: `signInWithPassword`; if error mentions "confirm", calls `POST /api/auth/confirm` then retries; on success increments `signInSuccessCount` and closes sheet.
  - `signUp`: tries backend `POST /api/auth/signup` first; on ok signs in with password; 409 → duplicate_email error; 400/422 → error; falls back to client `supabase.auth.signUp`; detects duplicate via empty `identities`; handles `requiresConfirmation` when session null.
  - `resendEmailConfirmation`, `signOut` (dispatches `auth:signed-out`), `getToken`.
- Auth design spec: `docs/superpowers/specs/2026-11-21-frontend-auth-design.md` (Approach B in-place auth sheet; no OAuth, no password reset/magic links, no guest scanning in original spec, no separate `/login` route).

### 11.6 `dev-preview` Gallery

- `dev-preview/page.tsx`, `fixtures.ts`, `sections/ResultsSectionsA.tsx`, `ResultsSectionsB.tsx`, `HistoryProfileSections.tsx`, `ScannerAuthSections.tsx`.
- Behind `DevGuard` returning `notFound()` outside development (404 in production `next start`).
- States include results loading/default/edit/recheck/v2 range/allergen gate/not vegan/incomplete/empty/reopened, history/profile drawer states, scanner/auth states. `?state=results_scoring_v2` used by Playwright.

### 11.7 Curator Page

- Admin key stored in `sessionStorage` under `nutriscan_curator_key` (and sent as `X-Admin-Key`).
- Default curator id `nutritionist@nutriscan.org`.
- Fetches `/api/admin/curation/queue`; shows total, current ingredient, fields for citation URL and notes; tier buttons: `Harmless (0 pts)`, `Low Tier (2 pts)`, `Moderate` (8), `High Tier (20 pts)`; keyboard shortcuts `0/1/2/3` for Harmless/Low/Moderate/High; handles empty queue, errors, retry. Uses `apiFetch(..., {skipAuthRedirect: true})`.

---

## 12. Design System & Accessibility (`DESIGN.md`, `globals.css`)

### 12.1 Colour Tokens (`@theme` in `frontend/src/app/globals.css`)

| Token | Hex | Tailwind class | Contrast on cream | Role |
|---|---|---|---|---|
| Cream | `#FFF8EC` | `bg-cream`/`text-cream` | — | Page background / primary surface (warm cream restored from `#F7FAF7`) |
| Sand | `#F3E9D2` | `bg-sand` | — | Card surfaces / elevated |
| Deep Teal | `#0B3B3C` | `text-deep-teal`/`bg-deep-teal` | 11.67:1 AAA | Primary text/nav/headings |
| Muted Teal | `#1E4A48` | `text-muted-teal`/`bg-muted-teal` | ~9.4:1 AAA | Secondary text/captions/metadata |
| Tangerine | `#C7421D` | `text-tangerine`/`bg-tangerine` | 4.71:1 AA (cream on tangerine) | CTAs/primary actions/highlights |
| Leaf | `#6BBF59` | `text-leaf`/`bg-leaf` | — | Safe/pass indicators |
| Honey Yellow | `#F2B134` | `text-honey-yellow`/`bg-honey-yellow` | — | Moderate/caution indicators |

**Rules:** no raw hex in components; never `text-tangerine` on `bg-deep-teal` (2.5:1 fail) — use `text-honey-yellow`; `::selection` uses `color-mix(in srgb, var(--color-tangerine) 18%, transparent)`; `caret-color: var(--color-tangerine)`.

### 12.2 Typography

- All roles use **Inter** (fallback `-apple-system, BlinkMacSystemFont, sans-serif`): `font-display` (28–40 px, 700), `font-body` (15–16 px, 400), `font-label` (12–16 px, 600).
- Minimum adjacent heading step 1.25×; global `text-wrap: pretty`; min body size 13 px (metadata), 15 px preferred.

### 12.3 Radius & Spacing

- `--radius-inner` 16 px (`rounded-inner`), `--radius-row` 18 px (`rounded-row`), `--radius-card` 28 px (`rounded-card`), `--radius-full` 9999 px.
- 4 px base spacing; section gap `gap-6`; card padding `p-6` mobile / `p-8` desktop.

### 12.4 Motion

- Exponential ease-out `cubic-bezier(0.16, 1, 0.3, 1)`.
- `.spring-transition` 200 ms; `.apple-button` 150 ms, `:active` scale 0.97; `.animate-spring-in` 220 ms slide-up/fade (`slideIn` keyframes).
- `@media (prefers-reduced-motion: reduce)` zeroes animation/transition durations & scroll-behavior globally (`0.01ms !important`).
- Apple HIG springs referenced in specs: critically damped (`damping: 1.0`, `response: 0.3–0.4 s`); bounce (~0.8) only for momentum gestures.
- Touch targets ≥44 px; focus rings `focus-visible:ring-2 focus-visible:ring-tangerine`.

### 12.5 Component Patterns & Layout

- Cards: never nest cards; exception documented — Results allergen detail panel uses `bg-cream border` inside `bg-sand`.
- Buttons: primary `bg-tangerine text-cream rounded-full font-label font-semibold min-h-[48px] px-7`; secondary `bg-cream border border-[rgba(11,59,60,0.2)] text-deep-teal rounded-full font-label font-semibold min-h-[44px] px-6`.
- Status: safe `bg-leaf/20 border border-leaf text-deep-teal`; caution `bg-honey-yellow/20 text-deep-teal`; alert `bg-tangerine/15 text-tangerine`.
- No emojis; inline SVG icons; only pulsing element is SSE progress dot.
- Surface: page `bg-cream`; cards `bg-sand`; inner well `bg-cream border border-[rgba(11,59,60,0.08)]`.
- Breakpoints: mobile `<768px` (primary 375 px), desktop `≥1024px` two-column; no persistent nav rail; single-screen flow with contextual back; auth/history use slide-up drawers.
- Accessibility floor: WCAG 2.2 AA contrast, reduced motion, ≥44 px targets, focus rings, focus-trapped keyboard modals with Escape, brand caret/selection, risk never conveyed by colour alone (dot shape + text label).

### 12.6 UI Loop & QA Artifacts

- `docs/ui-loop/` contains iteration screenshots and `differences.md` for `home-scanner-auth` (iter-0, iter-1) and `results-history-profile`; `docs/qa/` contains batch 1–3, info-pages, palette screenshots.
- `stitch_nutriscan_design_system/nutriscan_design_system.md` is the Stitch design reference.
- `scripts/ui-loop/capture.mjs` (19.7 KB) captures screenshots for visual comparison.

---

## 13. Data Pipeline & Curation Tooling

### 13.1 `data/` Files

| File | Purpose |
|---|---|
| `download_extract.py` | Stage 1: downloads raw Open Food Facts Parquet extract from Hugging Face (`openfoodfacts/product-database`, `food.parquet`) via DuckDB; grabs first 100K raw rows with no filter for speed. |
| `off_extract.parquet` | Cached extract (~11.5 MB, gitignored via `data/*.parquet`). |
| `ingest_off.py` | Ingestion pipeline. Maps OFF columns: barcode `code`; English ingredient text from `ingredients_text` struct (`en` preferred, else `main`/first non-empty), HTML tags stripped; country filter `countries_tags` (default `en:india`); allergens mapped to Major 9 when unambiguous; `animal_derived` from `ingredients_analysis_tags` (`en:non-vegan`/`en:non-vegetarian` or known animal source; `en:vegan` → False; else NULL); `sugar_related` from sugar taxonomy tags (`en:sugar`, `en:added-sugar`, … else NULL); `tier` strictly NULL (manual curation only per PRD A3/A4). Sampling: `--limit` default 5000, `--country ""` disables filter; writes 30-product `data/test_set.csv` (seed 42) for F2/F3 OCR evaluation. |
| `test_set.csv` | 30-product ground-truth benchmark set for OCR recall. |
| `bulk_curate.py` | Pattern-based bulk tier assignment (High/Moderate/Low/Safe) over uncurated ingredients; dry-run default, `--commit` writes to Supabase, `--reset` resets all tiers first. |
| `gemini_curate.py` | Batch-curates remaining Unreviewed (`tier IS NULL`) ingredients via Gemini (models list `gemini-3.1-flash-lite-preview`, `gemini-3-flash-preview`, `gemini-2.5-flash`) and persists each classified tier to Supabase for deterministic reuse. Usage `python -m data.gemini_curate --limit 200 [--commit]`; batch size 40, 5 s delay, Retry-After backoff per commit history; incremental batch saves/retries. |
| `DATA_LICENSE.md` | Open Food Facts attribution: ODbL v1.0 + DbCL v1.0; required credit line. |

### 13.2 Scripts (`scripts/`)

- GSD validation helpers (PowerShell + Bash pairs): `validate-agents`, `validate-all`, `validate-encoding`, `validate-skills`, `validate-templates`, `validate-workflows`.
- `setup_wizard.sh` (13.5 KB) interactive env setup; `setup_search.sh/.ps1`, `search_repo.sh/.ps1` for repo search tooling.
- `ui-loop/capture.mjs` screenshot capture for the UI loop.

### 13.3 Additional Docs

- `docs/prd.md` (PRD §1–12), `docs/spec.md` (MVP spec, implementation decisions, testing seams, out-of-scope).
- `docs/adr/0001–0006` (summaries below).
- `docs/CODING_STANDARDS.md` — domain invariants/singletons, matcher rules, verification protocol.
- `docs/runbook.md` — GSD operational procedures (status checks, wave validation/rollback, 3-strike debugging, verification commands, state recovery, search commands, common issues, checklists).
- `docs/model-selection-playbook.md`, `docs/token-optimization-guide.md` — process guidance.
- `docs/agents/issue-tracker.md`, `triage-labels.md`, `domain.md` — project agent conventions.
- `docs/superpowers/specs/2026-11-21-frontend-auth-design.md` — Phase 3 auth design.
- `docs/superpowers/plans/`: frontend-auth, batch-4a results UI, batch-4b results states, batch-5 history drawer, batch-6 profile drawer, info-pages, ingredient-citation-source-link (ARCHIVED/DEFERRED), scoring-v2.
- `docs/qa/` screenshots and `docs/ui-loop/` visual loop outputs.

### 13.4 ADR Summaries

| ADR | Date | Decision |
|---|---|---|
| **0001 Architecture & Deterministic Scoring Engine** | 2026-10-22 | Stack: Next.js TS frontend, FastAPI async backend, Gemini for OCR/explanations, Supabase Postgres/auth. Score strictly deterministic; Low −2, Moderate −8, High −20, Unknown 0; allergen cap 40; diabetic tier bump; vegan +15. LLM never assigns scores/tiers. Images processed in memory/discarded. |
| **0002 Allergy Cap & Safety Heuristics** | 2026-10-22 | Non-inflating cap `min(40, max(0, 100 − penalties))`. Precautionary statements trigger alerts + cap with "Traces / Shared Facility" badge. Incomplete Analysis at ≥30% unknown. Recursive nested ingredient scoring. |
| **0003 Vision Extraction Seam & Local Patch Re-Scoring** | 2026-10-22 | Gemini returns structured JSON `{raw_text, extracted_ingredients:[{raw_name, sub_ingredients}]}`. Patch re-score synchronous in-process; Gemini only on demand for uncached flagged explanations. FDA Major 9 allergens. |
| **0004 Startup In-Memory KB Cache & Uncurated Tier Policy** | 2026-10-30 | KB loaded from Supabase into memory at startup (lifespan); matching <1 ms; fallback to local seed data offline. `tier == NULL` → Uncurated 0 penalty "Unreviewed" badge, counts toward 30% incomplete. OCR recall benchmark on `test_set.csv` before live uploads. Mentions 5,405 canonical ingredients / 7,914 aliases, ~5–10 MB RAM. |
| **0005 Two-Stage Matcher & OCR Recall Evaluation** | 2026-10-30 | Stage 1 exact O(1) lookup; Stage 2 longest-first `\b<alias>\b` regex to avoid substring collisions. Ground truth from `parse_ingredient_hierarchy` over `test_set.csv`. Admin refresh `POST /api/admin/reload-knowledge-base`. |
| **0006 Nutritionist Curation Portal & Audit Pipeline** | 2026-10-30 | Curation API (`GET /queue`, `PUT /{id}`) guarded by `X-Admin-Key` (`ADMIN_API_KEY`); `/curator` UI with 1-click tiers; append-only `ingredient_curation_audit`; `scan_frequency` tracking; in-memory hot reload; notes required for re-curation; spec mentions 503 fault isolation and category prioritization. |

### 13.5 Coding Standards & Invariants (`docs/CODING_STANDARDS.md`)

- Use `default_knowledge_base` singleton everywhere (never instantiate isolated `KnowledgeBase()` in routes).
- LLM never computes/modifies scores or tiers.
- Uncurated tier is 0-penalty `UNCURATED`, "Unreviewed" badge, counts to `incomplete_analysis`.
- Re-curating an already-curated tier requires non-empty `notes`.
- Zero-storage image bytes discarded immediately; never write to disk/object storage.
- Frontend API calls must import `API_BASE_URL` from `@/app/config`; no hardcoded `localhost:8000` literals.
- Matcher must implement two-stage exact + longest-first word-boundary; substring collisions forbidden.
- Verification: `pytest` 100% pass and `npm run build` clean before landing on master.

---

## 14. Configuration, Environment & Deployment

### 14.1 Environment Variables

**Backend (`render.yaml`, `.env.example`, code):**

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_KEY` | Service-role key (KB reload, persistence, curation sync, auth admin) |
| `SUPABASE_ANON_KEY` | Fallback key for KB/repositories |
| `SUPABASE_JWT_SECRET` | Optional; HS256 verification for legacy projects/dev tokens (falls back to dev constant if unset). Asymmetric ES256/RS256 tokens are verified automatically via `{SUPABASE_URL}/auth/v1/.well-known/jwks.json` |
| `GEMINI_API_KEY` | Gemini REST API key (mock/fallback behavior if unset or `test-key`) |
| `ADMIN_API_KEY` | Curator token (`X-Admin-Key`); default `dev-curator-secret` in code |
| `SCORING_VERSION` | `v1` default; `v2`/`v3` opt-in (invalid → v1 warning). `.env.example` warns not to enable v2 in shared/deployed env until copy updated |
| `PYTHONPATH` | Set to repo root for `backend.app.*` imports when running locally |
| `PORT` | Used by Docker/Render start command (8000 default in Dockerfile) |

**Frontend (`frontend/.env.local.example`):**

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase URL (placeholder fallback for builds) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
| `NEXT_PUBLIC_API_URL` | Backend base; default `http://localhost:8000` |
| `NEXT_PUBLIC_SITE_URL` | Metadata base; default `https://nutriscan.app` |

> `.env` exists in repo but is gitignored; its secret values are intentionally not reproduced here.

### 14.2 Local Commands (README / AGENTS)

```powershell
# Backend API (repo root)
$env:PYTHONPATH="."
& "backend\.venv\Scripts\uvicorn.exe" backend.app.main:app --port 8000 --reload

# Backend tests
& "backend\.venv\Scripts\pytest.exe"            # pytest.ini: pythonpath ., testpaths backend/tests, -m "not live"

# Live tests (opt-in)
& "backend\.venv\Scripts\pytest.exe" -m live

# Frontend
cd frontend
npm install
npm run dev        # http://localhost:3000
npm run build      # Next.js 16 + Turbopack
npm run lint
npm run test:e2e   # Playwright (chromium, starts dev server unless BASE_URL set)
```

- `pytest.ini`: `pythonpath = .`, `testpaths = backend/tests`, `addopts = -m "not live"`, marker `live` for tests touching live Supabase/external APIs.
- Health check: `GET http://localhost:8000/health`.
- Git binary on Windows: `C:\Program Files\Git\bin\git.exe`.

### 14.3 Deployment

- **Render (`render.yaml`):** web service `nutriscan-api`, python runtime, free plan; build `pip install -r backend/requirements.txt`; start `uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`; health check `/health`; Python 3.13.5; env vars synced manually (Supabase URL/service/anon/JWT, Gemini key).
- **Docker (`backend/Dockerfile`):** `python:3.13-slim`, workdir `/app`, installs requirements, copies backend, exposes 8000, uvicorn on `$PORT`.
- **CI (`.github/workflows/ci.yml`):** triggers on push/PR to `master`/`main`. Jobs:
  - `backend-tests`: Ubuntu, Python 3.13 with pip cache, install requirements, run `pytest -v`.
  - `frontend-build`: Ubuntu, Node 20 with npm cache (frontend/package-lock.json), `npm ci`, `npm run build`.
- **Dependabot:** `.github/dependabot.yml`; `.github/hooks/impeccable.json` hook config.
- Backend requirements: `fastapi>=0.115.0`, `uvicorn[standard]>=0.32.0`, `pydantic>=2.10.0`, `httpx>=0.28.0`, `supabase>=2.10.0`, `PyJWT>=2.10.0`, `cryptography>=42.0.0` (ES256/RS256 JWKS verification), `python-multipart>=0.0.18`, `anyio>=4.0.0`, `pytest>=8.0.0`.
- `.env` note: the live Supabase project uses asymmetric (ES256) signing keys, so `SUPABASE_JWT_SECRET` is not required; `SUPABASE_URL` must be set for JWKS verification.

---

## 15. Testing & QA

### 15.1 Backend Pytest Suite

- **22 test files, 157 test functions** (counted statically via `def test_`/`async def test_`); latest run: **228 passed, 1 deselected** (`-m "not live"`). Historical docs/README quote "22 comprehensive tests" and `STATE.md` quotes 51 — both outdated; the suite has grown substantially.
- **`conftest.py` hermetic isolation (autouse for non-live tests):**
  - sets `SCORING_VERSION=v1`
  - resets `default_knowledge_base` to seed data; stubs `reload`; forbids `supabase.create_client`; forces repository `_get_client()` → `None` (in-memory fallback)
  - strips `GEMINI_API_KEY`; monkeypatches Gemini network methods (`extract_ingredients`, `extract_from_text`, `classify_ingredient`, `classify_ingredients_batch`, `explain_ingredient`, `explain_product`) to raise `AssertionError` if called unmocked
  - dependency-overrides `get_current_user`/`get_optional_user` to test user `00000000-0000-0000-0000-000000000001` (`test@nutriscan.local`)
  - resets scan store, profile store/repo fallback, scan repo caches before/after each test
- **Files & test counts:**
  - `test_allergen_canonicalization.py` 23
  - `test_allergy_selection.py` 4
  - `test_auth.py` 6
  - `test_auth_jwks.py` 8 (ES256 via mocked JWKS, expired token, future-`iat` within leeway, JWKS connection error → 503, wrong key, missing `SUPABASE_URL`, HS256 fallback, unsupported algorithm)
  - `test_avoid_list.py` 13 (normalization/dedupe, KB alias/E-number match, word-boundary non-match, flag-only default, strict cap on/off, allergy precedence, guest stream params, rescore strict toggle, profile round-trip, repository persistence, signed-in saved-profile stream)
  - `test_background_frequency_tracking.py` 1
  - `test_barcode.py` 7
  - `test_compare.py` 6
  - `test_curation_api.py` 3
  - `test_curation_schema.py` 3
  - `test_history.py` 1
  - `test_ingestion_pipeline.py` 7
  - `test_ingredient_edit_and_undo.py` 4
  - `test_knowledge_base_sync.py` 3
  - `test_profile_allergen_normalization.py` 13
  - `test_profile_and_personalization.py` 4
  - `test_scan_pipeline.py` 7
  - `test_scoring_and_matcher.py` 14
  - `test_scoring_v2.py` 13
  - `test_scoring_v3_and_harmless.py` 7
  - `test_two_stage_matcher.py` 5
  - `test_uncurated_scoring.py` 3
- **OCR recall harness:** `backend/tests/eval_ocr_recall.py` — normalizes tokens, flattens hierarchy tokens, computes recall of Gemini structured output vs ground truth from `data/test_set.csv`; target ≥90%.

### 15.2 Playwright E2E (`frontend/tests/e2e/`)

- `playwright.config.ts`: testDir `./tests/e2e`, fully parallel, retries 2 in CI, 1 worker in CI, list reporter, baseURL `BASE_URL || http://localhost:3000`, trace on first retry, screenshot only on failure, chromium Desktop Chrome, auto-starts `npm run dev` unless `BASE_URL` set.
- `scan-flow.spec.ts`: mocks `/health`, `POST /api/scans`, SSE stream (v2 result score 90 with sugar/palm oil); uploads tiny PNG; asserts score 90 and ingredient names visible.
- `info-pages.spec.ts`: routes `/`, `/how-it-works`, `/terms`; checks no console errors and no horizontal overflow at 375×812 and 1440×900.
- `scoring-v2.spec.ts`: `/dev-preview?state=results_scoring_v2` asserts v2 range line, `Not for your profile`, `Not vegan`, and `Capped at 40` (v1 state).
- `avoid-list.spec.ts`: guest flow — builds an avoid list with presets, verifies persistence in `localStorage`, confirms `avoid_ingredients`/`avoid_strict` are sent to the SSE stream, and checks amber `On avoid list` flags/avoid alert render.
- `profile-drawer.spec.ts`: seeds a mocked signed-in session cookie, mocks `GET /api/profile`, opens the Profile drawer, asserts loaded profile details/avoid term stay visible and that the profile GET count does not keep increasing (regression guard for the loading↔content flicker loop).

### 15.3 QA Artifacts

- `docs/qa/batch-1-3/` home/auth screenshots; `docs/qa/info-pages/`; `docs/qa/palette/`.
- `docs/ui-loop/*` visual iteration comparisons.
- Project verification policy: API endpoint → curl/HTTP response; UI change → screenshot; build → command output; test → runner output; config → verification command; never accept "looks correct".

---

## 16. Engineering Process, Docs & Agent Tooling

### 16.1 GSD Methodology (`PROJECT_RULES.md`, `GSD-STYLE.md`, `.gsd/`)

- Core protocol: **SPEC → PLAN → EXECUTE → VERIFY → COMMIT**; planning lock until `.gsd/SPEC.md` is `FINALIZED`; one task = one commit (`type(scope): description`).
- Proof requirements per change type; search-first discipline; delegation to subagents with paths not contents; wave execution; state snapshots; model independence; shell discipline (one command per invocation; PowerShell 5.1-safe).
- `.gsd/`:
  - `SPEC.md` (FINALIZED 2026-11-03): remaining MVP work — auth, persistent history/profile, RLS, frontend auth, DB schema completion; non-goals list.
  - `ROADMAP.md`: Phase 1 DB Schema + RLS ✅; Phase 2 Backend Auth + Repos ✅; Phase 3 Frontend Auth marked not started (outdated — frontend auth is implemented in code); Phase 4 hardening not started in file.
  - `ARCHITECTURE.md`: brownfield map dated 2026-11-03 (some paths like `domain/curation.py`, `components/Scanner.tsx` are outdated relative to current code).
  - `STATE.md`: last updated 2026-11-03; claims 51 tests baseline.
  - `DECISIONS.md`: ADR-GSD-001 JWT via PyJWT + HS256 (note: says `python-jose` in text, actual dependency is `PyJWT`); ADR-GSD-002 repository pattern with fallbacks; ADR-GSD-003 in-memory scan store for image bytes; plus stored choices (`user_id` = JWT `sub`, `scan_explanations` table, auth dependency override in conftest).
  - Phase plans/summaries/verifications in `.gsd/phases/{1,2,3}/`, templates in `.gsd/templates/`, examples.
- `adapters/CLAUDE.md`, `GEMINI.md`, `GPT_OSS.md`: optional model-specific enhancements; canonical rules in `PROJECT_RULES.md`.
- `model_capabilities.yaml`: optional capability registry (thinking_mode, long_context, tools, speed_tier); guidance only.

### 16.2 Project-Scoped ECC Toolbox (`AGENTS.md`)

- ECC (Everything Claude Code) 2.2.3 installed at project scope, not globally.
- **Claude Code:** `.claude/skills/` (139), `.claude/agents/` (72), `.claude/commands/` (99), `.claude/rules/ecc/`; hooks intentionally off. Re-apply/update: `npx ecc-universal@2.2.3 install --target claude-project --profile developer --no-hooks`.
- **OpenCode:** `.opencode/opencode.json` (26 agents, 26 commands), `.opencode/instructions/INSTRUCTIONS.md`, `.opencode/commands/`; points `skills` at `.claude/skills` so both harnesses share one skill tree. ECC v1 plugin payload removed because OpenCode 2.3.2 rejects it, so ECC hooks/custom tools unavailable.
- **Entry points:** `/plan`, `/tdd`, `/code-review`, `/verify`, `/build-fix`, `/refactor-clean`, `/e2e`, `/security`; skills load on demand by ID.
- **Removal:** deleting `.claude/` and `.opencode/` restores previous state.
- OpenCode instructions (`INSTRUCTIONS.md`) restate security checklist, immutability, file organization (200–400 lines typical, 800 max), error handling, input validation (zod), testing ≥80% coverage + TDD workflow, conventional commits, agent orchestration table, model selection guidance, API response/hooks/repository patterns, manual post-edit formatting/typecheck because hooks are unavailable.

### 16.3 Project Agent Conventions (`AGENTS.md`)

- Issue tracker: GitHub Issues via `gh` CLI (`docs/agents/issue-tracker.md`).
- Triage labels: canonical 5-role vocabulary (`docs/agents/triage-labels.md`).
- Domain docs: single context `GLOSSARY.md` + `docs/adr/` (`docs/agents/domain.md`).
- Coding standards per `docs/CODING_STANDARDS.md`; migrations in `supabase/migrations/` must match domain Pydantic models.
- Frontend `AGENTS.md`: Next.js 16 breaking changes; read `node_modules/next/dist/docs/` before writing code.
- Verification commands listed for backend pytest, frontend build, Windows git path.

---

## 17. Complete Repository Map

```
NutriScan/
├── README.md                     Project overview, tenets, structure, getting started, notice
├── PROJECT_SUMMARY.md            (this project's summary — added)
├── PROJECT_DETAILS.md            (this exhaustive reference — added)
├── PRODUCT.md                    Product schema: users, purpose, positioning, capabilities, principles
├── DESIGN.md                     Design system ground truth (colors, type, radius, motion, components, a11y)
├── GLOSSARY.md                   Domain terminology & constants
├── PROJECT_RULES.md              GSD canonical rules
├── GSD-STYLE.md                  GSD style guide
├── DATA_LICENSE.md               Open Food Facts ODbL/DbCL attribution
├── model_capabilities.yaml       Optional model capability registry
├── pytest.ini                    pytest config (pythonpath ., testpaths, -m "not live")
├── render.yaml                   Render backend service blueprint
├── .env.example                  Backend env template
├── .gitignore                    Ignores .env, caches, venv, node_modules, .next, parquet, GSD journals, playwright artifacts
├── AGENTS.md                     Project agent guidelines (skills, verification)
├── adapters/                     CLAUDE.md, GEMINI.md, GPT_OSS.md
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── app/
│   │   ├── __init__.py, main.py, auth.py
│   │   ├── api/ (__init__.py, auth.py, compare.py, curation.py, profile.py, scans.py)
│   │   ├── domain/ (__init__.py, allergens.py, avoid_list.py, knowledge_base.py, models.py, parser.py, scoring.py)
│   │   ├── repositories/ (__init__.py, profile_repository.py, scan_repository.py)
│   │   └── services/ (__init__.py, gemini.py, open_food_facts.py, pipeline.py, profile_store.py, scan_store.py)
│   └── tests/ (conftest.py, eval_ocr_recall.py, 22 test_*.py)
├── frontend/
│   ├── package.json, package-lock.json, next.config.ts, tsconfig.json, eslint.config.mjs
│   ├── playwright.config.ts, .env.local.example, .gitignore, README.md, AGENTS.md
│   ├── public/ (icons, manifest — served assets)
│   ├── rive/label-scan/ (Rive asset workspace w/ CLAUDE.md, AGENTS.md)
│   ├── tests/e2e/ (avoid-list.spec.ts, info-pages.spec.ts, profile-drawer.spec.ts, scan-flow.spec.ts, scoring-v2.spec.ts)
│   └── src/
│       ├── lib/ (apiFetch.ts, supabase.ts)
│       └── app/
│           ├── avoidList.ts, config.ts, globals.css, layout.tsx, page.tsx, types.ts, useScanStream.ts
│           ├── not-found.tsx, opengraph-image.tsx, favicon.ico
│           ├── components/ (Header, ScannerCard, AllergySelector, AvoidListSelector, LandingShowcase, ResultsView,
│           │               ScorePanel, TierLegend, IngredientList, IngredientRow, ProfileDrawer,
│           │               HistoryDrawer, HistoryRow, AuthSheet, CompareView, InfoPageShell,
│           │               SiteFooter, ui/{Alert,Button,Chip,ConfirmDialog,DrawerSheet,Panel,
│           │               Skeleton,Switch,Toast,index})
│           ├── providers/AuthProvider.tsx
│           ├── curator/page.tsx
│           ├── how-it-works/page.tsx
│           ├── terms/page.tsx
│           └── dev-preview/ (page.tsx, fixtures.ts, sections/{ResultsSectionsA,ResultsSectionsB,
│                             HistoryProfileSections,ScannerAuthSections}.tsx)
├── supabase/migrations/ (001_ingredients.sql, 002_curation.sql, 003_auth_and_history.sql, 004_avoid_list.sql)
├── data/ (download_extract.py, ingest_off.py, bulk_curate.py, gemini_curate.py, test_set.csv, off_extract.parquet)
├── docs/
│   ├── prd.md, spec.md, CODING_STANDARDS.md, runbook.md
│   ├── model-selection-playbook.md, token-optimization-guide.md
│   ├── adr/0001–0006
│   ├── agents/{issue-tracker,triage-labels,domain}.md
│   ├── superpowers/{specs,plans}/*.md
│   ├── qa/* screenshots
│   └── ui-loop/* screenshots + differences.md
├── scripts/ (setup_wizard.sh, search_repo.*, setup_search.*, validate-*.* powershell/bash, ui-loop/capture.mjs)
├── stitch_nutriscan_design_system/ (nutriscan_design_system.md + Stitch HTML screens)
├── .gsd/ (SPEC, ROADMAP, ARCHITECTURE, STATE, DECISIONS, JOURNAL, TODO, phases/, templates/, examples/)
├── .github/ (workflows/ci.yml, dependabot.yml, hooks/impeccable.json)
├── .claude/                      ECC project-scope Claude Code toolbox
├── .opencode/                    ECC OpenCode config/instructions/commands
├── .agent/, .agents/, .gemini/, .impeccable/   Agent/process configs
└── .scratch/                     Local scratch workspace
```

---

## 18. Git History & Current Working Tree

- **Branch:** `master`
- **Latest commits (most recent first):**
  1. `9d2c164` fix: tolerate clock skew and JWKS outages in auth verification
  2. `b5114cf` fix: stop profile drawer from looping between loading and content
  3. `a092dca` fix: verify Supabase ES256 access tokens via project JWKS
  4. `6b1c74a` feat: add personal avoid list with guest and profile sync
  5. `f4e2adf` perf: reduce camera-to-score latency with smaller image payloads, faster Gemini timeouts, and zero-DB stream profile
  6. `755812d` perf: instant optimistic allergy rescoring and skip redundant Supabase lookups
  7. `e1c3252` perf: batch ingredient explanations, skip LLM for harmless items, and preload KB in background
  8. `d15597a` fix: prevent stale Supabase Low rows from overriding Harmless whole-food seeds
  9. `138eda5` fix: enforce v3 allergy cap on selection, preserve percentage ingredient names, and classify whole foods as harmless
  10. `42eb9c1` feat: add barcode fallback, side-by-side comparison, and pre/post-scan allergy selection
  11. `802a6cc` feat(auth): auto-confirm unconfirmed accounts on sign-in and clean up ScorePanel classes
  12. `5162b63` fix(ui): size v3 percentage score inside gauge arc
  13. `2afa9f4` feat(scoring): use normalized safety percentage in v3 scoring and ScorePanel
  14. `44a9713` feat(auth): add auto-confirm signup endpoint to bypass email verification
  15. `dd44394` feat: add Harmless 0-penalty tier, v3 scoring, landing showcase, and cold-start hint
  16. `70c75a1` feat: add Harmless 0-penalty tier, v3 scoring, and landing showcase
  17. `2ebc134` fix(scanner): drive step-progress icons and transitions from live stage
  18. `07d0f3e` perf(stream): add X-Accel-Buffering, cap Stage 3b timeout, parallelize Stage 5
  19. `18a1f85` style(ui): apply unslop polish pass across tokens, type, and tier tallies
  20. `3f74ccc` fix(review): harden Gemini HTTP pool, batch DB upsert, resize guard, and RLS policies
  21. `593ba38` test(e2e): add Playwright E2E suite for info pages, scan flow, and scoring v2
  22. `d9bf90f` fix(frontend): resolve all ESLint errors and unused-var warnings
  23. `833223f` feat(allergens): canonicalize allergen tags across profile and scoring
  24. `e856ec9` docs(ui): update ProfileDrawer and /how-it-works copy for scoring v2
  25. `7536221` perf(scan): disable OCR thinking, batch Stage 3b, resize images, warm /health
  26. `ee40877` test(hermetic): isolate backend tests from live Supabase and Gemini
  27. `a2480e0` docs(scoring): add v2 deployment guard until v1 UI copy is updated
  28. `e487ebc` feat(scoring): add opt-in scoring v2 behind SCORING_VERSION flag
  29. `5267cc0` ui(ingredients): remove Edit name and Remove buttons from expanded row
  30. `f3d117e` fix(frontend): normalize NEXT_PUBLIC_SITE_URL scheme in metadataBase
  31. `01b8c27` feat(scanner): open live camera viewfinder on Take Photo click
  32. `889671e` chore(deploy): add backend/requirements.txt, render.yaml, and backend/Dockerfile
  33. `c7554c6`, `a6322fa`, `405d117`, `fdcef60` curation/data hardening + archive citation plan
  34. `3410321` style(tokens): restore warm Cream (#FFF8EC) while keeping accessible Tangerine (#C7421D)
  35. `440bc46` feat(frontend): add /how-it-works, /terms, InfoPageShell, and SiteFooter
  36. `8577f62` chore(data): tune gemini_curate batch size (40), 5s delay, Retry-After backoff
  37. `c740295` style(ui-loop): results-history-profile iteration 1
  38. `fa5835b` chore(foundations): unlock app-icons, dependency-scanning, no-giant-files, readme-runs, clean AuthSheet
  39. `397a3d7` style(impeccable): polish pass — DESIGN.md, foundations, bounce-easing, text-wrap, metadata
  40. `a5fc6b4` style(ui-loop): home-scanner-auth iteration 1
  41. `5237fd5` feat: add Gemini ingredient classification, full explanations, and bulk curation
- **Working tree at inspection:** modified `backend/app/api/auth.py` (pre-existing, untouched); untracked `.claude/`, `.opencode/`, `PROJECT_SUMMARY.md`, `PROJECT_DETAILS.md`, `docs/qa/info-pages/`, `docs/qa/palette/`, `docs/ui-loop/results-history-profile/`.

---

## 19. Known Gaps, Limitations & Deferred Work

### Product / Feature Gaps

- **Per-ingredient OCR confidence (P2)** — not implemented.
- **Healthier alternative suggestions (P4)** — not implemented.
- **Multi-language labels** — out of scope MVP.
- **Guest scanning** — PRD requires login; current backend accepts optional users for uploads/streams (history/profile require auth); frontend gates scan via auth sheet at action time.
- **Account deletion / contact** — no self-serve endpoint; `/terms` has placeholder.
- **Ingredient citation "Source" link** — deferred: live Supabase had 26,413 rows and 0 citations; `ingredient_curation_audit` migration not applied live; `citation_url` not on `ingredients`/models.
- **Curation queue prioritization by additive category** (ADR 0006) — current sort is `(scan_frequency, -len(canonical_name))`; no category field.
- **503 fault isolation on curation** (ADR 0006) — current code silently succeeds locally if Supabase write fails.
- **Phase 3/4 GSD docs outdated** — `.gsd/ROADMAP.md`, `STATE.md`, `ARCHITECTURE.md` still describe pre-auth state and stale component paths/test counts.
- **Historical docs counts** - README "22 tests" and `.gsd` "51 tests" outdated vs 157 current test functions / 228 passing tests.
- **Live Supabase migrations** — `004_avoid_list.sql` must be applied to the live Supabase project for profile avoid-list sync to persist (repository falls back to in-memory otherwise / missing columns would surface as DB errors). `002_curation.sql` was previously noted as unapplied live.
- **Cocoa Butter `animal_derived` data error** — corrected in the seed and the canonical live row `ing-cocoa-butter-a50404` (`true` → `false`); Cocoa Butter is plant-derived. Dozens of other auto-generated compound rows containing the substring "cocoa butter" still carry `animal_derived=true` and need curation review (mixed milk/egg/whey rows may be legitimately animal-derived).
- **Presentation decks in `Downloads/`** — `NutriScan_Mini_Project_Review-I.pptx` and `NutriScan_Mini_Project_First_Review.pptx` were updated on the Implementation slide to separate v1 fixed penalties from v3 position-weighted scoring (including the Sugar `8 × 1.25 = 10` example) and remove the stale "scoring v2 behind a flag" claim.

### Technical / Security Observations

- **CORS** allows all origins (`*`) with credentials.
- **Dev fallback secrets:** `DEFAULT_DEV_JWT_SECRET` and `ADMIN_API_KEY` fallback `"dev-curator-secret"` exist in code; must be overridden by env in production.
- **JWT audience verification disabled** (`verify_aud: False`).
- **JWKS configuration** — asymmetric token verification requires `SUPABASE_URL`; without it ES256/RS256 tokens fail with 401. `SUPABASE_JWT_SECRET` is only needed for legacy HS256 projects/dev tokens. JWT verification tolerates 60 s clock skew; JWKS reachability failures return 503 (not 401).
- **`POST /api/admin/reload-knowledge-base`** has no admin authentication.
- **Gemini API key / service key** loaded from `.env` at import time; ensure `.env` never committed (gitignored).
- **Silent error swallowing** in `reload()`, `persist_ingredients_to_supabase`, curation remote sync, and repository persistence (logged via `logger.warning` in repositories; swallowed in KB).
- **`scan_frequency` increments are in-memory only** (not written back to Supabase by pipeline).
- **Avoid matches persistence** — `result.avoid_matches` is computed at scan/rescore time and per-item `On avoid list` flags are persisted with `scan_items.flags`, but reopened scans reconstruct `avoid_matches` only from computed result (repository has no separate avoid_matches persistence); the avoid alert UI can still derive matches from item flags. Guest avoid lists are device-local (`localStorage`, key `nutriscan_avoid_list_v1`).
- **Rate limiting** — not implemented on endpoints (security checklist calls for it).
- **v3 reopened-scan reconstruction** — `get_scan` only recognizes `v2`; stored v3 scans reopen with v1 metadata unless `SCORING_VERSION` handling is extended.
- **.env.example** does not mention `SCORING_VERSION=v3` or `ADMIN_API_KEY`.
- **Stale archive note** in `frontend/src/app/components`: plans mention components that no longer exist; docs/ADR 0004 counts may differ from live DB.

### Deferred / Future Ideas

- Score tuning against test set (A9); citation pipeline once populated; richer category-based curation prioritization; Lighthouse audit automation; account deletion flow; expanded E2E coverage for auth/history/compare (guest avoid-list and profile-drawer regressions are covered); applying migration 004 in live Supabase; persisting/reconstructing `avoid_matches` for reopened scans.

---

## 20. Reference Index

| Document / Path | What It Covers |
|---|---|
| `README.md` | Overview, architectural tenets, structure, getting started |
| `PRODUCT.md` | Product schema, users, positioning, principles |
| `DESIGN.md` | Design tokens, typography, spacing, motion, components, a11y |
| `GLOSSARY.md` | Domain vocabulary |
| `docs/prd.md` | Full PRD: assumptions, requirements, scoring, UX, architecture, risks, metrics, milestones |
| `docs/spec.md` | MVP technical spec, user stories, decisions, testing seams, out-of-scope |
| `docs/adr/0001–0006` | Architectural decisions |
| `docs/CODING_STANDARDS.md` | Domain invariants & verification |
| `docs/runbook.md` | GSD operational procedures |
| `docs/agents/*.md` | Issue tracker, triage labels, domain docs conventions |
| `docs/superpowers/**` | Auth design spec, implementation plans (incl. archived citation plan) |
| `docs/qa/**`, `docs/ui-loop/**` | Visual QA screenshots and visual-loop diffs |
| `stitch_nutriscan_design_system/` | Stitch design authority |
| `.gsd/**` | GSD spec, roadmap, architecture map, state, decisions, phases |
| `AGENTS.md`, `.opencode/instructions/INSTRUCTIONS.md` | Agent/ECC operating instructions |
| `PROJECT_RULES.md`, `GSD-STYLE.md`, `adapters/*` | Process rules & adapters |
| `DATA_LICENSE.md` | Open Food Facts attribution |
| `render.yaml`, `backend/Dockerfile`, `.github/workflows/ci.yml` | Deployment & CI |
| `pytest.ini`, `frontend/playwright.config.ts` | Test configuration |

---

*End of document. For a 1–2 page overview, see [`PROJECT_SUMMARY.md`](./PROJECT_SUMMARY.md).*
