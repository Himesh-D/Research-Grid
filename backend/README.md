# Backend — Structure, Virtual Environment & Setup

## Local Setup (`backend/.venv`)

The backend uses a project-local Python virtual environment at `backend/.venv` (gitignored) with dependencies listed in [requirements.txt](requirements.txt).

```powershell
# Create venv (from repo root)
C:\Users\HIMESH\AppData\Local\Python\bin\python.exe -m venv backend\.venv

# Activate venv (PowerShell)
backend\.venv\Scripts\Activate.ps1

# Install dependencies
pip install -r backend\requirements.txt

# Run backend tests
$env:PYTHONPATH = "backend"
python -m unittest discover -s backend/tests -v
```

## Current Layout

```text
backend/
├── .venv/                     # Gitignored local Python virtual environment
├── requirements.txt           # Backend dependencies
├── app/
│   ├── main.py                # Planned (API-01) — FastAPI entrypoint
│   ├── api/                   # Planned (API-02/03, SSE-01) — REST & SSE routes
│   ├── agents/                # Implemented: research_lead, literature, data, hypothesis, experiment, critic, report
│   ├── graph/                 # Implemented (ORCH-06): routing.py, workflow.py
│   ├── services/
│   │   ├── llm/               # Implemented (ORCH-02): LLMProvider + Groq, OpenAI, Anthropic, Ollama
│   │   ├── statistics/        # Implemented (STAT-01..03): data_prep, synthetic, allowlisted registry
│   │   ├── literature/        # Implemented (LIT-01..02): OpenAlex/Crossref client & citation validator
│   │   ├── reports/           # Implemented (REPORT-01): 16-section Markdown renderer
│   │   └── storage/           # Implemented (DB-02): session-isolated LocalFileStorage
│   ├── schemas/               # Implemented (ORCH-01): canonical Pydantic v2 contracts
│   ├── database/              # Implemented (DB-01): 9-table SQLite schema, WAL, migrations, repos
│   └── core/                  # Planned (API-01) — config, logging, error envelope
├── tests/                     # 55 unit/numerical/planted-error/graph/DB/storage tests
└── Dockerfile                 # Planned (DEPLOY-01) backend container
```

Authoritative contracts are defined in [../architecture.md](../architecture.md), task status in [../phases.md](../phases.md), and mandatory rules in [../rules.md](../rules.md).
