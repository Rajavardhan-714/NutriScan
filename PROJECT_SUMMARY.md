# NutriScan — Project Summary

> For the exhaustive reference (APIs, models, scoring math, components, tests, deployment, roadmap), see [`PROJECT_DETAILS.md`](./PROJECT_DETAILS.md).

## 1. What NutriScan Is

NutriScan is a privacy-first, mobile-responsive web application that turns a photo (or barcode) of a packaged-food ingredient label into a transparent **0–100 safety score**, plain-English ingredient explanations, and personalized allergy/diabetic/vegan alerts.

- **Tagline:** "Apple HIG-inspired, privacy-first mobile web application that turns complex food labels into clear, deterministic ingredient safety scores."
- **Problem:** Ingredient labels are dense, use arcane additive codes (E-numbers, INS numbers), and hide allergens inside nested parentheses. Shoppers managing allergies, diabetes, or vegan diets must decode them under aisle time pressure.
- **Solution:** Gemini Vision OCR extracts label text into structured JSON → a deterministic parser normalizes ingredients → a curated knowledge base assigns severity tiers → a rule engine computes the score → Gemini writes plain-English explanations only. The LLM **never** calculates or changes a score.

## 2. Core Value Propositions

| Principle | Implementation |
|---|---|
| **Deterministic scoring, AI explanations** | `ScoringEngine` computes every penalty, tier bump, and cap with fixed rules. Gemini is limited to OCR, one-time classification of unreviewed ingredients (persisted to the KB), and plain-English explanations. |
| **Non-inflating allergy cap** | Any matched allergen caps the score at `min(40, max(0, 100 − penalties))` — severe additive loads still drop below 40. |
| **Personal Avoid List ("My Avoids")** | Users can flag ingredients/additives (including presets and E-numbers/aliases via the KB). Matches add an `On avoid list` flag and an amber preference alert; optional **Strict mode** caps the score at 40 (v1/v3). Allergy behavior takes precedence. Guests persist locally in `localStorage`; signed-in users sync through their profile. |
| **Zero-storage photos** | Image bytes live only in RAM during OCR and are discarded immediately (`discard_image`). Only extracted text/results are persisted. |
| **Fast, forgiving corrections** | Ingredient edit/add/remove re-scores synchronously in memory (<50 ms target) with a full undo stack. |
| **Apple HIG mobile-first UX** | Tactile 375 px–1440 px interface, SSE 5-stage progressive results, spring/expo-out motion, persistent non-medical-advice notice, WCAG 2.2 AA target. |
| **Transparency about uncertainty** | Unknown/unreviewed ingredients are flagged, and ≥30% unknown triggers an "Incomplete Analysis" advisory. |

## 3. Target Users

- Shoppers with food allergies (FDA Major 9: Milk, Eggs, Fish, Crustaceans, Tree Nuts, Peanuts, Wheat, Soybeans, Sesame)
- People avoiding specific ingredients or additives (personal avoid list, e.g. palm oil, artificial sweeteners, synthetic dyes, MSG, nitrites, added sugars)
- People monitoring sugar intake (Diabetic mode)
- Vegans/vegetarians (Vegan mode)
- Curious general shoppers
- Internal nutritionists/curators reviewing ingredient tiers

## 4. Core User Flow

1. **Home / Scanner (`/`)** — take/upload a JPG/PNG (≤10 MB), or enter/scan an 8–14 digit barcode (Open Food Facts fallback), optionally preselect allergies and a personal avoid list (My Avoids + optional strict mode).
2. **Live analysis (SSE)** — `ocr_extracted` → `ingredients_parsed` → `score_computed` → `explanation_generated` → `completed` (or `retake_prompt` if <2 ingredients / none, or `error`).
3. **Results** — score gauge, allergen alerts, avoid-list preference alert, penalty breakdown, tier legend, expandable ingredient rows with explanations, edit/remove/add ingredients with Undo, post-scan allergy/avoid toggles with instant rescore, retake/incomplete/empty states.
4. **History & Profile drawers** — Supabase-backed scan history (open, delete with undo, compare two scans) and dietary profile (Major 9 allergies, Diabetic/Vegan switches, and My Avoids + strict mode). Profile loads are stabilized so the drawer opens once and stays rendered without a loading flicker loop.
5. **Auth** — Supabase email/password via in-place `AuthSheet`; JWT forwarded on every API call. Backend verifies Supabase ES256/RS256 tokens through the project JWKS (with HS256 fallback for legacy/dev tokens), tolerates clock skew, and reports JWKS outages as 503 rather than 401.
6. **Curator portal (`/curator`)** — admin-key-gated triage queue for assigning tiers with citation and audit trail.

## 5. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16.4.6 (App Router, Turbopack, Cache Components), React 19.3.0, TypeScript 5, Tailwind CSS v4 (`@theme` tokens) |
| Backend | FastAPI (Python 3.13 in CI/Docker, 3.11+ local), Uvicorn, Pydantic v2, httpx, PyJWT + `cryptography` (JWKS ES256/RS256 verification) |
| AI / OCR | Google Gemini REST API (`gemini-3.1-flash-lite-preview`, `gemini-3-flash-preview`, `gemini-2.5-flash` with cooldown fallback) |
| Database & Auth | Supabase PostgreSQL + Auth, Row-Level Security, `@supabase/ssr` browser client, JWKS endpoint for asymmetric JWT verification |
| Streaming | Server-Sent Events (SSE), typed events |
| External data | Open Food Facts Parquet export + v2 product API |
| Testing | Pytest (22 files, 157 test functions, 228 passing + 1 live deselected, hermetic isolation + `live` marker), Playwright E2E (5 specs) |
| Deployment | Render (`render.yaml`, free plan), Docker (`backend/Dockerfile`), GitHub Actions CI |
| Process | GSD methodology, ADRs 0001–0006, DESIGN.md, GLOSSARY.md, CODING_STANDARDS.md, ECC toolbox |

## 6. Scoring Model at a Glance (v1 default; deployment uses v3)

- **Tiers & penalties:** `Harmless` = 0, `Low` = 2, `Moderate` = 8, `High` = 20, `Unreviewed` = 0, `Not in database` = 0.
- **v1 base (fixed):** `score = clamp(0, 100, 100 − Σ penalties)`.
- **v3 base (active via `.env` `SCORING_VERSION=v3`):** each known item's penalty is position-weighted: lists <4 items use `1.0`; index ratio ≤ 0.25 → `1.25`; ratio ≥ 0.75 → `0.75`; otherwise `1.0`; weighted penalty = `max(1, round(base × weight))`. Score = `round(100 × (1 − weighted_total / max_weighted))`, clamped 0–100.
- **Why Sugar shows −10 under v3:** Sugar is `Moderate` = 8 base points; an early position (top 25% of a 4+ item list) multiplies by `1.25`, so `max(1, round(8 × 1.25)) = 10` → displayed `−10`. Mid-list Sugar stays `−8`; late-list Sugar is `−6`. This is expected position weighting, not a different tier.
- **Allergy:** matching canonical allergen → alert + cap at 40 only if base > 40 (v1/v3; v2 uses a gate without a cap).
- **Personal avoid list:** matches flag the item `On avoid list` and populate `result.avoid_matches`; scores are unchanged by default. With `avoid_strict=true`, matched items also cap the score at 40 in v1/v3 (not v2). Allergy alerts/caps remain independent and take precedence in shared-item tests.
- **Diabetic:** `sugar_related` items bump `Low→Moderate`, `Moderate→High` before v3 weighting.
- **Vegan:** `animal_derived` items get `"Not vegan"` flag; +15 penalty in v1 only, flag-only in v2/v3.
- **Incomplete Analysis:** `unknown_count / total_items ≥ 30%` (excluding precautionary items).
- **Versions:** `SCORING_VERSION` accepts `v1`, `v2` (no cap/gate, range `score_min..score_max`), and `v3` (position-weighted normalized percentage score + v1-style 40 cap + Harmless tier). Code fallback when unset is `v1`; this deployment sets `v3`.
- **Cocoa Butter data correction:** Cocoa Butter is plant-derived (cocoa-bean fat). The seed now sets `animal_derived=False`, and the canonical live Supabase row `ing-cocoa-butter-a50404` was corrected `true → false`; the old value was a known data error that produced a false "Animal-derived" chip / "Not vegan" flag.

## 7. Project Status Snapshot

- **MVP + Phase 2 features implemented:** Supabase auth & RLS, persistent profiles/scans/history, barcode fallback, side-by-side comparison, curator portal, info pages (`/how-it-works`, `/terms`), Harmless tier, scoring v3 active via `SCORING_VERSION=v3` (v1/v2 selectable), batch explanations, cold-start optimization, Personal Avoid List with guest localStorage + profile sync + strict mode, ES256/RS256 JWKS auth verification, auth clock-skew/JWKS-outage resilience, Profile drawer flicker fix, E2E tests.
- **Backend tests:** 228 passed, 1 deselected (live marker) across 22 files / 157 test functions (README's "22 tests" is historical).
- **Frontend:** production build via `npm run build`; 5 Playwright specs: scan flow, info pages, scoring v2 preview, guest avoid-list flow, profile-drawer no-flicker regression.
- **Git branch:** `master`; latest commit `9d2c164 fix: tolerate clock skew and JWKS outages in auth verification`; recent commits also include `a092dca` (JWKS/ES256 verification), `6b1c74a` (Personal Avoid List), and `b5114cf` (profile drawer flicker fix). Working tree still has the pre-existing `backend/app/api/auth.py` modification plus untracked `.claude/`, `.opencode/`, `PROJECT_SUMMARY.md`, `PROJECT_DETAILS.md`, and QA/UI-loop artifacts.
- **Known gaps/deferred:** per-ingredient OCR confidence, healthier alternatives, multi-language labels, citation links (0% coverage, deferred), self-serve account deletion, `002_curation.sql` / `004_avoid_list.sql` need to be applied in live Supabase where relevant, CORS is `*`, dev fallback constants for JWT/admin keys exist, and dozens of auto-generated compound rows containing "cocoa butter" still carry `animal_derived=true` (canonical Cocoa Butter row and seed are corrected; mixed dairy/egg rows need curation review).

## 8. Quick Start

```powershell
# Backend (from repo root)
$env:PYTHONPATH="."
& "backend\.venv\Scripts\uvicorn.exe" backend.app.main:app --port 8000 --reload

# Frontend
cd frontend
npm install
npm run dev   # http://localhost:3000

# Verify
& "backend\.venv\Scripts\pytest.exe"
cd frontend; npm run build
```

Health check: `GET http://localhost:8000/health`.

## 9. Repository Layout (Top Level)

```
NutriScan/
├── backend/            FastAPI app, domain engine, services, repositories, tests
├── frontend/           Next.js app (src/app, components, lib), Playwright E2E
├── supabase/migrations 001 ingredients, 002 curation, 003 auth/history/RLS, 004 avoid list
├── data/               Open Food Facts ingestion + curation scripts + test_set.csv
├── docs/               PRD, spec, ADRs, runbook, coding standards, plans, QA artifacts
├── scripts/            GSD validation helpers, UI-loop capture, setup wizard
├── stitch_nutriscan_design_system/  Stitch design reference
├── .gsd/               GSD spec, roadmap, architecture, state, plans/summaries
├── .claude/ .opencode/ Project-scoped ECC agent toolbox
├── README.md, PRODUCT.md, DESIGN.md, GLOSSARY.md, PROJECT_RULES.md, GSD-STYLE.md
├── render.yaml, pytest.ini, model_capabilities.yaml, DATA_LICENSE.md
└── .env.example, .github/workflows/ci.yml
```

## 10. Non-Medical-Advice Notice

NutriScan provides transparent rule-based ingredient analysis for informational purposes only. It does not provide medical advice, diagnosis, or clinical recommendations.
