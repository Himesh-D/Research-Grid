# Backend — Planned Structure & Ownership

> **Phase 1 Status:** Not implemented yet. This directory intentionally contains only this planning README so no fake backend endpoints or empty placeholder files exist before Phase 2.

## Planned Layout (Phases 2–5)

```text
backend/
├── app/
│   ├── main.py                # FastAPI entrypoint (Member 5)
│   ├── api/                   # REST routes & SSE endpoint (Member 5)
│   ├── agents/
│   │   ├── research_lead.py   # Member 1
│   │   ├── hypothesis.py      # Member 1
│   │   ├── critic.py          # Member 1
│   │   ├── data.py            # Member 2
│   │   ├── experiment.py      # Member 2
│   │   ├── literature.py      # Member 3
│   │   └── report.py          # Member 3
│   ├── graph/                 # LangGraph state, workflow, routing (Member 1)
│   ├── services/
│   │   ├── llm/               # Unified LLMProvider + adapters (Member 1)
│   │   ├── statistics/        # Data prep, synthetic gen, allowlisted registry (Member 2)
│   │   ├── literature/        # OpenAlex/Crossref client & citation validator (Member 3)
│   │   ├── reports/           # 16-section Markdown renderer (Member 3)
│   │   └── storage/           # Session-isolated file storage (Member 5)
│   ├── schemas/               # Shared Pydantic v2 contracts (Owner: M1; Reviewers: M2/M3/M5)
│   ├── database/              # SQLite schema, migrations, repos (Member 5)
│   ├── core/                  # Config, logging, error envelope (Member 5)
│   └── utils/                 # Shared helpers
├── tests/                     # Pytest suites across all modules
└── Dockerfile                 # Planned Phase 7 backend container
```

## Key Planned Dependencies (Do Not Install Until Phase 2)
- `fastapi`, `uvicorn`, `pydantic`
- `langgraph`, `langchain-core`
- `groq`, `openai`, `anthropic`, `httpx`
- `pandas`, `numpy`, `scipy`, `statsmodels`
- `pytest`

Authoritative contracts are defined in [../architecture.md](../architecture.md), task assignments in [../phases.md](../phases.md), and mandatory rules in [../rules.md](../rules.md).
