"""Lightweight deterministic Recovery Controller for the 7-agent workflow.

NOT an eighth LLM agent. Classifies failures into canonical `ErrorCategory`
values, enforces bounded retry/recovery budgets, prevents retrying identical
unchanged failing inputs, and selects the next recovery route.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from typing import Any

from app.schemas import (
    AgentId,
    ErrorCategory,
    FailureRecord,
    ResearchState,
    SeverityLevel,
)


@dataclass
class RecoveryDecision:
    """Deterministic routing decision returned by `decide_recovery`."""

    action: str  # reactivate_data | revise_hypothesis | retry_experiment | partial_to_critic | diagnostic_report | wait_for_user | halt
    target_agent: AgentId | None
    reason: str
    fingerprint: str
    exhausted: bool = False


def make_failure_fingerprint(
    *,
    agent_id: AgentId | None,
    category: ErrorCategory,
    error_code: str,
    dataset_sha256: str | None = None,
    dataset_version: int | None = None,
    revision_count: int = 0,
    affected_method: str | None = None,
) -> str:
    """Stable hash of failure conditions to prevent retrying unchanged invalid inputs."""
    payload = {
        "agent": agent_id.value if agent_id else None,
        "category": category.value,
        "code": error_code,
        "sha256": dataset_sha256,
        "dataset_version": dataset_version,
        "revision": revision_count,
        "method": affected_method,
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()[:16]


def classify_exception(
    *,
    session_id: str,
    agent_id: AgentId | None,
    operation_id: str,
    error_code: str,
    message: str,
    exception_type: str | None = None,
    affected_method: str | None = None,
    affected_columns: list[str] | None = None,
    expected_input: str | None = None,
    actual_input: str | None = None,
    attempt_number: int = 1,
) -> FailureRecord:
    """Classify an error into a structured FailureRecord deterministically."""
    lower = f"{error_code} {message}".lower()

    if "429" in lower or "rate limit" in lower or "quota" in lower:
        cat = ErrorCategory.PROVIDER_RATE_LIMIT
        retryable = True
        rec_action = "retry_operation"
        root = "LLM provider rate limit or quota temporarily exceeded."
        deps = []
    elif "timeout" in lower or "timed out" in lower:
        cat = ErrorCategory.PROVIDER_TIMEOUT
        retryable = True
        rec_action = "retry_operation"
        root = "Upstream service request timed out."
        deps = []
    elif "401" in lower or "403" in lower or "authentication" in lower or "api key" in lower:
        cat = ErrorCategory.PROVIDER_AUTHENTICATION_ERROR
        retryable = False
        rec_action = "wait_for_user"
        root = "Provider authentication or API key configuration failed."
        deps = []
    elif "provider" in lower and ("unavailable" in lower or "503" in lower or "502" in lower):
        cat = ErrorCategory.PROVIDER_UNAVAILABLE
        retryable = True
        rec_action = "retry_operation"
        root = "LLM provider temporarily unavailable."
        deps = []
    elif "decimal_comma" in lower or "decimal comma" in lower or "decimal-comma" in lower:
        cat = ErrorCategory.INVALID_NUMERIC_TYPE
        retryable = True
        rec_action = "reactivate_data"
        root = "CSV numeric column remained unparsed string due to European decimal commas."
        deps = [AgentId.DATA.value]
    elif "sentinel" in lower or "-200" in lower:
        cat = ErrorCategory.MISSING_VALUES_UNHANDLED
        retryable = True
        rec_action = "reactivate_data"
        root = "Dataset contains unhandled sentinel missing-value codes."
        deps = [AgentId.DATA.value]
    elif "column" in lower and ("not found" in lower or "missing" in lower):
        cat = ErrorCategory.COLUMN_NOT_FOUND
        retryable = True
        rec_action = "revise_hypothesis"
        root = "Planned statistical variable does not exist in dataset schema."
        deps = [AgentId.DATA.value, AgentId.HYPOTHESIS.value]
    elif "non_numeric" in lower or "invalid numeric" in lower:
        cat = ErrorCategory.INVALID_NUMERIC_TYPE
        retryable = True
        rec_action = "reactivate_data"
        root = "One or more columns required by the analysis are not numeric."
        deps = [AgentId.DATA.value, AgentId.HYPOTHESIS.value]
    elif "constant" in lower:
        cat = ErrorCategory.CONSTANT_VARIABLE
        retryable = True
        rec_action = "revise_hypothesis"
        root = "Selected variable has zero variance after missing-value filtering."
        deps = [AgentId.HYPOTHESIS.value]
    elif "insufficient" in lower or "n=0" in lower:
        cat = ErrorCategory.INSUFFICIENT_SAMPLE_SIZE
        retryable = True
        rec_action = "reactivate_data" if "n=0" in lower else "diagnostic_report"
        root = "Too few complete numeric observations for the planned statistical method."
        deps = [AgentId.DATA.value, AgentId.HYPOTHESIS.value]
    elif "unsupported" in lower or "allowlisted" in lower:
        cat = ErrorCategory.UNSUPPORTED_STATISTICAL_METHOD
        retryable = True
        rec_action = "revise_hypothesis"
        root = "Planned statistical method is not supported by the allowlisted registry."
        deps = [AgentId.HYPOTHESIS.value]
    elif "singular" in lower or "linalg" in lower:
        cat = ErrorCategory.SINGULAR_MATRIX
        retryable = True
        rec_action = "revise_hypothesis"
        root = "Regression design matrix is singular or rank-deficient."
        deps = [AgentId.HYPOTHESIS.value]
    elif "parse" in lower or "malformed csv" in lower or "invalid_dataset" in lower:
        cat = ErrorCategory.DATASET_PARSE_ERROR
        retryable = False
        rec_action = "wait_for_user"
        root = "Input CSV dataset could not be parsed cleanly."
        deps = [AgentId.DATA.value]
    else:
        cat = ErrorCategory.INTERNAL_EXECUTION_ERROR
        retryable = False
        rec_action = "diagnostic_report"
        root = message
        deps = []

    return FailureRecord(
        session_id=session_id,
        agent_id=agent_id,
        operation_id=operation_id,
        category=cat,
        error_code=error_code,
        exception_type=exception_type,
        message=message,
        root_cause=root,
        affected_method=affected_method,
        affected_columns=affected_columns or [],
        expected_input=expected_input,
        actual_input=actual_input,
        retryable=retryable,
        severity=SeverityLevel.ERROR if retryable else SeverityLevel.CRITICAL,
        attempt_number=attempt_number,
        recommended_action=rec_action,
        related_dependencies=deps,
    )


def decide_recovery(
    state: ResearchState,
    failure: FailureRecord,
    *,
    has_partial_results: bool = False,
) -> RecoveryDecision:
    """Select the next bounded, deterministic recovery route for a failure."""
    budget = state.recovery_budget
    ds_version = state.dataset_profile.dataset_version if state.dataset_profile else None
    ds_sha = state.dataset_profile.sha256_hash if state.dataset_profile else None
    fp = make_failure_fingerprint(
        agent_id=failure.agent_id,
        category=failure.category,
        error_code=failure.error_code,
        dataset_sha256=ds_sha,
        dataset_version=ds_version,
        revision_count=state.revision_count,
        affected_method=failure.affected_method,
    )

    if has_partial_results:
        return RecoveryDecision(
            action="partial_to_critic",
            target_agent=AgentId.CRITIC,
            reason=(
                "Partial statistical results succeeded; forwarding verified outputs "
                "plus failed-method diagnostics to Critic."
            ),
            fingerprint=fp,
        )

    agent_key = failure.agent_id.value if failure.agent_id else "workflow"
    agent_used = budget.agent_recoveries_used.get(agent_key, 0)
    prev_fp = budget.last_failure_fingerprints.get(agent_key)

    if budget.session_recovery_cycles_used >= budget.max_session_recovery_cycles:
        return RecoveryDecision(
            action="diagnostic_report",
            target_agent=AgentId.REPORT,
            reason=(
                f"Session recovery budget exhausted "
                f"({budget.session_recovery_cycles_used}/{budget.max_session_recovery_cycles})."
            ),
            fingerprint=fp,
            exhausted=True,
        )

    if agent_used >= budget.max_agent_recoveries:
        return RecoveryDecision(
            action="diagnostic_report",
            target_agent=AgentId.REPORT,
            reason=(
                f"Agent '{agent_key}' recovery budget exhausted "
                f"({agent_used}/{budget.max_agent_recoveries})."
            ),
            fingerprint=fp,
            exhausted=True,
        )

    # Prevent retrying identical unchanged deterministic inputs
    if prev_fp == fp and failure.category not in (
        ErrorCategory.PROVIDER_RATE_LIMIT,
        ErrorCategory.PROVIDER_TIMEOUT,
        ErrorCategory.PROVIDER_UNAVAILABLE,
    ):
        return RecoveryDecision(
            action="diagnostic_report",
            target_agent=AgentId.REPORT,
            reason=(
                "Repeated identical deterministic failure detected with unchanged inputs; "
                "halting retries to avoid loops."
            ),
            fingerprint=fp,
            exhausted=True,
        )

    if not failure.retryable:
        action = "wait_for_user" if failure.recommended_action == "wait_for_user" else "diagnostic_report"
        return RecoveryDecision(
            action=action,
            target_agent=None if action == "wait_for_user" else AgentId.REPORT,
            reason=f"Unrecoverable failure ({failure.category.value}): {failure.root_cause}",
            fingerprint=fp,
        )

    if failure.category in (
        ErrorCategory.INVALID_NUMERIC_TYPE,
        ErrorCategory.MISSING_VALUES_UNHANDLED,
    ) or (
        failure.category == ErrorCategory.INSUFFICIENT_SAMPLE_SIZE
        and failure.recommended_action == "reactivate_data"
    ):
        return RecoveryDecision(
            action="reactivate_data",
            target_agent=AgentId.DATA,
            reason=(
                f"Data-level root cause detected ({failure.category.value}); "
                "reactivating Data Agent without re-running Literature."
            ),
            fingerprint=fp,
        )

    if failure.category in (
        ErrorCategory.COLUMN_NOT_FOUND,
        ErrorCategory.UNSUPPORTED_STATISTICAL_METHOD,
        ErrorCategory.CONSTANT_VARIABLE,
        ErrorCategory.INVALID_METHOD_PARAMETERS,
        ErrorCategory.SINGULAR_MATRIX,
    ):
        return RecoveryDecision(
            action="revise_hypothesis",
            target_agent=AgentId.HYPOTHESIS,
            reason=(
                f"Analysis plan issue detected ({failure.category.value}); "
                "routing structured diagnostics back to Hypothesis Agent."
            ),
            fingerprint=fp,
        )

    if failure.category in (
        ErrorCategory.PROVIDER_RATE_LIMIT,
        ErrorCategory.PROVIDER_TIMEOUT,
        ErrorCategory.PROVIDER_UNAVAILABLE,
    ):
        return RecoveryDecision(
            action="retry_experiment" if failure.agent_id == AgentId.EXPERIMENT else "halt",
            target_agent=failure.agent_id,
            reason=f"Transient provider failure ({failure.category.value}); eligible for bounded retry.",
            fingerprint=fp,
        )

    return RecoveryDecision(
        action="diagnostic_report",
        target_agent=AgentId.REPORT,
        reason=f"No automatic recovery rule for {failure.category.value}.",
        fingerprint=fp,
    )
