# ResearchGrid

**AI-Powered Scientific Research Automation and Multi-Agent Collaboration Platform**

> **Program:** NASSCOM Generative AI Global Certification (Team Abstract Crew)
> **Status:** Active development on `main`
> **Verification:** Backend `83 passed` (`pytest`) | Frontend `eslint` + `next build` passing (`10/10` static routes)

ResearchGrid coordinates **seven specialized AI agents** through a typed `ResearchState` graph, pairs them with **deterministic Python statistical computing** (`pandas`, `NumPy`, `SciPy`, `statsmodels`) and **verified scholarly retrieval** (`OpenAlex` + `Crossref`), streams live execution telemetry over **SSE**, and compiles a structured **16-section Markdown report** with immutable `[SRC_###]` citations.

This platform **assists** scientific research. It does not replace human researchers, peer review, or scientific judgment.

---

## Key Capabilities

- **7-Agent LangGraph Orchestration:** `research_lead` -> parallel `literature` + `data` -> `hypothesis` -> `experiment` -> `critic` -> `report`, with bounded conditional Critic revision loops (`max_revisions = 2`).
- **Centralized Multi-Provider LLM Router:** Exclusively supports **Google Gemini** (`google-genai`, primary free tier with model rotation, sliding-window RPM rate limiting, and bounded TTL caching) -> **Groq** (secondary free tier) -> **Ollama** (local offline fallback, disabled by default in production).
- **Deterministic Scientific Engine:** Allowlisted statistical registry (`pandas`, `NumPy`, `SciPy`, `statsmodels`) with directional hypothesis support, bootstrap 95% CIs, permutation fallback, and OLS diagnostics. Zero arbitrary LLM code execution.
- **Verified Literature Registry:** OpenAlex + Crossref retrieval with deduplication, DOI verification, and immutable `[SRC_###]` citation identifiers.
- **Live Editorial Workstation:** Next.js 16 App Router UI with dual themes (Archival Lab / Obsidian Lab), an editorial landing page (`/`), React Flow collaboration graph, live SSE telemetry, scroll-synced 16-section report TOC, and in-memory API GET caching.
- **Local-First Persistence:** SQLite (WAL mode, 9-table schema, foreign-key cascades) and session-isolated local file storage with path-traversal guards.

---

## Multi-Agent Workflow

```mermaid
flowchart LR
    RL["01 Research Lead"] --> LIT["02 Literature"]
    RL --> DATA["03 Data"]
    LIT --> HYP["04 Hypothesis"]
    DATA --> HYP
    HYP --> EXP["05 Experiment"]
    EXP --> CRIT["06 Critic"]
    CRIT -->|"PASS / max_revisions = 2"| REP["07 Report"]
    CRIT -.->|"REVISE"| HYP
    CRIT -.->|"REVISE"| EXP
```

### LLM Provider Routing

```text
All 7 Agents -> Centralized FailoverLLMProvider
                  |-- Cooldowns, concurrency guard, RPM limiter & TTL cache
                  v
                Google Gemini (Primary, model rotation)
                  |-- Recoverable error / 429 / 5xx
                  v
                Groq (Secondary)
                  |-- Recoverable error / quota exhaustion
                  v
                Ollama (Local offline fallback, dev only by default)
```

---

## Frontend Routes

Every route defines unique HTML `<title>` metadata via Next.js App Router layouts:

| Route | Page Title | Purpose |
|---|---|---|
| `/` | `ResearchGrid \| Multi-Agent Scientific Research Platform` | Editorial landing page with `HarmonicWaveCanvas`, live looping `FIG. 01` DAG preview, and system architecture overview |
| `/dashboard` | `Command Center \| ResearchGrid` | Workbench overview: Latest Finding, real SQLite-backed charts, Recent Sessions, and Activity feed |
| `/new` | `New Research \| ResearchGrid` | 4-section guided study setup and dataset upload; creates a backend session and opens `/workspace?sessionId=...` |
| `/workspace` | `Workspace \| ResearchGrid` | Live React Flow collaboration graph, execution telemetry monitor, Launch Research trigger, and tailored agent inspectors |
| `/history` | `History \| ResearchGrid` | Browse, search, filter, reopen, and delete persisted SQLite research sessions |
| `/reports` | `Reports \| ResearchGrid` | Rendered 16-section Markdown report viewer with `[SRC_###]` citation chips, scroll-synced TOC, and `.md` export |
| `/settings` | `Settings \| ResearchGrid` | Theme switcher, live `/api/v1/health` checks, and Gemini -> Groq -> Ollama routing status |

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Backend (`backend/`)** | Python, FastAPI, Uvicorn, Pydantic v2, LangGraph, `google-genai`, `pandas`, `NumPy`, `SciPy`, `statsmodels`, `httpx` |
| **Database & Storage** | SQLite (WAL mode, stdlib `sqlite3` repositories), session-isolated local file storage |
| **Streaming** | Server-Sent Events (SSE) with `Last-Event-ID` replay |
| **Frontend (`frontend/`)** | Next.js 16 (App Router, Turbopack), React 19, TypeScript strict, Tailwind CSS v4, `@xyflow/react`, `framer-motion`, `recharts`, `lucide-react`, `react-markdown`, `remark-gfm` |
| **Typography** | `Source Serif 4`, `DM Sans`, `IBM Plex Mono` via `next/font/google` |
| **Deployment** | Docker (`backend/Dockerfile`), `docker-compose.yml` |

---

## Quick Start

### 1. Environment Configuration

Copy `.env.example` to `.env` (or `backend/.env`) and add your own keys. Never commit `.env`, API keys, `.db` files, or uploaded datasets.

```env
APP_ENV=development
LLM_PRIMARY_PROVIDER=gemini
LLM_FALLBACK_PROVIDERS=groq,ollama

GEMINI_ENABLED=true
GEMINI_API_KEY=your_gemini_key
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_FALLBACK_MODELS=gemini-3.1-flash-lite,gemini-3.5-flash
GEMINI_RPM_LIMIT=10

GROQ_ENABLED=true
GROQ_API_KEY=your_groq_key
GROQ_MODEL=openai/gpt-oss-120b

OLLAMA_ENABLED=true
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=

LLM_CACHE_ENABLED=true
LLM_CACHE_TTL_SECONDS=600
MAX_CRITIC_REVISIONS=2
```

### 2. Run Backend (FastAPI)

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Health check: `http://localhost:8000/api/v1/health`

### 3. Run Frontend (Next.js)

```powershell
cd frontend
npm install
npm run dev      # http://localhost:3000
```

### 4. Production Build & Tests

```powershell
# Backend test suite
cd backend
.\.venv\Scripts\python.exe -m pytest tests -q

# Frontend lint and production build
cd frontend
npm run lint
npm run build
npm run start
```

### 5. Docker (Backend)

```powershell
docker compose up --build
```

The container runs as a non-root user, mounts persistent named volumes (`research_grid_sqlite` and `research_grid_storage`), reads `.env`, and exposes a `/api/v1/health` check on port `8000`.

---

## Repository Structure

```text
Research-Grid/
|-- backend/
|   |-- app/
|   |   |-- agents/          # 7 specialized research agents
|   |   |-- api/             # FastAPI routes (sessions, datasets, health, SSE)
|   |   |-- core/            # App config & shared utilities
|   |   |-- database/        # SQLite WAL schema, connection & repositories
|   |   |-- graph/           # LangGraph workflow & conditional Critic routing
|   |   |-- schemas/         # Canonical Pydantic v2 artifacts & ResearchState
|   |   `-- services/        # LLM router, statistics registry, literature, reports, storage
|   |-- tests/               # Pytest suite (83 tests)
|   `-- Dockerfile
|-- frontend/
|   |-- public/agents/       # 7 custom agent avatar assets
|   `-- src/
|       |-- app/             # Next.js App Router pages, route metadata layouts & globals.css
|       |-- components/      # AppShell, LandingPage, CommandCenterWorkspace, charts, agents
|       |-- hooks/           # useSessionEvents SSE hook
|       |-- lib/             # API client (with GET caching), agents registry, nav helpers
|       `-- types/           # Shared TypeScript contracts aligned with backend schemas
|-- docs/                    # All project documentation (see index below)
|-- docker-compose.yml
|-- AGENTS.md                # Workspace rules loaded automatically by the IDE
`-- README.md
```

---

## Documentation

All project documentation is organized under `docs/`:

| File | Purpose |
|---|---|
| [docs/PRD.md](docs/PRD.md) | Official certification statement, requirements, scope, and traceability matrix |
| [docs/architecture.md](docs/architecture.md) | Three-tier architecture, `ResearchState`, agent/API/SSE/DB contracts, and diagrams |
| [docs/design.md](docs/design.md) | Design system tokens, layout specs, React Flow rules, and visual guidelines |
| [docs/rules.md](docs/rules.md) | Engineering, security, scientific integrity, and mandatory pre-push changelog rules |
| [docs/phases.md](docs/phases.md) | Implementation phases, Backend/Frontend task split, and progress tracking |
| [docs/context.md](docs/context.md) | Concise quick-reference state for future development sessions |
| [docs/changelog.md](docs/changelog.md) | Mandatory change log updated before pushing |
| [docs/functional_audit_report.md](docs/functional_audit_report.md) | Functional audit findings and remediation notes |
| [docs/deep-research-report.md](docs/deep-research-report.md) | Extended background research notes |

---

## Git Workflow

- Active single-branch development on **`main`**.
- **Before every `git push`**, add an entry to [docs/changelog.md](docs/changelog.md) and update [docs/phases.md](docs/phases.md) / [docs/context.md](docs/context.md) if status changed. See [docs/rules.md](docs/rules.md).
