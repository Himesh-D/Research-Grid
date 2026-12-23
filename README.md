# AI-Powered Scientific Research Automation and Multi-Agent Collaboration Platform

> **Application Name:** Research Grid  
> **Program:** NASSCOM Generative AI Global Certification  
> **Current Status:** **Active Development on `main`** — All 7 specialized backend agents, canonical schemas, `LLMProvider` abstraction, statistical registry, literature/citation services, and 16-section Markdown report renderer are implemented and unit-tested (`44/44 PASS`). Remaining backend infrastructure (`ORCH-06`, FastAPI, SQLite, SSE, Docker) and full-stack frontend wiring are next.

---

## What This Project Is

An end-to-end scientific research automation platform powered by **seven specialized AI agents** orchestrated via typed shared state (`ResearchState`), paired with deterministic Python statistical computing (`pandas`, `NumPy`, `SciPy`, `statsmodels`), verified literature retrieval (`OpenAlex` + `Crossref`), a planned **FastAPI** backend with **SQLite** persistence and **SSE** streaming, and a **Next.js + React Flow** web workspace.

This platform **assists** scientific research—it does not replace human researchers, peer review, or scientific judgment.

---

## Documentation (Sources of Truth)

| File | Purpose |
|---|---|
| [PRD.md](PRD.md) | Official certification statement (verbatim), requirements, scope, traceability matrix |
| [architecture.md](architecture.md) | Three-tier architecture, `ResearchState`, agent/API/SSE/DB contracts, Mermaid diagrams |
| [design.md](design.md) | UI/UX tokens, routes, React Flow spec, empty-state standards |
| [rules.md](rules.md) | Mandatory engineering, security, scientific integrity & **pre-push changelog** rules |
| [phases.md](phases.md) | 7 implementation phases, **Backend / Frontend** task split, dependencies, progress tracking |
| [context.md](context.md) | Concise quick-reference context for future sessions |
| [docs/changelog.md](docs/changelog.md) | **Mandatory** change log updated before pushing |
| [AGENTS.md](AGENTS.md) | Automatically loaded workspace rules pointing to `rules.md` |

---

## Task Split

Work is organized into two tracks on **`main`**:
- **Backend (`backend/`):** Schemas, `LLMProvider`, all 7 agents, statistical registry, literature/report services, orchestrator graph (`ORCH-06`), SQLite persistence (`DB-01`/`02`), FastAPI REST/SSE APIs (`API-01`–`03`, `SSE-01`), and Docker (`DEPLOY-01`).
- **Frontend (`frontend/`):** Next.js App Router UI, React Flow graph, Recharts/workspace visualizations, local dataset preview, typed API client, live SSE wiring (`UI-01`–`05`), and accessibility polish.

See [phases.md](phases.md) for the exact task list and current status.

---

## Technology Stack

- **Implemented:**
  - **Backend (`backend/`):** Python, Pydantic v2, `pandas`, `NumPy`, `SciPy`, `statsmodels`, `httpx`, stdlib `urllib` LLM adapters (Groq / OpenAI / Anthropic / Ollama), `unittest` suite (`44/44 PASS`)
  - **Frontend (`frontend/`):** Next.js, React, TypeScript, Tailwind CSS, React Flow (`@xyflow/react`), Lucide React, Framer Motion, Three.js / React Three Fiber, `simple-statistics`, `xlsx`
- **Next / Planned:** LangGraph workflow assembly (`ORCH-06`), FastAPI, Uvicorn, SQLite, SSE streaming, Docker

---

## Local Setup

### Backend Tests
```powershell
python -m unittest discover -s backend/tests -v
```

### Frontend
```powershell
cd frontend
npm install
npm run dev          # Start local development server at http://localhost:3000
npm run typecheck    # Run TypeScript type check (tsc --noEmit)
npm run lint         # Run ESLint
npm run build        # Build production bundle
```

---

## Git Workflow

- Active single-branch development on **`main`** (all prior feature branches have been merged and pruned locally and remotely).
- **Before every `git push`**, document changes in [docs/changelog.md](docs/changelog.md) and update [phases.md](phases.md) / [context.md](context.md) if task status changed. See [rules.md Section 3](rules.md#3-mandatory-change-documentation-before-pushing-mandatory).
