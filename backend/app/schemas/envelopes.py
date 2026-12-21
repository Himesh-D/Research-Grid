"""Error, warning, event, LLM metadata, and reproducibility envelopes."""

from __future__ import annotations

from typing import Any

from pydantic import Field

from .base import CanonicalModel, new_uuid, utc_now_iso
from .enums import AgentId, AgentStatus, EventType, SeverityLevel


class ErrorDetail(CanonicalModel):
    """Inner body of the canonical REST API error envelope."""

    code: str = Field(..., min_length=1, description="Machine-readable error code.")
    message: str = Field(..., min_length=1, description="Human-readable error message.")
    details: dict[str, Any] = Field(default_factory=dict)


class ErrorEnvelope(CanonicalModel):
    """Standard non-2xx JSON response envelope (architecture.md Section 11)."""

    error: ErrorDetail


class ErrorRecord(CanonicalModel):
    """Structured error entry recorded inside ResearchState.errors."""

    error_id: str = Field(default_factory=new_uuid)
    agent_id: AgentId | None = None
    code: str = Field(..., min_length=1)
    message: str = Field(..., min_length=1)
    recoverable: bool = False
    details: dict[str, Any] = Field(default_factory=dict)
    timestamp: str = Field(default_factory=utc_now_iso)


class WarningRecord(CanonicalModel):
    """Structured warning entry recorded inside ResearchState.warnings."""

    warning_id: str = Field(default_factory=new_uuid)
    agent_id: AgentId | None = None
    code: str = Field(..., min_length=1)
    message: str = Field(..., min_length=1)
    severity: SeverityLevel = SeverityLevel.WARNING
    details: dict[str, Any] = Field(default_factory=dict)
    timestamp: str = Field(default_factory=utc_now_iso)


class ExecutionEvent(CanonicalModel):
    """Canonical lifecycle event persisted in workflow_events and streamed via SSE."""

    event_id: str = Field(default_factory=lambda: f"evt_{new_uuid()[:12]}")
    session_id: str = Field(..., min_length=1)
    agent_id: AgentId | None = None
    event_type: EventType
    status: AgentStatus | None = None
    timestamp: str = Field(default_factory=utc_now_iso)
    summary: str = ""
    error: ErrorDetail | None = None
    payload: dict[str, Any] = Field(default_factory=dict)


class LLMMetadata(CanonicalModel):
    """Telemetry captured per structured LLM invocation (no prompts or secrets)."""

    agent_id: AgentId | None = None
    provider: str = Field(..., min_length=1)
    model: str = Field(..., min_length=1)
    latency_ms: int = Field(..., ge=0)
    prompt_tokens: int | None = Field(default=None, ge=0)
    completion_tokens: int | None = Field(default=None, ge=0)
    total_tokens: int | None = Field(default=None, ge=0)
    retry_count: int = Field(default=0, ge=0)
    revision_number: int = Field(default=0, ge=0)
    succeeded: bool = True
    error_message: str | None = None
    timestamp: str = Field(default_factory=utc_now_iso)


class ReproducibilityMeta(CanonicalModel):
    """Metadata guaranteeing auditability and reproducibility (rules.md Section 1)."""

    dataset_sha256: str | None = None
    column_names: list[str] = Field(default_factory=list)
    method_ids: list[str] = Field(default_factory=list)
    parameters: dict[str, Any] = Field(default_factory=dict)
    library_versions: dict[str, str] = Field(default_factory=dict)
    random_seed: int | None = None
    is_synthetic: bool = False
    is_exploratory: bool = False
    notes: list[str] = Field(default_factory=list)
