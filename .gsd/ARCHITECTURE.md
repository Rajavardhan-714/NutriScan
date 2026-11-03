# ARCHITECTURE.md — NutriScan System Map

> **Type:** Brownfield · **Mapped:** 2026-11-03

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js (App Router) + TypeScript + Tailwind CSS |
| Backend API | FastAPI (Python 3.11+) + Uvicorn |
| AI / OCR | Google Gemini Vision API |
| Database | Supabase (PostgreSQL) — ingredients, curation, auth |
| Streaming | Server-Sent Events (SSE) — 5-stage progressive pipeline |
| Testing | Pytest (22 backend tests) + Next.js `npm run build` |

---

## Directory Structure

```
NutriScan/
├── backend/
│   └── app/
│       ├── main.py              # FastAPI app, CORS, endpoints
│       ├── domain/
│       │   ├── models.py        # Pydantic models: ScanResult, ParsedItem, DietaryProfile
│       │   ├── scoring.py       # Deterministic ScoringEngine (never LLM)
│       │   ├── parser.py        # IngredientParser — parenthetical normalization
│       │   ├── knowledge_base.py# KnowledgeBase — canonical ingredient lookup
│       │   └── curation.py      # CurationService — audit trail management
│       └── services/
│           ├── pipeline.py      # ScanPipeline — 6-stage async orchestrator
│           ├── gemini.py        # GeminiVisionClient — OCR + explanation
│           ├── scan_store.py    # In-memory scan lifecycle + undo stack
│           └── profile_store.py # DietaryProfile persistence
├── frontend/
│   └── src/app/
│       ├── page.tsx             # Main scan flow + drawer state
│       ├── useScanStream.ts     # SSE consumer (5 typed events)
│       ├── types.ts             # Shared TypeScript types
│       └── components/
│           ├── Scanner.tsx              # Camera/upload + validation
│           ├── ProgressivePipeline.tsx  # 5-stage tactile loading animations
│           ├── ResultCard.tsx           # Score gauge, alerts, edit/undo
│           ├── ProfileDrawer.tsx        # Dietary flags + allergen toggles
│           └── HistoryDrawer.tsx        # Past scans list + deletion
├── supabase/migrations/
│   ├── 001_ingredients.sql      # Canonical ingredient + allergen schema
│   └── 002_curation.sql         # Curation audit trail schema
└── docs/
    ├── prd.md                   # Product Requirements Document
    ├── spec.md                  # Technical Specification
    └── adr/                     # Architectural Decision Records
```

---

## Core Data Flow

```
[User: Photo/Upload]
        ↓
[POST /api/scans/upload] → ScanStore (in-memory, image bytes)
        ↓
[GET /api/scans/{id}/stream] → ScanPipeline.stream_scan() → SSE
        ↓
Stage 1: Discard image bytes (zero-storage privacy invariant)
Stage 2: GeminiVisionClient.extract_ingredients() → raw_text + list
Stage 3: IngredientParser.parse_item() → ParsedItem[] (aliases normalized)
Stage 4: ScoringEngine.calculate_score() → ScanResult (deterministic)
Stage 5: GeminiVisionClient.explain_ingredient() → explanations (Moderate/High only)
Stage 6: ScanStore.update() → scan.status = "completed"
```

---

## Key Invariants (Non-Negotiable)

1. **LLM never scores** — Gemini only does OCR extraction + text explanations
2. **Allergen cap** — `min(40, max(0, 100 - penalties))` when any allergen matched
3. **Zero-storage** — image bytes discarded before any other stage runs
4. **Deterministic** — same ingredient list → same score, always
5. **SSE progressive** — 5 typed events streamed: `ocr_extracted`, `ingredients_parsed`, `score_computed`, `explanation_generated`, `completed`

---

## Current State (Brownfield Assessment)

### ✅ Implemented
- Full 6-stage scan pipeline with SSE streaming
- Deterministic scoring engine with penalty tiers
- Parenthetical ingredient parsing + alias normalization
- In-memory scan store with undo stack
- Dietary profile store (allergies, diabetic, vegan)
- Curation service with audit trail
- Knowledge base with scan frequency tracking
- FastAPI endpoints (upload, stream, edit, undo, history, profile, curation)
- Next.js frontend with 5 core components
- 22 Pytest backend integration tests
- Supabase schema migrations (ingredients + curation)

### 🔲 Not Yet Implemented (PRD Phase 2)
- Supabase auth integration (login required per A5)
- Scan history persistence to Supabase (currently in-memory)
- Barcode fallback via Open Food Facts API (P1)
- Per-ingredient OCR confidence scores (P2)
- Side-by-side product comparison (P3)
- Healthier alternative suggestions (P4)
- Multi-language label support (out of scope MVP)

