"""Deterministic statistical preflight validation before Experiment execution.

Not an LLM agent — pure Python inspection of dataset columns, numeric types,
decimal-comma strings, missing values, constant columns, sample sizes, and
allowlisted method identifiers.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import pandas as pd

from app.schemas import ErrorCategory, StatisticalMethodId
from app.services.statistics.registry import METHOD_REGISTRY


@dataclass
class PreflightIssue:
    """Structured diagnostic from preflight validation for a single method."""

    method_id: str
    category: ErrorCategory
    error_code: str
    message: str
    root_cause: str
    affected_columns: list[str] = field(default_factory=list)
    expected_input: str | None = None
    actual_input: str | None = None


@dataclass
class MethodPreflightResult:
    """Result of validating one planned statistical method against a DataFrame."""

    method_id: str
    valid: bool
    usable_sample_size: int | None = None
    issues: list[PreflightIssue] = field(default_factory=list)


def _looks_like_decimal_comma_series(series: pd.Series) -> bool:
    sample = series.dropna().astype(str).str.strip()
    sample = sample[sample != ""].head(100)
    if sample.empty:
        return False
    has_comma = sample.str.contains(",", regex=False).any()
    matches = sample.str.match(r"^[+-]?\d+(,\d+)?$").sum()
    return bool(has_comma and (matches / len(sample)) >= 0.7)


def validate_method_preflight(
    method_id: StatisticalMethodId | str,
    df: pd.DataFrame,
    params: dict[str, Any],
) -> MethodPreflightResult:
    """Validate one statistical method against the active DataFrame."""
    method_label = method_id.value if isinstance(method_id, StatisticalMethodId) else str(method_id)
    issues: list[PreflightIssue] = []

    if not isinstance(method_id, StatisticalMethodId) or method_id not in METHOD_REGISTRY:
        issues.append(
            PreflightIssue(
                method_id=method_label,
                category=ErrorCategory.UNSUPPORTED_STATISTICAL_METHOD,
                error_code="UNSUPPORTED_STATISTICAL_METHOD",
                message=f"Method '{method_label}' is not in the allowlisted statistical registry.",
                root_cause="Hypothesis Agent proposed an unsupported or unknown method identifier.",
                expected_input=f"One of: {', '.join(m.value for m in METHOD_REGISTRY)}",
                actual_input=method_label,
            )
        )
        return MethodPreflightResult(method_id=method_label, valid=False, issues=issues)

    # Determine required columns for this method
    required_numeric: list[str] = []
    group_col: str | None = None
    if method_id == StatisticalMethodId.DESCRIPTIVE_STATS:
        cols = params.get("variables") or [c for c in df.columns if pd.api.types.is_numeric_dtype(df[c])]
        required_numeric = [c for c in cols if c in df.columns]
    elif method_id in (
        StatisticalMethodId.PEARSON_CORRELATION,
        StatisticalMethodId.SPEARMAN_CORRELATION,
    ):
        if params.get("x"):
            required_numeric.append(str(params["x"]))
        if params.get("y"):
            required_numeric.append(str(params["y"]))
    elif method_id in (
        StatisticalMethodId.OLS_REGRESSION,
        StatisticalMethodId.SIMPLE_LINEAR_REGRESSION,
        StatisticalMethodId.MULTIPLE_LINEAR_REGRESSION,
    ):
        if params.get("y"):
            required_numeric.append(str(params["y"]))
        for c in params.get("x") or []:
            required_numeric.append(str(c))
    elif method_id in (
        StatisticalMethodId.INDEPENDENT_T_TEST,
        StatisticalMethodId.ONE_WAY_ANOVA,
        StatisticalMethodId.WELCH_ANOVA,
        StatisticalMethodId.KRUSKAL_WALLIS,
    ):
        if params.get("group"):
            group_col = str(params["group"])
        if params.get("value"):
            required_numeric.append(str(params["value"]))

    all_required = ([group_col] if group_col else []) + required_numeric
    missing_cols = [c for c in all_required if c not in df.columns]
    if missing_cols:
        issues.append(
            PreflightIssue(
                method_id=method_label,
                category=ErrorCategory.COLUMN_NOT_FOUND,
                error_code="COLUMN_NOT_FOUND",
                message=f"Column(s) not found in dataset: {', '.join(missing_cols)}.",
                root_cause="Planned variable mapping does not match dataset column names.",
                affected_columns=missing_cols,
                expected_input=f"Existing columns from: {', '.join(str(c) for c in df.columns[:25])}",
                actual_input=", ".join(missing_cols),
            )
        )
        return MethodPreflightResult(method_id=method_label, valid=False, issues=issues)

    # Check numeric types & decimal-comma encoding on required numeric columns
    for col in required_numeric:
        series = df[col]
        if not pd.api.types.is_numeric_dtype(series):
            if _looks_like_decimal_comma_series(series):
                sample_vals = series.dropna().astype(str).head(3).tolist()
                issues.append(
                    PreflightIssue(
                        method_id=method_label,
                        category=ErrorCategory.INVALID_NUMERIC_TYPE,
                        error_code="DECIMAL_COMMA_UNPARSED",
                        message=(
                            f"Column '{col}' is stored as string ({series.dtype}) with decimal-comma "
                            f"values (e.g. {sample_vals})."
                        ),
                        root_cause="CSV was parsed without European decimal comma (',') conversion.",
                        affected_columns=[col],
                        expected_input="float64/int64 numeric column",
                        actual_input=f"{series.dtype} (samples: {sample_vals})",
                    )
                )
            else:
                coerced = pd.to_numeric(series, errors="coerce")
                if coerced.notna().sum() < 3:
                    sample_vals = series.dropna().astype(str).head(3).tolist()
                    issues.append(
                        PreflightIssue(
                            method_id=method_label,
                            category=ErrorCategory.INVALID_NUMERIC_TYPE,
                            error_code="NON_NUMERIC_COLUMN",
                            message=(
                                f"Column '{col}' cannot be parsed as numeric "
                                f"(only {int(coerced.notna().sum())} valid numeric rows)."
                            ),
                            root_cause="Non-numeric column assigned to a numeric statistical role.",
                            affected_columns=[col],
                            expected_input="float64/int64 numeric column",
                            actual_input=f"{series.dtype} (samples: {sample_vals})",
                        )
                    )

    if issues:
        return MethodPreflightResult(method_id=method_label, valid=False, issues=issues)

    # Check complete usable sample size & constant columns
    if method_id != StatisticalMethodId.DESCRIPTIVE_STATS and required_numeric:
        if group_col:
            sub = df[[group_col, *required_numeric]].copy()
            for c in required_numeric:
                sub[c] = pd.to_numeric(sub[c], errors="coerce")
            sub = sub.dropna()
            group_counts = sub.groupby(group_col).size()
            valid_groups = group_counts[group_counts >= 2]
            if len(valid_groups) < 2:
                issues.append(
                    PreflightIssue(
                        method_id=method_label,
                        category=ErrorCategory.INSUFFICIENT_SAMPLE_SIZE,
                        error_code="INSUFFICIENT_GROUPS",
                        message=f"Need at least 2 groups with >= 2 observations (found {len(valid_groups)}).",
                        root_cause="Grouping variable has too few usable observations per group.",
                        affected_columns=[group_col, *required_numeric],
                        expected_input=">= 2 groups with n >= 2 each",
                        actual_input=f"{len(valid_groups)} valid groups",
                    )
                )
            return MethodPreflightResult(
                method_id=method_label,
                valid=len(issues) == 0,
                usable_sample_size=int(len(sub)),
                issues=issues,
            )

        sub = df[required_numeric].apply(pd.to_numeric, errors="coerce").dropna()
        n = int(len(sub))
        min_needed = 3 if method_id in (
            StatisticalMethodId.PEARSON_CORRELATION,
            StatisticalMethodId.SPEARMAN_CORRELATION,
        ) else len(required_numeric) + 2

        if n < min_needed:
            issues.append(
                PreflightIssue(
                    method_id=method_label,
                    category=ErrorCategory.INSUFFICIENT_SAMPLE_SIZE,
                    error_code="INSUFFICIENT_SAMPLE_SIZE",
                    message=f"Insufficient complete numeric observations (n={n}, need >= {min_needed}).",
                    root_cause="Too few complete numeric rows remain after coercion and missing-value filtering.",
                    affected_columns=required_numeric,
                    expected_input=f">= {min_needed} complete numeric observations",
                    actual_input=f"n={n}",
                )
            )
            return MethodPreflightResult(
                method_id=method_label,
                valid=False,
                usable_sample_size=n,
                issues=issues,
            )

        for col in required_numeric:
            if sub[col].nunique() <= 1:
                issues.append(
                    PreflightIssue(
                        method_id=method_label,
                        category=ErrorCategory.CONSTANT_VARIABLE,
                        error_code="CONSTANT_VARIABLE",
                        message=f"Column '{col}' is constant after dropping missing values.",
                        root_cause="Variable has zero variance among complete observations.",
                        affected_columns=[col],
                        expected_input=">= 2 distinct numeric values",
                        actual_input=f"{int(sub[col].nunique())} unique value(s)",
                    )
                )
        return MethodPreflightResult(
            method_id=method_label,
            valid=len(issues) == 0,
            usable_sample_size=n,
            issues=issues,
        )

    return MethodPreflightResult(method_id=method_label, valid=True, usable_sample_size=len(df))
