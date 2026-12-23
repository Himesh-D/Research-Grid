# Antigravity Workspace Rules

This workspace follows the authoritative project rulebook in [docs/rules.md](docs/rules.md), the concise project state in [docs/context.md](docs/context.md), and the Backend/Frontend task split in [docs/phases.md](docs/phases.md).

## Mandatory Session Startup
1. Read `docs/rules.md` and `docs/context.md` before making any changes.
2. Check `docs/phases.md` and `docs/architecture.md` for task IDs, current status, and canonical contracts.
3. Inspect existing files before creating or editing anything.
4. Work directly on `main` (or a short-lived task branch merged back to `main` after verification). Always check `git status` before making changes and never discard uncommitted work.

## Non-Negotiable Rules
- **Respect shared contracts:** Changes to `backend/app/schemas/`, `ResearchState`, REST/SSE payloads, SQLite schema, or `frontend/src/types/` must keep backend and frontend aligned.
- **Scientific integrity:** Zero fabricated citations, authors, DOIs, or numerical results. Deterministic Python only for all statistics (no `exec`/`eval` on LLM output).
- **No unapproved technologies:** Do not introduce Supabase, PostgreSQL, Firebase, Redis, Celery, or Kubernetes.
- **No fake fallbacks or fake tests:** Report unexecuted checks explicitly as `NOT_RUN` with reason. Never imply an unimplemented backend or live LLM is connected.
- **Security:** Never hardcode or commit API keys, `.env`, SQLite `.db` files, raw uploaded datasets, or generated reports.
- **Pre-push change documentation:** Before running or recommending any `git push`, record changes in `docs/changelog.md` (branch, Task IDs, files changed, rationale, tests run, limitations, and what to expect next) and update `docs/phases.md` / `docs/context.md` if affected.
- **Guide and explain after completing work:** Always summarize what changed, what was verified, and **what to expect next**.
