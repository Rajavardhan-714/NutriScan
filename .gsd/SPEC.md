# SPEC.md — NutriScan MVP Completion

> **Status**: `FINALIZED`
> **Date**: 2026-11-03
> **Scope**: Completing the brownfield NutriScan codebase to full MVP

---

## Vision

NutriScan is a privacy-first mobile web app that turns complex food labels into clear, deterministic ingredient safety scores. The core scan pipeline is fully working. This spec covers the **remaining MVP work**: wiring Supabase auth + persistent scan/profile storage, and hardening the full stack to ship-ready quality.

---

## Current State (What Exists)

- ✅ 6-stage async SSE scan pipeline (`ScanPipeline`)
- ✅ Deterministic scoring engine (never LLM)
- ✅ Ingredient parser + knowledge base (Supabase-loaded)
- ✅ In-memory scan store with undo stack
- ✅ In-memory profile store
- ✅ Curation service + audit trail
- ✅ FastAPI API with 7 endpoint groups
- ✅ Next.js frontend — 5 screens, 5 components
- ✅ Supabase schema: `ingredients`, `ingredient_aliases`, `ingredient_curation_audit`
- ✅ 22 Pytest backend integration tests

---

## Goals

1. **Auth** — Supabase email/password login; gate all API endpoints; users see only their own data
2. **Persistent scan history** — scans + scan_items written to Supabase; history survives page refresh
3. **Persistent dietary profile** — `profiles` table in Supabase; replaces in-memory ProfileStore
4. **Row-Level Security** — each user can only read/write their own rows (privacy requirement A6)
5. **Frontend auth flow** — Login/signup screen; session token forwarded to backend on every request
6. **Database schema completion** — Add `scans`, `scan_items`, `profiles` tables with RLS

---

## Non-Goals (Out of Scope for MVP)

- Native mobile apps
- Barcode fallback (Phase 2 — P1)
- Per-ingredient OCR confidence (Phase 2 — P2)
- Product comparison (Phase 2 — P3)
- Healthier alternative suggestions (Phase 2 — P4)
- Social features, sharing, user-submitted data
- Multi-language OCR
- Guest (logged-out) scanning
- Storing uploaded images (zero-storage invariant)

---

## Users

Shoppers with food allergies, diabetics monitoring sugar intake, vegans, and curious general shoppers. All users must log in (Supabase email auth) to save and retrieve scans.

---

## Constraints

- **Supabase** for auth, database, and RLS — already chosen (A1)
- **JWT from Supabase** forwarded as `Authorization: Bearer <token>` to FastAPI
- **FastAPI** validates JWT via Supabase JWT secret — no separate auth service
- **Zero-storage**: image bytes never persisted (A6) — only text + result
- **LLM never scores** — Gemini only does OCR + text explanations (A3)
- **English labels only** for MVP (A2)
- **Responsive 375px–1440px** (A7)

---

## Success Criteria

- [ ] A new user can sign up, scan a label, see their history after page refresh
- [ ] A logged-in user cannot access another user's scans (RLS enforced)
- [ ] Dietary profile persists across sessions
- [ ] Scan history survives a full server restart
- [ ] All 22 existing backend tests still pass
- [ ] Frontend builds cleanly (`npm run build` exits 0)
- [ ] OCR ≥ 90% ingredient recall on 30-label test set
- [ ] 100% of allergen test cases raise an alert
- [ ] Full result within 8s for 95% of test scans
- [ ] WCAG 2.1 AA contrast; Lighthouse accessibility ≥ 90

---

## Key Architectural Decisions

- `user_id` comes from Supabase JWT `sub` claim — no extra user table needed
- Backend dependency `get_current_user(token)` → verifies JWT via `python-jose` + Supabase JWT secret
- `ProfileStore` replaced by `SupabaseProfileRepository` (same interface)
- `ScanStore` gets a `SupabaseScanRepository` backing layer — in-memory retained for image byte transience only
- Frontend: `@supabase/ssr` for Next.js App Router session management
- `supabase-js` client on frontend sends JWT; `supabase-py` on backend verifies + queries

