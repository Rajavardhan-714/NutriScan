# Summary: Plan 1.1 — Write 003_auth_and_history.sql Migration

## Overview
- **Phase**: 1 (Database Schema + RLS)
- **Plan**: 1 (003_auth_and_history.sql migration)
- **Status**: Completed

## Objectives Achieved
Created the Supabase PostgreSQL migration file `supabase/migrations/003_auth_and_history.sql` providing:
1. `profiles` table:
   - Stores user dietary profiles linked via `user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE`.
   - Includes `allergies TEXT[]`, `is_diabetic BOOLEAN`, `is_vegan BOOLEAN`, and timestamp.
2. `scans` table:
   - Tracks persistent scan metadata with `id TEXT PRIMARY KEY` (matching backend `"scan-{hex}"` format).
   - Foreign key `user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`.
   - Fields: `status`, `raw_text`, `score`, `mime_type`, and timestamp.
   - Enforces zero-storage policy: no raw image bytes stored in the database.
3. `scan_items` table:
   - Contains individual ingredient findings linked to `scans(id)` with ON DELETE CASCADE.
   - Preserves ingredient order via `position INTEGER`.
   - Fields: `raw_name`, `canonical_name`, `tier_applied`, `flags TEXT[]`, `penalty`, `allergen_tag`, `animal_derived`, `sugar_related`, and `parent`.
4. `scan_explanations` table:
   - Stores user-facing ingredient explanations per scan linked to `scans(id)` with ON DELETE CASCADE.
   - Fields: `canonical_name`, `explanation`, and `tier`.
5. Row-Level Security (RLS):
   - Enabled on all four tables (`profiles`, `scans`, `scan_items`, `scan_explanations`).
   - Defined granular `auth.uid()` policies allowing users to manage only their own records.
   - Child tables (`scan_items` and `scan_explanations`) verify ownership through `scan_id IN (SELECT id FROM scans WHERE user_id = auth.uid())`.
6. Indexes:
   - Added indexes on `user_id` and timestamps for performance.
   - Added lookup and composite indexes on `scan_id` and `(scan_id, position)`.

## Verification Evidence
- Regex pattern matching verification script confirmed existence of all 4 tables, RLS enablement, `auth.uid()` checks, and performance indexes.
- Backend regression test suite (`& "backend\.venv\Scripts\pytest.exe"`) executed: 46 passed.

## Commits
- `ce46576`: `feat(phase-1): write supabase/migrations/003_auth_and_history.sql`

## Deviations
- None. All requirements implemented as specified.

