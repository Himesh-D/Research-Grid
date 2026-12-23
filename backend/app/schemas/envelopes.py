"""Error, warning, event, LLM metadata, and reproducibility envelopes."""

from __future__ import annotations

from typing import Any

from pydantic import Field

from .base import CanonicalModel, new_uuid, utc_now_iso
from .enums import AgentId, AgentStatus, ErrorCategory, EventType, SeverityLevel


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


class FailureRecord(CanonicalModel):
    """Structured failure diagnostic record for adaptive recovery routing."""

    failure_id: str = Field(default_factory=lambda: f"fail_{new_uuid()[:12]}")
    session_id: str = Field(..., min_length=1)
    agent_id: AgentId | None = None
    operation_id: str = Field(default="unknown", min_length=1)
    category: ErrorCategory = ErrorCategory.INTERNAL_EXECUTION_ERROR
    error_code: str = Field(..., min_length=1)
    exception_type: str | None = None
    message: str = Field(..., min_length=1)
    root_cause: str = ""
    affected_method: str | None = None
    affected_columns: list[str] = Field(default_factory=list)
    expected_input: str | None = None
    actual_input: str | None = None
    retryable: bool = False
    severity: SeverityLevel = SeverityLevel.ERROR
    attempt_number: int = Field(default=1, ge=1)
    recommended_action: str = "halt"
    recovery_outcome: str | None = None
    related_dependencies: list[str] = Field(default_factory=list)
    timestamp: str = Field(default_factory=utc_now_iso)


class RecoveryAttempt(CanonicalModel):
    """Immutable record of one deterministic or corrective recovery attempt."""

    attempt_id: str = Field(default_factory=lambda: f"rec_{new_uuid()[:12]}")
    session_id: str = Field(..., min_length=1)
    failure_id: str | None = None
    agent_id: AgentId | None = None
    target_agent: AgentId | None = None
    action: str = Field(..., min_length=1)
    reason: str = ""
    attempt_number: int = Field(default=1, ge=1)
    input_changes: dict[str, Any] = Field(default_factory=dict)
    outcome: str = "PENDING"
    duration_ms: int | None = Field(default=None, ge=0)
    timestamp: str = Field(default_factory=utc_now_iso)


class RecoveryBudget(CanonicalModel):
    """Bounded retry and corrective recovery counters preserved across checkpoints."""

    max_transient_retries: int = Field(default=2, ge=0, le=5)
    max_agent_recoveries: int = Field(default=2, ge=0, le=5)
    max_session_recovery_cycles: int = Field(default=4, ge=0, le=10)
    transient_retries_used: dict[str, int] = Field(default_factory=dict)
    agent_recoveries_used: dict[str, int] = Field(default_factory=dict)
    session_recovery_cycles_used: int = Field(default=0, ge=0)
    last_failure_fingerprints: dict[str, str] = Field(default_factory=dict)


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
