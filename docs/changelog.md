# Project Change Log (Mandatory Pre-Push Documentation)

> **Rule ([rules.md Section 3](../rules.md#3-mandatory-change-documentation-before-pushing-mandatory--all-team-members)):** Every team member **must** add an entry below **before** pushing changes to GitHub. Pull requests without a matching change log entry should be returned for revision.

## Entry Template

```markdown
### [Branch Name] — Task ID(s) — Short Title
- **Author:** Member X
- **Files Created / Modified / Deleted:** ...
- **What Changed & Why:** ...
- **Contracts / Env / Dependency Changes:** None | details
- **Tests Executed:**
  - `command` → `PASS` | `FAIL` | `NOT_RUN (reason)`
- **Known Limitations / Follow-ups:** ...
- **What to Expect Next (for reviewers & dependent members):** ...
```

---

## Entries

### [feature/orchestration] — `ORCH-01` — Canonical Pydantic v2 Schemas & Unit Tests
- **Author:** Member 1 (Himesh)
- **Files Created / Modified:**
  - Created: `backend/app/__init__.py`
  - Created: `backend/app/schemas/__init__.py`
  - Created: `backend/app/schemas/base.py` (`CanonicalModel`, `sanitize_json_numbers`, `utc_now_iso`, `new_uuid`)
  - Created: `backend/app/schemas/enums.py` (`AgentId`, `AgentStatus`, `SessionStatus`, `CriticDecision`, `DatasetSourceType`, `EventType`, `SeverityLevel`, `StatisticalMethodId`, `SyntheticPreset`, `NoiseLevel`)
  - Created: `backend/app/schemas/envelopes.py` (`ErrorDetail`, `ErrorEnvelope`, `ErrorRecord`, `WarningRecord`, `ExecutionEvent`, `LLMMetadata`, `ReproducibilityMeta`)
  - Created: `backend/app/schemas/artifacts.py` (`ResearchPlan`, `ColumnProfile`, `DatasetProfile`, `PreprocessingStep`, `SyntheticDatasetConfig`, `ChartSeries`, `DataResult`, `CitationRecord`, `PaperRecord`, `LiteratureSummary`, `LiteratureResult`, `AnalysisPlan`, `HypothesisSpec`, `ConfidenceInterval`, `AssumptionCheck`, `StatisticalTestResult`, `RegressionMetrics`, `ExperimentResult`, `CriticIssue`, `CriticReview`, `ReportSection`, `ReportArtifact`)
  - Created: `backend/app/schemas/state.py` (`ResearchState`, `create_initial_state`, `default_agent_statuses`)
  - Created: `backend/tests/test_schemas.py` (9 unit tests)
  - Modified: `phases.md`, `context.md`, `docs/changelog.md`
- **What Changed & Why:** Implemented the frozen canonical shared Pydantic v2 contract package (`ORCH-01`) matching `architecture.md` Sections 4–6, 9, 11, and 12, and aligned with `frontend/src/types/research.ts`. All models inherit from `CanonicalModel` (`extra="forbid"`, `validate_assignment=True`, recursive `NaN`/`Inf`/`-Inf` → `None` sanitization, `ser_json_inf_nan="null"`). Added strict `SRC_###` citation regex validation and statistical bounds validation.
- **Contracts / Env / Dependency Changes:** Introduces the canonical `backend/app/schemas/` package using existing Pydantic `2.13.5` (no new packages installed). No env var changes.
- **Tests Executed:**
  - `C:\Users\HIMESH\AppData\Local\Python\bin\python.exe -m unittest discover -s backend/tests -v` → `PASS` (9/9 tests passed in 0.003s)
  - `pytest` → `NOT_RUN` (`pytest` not installed yet in global Python 3.14.6; tests are pytest-compatible and verified with stdlib `unittest`)
- **Known Limitations / Follow-ups:**
  - `ORCH-01` is marked `IN_REVIEW` pending review from Members 2 (Chandu), 3 (Abhinav), and 5 (Charan).
  - `backend/app/graph/` LangGraph reducer annotations (parallel append/merge reducers) will be implemented in `ORCH-06`.
  - `git fetch origin` inside the sandbox hit a `.git/FETCH_HEAD` permission error; sync with `origin/main` manually if needed before pushing.
- **What to Expect Next (for reviewers & dependent members):**
  1. Members 2, 3, and 5 review `backend/app/schemas/` and approve `ORCH-01` (or flag any missing field before freezing).
  2. Himesh pushes `feature/orchestration` and proceeds to **`ORCH-02`** (`LLMProvider` abstraction + Groq/OpenAI/Anthropic/Ollama adapters).
  3. Once `ORCH-01` is reviewed/merged (or pulled from `feature/orchestration`), Chandu (`STAT-01`–`03`), Abhinav (`LIT-01`–`02`), and Charan (`DB-01`–`02`, `API-01`) can start parallel Phase 2 work.

### [Phase 1 Baseline Update] — `FOUNDATION-02` / `FOUNDATION-04` — Set Application Name to Research Grid
- **Author:** Member 1 (Himesh)
- **Files Modified:** `PRD.md`, `architecture.md`, `design.md`, `context.md`, `README.md`, `frontend/src/app/layout.tsx`, `frontend/src/app/page.tsx`, `frontend/src/components/layout/AppShell.tsx`, `docs/changelog.md`
- **What Changed & Why:** Updated the application name from the placeholder `"Research Workspace"` to **"Research Grid"**. Kept the `/workspace` route label as `"Research Workspace"` so navigation remains distinct from the brand name.
- **Contracts / Env / Dependency Changes:** None.
- **Tests Executed:**
  - `npm --prefix frontend run lint` → `NOT_RUN` (awaiting user's clean `node_modules` check / quick re-run after rename)
  - `npm --prefix frontend run typecheck` & `build` → `NOT_RUN` (blocked until clean `node_modules` install completes)
- **Known Limitations / Follow-ups:** Verify the renamed UI renders cleanly after `npm install` + `npm run build` + `npm run dev`.
- **What to Expect Next:** Run the clean reinstall/build checks in `frontend/` and then proceed to `FOUNDATION-05` (manual Git init, push to `main`, create 5 feature branches).

### [Phase 1 Baseline Update] — `FOUNDATION-02` / `FOUNDATION-03` — Team Roster & Automated AI Onboarding Protocol
- **Author:** Member 1 (Himesh)
- **Files Created / Modified:**
  - Created: `TEAM.md` (single source of truth for names, branches, cross-branch merge map, and AI onboarding protocol)
  - Modified: `AGENTS.md`, `rules.md`, `context.md`, `README.md`, `phases.md`, `PRD.md`, `architecture.md`, `design.md`, `docs/changelog.md`
  - **Untouched:** `frontend/` (UI continues using neutral `Member 1`–`Member 5` identifiers as requested)
- **What Changed & Why:** Recorded official team member names (Himesh, Chandu, Abhinav, Jyothi Prakash, Charan) centrally in `TEAM.md` to avoid merge conflicts across docs, and codified the automated onboarding + explicit branch switching/upstream merging protocol for every team member who clones the repo.
- **Contracts / Env / Dependency Changes:** None.
- **Tests Executed:** Documentation-only update; frontend checks not re-run (`NOT_RUN — no code changed in frontend/`).
- **Known Limitations / Follow-ups:**
  - `FOUNDATION-04` clean `npm install` + `typecheck` + `build` verification still pending.
  - Automated branch switching/merging activates once Himesh completes `FOUNDATION-05` (manual `git init`, push to `main`, create 5 feature branches).
- **What to Expect Next:**
  1. Complete clean `npm install` in `frontend/` and verify `typecheck`, `lint`, and `build` pass.
  2. Himesh initializes Git, pushes `main`, and creates the 5 feature branches.
  3. Any team member can then clone, tell their AI assistant their name, and get their exact tasks, branch switch, upstream merges, and guided implementation automatically.

### [Phase 1 Baseline] — `FOUNDATION-01`, `FOUNDATION-02`, `FOUNDATION-03`, `FOUNDATION-04` — Initial Documentation & Basic UI Foundation
- **Author:** Member 1 (Project Owner, assisted initialization)
- **Files Created:**
  - Core docs: `PRD.md`, `architecture.md`, `design.md`, `rules.md`, `phases.md`, `context.md`
  - Repo foundation: `README.md`, `AGENTS.md`, `.env.example`, `.gitignore`, `backend/README.md`, `docs/changelog.md`
  - Frontend foundation: `frontend/` (Next.js App Router, TypeScript, Tailwind CSS, React Flow `@xyflow/react`, Lucide React)
- **What Changed & Why:** Established the authoritative documentation suite, canonical shared contracts, 5-member task ownership, mandatory pre-push documentation policy, and a clean Foundation Mode web UI before creating feature branches.
- **Contracts / Env / Dependency Changes:** Created `.env.example` template; installed frontend-only dependencies in `frontend/`.
- **Tests Executed:**
  - `npm --prefix frontend run lint` → `PASS` (exit 0)
  - `npm --prefix frontend run typecheck` → `FAIL` (exit 2 — `node_modules/next` missing `.d.ts` files due to incomplete `npm install`)
  - `npm --prefix frontend run build` → `FAIL` (exit 1 — `'next'` missing from `.bin/`; found temp `.next-FIV3yBTQ` files from interrupted install)
  - Browser / dev server smoke checks → `NOT_RUN` (blocked until clean `npm install` completes)
- **Known Limitations / Follow-ups:**
  - No backend, SQLite DB, SSE stream, or AI agents implemented yet (Phases 2–5).
  - Workspace is not yet a Git repository; manual `git init`, commit, push, and branch creation belong to Member 1.
- **What to Expect Next (for reviewers & dependent members):**
  1. Member 1 reviews this baseline and pushes it to `main` on GitHub.
  2. Create the five feature branches (`feature/orchestration`, `feature/statistics`, `feature/literature-report`, `feature/frontend`, `feature/backend`) from `main`.
  3. Phase 2 begins with `ORCH-01` (shared Pydantic schemas) unblocking parallel backend/service work.
