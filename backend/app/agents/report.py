"""Report Agent (REPORT-02) — originally assigned to Member 3 (Abhinav).

Generates the canonical 16-section scientific Markdown report strictly from
executed Python statistics and the immutable `[SRC_###]` citation registry.
Handles both `APPROVED` and `COMPLETED_WITH_LIMITATIONS` outcomes truthfully.
"""

from __future__ import annotations

from pathlib import Path

from app.schemas import (
    AgentId,
    AgentStatus,
    CriticDecision,
    ErrorRecord,
    EventType,
    ExecutionEvent,
    ResearchState,
    SessionStatus,
    utc_now_iso,
)
from app.services.literature import CitationValidationError
from app.services.reports import render_markdown_report

AGENT_ID = AgentId.REPORT


def run_report(
    state: ResearchState,
    *,
    output_dir: str | Path | None = None,
    is_limited: bool | None = None,
) -> tuple[ResearchState, str]:
    """Execute the Report Agent and return `(updated_state, markdown_text)`."""
    updated = state.model_copy(deep=True)
    updated.agent_statuses[AGENT_ID] = AgentStatus.RUNNING
    updated.updated_at = utc_now_iso()
    updated.execution_history.append(
        ExecutionEvent(
            session_id=updated.session_id,
            agent_id=AGENT_ID,
            event_type=EventType.AGENT_STARTED,
            status=AgentStatus.RUNNING,
            summary="Report Agent started generating 16-section Markdown report.",
        )
    )

    if is_limited is None:
        effective_limited = (
            updated.critic_decision != CriticDecision.APPROVED
            or updated.revision_count >= updated.max_revisions
            and updated.critic_decision != CriticDecision.APPROVED
        )
    else:
        effective_limited = is_limited

    try:
        artifact, markdown = render_markdown_report(updated, is_limited=effective_limited)
    except CitationValidationError as exc:
        updated.agent_statuses[AGENT_ID] = AgentStatus.FAILED
        updated.session_status = SessionStatus.FAILED
        updated.errors.append(
            ErrorRecord(agent_id=AGENT_ID, code="INVALID_CITATION_REF", message=str(exc))
        )
        updated.updated_at = utc_now_iso()
        updated.execution_history.append(
            ExecutionEvent(
                session_id=updated.session_id,
                agent_id=AGENT_ID,
                event_type=EventType.AGENT_FAILED,
                status=AgentStatus.FAILED,
                summary=f"Report validation failed: {exc}",
            )
        )
        return updated, ""

    if output_dir is not None:
        out_path = Path(output_dir) / f"report_{updated.session_id}.md"
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(markdown, encoding="utf-8")
        artifact.markdown_path = str(out_path)
        updated.final_report_ref = str(out_path)

    updated.session_status = (
        SessionStatus.COMPLETED_WITH_LIMITATIONS
        if effective_limited
        else SessionStatus.COMPLETED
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
                "Generated limited 16-section Markdown report."
                if effective_limited
                else "Generated final approved 16-section Markdown report."
            ),
            payload={
                "is_limited": effective_limited,
                "section_count": len(artifact.sections),
                "citations_used": artifact.citation_ids_used,
            },
        )
    )
    return updated, markdown
