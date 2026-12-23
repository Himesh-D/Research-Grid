"""Data Agent (STAT-04) — originally assigned to Member 2 (Chandu).

Profiles the session dataset, performs deterministic cleaning while preserving
the raw CSV untouched, records preprocessing history, and emits EDA chart data.
"""

from __future__ import annotations

from pathlib import Path

from app.schemas import (
    AgentId,
    AgentStatus,
    ErrorRecord,
    EventType,
    ExecutionEvent,
    ResearchState,
    utc_now_iso,
)
from app.services.statistics import DatasetValidationError, prepare_dataset

AGENT_ID = AgentId.DATA


def run_data(
    state: ResearchState,
    *,
    cleaned_output_path: str | Path | None = None,
) -> ResearchState:
    """Execute the deterministic Data Agent and return an updated state copy."""
    updated = state.model_copy(deep=True)
    updated.agent_statuses[AGENT_ID] = AgentStatus.RUNNING
    updated.updated_at = utc_now_iso()
    updated.execution_history.append(
        ExecutionEvent(
            session_id=updated.session_id,
            agent_id=AGENT_ID,
            event_type=EventType.AGENT_STARTED,
            status=AgentStatus.RUNNING,
            summary="Data Agent started dataset validation and profiling.",
        )
    )

    if not updated.dataset_ref:
        msg = "No dataset_ref provided in ResearchState."
        updated.agent_statuses[AGENT_ID] = AgentStatus.FAILED
        updated.errors.append(
            ErrorRecord(agent_id=AGENT_ID, code="MISSING_DATASET_REF", message=msg)
        )
        updated.updated_at = utc_now_iso()
        updated.execution_history.append(
            ExecutionEvent(
                session_id=updated.session_id,
                agent_id=AGENT_ID,
                event_type=EventType.AGENT_FAILED,
                status=AgentStatus.FAILED,
                summary=msg,
            )
        )
        return updated

    try:
        current_version = (
            updated.dataset_profile.dataset_version + 1
            if updated.dataset_profile and updated.preprocessing_history
            else 1
        )
        result = prepare_dataset(
            updated.dataset_ref,
            cleaned_output_path=cleaned_output_path,
            source_type=updated.dataset_source_type,
            dataset_context=updated.user_context,
            dataset_version=current_version,
        )
    except DatasetValidationError as exc:
        updated.agent_statuses[AGENT_ID] = AgentStatus.FAILED
        updated.errors.append(
            ErrorRecord(agent_id=AGENT_ID, code="INVALID_DATASET", message=str(exc))
        )
        updated.updated_at = utc_now_iso()
        updated.execution_history.append(
            ExecutionEvent(
                session_id=updated.session_id,
                agent_id=AGENT_ID,
                event_type=EventType.AGENT_FAILED,
                status=AgentStatus.FAILED,
                summary=f"Data Agent failed: {exc}",
            )
        )
        return updated

    updated.dataset_profile = result.dataset_profile
    updated.cleaned_dataset_ref = result.cleaned_dataset_ref or updated.dataset_ref
    updated.preprocessing_history.extend(result.preprocessing_history)
    updated.warnings.extend(result.warnings)
    for chart in result.chart_data:
        updated.chart_ready_data[chart.chart_id] = chart

    updated.reproducibility.dataset_sha256 = result.dataset_profile.sha256_hash
    updated.reproducibility.column_names = [c.name for c in result.dataset_profile.columns]
    updated.reproducibility.is_synthetic = (
        result.dataset_profile.source_type.value == "SYNTHETIC"
    )

    updated.agent_statuses[AGENT_ID] = AgentStatus.COMPLETED
    updated.updated_at = utc_now_iso()
    updated.execution_history.append(
        ExecutionEvent(
            session_id=updated.session_id,
            agent_id=AGENT_ID,
            event_type=EventType.AGENT_COMPLETED,
            status=AgentStatus.COMPLETED,
            summary=(
                f"Profiled '{result.dataset_profile.filename}' "
                f"({result.dataset_profile.row_count} rows, "
                f"{result.dataset_profile.col_count} cols)."
            ),
        )
    )
    return updated
