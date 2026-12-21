# Implementation Phases, Task Ownership, and Progress Tracking

**Project:** AI-Powered Scientific Research Automation and Multi-Agent Collaboration Platform
**Strategy:** Dependency-based, UI-first initialization across seven logical phases.
**No Calendar Estimates:** This plan intentionally avoids dates, deadlines, weekly plans, or estimated hours.

> **Source of Truth:** This document tracks all five team members' responsibilities, individual task IDs, dependencies, reviewers, and verified status. Only mark tasks `COMPLETED` when verified by real execution.

---

## 1. Status Legend

- `NOT_STARTED` — Not yet begun
- `IN_PROGRESS` — Actively being worked on
- `BLOCKED` — Waiting on a dependency or decision
- `IN_REVIEW` — Implemented and awaiting reviewer approval
- `COMPLETED` — Verified against acceptance criteria and required tests

---

## 2. Five-Member Team Responsibility Matrix

> Single source of truth for real member names, feature branches, cross-branch merge dependencies, and the automated AI onboarding protocol: [TEAM.md](TEAM.md). *(Names are maintained in docs only—not changed in `frontend/` UI.)*

| Member | Name | Role | Feature Branch | Owned Agents | Primary Modules |
|---|---|---|---|---|---|
| **Member 1** | **Himesh** | Team Lead & Agentic AI Engineer *(Project Owner)* | `feature/orchestration` | `research_lead`, `hypothesis`, `critic` | `backend/app/agents/{research_lead,hypothesis,critic}.py`, `backend/app/graph/`, `backend/app/services/llm/`, shared `schemas/` |
| **Member 2** | **Chandu** | Data Science & Statistical Engineer | `feature/statistics` | `data`, `experiment` | `backend/app/agents/{data,experiment}.py`, `backend/app/services/statistics/`, statistical test fixtures |
| **Member 3** | **Abhinav** | Literature & Generative AI Engineer | `feature/literature-report` | `literature`, `report` | `backend/app/agents/{literature,report}.py`, `backend/app/services/literature/`, `backend/app/services/reports/` |
| **Member 4** | **Jyothi Prakash** | Frontend & UI/UX Engineer | `feature/frontend` | None (UI for all 7) | `frontend/src/app/`, `frontend/src/components/`, `frontend/src/hooks/`, `frontend/src/lib/`, `frontend/src/types/`, `frontend/tests/` |
| **Member 5** | **Charan** | Backend, Database & Deployment Engineer | `feature/backend` | None (runtime host) | `backend/app/main.py`, `backend/app/api/`, `backend/app/database/`, `backend/app/services/storage/`, `backend/app/core/`, `backend/Dockerfile`, Docker Compose |

### Mandatory Pre-Push Workflow (All Members)
Before pushing **any** branch update to GitHub, every member must document their changes in `docs/changelog.md` (and update `phases.md` / `context.md` if affected) per [rules.md Section 3](rules.md#3-mandatory-change-documentation-before-pushing-mandatory--all-team-members).

---

## 3. Seven Implementation Phases

### Phase 1: Project Foundation and Documentation *(Current Phase)*
- **Goal:** Inspect workspace, preserve official problem statement verbatim, author 6 core docs, establish minimal repo structure, build basic functional Next.js + React Flow UI foundation, validate frontend & docs, and prepare for manual initial push.
- **Completion Criteria:** Docs complete and consistent; basic UI functional and passing build/lint/typecheck; ownership & contracts clear; pending verifications recorded; **project owner reviews and approves baseline**; manual GitHub push completed separately by Member 1.

### Phase 2: Core Infrastructure
- **Goal:** Build LangGraph skeleton, `LLMProvider` abstraction (Groq/OpenAI/Anthropic/Ollama), FastAPI app shell, SQLite persistence & migrations, local file storage, literature API client, allowlisted statistical method registry, shared Pydantic schemas, and test harness.
- **Completion Criteria:** Core services run independently and expose agreed interfaces with unit tests passing.

### Phase 3: Independent Agent Development
- **Goal:** Implement all seven specialized agents with structured outputs, tool integrations, validation, and error handling.
- **Completion Criteria:** Each of the 7 agents passes standalone unit tests with valid Pydantic outputs.

### Phase 4: Multi-Agent Integration
- **Goal:** Connect all 7 agents in LangGraph with parallel `literature` + `data` execution, barrier sync, conditional Critic routing, bounded revision loops (`max_revisions = 2`), SQLite persistence, and graceful failure handling.
- **Completion Criteria:** End-to-end research question + dataset executes through the full graph and emits a grounded report.

### Phase 5: Full-Stack Integration
- **Goal:** Wire Next.js frontend to FastAPI REST APIs and SSE stream, connect React Flow to live statuses, add Recharts visualizations, full Literature/Hypothesis/Experiment/Critic/Report viewers, Markdown export, and Research History.
- **Completion Criteria:** Users can run, monitor, inspect, revisit, and export research workflows completely through the browser.

### Phase 6: Cross-Domain Research Validation
- **Goal:** Validate Education (UCI Student Performance), Environmental Science (UCI Air Quality), and Food Science (UCI Wine Quality) plus synthetic dataset flows; test significant, non-significant, and inconclusive outcomes.
- **Completion Criteria:** All 3 cases execute through the same domain-independent pipeline with zero fabricated citations or numbers.

### Phase 7: Testing, Refinement and Deployment
- **Goal:** Comprehensive unit/integration/E2E testing, malformed CSV & API-failure testing, offline fallback test, security review, UI/a11y polish, Docker backend containerization with persistent volumes, deployment docs, and final demo prep.
- **Completion Criteria:** Stable, reproducible, demonstrable platform with verified cases and documented limitations.

---

## 4. Detailed Individual Task Register

### Phase 1: Foundation Tasks

| Task ID | Description | Module | Owner | Priority | Prereq / Deps | Input → Output Contract | Deliverable | Acceptance Criteria | Required Tests | Reviewer | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `FOUNDATION-01` | Inspect workspace, files, tools, and Git status | Workspace root | Member 1 | High | None | Workspace → Inspection summary | Inspection report | Existing files, Node/Git versions, and non-Git state confirmed | CLI inspection | Member 5 | `COMPLETED` |
| `FOUNDATION-02` | Create 6 core docs (`PRD.md`, `architecture.md`, `design.md`, `rules.md`, `phases.md`, `context.md`) | Root `.md` | Member 1 | High | `FOUNDATION-01` | Official prompt → 6 mutually consistent docs | 6 core Markdown files | Verbatim official statement, all 7 agents, 5 members, contracts, Mermaid diagrams, zero calendar dates | Consistency review | Member 2, 3, 4, 5 | `COMPLETED` |
| `FOUNDATION-03` | Establish repo foundation (`README.md`, `.gitignore`, `.env.example`, `AGENTS.md`, `backend/README.md`, `docs/changelog.md`) | Root / `backend/` / `docs/` | Member 1 | High | `FOUNDATION-02` | Architecture rules → Safe config & docs | Base config files | No secrets, safe ignores, pre-push changelog template, workspace rules active | File & ignore audit | Member 5 | `COMPLETED` |
| `FOUNDATION-04` | Build basic Next.js + React Flow UI foundation (6 routes, shell, empty states, local CSV preview, synthetic config UI) | `frontend/` | Member 1 (handed off to M4) | High | `FOUNDATION-02` | `design.md` → Working basic UI | `frontend/` app | All 6 routes work, React Flow renders 7 nodes + parallel & revision edges, no fake results/backend | `tsc`, `lint`, `build`, smoke check | Member 4 | `BLOCKED` |
| `FOUNDATION-05` | Project owner review, manual Git init/commit/push to `main`, and creation of 5 feature branches | GitHub / `main` | Member 1 | High | `FOUNDATION-03`, `FOUNDATION-04` | Validated baseline → Remote `main` + 5 branches | Approved Git baseline | Baseline pushed and branch protection configured manually by owner | Owner review | Team | `NOT_STARTED` |

---

### Member 1 — Himesh Tasks (`feature/orchestration`) — Team Lead & Agentic AI Engineer

| Task ID | Description | Module | Priority | Prereq / Deps | Input → Output Contract | Deliverable | Acceptance Criteria | Required Tests | Reviewer | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| `ORCH-01` | Define canonical Pydantic schemas (`ResearchState`, agent I/O, enums, error/warning envelopes) | `backend/app/schemas/` | High | `FOUNDATION-05` | `architecture.md` → Typed Pydantic v2 models | Shared schemas package | Matches all canonical fields and enums; JSON-serializable (`NaN`→`null`) | Schema validation unit tests | M2, M3, M5 | `NOT_STARTED` |
| `ORCH-02` | Build `LLMProvider` abstraction + Groq, OpenAI, Anthropic, and Ollama offline adapters | `backend/app/services/llm/` | High | `ORCH-01` | Env config + prompt + Pydantic schema → `StructuredLLMResult` | Unified LLM service | Zero hardcoded keys; bounded retries, timeouts, rate-limit handling, optional failover | Mocked provider tests + authorized live smoke check where keys exist | Member 5 | `NOT_STARTED` |
| `ORCH-03` | Implement Research Lead Agent (`research_lead`) | `backend/app/agents/research_lead.py` | High | `ORCH-01`, `ORCH-02` | Question + context + metadata → `ResearchPlan` | Research Lead node | Validates scope, flags unsupported/ambiguous questions | Unit tests (valid, ambiguous, unsupported) | Member 2 | `NOT_STARTED` |
| `ORCH-04` | Implement Hypothesis Agent (`hypothesis`) | `backend/app/agents/hypothesis.py` | High | `ORCH-01`, `ORCH-02` | Plan + literature + profile → `HypothesisSpec` | Hypothesis node | Generates H0/H1, vars, confounders, pre-registered alpha, method rationale | Unit tests (testable & untestable cases) | Member 2 | `NOT_STARTED` |
| `ORCH-05` | Implement Critic Agent (`critic`) with deterministic rule checks | `backend/app/agents/critic.py` | High | `ORCH-01`, `ORCH-02` | Plan + lit + hypothesis + exp + citations → `CriticReview` | Critic node | Catches fake DOIs, wrong p-values, causal overclaims; emits valid `CriticDecision` | Planted-error evaluation tests | Member 3 | `NOT_STARTED` |
| `ORCH-06` | Assemble LangGraph workflow (parallel `lit`/`data`, barrier, conditional Critic routing, `max_revisions = 2`) | `backend/app/graph/` | High | `ORCH-03–05`, `STAT-04–05`, `LIT-03`, `REPORT-02` | `ResearchState` → Compiled runnable graph | Complete graph orchestration | Parallel merge works cleanly; revisions capped at 2; limited report fallback works | Graph transition & bounded loop tests | Member 5 | `NOT_STARTED` |

---

### Member 2 — Chandu Tasks (`feature/statistics`) — Data Science & Statistical Engineer

| Task ID | Description | Module | Priority | Prereq / Deps | Input → Output Contract | Deliverable | Acceptance Criteria | Required Tests | Reviewer | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| `STAT-01` | Build CSV validator, profiler, and preprocessing pipeline | `backend/app/services/statistics/data_prep.py` | High | `ORCH-01` | CSV path → `DatasetProfile` + cleaned CSV + log | Data prep service | Handles missing values, sentinel codes, duplicates, outliers; preserves raw file | Malformed CSV & edge-case unit tests | Member 5 | `NOT_STARTED` |
| `STAT-02` | Build clearly labeled synthetic dataset generator | `backend/app/services/statistics/synthetic.py` | Medium | `ORCH-01` | `SyntheticDatasetConfig` → CSV + `source_type: SYNTHETIC` | Synthetic generator | Deterministic with seed; always labeled `SYNTHETIC` | Seed reproducibility & schema tests | Member 1 | `NOT_STARTED` |
| `STAT-03` | Implement allowlisted statistical method registry (descriptive, Pearson, Spearman, OLS, t-test, ANOVA, Welch, Kruskal-Wallis, linear reg) | `backend/app/services/statistics/registry.py` | High | `ORCH-01` | Method ID + df + params → `ExperimentResult` + chart JSON | Stats registry | No `exec`/`eval`; computes p-value, effect size, CI, assumption checks, HC3 option | Numerical reference tests (`1e-6` tolerance) | Member 1 | `NOT_STARTED` |
| `STAT-04` | Implement Data Agent (`data`) | `backend/app/agents/data.py` | High | `STAT-01`, `STAT-02` | Dataset ref + plan → `DataResult` | Data agent node | Profiles dataset, logs preprocessing, produces EDA chart data | Agent unit tests with fixtures | Member 1 | `NOT_STARTED` |
| `STAT-05` | Implement Experiment Agent (`experiment`) | `backend/app/agents/experiment.py` | High | `STAT-03`, `ORCH-02` | Cleaned dataset + `HypothesisSpec` → `ExperimentResult[]` | Experiment agent node | Calls allowlisted registry only; records full reproducibility metadata | Significant, non-significant, and assumption-violation tests | Member 1 | `NOT_STARTED` |

---

### Member 3 — Abhinav Tasks (`feature/literature-report`) — Literature & Generative AI Engineer

| Task ID | Description | Module | Priority | Prereq / Deps | Input → Output Contract | Deliverable | Acceptance Criteria | Required Tests | Reviewer | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| `LIT-01` | Build literature API adapter (provisional: OpenAlex + Crossref DOI verification) | `backend/app/services/literature/client.py` | High | `ORCH-01` | Search query → Normalized paper list | Literature client | Handles rate limits, timeouts, dedup, abstract-only flag, API outage gracefully | Mocked HTTP + outage tests | Member 1 | `NOT_STARTED` |
| `LIT-02` | Build citation registry & verification validator | `backend/app/services/literature/citations.py` | High | `LIT-01` | Papers → Immutable `[SRC_###]` registry | Citation validator | Blocks unknown `[SRC_###]` IDs and unverifiable DOIs | Fake-DOI & dedup unit tests | Member 1 | `NOT_STARTED` |
| `LIT-03` | Implement Literature Agent (`literature`) | `backend/app/agents/literature.py` | High | `LIT-01`, `LIT-02`, `ORCH-02` | Question + plan → `LiteratureResult` | Literature agent node | Returns ranked verified papers, gaps, and explicit coverage limits | Agent unit tests (live optional + mocked) | Member 1 | `NOT_STARTED` |
| `REPORT-01` | Build 16-section scientific Markdown report renderer & citation resolver | `backend/app/services/reports/renderer.py` | High | `ORCH-01`, `LIT-02` | Structured report data + registry → Sanitized `.md` | Report renderer | All 16 sections present; `[SRC_###]` resolved by code; missing metrics say `"not computed"` | Snapshot & missing-citation tests | Member 5 | `NOT_STARTED` |
| `REPORT-02` | Implement Report Agent (`report`) | `backend/app/agents/report.py` | High | `REPORT-01`, `ORCH-02` | All upstream outputs → `ReportArtifact` | Report agent node | Handles both `APPROVED` and `COMPLETED_WITH_LIMITATIONS` reports truthfully | Agent tests (normal + limited report) | Member 1 | `NOT_STARTED` |

---

### Member 4 — Jyothi Prakash Tasks (`feature/frontend`) — Frontend & UI/UX Engineer

| Task ID | Description | Module | Priority | Prereq / Deps | Input → Output Contract | Deliverable | Acceptance Criteria | Required Tests | Reviewer | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| `UI-01` | Refine shared types, typed REST API client, and base design system | `frontend/src/types/`, `lib/` | High | `FOUNDATION-05`, `API-01` | OpenAPI / `architecture.md` → Typed client | API client layer | Strict TS types match backend contracts; graceful error parsing | Typecheck + unit tests | Member 5 | `NOT_STARTED` |
| `UI-02` | Connect New Research (`/new`) to real CSV upload & synthetic generation APIs | `frontend/src/app/new/` | High | `UI-01`, `API-02` | Form inputs → `dataset_id` + `session_id` | Live submission flow | Validates size/type, clearly flags synthetic datasets, navigates to workspace | Form & error-state tests | Member 5 | `NOT_STARTED` |
| `UI-03` | Implement SSE consumer hook + live React Flow status updates | `frontend/src/hooks/`, `components/agents/` | High | `UI-01`, `SSE-01` | SSE stream → Live `AgentStatus` & timeline | Live workspace graph | Reconnects via `Last-Event-ID`, deduplicates events, reconciles terminal state | Mock SSE stream tests | Member 1 | `NOT_STARTED` |
| `UI-04` | Build Literature, Dataset, Hypotheses, Experiments (Recharts), Critic, and Report viewers + Markdown export | `frontend/src/components/research/`, `charts/` | High | `UI-01`, `API-03` | Backend JSON → Interactive tabs | Complete research viewers | Zero hardcoded science data; sanitized Markdown; labeled axes/CIs | Component & build tests | Member 3 | `NOT_STARTED` |
| `UI-05` | Wire Research History (`/history`), Reports (`/reports`), responsive & a11y polish | `frontend/src/app/` | Medium | `UI-01`, `API-03` | Session list → Filterable history & library | Complete multipage UI | Keyboard-accessible, responsive desktop/mobile, clean empty/error states | Build, lint, manual a11y check | Member 1 | `NOT_STARTED` |

---

### Member 5 — Charan Tasks (`feature/backend`) — Backend, Database & Deployment Engineer

| Task ID | Description | Module | Priority | Prereq / Deps | Input → Output Contract | Deliverable | Acceptance Criteria | Required Tests | Reviewer | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| `DB-01` | Implement SQLite schema, migrations, WAL mode, and modular repository interfaces | `backend/app/database/` | High | `ORCH-01` | `architecture.md` ER diagram → SQLite repos | Persistence layer | Foreign keys ON, parameterized SQL, atomic transactions, all 9 tables | Repo CRUD & constraint tests | Member 1 | `NOT_STARTED` |
| `DB-02` | Implement session-isolated local file storage service with path-traversal guard | `backend/app/services/storage/` | High | `ORCH-01` | File stream + `session_id` → Safe storage path | File storage service | Blocks `..`/absolute paths, enforces size limits, isolates sessions | Path-traversal & limit tests | Member 2 | `NOT_STARTED` |
| `API-01` | Scaffold FastAPI app, config loader, error envelope, CORS, and `/api/v1/health` | `backend/app/main.py`, `core/` | High | `ORCH-01` | Env vars → Running FastAPI app | Backend app shell | No secrets exposed; standardized JSON error envelope | Health & error-handler tests | Member 1 | `NOT_STARTED` |
| `API-02` | Implement dataset upload, synthetic generation, and preview endpoints | `backend/app/api/datasets.py` | High | `API-01`, `DB-01`, `DB-02`, `STAT-01` | Multipart CSV / config → `dataset_id` + preview | Datasets API | Validates MIME/ext/size, stores hash, returns safe preview | Upload & malformed CSV tests | Member 2 | `NOT_STARTED` |
| `API-03` | Implement session lifecycle, execution, agent outputs, statistics, report, and Markdown export endpoints | `backend/app/api/sessions.py` | High | `API-01`, `DB-01`, `ORCH-06` | REST requests → Persisted outputs / `.md` | Sessions & Reports API | Enforces valid state transitions; clean `404`/`409` handling | API integration tests | Member 4 | `NOT_STARTED` |
| `SSE-01` | Implement SSE streaming endpoint with `workflow_events` persistence & `Last-Event-ID` replay | `backend/app/api/events.py` | High | `DB-01`, `API-03` | `session_id` + `Last-Event-ID` → `text/event-stream` | Live SSE service | Ordered replay, no duplicate loss, closes cleanly on terminal events | Replay & disconnect tests | Member 4 | `NOT_STARTED` |
| `DEPLOY-01` | Create `backend/Dockerfile` and Docker Compose config with persistent volumes | `backend/Dockerfile`, `docker-compose.yml` | Medium | `API-03`, `SSE-01` | App + env template → Container image | Containerized backend | Non-root user, persistent SQLite + storage volumes, no baked secrets | Clean build & restart persistence test | Member 1 | `NOT_STARTED` |

---

### Cross-Member Integration & Validation Tasks (Phases 6–7)

| Task ID | Description | Owner | Prereq / Deps | Acceptance Criteria | Reviewer | Status |
|---|---|---|---|---|---|---|
| `INTEGRATION-01` | End-to-end backend + LangGraph + SQLite + SSE integration | Member 5 + Member 1 | `ORCH-06`, `API-03`, `SSE-01` | Full graph run persists all artifacts and streams events cleanly | Member 2, 3 | `NOT_STARTED` |
| `INTEGRATION-02` | Full-stack Next.js ↔ FastAPI live workflow verification | Member 4 + Member 5 | `UI-02–05`, `INTEGRATION-01` | Complete browser run from submission to Markdown export | Member 1 | `NOT_STARTED` |
| `TEST-01` | Case 1 Education (UCI Student Performance) end-to-end validation | Member 2 + Member 1 | `INTEGRATION-02` | Genuine literature, dynamic H0/H1, verified stats, non-causal framing | Member 3 | `NOT_STARTED` |
| `TEST-02` | Case 2 Environmental Science (UCI Air Quality) end-to-end validation | Member 2 + Member 3 | `INTEGRATION-02` | Sentinel codes handled, autocorrelation checked/noted, report valid | Member 1 | `NOT_STARTED` |
| `TEST-03` | Case 3 Food Science (UCI Wine Quality) end-to-end validation | Member 2 + Member 1 | `INTEGRATION-02` | Pre-defined groups, ANOVA/Welch/Kruskal-Wallis accurate, effect sizes reported | Member 3 | `NOT_STARTED` |
| `TEST-04` | Resilience, security, offline fallback, and malformed-input suite | Member 5 + All | `INTEGRATION-02` | Malformed CSV, API outage, 429 quota, offline fallback, path traversal all handled gracefully | Member 1 | `NOT_STARTED` |

---

## 5. Critical Dependency Path

```text
FOUNDATION-01 → FOUNDATION-02 → FOUNDATION-03/04 → FOUNDATION-05 (manual push & branches)
  → ORCH-01 (frozen shared schemas)
    → [Parallel] ORCH-02, STAT-01–03, LIT-01–02, DB-01–02, API-01
    → [Parallel] ORCH-03–05, STAT-04–05, LIT-03, REPORT-01–02
    → ORCH-06 (compiled LangGraph)
    → API-02/03 + SSE-01 → INTEGRATION-01
    → UI-01–05 → INTEGRATION-02
    → TEST-01/02/03/04 + DEPLOY-01
```

---

## 6. Risk Register (Execution)

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Shared schema churn blocks parallel work | Medium | High | Freeze `ORCH-01` early; require PR review from affected owners |
| Missing paid OpenAI/Anthropic keys | High | Medium | Test primary flow with Groq/Ollama; document untested live adapters honestly |
| External literature API throttling | Medium | Medium | Cache responses, respect polite pools, degrade gracefully with warning |
| Dataset schema surprises | Medium | Medium | Verify all 3 UCI datasets before Phase 6 validation |
| Skipping pre-push changelog documentation | Medium | Medium | Enforce `rules.md` Section 3 during PR review |

---

## 7. Phase 1 Progress Checklist

- [x] Workspace inspection complete (`FOUNDATION-01`)
- [x] Six core documentation files created (`FOUNDATION-02`)
- [x] Repository foundation & workspace rules finalized (`FOUNDATION-03`)
- [ ] Basic Next.js + React Flow frontend built and validated (`FOUNDATION-04` — code written & ESLint passes; blocked on clean `npm install` to complete `next` package `.bin`/`.d.ts` files for `typecheck` and `build`)
- [ ] Project owner review, manual Git push, and 5 feature branches (`FOUNDATION-05`)
