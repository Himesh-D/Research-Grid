"""Session lifecycle, execution, outputs, statistics, and report endpoints (API-03)."""

from __future__ import annotations

import json
import threading
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Query, Request
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from app.core import APIError
from app.graph import ResearchWorkflow
from app.schemas import (
    AgentId,
    DatasetProfile,
    DatasetSourceType,
    EventType,
    ExecutionEvent,
    SessionStatus,
    create_initial_state,
    sanitize_json_numbers,
)
from app.services.llm import LLMConfigurationError, create_llm_client

router = APIRouter(prefix="/api/v1/sessions", tags=["sessions"])
_START_LOCK = threading.Lock()


class CreateSessionRequest(BaseModel):
    research_question: str = Field(..., min_length=1)
    user_context: str | None = None
    dataset_id: str | None = None
    max_revisions: int | None = Field(default=None, ge=0, le=5)


def _parse_json_field(raw: str | None, default: Any = None) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return default


def _session_summary(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "session_id": row["id"],
        "research_question": row["research_question"],
        "user_context": row["user_context"],
        "domain": row["domain"],
        "status": row["status"],
        "revision_count": row["revision_count"],
        "max_revisions": row["max_revisions"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def _parse_markdown_sections(markdown_text: str) -> list[dict[str, Any]]:
    """Extract canonical `## N. Heading` sections from generated Markdown report."""
    if not markdown_text.strip():
        return []
    sections: list[dict[str, Any]] = []
    current_heading: str | None = None
    current_lines: list[str] = []
    for line in markdown_text.splitlines():
        if line.startswith("## "):
            if current_heading is not None:
                sections.append(
                    {
                        "heading": current_heading,
                        "content": "\n".join(current_lines).strip(),
                    }
                )
            current_heading = line[3:].strip()
            current_lines = []
        elif current_heading is not None:
            current_lines.append(line)
    if current_heading is not None:
        sections.append(
            {
                "heading": current_heading,
                "content": "\n".join(current_lines).strip(),
            }
        )
    return sections


def _execute_session_background(app: Any, session_id: str) -> None:
    """Run the 7-agent workflow in a daemon thread with SQLite checkpoints & SSE events."""
    db = app.state.db
    storage = app.state.storage
    session_row = db.get_session(session_id)
    if session_row is None:
        return

    datasets = db.get_session_datasets(session_id)
    dataset_row = datasets[0] if datasets else None

    source_type = (
        DatasetSourceType(dataset_row["source_type"])
        if dataset_row
        else DatasetSourceType.UPLOADED_CSV
    )
    initial_profile: DatasetProfile | None = None
    if dataset_row and dataset_row.get("profile_json"):
        raw_profile = _parse_json_field(dataset_row.get("profile_json"))
        if isinstance(raw_profile, dict):
            try:
                initial_profile = DatasetProfile.model_validate(raw_profile)
            except Exception:
                initial_profile = None

    initial_state = create_initial_state(
        session_id=session_id,
        research_question=session_row["research_question"],
        user_context=session_row["user_context"],
        dataset_ref=dataset_row["storage_path"] if dataset_row else None,
        dataset_source_type=source_type,
        dataset_profile=initial_profile,
        max_revisions=session_row["max_revisions"],
    )

    try:
        llm_factory = getattr(app.state, "llm_provider_factory", create_llm_client)
        llm_provider = llm_factory()
    except LLMConfigurationError as exc:
        db.update_session_status(session_id, SessionStatus.FAILED)
        db.append_event(
            ExecutionEvent(
                session_id=session_id,
                event_type=EventType.RESEARCH_FAILED,
                status="FAILED",
                summary=f"LLM configuration error: {exc}",
                payload={"error": str(exc)},
            )
        )
        return

    lit_client = getattr(app.state, "lit_client", None)
    workflow = ResearchWorkflow(llm_provider=llm_provider, lit_client=lit_client)
    cleaned_path = storage.get_session_dir(session_id, "cleaned") / "cleaned.csv"
    reports_dir = storage.get_session_dir(session_id, "reports")

    def on_event(event: ExecutionEvent) -> None:
        db.append_event(event)

    def on_checkpoint(state: Any) -> None:
        db.save_state_checkpoint(
            state,
            dataset_id=dataset_row["id"] if dataset_row else None,
        )

    try:
        final_state, report_markdown = workflow.run(
            initial_state,
            cleaned_output_path=cleaned_path,
            report_output_dir=reports_dir,
            event_callback=on_event,
            checkpoint_callback=on_checkpoint,
        )
        # Ensure final persisted snapshot is saved with report sections if generated
        db.save_state_checkpoint(
            final_state,
            dataset_id=dataset_row["id"] if dataset_row else None,
            report_sections=_parse_markdown_sections(report_markdown) if report_markdown else None,
        )
    except Exception as exc:
        db.update_session_status(session_id, SessionStatus.FAILED)
        db.append_event(
            ExecutionEvent(
                session_id=session_id,
                event_type=EventType.RESEARCH_FAILED,
                status="FAILED",
                summary=f"Unexpected workflow execution error: {exc}",
                payload={"error": str(exc)},
            )
        )


@router.post("", status_code=201)
async def create_session(request: Request, body: CreateSessionRequest) -> dict[str, Any]:
    db = request.app.state.db
    settings = request.app.state.settings

    if body.dataset_id:
        dataset = db.get_dataset(body.dataset_id)
        if dataset is None:
            raise APIError(
                status_code=404,
                code="NOT_FOUND",
                message=f"Dataset '{body.dataset_id}' not found.",
            )

    session = db.create_session(
        research_question=body.research_question.strip(),
        user_context=body.user_context,
        max_revisions=body.max_revisions if body.max_revisions is not None else settings.max_revisions,
    )
    if body.dataset_id:
        db.attach_dataset_to_session(body.dataset_id, session["id"])

    return {
        "session_id": session["id"],
        "status": session["status"],
        "created_at": session["created_at"],
    }


@router.post("/{session_id}/start", status_code=202)
async def start_session(request: Request, session_id: str) -> dict[str, Any]:
    db = request.app.state.db
    with _START_LOCK:
        session = db.get_session(session_id)
        if session is None:
            raise APIError(
                status_code=404,
                code="NOT_FOUND",
                message=f"Session '{session_id}' not found.",
            )

        if session["status"] not in (SessionStatus.CREATED.value, SessionStatus.PENDING.value):
            raise APIError(
                status_code=409,
                code="INVALID_STATE_TRANSITION",
                message=f"Session in status '{session['status']}' cannot be started again.",
            )

        db.update_session_status(session_id, SessionStatus.RUNNING)

    worker = threading.Thread(
        target=_execute_session_background,
        args=(request.app, session_id),
        daemon=True,
    )
    worker.start()

    return {
        "session_id": session_id,
        "status": SessionStatus.RUNNING.value,
    }


@router.get("")
async def list_sessions(
    request: Request,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    status: str | None = Query(default=None),
) -> dict[str, Any]:
    db = request.app.state.db
    items, total = db.list_sessions(limit=limit, offset=offset, status=status)
    return {
        "items": [_session_summary(row) for row in items],
        "total": total,
    }


@router.get("/{session_id}")
async def get_session(request: Request, session_id: str) -> dict[str, Any]:
    db = request.app.state.db
    session = db.get_session(session_id)
    if session is None:
        raise APIError(
            status_code=404,
            code="NOT_FOUND",
            message=f"Session '{session_id}' not found.",
        )

    datasets = db.get_session_datasets(session_id)
    exec_rows = db.get_session_child_rows(session_id, "agent_executions")
    # Preserve latest status per agent_id ordered by revision_number
    exec_rows_sorted = sorted(exec_rows, key=lambda r: (r["revision_number"], r.get("started_at") or ""))
    agent_statuses = {row["agent_id"]: row["status"] for row in exec_rows_sorted}
    reports = db.get_session_child_rows(session_id, "research_reports")
    events = db.list_events(session_id, after_seq=0)
    critic_rows = sorted(
        db.get_session_child_rows(session_id, "critic_reviews"),
        key=lambda r: r["revision_number"],
    )
    latest_critic_decision = critic_rows[-1]["decision"] if critic_rows else None
    dataset_meta = None
    if datasets:
        d = datasets[0]
        prof = _parse_json_field(d.get("profile_json"), {})
        dataset_meta = {
            "dataset_id": d["id"],
            "filename": d["filename"],
            "source_type": d["source_type"],
            "row_count": d["row_count"],
            "col_count": d["col_count"],
            "original_row_count": prof.get("original_row_count") or d["row_count"],
            "original_col_count": prof.get("original_col_count") or d["col_count"],
            "rows_removed": prof.get("rows_removed") or 0,
            "cols_removed": prof.get("cols_removed") or 0,
            "dataset_version": prof.get("dataset_version") or 1,
            "decimal_separator": prof.get("decimal_separator"),
            "delimiter": prof.get("delimiter"),
            "sentinel_codes_detected": prof.get("sentinel_codes_detected") or [],
            "cleaned_storage_path": d.get("cleaned_storage_path"),
            "sha256_hash": d["sha256_hash"],
            "columns": [c.get("name") for c in (prof.get("columns") or []) if isinstance(c, dict)],
            "warnings": prof.get("warnings") or [],
        }
    failure_rows = sorted(
        db.get_session_child_rows(session_id, "failure_records"),
        key=lambda r: r.get("timestamp") or "",
    )
    failure_records = [
        {
            "failure_id": r["id"],
            "session_id": r["session_id"],
            "agent_id": r["agent_id"],
            "operation_id": r["operation_id"],
            "category": r["category"],
            "error_code": r["error_code"],
            "exception_type": r["exception_type"],
            "message": r["message"],
            "root_cause": r["root_cause"],
            "affected_method": r["affected_method"],
            "affected_columns": _parse_json_field(r.get("affected_columns_json"), []),
            "expected_input": r["expected_input"],
            "actual_input": r["actual_input"],
            "retryable": bool(r["retryable"]),
            "severity": r["severity"],
            "attempt_number": r["attempt_number"],
            "recommended_action": r["recommended_action"],
            "recovery_outcome": r["recovery_outcome"],
            "related_dependencies": _parse_json_field(r.get("related_dependencies_json"), []),
            "timestamp": r["timestamp"],
        }
        for r in failure_rows
    ]
    recovery_rows = sorted(
        db.get_session_child_rows(session_id, "recovery_attempts"),
        key=lambda r: r.get("timestamp") or "",
    )
    recovery_attempts = [
        {
            "attempt_id": r["id"],
            "session_id": r["session_id"],
            "failure_id": r["failure_id"],
            "agent_id": r["agent_id"],
            "target_agent": r["target_agent"],
            "action": r["action"],
            "reason": r["reason"],
            "attempt_number": r["attempt_number"],
            "input_changes": _parse_json_field(r.get("input_changes_json"), {}),
            "outcome": r["outcome"],
            "duration_ms": r["duration_ms"],
            "timestamp": r["timestamp"],
        }
        for r in recovery_rows
    ]
    failure_summary = None
    for evt in reversed(events):
        if evt["event_type"] in (EventType.AGENT_FAILED.value, EventType.RESEARCH_FAILED.value):
            payload = _parse_json_field(evt.get("payload_json"), {})
            failure_summary = payload.get("error") or payload.get("summary")
            if failure_summary:
                break

    hydrated_events = []
    for evt in events:
        payload = _parse_json_field(evt.get("payload_json"), {})
        hydrated_events.append(
            {
                "event_id": evt["event_id"],
                "seq": evt["seq"],
                "session_id": evt["session_id"],
                "agent_id": evt["agent_id"],
                "event_type": evt["event_type"],
                "status": evt["status"],
                "timestamp": evt["timestamp"],
                "summary": payload.get("summary", ""),
                "error": payload.get("error"),
                "payload": payload,
            }
        )

    return sanitize_json_numbers(
        {
            **_session_summary(session),
            "research_plan": _parse_json_field(session.get("research_plan_json")),
            "reproducibility": _parse_json_field(session.get("reproducibility_json")),
            "dataset_id": datasets[0]["id"] if datasets else None,
            "dataset_source_type": datasets[0]["source_type"] if datasets else None,
            "dataset": dataset_meta,
            "agent_statuses": agent_statuses,
            "agent_executions": [
                {
                    "agent_id": row["agent_id"],
                    "status": row["status"],
                    "revision_number": row["revision_number"],
                    "provider": row["provider"],
                    "model": row["model"],
                    "error_message": row["error_message"],
                    "latency_ms": row["latency_ms"],
                    "started_at": row["started_at"],
                    "completed_at": row["completed_at"],
                }
                for row in exec_rows_sorted
            ],
            "events": hydrated_events,
            "failure_records": failure_records,
            "recovery_attempts": recovery_attempts,
            "latest_critic_decision": latest_critic_decision,
            "critic_reviews_count": len(critic_rows),
            "failure_summary": failure_summary,
            "has_report": len(reports) > 0,
        }
    )


@router.post("/{session_id}/retry", status_code=202)
async def retry_session(request: Request, session_id: str) -> dict[str, Any]:
    """Safely retry a failed or interrupted session with recovery-aware orchestration."""
    db = request.app.state.db
    with _START_LOCK:
        session = db.get_session(session_id)
        if session is None:
            raise APIError(
                status_code=404,
                code="NOT_FOUND",
                message=f"Session '{session_id}' not found.",
            )
        allowed = {
            SessionStatus.FAILED.value,
            SessionStatus.INTERRUPTED.value,
            SessionStatus.WAITING_FOR_USER.value,
        }
        if session["status"] not in allowed:
            raise APIError(
                status_code=409,
                code="INVALID_STATE_TRANSITION",
                message=f"Session in status '{session['status']}' cannot be retried.",
            )
        db.update_session_status(session_id, SessionStatus.RETRYING)
        db.append_event(
            ExecutionEvent(
                session_id=session_id,
                event_type=EventType.RESEARCH_RESUMED,
                status="RETRYING",
                summary="Manual retry requested; resuming with recovery-aware execution.",
            )
        )

    worker = threading.Thread(
        target=_execute_session_background,
        args=(request.app, session_id),
        daemon=True,
    )
    worker.start()
    return {"session_id": session_id, "status": SessionStatus.RETRYING.value}


@router.get("/{session_id}/diagnostics")
async def get_session_diagnostics(request: Request, session_id: str) -> dict[str, Any]:
    """Return sanitized diagnostic metadata suitable for UI inspection and export."""
    db = request.app.state.db
    session = db.get_session(session_id)
    if session is None:
        raise APIError(
            status_code=404,
            code="NOT_FOUND",
            message=f"Session '{session_id}' not found.",
        )
    datasets = db.get_session_datasets(session_id)
    failure_rows = db.get_session_child_rows(session_id, "failure_records")
    recovery_rows = db.get_session_child_rows(session_id, "recovery_attempts")
    exec_rows = db.get_session_child_rows(session_id, "agent_executions")
    return sanitize_json_numbers(
        {
            "session_id": session_id,
            "status": session["status"],
            "research_question": session["research_question"],
            "domain": session["domain"],
            "revision_count": session["revision_count"],
            "max_revisions": session["max_revisions"],
            "datasets": [
                {
                    "filename": d["filename"],
                    "row_count": d["row_count"],
                    "col_count": d["col_count"],
                    "sha256_hash": d["sha256_hash"],
                    "profile": _parse_json_field(d.get("profile_json"), {}),
                    "preprocessing": _parse_json_field(d.get("preprocessing_json"), []),
                }
                for d in datasets
            ],
            "agent_executions": [
                {
                    "agent_id": r["agent_id"],
                    "status": r["status"],
                    "revision_number": r["revision_number"],
                    "provider": r["provider"],
                    "model": r["model"],
                    "error_message": r["error_message"],
                    "latency_ms": r["latency_ms"],
                }
                for r in exec_rows
            ],
            "failure_records": failure_rows,
            "recovery_attempts": recovery_rows,
        }
    )


@router.delete("/{session_id}")
async def delete_session(request: Request, session_id: str) -> dict[str, Any]:
    db = request.app.state.db
    deleted = db.delete_session(session_id)
    if not deleted:
        raise APIError(
            status_code=404,
            code="NOT_FOUND",
            message=f"Session '{session_id}' not found.",
        )
    return {"session_id": session_id, "deleted": True}


@router.get("/{session_id}/outputs/{agent_id}")
async def get_agent_output(request: Request, session_id: str, agent_id: str) -> dict[str, Any]:
    db = request.app.state.db
    session = db.get_session(session_id)
    if session is None:
        raise APIError(status_code=404, code="NOT_FOUND", message=f"Session '{session_id}' not found.")

    valid_ids = {a.value for a in AgentId}
    if agent_id not in valid_ids:
        raise APIError(
            status_code=400,
            code="INVALID_AGENT_ID",
            message=f"Unknown agent_id '{agent_id}'.",
        )

    exec_rows = [
        r for r in db.get_session_child_rows(session_id, "agent_executions") if r["agent_id"] == agent_id
    ]
    latest_status = exec_rows[-1]["status"] if exec_rows else "PENDING"

    revisions: list[dict[str, Any]] = []
    if agent_id == AgentId.RESEARCH_LEAD.value:
        plan = _parse_json_field(session.get("research_plan_json"))
        if plan:
            revisions = [plan]
    elif agent_id == AgentId.LITERATURE.value:
        revisions = db.get_session_child_rows(session_id, "literature_references")
    elif agent_id == AgentId.DATA.value:
        revisions = [
            {
                "id": d["id"],
                "filename": d["filename"],
                "source_type": d["source_type"],
                "sha256_hash": d["sha256_hash"],
                "profile": _parse_json_field(d.get("profile_json")),
                "preprocessing": _parse_json_field(d.get("preprocessing_json"), []),
            }
            for d in db.get_session_datasets(session_id)
        ]
    elif agent_id == AgentId.HYPOTHESIS.value:
        revisions = db.get_session_child_rows(session_id, "hypotheses")
    elif agent_id == AgentId.EXPERIMENT.value:
        revisions = [
            _parse_json_field(r.get("results_json"), {})
            for r in db.get_session_child_rows(session_id, "statistical_experiments")
        ]
    elif agent_id == AgentId.CRITIC.value:
        revisions = db.get_session_child_rows(session_id, "critic_reviews")
    elif agent_id == AgentId.REPORT.value:
        revisions = db.get_session_child_rows(session_id, "research_reports")

    return sanitize_json_numbers(
        {
            "agent_id": agent_id,
            "status": latest_status,
            "revisions": revisions,
        }
    )


@router.get("/{session_id}/statistics")
async def get_session_statistics(request: Request, session_id: str) -> dict[str, Any]:
    db = request.app.state.db
    if db.get_session(session_id) is None:
        raise APIError(status_code=404, code="NOT_FOUND", message=f"Session '{session_id}' not found.")

    rows = db.get_session_child_rows(session_id, "statistical_experiments")
    experiments = [_parse_json_field(r.get("results_json"), {}) for r in rows]
    chart_data: dict[str, Any] = {}
    for row in rows:
        for series in _parse_json_field(row.get("chart_data_json"), []):
            if isinstance(series, dict) and "chart_id" in series:
                chart_data[series["chart_id"]] = series

    return sanitize_json_numbers(
        {
            "session_id": session_id,
            "experiments": experiments,
            "chart_data": chart_data,
        }
    )


@router.get("/{session_id}/report")
async def get_session_report(request: Request, session_id: str) -> dict[str, Any]:
    db = request.app.state.db
    if db.get_session(session_id) is None:
        raise APIError(status_code=404, code="NOT_FOUND", message=f"Session '{session_id}' not found.")

    reports = db.get_session_child_rows(session_id, "research_reports")
    if not reports:
        raise APIError(status_code=404, code="NOT_FOUND", message="Report has not been generated yet.")

    report = reports[-1]
    markdown_text = ""
    if report.get("markdown_path") and Path(report["markdown_path"]).is_file():
        markdown_text = Path(report["markdown_path"]).read_text(encoding="utf-8")

    return sanitize_json_numbers(
        {
            "report_id": report["id"],
            "session_id": session_id,
            "title": report["title"],
            "is_limited": bool(report["is_limited"]),
            "markdown": markdown_text,
            "sections": _parse_json_field(report.get("structured_sections_json"), []),
            "citations_used": _parse_json_field(report.get("citations_used_json"), []),
            "created_at": report["created_at"],
        }
    )


@router.get("/{session_id}/report/export")
async def export_session_report(
    request: Request,
    session_id: str,
    format: str = Query(default="md"),
) -> PlainTextResponse:
    if format != "md":
        raise APIError(
            status_code=400,
            code="UNSUPPORTED_FORMAT",
            message="Only 'md' export format is currently supported.",
        )

    db = request.app.state.db
    if db.get_session(session_id) is None:
        raise APIError(status_code=404, code="NOT_FOUND", message=f"Session '{session_id}' not found.")

    reports = db.get_session_child_rows(session_id, "research_reports")
    if not reports or not reports[-1].get("markdown_path"):
        raise APIError(status_code=404, code="NOT_FOUND", message="Report file not found.")

    report_path = Path(reports[-1]["markdown_path"])
    if not report_path.is_file():
        raise APIError(status_code=404, code="NOT_FOUND", message="Report file missing on disk.")

    markdown = report_path.read_text(encoding="utf-8")
    return PlainTextResponse(
        content=markdown,
        media_type="text/markdown; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="research_report_{session_id}.md"'
        },
    )
