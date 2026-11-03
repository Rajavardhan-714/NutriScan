---
phase: 2
plan: 1
wave: 1
---

# Plan 2.1: Authentication Dependency & Supabase Repositories

## Objective
Implement `backend/app/auth.py` with FastAPI JWT verification dependency and build Supabase repositories for profiles and scans (`backend/app/repositories/profile_repository.py` and `scan_repository.py`).

## Context
- `.gsd/SPEC.md`
- `.gsd/ROADMAP.md`
- `backend/app/domain/models.py`
- `backend/app/services/scan_store.py`
- `backend/app/services/profile_store.py`
- `supabase/migrations/003_auth_and_history.sql`

## Tasks

<task type="auto">
  <name>Implement backend/app/auth.py</name>
  <files>backend/app/auth.py</files>
  <action>
    Create `backend/app/auth.py` using PyJWT:
    - Define `AuthenticatedUser(BaseModel)` with `user_id: str`, `email: Optional[str] = None`, `role: str = "authenticated"`.
    - Implement `get_current_user` dependency using `fastapi.security.HTTPBearer`.
    - Decode JWT token against `SUPABASE_JWT_SECRET` (falling back to a development secret if unset).
    - Raise `HTTPException(status_code=401, detail="...")` on invalid, expired, or missing tokens.
  </action>
  <verify>
    Run a python command to import `get_current_user` and test decoding a valid and invalid JWT.
  </verify>
  <done>
    `backend/app/auth.py` exists, imports cleanly, and handles JWT verification.
  </done>
</task>

<task type="auto">
  <name>Implement Supabase Repositories for Profile and Scans</name>
  <files>backend/app/repositories/profile_repository.py, backend/app/repositories/scan_repository.py</files>
  <action>
    - Create `backend/app/repositories/profile_repository.py`:
      - `SupabaseProfileRepository` class with `get_profile(user_id)` and `save_profile(user_id, profile)`.
      - Maintains Major 9 allergen validation.
      - Interacts with Supabase `profiles` table with in-memory fallback.
    - Create `backend/app/repositories/scan_repository.py`:
      - `SupabaseScanRepository` class with `save_completed_scan`, `get_scan`, `list_scans`, `delete_scan`.
      - Handles persistence to `scans`, `scan_items`, and `scan_explanations`.
  </action>
  <verify>
    Import repositories in Python and verify basic instantiation and method signatures.
  </verify>
  <done>
    Both repository classes implemented and verified.
  </done>
</task>

## Success Criteria
- [ ] `backend/app/auth.py` created and tested
- [ ] `profile_repository.py` and `scan_repository.py` created
- [ ] Pytest verification passes

