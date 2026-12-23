# Project Context — Quick Reference for Future Sessions

> Read this file and [rules.md](rules.md) at the start of every development or AI coding session. Keep this document concise and factual.

## 1. Project Identity
- **Title:** AI-Powered Scientific Research Automation and Multi-Agent Collaboration Platform
- **Application Name:** Research Grid
- **Program:** NASSCOM Generative AI Global Certification (5-member team)
- **Official Objectives (5):**
  1. Understand Agentic AI Architecture
  2. Develop Scientific Data Processing Capabilities
  3. Design and Implement Collaborative AI Agents
  4. Evaluate Research Findings and Statistical Results
  5. Develop and Deploy an Integrated Research Platform

## 2. Core Approved Decisions
- **7 Specialized Agents** orchestrated via **LangGraph** with typed `ResearchState`, parallel `literature` + `data` execution, conditional Critic routing, and `max_revisions = 2`.
- **Three-tier stack:** Next.js + React + TypeScript + Tailwind + React Flow (`@xyflow/react`) | FastAPI + Python + LangGraph | SQLite + session-isolated local file storage.
- **No hosted DBs** (no Supabase, PostgreSQL, or Firebase in current scope); keep repository interfaces modular for future portability.
- **LLM Abstraction:** Groq (preferred initial candidate), OpenAI, Anthropic, and offline fallback (Ollama). No hardcoded keys.
- **Scientific Integrity:** Allowlisted Python statistical registry (`pandas`, `NumPy`, `SciPy`, `statsmodels`) only—zero arbitrary LLM code execution. Immutable `[SRC_###]` citation registry—zero fabricated references or numbers.
- **Validation Cases (3):** Education (UCI Student Performance), Environmental Science (UCI Air Quality), Food Science (UCI Wine Quality) + synthetic ground-truth fixtures.
- **No calendar schedules / deadlines / estimated hours** in project planning.
- **Mandatory Pre-Push Rule:** Every member must document changes in `docs/changelog.md` (and update `phases.md`/`context.md` if affected) **before** pushing to GitHub.

## 3. Team Ownership Summary
> Single source of truth for names, roles, branches, and cross-branch merge dependencies: [TEAM.md](TEAM.md). *(Names are kept in docs only—not changed in `frontend/` UI.)*

| Member | Name | Branch | Owned Agents | Primary Focus |
|---|---|---|---|---|
| **Member 1** *(Lead)* | **Himesh** | `feature/orchestration` | `research_lead`, `hypothesis`, `critic` | LangGraph, shared schemas, LLM abstraction, PR review |
| **Member 2** | **Chandu** | `feature/statistics` | `data`, `experiment` | CSV prep, synthetic generator, statistical method registry |
| **Member 3** | **Abhinav** | `feature/literature-report` | `literature`, `report` | OpenAlex/Crossref retrieval, citation registry, 16-section Markdown report |
| **Member 4** | **Jyothi Prakash** | `feature/frontend` | — | Next.js UI, React Flow, Recharts, SSE client, a11y |
| **Member 5** | **Charan** | `feature/backend` | — | FastAPI, SQLite, local storage, SSE stream, Docker |

## 4. Current Phase & Verified Status
- **Active Phase:** **Phase 2 — Core Infrastructure** (Phase 1 baseline pushed; `FOUNDATION-04` build check still pending doc closure)
- **Completed:**
  - Workspace inspected, 6 core docs created, repo foundation created, and `TEAM.md` onboarding protocol established.
  - Frontend code scaffolded in `frontend/` (6 routes, AppShell, React Flow 7-agent graph, local CSV preview, synthetic dataset config UI, Settings overview). Both `typecheck` and `lint` verified `PASS`.
  - Git repository initialized on `main` (`649ea9d Initial Commit`) with all 5 feature branches created and pushed to `origin`.
- **In Review:**
  - `ORCH-01` (`backend/app/schemas/` — canonical Pydantic v2 schemas + 9 passing tests) pushed on `feature/orchestration`; awaiting review from Members 2, 3, and 5.
  - `ORCH-02` (`backend/app/services/llm/` — `LLMProvider` abstraction + Groq, OpenAI, Anthropic, Ollama adapters, failover, 10 passing mocked tests) pushed on `feature/orchestration`; awaiting review from Member 5.
  - `ORCH-03` (`backend/app/agents/research_lead.py` — Research Lead agent + 5 passing unit tests) implemented on `feature/orchestration`; awaiting review from Member 2.
  - `ORCH-04` (`backend/app/agents/hypothesis.py` — Hypothesis agent + 4 passing unit tests) implemented on `feature/orchestration`; awaiting review from Member 2.
  - `ORCH-05` (`backend/app/agents/critic.py` — Critic agent with deterministic rule checks + 6 passing planted-error tests) implemented on `feature/orchestration`; awaiting review from Member 3.
- **Pending Verification / Not Started:**
  - `FOUNDATION-04` production `npm --prefix frontend run build` check not yet re-run since `node_modules` recovered.
  - Remaining Phase 2–7 modules (`LLMProvider`, FastAPI routes, SQLite DB, SSE streaming, LangGraph workflow, Docker container, and all 7 agents).
- **Git State:** Initialized on `main` + 5 team feature branches (`feature/orchestration`, `feature/statistics`, `feature/literature-report`, `feature/frontend`, `feature/backend`). Active local branch: `feature/orchestration`.

## 5. Known Limitations (Current)
- Frontend operates in **Foundation Mode** with truthful empty states—no live backend connection or research execution.
- `WindowsApps\python.exe` stub fails to execute, but real Python **3.14.6** (`pydantic 2.13.5`) is installed at `C:\Users\HIMESH\AppData\Local\Python\bin\python.exe` along with `uv 0.11.32`. `pytest` is not installed yet.
- Existing `deep-research-report.md` contains raw export citation markers; kept untouched as historical planning reference.

## 6. Unresolved Questions
1. Do GCP and Vertex AI require live implementation or are they targeted learning skills only?
2. Which exact Groq model ID is best suited for structured Pydantic output?
3. Are OpenAI and Anthropic credentials/credits available for live adapter testing?
4. Which Ollama local model fits the team's hardware?
5. Confirm OpenAlex + Crossref as primary literature pair within free usage limits.
6. Verify schemas, sentinel codes, licenses, and attribution for the 3 UCI datasets.
7. SQLAlchemy vs. lightweight `sqlite3` repositories (Member 5 decision before Phase 2).
8. Confirm any role adjustments across `TEAM.md` members if needed.
9. Confirm whether certification evaluation expects additional deliverables.

## 7. Key File References
- [TEAM.md](TEAM.md) — Single source of truth for member names, branches, merge dependencies & AI auto-onboarding protocol
- [PRD.md](PRD.md) — Official statement, requirements, traceability matrix
- [architecture.md](architecture.md) — `ResearchState`, agent/API/SSE/DB contracts, Mermaid diagrams
- [design.md](design.md) — UI tokens, routes, React Flow spec, empty-state standards
- [rules.md](rules.md) — Mandatory engineering, security, scientific integrity & pre-push rules
- [phases.md](phases.md) — 7 phases, task IDs, owners, reviewers, dependencies
- [docs/changelog.md](docs/changelog.md) — Pre-push change documentation log

## 8. Updating This File
Update `context.md` whenever: a phase status changes, an unresolved question is decided, a shared contract changes, or a notable limitation/blocker is added or resolved. Never mark unverified work as completed.
