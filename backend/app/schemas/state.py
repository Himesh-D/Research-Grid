"""Canonical ResearchState schema shared across all 7 LangGraph agents."""

from __future__ import annotations

from pydantic import Field

from .artifacts import (
    AnalysisPlan,
    ChartSeries,
    CitationRecord,
    CriticReview,
    DatasetProfile,
    ExperimentResult,
    HypothesisSpec,
    LiteratureSummary,
    PreprocessingStep,
    ResearchPlan,
)
from .base import CanonicalModel, new_uuid, utc_now_iso
from .envelopes import (
    ErrorRecord,
    ExecutionEvent,
    FailureRecord,
    LLMMetadata,
    RecoveryAttempt,
    RecoveryBudget,
    ReproducibilityMeta,
    WarningRecord,
)
from .enums import AgentId, AgentStatus, CriticDecision, DatasetSourceType, SessionStatus


def default_agent_statuses() -> dict[AgentId, AgentStatus]:
    """Return initial PENDING statuses for all seven canonical agents."""
    return {agent_id: AgentStatus.PENDING for agent_id in AgentId}


class ResearchState(CanonicalModel):
    """Canonical shared state object matching architecture.md Section 6.

    Large raw datasets are never stored inside ResearchState; only file
    references (`dataset_ref`, `cleaned_dataset_ref`, `final_report_ref`) and
    bounded summaries are carried here.
    """

    # Identity & user inputs (immutable)
    session_id: str = Field(default_factory=new_uuid, min_length=1)
    research_question: str = Field(..., min_length=1)
    user_context: str | None = None
    session_status: SessionStatus = SessionStatus.CREATED

    # Research Lead outputs
    research_domain: str | None = None
    research_objectives: list[str] = Field(default_factory=list)
    research_plan: ResearchPlan | None = None

    # Dataset metadata & Data Agent outputs
    dataset_ref: str | None = None
    dataset_source_type: DatasetSourceType = DatasetSourceType.UPLOADED_CSV
    dataset_profile: DatasetProfile | None = None
    cleaned_dataset_ref: str | None = None
    preprocessing_history: list[PreprocessingStep] = Field(default_factory=list)

    # Literature Agent outputs
    literature_findings: LiteratureSummary | None = None
    verified_citations: list[CitationRecord] = Field(default_factory=list)

    # Hypothesis Agent outputs (append-only history)
    hypotheses: list[HypothesisSpec] = Field(default_factory=list)
    statistical_analysis_plan: AnalysisPlan | None = None

    # Experiment Agent outputs (deterministic Python only, append-only history)
    experiment_results: list[ExperimentResult] = Field(default_factory=list)
    chart_ready_data: dict[str, ChartSeries] = Field(default_factory=dict)

    # Critic Agent outputs (append-only history)
    critic_feedback: list[CriticReview] = Field(default_factory=list)
    critic_decision: CriticDecision | None = None
    revision_count: int = Field(default=0, ge=0)
    max_revisions: int = Field(default=2, ge=0, le=5)

    # Report Agent output
    final_report_ref: str | None = None

    # Orchestration telemetry & audit logs
    agent_statuses: dict[AgentId, AgentStatus] = Field(default_factory=default_agent_statuses)
    execution_history: list[ExecutionEvent] = Field(default_factory=list)
    errors: list[ErrorRecord] = Field(default_factory=list)
    warnings: list[WarningRecord] = Field(default_factory=list)
    failure_records: list[FailureRecord] = Field(default_factory=list)
    recovery_attempts: list[RecoveryAttempt] = Field(default_factory=list)
    recovery_budget: RecoveryBudget = Field(default_factory=RecoveryBudget)
    llm_metadata: list[LLMMetadata] = Field(default_factory=list)
    reproducibility: ReproducibilityMeta = Field(default_factory=ReproducibilityMeta)

    # Timestamps (ISO-8601 UTC)
    created_at: str = Field(default_factory=utc_now_iso)
    updated_at: str = Field(default_factory=utc_now_iso)


def create_initial_state(
    *,
    research_question: str,
    dataset_source_type: DatasetSourceType = DatasetSourceType.UPLOADED_CSV,
    session_id: str | None = None,
    user_context: str | None = None,
    dataset_ref: str | None = None,
    dataset_profile: DatasetProfile | None = None,
    max_revisions: int = 2,
) -> ResearchState:
    """Create a validated initial ResearchState for a new research session."""
    now = utc_now_iso()
    return ResearchState(
        session_id=session_id or new_uuid(),
        research_question=research_question,
        user_context=user_context,
        dataset_ref=dataset_ref,
        dataset_source_type=dataset_source_type,
        dataset_profile=dataset_profile,
        max_revisions=max_revisions,
        reproducibility=ReproducibilityMeta(
            dataset_sha256=dataset_profile.sha256_hash if dataset_profile else None,
            column_names=[c.name for c in dataset_profile.columns] if dataset_profile else [],
            is_synthetic=(dataset_source_type == DatasetSourceType.SYNTHETIC),
        ),
        created_at=now,
        updated_at=now,
    )
