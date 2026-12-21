# Product Requirements Document (PRD)

**Project:** AI-Powered Scientific Research Automation and Multi-Agent Collaboration Platform
**Application Name:** Research Grid
**Program:** NASSCOM Generative AI Global Certification (Five-Member Team Project)
**Status:** Phase 1 — Foundation and Documentation
**Source of Truth:** This document is the authoritative source for product requirements, official certification objectives, targeted skills, scope boundaries, and acceptance criteria. Team names & automated branch/onboarding rules live in [TEAM.md](TEAM.md), technical contracts in [architecture.md](architecture.md), UI/UX specifications in [design.md](design.md), mandatory engineering rules in [rules.md](rules.md), task ownership in [phases.md](phases.md), and concise session context in [context.md](context.md).

---

## Requirement Classification Key

Every requirement and decision in this project is tagged using one of the following classifications:

| Tag | Meaning |
|---|---|
| **[OFFICIAL]** | Verbatim or directly derived from the supplied NASSCOM certification project statement |
| **[TEAM-APPROVED]** | Mandatory implementation decision approved by the project team |
| **[PROPOSED]** | Recommended technical or product decision awaiting verification or final approval |
| **[OPTIONAL]** | Enhancement considered only after core requirements are stable |
| **[FUTURE]** | Post-MVP extension explicitly outside the current implementation |
| **[UNRESOLVED]** | Open question requiring confirmation before dependent implementation |

---

## 1. Official Certification Requirements **[OFFICIAL]**

> The following official project statement is preserved verbatim from the supplied source. Do not rewrite, shorten, reinterpret, or remove any official objectives, targeted skills, or technologies.

### AI-Powered Scientific Research Automation and Multi-Agent Collaboration Platform

Detailed objectives, problem statement, and targeted skills

#### Project Overview

The Agentic AI-Powered Scientific Research Collaboration Platform is an intelligent research automation system designed to streamline the end-to-end scientific research process using seven specialized AI agents. The platform integrates a Research Lead Agent, Literature Agent, Data Agent, Hypothesis Agent, Experiment Agent, Critic Agent, and Report Agent to collaboratively investigate research questions, retrieve scientific literature, analyze datasets, generate testable hypotheses, perform statistical experiments, evaluate findings, and generate comprehensive research reports. It uses LangGraph for multi-agent orchestration, FastAPI for backend services, Next.js and React Flow for the frontend, and SQLite for data persistence. The system also integrates Groq, OpenAI, and Anthropic LLM providers, with an offline fallback mechanism, while utilizing pandas, SciPy, and statsmodels for statistical analysis.

#### Problem Statement

Traditional scientific research involves several time-consuming activities, including literature reviews, dataset preparation, hypothesis formulation, statistical experimentation, result validation, and report preparation, which are often performed manually using separate tools and workflows. Researchers frequently face difficulties coordinating these activities, identifying relevant scientific evidence, maintaining consistency between research stages, and validating experimental findings efficiently. There is a need for an integrated intelligent platform that automates these research activities through collaborative AI agents, performs statistical analysis on uploaded or generated datasets, evaluates research quality through automated critique, and produces structured research reports through a unified and transparent workflow.

#### Key Objectives & Targeted Skills (5)

##### Objective 1: Understand Agentic AI Architecture -

Description: Explain the fundamental concepts of Agentic AI, specialized AI agents, LLM integration, LangGraph orchestration, and the three-tier application architecture used in scientific research automation.

Skills:

- Generative AI
- Large Language Models (LLMs)
- AI Solution Design
- Problem Solving
- Critical Thinking

##### Objective 2: Develop Scientific Data Processing Capabilities -

Description: Apply Python programming, pandas, NumPy, SciPy, and statsmodels to retrieve scientific literature, process uploaded datasets, perform descriptive statistics, calculate correlations, and execute OLS regression analysis.

Skills:

- Prompt Engineering
- Generative AI
- Natural Language Processing (NLP)
- Critical Thinking

##### Objective 3: Design and Implement Collaborative AI Agents -

Description: Design and implement seven specialized AI agents using LLM integration, shared research states, structured outputs, and LangGraph workflows to automate the complete scientific research lifecycle.

Skills:

- Google Cloud Platform (GCP)
- Vertex AI
- Cloud Computing
- Python Programming
- Machine Learning

##### Objective 4: Evaluate Research Findings and Statistical Results

Description: Evaluate experimental results, statistical significance, literature alignment, research methodology, and model reliability through the Critic Agent, identifying weaknesses and recommending necessary revisions.

Skills:

- AI Ethics and Governance
- Generative AI
- Critical Thinking
- Communication

##### Objective 5: Develop and Deploy an Integrated Research Platform -

Description: Construct a full-stack scientific research platform by integrating the Next.js frontend, FastAPI backend, SQLite database, SSE streaming, statistical visualization, and Docker-based backend containerization.

---

> Note: No official targeted skills list was supplied under Objective 5 in the source statement. None have been invented.

---

## 2. Product Vision & Supporting Objectives **[TEAM-APPROVED]**

Build a virtual scientific research team consisting of seven specialized AI agents operating over a shared, typed, auditable state graph.

The completed platform allows users to:

1. Enter a scientific research question.
2. Upload a relevant CSV dataset or configure a clearly labeled synthetic dataset.
3. Start an automated multi-agent research workflow.
4. Observe live collaboration between the seven specialized agents.
5. Inspect retrieved scientific literature and verified citations.
6. Review dataset characteristics, quality warnings, and preprocessing decisions.
7. Inspect dynamically generated null/alternative hypotheses and analysis plans.
8. Review actual Python-executed statistical experiments.
9. Inspect critical evaluations, assumption checks, and methodological limitations.
10. Observe justified, bounded revisions when triggered by the Critic Agent.
11. Access a structured, reproducible scientific research report.
12. Retrieve previous research sessions from persistent storage.
13. Export scientific reports in Markdown format.

### Scientific Positioning

- The platform **supports significant, non-significant, and inconclusive findings**.
- The platform **identifies unsupported or ambiguous research questions** rather than fabricating answers.
- The platform **assists scientific research**; it does **not** replace professional researchers, peer review, or human scientific judgment.

### Supporting Team Objectives

- **Maintain domain-independent logic:** Validate across at least three distinct domains without hardcoding hypotheses or results.
- **Ensure collaborative explainability:** Every member independently understands, implements, tests, and can explain their owned modules.
- **Document before pushing:** Every team member documents meaningful changes in the repository before pushing code to shared branches.

---

## 3. Target Users

| User Persona | Primary Goal | Key Needs |
|---|---|---|
| **Certification Evaluator / Reviewer** | Assess technical rigor, Agentic AI design, and scientific integrity | Clear architecture, live observable workflow, verified stats, zero fabricated citations |
| **Student / Academic Researcher** | Explore research questions with tabular datasets and literature context | Transparent preprocessing, testable hypotheses, reproducible reports |
| **Data Analyst / Educator** | Demonstrate statistical workflows and agent collaboration | Clean visual graph, interactive charts, clear assumptions and limitations |
| **Team Developer (Members 1–5)** | Build, test, and integrate assigned modules independently | Stable contracts, clear ownership, isolated branches, unambiguous documentation |

---

## 4. User Stories

| ID | User Story | Priority | Classification |
|---|---|---|---|
| US-01 | As a researcher, I want to submit a research question with optional context so the system plans a structured investigation. | Must | [TEAM-APPROVED] |
| US-02 | As a researcher, I want to upload a CSV dataset and preview its schema/rows so I can verify what will be analyzed. | Must | [TEAM-APPROVED] |
| US-03 | As a researcher, I want to configure a clearly labeled synthetic dataset when no real CSV is available, with explicit disclosure that it is synthetic. | Must | [TEAM-APPROVED] |
| US-04 | As a researcher, I want to watch all seven agents execute in a live interactive workflow diagram with real statuses and parallel branches. | Must | [OFFICIAL] |
| US-05 | As a researcher, I want to inspect retrieved peer-reviewed/preprint literature with verified DOIs and source metadata so I can trust the background section. | Must | [OFFICIAL] |
| US-06 | As a researcher, I want to inspect dataset profiles, missing values, outliers, and preprocessing logs so data transformations are auditable. | Must | [TEAM-APPROVED] |
| US-07 | As a researcher, I want to see the generated H0/H1 hypotheses, selected variables, significance threshold, and method rationale before testing. | Must | [OFFICIAL] |
| US-08 | As a researcher, I want to review actual Python-computed descriptive stats, correlations, OLS regression metrics, p-values, confidence intervals, and effect sizes. | Must | [OFFICIAL] |
| US-09 | As a researcher, I want the Critic Agent to flag weak assumptions, confounding risks, causal overclaims, or citation errors and request bounded revisions when justified. | Must | [OFFICIAL] |
| US-10 | As a researcher, I want to read and export a 16-section structured Markdown scientific report with reproducibility metadata. | Must | [TEAM-APPROVED] |
| US-11 | As a researcher, I want to browse previous research sessions stored in SQLite and reopen their outputs and reports. | Must | [OFFICIAL] |
| US-12 | As a developer/operator, I want to configure Groq, OpenAI, Anthropic, or an offline local model (Ollama) via environment variables without changing agent code. | Must | [OFFICIAL] |

---

## 5. Functional Requirements

Every requirement has a unique ID, owner, priority, and classification. Canonical API/state/SSE contracts are defined in [architecture.md](architecture.md).

### 5.1 Core Platform & Workflow

| ID | Requirement | Owner | Priority | Tag |
|---|---|---|---|---|
| FR-01 | Accept a user research question and optional context constraints and validate completeness. | Member 1 | Must | [TEAM-APPROVED] |
| FR-02 | Orchestrate seven specialized agents using LangGraph with shared typed `ResearchState`. | Member 1 | Must | [OFFICIAL] |
| FR-03 | Execute `literature` and `data` agents in parallel and synchronize both before `hypothesis` executes. | Member 1 | Must | [TEAM-APPROVED] |
| FR-04 | Implement conditional Critic routing supporting `APPROVED`, `REVISE_HYPOTHESIS`, `REVISE_EXPERIMENT`, `INSUFFICIENT_DATA`, and `FAILED`. | Member 1 | Must | [OFFICIAL] |
| FR-05 | Enforce a bounded revision limit (default `max_revisions = 2`) and preserve original hypotheses, results, and revision history. | Member 1 | Must | [TEAM-APPROVED] |
| FR-06 | Terminate gracefully when a question is unsupported, data is insufficient, or revisions are exhausted, producing a limited report rather than a false approval. | Member 1 | Must | [TEAM-APPROVED] |

### 5.2 Literature & Report Generation

| ID | Requirement | Owner | Priority | Tag |
|---|---|---|---|---|
| FR-07 | Generate domain-relevant search queries and retrieve genuine scientific literature from configured APIs (provisional primary: OpenAlex + Crossref verification). | Member 3 | Must | [OFFICIAL] |
| FR-08 | Deduplicate retrieved papers, rank by relevance, extract available metadata (title, authors, abstract, date, URL, DOI), and distinguish abstract-only from full-text analysis. | Member 3 | Must | [TEAM-APPROVED] |
| FR-09 | Maintain an immutable verified citation registry; block unverified or invented references from entering final reports. | Member 3 | Must | [TEAM-APPROVED] |
| FR-10 | Consolidate all agent outputs into a 16-section structured scientific report with verified references and reproducibility metadata. | Member 3 | Must | [OFFICIAL] |
| FR-11 | Export completed or limited reports as Markdown files with safe sanitized content. | Member 3 | Must | [TEAM-APPROVED] |

### 5.3 Dataset & Statistical Experimentation

| ID | Requirement | Owner | Priority | Tag |
|---|---|---|---|---|
| FR-12 | Accept and validate uploaded CSV datasets, enforcing file-size limits, extension checks, and safe isolated storage paths. | Member 2 / Member 5 | Must | [OFFICIAL] |
| FR-13 | Support clearly labeled synthetic dataset generation for testing/demo when real CSV data is not supplied; never present synthetic data as real-world evidence. | Member 2 | Must | [TEAM-APPROVED] |
| FR-14 | Profile datasets (shape, types, numeric/categorical split, missing values, duplicates, invalid values, potential outliers) and log all preprocessing steps. | Member 2 | Must | [OFFICIAL] |
| FR-15 | Execute actual descriptive statistics, correlation analysis (Pearson/Spearman), and OLS regression via pandas, NumPy, SciPy, and statsmodels. | Member 2 | Must | [OFFICIAL] |
| FR-16 | Provide an allowlisted statistical method registry supporting additional methods where appropriate (independent t-test, ANOVA, Welch ANOVA, Kruskal-Wallis, simple/multiple linear regression). | Member 2 | Should | [TEAM-APPROVED] |
| FR-17 | Never execute arbitrary LLM-generated Python code; compute all numerical results deterministically via registered Python functions. | Member 2 | Must | [TEAM-APPROVED] |
| FR-18 | Return statistical assumption checks, p-values, effect sizes, confidence intervals, chart-ready JSON data, and reproducibility metadata (dataset hash, params, library versions, seed). | Member 2 | Must | [TEAM-APPROVED] |

### 5.4 Hypotheses & Critique

| ID | Requirement | Owner | Priority | Tag |
|---|---|---|---|---|
| FR-19 | Generate explicit null (`H0`) and alternative (`H1`) hypotheses grounded in the research plan, literature findings, and dataset profile. | Member 1 | Must | [OFFICIAL] |
| FR-20 | Specify independent, dependent, and confounding variables, pre-registered significance threshold (`alpha`), statistical method rationale, and assumptions before testing. | Member 1 | Must | [TEAM-APPROVED] |
| FR-21 | Evaluate statistical significance, effect sizes, assumptions, literature alignment, confounding factors, causal overclaims, and citation integrity via the Critic Agent. | Member 1 | Must | [OFFICIAL] |
| FR-22 | Never iteratively modify hypotheses or methods solely to achieve statistical significance (anti-p-hacking rule). | Member 1 | Must | [TEAM-APPROVED] |

### 5.5 LLM Providers & Fallback

| ID | Requirement | Owner | Priority | Tag |
|---|---|---|---|---|
| FR-23 | Expose a unified `LLMProvider` interface supporting Groq, OpenAI, Anthropic, and an offline local inference adapter (e.g., Ollama). | Member 1 | Must | [OFFICIAL] |
| FR-24 | Configure provider selection, API keys, model names, temperature, token limits, timeouts, retries, and failover order via environment variables only. | Member 1 | Must | [TEAM-APPROVED] |
| FR-25 | Enforce structured Pydantic output validation with bounded retries and transparent failure handling; never fabricate AI outputs when providers fail. | Member 1 | Must | [TEAM-APPROVED] |

### 5.6 Backend, Persistence & Streaming

| ID | Requirement | Owner | Priority | Tag |
|---|---|---|---|---|
| FR-26 | Provide FastAPI REST endpoints for dataset upload/generation/preview, session lifecycle, execution, agent outputs, statistics, reports, and Markdown export. | Member 5 | Must | [OFFICIAL] |
| FR-27 | Persist sessions, datasets, agent executions, literature references, hypotheses, experiments, critic reviews, reports, and workflow events in SQLite behind modular repository interfaces. | Member 5 | Must | [OFFICIAL] |
| FR-28 | Store raw datasets and generated report files via a modular local file-storage service using isolated session directories and path-traversal guards. | Member 5 | Must | [TEAM-APPROVED] |
| FR-29 | Stream real-time lifecycle events to the frontend using Server-Sent Events (SSE) with event IDs, ordering, reconnect recovery, and terminal state handling. | Member 5 | Must | [OFFICIAL] |
| FR-30 | Package the backend with a Dockerfile and optional Docker Compose configuration using persistent volumes for SQLite and local file storage. | Member 5 | Must | [OFFICIAL] |

### 5.7 Frontend & Visualization

| ID | Requirement | Owner | Priority | Tag |
|---|---|---|---|---|
| FR-31 | Provide a Next.js + React + TypeScript web workspace covering Dashboard, New Research, Research Workspace, Research History, Reports, and Settings. | Member 4 | Must | [OFFICIAL] |
| FR-32 | Visualize all seven agents, parallel branches, and conditional revision edges using React Flow with interactive node selection and zoom/pan/fit-to-view controls. | Member 4 | Must | [OFFICIAL] |
| FR-33 | Consume REST APIs and SSE events through typed clients and hooks to display live execution updates, warnings, and terminal states. | Member 4 | Must | [OFFICIAL] |
| FR-34 | Render interactive statistical charts (Recharts) strictly from backend-computed chart-ready data. | Member 4 | Must | [OFFICIAL] |
| FR-35 | Provide dedicated viewers for Literature, Dataset profile, Hypotheses, Experiments, Critic Review, and Final Report (with Markdown export action). | Member 4 | Must | [TEAM-APPROVED] |

---

## 6. Non-Functional Requirements

| ID | Category | Requirement | Tag |
|---|---|---|---|
| NFR-01 | Scientific Integrity | Zero fabricated citations, authors, DOIs, or numerical results in accepted reports. | [TEAM-APPROVED] |
| NFR-02 | Reproducibility | Every experiment records dataset hash, column names, analysis method, parameters, software versions, and random seed (when applicable). | [TEAM-APPROVED] |
| NFR-03 | Transparency | UI displays structured plans, tool actions, result summaries, and concise decision rationale—never private model chain-of-thought. | [TEAM-APPROVED] |
| NFR-04 | Security | No hardcoded secrets, parameterized SQL only, strict upload validation, path-traversal prevention, sanitized Markdown rendering, prompt-injection defense for untrusted data/literature. | [TEAM-APPROVED] |
| NFR-05 | Maintainability | Strict module ownership across five members; typed contracts (Pydantic + TypeScript); clean separation of agents, services, persistence, and UI. | [TEAM-APPROVED] |
| NFR-06 | Cost Control | Prefer free/open-source APIs, bounded retries, bounded loops (`max_revisions = 2`), context-size caps, no required paid subscriptions for initial demo. | [TEAM-APPROVED] |
| NFR-07 | Reliability | Graceful degradation on unavailable literature APIs, provider quota exhaustion, timeouts, malformed CSVs, and SQLite/storage errors. | [TEAM-APPROVED] |
| NFR-08 | Accessibility | Semantic HTML, accessible form labels, keyboard navigation, WCAG-conscious color contrast, responsive layouts across desktop/tablet/mobile. | [TEAM-APPROVED] |
| NFR-09 | Portability | Local development on standard developer machines; backend containerizable via Docker with persistent volume mounts. | [OFFICIAL] |

---

## 7. Seven Specialized AI Agents (Summary)

Full input/output contracts, state ownership, and error-handling specifications are in [architecture.md](architecture.md#5-seven-agent-architecture).

| # | Agent Name | Canonical ID | Owner | Core Responsibility |
|---|---|---|---|---|
| 1 | Research Lead Agent | `research_lead` | Member 1 | Validate question, classify domain, define scope/objectives, produce structured research plan |
| 2 | Literature Agent | `literature` | Member 3 | Search genuine research APIs, deduplicate/rank papers, verify citations, summarize evidence & gaps |
| 3 | Data Agent | `data` | Member 2 | Validate/profile CSV or synthetic dataset, detect issues, preprocess, produce EDA & chart-ready data |
| 4 | Hypothesis Agent | `hypothesis` | Member 1 | Formulate H0/H1, identify variables/confounders, select statistical method & pre-registered alpha |
| 5 | Experiment Agent | `experiment` | Member 2 | Run allowlisted SciPy/statsmodels/pandas analyses, check assumptions, compute effect sizes/CIs |
| 6 | Critic Agent | `critic` | Member 1 | Audit results, assumptions, literature alignment, causal claims, citations; issue routing decision |
| 7 | Report Agent | `report` | Member 3 | Compile 16-section structured report with verified references, limitations, and Markdown export |

---

## 8. Research Validation Cases (Evaluation Fixtures)

These three cases validate **domain-independent architecture** across different research fields. They are **evaluation fixtures**, not hardcoded application logic.

> Dataset availability, exact column schemas, licenses, and attribution requirements are marked **PENDING VERIFICATION** until directly inspected in Phase 2/6.

### Case 1: Education
- **Research Question:** Is student study time significantly associated with academic performance?
- **Dataset:** UCI Student Performance Dataset (`https://archive.ics.uci.edu/dataset/320/student+performance`)
- **Potential Variables:** Study time (`studytime`), final grade (`G3`), absences, previous grades (`G1`, `G2`), other student characteristics.
- **Candidate Statistical Methods:** Descriptive statistics, Spearman correlation, OLS regression, confounding-variable analysis.
- **Key Considerations:** Study time is categorical/ordered rather than exact continuous hours; verify exact schema; observational associations must not be reported as causal effects.

### Case 2: Environmental Science
- **Research Question:** Is ambient temperature significantly associated with benzene concentration in urban air?
- **Dataset:** UCI Air Quality Dataset (`https://archive.ics.uci.edu/dataset/360/air+quality`)
- **Potential Variables:** Temperature, benzene concentration, relative humidity, date/time.
- **Candidate Statistical Methods:** Descriptive statistics, Pearson/Spearman correlation, OLS regression, temporal dependency checks.
- **Key Considerations:** Handle dataset-specific missing-value sentinel codes (e.g., `-200`, to be verified); check temporal autocorrelation; do not assume hourly observations are independent; label findings exploratory if temporal dependencies cannot be adequately addressed.

### Case 3: Food Science
- **Research Question:** Does alcohol concentration differ significantly across wine quality groups?
- **Dataset:** UCI Wine Quality Dataset (`https://archive.ics.uci.edu/dataset/186/wine+quality`)
- **Potential Variables:** Alcohol concentration, wine quality score, acidity, sulphates, physicochemical properties.
- **Candidate Statistical Methods:** Descriptive statistics, ANOVA, Welch ANOVA, Kruskal-Wallis test, effect size estimation.
- **Key Considerations:** Define quality groups **before** statistical testing; check group sizes and assumptions; never adjust group boundaries post hoc to obtain significance.

### Acceptance Criteria (All Three Cases)
Each case must demonstrate:
1. Genuine literature retrieval with verified metadata.
2. Actual uploaded dataset inspection and profiling.
3. Dynamically generated H0/H1 hypotheses (not hardcoded).
4. Justified statistical method selection matching variable types.
5. Python-computed numerical results matching independent verification within numerical tolerance.
6. Critic evaluation detecting limitations/assumptions (and rejecting causal overclaims).
7. Complete 16-section structured research report with Markdown export.
8. Recorded reproducibility metadata (hash, method, parameters, versions, seed where applicable).

Planned **synthetic numerical fixtures** with known ground-truth outcomes will supplement these three cases for deterministic unit testing.

---

## 9. Core User Journeys

1. **Standard Research Run:** Dashboard → New Research → enter question → upload CSV → start workflow → watch Research Workspace (React Flow live statuses + SSE) → inspect Literature, Dataset, Hypotheses, Experiments, Critic Review → read/export Final Report.
2. **Synthetic Data Exploration:** New Research → choose synthetic dataset → configure parameters (explicitly labeled synthetic) → run workflow → verify synthetic disclosure appears in Dataset profile and Final Report.
3. **Critic-Triggered Revision:** Experiment produces assumption violation or questionable interpretation → Critic emits `REVISE_EXPERIMENT` or `REVISE_HYPOTHESIS` → bounded revision runs (≤ 2) → original and revised artifacts both preserved in history → limited or approved report generated.
4. **History & Reproducibility Review:** Research History → filter/select prior session → reopen stored outputs, charts, critic review, citations, and Markdown export.

---

## 10. Scope Management

### Core Scope **[TEAM-APPROVED]**
- All seven specialized agents and LangGraph orchestration
- Three-tier architecture (Next.js + React Flow / FastAPI + LangGraph / SQLite + local storage)
- Shared `ResearchState`, structured Pydantic contracts, parallel branch sync, conditional routing, bounded revisions (`max_revisions = 2`)
- Real literature retrieval and citation verification
- Uploaded CSV and clearly labeled synthetic dataset support
- Preprocessing, descriptive stats, correlation, OLS regression, allowlisted statistical method registry
- Groq, OpenAI, Anthropic adapters + functional offline fallback (Ollama or approved local model)
- SSE live streaming, Recharts statistical visualizations, Markdown report export
- Docker-based backend containerization with persistent volumes
- Three cross-domain validation cases + automated core tests + error handling

### Optional Enhancements **[OPTIONAL]**
Implement only after core scope is stable:
- Additional literature providers beyond the primary/verification pair
- Gemini LLM provider integration (if GCP/Vertex AI alignment is later confirmed required)
- Additional advanced statistical methods beyond validation needs
- PDF report export (after Markdown export is stable)
- Additional dataset formats (e.g., XLSX, Parquet)
- Human-in-the-loop approval checkpoints before experimentation
- Cross-run research comparison dashboard

### Future Extensions — Not Current Scope **[FUTURE]**
- Supabase or PostgreSQL migration
- Cloud object storage
- Authentication and user accounts
- Multi-user real-time collaboration
- Additional specialized research agents
- Knowledge graphs or vector databases (when justified)

### Out of Scope
- Training foundation models or fine-tuning LLMs
- Autonomous physical laboratory experiments
- Arbitrary LLM-generated Python code execution
- Payment systems or billing infrastructure
- Kubernetes, microservices, or enterprise multi-tenancy

---

## 11. Traceability Matrix (Official Objectives → Requirements → Owners → Tests)

| Official Objective | Requirement IDs | Primary Modules | Responsible Members | Required Verification | Expected Deliverable |
|---|---|---|---|---|---|
| **Objective 1:** Understand Agentic AI Architecture | FR-01, FR-02, FR-03, FR-23, FR-24 | `backend/app/graph/`, `backend/app/services/llm/`, `architecture.md` | Member 1 (Lead) | Unit tests for graph structure, state merging, provider config; docs review | Working 7-agent LangGraph architecture & docs |
| **Objective 2:** Develop Scientific Data Processing Capabilities | FR-07, FR-08, FR-09, FR-12–FR-18 | `backend/app/services/statistics/`, `backend/app/services/literature/`, `backend/app/agents/data.py`, `experiment.py`, `literature.py` | Member 2, Member 3 | Numerical reference tests, synthetic fixtures, citation verification tests | Verified data profiling, stats registry, literature API service |
| **Objective 3:** Design and Implement Collaborative AI Agents | FR-02–FR-05, FR-19, FR-20, FR-25 | `backend/app/agents/`, `backend/app/graph/`, `backend/app/schemas/` | Member 1, Member 2, Member 3 | Per-agent structured output tests, parallel merge tests, E2E workflow tests | All 7 agents collaborating over typed `ResearchState` |
| **Objective 4:** Evaluate Research Findings and Statistical Results | FR-04, FR-05, FR-06, FR-21, FR-22, NFR-01–NFR-03 | `backend/app/agents/critic.py`, `backend/app/agents/report.py`, `backend/app/services/reports/` | Member 1, Member 3 | Critic planted-error tests (fake DOI, wrong p-value, causal claim), bounded revision tests | Auditable Critic reviews, revision history, 16-section report |
| **Objective 5:** Develop and Deploy an Integrated Research Platform | FR-26–FR-35, NFR-04–NFR-09 | `frontend/`, `backend/app/api/`, `backend/app/database/`, `backend/app/services/storage/`, `backend/Dockerfile` | Member 4, Member 5 | Frontend build/lint/typecheck, API/SQLite/SSE integration tests, Docker build & volume test | Integrated Next.js + FastAPI + SQLite + SSE + Docker platform |

---

## 12. Success Metrics (Targets vs. Measured)

> **Important:** No benchmark or runtime metrics have been measured yet. All values below are **target criteria** for future validation phases.

| Metric | Target | Status |
|---|---|---|
| Fabricated citations in accepted reports | `0` | NOT_MEASURED |
| Fabricated numerical values in accepted reports | `0` | NOT_MEASURED |
| Statistical accuracy vs. independent reference | Within floating-point tolerance (e.g., `1e-6` for OLS/corr) | NOT_MEASURED |
| Structured output schema validity rate | `>= 98%` after bounded retries | NOT_MEASURED |
| Cross-domain validation cases completed | `3 / 3` (Education, Environmental Science, Food Science) | NOT_MEASURED |
| Bounded revision enforcement | Never exceeds `max_revisions` (`2`) | NOT_MEASURED |
| Agent task completion rate | Tracked per agent during Phase 6–7 | NOT_MEASURED |
| Execution latency / token usage / API cost | Logged per run; no paid-tier requirement | NOT_MEASURED |

---

## 13. Constraints, Risks, and Mitigations

| Risk / Constraint | Impact | Mitigation |
|---|---|---|
| LLM provider quota or missing paid keys | High | Unified `LLMProvider` abstraction, Groq primary candidate, optional failover, Ollama offline fallback, response caching |
| Fabricated citations or numbers | Critical | Immutable citation registry, DOI verification, allowlisted Python statistical tools, Critic verification |
| Unbounded agent loops / token blowup | High | Strict `max_revisions = 2`, per-request timeouts, bounded retries, context-size caps |
| GCP / Vertex AI requirement ambiguity | Medium | Recorded in Unresolved Questions; modular `LLMProvider` allows adding Vertex AI/Gemini without refactoring agents |
| Dataset licensing / missing-value quirks | Medium | Verify UCI licenses & schemas before redistribution; handle sentinel codes explicitly |
| Team integration drift across 5 members | High | Frozen shared contracts in `architecture.md`, single module ownership, PR reviews, mandatory pre-push change documentation |
| Scope creep into non-MVP infrastructure | High | Explicitly reject Supabase, Postgres, Kubernetes, arbitrary code execution, and fine-tuning in `rules.md` |

---

## 14. Definition of Done (Product Level)

The project is considered **Complete (MVP)** when:
- All Core Scope functional requirements pass their automated tests.
- All seven agents execute within the LangGraph workflow with real state persistence and SSE updates.
- All three cross-domain validation cases execute end-to-end with zero fabricated citations and zero fabricated numbers.
- Significant, non-significant, and inconclusive/insufficient-data flows are handled honestly.
- Critic revision loop operates within `max_revisions = 2` and preserves full history.
- Next.js frontend connects cleanly to FastAPI, displays live React Flow states and Recharts visualizations, and exports Markdown reports.
- Backend Docker container builds and persists SQLite + local files across container restarts.
- All six documentation files reflect the actual delivered state.
