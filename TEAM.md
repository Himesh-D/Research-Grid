# Team Roster, Ownership & Automated AI Onboarding Protocol

> **Single Source of Truth:** This file is the authoritative mapping of real team member names, roles, feature branches, owned modules, and cross-branch merge dependencies. Keep names maintained **here first** to avoid merge conflicts across documents.
>
> **Important:** Team member names are maintained in documentation only. The application UI (`frontend/`) currently uses neutral `Member 1`–`Member 5` identifiers until UI updates are approved.

---

## 1. Team Roster & Branch Mapping

| ID | Name | Role | Feature Branch | Owned Agents | Primary Modules |
|---|---|---|---|---|---|
| **Member 1** | **Himesh** | Team Lead & Agentic AI Engineer *(Project Owner)* | `feature/orchestration` | `research_lead`, `hypothesis`, `critic` | `backend/app/agents/{research_lead,hypothesis,critic}.py`, `backend/app/graph/`, `backend/app/services/llm/`, shared `backend/app/schemas/` |
| **Member 2** | **Chandu** | Data Science & Statistical Engineer | `feature/statistics` | `data`, `experiment` | `backend/app/agents/{data,experiment}.py`, `backend/app/services/statistics/`, statistical test fixtures |
| **Member 3** | **Abhinav** | Literature & Generative AI Engineer | `feature/literature-report` | `literature`, `report` | `backend/app/agents/{literature,report}.py`, `backend/app/services/literature/`, `backend/app/services/reports/` |
| **Member 4** | **Jyothi Prakash** | Frontend & UI/UX Engineer | `feature/frontend` | None (UI for all 7) | `frontend/src/app/`, `frontend/src/components/`, `frontend/src/hooks/`, `frontend/src/lib/`, `frontend/src/types/`, `frontend/tests/` |
| **Member 5** | **Charan** | Backend, Database & Deployment Engineer | `feature/backend` | None (runtime host) | `backend/app/main.py`, `backend/app/api/`, `backend/app/database/`, `backend/app/services/storage/`, `backend/app/core/`, `backend/Dockerfile`, Docker Compose |

---

## 2. Cross-Branch Dependency & Merge Map

Some branches depend on work built in other branches. **Always sync from `main` first**, and merge upstream feature branches only when a prerequisite task has not yet been merged into `main`.

| Branch (Owner) | Must Pull / Merge From | When Needed | Why |
|---|---|---|---|
| `feature/orchestration` (Himesh) | `main` | Always before starting | Owns shared schemas (`ORCH-01`) — everyone else depends on this |
| `feature/statistics` (Chandu) | `main`, then `feature/orchestration` (if `ORCH-01`/`ORCH-02` not yet on `main`) | Before `STAT-01`–`STAT-05` | Needs `ResearchState`, Pydantic schemas, and `LLMProvider` |
| `feature/literature-report` (Abhinav) | `main`, then `feature/orchestration` (if `ORCH-01`/`ORCH-02` not yet on `main`) | Before `LIT-01`–`LIT-03`, `REPORT-01`–`REPORT-02` | Needs `ResearchState`, Pydantic schemas, and `LLMProvider` |
| `feature/frontend` (Jyothi Prakash) | `main`, then `feature/backend` (if `API-01`–`API-03`/`SSE-01` not yet on `main`) | Before `UI-01`–`UI-05` live wiring | Needs REST API & SSE response contracts |
| `feature/backend` (Charan) | `main`, then `feature/orchestration` (`ORCH-01`/`ORCH-06`), `feature/statistics` (`STAT-01`/`STAT-02`), `feature/literature-report` (`REPORT-01`) | Before `DB-01`, `API-02`, `API-03`, `INTEGRATION-01` | Hosts FastAPI routes, LangGraph workflow, dataset validator, and report export |

### Conflict-Prevention Rules
1. **Single-owner edits only:** Never edit files outside your owned module column above without coordinating with the owner.
2. **Do not duplicate the roster:** Update names/roles here (`TEAM.md`) first; reference `TEAM.md` from other docs.
3. **Never auto-resolve conflicts silently:** If a `git merge` produces conflicts, stop immediately, show the conflicting files, and ask the user how to proceed.
4. **Never force-push or push directly to `main`.**
5. **Merge per milestone, not all at the end:** Open reviewed PRs into `main` at each milestone (starting with `ORCH-01`). After a milestone is merged, sync your feature branch from `origin/main` so dependent work stays aligned and shared doc conflicts stay minimal. Recommended dependent merge order: `feature/orchestration` (`ORCH-01`/`ORCH-02`) → `feature/statistics` & `feature/literature-report` → `feature/orchestration` (`ORCH-06`) → `feature/backend` → `feature/frontend`.

---

## 3. Automated AI Onboarding & Work Protocol

When **any** team member clones this repo, gives their name (e.g., *"I am Chandu, analyse and list my tasks"*), and asks the AI assistant to guide or build their work, the AI assistant **MUST** execute these steps automatically:

1. **Identify the Member:** Match the given name against Section 1 (`Himesh`, `Chandu`, `Abhinav`, `Jyothi Prakash`, `Charan`).
2. **Load Context:** Read `TEAM.md`, `rules.md`, `context.md`, `phases.md`, and the relevant sections of `architecture.md`.
3. **Inspect Git State:** Run `git status` and `git branch -a`. Never discard uncommitted user changes.
4. **Analyse & Explain Responsibilities:** Clearly present:
   - Role, owned agents, and owned modules.
   - All assigned Task IDs from `phases.md` grouped by status (`NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, `IN_REVIEW`, `COMPLETED`).
   - Tasks ready to start right now vs. tasks waiting on another member's branch.
   - Which PRs they are responsible for reviewing.
5. **Explicit Branch Switching & Upstream Merging (When Authorized to Implement):**
   - Switch to the member's assigned feature branch (`git checkout <branch>` or create from `main` if it does not exist yet).
   - Run `git fetch origin` (when a remote exists).
   - Merge required upstream branch changes (`origin/main`, and any unmerged prerequisite feature branch from Section 2) **into their assigned feature branch** so they have the dependencies they need.
   - **Tell the user explicitly** every branch switch and merge performed (and stop for confirmation if there are uncommitted changes or merge conflicts).
6. **Implement Strictly Within Scope:** Make changes **only** inside that member's owned modules, following `architecture.md` contracts and `rules.md`.
7. **Verify & Document Before Pushing:**
   - Run the relevant tests/checks and report actual `PASS` / `FAIL` / `NOT_RUN`.
   - Record changes in `docs/changelog.md` (branch, Task IDs, files changed, rationale, tests run, limitations, and **what to expect next**).
   - Update `phases.md` / `context.md` if task status or project state changed.
8. **Guide Clearly After Every Step:** Always explain what changed, what was verified, what branch they are on, and **what to expect next** (including which teammate's PR or merge comes after theirs).

> **Safety Note:** During Phase 1 initialization, Git is not yet initialized—automated branch switching and merging begin after **Himesh (Member 1)** completes `FOUNDATION-05` (manual `git init`, initial push to `main`, and feature branch creation).
