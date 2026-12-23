# Project Context: Quick Reference for Future Sessions

> Read this file and [rules.md](rules.md) at the start of every development or AI coding session. Keep this document concise and factual.

## 1. Project Identity
- **Title:** AI-Powered Scientific Research Automation and Multi-Agent Collaboration Platform
- **Application Name:** ResearchGrid
- **Program:** NASSCOM Generative AI Global Certification (Team Abstract Crew)
- **Official Objectives (5):**
  1. Understand Agentic AI Architecture
  2. Develop Scientific Data Processing Capabilities
  3. Design and Implement Collaborative AI Agents
  4. Evaluate Research Findings and Statistical Results
  5. Develop and Deploy an Integrated Research Platform

## 2. Core Approved Decisions
- **7 Specialized Agents** (`research_lead`, `literature`, `data`, `hypothesis`, `experiment`, `critic`, `report`) coordinated with typed `ResearchState`, parallel `literature` + `data` execution, conditional Critic routing, and `max_revisions = 2`.
- **Three-tier stack:** Next.js 16 + React 19 + TypeScript + Tailwind v4 + React Flow (`@xyflow/react`) | FastAPI + Python + LangGraph | SQLite WAL + session-isolated local file storage.
- **No hosted DBs** (no Supabase, PostgreSQL, or Firebase in current scope); keep repository interfaces modular for future portability.
- **LLM Abstraction & Routing:** Centralized `FailoverLLMProvider` exclusively supporting **Google Gemini** (`google-genai`, primary free tier with model rotation, sliding-window RPM rate limiter, and bounded TTL caching) -> **Groq** (secondary free tier, preserving `User-Agent: ResearchGrid/1.0` and Cloudflare `1010` classification) -> **Ollama** (local offline fallback, disabled by default in production). OpenAI and Anthropic were removed.
- **Scientific Integrity:** Allowlisted Python statistical registry (`pandas`, `NumPy`, `SciPy`, `statsmodels`) only. Zero arbitrary LLM code execution. Immutable `[SRC_###]` citation registry with OpenAlex + Crossref DOI verification.
- **Design System:** Archival Lab (Light) / Obsidian Lab (Dark) dual theme with Acid-Chartreuse & Obsidian landing page (`/`), three-font system (`Source Serif 4`, `DM Sans`, `IBM Plex Mono`), zero em dashes in UI copy, crisp reduced-motion-safe page transitions.
- **Mandatory Pre-Push Rule:** Document changes in [changelog.md](changelog.md) (and update [phases.md](phases.md) / this file if affected) **before** pushing to GitHub.

## 3. Work Tracks
| Track | Directory | Scope |
|---|---|---|
| **Backend** | `backend/` | Schemas, Gemini/Groq/Ollama router, all 7 agents, statistical registry, literature/report services, orchestrator (`ORCH-06`), SQLite WAL (`DB-01`/`02`), FastAPI REST/SSE (`API-01`-`03`, `SSE-01`), Docker (`DEPLOY-01`) |
| **Frontend** | `frontend/` | Landing page (`/`), Command Center (`/dashboard`), New Research (`/new`), live React Flow Workspace (`/workspace`), History (`/history`), Reports (`/reports`), Settings (`/settings`), unique route `<title>` metadata, API GET caching |

## 4. Current Verified Status
- **Active Branch:** `main`
- **Backend Tests:** `88 passed, 2 subtests passed` (`backend/.venv/Scripts/python.exe -m pytest tests -q`)
  - Includes `test_gemini_router.py` (12 tests for Gemini rotation, rate limiting, caching, failover, health summary), `test_scientific_validation.py` (5 tests for directional tests, diagnostics, Spearman bootstrap CI, scientific notation), and `test_recovery_and_air_quality.py` (5 tests for real Air Quality ingestion/stats, provenance-scoped `-200`, decimal-comma preflight, recovery controller routing/budget, and migration v2 persistence).
  - Live probes verified: Gemini `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite` PASS; Groq `openai/gpt-oss-120b` PASS.
- **Frontend Verification:**
  - `npx tsc --noEmit` -> PASS (note: run `next build` after adding new route layouts to refresh `.next/types/`)
  - `npm run lint` (`eslint src`) -> PASS
  - `npm run build` (`next build`, Turbopack, `optimizePackageImports`) -> PASS (`10/10` static routes prerendered)
- **Preserved Historical Data:** Session `4969f271-fec0-4c1e-a87a-02794612c727` remains intact in local SQLite.
- **Remaining Tasks:** Interactive browser E2E walkthrough (`INTEGRATION-02`), live UCI CSV benchmark runs (`TEST-01`-`03`), and `docker compose build` verification (`DEPLOY-01`).

## 5. Known Limitations
- Local Ollama daemon is not running by default on `localhost:11434`.
- Retired Gemini models (`gemini-2.5-flash-lite`, `gemini-2.5-flash`, `gemini-2.0-flash`) return HTTP 404 on current keys; `.env.example` uses `gemini-3.5-flash-lite` with fallbacks `gemini-3.1-flash-lite,gemini-3.5-flash`.
- Reference document upload (`POST /datasets/documents`) is unimplemented on backend and not invoked during Review Research.

## 6. Key File References (all docs in `docs/`)
- [PRD.md](PRD.md)
- [architecture.md](architecture.md)
- [design.md](design.md)
- [rules.md](rules.md)
- [phases.md](phases.md)
- [changelog.md](changelog.md)
- [functional_audit_report.md](functional_audit_report.md)
- [deep-research-report.md](deep-research-report.md)
