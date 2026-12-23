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
