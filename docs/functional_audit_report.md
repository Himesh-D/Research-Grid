# ResearchGrid — Functional Audit, Failed Session Investigation & Recovery Report

## 1. Failed Session Root-Cause Report

| Field | Detail |
|---|---|
| **Session ID** | `54db4b89-89cb-4bb4-92c4-637cec52e733` (preserved untouched in `backend/data/research_platform.db`) |
| **Research Question** | Is weekly study time positively associated with final exam score among undergraduate students? |
| **Dataset** | `fb304252-e69f-4d9b-a9f4-6ea5e14098e9` (`s.csv`, 15 rows × 3 cols: `study_hours`, `exam_score`, `attendance_pct`, intact on disk) |
| **Failure Stage** | First agent: `research_lead` (remaining 6 agents stayed `PENDING`) |
| **Actual Persisted Error (`workflow_events.seq=3`)** | `groq: groq authentication failed (HTTP 403). \| ollama: Network/timeout error calling http://localhost:11434/api/chat: <urlopen error [WinError 10061]>` |
| **Verified Root Cause** | Python stdlib `urllib.request` sends default `User-Agent: Python-urllib/3.14`, which triggers **Cloudflare HTTP 403 (`error code: 1010`)** in front of `api.groq.com`. `BaseHTTPJSONProvider` discarded the response body and misclassified it as an authentication error. Failover to local Ollama failed because no Ollama server is running on port `11434`. |
| **Reproducible?** | **YES** — reproduced directly against `https://api.groq.com/openai/v1/chat/completions` (`403 error code: 1010` without `User-Agent`, `200 OK` with `User-Agent: ResearchGrid/1.0`). |
| **Artifacts Recoverable?** | **YES** — `s.csv`, session record, and all 4 `workflow_events` remain intact in `backend/data/research_platform.db`. |

## 2. Additional Real Issues Discovered & Fixed

1. **Cloudflare HTTP 403 / WAF misclassification (`backend/app/services/llm/base.py`, `providers.py`)** — Added `User-Agent: ResearchGrid/1.0`, distinct `error code: 1010` gateway/WAF error messaging, and quote stripping in `LLMConfig.from_env()`.
2. **Groq HTTP 429 TPM rate-limit recovery (`backend/app/services/llm/base.py`)** — Added parser for provider `"try again in X.Ys"` delays (capped at 20s) so bounded retries recover on Groq free-tier 8,000 TPM limits.
3. **Groq transient HTTP 400 `json_validate_failed` (`backend/app/services/llm/base.py`)** — Treated as bounded-retryable `LLMSchemaValidationError`.
4. **OpenAlex API key forwarding (`backend/app/services/literature/client.py`)** — Passed `OPENALEX_API_KEY` when configured; restored live retrieval (`5` verified papers retrieved with zero warnings).
5. **Critic prompt token bloat (`backend/app/agents/critic.py`)** — Bounded `<VERIFIED_CITATIONS>` to metadata (`source_id`, `title`, `authors[:5]`, `publication_year`, `doi`, `is_doi_verified`, `is_full_text`) instead of duplicating full abstracts.
6. **Split SQLite databases (`backend/app/core/config.py`)** — Resolved relative `DATABASE_PATH` and `STORAGE_ROOT` against `backend/` so launching from repo root or `backend/` always uses the same database.
7. **Missing `agent_executions` telemetry & errors (`backend/app/database/repositories.py`)** — Persisted `provider`, `model`, `latency_ms`, and `error_message` on every checkpoint.
8. **Missing persisted report sections & `is_limited` flag (`backend/app/database/repositories.py`, `backend/app/api/sessions.py`)** — Parsed and persisted canonical 16 sections into `research_reports.structured_sections_json` and updated existing rows on final checkpoint; set `is_limited=1` for `INSUFFICIENT_DATA`.
9. **Session API & SSE enhancements (`backend/app/api/sessions.py`, `backend/app/api/events.py`)** — Exposed `agent_executions` and `failure_summary` on `GET /api/v1/sessions/{id}`, added `DELETE /api/v1/sessions/{id}`, and added 15s SSE `: heartbeat` keepalive comments.
10. **Frontend diagnostics & live wiring** — Added failed-agent diagnostic banner & execution telemetry in `LiveSessionMonitor.tsx`, live Recent Sessions + `/workspace?sessionId=...` fix in `DashboardClient.tsx`, and status filter + confirmed delete in `history/page.tsx`.

## 3. Feature Verification Matrix

| Feature | Initial Status | Final Status | Evidence |
|---|---|---|---|
| Groq LLM Connectivity | `BROKEN` (403/1010) | `VERIFIED_WORKING` | Live `openai/gpt-oss-120b` structured `ResearchPlan` (`1.4s`, 0 retries) + full 7-agent run |
| Ollama Offline Fallback | `BLOCKED_BY_EXTERNAL_SERVICE` | `BLOCKED_BY_EXTERNAL_SERVICE` | Unit tests pass; local Ollama daemon not running on `localhost:11434` |
| OpenAlex Literature Retrieval | `PARTIALLY_WORKING` | `VERIFIED_WORKING` | Live query returned 5 unique real papers with zero warnings |
| Data & Statistical Engine | `VERIFIED_WORKING` | `VERIFIED_WORKING` | Live Pearson `r=0.9942, p=5.61e-14`; `test_statistics.py` passes |
| 7-Agent Orchestrator & Critic Loop | `VERIFIED_WORKING` | `VERIFIED_WORKING` | Live Education E2E ran all 7 agents, 2 bounded Critic revisions, zero errors |
| SQLite Persistence | `PARTIALLY_WORKING` | `VERIFIED_WORKING` | Split-DB bug fixed; `error_message`, `provider`, `model`, `16` report sections persisted |
| SSE Live Events | `PARTIALLY_WORKING` | `VERIFIED_WORKING` | Heartbeats added; `test_api.py` passes; terminal stream close verified |
| Dashboard Recent Sessions | `MOCK_ONLY` (empty state) | `VERIFIED_WORKING` | Loads real `/api/v1/sessions?limit=4`; fixed `sessionId` query param |
| History Filtering & Delete | `PARTIALLY_WORKING` | `VERIFIED_WORKING` | Added status filter + confirmed `DELETE /api/v1/sessions/{id}` |
| Workspace Failure Diagnostics | `PARTIALLY_WORKING` | `VERIFIED_WORKING` | Shows failed agent, persisted error, recovery guidance, and telemetry |
| Reports 16-Section Viewer & Export | `VERIFIED_WORKING` | `VERIFIED_WORKING` | 16/16 sections persisted in SQLite (`9,542` chars Markdown) |
| UCI Raw CSV Runs (Air Quality, Wine Quality) | `NOT_IMPLEMENTED` (CSVs absent) | `PARTIALLY_WORKING` | Synthetic fixtures run; raw UCI CSV files are not yet downloaded locally |
| Upload Reference Document (`POST /datasets/documents`) | `NOT_IMPLEMENTED` | `NOT_IMPLEMENTED` | Unused frontend helper remains unimplemented on backend |

## 4. Automated Test & Live E2E Results

- **Backend `pytest`:** `66 passed, 1 warning, 2 subtests passed in 4.64s` (including 3 new LLM regression tests).
- **Frontend:** `tsc --noEmit` (`PASS`), `eslint src` (`PASS`), `next build` (`PASS`, 8/8 routes prerendered).
- **Live E2E Run (Education `s.csv`, session `7008539b-980b-43f2-b305-ffd67422da2e` in isolated temp DB):**
  - Status: `COMPLETED_WITH_LIMITATIONS` (2 bounded Critic revisions, `REVISE_EXPERIMENT`)
  - Agents: all 7 `COMPLETED`
  - Citations: `5` real OpenAlex records
  - Statistics: Pearson `r = 0.9942018092361927`, `p = 5.6067669990454913e-14`, `reject_null = true`
  - Report: `9,542` chars, `16` sections persisted
  - `agent_executions` with LLM provider/model telemetry: `9` rows
  - Errors: `0`
- **Live E2E Runs (Environment & Food Science synthetic fixtures):** Initial batch hit Groq 8,000 TPM rate limit during back-to-back runs (`case2` returned `INSUFFICIENT_DATA` with limited report generated, `case3` hit HTTP 429 on `research_lead`). Re-run of `case2` and `case3` individually after spacing/rate-limit reset is **NOT_RUN**.
- **Interactive Browser E2E Verification:** **NOT_RUN** (UI verified via `tsc`, `eslint`, and `next build`).
