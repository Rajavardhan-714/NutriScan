# Summary — Plan 2.2: Router Auth Integration, Pipeline Scoping & Test Suite

## Status: COMPLETE

## Tasks Completed

### Task 1: Wire Auth & Repositories into API Routers and Pipeline
- Added `user_id: Optional[str]` to `ScanRecord` in `scan_store.py`
- Updated `backend/app/api/profile.py`:
  - Both GET and PUT guarded with `Depends(get_current_user)`
  - Delegates to `profile_repository` with `user.user_id`
- Updated `backend/app/api/scans.py`:
  - All 7 endpoints guarded with `Depends(get_current_user)`
  - User isolation enforced: 403 Forbidden when accessing another user's scan
  - `user_id` stored with scan on upload
- Updated `backend/app/services/pipeline.py`:
  - Accepts `scan_repository` and persists completed scans to Supabase
- Commit: `8a4601e feat(phase-2): wire auth & repositories into API routers and pipeline`

### Task 2: Update Test Fixtures and Add Auth Integration Tests
- Updated `backend/tests/conftest.py` with `app.dependency_overrides[get_current_user]` so existing 46 tests pass without real Supabase tokens
- Created `backend/tests/test_auth.py` with 5 tests:
  - Missing Authorization header → 401
  - Invalid token → 401
  - Expired token → 401
  - Valid token → 200
  - User isolation (User A cannot access User B's scan → 403)
- All 51 tests pass (46 original + 5 new)
- Commit: included in `8a4601e`

## Deferred
- Minor Pydantic deprecation warning on `model_fields` access in scan_repository.py (non-breaking, cosmetic)

## Verification
- `pytest -v`: 51 passed, 0 failed, 28 warnings (all deprecation-related, non-blocking)

