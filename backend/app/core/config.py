"""Environment-driven backend configuration (API-01)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv


def _load_env_files() -> None:
    """Load `.env` from workspace root if present (without overriding real env vars)."""
    # backend/app/core/config.py -> repo root is 3 parents up
    repo_root = Path(__file__).resolve().parents[3]
    root_env = repo_root / ".env"
    if root_env.is_file():
        load_dotenv(root_env, override=False)
    local_env = repo_root / "backend" / ".env"
    if local_env.is_file():
        load_dotenv(local_env, override=False)


def _resolve_backend_path(raw_path: str) -> str:
    """Resolve relative runtime paths against `backend/` so CWD never splits the DB."""
    p = Path(raw_path)
    if p.is_absolute():
        return str(p)
    backend_dir = Path(__file__).resolve().parents[2]
    return str((backend_dir / p).resolve())


@dataclass(frozen=True)
class AppSettings:
    """Runtime settings read strictly from environment variables."""

    database_path: str
    storage_root: str
    max_upload_size_mb: int
    max_revisions: int
    cors_origins: tuple[str, ...]
    backend_host: str
    backend_port: int

    @classmethod
    def from_env(cls) -> AppSettings:
        _load_env_files()
        raw_origins = os.getenv("CORS_ORIGINS", "http://localhost:3000")
        origins = tuple(o.strip() for o in raw_origins.split(",") if o.strip())
        return cls(
            database_path=_resolve_backend_path(
                os.getenv("DATABASE_PATH", "./data/research_platform.db")
            ),
            storage_root=_resolve_backend_path(
                os.getenv("STORAGE_ROOT", "./data/storage")
            ),
            max_upload_size_mb=int(os.getenv("MAX_UPLOAD_SIZE_MB", "20")),
            max_revisions=int(os.getenv("MAX_REVISIONS", "2")),
            cors_origins=origins or ("http://localhost:3000",),
            backend_host=os.getenv("BACKEND_HOST", "127.0.0.1"),
            backend_port=int(os.getenv("BACKEND_PORT", "8000")),
        )
