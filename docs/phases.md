# Implementation Phases, Task Split, and Progress Tracking

**Project:** AI-Powered Scientific Research Automation and Multi-Agent Collaboration Platform
**Strategy:** Dependency-based execution on **`main`**, cleanly split into **Backend (`backend/`)** and **Frontend (`frontend/`)** tracks.
**No Calendar Estimates:** This plan intentionally avoids dates, deadlines, weekly plans, or estimated hours.

> **Source of Truth:** Only mark tasks `COMPLETED` when verified by real execution.

---

## 1. Status Legend

- `NOT_STARTED` — Not yet begun
- `IN_PROGRESS` — Actively being worked on
- `BLOCKED` — Waiting on a dependency or decision
- `IN_REVIEW` — Implemented and verified locally, awaiting final check/integration
- `COMPLETED` — Verified against acceptance criteria and required tests

---

## 2. Seven Implementation Phases

1. **Phase 1: Project Foundation & Documentation** — Core docs, repo config, frontend foundation, Git baseline. *(Completed)*
2. **Phase 2: Core Backend Infrastructure** — Shared schemas, `LLMProvider`, stats registry, literature client, SQLite, storage, FastAPI shell. *(Completed)*
3. **Phase 3: Specialized AI Agents** — All 7 agents implemented with structured outputs and deterministic checks. *(Completed — all 7 agents unit-tested)*
4. **Phase 4: Multi-Agent Orchestration** — Full workflow graph (`ORCH-06`) with parallel `literature` + `data`, barrier sync, bounded Critic revision loop (`max_revisions = 2`), SQLite checkpointing. *(Completed)*
5. **Phase 5: Full-Stack Integration** — FastAPI REST + SSE wired to Next.js frontend. *(Backend API/SSE completed; Frontend `UI-01`–`05` wiring next)*
6. **Phase 6: Cross-Domain Research Validation** — UCI Student Performance, UCI Air Quality, UCI Wine Quality + synthetic fixtures. *(Planned)*
7. **Phase 7: Testing, Refinement & Deployment** — Resilience/security testing, a11y polish, Docker containerization, final demo prep. *(Planned)*

---

## 3. Backend Track (`backend/`)

### 3.1 Core Services & All 7 Agents (Implemented)

| Task ID | Description | Module | Priority | Prereq / Deps | Required Tests | Status |
|---|---|---|---|---|---|---|
| `FOUNDATION-01` | Inspect workspace, files, tools, and Git status | Workspace root | High | None | CLI inspection | `COMPLETED` |
| `FOUNDATION-02` | Create 6 core docs (`PRD.md`, `architecture.md`, `design.md`, `rules.md`, `phases.md`, `context.md`) | Root `.md` | High | `FOUNDATION-01` | Consistency review | `COMPLETED` |
| `FOUNDATION-03` | Establish repo foundation (`README.md`, `.gitignore`, `.env.example`, `AGENTS.md`, `backend/README.md`, `docs/changelog.md`) | Root / `backend/` / `docs/` | High | `FOUNDATION-02` | File & ignore audit | `COMPLETED` |
| `FOUNDATION-05` | Initial Git baseline pushed to `main` (and subsequent merge/prune consolidation) | GitHub / `main` | High | `FOUNDATION-03` | `git ls-remote` verified | `COMPLETED` |
| `ORCH-01` | Canonical Pydantic v2 schemas (`ResearchState`, agent I/O, enums, envelopes) | `backend/app/schemas/` | High | `FOUNDATION-05` | 9/9 `unittest` PASS | `COMPLETED` |
| `ORCH-02` | `LLMProvider` abstraction + Groq, OpenAI, Anthropic, Ollama adapters & failover | `backend/app/services/llm/` | High | `ORCH-01` | 10/10 mocked `unittest` PASS | `COMPLETED` |
| `ORCH-03` | Research Lead Agent (`research_lead`) | `backend/app/agents/research_lead.py` | High | `ORCH-01`, `ORCH-02` | 5/5 `unittest` PASS | `COMPLETED` |
| `ORCH-04` | Hypothesis Agent (`hypothesis`) | `backend/app/agents/hypothesis.py` | High | `ORCH-01`, `ORCH-02` | 4/4 `unittest` PASS | `COMPLETED` |
| `ORCH-05` | Critic Agent (`critic`) with deterministic scientific-integrity checks | `backend/app/agents/critic.py` | High | `ORCH-01`, `ORCH-02` | 6/6 planted-error `unittest` PASS | `COMPLETED` |
| `STAT-01` | CSV validator, SHA-256 profiler, sentinel replacement & cleaning pipeline | `backend/app/services/statistics/data_prep.py` | High | `ORCH-01` | `test_statistics.py` PASS | `COMPLETED` |
| `STAT-02` | Deterministic labeled synthetic dataset generator | `backend/app/services/statistics/synthetic.py` | Medium | `ORCH-01` | `test_statistics.py` PASS | `COMPLETED` |
| `STAT-03` | Allowlisted 10-method statistical registry (no `exec`/`eval`) | `backend/app/services/statistics/registry.py` | High | `ORCH-01` | `1e-6` SciPy ref tests PASS | `COMPLETED` |
| `STAT-04` | Data Agent (`data`) | `backend/app/agents/data.py` | High | `STAT-01`, `STAT-02` | End-to-end fixture test PASS | `COMPLETED` |
| `STAT-05` | Experiment Agent (`experiment`) | `backend/app/agents/experiment.py` | High | `STAT-03`, `ORCH-02` | End-to-end fixture test PASS | `COMPLETED` |
| `LIT-01` | OpenAlex + Crossref DOI verification client | `backend/app/services/literature/client.py` | High | `ORCH-01` | Mocked HTTP & outage tests PASS | `COMPLETED` |
| `LIT-02` | Immutable `[SRC_###]` citation registry & validator | `backend/app/services/literature/citations.py` | High | `LIT-01` | Dedup & unknown-ID tests PASS | `COMPLETED` |
| `LIT-03` | Literature Agent (`literature`) | `backend/app/agents/literature.py` | High | `LIT-01`, `LIT-02` | Success & outage tests PASS | `COMPLETED` |
| `REPORT-01` | 16-section Markdown report renderer & citation resolver | `backend/app/services/reports/renderer.py` | High | `ORCH-01`, `LIT-02` | Section & citation tests PASS | `COMPLETED` |
| `REPORT-02` | Report Agent (`report`) | `backend/app/agents/report.py` | High | `REPORT-01` | Approved & limited tests PASS | `COMPLETED` |

### 3.2 Remaining Backend Tasks (To Build Next)

| Task ID | Description | Module | Priority | Prereq / Deps | Deliverable / Acceptance Criteria | Required Tests | Status |
|---|---|---|---|---|---|---|---|
| `ORCH-06` | Assemble multi-agent orchestrator workflow (parallel `lit`/`data`, barrier sync, conditional Critic routing, `max_revisions = 2`, limited report fallback) | `backend/app/graph/` | High | `ORCH-03–05`, `STAT-04–05`, `LIT-03`, `REPORT-02` | Runnable workflow graph executing all 7 agents cleanly | 6/6 `test_graph.py` PASS | `COMPLETED` |
| `DB-01` | Implement SQLite schema, migrations, WAL mode, and modular repositories (9 tables) | `backend/app/database/` | High | `ORCH-01` | Foreign keys ON, parameterized SQL, atomic checkpoints | 3/3 `test_database_storage.py` PASS | `COMPLETED` |
| `DB-02` | Implement session-isolated local file storage service with path-traversal guard | `backend/app/services/storage/` | High | `ORCH-01` | Blocks `..`/absolute paths, enforces size limits | 2/2 `test_database_storage.py` PASS | `COMPLETED` |
| `API-01` | Scaffold FastAPI app, config loader, error envelope, CORS, and `/api/v1/health` | `backend/app/main.py`, `core/` | High | `ORCH-01` | Secret-free health endpoint & canonical error envelope | `test_health_endpoint_no_secrets` PASS | `COMPLETED` |
| `API-02` | Implement dataset upload, synthetic generation, and preview endpoints | `backend/app/api/datasets.py` | High | `API-01`, `DB-01`, `DB-02`, `STAT-01` | Validates ext/size, stores SHA-256, returns safe preview | `test_api.py` PASS | `COMPLETED` |
| `API-03` | Implement session lifecycle, execution, agent outputs, statistics, report, and Markdown export endpoints | `backend/app/api/sessions.py` | High | `API-01`, `DB-01`, `ORCH-06` | Valid state transitions; clean `404`/`409` handling | `test_api.py` PASS | `COMPLETED` |
| `SSE-01` | Implement SSE streaming endpoint with `workflow_events` persistence & `Last-Event-ID` replay | `backend/app/api/events.py` | High | `DB-01`, `API-03` | Ordered replay, no duplicate loss, clean terminal close | `test_api.py` PASS | `COMPLETED` |
| `DEPLOY-01` | Create `backend/Dockerfile` and Docker Compose config with persistent volumes | `backend/Dockerfile`, `docker-compose.yml` | Medium | `API-03`, `SSE-01` | Non-root user, persistent SQLite + storage volumes, no baked secrets | Clean `docker compose build` pending (`docker` not run in sandbox) | `IN_REVIEW` |

---

## 4. Frontend Track (`frontend/`)

| Task ID | Description | Module | Priority | Prereq / Deps | Acceptance Criteria | Required Tests | Status |
|---|---|---|---|---|---|---|---|
| `FOUNDATION-04` | Next.js + React Flow UI foundation (6 routes, dashboard, new research, workspace charts, theme, local dataset parser) | `frontend/` | High | `FOUNDATION-02` | Core UI & routes present; `typecheck` and `lint` pass | `typecheck`, `lint` PASS (`build` pending) | `COMPLETED` |
| `UI-01` | Refine shared types, typed REST API client, and base design system | `frontend/src/types/`, `lib/` | High | `API-01` | Strict TS types match backend OpenAPI contracts | `typecheck` + `lint` PASS | `COMPLETED` |
| `UI-02` | Connect New Research (`/new`) to real CSV upload & synthetic generation APIs | `frontend/src/app/new/` | High | `UI-01`, `API-02` | Sends canonical `{ research_question, user_context, dataset_id }` payload to `/api/v1/sessions` | `typecheck` + `lint` PASS | `COMPLETED` |
| `UI-03` | Implement SSE consumer hook + live React Flow status updates | `frontend/src/hooks/`, `components/agents/` | High | `UI-01`, `SSE-01` | `useSessionEvents` hook wired into `LiveSessionMonitor` with dedup & terminal close | `typecheck` + `lint` PASS | `COMPLETED` |
| `UI-04` | Wire Literature, Dataset, Hypotheses, Experiments, Critic, and Report viewers + Markdown export | `frontend/src/components/` | High | `UI-01`, `API-03` | `LiveSessionMonitor` shows all 7 agent statuses, outputs, SSE log, report link & `.md` export | `typecheck` + `lint` PASS | `COMPLETED` |
| `UI-05` | Wire Research History (`/history`), Reports (`/reports`), responsive & a11y polish | `frontend/src/app/` | Medium | `UI-01`, `API-03` | Live `/history` list & search, live `/reports` Markdown viewer & export download | `typecheck` + `lint` PASS | `COMPLETED` |

---

## 5. Integration & Cross-Domain Validation

| Task ID | Description | Track | Prereq / Deps | Acceptance Criteria | Status |
|---|---|---|---|---|---|
| `INTEGRATION-01` | End-to-end backend + orchestrator + SQLite + SSE integration | Backend | `ORCH-06`, `API-03`, `SSE-01` | Full graph run persists all artifacts and streams events cleanly | `COMPLETED` |
| `INTEGRATION-02` | Full-stack Next.js ↔ FastAPI live workflow verification | Backend + Frontend | `UI-02–05`, `INTEGRATION-01` | Complete browser run from submission to Markdown export | `NOT_STARTED` |
| `TEST-01` | Case 1 Education (UCI Student Performance) end-to-end validation | Validation | `INTEGRATION-02` | Fixture pipeline verified (`test_case1_education_domain_pipeline` PASS); live UCI CSV run pending | `IN_REVIEW` |
| `TEST-02` | Case 2 Environmental Science (UCI Air Quality) end-to-end validation | Validation | `INTEGRATION-02` | Sentinel `-200` & raw-preservation verified (`test_case2_environment_sentinel_code_handling` PASS); live UCI CSV run pending | `IN_REVIEW` |
| `TEST-03` | Case 3 Food Science (UCI Wine Quality) end-to-end validation | Validation | `INTEGRATION-02` | Multi-group ANOVA + Kruskal-Wallis pipeline verified (`test_case3_food_science_group_comparison_pipeline` PASS); live UCI CSV run pending | `IN_REVIEW` |
| `TEST-04` | Resilience, security, offline fallback, and malformed-input suite | Validation | `INTEGRATION-02` | Path traversal, bad ext, `429`→Ollama failover, `404` envelope verified (`test_case4_resilience_security_and_failover` PASS) | `COMPLETED` |

---

## 6. Critical Dependency Path

```text
All 7 Agents & Services (COMPLETED on main)
  → [Backend] ORCH-06 (Orchestrator Workflow) + DB-01/02 + API-01
  → [Backend] API-02/03 + SSE-01 → INTEGRATION-01
  → [Frontend] UI-01–05 → INTEGRATION-02
  → [Validation] TEST-01/02/03/04 + DEPLOY-01
```
