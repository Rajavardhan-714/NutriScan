---
phase: 1
plan: 2
wave: 2
depends_on: 1.1
---

# Plan 1.2: Verify Migration Integrity + Update .env.example

## Objective
Validate that the migration SQL is structurally correct (parseable, no syntax traps on
Windows/PowerShell, consistent with existing migration patterns) and ensure `.env.example`
documents the `SUPABASE_JWT_SECRET` variable needed by Phase 2. Also update `STATE.md` and
commit Phase 1.

## Context
- `supabase/migrations/003_auth_and_history.sql` — file from Plan 1.1
- `supabase/migrations/001_ingredients.sql` — pattern reference
- `.env.example` — add new var
- `.gsd/STATE.md` — update current phase
- `.gsd/ROADMAP.md` — mark Phase 1 complete

## Tasks

<task type="auto">
  <name>Validate migration file structure</name>
  <files>supabase/migrations/003_auth_and_history.sql</files>
  <action>
    Run the PowerShell verification script from Plan 1.1 to confirm all required
    tokens are present.

    Additionally check:
    - No bare `CREATE TABLE` without `IF NOT EXISTS`
    - Every table that has RLS also has at least one policy
    - `auth.uid()` is used (not hardcoded UUIDs) in all policies
    - `scan_items` and `scan_explanations` policies reference `scans` for user isolation
    - File encoding is UTF-8 (no BOM issues)

    ```powershell
    $sql = Get-Content "supabase\migrations\003_auth_and_history.sql" -Raw -Encoding UTF8
    $tables = @("profiles", "scans", "scan_items", "scan_explanations")
    foreach ($t in $tables) {
        $hasCreate = $sql -match "CREATE TABLE IF NOT EXISTS $t"
        $hasRLS    = $sql -match "ALTER TABLE $t ENABLE ROW LEVEL SECURITY"
        $hasPolicy = $sql -match "ON $t FOR ALL"
        Write-Output "$t — create:$hasCreate  rls:$hasRLS  policy:$hasPolicy"
    }
    $lineCount = ($sql -split "`n").Count
    Write-Output "Total lines: $lineCount (expect > 60)"
    ```

    If any check fails, fix the migration file directly — do NOT leave failures.
  </action>
  <verify>
    ```powershell
    $sql = Get-Content "supabase\migrations\003_auth_and_history.sql" -Raw
    $tables = @("profiles", "scans", "scan_items", "scan_explanations")
    $allPass = $true
    foreach ($t in $tables) {
        if ($sql -notmatch "CREATE TABLE IF NOT EXISTS $t") {
            Write-Error "Missing table: $t"; $allPass = $false
        }
        if ($sql -notmatch "ALTER TABLE $t ENABLE ROW LEVEL SECURITY") {
            Write-Error "Missing RLS for: $t"; $allPass = $false
        }
    }
    if ($allPass) { Write-Output "✓ All structural checks passed" }
    ```
  </verify>
  <done>
    - All 4 tables present with IF NOT EXISTS
    - RLS enabled on all 4 tables
    - Policies use `auth.uid()` throughout
    - File > 60 lines (not truncated)
  </done>
</task>

<task type="auto">
  <name>Add SUPABASE_JWT_SECRET to .env.example + update STATE.md + commit</name>
  <files>.env.example, .gsd/STATE.md, .gsd/ROADMAP.md</files>
  <action>
    **1. Update `.env.example`** — add the JWT secret variable:
    ```
    # Supabase JWT Secret (for FastAPI backend JWT verification — Phase 2)
    # Found in: Supabase Dashboard → Project Settings → API → JWT Secret
    SUPABASE_JWT_SECRET="your-supabase-jwt-secret"
    ```
    Append after the existing `SUPABASE_ANON_KEY` line.

    **2. Update `.gsd/STATE.md`** — replace the current content with:
    ```markdown
    # STATE.md — NutriScan GSD Session State

    > **Last Updated**: 2026-11-03
    > **Current Phase**: Phase 2 — Not Started
    > **Overall Status**: 🟡 In Progress — MVP Completion

    ## Active Context
    - **Goal**: Complete NutriScan MVP — Supabase auth + persistent scan history + persistent profile
    - **Completed**: Phase 1 — Database Schema + RLS (003_auth_and_history.sql written and verified)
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
    ```

    **3. Update `.gsd/ROADMAP.md`** — change Phase 1 status from `⬜ Not Started` to `✅ Complete`.

    **4. Commit:**
    ```powershell
    & "C:\Program Files\Git\bin\git.exe" add supabase/migrations/003_auth_and_history.sql .env.example .gsd/STATE.md .gsd/ROADMAP.md .gsd/phases/
    & "C:\Program Files\Git\bin\git.exe" commit -m "feat(db): add profiles, scans, scan_items, scan_explanations tables with RLS

    - 003_auth_and_history.sql: 4 new tables, RLS policies, 6 indexes
    - auth.uid() row-level security on all user-owned tables
    - .env.example: document SUPABASE_JWT_SECRET for Phase 2
    - GSD: Phase 1 complete, STATE.md updated"
    ```
  </action>
  <verify>
    ```powershell
    # Verify .env.example has the new var
    $env = Get-Content ".env.example" -Raw
    if ($env -match "SUPABASE_JWT_SECRET") { Write-Output "✓ .env.example updated" }
    else { Write-Error "✗ SUPABASE_JWT_SECRET missing from .env.example" }

    # Verify STATE.md shows Phase 1 complete
    $state = Get-Content ".gsd\STATE.md" -Raw
    if ($state -match "Phase 1.*Complete") { Write-Output "✓ STATE.md updated" }
    else { Write-Error "✗ STATE.md not updated" }

    # Verify git commit
    & "C:\Program Files\Git\bin\git.exe" log --oneline -1
    ```
  </verify>
  <done>
    - `.env.example` contains `SUPABASE_JWT_SECRET`
    - `STATE.md` shows Phase 1 ✅ Complete, Phase 2 next
    - `ROADMAP.md` Phase 1 marked ✅ Complete
    - Git commit exists with migration file included
  </done>
</task>

## Success Criteria
- [ ] `supabase/migrations/003_auth_and_history.sql` passes all structural checks
- [ ] All 4 tables have RLS with `auth.uid()` policies
- [ ] `.env.example` documents `SUPABASE_JWT_SECRET`
- [ ] `STATE.md` updated — Phase 1 complete, Phase 2 up next
- [ ] Git commit includes all Phase 1 artifacts

