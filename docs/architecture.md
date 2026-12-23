# Technical Architecture and Integration Contracts

**Project:** AI-Powered Scientific Research Automation and Multi-Agent Collaboration Platform
**Status:** Phases 1–4 Implemented (Backend Core, All 7 Agents, Orchestrator, SQLite, Storage & Basic Frontend UI)
**Source of Truth:** This document defines the canonical three-tier architecture, repository layout, `ResearchState`, agent I/O contracts, LLM provider abstraction, SQLite schema, REST API endpoints, SSE event contracts, and Docker deployment design. Tracked Backend/Frontend task status lives in [phases.md](phases.md).

> **Important Distinction:** Core backend services, all 7 specialized agents, the multi-agent orchestrator (`ORCH-06`), SQLite persistence (`DB-01`), session-isolated local file storage (`DB-02`), and the basic frontend UI foundation are **implemented on `main`**. FastAPI HTTP/SSE endpoints (`API-01`–`03`, `SSE-01`), live frontend wiring (`UI-01`–`05`), and Docker (`DEPLOY-01`) remain **planned target contracts**.

---

## 1. Three-Tier Architecture

The platform preserves the official three-tier application architecture:

- **Presentation Layer:** Next.js, React, TypeScript, Tailwind CSS, React Flow, Recharts, Lucide React. Consumes REST APIs and SSE streams; never runs research logic or stores provider API keys.
- **Application Layer:** Python, FastAPI, LangGraph, seven specialized AI agents, provider-independent LLM service, literature retrieval service, allowlisted statistical computation service, report generation service, and session manager.
- **Data Layer:** SQLite (behind modular repository interfaces), isolated local file-storage service (raw CSVs, cleaned datasets, generated Markdown reports), execution metadata, and audit history.
- **External Integrations (isolated behind adapters):** Groq, OpenAI, Anthropic, local offline inference (Ollama), and scientific literature APIs (OpenAlex / Crossref provisional pair).

```mermaid
flowchart TB
    subgraph Presentation["Presentation Layer (Next.js + React)"]
        UI["Research Grid UI"]
        RF["React Flow Agent Graph"]
        Charts["Recharts Visualizations"]
        SSEClient["SSE Event Consumer"]
    end

    subgraph Application["Application Layer (FastAPI + LangGraph)"]
        API["FastAPI REST + SSE API"]
        Mgr["Session & Execution Manager"]
        Graph["LangGraph Orchestrator"]
        Agents["7 Specialized AI Agents"]
        LLM["LLMProvider Abstraction"]
        LitSvc["Literature Service"]
        StatSvc["Statistical Method Registry (pandas/SciPy/statsmodels)"]
        RepSvc["Report Generation Service"]
    end

    subgraph Data["Data Layer"]
        Repo["Modular Repository Interfaces"]
        DB[("SQLite Database")]
        Storage["Local File Storage (Session-Isolated)"]
    end

    subgraph External["External Services"]
        Groq["Groq API"]
        OpenAI["OpenAI API"]
        Anthropic["Anthropic API"]
        Ollama["Ollama (Offline Fallback)"]
        LitAPI["OpenAlex / Crossref APIs"]
    end

    UI --> API
    RF --> SSEClient
    Charts --> API
    SSEClient -. "SSE Stream" .-> API
    API --> Mgr
    Mgr --> Graph
    Mgr --> Repo
    Graph --> Agents
    Agents --> LLM
    Agents --> LitSvc
    Agents --> StatSvc
    Agents --> RepSvc
    Repo --> DB
    Mgr --> Storage
    StatSvc --> Storage
    RepSvc --> Storage
    LLM --> Groq
    LLM --> OpenAI
    LLM --> Anthropic
    LLM --> Ollama
    LitSvc --> LitAPI
```

---

## 2. Technology Stack & Selection Rationale

### Official Core Stack **[OFFICIAL]**
| Layer | Technology | Rationale |
|---|---|---|
| Frontend | Next.js, React, React Flow | Modern React App Router foundation + interactive directed graph for 7-agent workflow |
| Backend | Python, FastAPI | Native Python ecosystem for scientific computing + typed Pydantic APIs + SSE support |
| Orchestration | LangGraph | Explicit shared state, parallel branches, reducers, conditional edges, bounded cycles |
| LLM Providers | Groq, OpenAI, Anthropic + Offline fallback | Required multi-provider support with free/local resilience |
| Database | SQLite | Zero-ops local persistence; no hosted database required during certification MVP |
| Scientific Computing | pandas, NumPy, SciPy, statsmodels | Industry-standard deterministic numerical and statistical libraries |
| Real-Time Updates | Server-Sent Events (SSE) | Unidirectional server→client streaming, simpler and more reliable than WebSockets here |
| Containerization | Docker | Reproducible backend runtime with volume-mounted persistence |

### Supporting Technologies **[PROPOSED / TEAM-APPROVED]**
| Technology | Purpose | Status |
|---|---|---|
| TypeScript | Strict frontend typing matching backend contracts | Installed (Phase 1) |
| Tailwind CSS | Consistent, lightweight styling system | Installed (Phase 1) |
| Lucide React | Clean neutral iconography | Installed (Phase 1) |
| `@xyflow/react` | React Flow v12 interactive agent graph | Installed (Phase 1) |
| Recharts | Statistical visualization charts | Planned (Phase 5) |
| shadcn/ui patterns | Reusable accessible UI primitives | Optional/lightweight primitives in Phase 1 |
| Pydantic v2 | Shared backend schemas & structured LLM outputs | Installed (`backend/.venv`, `backend/requirements.txt`) |
| Uvicorn | ASGI server for FastAPI | Installed (`backend/.venv`) |
| Lightweight `sqlite3` repositories | Modular persistence layer (9 tables, WAL mode, FK ON) | Implemented (`DB-01`, stdlib `sqlite3`) |
| Orchestrator (`ThreadPoolExecutor`) | Parallel `literature` + `data`, barrier sync, bounded Critic loop | Implemented (`ORCH-06`, stdlib; swappable with LangGraph later) |
| Pytest / `unittest` | Backend, agent, numerical, and API testing | Installed (`backend/.venv`) |
| Ollama | Local offline LLM inference fallback | Planned (Phase 2, hardware-dependent) |
| OpenAlex + Crossref | Free scholarly retrieval + DOI verification | Provisional primary choice [UNRESOLVED] |
| Docker Compose | Local multi-volume orchestration convenience | Planned (Phase 7) |

---

## 3. Repository Structure

```text
AI Research Automation/
├── PRD.md                    # Official objectives, requirements, scope
├── architecture.md           # This file: architecture & contracts
├── design.md                 # UI/UX system & screen specifications
├── rules.md                  # Mandatory engineering & scientific rules
├── phases.md                 # 7 phases, task IDs, owners, progress
├── context.md                # Concise session context
├── AGENTS.md                 # Antigravity workspace rule loader
├── README.md                 # Entry point & setup instructions
├── .env.example              # Safe environment variable template
├── .gitignore                # Git exclusions
├── frontend/                 # IMPLEMENTED IN PHASE 1 (basic UI foundation)
│   ├── src/
│   │   ├── app/              # Next.js App Router pages
│   │   ├── components/       # Shell, dashboard, agents, ui
│   │   ├── hooks/            # Future SSE/API hooks
│   │   ├── lib/              # Agent definitions, helpers, formatting
│   │   └── types/            # Shared TypeScript contracts
│   └── tests/                # Frontend smoke/unit tests
├── backend/                  # IMPLEMENTED: schemas, LLM, stats, literature, reports, 7 agents, graph, DB, storage
│   ├── .venv/                # Project-local Python virtual environment (gitignored)
│   ├── requirements.txt      # Pinned backend dependency ranges
│   ├── tests/                # Unit, numerical, planted-error, graph & DB/storage tests
│   └── app/
│       ├── main.py           # Planned (API-01) — FastAPI entrypoint
│       ├── api/              # Planned (API-02/03, SSE-01) — REST routes & SSE endpoint
│       ├── agents/           # IMPLEMENTED: all 7 agents
│       ├── graph/            # IMPLEMENTED (ORCH-06): routing.py, workflow.py
│       ├── services/
│       │   ├── llm/          # IMPLEMENTED (ORCH-02): LLMProvider + 4 adapters
│       │   ├── statistics/   # IMPLEMENTED (STAT-01..03): data_prep, synthetic, registry
│       │   ├── literature/   # IMPLEMENTED (LIT-01..02): client, citations
│       │   ├── reports/      # IMPLEMENTED (REPORT-01): 16-section Markdown renderer
│       │   └── storage/      # IMPLEMENTED (DB-02): session-isolated LocalFileStorage
│       ├── schemas/          # IMPLEMENTED (ORCH-01): canonical Pydantic v2 schemas
│       ├── database/         # IMPLEMENTED (DB-01): schema, connection, repositories
│       └── core/             # Planned (API-01) — config, logging, error envelope
├── datasets/                 # Validation datasets (gitignored raw files)
├── reports/                  # Generated reports (gitignored runtime output)
├── scripts/                  # Helper scripts (future)
└── docs/                     # Change logs & supplemental notes
```

> **Note:** Phase 1 uses `frontend/src/app/` (standard Next.js `src/` convention) so app code, components, hooks, lib, and types stay cleanly grouped.

---

## 4. Status Enums (Canonical)

All documents, backend schemas, SQLite rows, SSE payloads, and frontend components must use these exact enums:

### `AgentId`
`research_lead` | `literature` | `data` | `hypothesis` | `experiment` | `critic` | `report`

### `AgentStatus`
- `PENDING` — Waiting for upstream dependencies
- `RUNNING` — Currently executing
- `COMPLETED` — Finished successfully with valid structured output
- `FAILED` — Terminated with unrecoverable error
- `REVISION_REQUIRED` — Triggered by Critic for bounded re-execution
- `SKIPPED` — Intentionally bypassed (e.g., upstream insufficient data)

### `SessionStatus`
- `CREATED` — Session created, not yet started
- `PENDING` — Queued for execution
- `RUNNING` — Workflow currently executing
- `COMPLETED` — Workflow finished with Critic `APPROVED`
- `COMPLETED_WITH_LIMITATIONS` — Revision limit reached or partial evidence; limited report generated
- `INSUFFICIENT_DATA` — Dataset/question cannot support valid hypothesis testing
- `FAILED` — Workflow terminated due to error

### `CriticDecision`
- `APPROVED`
- `REVISE_HYPOTHESIS`
- `REVISE_EXPERIMENT`
- `INSUFFICIENT_DATA`
- `FAILED`

### `DatasetSourceType`
- `UPLOADED_CSV`
- `SYNTHETIC`

---

## 5. Seven-Agent Architecture & Workflow

```mermaid
flowchart TD
    Start(["User Question + Dataset"]) --> RL["Research Lead Agent (research_lead)"]
    RL --> Lit["Literature Agent (literature)"]
    RL --> Data["Data Agent (data)"]
    Lit --> Sync{{"Synchronization Barrier"}}
    Data --> Sync
    Sync --> Hyp["Hypothesis Agent (hypothesis)"]
    Hyp --> Exp["Experiment Agent (experiment)"]
    Exp --> Critic["Critic Agent (critic)"]

    Critic -- "APPROVED" --> Rep["Report Agent (report)"]
    Critic -- "REVISE_EXPERIMENT (rev < max)" --> Exp
    Critic -- "REVISE_HYPOTHESIS (rev < max)" --> Hyp
    Critic -- "INSUFFICIENT_DATA" --> Limited["Report Agent (Limited Report)"]
    Critic -- "rev >= max_revisions" --> Limited
    Critic -- "FAILED" --> Fail(["Graceful Failure + Diagnostics"])

    Rep --> End(["Final Scientific Report"])
    Limited --> End
```

### Parallel Execution & Synchronization
- `literature` and `data` run in parallel after `research_lead` finishes.
- `hypothesis` **waits for both** branches to reach a terminal state (`COMPLETED` or `FAILED`/`SKIPPED`).
- If `literature` fails due to external API outage, the workflow **may continue with an explicit warning** (`literature_unavailable`) and must never fabricate citations.
- If `data` fails on a malformed dataset, the workflow halts at `INSUFFICIENT_DATA` or `FAILED`.

### Bounded Revision Loops
- Default `max_revisions = 2`.
- Every revision increments `revision_count` and appends (never overwrites) to `hypotheses_history`, `experiment_history`, and `critic_history`.
- When `revision_count >= max_revisions` and Critic still does not approve, the workflow routes to `report` with `session_status = COMPLETED_WITH_LIMITATIONS`, listing every unresolved critique.

### Agent Input / Output / Ownership Matrix

| Agent | Owner | Required Inputs | Structured Output | Key Tools | Failure Handling |
|---|---|---|---|---|---|
| `research_lead` | M1 | `research_question`, optional context, dataset metadata | `ResearchPlan` (`domain`, `objectives`, `scope`, `required_tasks`, `is_supported`, `warnings`) | LLMProvider | Mark unsupported/ambiguous questions; never invent variables |
| `literature` | M3 | `research_question`, `research_plan`, search keywords | `LiteratureResult` (`papers[]`, `citations[]`, `summary`, `research_gaps`, `coverage_notes`) | OpenAlex / Crossref API | Deduplicate; mark abstract-only; degrade gracefully with warning on API outage |
| `data` | M2 | `dataset_ref`, `dataset_source_type`, `research_plan` | `DataResult` (`dataset_profile`, `cleaned_dataset_ref`, `preprocessing_history[]`, `chart_data[]`, `warnings[]`) | pandas, NumPy | Reject corrupt/empty CSV; flag missingness, sentinel codes, outliers; never alter source file |
| `hypothesis` | M1 | `research_plan`, `literature_findings`, `dataset_profile`, optional prior `critic_feedback` | `HypothesisSpec` (`h0`, `h1`, `independent_vars`, `dependent_var`, `confounders`, `alpha`, `method_plan`, `assumptions`, `is_testable`) | LLMProvider | Reject untestable questions; prohibit post hoc p-hacking edits |
| `experiment` | M2 | `cleaned_dataset_ref`, `hypotheses`, `statistical_analysis_plan` | `ExperimentResult` (`tests[]`, `regression_metrics`, `assumption_checks`, `effect_sizes`, `confidence_intervals`, `chart_data[]`, `reproducibility`) | Allowlisted pandas/NumPy/SciPy/statsmodels registry | Deterministic Python only; no `exec`/`eval` on LLM code; report exact NaN/errors |
| `critic` | M1 | `research_plan`, `literature_findings`, `hypotheses`, `experiment_results`, `verified_citations` | `CriticReview` (`decision`, `strengths[]`, `limitations[]`, `issues[]`, `revision_instructions`, `confidence_note`) | LLMProvider + deterministic rule checks | Reject causal overclaims, missing assumptions, unverified DOIs, mismatched p-values |
| `report` | M3 | All upstream structured outputs + `critic_history` + `verified_citations` | `ReportArtifact` (`title`, 16 canonical sections, `markdown_path`, `citation_ids_used[]`, `is_limited`) | LLMProvider + Markdown renderer | Resolve `[SRC_###]` from registry only; label uncomputed metrics `"not computed"` |

---

## 6. Canonical `ResearchState` Schema

Large raw datasets are **never** stored inside `ResearchState`. Only file references and bounded summaries are stored.

| Field | Type | Req? | Owner / Permitted Writer | Merge Behavior | Persisted? |
|---|---|---|---|---|---|
| `session_id` | `str` (UUID) | Req | Member 5 (initializer) | Immutable | `research_sessions` |
| `research_question` | `str` | Req | User input | Immutable | `research_sessions` |
| `user_context` | `str \| None` | Opt | User input | Immutable | `research_sessions` |
| `research_domain` | `str \| None` | Opt | `research_lead` | Replace | `research_sessions` |
| `research_objectives` | `list[str]` | Req | `research_lead` | Replace | `research_sessions` |
| `research_plan` | `ResearchPlan \| None` | Opt | `research_lead` | Replace | `research_sessions` |
| `dataset_ref` | `str \| None` | Opt | Member 5 / `data` | Immutable | `datasets` |
| `dataset_source_type` | `DatasetSourceType` | Req | User / Member 5 | Immutable | `datasets` |
| `dataset_profile` | `DatasetProfile \| None` | Opt | `data` | Replace | `datasets` |
| `cleaned_dataset_ref` | `str \| None` | Opt | `data` | Replace | `datasets` |
| `preprocessing_history` | `list[PreprocessingStep]` | Req | `data` | **Append reducer** | `datasets` |
| `literature_findings` | `LiteratureSummary \| None` | Opt | `literature` | Replace | `literature_references` |
| `verified_citations` | `list[CitationRecord]` | Req | `literature` (immutable after write) | **Append/dedup by `source_id`** | `literature_references` |
| `hypotheses` | `list[HypothesisSpec]` | Req | `hypothesis` | **Append reducer** (keeps history) | `hypotheses` |
| `statistical_analysis_plan` | `AnalysisPlan \| None` | Opt | `hypothesis` | Replace (current revision) | `hypotheses` |
| `experiment_results` | `list[ExperimentResult]` | Req | `experiment` (**Python-only**) | **Append reducer** (keeps history) | `statistical_experiments` |
| `chart_ready_data` | `dict[str, ChartSeries]` | Req | `data`, `experiment` | **Keyed dict merge reducer** | `statistical_experiments` |
| `critic_feedback` | `list[CriticReview]` | Req | `critic` | **Append reducer** | `critic_reviews` |
| `critic_decision` | `CriticDecision \| None` | Opt | `critic` | Replace (latest) | `critic_reviews` |
| `revision_count` | `int` | Req | Orchestrator / `critic` | Monotonic increment | `research_sessions` |
| `max_revisions` | `int` (default `2`) | Req | Config | Immutable | `research_sessions` |
| `final_report_ref` | `str \| None` | Opt | `report` | Replace | `research_reports` |
| `agent_statuses` | `dict[AgentId, AgentStatus]` | Req | Orchestrator | **Keyed dict merge reducer** | `agent_executions` |
| `execution_history` | `list[ExecutionEvent]` | Req | Orchestrator | **Append reducer** | `workflow_events` |
| `errors` | `list[ErrorRecord]` | Req | Any node (via wrapper) | **Append reducer** | `workflow_events` |
| `warnings` | `list[WarningRecord]` | Req | Any node (via wrapper) | **Append reducer** | `workflow_events` |
| `llm_metadata` | `list[LLMMetadata]` | Req | `LLMProvider` wrapper | **Append reducer** | `agent_executions` |
| `reproducibility` | `ReproducibilityMeta` | Req | Orchestrator / `experiment` | Shallow merge | `research_sessions` |
| `created_at` / `updated_at` | ISO-8601 UTC `str` | Req | Orchestrator / Member 5 | Immutable / latest | `research_sessions` |

### Serialization Rules
- Timestamps: ISO-8601 UTC strings (`2026-12-21T07:00:00Z`).
- Numerical `NaN` / `Inf` / `-Inf`: serialized as `null` with an explicit companion note/flag (never emitted as invalid JSON tokens).
- Decimal precision: preserve full float precision internally; round only at display/report formatting layer.
- Missing categorical values: serialized as `null`.

---

## 7. Research Execution Sequence

```mermaid
sequenceDiagram
    actor User
    participant FE as Next.js Frontend
    participant API as FastAPI Backend
    participant DB as SQLite + File Storage
    participant LG as LangGraph Workflow
    participant Ext as LLMs / Literature APIs

    User->>FE: Enter question + select CSV/synthetic
    FE->>API: POST /api/v1/datasets/upload (or /generate)
    API->>DB: Validate & store file + dataset metadata
    API-->>FE: dataset_id + preview summary
    FE->>API: POST /api/v1/sessions
    API->>DB: Persist session (CREATED)
    FE->>API: POST /api/v1/sessions/{id}/start
    FE->>API: GET /api/v1/sessions/{id}/events (SSE)
    API->>LG: Start graph execution
    LG->>DB: Persist agent_started / completed events
    API-->>FE: Stream SSE events (research_started, agent_*)
    LG->>Ext: research_lead -> (literature || data)
    LG->>Ext: hypothesis -> experiment (Python) -> critic
    alt REVISE_HYPOTHESIS or REVISE_EXPERIMENT (rev < max)
        LG->>Ext: Re-run targeted node & re-critique
    end
    LG->>Ext: report (resolved citations & real stats)
    LG->>DB: Persist Markdown report & final status
    API-->>FE: SSE research_completed
    FE->>API: GET /api/v1/sessions/{id}/report
    API-->>FE: Structured report + export link
```

---

## 8. LLM Provider Abstraction

All agents call LLMs exclusively through `backend/app/services/llm/base.py`:

```python
# Conceptual contract (Phase 2 implementation)
class LLMProvider(Protocol):
    provider_name: str
    def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        schema: type[BaseModel],
        temperature: float,
        max_tokens: int,
        timeout_s: float,
    ) -> StructuredLLMResult[BaseModel]: ...
```

### Supported Adapters
1. **Groq** — Preferred initial hosted provider (subject to current model availability and structured-output constraints; note: keep LLM calls non-streaming when using structured JSON mode and stream lifecycle events via SSE).
2. **OpenAI** — Mandatory adapter (live testing requires authorized credentials/budget).
3. **Anthropic** — Mandatory adapter (live testing requires authorized credentials/budget).
4. **Offline Fallback (Ollama)** — Functional local inference adapter when a suitable local model is installed and hardware allows.

### Behavior Guarantees
- All configuration comes from environment variables (see `.env.example`). No hardcoded API keys or model IDs.
- Validate responses strictly against Pydantic schemas; bounded retries (e.g., max 2 retries) on schema or transient errors.
- Handle HTTP `429` rate limits and timeouts with bounded backoff.
- Optional ordered failover list (`LLM_FAILOVER_ORDER`).
- **Offline limitation:** Offline LLM inference does **not** grant offline access to external literature APIs. If literature APIs are unreachable, the Literature Agent returns cached results (if present) or an explicit `literature_unavailable` warning.
- If no provider succeeds, fail gracefully with clear diagnostics—**never** fabricate AI outputs.

---

## 9. Statistical Method Registry (Allowlisted)

The Experiment Agent selects from an allowlisted registry of deterministic Python functions in `backend/app/services/statistics/`. **Arbitrary LLM-generated Python code is strictly forbidden.**

| Method ID | Library | Mandatory / Proposed | Key Outputs |
|---|---|---|---|
| `descriptive_stats` | pandas / NumPy | Mandatory | count, missing, mean, std, min, Q1, median, Q3, max, skew |
| `pearson_correlation` | SciPy | Mandatory | `r`, `p_value`, `ci_95`, `n` |
| `spearman_correlation` | SciPy | Mandatory | `rho`, `p_value`, `n` |
| `ols_regression` | statsmodels | Mandatory | coef, std_err, t, `p_value`, `ci_95`, R², adj R², F-stat, residual diagnostics (option for HC3 robust SE) |
| `independent_t_test` | SciPy | Team-proposed | `t_stat`, `p_value`, Cohen's `d`, `ci_95`, variance check |
| `one_way_anova` | SciPy / statsmodels | Team-proposed | `F_stat`, `p_value`, eta-squared, normality/homoscedasticity check |
| `welch_anova` | SciPy / statsmodels | Team-proposed | `F_stat`, `p_value`, effect size (unequal variances) |
| `kruskal_wallis` | SciPy | Team-proposed | `H_stat`, `p_value`, epsilon-squared |
| `simple_linear_regression` | statsmodels | Team-proposed | slope, intercept, R², `p_value`, `ci_95`, residual summary |
| `multiple_linear_regression` | statsmodels | Team-proposed | partial coefs, VIF multicollinearity check, R², adj R², diagnostics |

---

## 10. SQLite Database Schema & Modular Persistence

All database access occurs through repository interfaces in `backend/app/database/repositories/`. Agents **never** execute SQL directly.

```mermaid
erDiagram
    research_sessions ||--o{ datasets : "uses"
    research_sessions ||--o{ agent_executions : "tracks"
    research_sessions ||--o{ literature_references : "cites"
    research_sessions ||--o{ hypotheses : "formulates"
    research_sessions ||--o{ statistical_experiments : "runs"
    research_sessions ||--o{ critic_reviews : "evaluates"
    research_sessions ||--o{ research_reports : "produces"
    research_sessions ||--o{ workflow_events : "emits"
    hypotheses ||--o{ statistical_experiments : "tested_by"
    datasets ||--o{ statistical_experiments : "analyzed_in"

    research_sessions {
        TEXT id PK
        TEXT research_question
        TEXT user_context
        TEXT domain
        TEXT status
        INTEGER revision_count
        INTEGER max_revisions
        TEXT research_plan_json
        TEXT reproducibility_json
        TEXT created_at
        TEXT updated_at
    }

    datasets {
        TEXT id PK
        TEXT session_id FK
        TEXT filename
        TEXT source_type
        TEXT storage_path
        TEXT cleaned_storage_path
        TEXT sha256_hash
        INTEGER row_count
        INTEGER col_count
        TEXT profile_json
        TEXT preprocessing_json
        TEXT created_at
    }

    agent_executions {
        TEXT id PK
        TEXT session_id FK
        TEXT agent_id
        INTEGER revision_number
        TEXT status
        TEXT provider
        TEXT model
        TEXT input_summary_json
        TEXT output_summary_json
        TEXT error_message
        INTEGER latency_ms
        TEXT started_at
        TEXT completed_at
    }

    literature_references {
        TEXT id PK
        TEXT session_id FK
        TEXT source_id
        TEXT title
        TEXT authors_json
        INTEGER publication_year
        TEXT doi
        TEXT url
        TEXT abstract
        TEXT provider
        INTEGER is_doi_verified
        INTEGER is_full_text
        REAL relevance_score
        TEXT created_at
    }

    hypotheses {
        TEXT id PK
        TEXT session_id FK
        INTEGER revision_number
        TEXT h0_text
        TEXT h1_text
        TEXT variables_json
        TEXT confounders_json
        REAL alpha_threshold
        TEXT analysis_plan_json
        TEXT assumptions_json
        INTEGER is_testable
        TEXT created_at
    }

    statistical_experiments {
        TEXT id PK
        TEXT session_id FK
        TEXT hypothesis_id FK
        TEXT dataset_id FK
        INTEGER revision_number
        TEXT method_id
        TEXT parameters_json
        TEXT results_json
        TEXT assumption_checks_json
        TEXT chart_data_json
        TEXT reproducibility_json
        TEXT created_at
    }

    critic_reviews {
        TEXT id PK
        TEXT session_id FK
        INTEGER revision_number
        TEXT decision
        TEXT strengths_json
        TEXT limitations_json
        TEXT issues_json
        TEXT revision_instructions
        TEXT created_at
    }

    research_reports {
        TEXT id PK
        TEXT session_id FK
        INTEGER is_limited
        TEXT title
        TEXT markdown_path
        TEXT structured_sections_json
        TEXT citations_used_json
        TEXT created_at
    }

    workflow_events {
        INTEGER seq PK
        TEXT event_id UK
        TEXT session_id FK
        TEXT agent_id
        TEXT event_type
        TEXT status
        TEXT payload_json
        TEXT timestamp
    }
```

### Persistence Rules
- **Primary keys:** UUID v4 strings (`TEXT`), except `workflow_events.seq` (`INTEGER PRIMARY KEY AUTOINCREMENT`) for deterministic SSE ordering and `Last-Event-ID` replay.
- **Foreign keys:** `PRAGMA foreign_keys = ON` enforced on every connection; `ON DELETE CASCADE` on `session_id`.
- **Indexes:** Index `session_id` on all child tables, `status` on `research_sessions`, and `(session_id, seq)` on `workflow_events`.
- **Concurrency:** Enable SQLite WAL mode (`PRAGMA journal_mode = WAL`) and explicit busy timeout for safe concurrent SSE reads during workflow writes.
- **Transactions:** Wrap multi-row state checkpoints in atomic transactions.
- **Migrations:** Simple numbered SQL migration scripts applied on startup (tracked in a `schema_migrations` table).
- **Local File Storage:** Session-isolated directories (`storage/sessions/{session_id}/raw/`, `cleaned/`, `reports/`). Enforce canonical resolved path checks to prevent path traversal.
- **Future portability:** Keep repository interfaces abstract so SQLite + local disk can later be swapped for PostgreSQL/object storage without rewriting agents or API routes.

---

## 11. REST API Contracts (Proposed — `/api/v1`)

| Method | Path | Purpose | Owner | Key Request / Response |
|---|---|---|---|---|
| `GET` | `/api/v1/health` | Service health & configured provider summary (no secrets) | M5 | `{ status, db_ok, providers }` |
| `POST` | `/api/v1/datasets/upload` | Upload CSV dataset | M5 (+ M2 validator) | Multipart CSV → `{ dataset_id, filename, size_bytes, preview }` |
| `POST` | `/api/v1/datasets/generate` | Generate labeled synthetic dataset | M2 / M5 | `SyntheticDatasetConfig` → `{ dataset_id, source_type: "SYNTHETIC", preview }` |
| `GET` | `/api/v1/datasets/{dataset_id}/preview` | Preview bounded rows & profile | M2 / M5 | `{ columns, rows, row_count, warnings }` |
| `POST` | `/api/v1/sessions` | Create research session | M5 | `{ research_question, user_context?, dataset_id }` → `{ session_id, status: "CREATED" }` |
| `POST` | `/api/v1/sessions/{session_id}/start` | Start LangGraph execution in background | M5 (+ M1 graph) | `202 Accepted` `{ session_id, status: "RUNNING" }` |
| `GET` | `/api/v1/sessions` | List research history (paginated/filterable) | M5 | `{ items: SessionSummary[], total }` |
| `GET` | `/api/v1/sessions/{session_id}` | Retrieve full session status & summary | M5 | `SessionDetail` |
| `GET` | `/api/v1/sessions/{session_id}/events` | SSE real-time event stream (`Last-Event-ID` supported) | M5 | `text/event-stream` |
| `GET` | `/api/v1/sessions/{session_id}/outputs/{agent_id}` | Retrieve structured output for one agent | M5 | `{ agent_id, status, revisions[] }` |
| `GET` | `/api/v1/sessions/{session_id}/statistics` | Retrieve experiments & chart-ready data | M2 / M5 | `{ experiments[], chart_data }` |
| `GET` | `/api/v1/sessions/{session_id}/report` | Retrieve structured 16-section report | M3 / M5 | `ReportResponse` |
| `GET` | `/api/v1/sessions/{session_id}/report/export?format=md` | Download sanitized Markdown report | M3 / M5 | `text/markdown` attachment |

### Error Envelope
All non-2xx responses return a consistent JSON object:
```json
{
  "error": {
    "code": "INVALID_DATASET",
    "message": "Uploaded file exceeds the configured maximum size.",
    "details": {}
  }
}
```
Standard codes: `400` validation error, `404` missing session/dataset/report, `409` invalid state transition (e.g., starting an already running session), `413` payload too large, `422` schema error, `500` unexpected internal error.

---

## 12. SSE Event Contracts

**Canonical Event Types:**
- `research_started`
- `agent_started`
- `agent_progress`
- `agent_completed`
- `agent_failed`
- `revision_requested`
- `research_completed`
- `research_failed`

**Canonical Event Payload:**
```json
{
  "event_id": "evt_000042",
  "session_id": "uuid",
  "agent_id": "experiment",
  "event_type": "agent_completed",
  "status": "COMPLETED",
  "timestamp": "2026-12-21T07:05:12Z",
  "summary": "Executed OLS regression and Spearman correlation.",
  "error": null
}
```

### Reliability & Recovery
- Every event is persisted to `workflow_events` with monotonic `seq` **before** emission.
- Clients reconnect with `Last-Event-ID`; server replays missed events with `seq > last_seq`.
- Frontend deduplicates by `event_id`.
- On reconnect, frontend also fetches `GET /api/v1/sessions/{id}` to reconcile persisted terminal state.
- Streams close cleanly after `research_completed` or `research_failed`.

---

## 13. Component & Team Module Dependencies

```mermaid
flowchart LR
    M1["Member 1: Orchestration & LLMs (research_lead, hypothesis, critic, graph, llm)"]
    M2["Member 2: Data & Statistics (data, experiment, statistics)"]
    M3["Member 3: Literature & Reports (literature, report, reports)"]
    M4["Member 4: Frontend UI (Next.js, React Flow, Recharts, SSE client)"]
    M5["Member 5: Backend, DB & Docker (FastAPI, SQLite, storage, SSE)"]

    M1 -->|"Shared schemas & LLMProvider"| M2
    M1 -->|"Shared schemas & LLMProvider"| M3
    M2 -->|"Dataset profile & stats results"| M1
    M3 -->|"Literature findings & citations"| M1
    M1 -->|"Compiled LangGraph workflow"| M5
    M2 -->|"Dataset validator & synthetic generator"| M5
    M3 -->|"Markdown export service"| M5
    M5 -->|"REST API & SSE contracts"| M4
```

---

## 14. Security Boundaries & Docker Architecture

- **Input/File Security:** Validate MIME/extension, enforce max upload size, parse CSV safely, store outside web root in session-isolated directories, check resolved paths against base directory.
- **Prompt Injection Defense:** Wrap retrieved abstracts and CSV column names/values as untrusted data delimiters; never execute instructions embedded inside papers or datasets.
- **No Arbitrary Code Execution:** Experiment Agent invokes allowlisted Python functions only.
- **XSS Prevention:** Sanitize rendered Markdown/HTML on the frontend.
- **Docker Backend (Planned Phase 7):** Single backend container with non-root user, mounting named volumes for `/data/sqlite` and `/data/storage`, reading secrets from runtime environment variables (never baked into image layers).

---

## 15. Architecture Decision Records (ADRs)

| ADR | Decision | Status | Rationale |
|---|---|---|---|
| ADR-001 | Use LangGraph for 7-agent orchestration with shared typed state | Approved | Explicit parallel branches, reducers, conditional routing, bounded cycles |
| ADR-002 | Use SQLite + modular repository layer (no Supabase/Postgres now) | Approved | Zero-ops local MVP, portable later via interfaces |
| ADR-003 | Allowlisted Python statistical registry only (no LLM code execution) | Approved | Scientific integrity and security |
| ADR-004 | Immutable citation registry (`[SRC_###]`) resolved by code | Approved | Prevents fabricated references/DOIs |
| ADR-005 | Non-streaming structured LLM calls + FastAPI SSE for lifecycle updates | Proposed | Avoids provider structured-output + streaming incompatibilities |
| ADR-006 | OpenAlex + Crossref as primary literature/DOI verification pair | Provisional | Free tiers, strong metadata coverage; verify quotas in Phase 2 |
| ADR-007 | Next.js `src/` layout + `@xyflow/react` v12 | Implemented (Phase 1) | Clean structure and modern React Flow package |

---

## 16. Open Technical Questions **[UNRESOLVED]**

1. SQLAlchemy ORM vs. lightweight `sqlite3` repositories (Owner: Member 5, decide before Phase 2 DB coding).
2. Exact Groq model ID supporting reliable JSON schema output.
3. Availability of OpenAI/Anthropic credentials/credits for live adapter tests.
4. Target local model for Ollama offline fallback given team hardware constraints.
5. Whether GCP / Vertex AI requires live integration or learning-only alignment.
6. Exact UCI dataset schemas, sentinel codes, and licensing notices to verify before Phase 6.
