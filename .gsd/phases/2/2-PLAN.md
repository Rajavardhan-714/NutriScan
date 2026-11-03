---
phase: 2
plan: 2
wave: 2
depends_on: 2.1
---

# Plan 2.2: Router Auth Integration, Pipeline Scoping & Test Suite

## Objective
Wire the auth dependency and repositories into `backend/app/api/scans.py` and `backend/app/api/profile.py`, update `ScanPipeline` to associate user IDs with scans, update `conftest.py` with mock auth overrides, and add `test_auth.py`.

## Context
- `backend/app/auth.py`
- `backend/app/repositories/profile_repository.py`
- `backend/app/repositories/scan_repository.py`
- `backend/app/api/scans.py`
- `backend/app/api/profile.py`
- `backend/app/services/pipeline.py`
- `backend/tests/conftest.py`

## Tasks

<task type="auto">
  <name>Wire Auth & Repositories into API Routers and Pipeline</name>
  <files>backend/app/api/scans.py, backend/app/api/profile.py, backend/app/services/pipeline.py, backend/app/services/scan_store.py</files>
  <action>
    - Add `user_id` to `ScanRecord` in `backend/app/services/scan_store.py`.
    - Update `backend/app/api/profile.py`:
      - Guard `GET /api/profile` and `PUT /api/profile` with `user: AuthenticatedUser = Depends(get_current_user)`.
      - Delegate to `profile_repository`.
    - Update `backend/app/api/scans.py`:
      - Guard scan upload, streaming, patch, undo, history, details, and delete endpoints with `user: AuthenticatedUser = Depends(get_current_user)`.
      - Isolate scan access so users cannot access or delete scans belonging to another user.
    - Update `ScanPipeline`:
      - Accept `scan_repository` and save completed scan on stream completion.
  </action>
  <verify>
    Run backend test suite to check that API endpoints compile and route cleanly.
  </verify>
  <done>
    Routers and pipeline wired to auth and repositories.
  </done>
</task>

<task type="auto">
  <name>Update Test Fixtures and Add Auth Integration Tests</name>
  <files>backend/tests/conftest.py, backend/tests/test_auth.py</files>
  <action>
    - Update `backend/tests/conftest.py`:
      - Configure `app.dependency_overrides[get_current_user]` in test client fixtures so existing 46 tests continue to pass without needing real Supabase tokens.
    - Create `backend/tests/test_auth.py`:
      - Test missing Authorization header -> 401.
      - Test invalid token -> 401.
      - Test valid token -> 200.
      - Test user isolation (User A cannot access User B's scan).
  </action>
  <verify>
    Run `& "backend\.venv\Scripts\pytest.exe" -v`.
  </verify>
  <done>
    All 46 existing tests + new auth tests pass with 0 regressions.
  </done>
</task>

## Success Criteria
- [ ] All scan & profile endpoints require authentication
- [ ] Existing 46 tests pass + new auth tests pass
- [ ] User isolation verified

