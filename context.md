# Project Context — Quick Reference for Future Sessions

> Read this file and [rules.md](rules.md) at the start of every development or AI coding session. Keep this document concise and factual.

## 1. Project Identity
- **Title:** AI-Powered Scientific Research Automation and Multi-Agent Collaboration Platform
- **Application Name:** Research Grid
- **Program:** NASSCOM Generative AI Global Certification
- **Official Objectives (5):**
  1. Understand Agentic AI Architecture
  2. Develop Scientific Data Processing Capabilities
  3. Design and Implement Collaborative AI Agents
  4. Evaluate Research Findings and Statistical Results
  5. Develop and Deploy an Integrated Research Platform

## 2. Core Approved Decisions
- **7 Specialized Agents** (`research_lead`, `literature`, `data`, `hypothesis`, `experiment`, `critic`, `report`) coordinated with typed `ResearchState`, parallel `literature` + `data` execution, conditional Critic routing, and `max_revisions = 2`.
- **Three-tier stack:** Next.js + React + TypeScript + Tailwind + React Flow (`@xyflow/react`) | FastAPI + Python + LangGraph | SQLite + session-isolated local file storage.
- **No hosted DBs** (no Supabase, PostgreSQL, or Firebase in current scope); keep repository interfaces modular for future portability.
- **LLM Abstraction:** Groq, OpenAI, Anthropic, and offline fallback (Ollama). No hardcoded keys or model IDs.
- **Scientific Integrity:** Allowlisted Python statistical registry (`pandas`, `NumPy`, `SciPy`, `statsmodels`) only—zero arbitrary LLM code execution. Immutable `[SRC_###]` citation registry—zero fabricated references or numbers.
- **Validation Cases (3):** Education (UCI Student Performance), Environmental Science (UCI Air Quality), Food Science (UCI Wine Quality) + synthetic ground-truth fixtures.
- **No calendar schedules / deadlines / estimated hours** in project planning.
- **Mandatory Pre-Push Rule:** Document changes in `docs/changelog.md` (and update `phases.md`/`context.md` if affected) **before** pushing to GitHub.

## 3. Work Tracks
| Track | Directory | Scope |
|---|---|---|
| **Backend** | `backend/` | Schemas, `LLMProvider`, all 7 agents, statistical registry, literature/report services, orchestrator (`ORCH-06`), SQLite (`DB-01`/`02`), FastAPI REST/SSE (`API-01`–`03`, `SSE-01`), Docker (`DEPLOY-01`) |
| **Frontend** | `frontend/` | Next.js App Router UI, React Flow graph, workspace charts, local dataset preview, typed API client, live SSE wiring (`UI-01`–`05`), accessibility polish |

## 4. Current Phase & Verified Status
- **Active Branch:** **`main`** (single primary branch; all prior feature branches have been merged into `main` and pruned locally and remotely).
- **Backend Implemented & Verified (`44/44` `unittest` PASS):**
  - `ORCH-01` — `backend/app/schemas/` (canonical Pydantic v2 schemas, 9 tests)
  - `ORCH-02` — `backend/app/services/llm/` (`LLMProvider` + Groq, OpenAI, Anthropic, Ollama adapters + failover, 10 tests)
  - `ORCH-03`–`05` — `backend/app/agents/{research_lead,hypothesis,critic}.py` (15 tests, including planted-error checks)
  - `STAT-01`–`05` — `backend/app/services/statistics/` + `backend/app/agents/{data,experiment}.py` (6 numerical/integration tests)
  - `LIT-01`–`03`, `REPORT-01`–`02` — `backend/app/services/{literature,reports}/` + `backend/app/agents/{literature,report}.py` (4 tests)
- **Frontend Status:**
  - Upgraded UI merged to `main` (dashboard, new research wizard, workspace charts, local dataset parser, dark/light theme, API client scaffold).
  - `eslint src` → `PASS`; `tsc --noEmit` → `FAIL` (`TS7016` missing declaration file for `framer-motion` `15.0.3` in `node_modules`).
- **Remaining Tasks:**
  - **Backend:** `ORCH-06` (LangGraph/workflow assembly), `DB-01`/`02` (SQLite + isolated file storage), `API-01`–`03` (FastAPI endpoints), `SSE-01` (event streaming), `DEPLOY-01` (Docker).
  - **Frontend:** `UI-01`–`05` (live wiring to FastAPI + SSE, report/history views, a11y polish).

## 5. Known Limitations (Current)
- Backend API server (`FastAPI`), SQLite database, and SSE stream are not yet implemented.
- `WindowsApps\python.exe` stub fails to execute; real Python **3.14.6** (`pydantic 2.13.5`, `pandas 3.0.3`, `numpy 2.5.4`, `scipy 1.18.0`, `statsmodels 0.15.0`, `httpx 0.28.1`) is installed in the local Python user directory (`AppData\Local\Python\bin\python.exe`).
- Live LLM test note: `GROQ_MODEL` was empty in local `.env` during smoke testing; local Ollama (`llama3.2:1b`) connected but echoed JSON Schema keys (correctly rejected by Pydantic `extra="forbid"`).
- `framer-motion` `15.0.3` triggers `TS7016` during `frontend` `typecheck`.

## 6. Unresolved Questions
1. Do GCP and Vertex AI require live implementation or are they targeted learning skills only?
2. Which exact Groq model ID is best suited for structured Pydantic output?
3. Are OpenAI and Anthropic credentials/credits available for live adapter testing?
4. Which Ollama local model fits the hardware for reliable structured JSON output?
5. Confirm OpenAlex + Crossref as primary literature pair within free usage limits.
6. Verify schemas, sentinel codes, licenses, and attribution for the 3 UCI datasets.
7. SQLAlchemy vs. lightweight `sqlite3` repositories before `DB-01`.

## 7. Key File References
- [PRD.md](PRD.md) — Official statement, requirements, traceability matrix
- [architecture.md](architecture.md) — `ResearchState`, agent/API/SSE/DB contracts, Mermaid diagrams
- [design.md](design.md) — UI tokens, routes, React Flow spec
- [rules.md](rules.md) — Mandatory engineering, security, scientific integrity & pre-push rules
- [phases.md](phases.md) — 7 phases, Backend/Frontend task split, dependencies
- [docs/changelog.md](docs/changelog.md) — Pre-push change documentation log
