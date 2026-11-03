# STATE.md — NutriScan GSD Session State

> **Last Updated**: 2026-11-03
> **Current Phase**: Phase 2 — Not Started
> **Overall Status**: 🟡 In Progress — MVP Completion

## Active Context
- **Goal**: Complete NutriScan MVP — Supabase auth + persistent scan history + persistent profile
- **Completed**: Phase 1 — Complete (003_auth_and_history.sql written and verified)
- **Next action**: `/plan 2` → Backend Auth + Supabase Repositories

## Phase Status
| Phase | Name | Status |
|---|---|---|
| 1 | Database Schema + RLS | ✅ Complete |
| 2 | Backend Auth + Supabase Repositories | ⬜ Not Started |
| 3 | Frontend Auth Flow | ⬜ Not Started |
| 4 | End-to-End Hardening + Polish | ⬜ Not Started |

## Key Decisions Made
- JWT from Supabase verified in FastAPI via `python-jose` + `SUPABASE_JWT_SECRET`
- `user_id` = Supabase JWT `sub` claim (no extra user table)
- In-memory ScanStore retained for image byte transience; Supabase repository for persistence
- `@supabase/ssr` for Next.js App Router session management
- `scan_explanations` stored as separate table (not JSONB) for queryability

## Test Baseline
- Backend: 22 tests passing (pre-auth)
- Frontend: `npm run build` clean (pre-auth)
