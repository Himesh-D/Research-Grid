# Project Change Log (Mandatory Pre-Push Documentation)

> **Rule ([rules.md Section 3](rules.md#3-mandatory-change-documentation-before-pushing-mandatory--all-team-members)):** Every team member **must** add an entry below **before** pushing changes to GitHub. Pull requests without a matching change log entry should be returned for revision.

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

### [main] - Fix Render Docker Deploy: Track & Include `backend/app/services/storage/`
- **Files Modified / Added:**
  - `.gitignore` (anchored `/data/`, `/storage/`, `/backend/data/`, `/backend/storage/` so source package `backend/app/services/storage/` is tracked)
  - `backend/.dockerignore` (anchored `/data/` and `/storage/` so Docker build includes `app/services/storage/`)
  - Added `backend/app/services/storage/__init__.py` and `backend/app/services/storage/service.py`
  - `docs/changelog.md`
- **What Changed & Why:** Fixed `ModuleNotFoundError: No module named 'app.services.storage'` on Render deployment caused by unanchored `storage/` ignore rules hiding the Python storage service package from both Git and Docker build context.
- **Contracts / Env / Dependency Changes:** None.
- **Tests Executed:**
  - `git status --ignored --short backend/app` -> confirmed `backend/app/services/storage/` was the only ignored source package
  - Backend `pytest tests -q` -> `NOT_RUN` (no code logic changed; files already passed 88 tests prior to tracking)
- **Known Limitations / Follow-ups:** None.
- **What to Expect Next:** Render auto-deploys from `main` and starts cleanly.

### [main] - React Flow Refresh Fix, Dockerfile Dynamic Port & Final Pre-Push Verification
- **Files Modified:**
  - `frontend/src/components/workspace/AgentCollaborationGraph.tsx` (latched `hasSize` once container has valid dimensions, initialized `fitView()` only after `onInit` + `useNodesInitialized()`, ignored transient `0×0` ResizeObserver frames)
  - `frontend/src/components/workspace/CommandCenterWorkspace.tsx` (removed `rg-fade-in` transform wrapper around graph canvas; cleared session GET cache when clicking in-page Refresh)
  - `backend/Dockerfile` (updated `CMD` to `sh -c "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"` so Render/Railway/Fly.io dynamic `$PORT` works out of the box)
  - `docs/changelog.md`, `docs/context.md`
- **What Changed & Why:** Fixed the intermittent React Flow graph disappearance on page refresh/reload and made the backend Docker container compatible with cloud hosts that inject `$PORT`.
- **Contracts / Env / Dependency Changes:** None.
- **Tests Executed:**
  - `backend/.venv/Scripts/python.exe -m pytest tests -q` (in `backend/`) -> `PASS` (`88 passed, 2 subtests passed in 13.42s`)
  - `npx tsc --noEmit` (in `frontend/`) -> `PASS`
  - `npm run lint` (`eslint src` in `frontend/`) -> `PASS`
  - `npm run build` (`next build`, Turbopack, in `frontend/`) -> `PASS` (`11/11` static routes prerendered in `643ms`)
  - Hardcoded secret scan -> `PASS` (0 matches)
  - `docker compose build` / live cloud deploy -> `NOT_RUN` (ready for user deployment)
- **Known Limitations / Follow-ups:** Original failed Air Quality session remains preserved in local SQLite (gitignored).
- **What to Expect Next:** Deploy `backend/` using `backend/Dockerfile` on Render/Railway/Fly.io with a persistent `/data` volume, then point Vercel's `NEXT_PUBLIC_API_BASE_URL` to the backend URL.

### [main] - Air Quality Root-Cause Fix, Self-Recovering Workflow, Diagnostics UI, Dropdown Visibility & History Reports Button
- **Files Created / Modified:**
  - Created: `backend/app/services/statistics/preflight.py`, `backend/app/graph/recovery.py`, `backend/tests/test_recovery_and_air_quality.py`
  - Modified backend: `backend/app/schemas/{enums,envelopes,artifacts,state,__init__}.py`, `backend/app/services/statistics/data_prep.py`, `backend/app/agents/{data,experiment}.py`, `backend/app/graph/workflow.py`, `backend/app/database/{schema,repositories}.py`, `backend/app/api/sessions.py`, `backend/tests/{test_schemas,test_statistics}.py`
  - Modified frontend: `frontend/src/types/research.ts`, `frontend/src/lib/api.ts`, `frontend/src/hooks/useSessionEvents.ts`, `frontend/src/components/ui/{SelectDropdown,StatusBadge}.tsx`, `frontend/src/components/dashboard/DashboardInsights.tsx`, `frontend/src/components/agents/AgentNode.tsx`, `frontend/src/components/workspace/{AgentCollaborationGraph,CommandCenterWorkspace}.tsx`, `frontend/src/app/history/page.tsx`
- **What Changed & Why:**
  - Investigated and reproduced failed Air Quality session `8958cc54-5894-48fa-a627-54de07019179`: `data_prep.py` parsed semicolon-separated `AirQualityUCI.csv` without European decimal comma conversion (`decimal=","`), left `T`, `C6H6(GT)`, `RH`, `AH` as string columns, did not drop 2 empty trailing unnamed columns or 114 completely empty rows, and did not sync cleaned dimensions back to SQLite `datasets` (`9471 × 17` vs `9358 × 17`). Both `spearman_correlation` and `multiple_linear_regression` threw `MethodExecutionError: Insufficient complete numeric observations (n=0, need >= 3).`
  - Fixed `data_prep.py` with encoding, delimiter, decimal-comma detection & coercion, trailing empty column/row removal, provenance-scoped `-200` sentinel handling (never blindly stripping `-200` from arbitrary CSVs), and full original vs cleaned dimension tracking.
  - Added deterministic `preflight.py` validator and lightweight `recovery.py` controller (no 8th LLM agent) with `ErrorCategory`, `FailureRecord`, `RecoveryAttempt`, `RecoveryBudget`, bounded retry limits, fingerprint loop prevention, and targeted `Experiment -> Data` / `Experiment -> Hypothesis` recovery routes without re-running `Literature`.
  - Added backward-compatible SQLite migration v2 (`failure_records`, `recovery_attempts`), dataset dimension sync on checkpoint, and manual recovery endpoints (`POST /api/v1/sessions/{id}/retry`, `GET /api/v1/sessions/{id}/diagnostics`).
  - Enhanced React Flow Workspace nodes/edges with `DIAGNOSING`/`RECOVERING`/`RETRYING` states, amber recovery arc (`Experiment -> Data`), `Diagnostics` inspector tab with copy-diagnostics action, Retry Failed Session & Diagnostics download buttons, and consistent original vs cleaned dataset dimensions.
  - Improved visibility/contrast of every `SelectDropdown` across the app (opaque surface, stronger borders/ring, deeper elevation shadow, higher-contrast chevron) and added a smooth **Reports** button in the History page header navigating to `/reports`.
- **Contracts / Env / Dependency Changes:** Backward-compatible additions to `AgentStatus`, `SessionStatus`, `EventType`, `DatasetProfile`, `ResearchState`, and SQLite migration v2 (`failure_records`, `recovery_attempts`). No new dependencies or env vars.
- **Tests Executed:**
  - `backend/.venv/Scripts/python.exe -m pytest tests -q` (in `backend/`) -> `PASS` (`88 passed, 2 subtests passed in 15.33s`)
  - `npx tsc --noEmit` (in `frontend/`) -> `PASS`
  - `npm run lint` (`eslint src` in `frontend/`) -> `PASS`
  - `npm run build` (in `frontend/`) -> `PASS` (`11/11` static routes prerendered)
  - Live LLM runs / interactive browser E2E -> `NOT_RUN` (local deterministic verification completed first to protect provider quotas)
- **Known Limitations / Follow-ups:** Original failed session `8958cc54-5894-48fa-a627-54de07019179` is preserved untouched in SQLite for historical inspection; retrying it or running a new Air Quality session will use the fixed ingestion and recovery pipeline.
- **What to Expect Next:** Run live end-to-end UCI verification (Student Performance, Wine Quality, Air Quality) when provider quotas allow, and perform the interactive browser walkthrough of the recovery flow.

### [main] - Navigation Speed, Unique Page Titles, Em Dash Removal, UI Polish & Docs Organization
- **Files Created / Modified:**
  - Created route metadata layouts: `frontend/src/app/{dashboard,new,workspace,history,reports,settings}/layout.tsx`
  - Modified: `frontend/src/app/layout.tsx` (`title.template`, `data-scroll-behavior="smooth"`), `frontend/src/app/page.tsx` (absolute title metadata)
  - Modified: `frontend/next.config.mjs` (enabled `experimental.optimizePackageImports` for `lucide-react`, `framer-motion`, `recharts`)
  - Modified: `frontend/src/lib/api.ts` (added short-TTL in-memory `cachedGet()` + in-flight deduplication and automatic `clearApiCache("/sessions")` on mutations)
  - Modified: `frontend/src/components/layout/AppShell.tsx` (stopped refetching shell health/recent sessions on every route click; added `prefetch={true}` on nav links; crisp `0.14s` route transition starting at `opacity: 0.72`)
  - Modified: `frontend/src/app/globals.css` (fast `0.16s-0.18s` `.rg-fade-in`/`.rg-fade-up`/`.rg-stagger`, `transform: none` end state, `:focus-visible` outlines, tactile button `:active` feedback, `prefers-reduced-motion` safe)
  - Modified: `frontend/src/components/dashboard/{DashboardClient,DashboardInsights}.tsx`, `frontend/src/app/{history,reports,settings,new}/page.tsx`, `frontend/src/components/workspace/{CommandCenterWorkspace,AgentCollaborationGraph}.tsx`, `frontend/src/components/agents/AgentNode.tsx`, `frontend/src/components/landing/LandingPage.tsx`, `frontend/src/components/theme/ThemeToggle.tsx`, `frontend/src/lib/{agents,workspaceService,workspaceStats}.ts` (removed all em dashes across frontend source and added page-load stagger classes)
  - Moved into `docs/`: `architecture.md`, `context.md`, `deep-research-report.md`, `design.md`, `phases.md`, `PRD.md`, `rules.md` (kept `README.md` and `AGENTS.md` at repo root)
  - Updated: `README.md`, `AGENTS.md`, `docs/context.md`, `docs/changelog.md`
- **What Changed & Why:** Eliminated click-to-render navigation lag, added unique `<title>` tags for every route, removed all em dashes from frontend source, refined focus/press micro-interactions, aligned docs with the current Gemini -> Groq -> Ollama & Next.js 16 architecture, and consolidated documentation files into `docs/`.
- **Contracts / Env / Dependency Changes:** None.
- **Tests Executed:**
  - `npx eslint src` (in `frontend/`) -> `PASS`
  - `npm run build` (in `frontend/`) -> `PASS` (`10/10` static routes prerendered, TypeScript clean)
  - Backend pytest (unchanged since previous run) -> `NOT_RUN` in this UI/docs-only step (`83 passed` in prior run)
- **Known Limitations / Follow-ups:** `AGENTS.md` remains at repository root so IDE automatic rule discovery continues working.
- **What to Expect Next:** Reload `npm run dev` to confirm fast route transitions, unique browser tab titles, and updated docs structure.

### [main] — Google Gemini Integration, Centralized Router & Multi-Provider Reliability
- **Files Created / Modified:**
  - Created: `backend/tests/test_gemini_router.py` (10 unit tests covering Gemini structured JSON, token extraction, error classification, cooldown routing, production Ollama exclusion, and secret-free `/health` summary)
  - Modified: `backend/requirements.txt` (added `google-genai>=1.0.0`)
  - Modified: `backend/app/services/llm/base.py` (extended `LLMConfig` with `APP_ENV`, `LLM_PRIMARY_PROVIDER`, `LLM_FALLBACK_PROVIDERS`, `GEMINI_*`, `GROQ_ENABLED`, `OLLAMA_ENABLED`, `LLM_MAX_CONCURRENT_REQUESTS`, `LLM_MAX_RETRY_DELAY_SECONDS`; kept legacy env keys backward compatible)
  - Modified: `backend/app/services/llm/providers.py` (added `GeminiProvider` using official `google-genai` SDK; preserved Groq `User-Agent: ResearchGrid/1.0` and Cloudflare 1010 handling)
  - Modified: `backend/app/services/llm/factory.py` (centralized `FailoverLLMProvider` router with thread-safe cooldowns, concurrency semaphore, measured token/request telemetry, and production Ollama default-off guard)
  - Modified: `backend/app/services/llm/__init__.py` (exported `GeminiProvider`, `reset_provider_telemetry`)
  - Modified: `.env.example` (Gemini primary → Groq secondary → Ollama local offline fallback)
  - Modified: `frontend/src/lib/agents.ts`, `frontend/src/app/settings/page.tsx` (3-provider priority overview with state badges, model, cooldown, token telemetry, and cloud restriction notice)
- **Contracts / Env / Dependency Changes:** Added `google-genai` dependency and additive `GEMINI_*` / routing env vars. Supported providers exclusively: `gemini`, `groq`, `ollama`.
- **Tests Executed:** See final implementation report (pytest + tsc + eslint + build).
- **Known Limitations:** Live Gemini API test requires user-supplied `GEMINI_API_KEY` in backend `.env`. Local Ollama daemon not running on `localhost:11434`.

### [main] — Functional Correction, Live Multi-Agent Workspace & Scientific Validation
- **Files Created / Modified:**
  - Backend:
    - Modified: `backend/app/schemas/artifacts.py` (added `alternative: Literal["two-sided", "greater", "less"] = "two-sided"` on `HypothesisSpec` and `AnalysisPlan`)
    - Modified: `backend/app/schemas/state.py` (added optional `dataset_profile` to `create_initial_state`)
    - Modified: `backend/app/services/statistics/registry.py` (directional `alternative` support, Pearson vs Spearman linearity delta & independence note, Spearman deterministic bootstrap 95% CI & permutation fallback for underflowed small-sample p-values, OLS Breusch-Pagan & Durbin-Watson diagnostics, accurate Shapiro-Wilk wording)
    - Modified: `backend/app/agents/hypothesis.py` (aligned `alternative` with `h1` wording)
    - Modified: `backend/app/agents/experiment.py` (passed `alternative`, added Critic-responsive adjusted `multiple_linear_regression` when confounders exist and `revision_adjustments` tracking)
    - Modified: `backend/app/agents/critic.py` (injected live `DATASET_PROFILE`, proportionate small-sample & high-correlation reasoning, scientific-notation p-value awareness)
    - Modified: `backend/app/services/reports/renderer.py` (scientific notation `_fmt_p` / `_fmt_num`, descriptive stats Markdown table, `alternative` display, non-pre-registered wording)
    - Modified: `backend/app/graph/workflow.py` (thread-safe real-time event emission during parallel `literature` + `data`)
    - Modified: `backend/app/api/sessions.py` (hydrated `dataset_profile` into `create_initial_state`, added `_START_LOCK` idempotency guard, returned `dataset`, `events`, `latest_critic_decision`, and `critic_reviews_count` on `GET /api/v1/sessions/{id}`)
    - Created: `backend/tests/test_scientific_validation.py` (5 targeted regression tests)
  - Frontend:
    - Created: `frontend/src/lib/workspaceNav.ts` (shared session navigation + `formatScientificPValue`)
    - Created: `frontend/src/components/workspace/AgentCollaborationGraph.tsx` (React Flow graph showing real LangGraph parallel `literature || data` and conditional Critic revision paths with 7 custom avatars)
    - Created: `frontend/src/components/workspace/CommandCenterWorkspace.tsx` (unified command header, session selector, Launch Research button, collapsible Mission Overview, live graph, execution monitor, tailored scientific agent inspectors, deduplicated activity timeline)
    - Modified: `frontend/src/types/research.ts` (added `SessionDatasetMeta`, hydrated `SessionDetail` fields)
    - Modified: `frontend/src/hooks/useSessionEvents.ts` (reconciled SSE stream, skipped terminal subscriptions, added `reconnecting` state)
    - Modified: `frontend/src/app/workspace/page.tsx` (URL `?sessionId=` as primary source of truth with validated session restoration)
    - Modified: `frontend/src/app/new/page.tsx` (wired `Review research` to validate, upload CSV, create real backend session, and navigate directly to `/workspace?sessionId={id}` in ready-to-launch state)
    - Modified: `frontend/src/app/reports/page.tsx` (added `Open Research Workspace` link)
- **What Changed & Why:**
  - Fixed empty Workspace root cause: `/workspace` lacked URL/session restoration and bolted `LiveSessionMonitor` above an empty static shell.
  - Replaced fragmented New Research modal flow with unified `New Research → Review Research → Workspace (ready-to-launch) → Launch Research`.
  - Fixed Research Lead receiving `dataset_profile=None`, fixed two-sided vs one-sided test mismatch, fixed `p=0.0000` display truncation, added Spearman bootstrap 95% CI, added method-specific diagnostics, rendered descriptive stats table, and improved Critic-driven revision effectiveness.
- **Contracts / Env / Dependency Changes:** Additive optional fields only (`alternative` defaults to `"two-sided"`; `SessionDetail` adds optional `dataset`, `events`, `latest_critic_decision`, `critic_reviews_count`). No new dependencies.
- **Tests Executed:**
  - `backend\.venv\Scripts\python.exe -m pytest backend\tests -q` (run from `backend/`) → `PASS` (`71 passed, 1 warning, 2 subtests passed`)
  - `npx tsc --noEmit` (in `frontend/`) → `PASS`
  - `npm run lint` (in `frontend/`) → `PASS`
  - `npm run build` (in `frontend/`) → running / see final report
  - Interactive Browser E2E & 3 UCI raw CSV downloads/runs → `NOT_RUN` (no browser automation server/network access in this turn)
- **Known Limitations / Follow-ups:**
  - Historical session `4969f271-fec0-4c1e-a87a-02794612c727` was preserved untouched in SQLite.
  - Local Ollama daemon not running on `localhost:11434`.
  - Reference document upload (`POST /datasets/documents`) remains unimplemented on backend and is no longer called during Review Research.
- **What to Expect Next:** Start FastAPI and Next.js locally, open `/workspace?sessionId=4969f271-fec0-4c1e-a87a-02794612c727` to verify full historical hydration, and run a new `s.csv` study via `/new` → Review Research → Launch Research.

### [main] — Frontend UI/UX Refinement & 7 Custom Agent Avatars Ecosystem
- **Files Created / Modified:**
  - Created: `frontend/public/agents/{research-lead,literature,data,hypothesis,experiment,critic,report}.jpg` (7 original 3D-inspired matte vinyl figurine avatars)
  - Created: `frontend/src/components/agents/AgentAvatar.tsx`
  - Created: `frontend/src/components/agents/ResearchTeamSection.tsx`
  - Created: `frontend/src/components/layout/CommandPalette.tsx`
  - Modified: `frontend/src/lib/agents.ts` (extended centralized registry with nicknames, accents, avatar paths, alt text, personality, and Groq/Ollama-only `ACTIVE_PROVIDERS`)
  - Modified: `frontend/src/components/agents/AgentNode.tsx` (avatar-enabled React Flow node with status dot)
  - Modified: `frontend/src/components/workspace/LiveSessionMonitor.tsx` (Live Research Team strip + avatar attribution on outputs & SSE events)
  - Modified: `frontend/src/components/layout/AppShell.tsx` (functional `Ctrl+K` Command Palette + live backend connectivity indicator)
  - Modified: `frontend/src/components/dashboard/DashboardClient.tsx` ("Meet your research team" showcase section)
  - Modified: `frontend/src/app/settings/page.tsx` (theme switcher, live `/api/v1/health` status, Groq & Ollama cards, security policy, About ResearchGrid)
  - Modified: `frontend/src/app/globals.css` (reduced-motion-safe `rg-avatar-running` animation)
  - Modified: `docs/changelog.md`
- **What Changed & Why:** Implemented the premium UI/UX refinement and complete 7-agent custom miniature avatar ecosystem with zero new npm dependencies, zero backend contract changes, and zero hardcoded/fabricated research data.
- **Contracts / Env / Dependency Changes:** None.
- **Tests Executed:**
  - `npm --prefix frontend run typecheck` → `PASS` (exit 0)
  - `npm --prefix frontend run lint` → `PASS` (exit 0)
  - `npm --prefix frontend run build` → `PASS` (exit 0; 8/8 routes prerendered in 2.4s)
  - Browser visual screenshot check (light/dark × 5 viewports) → `NOT_RUN` (run locally in `npm run dev`)
- **Known Limitations / Follow-ups:**
  - Generated avatars are `.jpg` on pure white backgrounds inside clean rounded frames (consistent on both light & dark themes). Convert to transparent `.webp` later if full alpha cutouts are desired.
  - `critic.jpg` faces slightly left-front; `experiment.jpg` has a gentle smile (refine edits skipped due to transient HTTP 503 capacity error on the image model).
- **What to Expect Next:** Refresh `npm run dev` to inspect all 7 avatars, the `Ctrl+K` command palette, Dashboard team showcase, live Workspace team strip, and live Settings health check; then commit/push when ready.

### [main] — Frontend Dependencies — Fix `xlsx` High Vulnerabilities & `THREE.Clock` Deprecation Warning
- **Files Created / Modified:**
  - Modified: `frontend/package.json`, `frontend/package-lock.json`
  - Modified: `docs/changelog.md`
- **What Changed & Why:** Upgraded `xlsx` from vulnerable `0.18.5` (Prototype Pollution & ReDoS, `GHSA-4r6h-8v6p-xvw6` / `GHSA-5pgg-2g8v-p4x9`) to SheetJS's official patched release (`0.20.3` from `cdn.sheetjs.com`), clearing all `npm audit` vulnerabilities. Pinned `three` to `0.182.0` to eliminate the `THREE.Clock` deprecation warning emitted by `@react-three/fiber` `9.8.2` under `three@0.188.0`.
- **Contracts / Env / Dependency Changes:** `xlsx` → `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`, `three` → `0.182.0`.
- **Tests Executed:**
  - `npm --prefix frontend audit` (via install) → `PASS` (`0 vulnerabilities`)
  - `npm --prefix frontend run typecheck` → `PASS` (exit 0)
  - `npm --prefix frontend run lint` → `PASS` (exit 0)
  - `npm --prefix frontend run build` → `PASS` (exit 0; 8/8 routes prerendered)
- **Known Limitations / Follow-ups:** Can upgrade `three` again once `@react-three/fiber` migrates internally to `THREE.Timer`.
- **What to Expect Next:** Restart `npm run dev` to confirm the `THREE.Clock` warning is gone, then commit/push when ready.

### [main] — `DEPLOY-01`, `TEST-01`–`04` — Docker Packaging & Cross-Domain Validation / Resilience Suite
- **Files Created / Modified:**
  - Created: `backend/Dockerfile`, `backend/.dockerignore`, `docker-compose.yml`
  - Created: `backend/tests/test_validation_resilience.py` (4 cross-domain & resilience tests)
  - Modified: `phases.md`, `context.md`, `docs/changelog.md`
- **What Changed & Why:** Added containerization for the backend (`DEPLOY-01`) with a non-root user, persistent named volumes for SQLite and session-isolated storage, `/api/v1/health` healthcheck, and zero baked secrets. Added fixture-based cross-domain pipeline tests covering Education, Environment (sentinel `-200` replacement + raw preservation), Food Science (ANOVA + Kruskal-Wallis), and resilience/security (path traversal, bad extension, Groq `429` → Ollama failover, `404` envelope).
- **Contracts / Env / Dependency Changes:** None.
- **Tests Executed:**
  - `backend\.venv\Scripts\python.exe -m pytest backend/tests -v` → `PASS` (`63 passed, 1 warning, 2 subtests passed in 7.00s`)
  - `docker compose build` → `NOT_RUN` (Docker build not executed inside sandbox)
  - Live browser / Groq / OpenAlex run (`INTEGRATION-02`) → `NOT_RUN`
- **Known Limitations / Follow-ups:** Verify `docker compose build` and run live UCI CSV datasets with real Groq + OpenAlex credentials outside the sandbox.
- **What to Expect Next:** Review changes, run `git status` / `git push` when ready (changelog is up to date), and execute a live browser + Docker verification locally.

### [main] — `ORCH-02` — Remove OpenAI & Anthropic LLM Adapters (Cost Control)
- **Files Created / Modified:**
  - Modified: `backend/app/services/llm/{__init__,base,providers,factory}.py`
  - Modified: `backend/tests/test_llm.py`
  - Modified: `.env.example`, `context.md`, `docs/changelog.md`
- **What Changed & Why:** Removed `OpenAIProvider`, `AnthropicProvider`, their `LLMConfig` env fields, factory entries, health summary keys, and `.env.example` placeholders to avoid high paid API costs. Retained `GroqProvider` and local `OllamaProvider` with failover.
- **Contracts / Env / Dependency Changes:** `SUPPORTED_PROVIDERS` is now `("groq", "ollama")`; `OPENAI_*` and `ANTHROPIC_*` env vars are no longer read.
- **Tests Executed:**
  - `backend\.venv\Scripts\python.exe -m pytest backend/tests -v` → `PASS` (`59 passed, 1 warning, 2 subtests passed in 7.10s`)
- **Known Limitations / Follow-ups:** Remove `OPENAI_*` and `ANTHROPIC_*` lines manually from local `.env` (not edited here to protect secrets).
- **What to Expect Next:** Run live end-to-end tests (`INTEGRATION-02`) using Groq or local Ollama.

### [main] — `UI-03`, `UI-04`, `UI-05` — Live Session Monitor, History & Reports Wiring
- **Files Created / Modified:**
  - Created: `frontend/src/components/workspace/LiveSessionMonitor.tsx`
  - Modified: `frontend/src/app/workspace/page.tsx` (mounts `LiveSessionMonitor` when `?sessionId=` is present)
  - Modified: `frontend/src/app/history/page.tsx` (wired to `listResearchSessions`, live filter, workspace/report links)
  - Modified: `frontend/src/app/reports/page.tsx` (wired to `listResearchSessions`, `getSessionReport`, sanitized `<pre>` Markdown view, and `getReportExportUrl`)
  - Modified: `phases.md`, `context.md`, `docs/changelog.md`
- **What Changed & Why:** Completed Phase 5 frontend wiring against the live FastAPI + SSE backend (`UI-03`–`05`). Zero mock records are displayed on `/history` or `/reports`, Markdown is rendered safely as plain text (no `dangerouslySetInnerHTML`), and `/workspace?sessionId=<id>` streams real-time SSE events and agent outputs alongside the existing local workspace tools.
- **Contracts / Env / Dependency Changes:** None.
- **Tests Executed:**
  - `npm --prefix frontend run typecheck` → `PASS` (exit 0)
  - `npm --prefix frontend run lint` → `PASS` (exit 0)
  - `npm --prefix frontend run build` → `NOT_RUN`
- **Known Limitations / Follow-ups:**
  - Full live browser run (`INTEGRATION-02`) requires running both `uvicorn` (`:8000`) and `next dev` (`:3000`) with valid LLM credentials in `.env`.
- **What to Expect Next:** Run **`INTEGRATION-02`** (live full-stack run), **`TEST-01`–`04`** (UCI datasets + resilience suite), and **`DEPLOY-01`** (`Dockerfile` + `docker-compose.yml`).

### [main] — `UI-02`, `UI-03` — Live Session Payload Alignment, SSE Hook & Offline Font Fix
- **Files Created / Modified:**
  - Created: `frontend/src/hooks/useSessionEvents.ts`
  - Modified: `frontend/src/lib/api.ts` (added `buildUserContext` so `createResearchSession` sends canonical `{ research_question, user_context, dataset_id }` to FastAPI)
  - Modified: `frontend/src/app/layout.tsx` (removed `next/font/google` remote fetch in favor of local system fallback stack in `globals.css`)
  - Modified: `phases.md`, `docs/changelog.md`
- **What Changed & Why:** Removed offline `fonts.gstatic.com` dev warnings, created the typed SSE consumer hook (`useSessionEvents`) with `event_id` deduplication, live `agentStatuses` map, and clean terminal close, and aligned `createResearchSession` in `api.ts` with FastAPI's exact `POST /api/v1/sessions` contract so `/new` submits cleanly without backend changes.
- **Contracts / Env / Dependency Changes:** None.
- **Tests Executed:**
  - `npm --prefix frontend run typecheck` → `PASS` (exit 0)
  - `npm --prefix frontend run lint` → `PASS` (exit 0)
- **Known Limitations / Follow-ups:**
  - `uploadReferenceDocument` targets `/datasets/documents` (not yet implemented on backend; only runs if user attaches PDF/DOCX/TXT reference docs).
  - `useSessionEvents` needs to be mounted inside `/workspace` alongside the live viewers & Markdown export (`UI-04`).
- **What to Expect Next:** Wire `/workspace` viewers + React Flow to `useSessionEvents`, `/outputs/{agent_id}`, `/statistics`, `/report`, and `/report/export?format=md` (`UI-04`), then `/history` & `/reports` (`UI-05`).

### [main] — `FOUNDATION-04`, `UI-01` — Frontend Typecheck Cleared & Typed `/api/v1` API Client Aligned
- **Files Created / Modified:**
  - Modified: `frontend/src/types/research.ts`
  - Modified: `frontend/src/lib/api.ts`
  - Modified: `phases.md`, `context.md`, `docs/changelog.md`
- **What Changed & Why:** Verified the prior `framer-motion` `TS7016` error is resolved (`tsc --noEmit` now passes cleanly). Added canonical backend-aligned TypeScript interfaces (`SseWorkflowEvent`, `HealthResponse`, `SessionSummary`, `SessionDetail`, `SessionListResponse`, `AgentOutputResponse`, `SessionStatisticsResponse`, `SessionReportResponse`, `DatasetPreviewResponse`) and typed REST/URL helpers in `frontend/src/lib/api.ts` (`checkBackendHealth`, `previewDataset`, `listResearchSessions`, `getResearchSession`, `getAgentOutput`, `getSessionStatistics`, `getSessionReport`, `getReportExportUrl`, `getSessionEventsUrl`). Kept existing request helpers backward-compatible.
- **Contracts / Env / Dependency Changes:** None.
- **Tests Executed:**
  - `npm --prefix frontend run typecheck` → `PASS` (exit 0)
  - `npm --prefix frontend run lint` → `PASS` (exit 0)
  - `npm --prefix frontend run build` → `NOT_RUN` (deferred to full UI integration verification)
- **Known Limitations / Follow-ups:**
  - Existing `CreateSessionRequest` in `api.ts` still carries extra UI metadata fields that will be trimmed/mapped cleanly in `UI-02`.
- **What to Expect Next:** Implement `UI-02` (connect `/new` to live dataset upload/synthetic + session start) and `UI-03` (SSE consumer hook + live React Flow status updates).

### [main] — `API-01`–`03`, `SSE-01`, `INTEGRATION-01` — FastAPI REST API & SSE Event Streaming
- **Files Created / Modified:**
  - Created: `backend/app/core/{__init__,config,errors}.py`
  - Created: `backend/app/api/{__init__,datasets,sessions,events}.py`
  - Created: `backend/app/main.py`
  - Created: `backend/tests/test_api.py` (4 integration tests)
  - Modified: `phases.md`, `context.md`, `docs/changelog.md`
- **What Changed & Why:** Implemented the full FastAPI REST and SSE layer matching `architecture.md` Sections 11 and 12: environment-driven config (`AppSettings`), canonical error envelope (`{ error: { code, message, details } }`), CORS, `lifespan` SQLite shutdown hook, `/api/v1/health`, CSV upload / synthetic generation / preview endpoints, session lifecycle with background `ResearchWorkflow` execution, `409` duplicate-start protection, per-agent output/statistics/report/Markdown export endpoints, and SSE streaming with monotonic `seq` + `Last-Event-ID` replay.
- **Contracts / Env / Dependency Changes:** Uses existing `.env.example` keys and `backend/requirements.txt` (`fastapi 0.168.4`, `uvicorn 0.58.0`). No new packages added.
- **Tests Executed:**
  - `backend\.venv\Scripts\python.exe -m pytest backend/tests -v` → `PASS` (`59 passed, 1 warning, 4 subtests passed in 6.44s`)
- **Known Limitations / Follow-ups:**
  - `test_api.py` uses fake LLM/literature clients; live provider tests require valid credentials in `.env`.
  - Starlette emits a non-blocking deprecation notice recommending `httpx2` for `TestClient`.
  - `FOUNDATION-04` (`framer-motion` `TS7016`) remains open on the frontend.
- **What to Expect Next:** Resolve `FOUNDATION-04` on the frontend, then wire `UI-01`–`05` to the live FastAPI + SSE backend (`INTEGRATION-02`).

### [main] — Backend Virtual Environment (`backend/.venv`) & Docs Sync
- **Files Created / Modified:**
  - Created: `backend/requirements.txt` (and local gitignored `backend/.venv/`)
  - Modified: `architecture.md`, `backend/README.md`, `context.md`, `docs/changelog.md`
- **What Changed & Why:** Created a project-local Python 3.14.6 virtual environment at `backend/.venv` (already ignored by `.gitignore`), added `backend/requirements.txt`, installed `fastapi 0.168.4`, `uvicorn 0.58.0`, `pydantic 2.14.4`, `pandas 3.1.2`, `numpy 2.5.5`, `scipy 1.18.1`, `statsmodels 0.15.0`, `httpx 0.29.0`, `python-dotenv 1.2.4`, `python-multipart 0.0.37`, and `pytest 9.2.0`. Synced `architecture.md`, `backend/README.md`, and `context.md` to reflect the venv setup, `DB-01` stdlib `sqlite3` choice, `ORCH-06` `ThreadPoolExecutor` orchestrator, and current implemented layout.
- **Contracts / Env / Dependency Changes:** Added `backend/requirements.txt`.
- **Tests Executed:**
  - `backend\.venv\Scripts\python.exe -m pytest backend/tests -v` → `PASS` (`55 passed, 4 subtests passed in 23.64s`)
- **Known Limitations / Follow-ups:**
  - `API-01`–`03` and `SSE-01` (FastAPI endpoints & SSE streaming) are not yet implemented.
  - `FOUNDATION-04` (`framer-motion` `TS7016`) remains open on the frontend.
- **What to Expect Next:** Implement `API-01`–`03` and `SSE-01` inside `backend/.venv` to expose the workflow, SQLite DB, and storage over HTTP + SSE.

### [main] — `ORCH-06`, `DB-01`, `DB-02` — Workflow Orchestrator, SQLite Persistence & Local File Storage
- **Files Created / Modified:**
  - Created: `backend/app/graph/{__init__,routing,workflow}.py`
  - Created: `backend/app/database/{__init__,schema,connection,repositories}.py`
  - Created: `backend/app/services/storage/{__init__,service}.py`
  - Created: `backend/tests/{test_graph,test_database_storage}.py` (11 new tests)
  - Modified: `backend/app/agents/__init__.py` (exported all 7 `run_*` agent entrypoints)
  - Modified: `backend/app/database/repositories.py` (fixed `INSERT OR IGNORE` idempotent `seq` lookup using `cur.rowcount`)
  - Modified: `phases.md`, `context.md`, `docs/changelog.md`
- **What Changed & Why:** Implemented the runnable 7-agent workflow orchestrator (`ORCH-06`) using stdlib `concurrent.futures.ThreadPoolExecutor` for parallel `literature` + `data` execution with deterministic barrier merge, bounded Critic revision loops (`max_revisions = 2`), limited-report fallback, and optional `event_callback` / `checkpoint_callback` hooks. Implemented the 9-table SQLite repository layer (`DB-01`) using stdlib `sqlite3` with WAL mode, `PRAGMA foreign_keys = ON`, parameterized queries, atomic `save_state_checkpoint`, and `workflow_events` monotonic `seq` + `Last-Event-ID` replay. Implemented session-isolated local file storage (`DB-02`) with canonical path-traversal blocking, extension allowlist (`.csv`/`.md`), size limit enforcement, and SHA-256 hashing.
- **Contracts / Env / Dependency Changes:** Zero new packages installed; uses stdlib `sqlite3`, `concurrent.futures`, `hashlib`, `pathlib`. Note: `fastapi` and `langgraph` are not yet installed in the local Python 3.14.6 environment.
- **Tests Executed:**
  - `C:\Users\HIMESH\AppData\Local\Python\bin\python.exe -m unittest discover -s backend/tests -v` → `PASS` (55/55 tests passed in 0.606s)
- **Known Limitations / Follow-ups:**
  - `API-01`–`03` and `SSE-01` (FastAPI endpoints & SSE streaming) are not yet implemented.
  - `FOUNDATION-04` (`framer-motion` `TS7016`) remains open on the frontend.
- **What to Expect Next:** Install `fastapi` (and optionally `pytest`) locally, then build `API-01`–`03` and `SSE-01` to expose the workflow, SQLite DB, and storage over HTTP + SSE.

### [main] — Docs Cleanup — Remove Team Protocol/Names & Split Tasks into Backend / Frontend
- **Files Created / Modified / Deleted:**
  - Deleted: `TEAM.md`
  - Modified: `AGENTS.md`, `README.md`, `rules.md`, `context.md`, `phases.md`, `PRD.md`, `architecture.md`, `design.md`, `docs/changelog.md`
- **What Changed & Why:** Removed the 5-member team onboarding protocol, branch-mapping table, and personal names from active project documentation. Reorganized `phases.md` into clean **Backend (`backend/`)**, **Frontend (`frontend/`)**, and **Integration & Validation** tracks reflecting the single-branch `main` workflow. Confirmed via `git ls-remote --heads origin` that only `refs/heads/main` remains on the remote repository (all 5 feature branches pruned).
- **Contracts / Env / Dependency Changes:** None.
- **Tests Executed:**
  - `git ls-remote --heads origin` → `PASS` (only `refs/heads/main` exists remotely)
  - Code tests → `NOT_RUN` (documentation-only update; `44/44` backend tests previously passed on `main` at `6a783f4`)
- **Known Limitations / Follow-ups:**
  - `framer-motion` `15.0.3` still shows `TS7016` during `frontend` `typecheck`.
- **What to Expect Next:** Begin remaining Backend tasks on `main` starting with **`ORCH-06`** (orchestrator workflow assembly), `DB-01`/`02`, and `API-01`.

### [feature/literature-report] — `LIT-01`–`LIT-03`, `REPORT-01`–`REPORT-02` — Literature Client, Citation Registry, 16-Section Renderer & Agents
- **Author:** Implemented by Member 1 (Himesh, Project Owner) for Member 3 (Abhinav) review
- **Files Created / Modified:**
  - Created: `backend/app/services/literature/{__init__,client,citations}.py`
  - Created: `backend/app/services/reports/{__init__,renderer}.py`
  - Created: `backend/app/agents/{literature,report}.py`
  - Created: `backend/tests/test_literature_report.py` (4 tests)
  - Modified: `phases.md`, `context.md`, `docs/changelog.md`
- **What Changed & Why:** Implemented OpenAlex + Crossref DOI verification client (`LIT-01`), immutable `[SRC_###]` registry & validator (`LIT-02`), Literature Agent with graceful `literature_unavailable` outage degradation (`LIT-03`), 16-section Markdown report renderer with strict citation validation & `"not computed"` placeholders (`REPORT-01`), and Report Agent handling both `APPROVED` and `COMPLETED_WITH_LIMITATIONS` outcomes (`REPORT-02`).
- **Contracts / Env / Dependency Changes:** Uses already-installed `httpx 0.28.1` and existing `.env.example` keys (`OPENALEX_EMAIL`, `CROSSREF_MAILTO`).
- **Tests Executed:**
  - `C:\Users\HIMESH\AppData\Local\Python\bin\python.exe -m unittest discover -s backend/tests -v` → `PASS` (44/44 tests passed in 0.197s)
  - Live OpenAlex / Crossref network calls → `NOT_RUN` (tested via mocked HTTP)
- **Known Limitations / Follow-ups:**
  - `LIT-01`–`03` and `REPORT-01`–`02` marked `IN_REVIEW` pending team review.
- **What to Expect Next:** Merge all branches cleanly into `main`, safely delete merged feature branches, and continue on `main` (starting with `ORCH-06` LangGraph workflow assembly).

### [feature/statistics] — `STAT-01`–`STAT-05` — Data Prep, Synthetic Generator, Statistical Registry & Data/Experiment Agents
- **Author:** Implemented by Member 1 (Himesh, Project Owner) for Member 2 (Chandu) review
- **Files Created / Modified:**
  - Created: `backend/app/services/statistics/{__init__,data_prep,synthetic,registry}.py`
  - Created: `backend/app/agents/{data,experiment}.py`
  - Created: `backend/tests/test_statistics.py` (6 numerical/integration tests)
  - Modified: `phases.md`, `docs/changelog.md`
- **What Changed & Why:** Implemented deterministic CSV validation/profiling/cleaning (`STAT-01`, preserves raw CSV, replaces sentinel codes like `-200`, flags duplicates/constant columns/IQR outliers), seeded synthetic generator (`STAT-02`, always labeled `SYNTHETIC`), allowlisted 10-method statistical registry (`STAT-03`, zero `exec`/`eval`, SciPy/statsmodels/pandas/NumPy with HC3/VIF/effect sizes/CIs/assumptions), Data Agent (`STAT-04`), and Experiment Agent (`STAT-05`, full reproducibility metadata).
- **Contracts / Env / Dependency Changes:** Uses already-installed `pandas 3.0.3`, `numpy 2.5.4`, `scipy 1.18.0`, `statsmodels 0.15.0`.
- **Tests Executed:**
  - `C:\Users\HIMESH\AppData\Local\Python\bin\python.exe -m unittest discover -s backend/tests -v` → `PASS` (40/40 tests passed in 0.318s — including `1e-6` numerical reference checks against SciPy)
- **Known Limitations / Follow-ups:**
  - `STAT-01`–`05` marked `IN_REVIEW` pending team review.
- **What to Expect Next:** Switch to `feature/literature-report` for `LIT-01`–`03` and `REPORT-01`–`02`, then merge all branches cleanly into `main` and prune merged feature branches.

### [feature/orchestration] — `ORCH-05` — Critic Agent (`critic`) & Planted-Error Tests
- **Author:** Member 1 (Himesh)
- **Files Created / Modified:**
  - Created: `backend/app/agents/critic.py` (`run_critic`, `run_deterministic_checks`, `build_critic_user_prompt`, `SYSTEM_PROMPT`)
  - Created: `backend/tests/test_critic.py` (6 tests covering clean approval, planted fake DOI, planted mismatched p-value, planted causal overclaim, untestable hypothesis override, and LLM failure)
  - Modified: `phases.md`, `context.md`, `docs/changelog.md`
- **What Changed & Why:** Implemented the `critic` agent node (`ORCH-05`) per `architecture.md` Section 5 and `rules.md` Sections 1 & 11. Pairs deterministic scientific-integrity rule checks (`MALFORMED_DOI`, `UNVERIFIED_DOI`, `UNVERIFIED_CITATION_ID`, `P_VALUE_DECISION_MISMATCH`, `MISSING_EXPERIMENT_RESULTS`, `MISSING_ASSUMPTION_CHECKS`, `CAUSAL_OVERCLAIM`, `UNTESTABLE_HYPOTHESIS`, `UNSUPPORTED_RESEARCH_PLAN`) with structured LLM review. Prevents the LLM from overriding blocking deterministic errors with `APPROVED`, preserves immutable `critic_feedback` history, and fails cleanly with `CriticDecision.FAILED` on `LLMError`.
- **Contracts / Env / Dependency Changes:** None.
- **Tests Executed:**
  - `C:\Users\HIMESH\AppData\Local\Python\bin\python.exe -m unittest discover -s backend/tests -v` → `PASS` (34/34 tests passed in 0.030s — 6 critic + 4 hypothesis + 5 research_lead + 10 LLM + 9 schema tests)
- **Known Limitations / Follow-ups:**
  - `ORCH-05` is marked `IN_REVIEW` pending review from Member 3 (Abhinav).
  - `ORCH-06` (full LangGraph assembly) is waiting on `STAT-04–05` (Chandu) and `LIT-03` / `REPORT-02` (Abhinav).
- **What to Expect Next (for reviewers & dependent members):**
  1. Reviewers review `ORCH-03`/`ORCH-04` (Member 2 — Chandu) and `ORCH-05` (Member 3 — Abhinav).
  2. Himesh is now ready to commit & push `ORCH-03`, `ORCH-04`, and `ORCH-05` to `origin/feature/orchestration`.

### [feature/orchestration] — `ORCH-04` — Hypothesis Agent (`hypothesis`) & Unit Tests
- **Author:** Member 1 (Himesh)
- **Files Created / Modified:**
  - Created: `backend/app/agents/hypothesis.py` (`run_hypothesis`, `build_hypothesis_user_prompt`, `SYSTEM_PROMPT`)
  - Created: `backend/tests/test_hypothesis.py` (4 unit tests covering testable hypothesis, unknown-variable & unverified-citation guardrails, revision history with Critic feedback, and LLM failure)
  - Modified: `phases.md`, `context.md`, `docs/changelog.md`
- **What Changed & Why:** Implemented the `hypothesis` agent node (`ORCH-04`) per `architecture.md` Section 5. Appends immutable `HypothesisSpec` revisions to `state.hypotheses`, syncs `revision_number`, replaces `state.statistical_analysis_plan`, wraps all untrusted inputs in explicit delimiters, flags unknown dataset variables (marking `is_testable=False`), strips unverified `supporting_source_ids` not present in `verified_citations`, and fails cleanly on `LLMError` without fabricating hypotheses.
- **Contracts / Env / Dependency Changes:** None.
- **Tests Executed:**
  - `C:\Users\HIMESH\AppData\Local\Python\bin\python.exe -m unittest discover -s backend/tests -v` → `PASS` (28/28 tests passed in 0.027s — 4 hypothesis + 5 research_lead + 10 LLM + 9 schema tests)
- **Known Limitations / Follow-ups:**
  - `ORCH-04` is marked `IN_REVIEW` pending review from Member 2 (Chandu).
- **What to Expect Next (for reviewers & dependent members):**
  1. Member 2 (Chandu) reviews `backend/app/agents/hypothesis.py`.
  2. Himesh proceeds to **`ORCH-05`** (`critic` agent with deterministic rule checks).

### [feature/orchestration] — `ORCH-03` — Research Lead Agent (`research_lead`) & Unit Tests
- **Author:** Member 1 (Himesh)
- **Files Created / Modified:**
  - Created: `backend/app/agents/__init__.py`
  - Created: `backend/app/agents/research_lead.py` (`run_research_lead`, `build_research_lead_user_prompt`, `SYSTEM_PROMPT`)
  - Created: `backend/tests/test_research_lead.py` (5 unit tests covering valid, ambiguous/unsupported, trivially short, LLM failure, and missing-profile prompt cases)
  - Modified: `phases.md`, `context.md`, `docs/changelog.md`
- **What Changed & Why:** Implemented the `research_lead` agent node (`ORCH-03`) per `architecture.md` Section 5. Wraps untrusted user inputs and bounded dataset metadata in explicit XML-style delimiters (prompt-injection defense per `rules.md` Section 8), never invents dataset variables, deterministically flags trivially short/non-alpha questions without spending an LLM call, records `LLMMetadata` and lifecycle events, and fails cleanly with `ErrorRecord` on `LLMError` without fabricating a `ResearchPlan`. Never mutates caller state in place.
- **Contracts / Env / Dependency Changes:** None (uses existing `ResearchState`, `ResearchPlan`, and `LLMProvider`).
- **Tests Executed:**
  - `C:\Users\HIMESH\AppData\Local\Python\bin\python.exe -m unittest discover -s backend/tests -v` → `PASS` (24/24 tests passed in 0.069s — 5 research_lead + 10 LLM + 9 schema tests)
  - Prior live LLM smoke checks recorded truthfully: `groq` → `FAIL` (`LLMConfigurationError` — `GROQ_MODEL` empty in `.env`); `ollama` (`llama3.2:1b`) → connected, `FAIL` (`LLMSchemaValidationError` — small model echoed JSON Schema keys, correctly rejected by Pydantic `extra="forbid"`).
- **Known Limitations / Follow-ups:**
  - `ORCH-03` is marked `IN_REVIEW` pending review from Member 2 (Chandu).
  - Consider updating `OllamaProvider` to use native JSON Schema `format` before live local-model testing.
- **What to Expect Next (for reviewers & dependent members):**
  1. Member 2 (Chandu) reviews `backend/app/agents/research_lead.py`.
  2. Himesh proceeds to **`ORCH-04`** (`hypothesis` agent) and **`ORCH-05`** (`critic` agent).

### [feature/orchestration] — `ORCH-02` — Unified `LLMProvider` Abstraction & 4 Adapters
- **Author:** Member 1 (Himesh)
- **Files Created / Modified:**
  - Created: `backend/app/services/__init__.py`
  - Created: `backend/app/services/llm/__init__.py`
  - Created: `backend/app/services/llm/base.py` (`LLMProvider`, `LLMConfig`, `StructuredLLMResult`, `BaseHTTPJSONProvider`, `default_http_post`, `extract_json_object`, `build_schema_instruction`, explicit exception hierarchy)
  - Created: `backend/app/services/llm/providers.py` (`GroqProvider`, `OpenAIProvider`, `AnthropicProvider`, `OllamaProvider`)
  - Created: `backend/app/services/llm/factory.py` (`FailoverLLMProvider`, `create_provider`, `create_llm_client`, `get_configured_providers_summary`)
  - Created: `backend/tests/test_llm.py` (10 mocked unit tests covering all 4 adapters, retries, schema errors, failover, env config, and secret-free health summary)
  - Modified: `phases.md`, `context.md`, `docs/changelog.md`
- **What Changed & Why:** Implemented the provider-independent `LLMProvider` layer matching `architecture.md` Section 8 and `.env.example` variable names. Uses stdlib `urllib.request` behind an injectable `http_post` transport so zero extra SDKs are needed for core structured-output calls and unit testing is fully deterministic. Enforces non-streaming JSON calls, strict Pydantic validation, bounded exponential-backoff retries on HTTP `429`/`5xx`/timeout/schema errors, ordered failover (`LLM_FAILOVER_ORDER`), and explicit failures with zero fabricated responses or hardcoded keys/model IDs.
- **Contracts / Env / Dependency Changes:** Reads existing `.env.example` variables (`LLM_PROVIDER`, `LLM_FAILOVER_ORDER`, `GROQ_*`, `OPENAI_*`, `ANTHROPIC_*`, `OLLAMA_*`, `LLM_*`). No new packages or env vars added.
- **Tests Executed:**
  - `C:\Users\HIMESH\AppData\Local\Python\bin\python.exe -m unittest discover -s backend/tests -v` → `PASS` (19/19 tests passed in 0.027s — 10 LLM + 9 schema tests)
  - Live provider API calls (Groq / OpenAI / Anthropic / Ollama) → `NOT_RUN` (no authorized API keys or local Ollama model configured in this session)
- **Known Limitations / Follow-ups:**
  - `ORCH-02` is marked `IN_REVIEW` pending review from Member 5 (Charan).
  - Live smoke checks for Groq and Ollama should be run once `.env` keys/models are configured locally.
- **What to Expect Next (for reviewers & dependent members):**
  1. Member 5 (Charan) reviews `backend/app/services/llm/` (and can reuse `get_configured_providers_summary()` inside `/api/v1/health`).
  2. Himesh proceeds to **`ORCH-03`** (`research_lead`), **`ORCH-04`** (`hypothesis`), and **`ORCH-05`** (`critic`).

### [feature/orchestration] — Docs Policy — Enforce Milestone-Based Merges to `main`
- **Author:** Member 1 (Himesh)
- **Files Modified:** `rules.md`, `TEAM.md`, `docs/changelog.md`
- **What Changed & Why:** Codified the milestone-based PR merge policy (avoid big-bang end-of-project merges, sync from `origin/main` after each milestone merge, and follow the canonical dependency merge order) to reduce merge conflicts and catch contract mismatches early.
- **Contracts / Env / Dependency Changes:** None.
- **Tests Executed:** Documentation-only update (`NOT_RUN — no code changed`).
- **Known Limitations / Follow-ups:** None.
- **What to Expect Next (for reviewers & dependent members):** Review `ORCH-01` and merge it into `main` as the first milestone; then sync feature branches from `origin/main`.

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
