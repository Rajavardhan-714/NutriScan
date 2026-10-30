# NutriScan Project Guidelines

## Agent skills

### Issue tracker

GitHub Issues via `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical 5-role triage vocabulary. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context (`GLOSSARY.md` + `docs/adr/`). See `docs/agents/domain.md`.

### Coding standards

Reviewed per `docs/CODING_STANDARDS.md`.

### Database migrations

PostgreSQL schemas and migrations live in `supabase/migrations/` and must match domain Pydantic models.

## Verification commands

- **Backend tests:** `& "backend\.venv\Scripts\pytest.exe"` (runs full test suite via `pytest.ini`).
- **Frontend build:** `cd frontend; npm run build` (Next.js 16 + Turbopack).
- **Git binary (Windows):** `& "C:\Program Files\Git\bin\git.exe"`
