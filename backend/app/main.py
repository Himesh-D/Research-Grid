"""FastAPI application entrypoint for Research Grid (API-01)."""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import datasets_router, events_router, sessions_router
from app.core import AppSettings, register_exception_handlers
from app.database import ResearchDatabase
from app.services.llm import create_llm_client, get_configured_providers_summary
from app.services.storage import LocalFileStorage


def create_app(
    *,
    settings: AppSettings | None = None,
    llm_provider_factory: Any = None,
    lit_client: Any = None,
) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    cfg = settings or AppSettings.from_env()

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        try:
            yield
        finally:
            application.state.db.close()

    app = FastAPI(
        title="Research Grid API",
        version="0.1.0",
        description="AI-Powered Scientific Research Automation and Multi-Agent Collaboration Platform",
        lifespan=lifespan,
    )

    app.state.settings = cfg
    app.state.db = ResearchDatabase(cfg.database_path)
    app.state.storage = LocalFileStorage(
        cfg.storage_root,
        max_upload_size_mb=cfg.max_upload_size_mb,
    )
    app.state.llm_provider_factory = llm_provider_factory or create_llm_client
    app.state.lit_client = lit_client

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(cfg.cors_origins),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(app)

    @app.get("/api/v1/health", tags=["health"])
    async def health() -> dict[str, Any]:
        db_ok = app.state.db.ping()
        return {
            "status": "ok" if db_ok else "degraded",
            "db_ok": db_ok,
            "providers": get_configured_providers_summary(),
        }

    app.include_router(datasets_router)
    app.include_router(sessions_router)
    app.include_router(events_router)
    return app


app = create_app()
