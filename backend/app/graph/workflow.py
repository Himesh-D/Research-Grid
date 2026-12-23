"""Multi-agent research workflow orchestrator (ORCH-06).

Executes the canonical 7-agent graph defined in architecture.md Section 5:
    research_lead -> (literature || data) -> barrier sync -> hypothesis
                  -> experiment -> critic -> (report | bounded revision | limited_report | failed)

Design notes:
- Uses `concurrent.futures.ThreadPoolExecutor` for true parallel execution of
  `literature` and `data` with a deterministic barrier merge so no external
  orchestration package is required to run or test locally.
- Never mutates caller state in place.
- Emits ordered lifecycle events via an optional `event_callback(ExecutionEvent)`
  so FastAPI SSE (`SSE-01`) can persist and stream updates in real time.
- Calls an optional `checkpoint_callback(ResearchState)` after each stage so
  SQLite persistence (`DB-01`) can store atomic snapshots.
"""

from __future__ import annotations

from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import threading

from app.agents import (
    run_critic,
    run_data,
    run_experiment,
    run_hypothesis,
    run_literature,
    run_report,
    run_research_lead,
)
from app.schemas import (
    AgentId,
    AgentStatus,
    CriticDecision,
    ErrorRecord,
    EventType,
    ExecutionEvent,
    RecoveryAttempt,
    ResearchState,
    SessionStatus,
    utc_now_iso,
)
from app.services.literature import LiteratureClient
from app.services.llm import LLMProvider

from .recovery import classify_exception, decide_recovery
from .routing import (
    route_after_critic,
    route_after_parallel_sync,
    route_after_research_lead,
)

EventCallback = Callable[[ExecutionEvent], None]
CheckpointCallback = Callable[[ResearchState], None]


def _merge_parallel_results(
    base_state: ResearchState,
    lit_state: ResearchState,
    data_state: ResearchState,
) -> ResearchState:
    """Deterministically merge `literature` and `data` branch outputs onto `base_state`."""
    merged = base_state.model_copy(deep=True)

    # Literature branch fields
    merged.literature_findings = lit_state.literature_findings
    merged.verified_citations = lit_state.verified_citations
    merged.agent_statuses[AgentId.LITERATURE] = lit_state.agent_statuses[AgentId.LITERATURE]

    # Data branch fields
    merged.dataset_profile = data_state.dataset_profile
    merged.cleaned_dataset_ref = data_state.cleaned_dataset_ref
    merged.preprocessing_history.extend(data_state.preprocessing_history)
    merged.chart_ready_data.update(data_state.chart_ready_data)
    merged.agent_statuses[AgentId.DATA] = data_state.agent_statuses[AgentId.DATA]

    # Reproducibility updates from Data Agent
    merged.reproducibility.dataset_sha256 = data_state.reproducibility.dataset_sha256
    merged.reproducibility.column_names = list(data_state.reproducibility.column_names)
    merged.reproducibility.is_synthetic = data_state.reproducibility.is_synthetic

    # Append branch events, warnings, errors, and LLM metadata after base snapshot
    base_events = len(base_state.execution_history)
    base_warnings = len(base_state.warnings)
    base_errors = len(base_state.errors)
    base_llm = len(base_state.llm_metadata)

    merged.execution_history.extend(lit_state.execution_history[base_events:])
    merged.execution_history.extend(data_state.execution_history[base_events:])
    merged.warnings.extend(lit_state.warnings[base_warnings:])
    merged.warnings.extend(data_state.warnings[base_warnings:])
    merged.errors.extend(lit_state.errors[base_errors:])
    merged.errors.extend(data_state.errors[base_errors:])
    merged.llm_metadata.extend(lit_state.llm_metadata[base_llm:])
    merged.llm_metadata.extend(data_state.llm_metadata[base_llm:])

    merged.updated_at = utc_now_iso()
    return merged


def _emit_events(
    events: list[ExecutionEvent],
    event_callback: EventCallback | None,
) -> None:
    if event_callback is None:
        return
    for event in events:
        event_callback(event)


def _record_workflow_event(
    state: ResearchState,
    event_type: EventType,
    status: SessionStatus | AgentStatus,
    summary: str,
    *,
    agent_id: AgentId | None = None,
    payload: dict | None = None,
    event_callback: EventCallback | None = None,
) -> None:
    event = ExecutionEvent(
        session_id=state.session_id,
        agent_id=agent_id,
        event_type=event_type,
        status=status if isinstance(status, AgentStatus) else AgentStatus.COMPLETED,
        summary=summary,
        payload=payload or {},
    )
    state.execution_history.append(event)
    if event_callback is not None:
        event_callback(event)


class ResearchWorkflow:
    """Runnable 7-agent scientific research workflow orchestrator."""

    def __init__(
        self,
        *,
        llm_provider: LLMProvider,
        lit_client: LiteratureClient | None = None,
        verify_dois: bool = True,
        max_literature_results: int = 8,
    ) -> None:
        self._llm = llm_provider
        self._lit_client = lit_client
        self._verify_dois = verify_dois
        self._max_literature_results = max_literature_results

    def run(
        self,
        initial_state: ResearchState,
        *,
        cleaned_output_path: str | Path | None = None,
        report_output_dir: str | Path | None = None,
        event_callback: EventCallback | None = None,
        checkpoint_callback: CheckpointCallback | None = None,
    ) -> tuple[ResearchState, str]:
        """Execute the full workflow and return `(final_state, report_markdown)`."""
        state = initial_state.model_copy(deep=True)
        state.session_status = SessionStatus.RUNNING
        state.updated_at = utc_now_iso()

        _record_workflow_event(
            state,
            EventType.RESEARCH_STARTED,
            AgentStatus.RUNNING,
            f"Research workflow started for session {state.session_id}.",
            event_callback=event_callback,
        )
        if checkpoint_callback is not None:
            checkpoint_callback(state)

        # 1. Research Lead Agent
        prev_len = len(state.execution_history)
        state = run_research_lead(state, self._llm)
        _emit_events(state.execution_history[prev_len:], event_callback)
        if checkpoint_callback is not None:
            checkpoint_callback(state)

        rl_route = route_after_research_lead(state)
        if rl_route == "failed":
            return self._finalize_failure(
                state,
                "Workflow halted after Research Lead failure.",
                event_callback=event_callback,
                checkpoint_callback=checkpoint_callback,
            )
        if rl_route == "insufficient_data":
            state.session_status = SessionStatus.INSUFFICIENT_DATA
            return self._run_report_stage(
                state,
                report_output_dir=report_output_dir,
                is_limited=True,
                terminal_status=SessionStatus.INSUFFICIENT_DATA,
                event_callback=event_callback,
                checkpoint_callback=checkpoint_callback,
            )

        # 2. Parallel branch: Literature || Data + synchronization barrier
        branch_base = state.model_copy(deep=True)
        prev_len = len(state.execution_history)
        emit_lock = threading.Lock()

        def _run_branch_with_live_events(fn, branch_state, **kwargs):
            start_idx = len(branch_state.execution_history)
            if event_callback is not None:
                started_agent = (
                    AgentId.LITERATURE if fn is run_literature else AgentId.DATA
                )
                with emit_lock:
                    event_callback(
                        ExecutionEvent(
                            session_id=branch_state.session_id,
                            agent_id=started_agent,
                            event_type=EventType.AGENT_STARTED,
                            status=AgentStatus.RUNNING,
                            summary=f"{started_agent.value.capitalize()} Agent started (parallel branch).",
                            payload={"parallel": True},
                        )
                    )
            result_state = fn(branch_state, **kwargs)
            if event_callback is not None:
                new_events = result_state.execution_history[start_idx:]
                with emit_lock:
                    for ev in new_events:
                        # Skip duplicate start event if we already emitted one live
                        if ev.event_type == EventType.AGENT_STARTED:
                            continue
                        event_callback(ev)
            return result_state

        with ThreadPoolExecutor(max_workers=2) as executor:
            lit_future = executor.submit(
                _run_branch_with_live_events,
                run_literature,
                branch_base,
                lit_client=self._lit_client,
                max_results=self._max_literature_results,
                verify_dois=self._verify_dois,
            )
            data_future = executor.submit(
                _run_branch_with_live_events,
                run_data,
                branch_base,
                cleaned_output_path=cleaned_output_path,
            )
            lit_state = lit_future.result()
            data_state = data_future.result()

        state = _merge_parallel_results(branch_base, lit_state, data_state)
        if checkpoint_callback is not None:
            checkpoint_callback(state)

        sync_route = route_after_parallel_sync(state)
        if sync_route == "failed":
            return self._finalize_failure(
                state,
                "Workflow halted because Data Agent failed on the session dataset.",
                event_callback=event_callback,
                checkpoint_callback=checkpoint_callback,
            )

        # 3. Hypothesis -> Experiment -> Critic with bounded revision loop
        next_stage = "hypothesis"
        while True:
            if next_stage == "hypothesis":
                prev_len = len(state.execution_history)
                state = run_hypothesis(state, self._llm)
                _emit_events(state.execution_history[prev_len:], event_callback)
                if checkpoint_callback is not None:
                    checkpoint_callback(state)
                if state.agent_statuses.get(AgentId.HYPOTHESIS) == AgentStatus.FAILED:
                    return self._finalize_failure(
                        state,
                        "Workflow halted after Hypothesis Agent failure.",
                        event_callback=event_callback,
                        checkpoint_callback=checkpoint_callback,
                    )

            prev_len = len(state.execution_history)
            state = run_experiment(state)
            _emit_events(state.execution_history[prev_len:], event_callback)
            if checkpoint_callback is not None:
                checkpoint_callback(state)
            if state.agent_statuses.get(AgentId.EXPERIMENT) == AgentStatus.FAILED:
                latest_failure = state.failure_records[-1] if state.failure_records else None
                if latest_failure is None:
                    last_err = state.errors[-1] if state.errors else None
                    latest_failure = classify_exception(
                        session_id=state.session_id,
                        agent_id=AgentId.EXPERIMENT,
                        operation_id="experiment:run",
                        error_code=last_err.code if last_err else "EXPERIMENT_ALL_METHODS_FAILED",
                        message=last_err.message if last_err else "All planned statistical methods failed.",
                        attempt_number=state.recovery_budget.agent_recoveries_used.get("experiment", 0) + 1,
                    )
                    state.failure_records.append(latest_failure)

                state.session_status = SessionStatus.DIAGNOSING
                state.agent_statuses[AgentId.EXPERIMENT] = AgentStatus.DIAGNOSING
                _record_workflow_event(
                    state,
                    EventType.FAILURE_DETECTED,
                    AgentStatus.DIAGNOSING,
                    f"Experiment failure detected ({latest_failure.category.value}): {latest_failure.message}",
                    agent_id=AgentId.EXPERIMENT,
                    payload={
                        "failure_id": latest_failure.failure_id,
                        "category": latest_failure.category.value,
                        "error_code": latest_failure.error_code,
                        "affected_method": latest_failure.affected_method,
                        "affected_columns": latest_failure.affected_columns,
                    },
                    event_callback=event_callback,
                )
                decision = decide_recovery(state, latest_failure)
                _record_workflow_event(
                    state,
                    EventType.RECOVERY_ACTION_SELECTED,
                    AgentStatus.RECOVERING if not decision.exhausted else AgentStatus.FAILED,
                    f"Recovery action '{decision.action}': {decision.reason}",
                    agent_id=AgentId.EXPERIMENT,
                    payload={
                        "action": decision.action,
                        "target_agent": decision.target_agent.value if decision.target_agent else None,
                        "exhausted": decision.exhausted,
                    },
                    event_callback=event_callback,
                )

                if decision.action == "reactivate_data":
                    state.recovery_budget.session_recovery_cycles_used += 1
                    state.recovery_budget.agent_recoveries_used["experiment"] = (
                        state.recovery_budget.agent_recoveries_used.get("experiment", 0) + 1
                    )
                    state.recovery_budget.last_failure_fingerprints["experiment"] = decision.fingerprint
                    state.session_status = SessionStatus.RECOVERING
                    state.agent_statuses[AgentId.DATA] = AgentStatus.RECOVERING
                    attempt = RecoveryAttempt(
                        session_id=state.session_id,
                        failure_id=latest_failure.failure_id,
                        agent_id=AgentId.EXPERIMENT,
                        target_agent=AgentId.DATA,
                        action="reactivate_data",
                        reason=decision.reason,
                        attempt_number=state.recovery_budget.agent_recoveries_used["experiment"],
                    )
                    state.recovery_attempts.append(attempt)
                    _record_workflow_event(
                        state,
                        EventType.UPSTREAM_AGENT_REACTIVATED,
                        AgentStatus.RECOVERING,
                        "Reactivating Data Agent to repair dataset representation (Literature preserved).",
                        agent_id=AgentId.DATA,
                        payload={"attempt_id": attempt.attempt_id, "preserve_literature": True},
                        event_callback=event_callback,
                    )
                    if checkpoint_callback is not None:
                        checkpoint_callback(state)

                    prev_data_len = len(state.execution_history)
                    state = run_data(state, cleaned_output_path=cleaned_output_path)
                    _emit_events(state.execution_history[prev_data_len:], event_callback)
                    if state.agent_statuses.get(AgentId.DATA) == AgentStatus.COMPLETED:
                        attempt.outcome = "DATA_REVALIDATED"
                        _record_workflow_event(
                            state,
                            EventType.DATASET_REVALIDATED,
                            AgentStatus.COMPLETED,
                            (
                                f"Dataset revalidated v{state.dataset_profile.dataset_version} "
                                f"({state.dataset_profile.row_count}×{state.dataset_profile.col_count})."
                                if state.dataset_profile
                                else "Dataset revalidated."
                            ),
                            agent_id=AgentId.DATA,
                            event_callback=event_callback,
                        )
                        state.session_status = SessionStatus.RETRYING
                        state.agent_statuses[AgentId.EXPERIMENT] = AgentStatus.RETRYING
                        _record_workflow_event(
                            state,
                            EventType.RETRY_STARTED,
                            AgentStatus.RETRYING,
                            "Retrying Experiment Agent with revalidated dataset.",
                            agent_id=AgentId.EXPERIMENT,
                            payload={"attempt_number": attempt.attempt_number},
                            event_callback=event_callback,
                        )
                        next_stage = "experiment"
                        if checkpoint_callback is not None:
                            checkpoint_callback(state)
                        continue
                    attempt.outcome = "FAILED"
                    latest_failure.recovery_outcome = "DATA_REACTIVATION_FAILED"

                elif decision.action == "revise_hypothesis":
                    state.recovery_budget.session_recovery_cycles_used += 1
                    state.recovery_budget.agent_recoveries_used["experiment"] = (
                        state.recovery_budget.agent_recoveries_used.get("experiment", 0) + 1
                    )
                    state.recovery_budget.last_failure_fingerprints["experiment"] = decision.fingerprint
                    state.session_status = SessionStatus.RECOVERING
                    state.agent_statuses[AgentId.HYPOTHESIS] = AgentStatus.REVISION_REQUIRED
                    attempt = RecoveryAttempt(
                        session_id=state.session_id,
                        failure_id=latest_failure.failure_id,
                        agent_id=AgentId.EXPERIMENT,
                        target_agent=AgentId.HYPOTHESIS,
                        action="revise_hypothesis",
                        reason=decision.reason,
                        attempt_number=state.recovery_budget.agent_recoveries_used["experiment"],
                    )
                    state.recovery_attempts.append(attempt)
                    _record_workflow_event(
                        state,
                        EventType.HYPOTHESIS_REVISION_REQUESTED,
                        AgentStatus.REVISION_REQUIRED,
                        "Routing structured experiment failure diagnostics to Hypothesis Agent.",
                        agent_id=AgentId.HYPOTHESIS,
                        payload={"attempt_id": attempt.attempt_id, "category": latest_failure.category.value},
                        event_callback=event_callback,
                    )
                    if checkpoint_callback is not None:
                        checkpoint_callback(state)
                    next_stage = "hypothesis"
                    continue

                if decision.exhausted:
                    _record_workflow_event(
                        state,
                        EventType.RECOVERY_EXHAUSTED,
                        AgentStatus.FAILED,
                        decision.reason,
                        agent_id=AgentId.EXPERIMENT,
                        event_callback=event_callback,
                    )

                latest_failure.recovery_outcome = "FAILED"
                state.agent_statuses[AgentId.EXPERIMENT] = AgentStatus.FAILED
                return self._finalize_failure(
                    state,
                    f"Workflow halted after Experiment Agent failure. {decision.reason}",
                    event_callback=event_callback,
                    checkpoint_callback=checkpoint_callback,
                )

            prev_len = len(state.execution_history)
            state = run_critic(state, self._llm)
            _emit_events(state.execution_history[prev_len:], event_callback)
            if checkpoint_callback is not None:
                checkpoint_callback(state)

            critic_route = route_after_critic(state)
            if critic_route == "report":
                return self._run_report_stage(
                    state,
                    report_output_dir=report_output_dir,
                    is_limited=False,
                    terminal_status=SessionStatus.COMPLETED,
                    event_callback=event_callback,
                    checkpoint_callback=checkpoint_callback,
                )
            if critic_route == "limited_report":
                terminal = (
                    SessionStatus.INSUFFICIENT_DATA
                    if state.critic_decision == CriticDecision.INSUFFICIENT_DATA
                    else SessionStatus.COMPLETED_WITH_LIMITATIONS
                )
                return self._run_report_stage(
                    state,
                    report_output_dir=report_output_dir,
                    is_limited=True,
                    terminal_status=terminal,
                    event_callback=event_callback,
                    checkpoint_callback=checkpoint_callback,
                )
            if critic_route == "revise_hypothesis":
                state.revision_count += 1
                state.agent_statuses[AgentId.HYPOTHESIS] = AgentStatus.REVISION_REQUIRED
                _record_workflow_event(
                    state,
                    EventType.REVISION_REQUESTED,
                    AgentStatus.REVISION_REQUIRED,
                    f"Critic requested hypothesis revision (revision {state.revision_count}/{state.max_revisions}).",
                    agent_id=AgentId.HYPOTHESIS,
                    payload={"revision_count": state.revision_count, "target": "hypothesis"},
                    event_callback=event_callback,
                )
                next_stage = "hypothesis"
                continue
            if critic_route == "revise_experiment":
                state.revision_count += 1
                state.agent_statuses[AgentId.EXPERIMENT] = AgentStatus.REVISION_REQUIRED
                _record_workflow_event(
                    state,
                    EventType.REVISION_REQUESTED,
                    AgentStatus.REVISION_REQUIRED,
                    f"Critic requested experiment revision (revision {state.revision_count}/{state.max_revisions}).",
                    agent_id=AgentId.EXPERIMENT,
                    payload={"revision_count": state.revision_count, "target": "experiment"},
                    event_callback=event_callback,
                )
                next_stage = "experiment"
                continue

            return self._finalize_failure(
                state,
                f"Workflow halted after Critic decision '{state.critic_decision}'.",
                event_callback=event_callback,
                checkpoint_callback=checkpoint_callback,
            )

    def _run_report_stage(
        self,
        state: ResearchState,
        *,
        report_output_dir: str | Path | None,
        is_limited: bool,
        terminal_status: SessionStatus,
        event_callback: EventCallback | None,
        checkpoint_callback: CheckpointCallback | None,
    ) -> tuple[ResearchState, str]:
        prev_len = len(state.execution_history)
        state, markdown = run_report(
            state,
            output_dir=report_output_dir,
            is_limited=is_limited,
        )
        _emit_events(state.execution_history[prev_len:], event_callback)

        if state.agent_statuses.get(AgentId.REPORT) == AgentStatus.FAILED:
            return self._finalize_failure(
                state,
                "Workflow halted because Report Agent validation failed.",
                event_callback=event_callback,
                checkpoint_callback=checkpoint_callback,
            )

        state.session_status = terminal_status
        state.updated_at = utc_now_iso()
        _record_workflow_event(
            state,
            EventType.RESEARCH_COMPLETED,
            AgentStatus.COMPLETED,
            f"Research workflow finished with status '{terminal_status.value}'.",
            payload={
                "session_status": terminal_status.value,
                "revision_count": state.revision_count,
                "is_limited": is_limited,
            },
            event_callback=event_callback,
        )
        if checkpoint_callback is not None:
            checkpoint_callback(state)
        return state, markdown

    def _finalize_failure(
        self,
        state: ResearchState,
        summary: str,
        *,
        event_callback: EventCallback | None,
        checkpoint_callback: CheckpointCallback | None,
    ) -> tuple[ResearchState, str]:
        state.session_status = SessionStatus.FAILED
        state.updated_at = utc_now_iso()
        # Mark unexecuted downstream agents SKIPPED so they never appear stuck waiting.
        for agent_id, status in list(state.agent_statuses.items()):
            if status == AgentStatus.PENDING:
                state.agent_statuses[agent_id] = AgentStatus.SKIPPED
        if not state.errors:
            state.errors.append(
                ErrorRecord(
                    agent_id=None,
                    code="WORKFLOW_FAILED",
                    message=summary,
                    recoverable=False,
                )
            )
        _record_workflow_event(
            state,
            EventType.RESEARCH_FAILED,
            AgentStatus.FAILED,
            summary,
            payload={"session_status": SessionStatus.FAILED.value},
            event_callback=event_callback,
        )
        if checkpoint_callback is not None:
            checkpoint_callback(state)
        return state, ""
