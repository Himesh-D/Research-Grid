# AI-Powered Scientific Research Automation and Multi-Agent Collaboration Platform

> **Application Name:** Research Grid  
> **Program:** NASSCOM Generative AI Global Certification (5-Member Team Project)  
> **Current Status:** **Phase 1 — Project Foundation, Documentation & Basic UI** (Backend, AI agents, database, and live research execution are **not** yet implemented.)

---

## What This Project Is

An end-to-end scientific research automation platform powered by **seven specialized AI agents** coordinated through **LangGraph**, paired with deterministic Python statistical computing (`pandas`, `NumPy`, `SciPy`, `statsmodels`), verified literature retrieval, a **FastAPI** backend with **SQLite** persistence and **SSE** streaming, and a **Next.js + React Flow** web workspace.

This platform **assists** scientific research—it does not replace human researchers, peer review, or scientific judgment.

---

## Documentation (Sources of Truth)

| File | Purpose |
|---|---|
| [TEAM.md](TEAM.md) | **Single source of truth** for team names, branches, cross-branch merges & AI auto-onboarding |
| [PRD.md](PRD.md) | Official certification statement (verbatim), requirements, scope, traceability matrix |
| [architecture.md](architecture.md) | Three-tier architecture, `ResearchState`, agent/API/SSE/DB contracts, Mermaid diagrams |
| [design.md](design.md) | UI/UX tokens, routes, React Flow spec, empty-state standards |
| [rules.md](rules.md) | Mandatory engineering, security, scientific integrity & **pre-push changelog** rules |
| [phases.md](phases.md) | 7 implementation phases, 5-member task assignments, dependencies, progress tracking |
| [context.md](context.md) | Concise quick-reference context for future sessions |
| [docs/changelog.md](docs/changelog.md) | **Mandatory** change log updated by every member before pushing |
| [AGENTS.md](AGENTS.md) | Automatically loaded Antigravity workspace rules pointing to `rules.md` |

---

## Team Ownership

> Maintained centrally in [TEAM.md](TEAM.md) to avoid merge conflicts. *(Names are in docs only—not in the Phase 1 UI.)*

| Member | Name | Role | Feature Branch | Owned Agents |
|---|---|---|---|---|
| **Member 1** *(Lead)* | **Himesh** | Team Lead & Agentic AI Engineer | `feature/orchestration` | `research_lead`, `hypothesis`, `critic` |
| **Member 2** | **Chandu** | Data Science & Statistical Engineer | `feature/statistics` | `data`, `experiment` |
| **Member 3** | **Abhinav** | Literature & Generative AI Engineer | `feature/literature-report` | `literature`, `report` |
| **Member 4** | **Jyothi Prakash** | Frontend & UI/UX Engineer | `feature/frontend` | UI for all 7 agents |
| **Member 5** | **Charan** | Backend, Database & Deployment Engineer | `feature/backend` | Runtime host, API, SQLite, SSE, Docker |

### Automated AI Onboarding (For Every Team Member)
After cloning this repo, simply tell your AI coding assistant your name (e.g., *"I am Chandu, analyse and list my tasks"*). Following [AGENTS.md](AGENTS.md) and [TEAM.md](TEAM.md), it will automatically explain your responsibilities, list your Task IDs and dependencies, switch to your feature branch, merge any required upstream branches when ready, guide you through implementation, and remind you to update [docs/changelog.md](docs/changelog.md) before pushing.

---

## Technology Stack

- **Implemented (Phase 1):** Next.js, React, TypeScript, Tailwind CSS, React Flow (`@xyflow/react`), Lucide React
- **Planned (Phases 2–7):** Python, FastAPI, LangGraph, Pydantic v2, SQLite, pandas, NumPy, SciPy, statsmodels, SSE, Recharts, Groq / OpenAI / Anthropic / Ollama offline fallback, Docker

---

## Local Frontend Setup (Phase 1)

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Available Frontend Commands

```powershell
npm run dev          # Start local development server
npm run typecheck    # Run TypeScript type check (tsc --noEmit)
npm run lint         # Run ESLint
npm run build        # Build production bundle
```

---

## Current Limitations

- **Foundation Mode UI:** All dashboard, history, reports, and workspace output tabs intentionally display truthful empty states.
- **No backend yet:** Uploading a CSV in `/new` performs a safe local browser preview only; files are **not** uploaded or sent anywhere.
- **No live research execution:** Submitting the New Research form displays a Foundation Mode notice instead of simulating an agent run.
- **No API keys stored in frontend:** Settings shows a read-only overview of planned backend providers.

---

## Intended Git Collaboration Workflow

1. Project owner reviews and approves the Phase 1 baseline.
2. Project owner manually initializes Git (if not yet initialized), commits, and pushes `main` to GitHub.
3. Create the five feature branches from the approved `main` commit:
   - `feature/orchestration`
   - `feature/statistics`
   - `feature/literature-report`
   - `feature/frontend`
   - `feature/backend`
4. **Before every `git push`**, document your changes in [docs/changelog.md](docs/changelog.md) (and update [phases.md](phases.md) / [context.md](context.md) if affected). See [rules.md Section 3](rules.md#3-mandatory-change-documentation-before-pushing-mandatory--all-team-members).
5. Open a Pull Request for review; no self-merged PRs.
