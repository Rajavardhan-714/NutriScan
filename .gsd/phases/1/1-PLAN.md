---
phase: 1
plan: 1
wave: 1
---

# Plan 1.1: Write 003_auth_and_history.sql Migration

## Objective
Create the Supabase migration file that adds the three tables missing from the MVP schema:
`profiles`, `scans`, and `scan_items` — with Row-Level Security policies, indexes, and
the exact column shapes required by the PRD Section 7 data model and the backend Pydantic
models in `backend/app/domain/models.py` and `backend/app/services/scan_store.py`.

This is a **write-only** plan. No code changes — only the SQL file.

## Context
- `.gsd/SPEC.md` — Goals 2, 3, 4, 6
- `.gsd/ARCHITECTURE.md` — Data model section
- `docs/prd.md` — Section 7 (data model table definitions)
- `supabase/migrations/001_ingredients.sql` — Pattern reference
- `supabase/migrations/002_curation.sql` — Pattern reference
- `backend/app/domain/models.py` — ScanResult, ParsedItem, DietaryProfile shapes
- `backend/app/services/scan_store.py` — ScanRecord shape

## Tasks

<task type="auto">
  <name>Write supabase/migrations/003_auth_and_history.sql</name>
  <files>supabase/migrations/003_auth_and_history.sql</files>
  <action>
    Create the file with these exact sections in order:

    **1. profiles table**
    ```sql
    CREATE TABLE IF NOT EXISTS profiles (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
        allergies TEXT[] NOT NULL DEFAULT '{}',
        is_diabetic BOOLEAN NOT NULL DEFAULT FALSE,
        is_vegan BOOLEAN NOT NULL DEFAULT FALSE,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ```
    - `user_id` references `auth.users(id)` — Supabase's built-in auth table
    - UNIQUE on `user_id` — one profile per user, upsert-friendly
    - `allergies TEXT[]` matches `DietaryProfile.allergies: List[str]`

    **2. scans table**
    ```sql
    CREATE TABLE IF NOT EXISTS scans (
        id TEXT PRIMARY KEY,
        user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        status TEXT NOT NULL DEFAULT 'pending',
        raw_text TEXT,
        score INTEGER,
        mime_type TEXT NOT NULL DEFAULT 'image/jpeg'
    );
    ```
    - `id TEXT` matches `ScanRecord.id` which is `"scan-{hex}"` (not UUID)
    - `score` nullable — NULL until pipeline completes
    - No `image_bytes` column — zero-storage invariant (A6)

    **3. scan_items table**
    ```sql
    CREATE TABLE IF NOT EXISTS scan_items (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        raw_name TEXT NOT NULL,
        canonical_name TEXT NOT NULL,
        tier_applied TEXT NOT NULL,
        flags TEXT[] NOT NULL DEFAULT '{}',
        penalty INTEGER NOT NULL DEFAULT 0,
        allergen_tag TEXT,
        animal_derived BOOLEAN NOT NULL DEFAULT FALSE,
        sugar_related BOOLEAN NOT NULL DEFAULT FALSE,
        parent TEXT
    );
    ```
    - `tier_applied` maps to `ParsedItem.tier_applied` (SeverityTier string value)
    - `flags TEXT[]` maps to `ParsedItem.flags: List[str]`
    - `parent TEXT` maps to `ParsedItem.parent: Optional[str]`
    - `position` preserves ingredient order

    **4. scan_explanations table**
    ```sql
    CREATE TABLE IF NOT EXISTS scan_explanations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        scan_id TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
        canonical_name TEXT NOT NULL,
        explanation TEXT NOT NULL,
        tier TEXT NOT NULL
    );
    ```
    - Stores the `explanations: Dict[str, str]` from `ScanRecord`

    **5. RLS — enable and add policies for all 4 tables**
    For each table, enable RLS then add SELECT/INSERT/UPDATE/DELETE policies:
    ```sql
    ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "Users manage own profile"
        ON profiles FOR ALL
        USING (auth.uid() = user_id)
        WITH CHECK (auth.uid() = user_id);
    ```
    Same pattern for `scans`, `scan_items`, `scan_explanations`.
    For `scan_items` and `scan_explanations`, the policy joins through the parent scan:
    ```sql
    CREATE POLICY "Users access own scan items"
        ON scan_items FOR ALL
        USING (scan_id IN (SELECT id FROM scans WHERE user_id = auth.uid()))
        WITH CHECK (scan_id IN (SELECT id FROM scans WHERE user_id = auth.uid()));
    ```

    **6. Indexes**
    ```sql
    CREATE INDEX IF NOT EXISTS idx_scans_user_id ON scans (user_id);
    CREATE INDEX IF NOT EXISTS idx_scans_created_at ON scans (created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_scan_items_scan_id ON scan_items (scan_id);
    CREATE INDEX IF NOT EXISTS idx_scan_items_position ON scan_items (scan_id, position);
    CREATE INDEX IF NOT EXISTS idx_scan_explanations_scan_id ON scan_explanations (scan_id);
    CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON profiles (user_id);
    ```

    **DO NOT:**
    - Store image bytes anywhere (zero-storage, A6)
    - Add a separate `users` table (Supabase auth.users handles this)
    - Use UUID for scan `id` (backend generates `"scan-{hex}"` TEXT ids)
  </action>
  <verify>
    ```powershell
    # File exists and has all 4 table names + RLS keywords
    $sql = Get-Content "supabase\migrations\003_auth_and_history.sql" -Raw
    $checks = @("CREATE TABLE IF NOT EXISTS profiles", "CREATE TABLE IF NOT EXISTS scans",
                "CREATE TABLE IF NOT EXISTS scan_items", "CREATE TABLE IF NOT EXISTS scan_explanations",
                "ENABLE ROW LEVEL SECURITY", "auth.uid()", "idx_scans_user_id")
    $checks | ForEach-Object {
        if ($sql -match [regex]::Escape($_)) { Write-Output "✓ $_" }
        else { Write-Error "✗ MISSING: $_" }
    }
    ```
  </verify>
  <done>
    - `supabase/migrations/003_auth_and_history.sql` exists
    - Contains all 4 tables: `profiles`, `scans`, `scan_items`, `scan_explanations`
    - RLS enabled on all 4 tables with `auth.uid()` policies
    - All 6 indexes present
    - No `image_bytes` column anywhere
    - Follows same IF NOT EXISTS pattern as migrations 001 and 002
  </done>
</task>

