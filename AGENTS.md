# NutriScan Project Guidelines

## Agent skills

### Issue tracker

GitHub Issues via `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical 5-role triage vocabulary. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context (`GLOSSARY.md` + `docs/adr/`). See `docs/agents/domain.md`.

## Verification commands

- **Backend tests:** `& "backend\.venv\Scripts\pytest.exe"` (runs 23 tests via `pytest.ini`).
- **Frontend build:** `cd frontend; npm run build` (Next.js 16 + Turbopack).
