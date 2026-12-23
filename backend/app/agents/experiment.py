"""Experiment Agent (STAT-05) — originally assigned to Member 2 (Chandu).

Deterministic Python-only execution of allowlisted statistical methods from
`backend/app/services/statistics/registry.py`. Zero LLM code execution.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pandas as pd

from app.graph.recovery import classify_exception
from app.schemas import (
    AgentId,
    AgentStatus,
    AssumptionCheck,
    ChartSeries,
    ConfidenceInterval,
    ErrorRecord,
    EventType,
    ExecutionEvent,
    ExperimentResult,
    FailureRecord,
    RegressionMetrics,
    ReproducibilityMeta,
    ResearchState,
    SeverityLevel,
    StatisticalMethodId,
    StatisticalTestResult,
    WarningRecord,
    utc_now_iso,
)
from app.services.statistics import (
    MethodExecutionError,
    execute_statistical_method,
    get_library_versions,
)
from app.services.statistics.preflight import validate_method_preflight

AGENT_ID = AgentId.EXPERIMENT


def _build_method_params(
    method_id: StatisticalMethodId,
    *,
    independent_vars: list[str],
    dependent_var: str | None,
    alpha: float,
    alternative: str = "two-sided",
) -> dict[str, Any]:
    if method_id == StatisticalMethodId.DESCRIPTIVE_STATS:
        cols = [c for c in [*independent_vars, dependent_var] if c]
        return {"variables": cols or None, "alpha": alpha}
    if method_id in (
        StatisticalMethodId.PEARSON_CORRELATION,
        StatisticalMethodId.SPEARMAN_CORRELATION,
    ):
        if not independent_vars or not dependent_var:
            raise MethodExecutionError(f"{method_id.value} requires 1 independent_var and dependent_var.")
        return {
            "x": independent_vars[0],
            "y": dependent_var,
            "alpha": alpha,
            "alternative": alternative,
        }
    if method_id in (
        StatisticalMethodId.OLS_REGRESSION,
        StatisticalMethodId.SIMPLE_LINEAR_REGRESSION,
        StatisticalMethodId.MULTIPLE_LINEAR_REGRESSION,
    ):
        if not independent_vars or not dependent_var:
            raise MethodExecutionError(f"{method_id.value} requires independent_vars and dependent_var.")
        return {"x": independent_vars, "y": dependent_var, "alpha": alpha}
    if method_id in (
        StatisticalMethodId.INDEPENDENT_T_TEST,
        StatisticalMethodId.ONE_WAY_ANOVA,
        StatisticalMethodId.WELCH_ANOVA,
        StatisticalMethodId.KRUSKAL_WALLIS,
    ):
        if not independent_vars or not dependent_var:
            raise MethodExecutionError(f"{method_id.value} requires grouping variable and dependent_var.")
        return {"group": independent_vars[0], "value": dependent_var, "alpha": alpha}
    raise MethodExecutionError(f"Unsupported method_id: {method_id}")


def run_experiment(state: ResearchState) -> ResearchState:
    """Execute allowlisted statistical tests for the latest HypothesisSpec."""
    updated = state.model_copy(deep=True)
    updated.agent_statuses[AGENT_ID] = AgentStatus.RUNNING
    updated.updated_at = utc_now_iso()
    updated.execution_history.append(
        ExecutionEvent(
            session_id=updated.session_id,
            agent_id=AGENT_ID,
            event_type=EventType.AGENT_STARTED,
            status=AgentStatus.RUNNING,
            summary=f"Experiment Agent started (revision {updated.revision_count}).",
        )
    )

    dataset_path = updated.cleaned_dataset_ref or updated.dataset_ref
    latest_hyp = updated.hypotheses[-1] if updated.hypotheses else None

    if not dataset_path or not Path(dataset_path).exists():
        msg = "Cleaned or raw dataset file not found for statistical execution."
        updated.agent_statuses[AGENT_ID] = AgentStatus.FAILED
        updated.errors.append(
            ErrorRecord(agent_id=AGENT_ID, code="DATASET_FILE_NOT_FOUND", message=msg)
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

    if latest_hyp is None or not latest_hyp.is_testable:
        msg = (
            latest_hyp.untestable_reason
            if (latest_hyp and latest_hyp.untestable_reason)
            else "No testable HypothesisSpec available."
        )
        updated.agent_statuses[AGENT_ID] = AgentStatus.SKIPPED
        updated.warnings.append(
            WarningRecord(
                agent_id=AGENT_ID,
                code="EXPERIMENT_SKIPPED_UNTESTABLE",
                message=msg,
                severity=SeverityLevel.WARNING,
            )
        )
        updated.updated_at = utc_now_iso()
        updated.execution_history.append(
            ExecutionEvent(
                session_id=updated.session_id,
                agent_id=AGENT_ID,
                event_type=EventType.AGENT_COMPLETED,
                status=AgentStatus.SKIPPED,
                summary=f"Experiment skipped: {msg}",
            )
        )
        return updated

    df = pd.read_csv(dataset_path)
    methods = list(latest_hyp.method_plan.methods) or [StatisticalMethodId.DESCRIPTIVE_STATS]
    alternative = getattr(latest_hyp, "alternative", None) or getattr(
        latest_hyp.method_plan, "alternative", "two-sided"
    )
    revision_adjustments: list[str] = []

    # Respond meaningfully to prior Critic feedback on bounded revisions
    if updated.revision_count > 0 and updated.critic_feedback:
        latest_critic = updated.critic_feedback[-1]
        issue_text = " ".join(
            f"{i.code} {i.description} {i.suggested_fix or ''}" for i in latest_critic.issues
        ).lower()
        instr_text = (latest_critic.revision_instructions or "").lower()
        combined = f"{issue_text} {instr_text}"

        if (
            ("confounder" in combined or "regression" in combined or "adjusted" in combined)
            and latest_hyp.confounders
            and latest_hyp.dependent_var
            and StatisticalMethodId.MULTIPLE_LINEAR_REGRESSION not in methods
        ):
            valid_confounders = [
                c for c in latest_hyp.confounders if c in df.columns and c not in latest_hyp.independent_vars
            ]
            if valid_confounders:
                methods.append(StatisticalMethodId.MULTIPLE_LINEAR_REGRESSION)
                revision_adjustments.append(
                    f"Added adjusted multiple_linear_regression controlling for: {', '.join(valid_confounders)}."
                )

        if StatisticalMethodId.DESCRIPTIVE_STATS not in methods:
            methods.append(StatisticalMethodId.DESCRIPTIVE_STATS)
            revision_adjustments.append("Added descriptive_stats summary.")

    tests: list[StatisticalTestResult] = []
    assumptions: list[AssumptionCheck] = []
    reg_metrics: RegressionMetrics | None = None
    effect_sizes: dict[str, float | None] = {}
    conf_intervals: dict[str, ConfidenceInterval] = {}
    warnings: list[WarningRecord] = []
    method_failures: list[FailureRecord] = []

    for method_id in methods:
        indep = list(latest_hyp.independent_vars)
        if method_id == StatisticalMethodId.MULTIPLE_LINEAR_REGRESSION and latest_hyp.confounders:
            for conf in latest_hyp.confounders:
                if conf in df.columns and conf not in indep:
                    indep.append(conf)
        try:
            params = _build_method_params(
                method_id,
                independent_vars=indep,
                dependent_var=latest_hyp.dependent_var,
                alpha=latest_hyp.alpha,
                alternative=alternative,
            )
        except MethodExecutionError as exc:
            fail_rec = classify_exception(
                session_id=updated.session_id,
                agent_id=AGENT_ID,
                operation_id=f"params:{method_id.value}",
                error_code="INVALID_METHOD_PARAMETERS",
                message=str(exc),
                exception_type=type(exc).__name__,
                affected_method=method_id.value,
                affected_columns=[c for c in [*indep, latest_hyp.dependent_var] if c],
                attempt_number=updated.revision_count + 1,
            )
            method_failures.append(fail_rec)
            warnings.append(
                WarningRecord(
                    agent_id=AGENT_ID,
                    code="STATISTICAL_METHOD_FAILED",
                    message=f"{method_id.value}: {exc}",
                    severity=SeverityLevel.WARNING,
                )
            )
            updated.execution_history.append(
                ExecutionEvent(
                    session_id=updated.session_id,
                    agent_id=AGENT_ID,
                    event_type=EventType.METHOD_VALIDATION_FAILED,
                    status=AgentStatus.DIAGNOSING,
                    summary=f"{method_id.value} parameter validation failed: {exc}",
                    payload={
                        "method_id": method_id.value,
                        "category": fail_rec.category.value,
                        "error_code": fail_rec.error_code,
                        "exception_type": type(exc).__name__,
                        "affected_columns": fail_rec.affected_columns,
                    },
                )
            )
            continue

        # Deterministic preflight check before running statistical library calls
        preflight = validate_method_preflight(method_id, df, params)
        if not preflight.valid:
            first_issue = preflight.issues[0]
            fail_rec = classify_exception(
                session_id=updated.session_id,
                agent_id=AGENT_ID,
                operation_id=f"preflight:{method_id.value}",
                error_code=first_issue.error_code,
                message=first_issue.message,
                exception_type="PreflightValidationError",
                affected_method=method_id.value,
                affected_columns=first_issue.affected_columns,
                expected_input=first_issue.expected_input,
                actual_input=first_issue.actual_input,
                attempt_number=updated.revision_count + 1,
            )
            # Preserve exact preflight root cause/category
            fail_rec.category = first_issue.category
            fail_rec.root_cause = first_issue.root_cause
            method_failures.append(fail_rec)
            warnings.append(
                WarningRecord(
                    agent_id=AGENT_ID,
                    code=first_issue.error_code,
                    message=f"{method_id.value}: {first_issue.message}",
                    severity=SeverityLevel.WARNING,
                    details={
                        "method_id": method_id.value,
                        "affected_columns": first_issue.affected_columns,
                        "expected_input": first_issue.expected_input,
                        "actual_input": first_issue.actual_input,
                    },
                )
            )
            updated.execution_history.append(
                ExecutionEvent(
                    session_id=updated.session_id,
                    agent_id=AGENT_ID,
                    event_type=EventType.METHOD_VALIDATION_FAILED,
                    status=AgentStatus.DIAGNOSING,
                    summary=f"{method_id.value} preflight failed: {first_issue.message}",
                    payload={
                        "method_id": method_id.value,
                        "category": fail_rec.category.value,
                        "error_code": fail_rec.error_code,
                        "root_cause": fail_rec.root_cause,
                        "affected_columns": fail_rec.affected_columns,
                        "expected_input": fail_rec.expected_input,
                        "actual_input": fail_rec.actual_input,
                    },
                )
            )
            continue

        try:
            test_res, method_assumptions, method_reg = execute_statistical_method(
                method_id, df, params
            )
            tests.append(test_res)
            assumptions.extend(method_assumptions)
            if method_reg is not None:
                reg_metrics = method_reg
            if test_res.effect_size_name:
                effect_sizes[f"{method_id.value}:{test_res.effect_size_name}"] = (
                    test_res.effect_size_value
                )
            if test_res.confidence_interval is not None:
                conf_intervals[method_id.value] = test_res.confidence_interval
        except Exception as exc:
            fail_rec = classify_exception(
                session_id=updated.session_id,
                agent_id=AGENT_ID,
                operation_id=f"execute:{method_id.value}",
                error_code="STATISTICAL_METHOD_FAILED",
                message=str(exc),
                exception_type=type(exc).__name__,
                affected_method=method_id.value,
                affected_columns=[c for c in [*indep, latest_hyp.dependent_var] if c],
                attempt_number=updated.revision_count + 1,
            )
            method_failures.append(fail_rec)
            warnings.append(
                WarningRecord(
                    agent_id=AGENT_ID,
                    code="STATISTICAL_METHOD_FAILED",
                    message=f"{method_id.value} ({type(exc).__name__}): {exc}",
                    severity=SeverityLevel.WARNING,
                )
            )
            updated.execution_history.append(
                ExecutionEvent(
                    session_id=updated.session_id,
                    agent_id=AGENT_ID,
                    event_type=EventType.METHOD_EXECUTION_FAILED,
                    status=AgentStatus.DIAGNOSING,
                    summary=f"{method_id.value} failed ({type(exc).__name__}): {exc}",
                    payload={
                        "method_id": method_id.value,
                        "category": fail_rec.category.value,
                        "error_code": fail_rec.error_code,
                        "exception_type": type(exc).__name__,
                        "affected_columns": fail_rec.affected_columns,
                    },
                )
            )

    if method_failures:
        updated.failure_records.extend(method_failures)

    if not tests:
        detail_lines = "; ".join(
            f"{f.affected_method}: {f.error_code} — {f.message}" for f in method_failures
        )
        msg = (
            f"All planned statistical methods failed validation/execution. {detail_lines}"
            if detail_lines
            else "All planned statistical methods failed validation/execution."
        )
        updated.agent_statuses[AGENT_ID] = AgentStatus.FAILED
        updated.warnings.extend(warnings)
        updated.errors.append(
            ErrorRecord(
                agent_id=AGENT_ID,
                code="EXPERIMENT_ALL_METHODS_FAILED",
                message=msg,
                recoverable=any(f.retryable for f in method_failures),
                details={
                    "failed_methods": [
                        {
                            "method_id": f.affected_method,
                            "category": f.category.value,
                            "error_code": f.error_code,
                            "exception_type": f.exception_type,
                            "message": f.message,
                            "root_cause": f.root_cause,
                            "affected_columns": f.affected_columns,
                        }
                        for f in method_failures
                    ]
                },
            )
        )
        updated.updated_at = utc_now_iso()
        updated.execution_history.append(
            ExecutionEvent(
                session_id=updated.session_id,
                agent_id=AGENT_ID,
                event_type=EventType.AGENT_FAILED,
                status=AgentStatus.FAILED,
                summary=msg,
                payload={
                    "failed_method_count": len(method_failures),
                    "categories": sorted({f.category.value for f in method_failures}),
                },
            )
        )
        return updated

    # Build a compact chart-ready summary for Recharts
    chart_series = ChartSeries(
        chart_id=f"exp_rev_{updated.revision_count}_pvalues",
        title=f"Statistical Test Results (Revision {updated.revision_count})",
        chart_type="bar",
        x_label="Method",
        y_label="p-value",
        data=[
            {
                "method": t.method_id.value,
                "p_value": t.p_value,
                "effect_size": t.effect_size_value,
                "reject_null": t.reject_null,
            }
            for t in tests
            if t.method_id != StatisticalMethodId.DESCRIPTIVE_STATS
        ],
    )

    repro = ReproducibilityMeta(
        dataset_sha256=updated.reproducibility.dataset_sha256,
        column_names=list(df.columns),
        method_ids=[t.method_id.value for t in tests],
        parameters={
            "alpha": latest_hyp.alpha,
            "alternative": alternative,
            "revision_adjustments": revision_adjustments,
        },
        library_versions=get_library_versions(),
        is_synthetic=updated.reproducibility.is_synthetic,
        is_exploratory=latest_hyp.method_plan.is_exploratory,
    )

    exp_result = ExperimentResult(
        revision_number=updated.revision_count,
        hypothesis_revision=latest_hyp.revision_number,
        tests=tests,
        regression_metrics=reg_metrics,
        assumption_checks=assumptions,
        effect_sizes=effect_sizes,
        confidence_intervals=conf_intervals,
        chart_data=[chart_series],
        reproducibility=repro,
        warnings=warnings,
    )

    updated.experiment_results.append(exp_result)
    updated.chart_ready_data[chart_series.chart_id] = chart_series
    updated.warnings.extend(warnings)
    updated.reproducibility.method_ids = sorted(
        set(updated.reproducibility.method_ids + repro.method_ids)
    )
    updated.reproducibility.library_versions = repro.library_versions

    updated.agent_statuses[AGENT_ID] = AgentStatus.COMPLETED
    updated.updated_at = utc_now_iso()
    updated.execution_history.append(
        ExecutionEvent(
            session_id=updated.session_id,
            agent_id=AGENT_ID,
            event_type=EventType.AGENT_COMPLETED,
            status=AgentStatus.COMPLETED,
            summary=f"Executed {len(tests)} allowlisted statistical test(s).",
            payload={"test_count": len(tests), "methods": repro.method_ids},
        )
    )
    return updated
