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

## ECC toolbox (project-scoped)

Everything Claude Code (ECC) 2.2.3 is installed at project scope, not globally.

- **Claude Code:** `.claude/skills/` (139), `.claude/agents/` (72), `.claude/commands/` (99), `.claude/rules/ecc/`. Hooks are intentionally off; `npx ecc-universal@2.2.3 install --target claude-project --profile developer --no-hooks` re-applies/updates it.
- **OpenCode:** `.opencode/opencode.json` (26 agents, 26 commands), `.opencode/instructions/INSTRUCTIONS.md`, `.opencode/commands/`. It points `skills` at `.claude/skills`, so both harnesses share one skill tree. ECC's v1 plugin payload was removed because OpenCode 2.3.2 rejects it, so ECC hooks and custom tools are unavailable here.
- **Entry points:** `/plan`, `/tdd`, `/code-review`, `/verify`, `/build-fix`, `/refactor-clean`, `/e2e`, `/security`. Skills load on demand by ID (e.g. `tdd-workflow`, `fastapi-patterns`, `postgres-patterns`).
- **Removal:** both `.claude/` and `.opencode/` were created by this install; deleting them restores the previous state.

## Verification commands

- **Backend tests:** `& "backend\.venv\Scripts\pytest.exe"` (runs full test suite via `pytest.ini`).
- **Frontend build:** `cd frontend; npm run build` (Next.js 16 + Turbopack).
- **Git binary (Windows):** `& "C:\Program Files\Git\bin\git.exe"`
