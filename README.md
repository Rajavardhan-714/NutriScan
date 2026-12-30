# NutriScan 🥑🔍

> Apple HIG-inspired, privacy-first mobile web application that turns complex food labels into clear, deterministic ingredient safety scores.

NutriScan parses packaged food ingredient lists using Gemini Vision OCR extraction, cross-references with a curated database of additives and allergens, and computes an objective 0–100 safety score via transparent, deterministic rules.

---

## ⚡ Key Architectural Tenets

1. **Deterministic Rule Engine (Never LLM Scoring):**
   - The LLM extracts raw text into structured items via OCR; it **never** computes or assigns scores.
   - All penalties, tier classifications, and allergen caps are evaluated deterministically by the Python scoring engine.
2. **Non-Inflating Allergy Cap:**
   - Any confirmed or precautionary allergen caps the score at `min(40, max(0, 100 - penalties))`.
   - Prevents additive-heavy allergen items from being falsely elevated to 40.
3. **Zero-Storage Privacy:**
   - Image bytes exist only in-memory during Gemini OCR extraction and are immediately discarded.
4. **Sub-50ms Patch & Undo:**
   - Instant in-place ingredient editing and single-click undo stack recalculations.
5. **Apple HIG Tactile Experience:**
   - Designed for iOS/mobile ergonomics (375px–1440px), spring physics (`damping: 1.0, response: 0.35s`), progressive 5-stage SSE animation, and persistent non-medical-advice notice.

---

## 🏗️ Architecture & Diagrams

### System Architecture
![NutriScan System Architecture](images/architecture-diagram.png)

### Deterministic Scoring & Allergy Cap
![NutriScan Deterministic Scoring Flowchart](images/flowchart-scoring-engine.png)

### Supabase Database Schema & RLS
![NutriScan Supabase Database Schema](images/schema-supabase.png)

Interactive HTML/SVG versions and additional diagrams live in [`docs/architecture-diagram.html`](docs/architecture-diagram.html) and [`docs/diagrams/`](docs/diagrams/):
- **Sequence:** [`sequence-scan-pipeline.html`](docs/diagrams/sequence-scan-pipeline.html) ([PNG](images/sequence-scan-pipeline.png))
- **State Machine:** [`state-scan-lifecycle.html`](docs/diagrams/state-scan-lifecycle.html) ([PNG](images/state-scan-lifecycle.png))
- **Zero-Storage Data Flow:** [`dataflow-zero-storage.html`](docs/diagrams/dataflow-zero-storage.html) ([PNG](images/dataflow-zero-storage.png))
- **Deployment Topology:** [`deployment-topology.html`](docs/diagrams/deployment-topology.html) ([PNG](images/deployment-topology.png))
- **Shopper Aisle Journey:** [`journey-shopper-aisle.html`](docs/diagrams/journey-shopper-aisle.html) ([PNG](images/journey-shopper-aisle.png))

---

## 🏗️ Project Structure

```text
NutriScan/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI endpoints & CORS
│   │   ├── scoring.py           # Deterministic scoring & parenthetical parser
│   │   ├── database.py          # Additives & allergen taxonomy
│   │   ├── vision.py            # Gemini OCR structured extraction seam
│   │   ├── store.py             # In-memory scan lifecycle & undo stack
│   │   └── profile_store.py     # User dietary preferences & allergen store
│   └── tests/                   # 22 comprehensive Pytest integration tests
├── frontend/
│   └── src/
│       ├── app/
│       │   ├── page.tsx         # Main scan flow & drawers
│       │   ├── useScanStream.ts # 5-stage typed SSE streaming consumer
│       │   └── components/
│       │       ├── Scanner.tsx            # Camera / file upload & validation
│       │       ├── ProgressivePipeline.tsx# Tactile 5-stage loading animations
│       │       ├── ResultCard.tsx         # Score gauge, alerts & edit/undo
│       │       ├── ProfileDrawer.tsx      # Dietary flags & allergen toggles
│       │       └── HistoryDrawer.tsx      # Date-ordered past scans & deletion
└── docs/
    ├── prd.md                   # Product Requirements Document
    ├── spec.md                  # Technical Specification
    ├── GLOSSARY.md              # Domain terminology & scoring constants
    └── adr/                     # Architectural Decision Records
```

---

## 🚀 Getting Started

### Prerequisites
- Python 3.11+
- Node.js 18+ (v20+ recommended)

### 1. Install Dependencies

```bash
cd frontend
npm install
```

### 2. Run the Backend API

```powershell
# In the NutriScan root:
$env:PYTHONPATH="."
& "backend\.venv\Scripts\uvicorn.exe" backend.app.main:app --port 8000 --reload
```
API runs on `http://localhost:8000`. Health check: `http://localhost:8000/api/health`.

### 3. Run the Frontend App

```bash
cd frontend
npm run dev
```
Open `http://localhost:3000` in your mobile or desktop browser.

### 4. Run the Test Suite

```powershell
# Run backend pytest suite (22 tests, ~0.5s execution)
$env:PYTHONPATH="."
& "backend\.venv\Scripts\pytest.exe" backend/tests/ -v

# Run frontend production build & TypeScript validation
cd frontend
npm run build
```

---

## 🛡️ Non-Medical Advice Notice
NutriScan provides transparent rule-based ingredient analysis. It does not provide medical advice, diagnosis, or clinical recommendations.
