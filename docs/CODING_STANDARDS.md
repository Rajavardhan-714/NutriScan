# Coding Standards & Architectural Invariants

Reviewed during code review sessions (`/code-review`). Enforces design depth, singleton invariants, and deterministic scoring integrity.

## 1. Domain Invariants & Singletons

- **KnowledgeBase Singleton:** All services, routers, and pipelines MUST use `backend.app.domain.knowledge_base.default_knowledge_base` (or receive it via dependency injection). Never instantiate an isolated `KnowledgeBase()` in route handlers or API endpoints, as doing so bypasses the startup in-memory cache preloaded during application lifespan (`app.lifespan`).
- **Deterministic Scoring:** The LLM (Gemini) NEVER computes, calculates, or modifies safety scores or severity tiers. Safety scores are calculated strictly via `ScoringEngine` using transparent arithmetic and the non-inflating allergy cap (`min(40, max(0, 100 - sum(penalties)))`).
- **Uncurated Tier Neutrality:** Any ingredient without a curated nutritionist tier (`tier == NULL`) MUST evaluate as `SeverityTier.UNCURATED` (0 base penalty, "Unreviewed" badge). It MUST contribute to the 30% `incomplete_analysis` advisory flag.
- **Re-Curation Rationale Invariant:** Updating an ingredient that is already in an active severity tier (`Low`, `Moderate`, `High`) strictly requires a non-empty `notes` rationale field explaining the clinical or regulatory update.
- **Zero-Storage Privacy:** In the scan pipeline, user image bytes MUST be discarded from memory immediately after OCR extraction begins. Never write image bytes to disk or remote object storage.
- **Frontend API Base URL:** Client fetch calls must import and consume `API_BASE_URL` from `@/app/config` (`process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'`). Hardcoded string literals like `'http://localhost:8000'` in client components are strictly forbidden.

## 2. Matcher Rules

- **Two-Stage Matcher:** Matching against raw text strings must execute:
  1. **Stage 1:** $O(1)$ exact lowercase hash lookup against `_alias_map`.
  2. **Stage 2:** Longest-first whole-word boundary regex lookup (`\b<alias>\b`).
- Substring collisions (e.g. matching "nuts" inside "peanuts" or "oil" inside "boiled") are strictly forbidden.

## 3. Verification Protocol

Before any code lands on master:
1. `& "backend\.venv\Scripts\pytest.exe"` must pass 100%.
2. `cd frontend && npm run build` must compile without TypeScript or Turbopack errors.
