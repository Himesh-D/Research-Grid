# Antigravity Workspace Rules

This workspace follows the authoritative project rulebook in [rules.md](rules.md), the team roster & automated onboarding protocol in [TEAM.md](TEAM.md), and the concise project state in [context.md](context.md).

## Mandatory Session Startup
1. Read `TEAM.md`, `rules.md`, and `context.md` before making any changes.
2. When a team member gives their name (e.g., `Himesh`, `Chandu`, `Abhinav`, `Jyothi Prakash`, `Charan`), **automatically run the onboarding protocol in `TEAM.md` Section 3**:
   - Identify their Member ID, role, feature branch, owned agents, owned modules, assigned Task IDs, dependencies, and reviewer duties.
   - Check `git status` and `git branch -a`, explain their responsibilities clearly, and identify ready vs. blocked tasks.
   - When authorized to implement, explicitly switch to their assigned feature branch and merge required upstream branches (`main` and any unmerged prerequisite branch from `TEAM.md` Section 2) **into their feature branch**. Never discard uncommitted changes and stop immediately if merge conflicts occur.
3. Check `phases.md` and `architecture.md` for assigned task IDs, module owners, and canonical contracts.
4. Inspect existing files before creating or editing anything.

## Non-Negotiable Rules
- **Respect module ownership:** Do not modify another member's module without coordination. Shared contracts (`ResearchState`, API/SSE payloads, SQLite schema, `frontend/src/types/`) require Member 1 approval plus affected reviewers.
- **Scientific integrity:** Zero fabricated citations, authors, DOIs, or numerical results. Deterministic Python only for all statistics (no `exec`/`eval` on LLM output).
- **No unapproved technologies:** Do not introduce Supabase, PostgreSQL, Firebase, Redis, Celery, or Kubernetes.
- **No fake fallbacks or fake tests:** Report unexecuted checks explicitly as `NOT_RUN` with reason. Never imply an unimplemented backend or live LLM is connected.
- **Security:** Never hardcode or commit API keys, `.env`, SQLite `.db` files, raw uploaded datasets, or generated reports.
- **Pre-push change documentation (ALL TEAM MEMBERS):** Before running or recommending any `git push`, record changes in `docs/changelog.md` (branch, Task IDs, files changed, rationale, tests run, limitations, and what to expect next) and update `phases.md` / `context.md` if affected.
- **Guide and explain after completing work:** Always summarize what changed, what was verified, and **what to expect next**.
