# ROADMAP.md — NutriScan MVP Completion

> **Current Phase**: Phase 2 — Backend Auth + Supabase Repositories
> **Milestone**: v1.0 MVP

---

## Must-Haves (from SPEC)

- [ ] Supabase email auth with JWT — backend verification
- [x] `scans` + `scan_items` + `profiles` tables with RLS migrations
- [ ] Persistent scan history (survives page refresh and server restart)
- [ ] Persistent dietary profile
- [ ] Frontend login/signup screen + session management
- [ ] All 22 backend tests pass; frontend build clean

---

## Phases

### Phase 1: Database Schema + RLS
**Status**: ✅ Complete
**Objective**: Add the three missing Supabase tables (`profiles`, `scans`, `scan_items`) with Row-Level Security policies so every user can only touch their own rows.
**Deliverable**: Migration file `003_auth_and_history.sql` applied and verified.
**Requirements**: SPEC Goals 4, 6

Tasks:
- [x] Write migration `003_auth_and_history.sql`:
  - `profiles` table (`id`, `user_id` UNIQUE, `allergies[]`, `is_diabetic`, `is_vegan`, `updated_at`)
  - `scans` table (`id`, `user_id`, `created_at`, `raw_text`, `score`, `status`)
  - `scan_items` table (`id`, `scan_id`, `position`, `raw_name`, `canonical_name`, `tier_applied`, `flags[]`, `penalty`, `allergen_tag`, `animal_derived`, `sugar_related`)
  - RLS: `ENABLE ROW LEVEL SECURITY` + `USING (auth.uid() = user_id)` policies on all three tables
  - Indexes: `user_id` on `scans`, `scan_id` on `scan_items`
- [x] Verify migration applies cleanly against Supabase

---

### Phase 2: Backend Auth + Supabase Repositories
**Status**: ⬜ Not Started
**Objective**: Add JWT verification middleware to FastAPI; replace in-memory `ScanStore` and `ProfileStore` with Supabase-backed repositories; `user_id` flows through all API endpoints.
**Deliverable**: All API endpoints require a valid Supabase JWT; scans and profiles persist to Supabase.
**Requirements**: SPEC Goals 1, 2, 3, 4
**Depends on**: Phase 1

Tasks:
- [ ] Add `python-jose[cryptography]` + `supabase` to `backend/.venv` (via `uv pip install` or `pip`)
- [ ] Create `backend/app/auth.py` — `get_current_user(token)` FastAPI dependency that verifies Supabase JWT and extracts `user_id`
- [ ] Create `backend/app/repositories/scan_repository.py` — `SupabaseScanRepository` with `create`, `get`, `list`, `update_completed`, `delete` methods
- [ ] Create `backend/app/repositories/profile_repository.py` — `SupabaseProfileRepository` with `get_profile`, `save_profile` methods
- [ ] Update `ScanPipeline` to accept and pass `user_id` through; write completed scan to Supabase
- [ ] Update all API routers (`scans.py`, `profile.py`) to use `Depends(get_current_user)` and repository classes
- [ ] Add `SUPABASE_JWT_SECRET` to `.env.example`
- [ ] Write/update tests: mock Supabase calls; verify auth rejection on missing/invalid token

---

### Phase 3: Frontend Auth Flow
**Status**: ⬜ Not Started
**Objective**: Add login/signup screen to the Next.js app; manage Supabase session with `@supabase/ssr`; forward JWT on every API call.
**Deliverable**: Users can sign up, log in, log out; unauthenticated users are redirected to login; JWT sent in `Authorization` header on all `/api/*` calls.
**Requirements**: SPEC Goal 5
**Depends on**: Phase 2

Tasks:
- [ ] Install `@supabase/ssr` + `@supabase/supabase-js` in `frontend/`
- [ ] Add `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` to `frontend/.env.local.example`
- [ ] Create Supabase browser client (`frontend/src/lib/supabase.ts`)
- [ ] Create `frontend/src/app/login/page.tsx` — email/password login + signup form (Apple HIG style, mobile-first)
- [ ] Add Next.js middleware (`frontend/src/middleware.ts`) — redirect unauthenticated users to `/login`
- [ ] Update `useScanStream.ts` and all `fetch()` calls to include `Authorization: Bearer <access_token>` header
- [ ] Add logout button to nav/profile drawer
- [ ] Test: login → scan → history persists → logout → login → history still there

---

### Phase 4: End-to-End Hardening + Polish
**Status**: ⬜ Not Started
**Objective**: Verify the full MVP acceptance criteria from PRD Section 4 pass end-to-end; fix any gaps found; ensure all tests green and build clean.
**Deliverable**: Ship-ready MVP with all 22 backend tests passing, clean frontend build, full SSE flow working with auth.
**Requirements**: All SPEC Success Criteria
**Depends on**: Phase 3

Tasks:
- [ ] Run full backend test suite — fix any failures from auth/repository changes
- [ ] Run `npm run build` — fix any TypeScript errors
- [ ] Manual E2E test: signup → scan → edit ingredient → undo → view history → delete scan → logout → login → history empty
- [ ] Verify RLS: two test accounts cannot see each other's scans
- [ ] Verify allergen cap: 100% of allergen test cases raise alert
- [ ] Verify deterministic scoring: same input → same score across sessions
- [ ] Check non-medical-advice notice visible on Result screen without scrolling (F9)
- [ ] Check retake prompt when <2 ingredients extracted (F9)
- [ ] Lighthouse accessibility audit ≥ 90 on all five screens
- [ ] Update `README.md` with auth setup instructions + env vars
- [ ] Commit: `feat: complete MVP — Supabase auth + persistent history + profile`

