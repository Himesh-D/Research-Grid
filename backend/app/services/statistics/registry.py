"""Allowlisted deterministic statistical method registry (STAT-03).

STRICT SECURITY & SCIENTIFIC INTEGRITY:
- Zero `exec`, `eval`, or arbitrary LLM-generated code execution.
- Implements all 10 canonical methods from `StatisticalMethodId`.
- Reports p-values, effect sizes, confidence intervals, assumption checks, and
  library versions for full reproducibility.
"""

from __future__ import annotations

import math
from typing import Any, Callable

import numpy as np
import pandas as pd
import scipy
from scipy import stats
import statsmodels
import statsmodels.api as sm
from statsmodels.stats.diagnostic import het_breuschpagan
from statsmodels.stats.oneway import anova_oneway
from statsmodels.stats.outliers_influence import variance_inflation_factor
from statsmodels.stats.stattools import durbin_watson

from app.schemas import (
    AssumptionCheck,
    ConfidenceInterval,
    RegressionMetrics,
    StatisticalMethodId,
    StatisticalTestResult,
)


class MethodExecutionError(ValueError):
    """Raised when a requested statistical method cannot run safely."""


def get_library_versions() -> dict[str, str]:
    """Return exact versions of scientific libraries used for reproducibility."""
    return {
        "pandas": pd.__version__,
        "numpy": np.__version__,
        "scipy": scipy.__version__,
        "statsmodels": statsmodels.__version__,
    }


def _finite(val: Any) -> float | None:
    try:
        f = float(val)
    except (TypeError, ValueError):
        return None
    return f if math.isfinite(f) else None


def _require_numeric_cols(df: pd.DataFrame, cols: list[str]) -> pd.DataFrame:
    missing = [c for c in cols if c not in df.columns]
    if missing:
        raise MethodExecutionError(f"Column(s) not found in dataset: {', '.join(missing)}")
    sub = df[cols].apply(pd.to_numeric, errors="coerce").dropna()
    if len(sub) < 3:
        raise MethodExecutionError(
            f"Insufficient complete numeric observations (n={len(sub)}, need >= 3)."
        )
    for col in cols:
        if sub[col].nunique() <= 1:
            raise MethodExecutionError(f"Column '{col}' is constant after dropping missing values.")
    return sub


def _normalize_alternative(raw: Any) -> str:
    val = str(raw or "two-sided").strip().lower()
    if val in ("greater", "positive", "one-sided-greater"):
        return "greater"
    if val in ("less", "negative", "one-sided-less"):
        return "less"
    return "two-sided"


def _shapiro_check(values: np.ndarray, label: str) -> AssumptionCheck:
    sample = values[:5000] if len(values) > 5000 else values
    if len(sample) < 3:
        return AssumptionCheck(
            name=f"normality_{label}",
            test_name="Shapiro-Wilk",
            passed=None,
            note="Sample size < 3; normality test skipped.",
        )
    stat, p_val = stats.shapiro(sample)
    p_clean = _finite(p_val)
    if p_clean is None:
        note = "Non-finite p-value; normality assessment inconclusive."
    elif p_clean >= 0.05:
        note = (
            "Does not reject normality at alpha=0.05; "
            "note that nonsignificance does not prove normality (especially in small samples)."
        )
    else:
        note = "Evidence suggests departure from normality at alpha=0.05."
    return AssumptionCheck(
        name=f"normality_{label}",
        test_name="Shapiro-Wilk",
        statistic=_finite(stat),
        p_value=p_clean,
        passed=(p_clean >= 0.05) if p_clean is not None else None,
        note=note,
    )


def _spearman_bootstrap_ci(
    x: np.ndarray,
    y: np.ndarray,
    *,
    alpha: float = 0.05,
    n_resamples: int = 1000,
    seed: int = 42,
) -> tuple[ConfidenceInterval | None, str]:
    """Deterministic percentile bootstrap CI for Spearman's rho."""
    n = len(x)
    if n < 5:
        return None, "Sample size < 5; bootstrap CI unavailable."
    rng = np.random.default_rng(seed)
    boot_rhos: list[float] = []
    for _ in range(n_resamples):
        idx = rng.integers(0, n, size=n)
        bx, by = x[idx], y[idx]
        if np.unique(bx).size < 2 or np.unique(by).size < 2:
            continue
        r = _finite(stats.spearmanr(bx, by).statistic)
        if r is not None:
            boot_rhos.append(r)
    if len(boot_rhos) < max(100, int(n_resamples * 0.2)):
        return None, "Too many degenerate bootstrap resamples; CI unavailable."
    arr = np.asarray(boot_rhos, dtype=float)
    low = float(np.percentile(arr, 100.0 * (alpha / 2.0)))
    high = float(np.percentile(arr, 100.0 * (1.0 - alpha / 2.0)))
    note = f"Percentile bootstrap CI (seed={seed}, valid_resamples={len(boot_rhos)}/{n_resamples})."
    if low == high:
        note += " Degenerate interval due to exact/near-exact rank alignment."
    return (
        ConfidenceInterval(level=1.0 - alpha, lower=_finite(low), upper=_finite(high)),
        note,
    )


def _run_descriptive(
    df: pd.DataFrame, params: dict[str, Any]
) -> tuple[StatisticalTestResult, list[AssumptionCheck], RegressionMetrics | None]:
    cols = params.get("variables") or [c for c in df.columns if pd.api.types.is_numeric_dtype(df[c])]
    summary: dict[str, dict[str, float | None]] = {}
    for col in cols:
        if col not in df.columns:
            continue
        series = pd.to_numeric(df[col], errors="coerce").dropna()
        if series.empty:
            continue
        summary[col] = {
            "count": float(len(series)),
            "missing": float(df[col].isna().sum()),
            "mean": _finite(series.mean()),
            "std": _finite(series.std(ddof=1)) if len(series) > 1 else None,
            "min": _finite(series.min()),
            "q1": _finite(series.quantile(0.25)),
            "median": _finite(series.median()),
            "q3": _finite(series.quantile(0.75)),
            "max": _finite(series.max()),
            "skew": _finite(series.skew()) if len(series) > 2 else None,
        }
    result = StatisticalTestResult(
        method_id=StatisticalMethodId.DESCRIPTIVE_STATS,
        variables=list(summary.keys()),
        sample_size=len(df),
        extra_metrics={"summary": summary},
    )
    return result, [], None


def _run_pearson(
    df: pd.DataFrame, params: dict[str, Any]
) -> tuple[StatisticalTestResult, list[AssumptionCheck], RegressionMetrics | None]:
    x_col, y_col = params["x"], params["y"]
    alpha = float(params.get("alpha", 0.05))
    alternative = _normalize_alternative(params.get("alternative"))
    sub = _require_numeric_cols(df, [x_col, y_col])
    x, y = sub[x_col].to_numpy(dtype=float), sub[y_col].to_numpy(dtype=float)
    res = stats.pearsonr(x, y, alternative=alternative)
    r_val = _finite(res.statistic)
    p_val = _finite(res.pvalue)
    ci_obj: ConfidenceInterval | None = None
    if len(sub) > 3 and r_val is not None and abs(r_val) < 1.0:
        ci = res.confidence_interval(confidence_level=1.0 - alpha)
        ci_obj = ConfidenceInterval(
            level=1.0 - alpha, lower=_finite(ci.low), upper=_finite(ci.high)
        )
    rho_check = _finite(stats.spearmanr(x, y).statistic)
    lin_diff = (
        abs(r_val - rho_check)
        if (r_val is not None and rho_check is not None)
        else None
    )
    assumptions = [
        _shapiro_check(x, x_col),
        _shapiro_check(y, y_col),
        AssumptionCheck(
            name="linearity_comparison",
            test_name="Pearson vs Spearman delta",
            statistic=_finite(lin_diff),
            passed=(lin_diff <= 0.15) if lin_diff is not None else None,
            note=(
                f"|r - rho|={lin_diff:.4f}. Inspect scatterplot to verify linearity."
                if lin_diff is not None
                else "Could not compare Pearson and Spearman correlations."
            ),
        ),
        AssumptionCheck(
            name="independence",
            test_name="Study-design review",
            passed=None,
            note="Not assessable from CSV alone; requires independent sampling design.",
        ),
    ]
    warnings: list[str] = []
    if p_val == 0.0:
        warnings.append("Computed p-value underflowed to floating-point 0.0.")
    result = StatisticalTestResult(
        method_id=StatisticalMethodId.PEARSON_CORRELATION,
        variables=[x_col, y_col],
        sample_size=len(sub),
        statistic_name="r",
        statistic_value=r_val,
        p_value=p_val,
        alpha=alpha,
        reject_null=(p_val < alpha) if p_val is not None else None,
        effect_size_name="r",
        effect_size_value=r_val,
        confidence_interval=ci_obj,
        extra_metrics={
            "alternative": alternative,
            "spearman_rho_comparison": rho_check,
        },
        warnings=warnings,
    )
    return result, assumptions, None


def _run_spearman(
    df: pd.DataFrame, params: dict[str, Any]
) -> tuple[StatisticalTestResult, list[AssumptionCheck], RegressionMetrics | None]:
    x_col, y_col = params["x"], params["y"]
    alpha = float(params.get("alpha", 0.05))
    alternative = _normalize_alternative(params.get("alternative"))
    sub = _require_numeric_cols(df, [x_col, y_col])
    x, y = sub[x_col].to_numpy(dtype=float), sub[y_col].to_numpy(dtype=float)
    res = stats.spearmanr(x, y, alternative=alternative)
    rho = _finite(res.statistic)
    p_val = _finite(res.pvalue)
    inference_method = "asymptotic"
    warnings: list[str] = []

    # For small samples with zero/underflowed asymptotic p-value, compute exact permutation p-value
    if (p_val is None or p_val == 0.0) and len(sub) <= 200:
        try:
            def _stat_fn(a: np.ndarray, b: np.ndarray) -> float:
                return float(stats.spearmanr(a, b).statistic)

            perm = stats.permutation_test(
                (x, y),
                _stat_fn,
                permutation_type="pairings",
                alternative=alternative,
                n_resamples=9999,
                random_state=42,
            )
            perm_p = _finite(perm.pvalue)
            if perm_p is not None and perm_p > 0.0:
                p_val = perm_p
                inference_method = "permutation (n_resamples=9999, seed=42)"
                warnings.append(
                    "Asymptotic p-value reached floating-point 0.0; reported reproducible permutation p-value."
                )
        except Exception:
            warnings.append("Asymptotic p-value reached 0.0; permutation fallback unavailable.")

    ci_obj, ci_note = _spearman_bootstrap_ci(x, y, alpha=alpha, n_resamples=1000, seed=42)
    x_ties = int(len(x) - np.unique(x).size)
    y_ties = int(len(y) - np.unique(y).size)
    assumptions = [
        AssumptionCheck(
            name="tied_ranks",
            test_name="Tie count inspection",
            statistic=float(x_ties + y_ties),
            passed=True if (x_ties + y_ties) == 0 else None,
            note=f"Tied values: {x_col}={x_ties}, {y_col}={y_ties}.",
        ),
        AssumptionCheck(
            name="monotonicity",
            test_name="Rank-order review",
            passed=None,
            note="Inspect scatterplot to confirm monotonic trend across observed range.",
        ),
        AssumptionCheck(
            name="independence",
            test_name="Study-design review",
            passed=None,
            note="Not assessable from CSV alone; requires independent sampling design.",
        ),
    ]
    result = StatisticalTestResult(
        method_id=StatisticalMethodId.SPEARMAN_CORRELATION,
        variables=[x_col, y_col],
        sample_size=len(sub),
        statistic_name="rho",
        statistic_value=rho,
        p_value=p_val,
        alpha=alpha,
        reject_null=(p_val < alpha) if p_val is not None else None,
        effect_size_name="rho",
        effect_size_value=rho,
        confidence_interval=ci_obj,
        extra_metrics={
            "alternative": alternative,
            "inference_method": inference_method,
            "ci_note": ci_note,
            "ties_x": x_ties,
            "ties_y": y_ties,
        },
        warnings=warnings,
    )
    return result, assumptions, None


def _run_ols(
    df: pd.DataFrame, params: dict[str, Any], method_id: StatisticalMethodId
) -> tuple[StatisticalTestResult, list[AssumptionCheck], RegressionMetrics | None]:
    y_col = params["y"]
    x_cols: list[str] = list(params["x"])
    alpha = float(params.get("alpha", 0.05))
    robust_hc3 = bool(params.get("robust_se_hc3", False))

    if not x_cols:
        raise MethodExecutionError("Regression requires at least one predictor column.")
    sub = _require_numeric_cols(df, [y_col, *x_cols])
    if len(sub) <= len(x_cols) + 2:
        raise MethodExecutionError("Insufficient observations relative to predictors.")

    X = sm.add_constant(sub[x_cols].astype(float), has_constant="add")
    y = sub[y_col].astype(float)
    model = sm.OLS(y, X).fit(cov_type="HC3") if robust_hc3 else sm.OLS(y, X).fit()

    vif_map: dict[str, float | None] = {}
    if len(x_cols) >= 2:
        x_vals = X.to_numpy(dtype=float)
        for idx, col_name in enumerate(X.columns):
            if col_name == "const":
                continue
            try:
                vif_map[col_name] = _finite(variance_inflation_factor(x_vals, idx))
            except Exception:
                vif_map[col_name] = None

    residuals = model.resid.to_numpy(dtype=float)
    assumptions = [_shapiro_check(residuals, "residuals")]
    try:
        bp_stat, bp_p, _, _ = het_breuschpagan(residuals, model.model.exog)
        bp_p_clean = _finite(bp_p)
        assumptions.append(
            AssumptionCheck(
                name="homoscedasticity_residuals",
                test_name="Breusch-Pagan",
                statistic=_finite(bp_stat),
                p_value=bp_p_clean,
                passed=(bp_p_clean >= 0.05) if bp_p_clean is not None else None,
                note="Nonsignificant p >= 0.05 does not reject constant residual variance.",
            )
        )
    except Exception:
        assumptions.append(
            AssumptionCheck(
                name="homoscedasticity_residuals",
                test_name="Breusch-Pagan",
                passed=None,
                note="Breusch-Pagan check could not be computed for this design.",
            )
        )
    try:
        dw_stat = _finite(durbin_watson(residuals))
        assumptions.append(
            AssumptionCheck(
                name="autocorrelation_residuals",
                test_name="Durbin-Watson",
                statistic=dw_stat,
                passed=(1.5 <= dw_stat <= 2.5) if dw_stat is not None else None,
                note="Values near 2.0 suggest low lag-1 residual autocorrelation (row-order dependent).",
            )
        )
    except Exception:
        pass

    f_p = _finite(model.f_pvalue)
    reg_metrics = RegressionMetrics(
        r_squared=_finite(model.rsquared),
        adj_r_squared=_finite(model.rsquared_adj),
        f_statistic=_finite(model.fvalue),
        f_p_value=f_p,
        robust_se_used=robust_hc3,
        coefficients={k: _finite(v) for k, v in model.params.items()},
        std_errors={k: _finite(v) for k, v in model.bse.items()},
        p_values={k: _finite(v) for k, v in model.pvalues.items()},
        vif=vif_map,
        residual_diagnostics={
            "mean": _finite(residuals.mean()),
            "std": _finite(residuals.std(ddof=1)),
        },
    )

    ci_df = model.conf_int(alpha=alpha)
    first_x = x_cols[0]
    ci_obj = ConfidenceInterval(
        level=1.0 - alpha,
        lower=_finite(ci_df.loc[first_x, 0]),
        upper=_finite(ci_df.loc[first_x, 1]),
    )
    result = StatisticalTestResult(
        method_id=method_id,
        variables=[y_col, *x_cols],
        sample_size=len(sub),
        statistic_name="F",
        statistic_value=_finite(model.fvalue),
        p_value=f_p,
        alpha=alpha,
        reject_null=(f_p < alpha) if f_p is not None else None,
        effect_size_name="r_squared",
        effect_size_value=_finite(model.rsquared),
        confidence_interval=ci_obj,
        extra_metrics={"adj_r_squared": _finite(model.rsquared_adj), "robust_se_hc3": robust_hc3},
    )
    return result, assumptions, reg_metrics


def _split_groups(df: pd.DataFrame, group_col: str, value_col: str) -> list[np.ndarray]:
    if group_col not in df.columns or value_col not in df.columns:
        raise MethodExecutionError(f"Column(s) not found: {group_col}, {value_col}")
    sub = df[[group_col, value_col]].copy()
    sub[value_col] = pd.to_numeric(sub[value_col], errors="coerce")
    sub = sub.dropna()
    groups = [g[value_col].to_numpy(dtype=float) for _, g in sub.groupby(group_col) if len(g) >= 2]
    if len(groups) < 2:
        raise MethodExecutionError("At least 2 groups with >= 2 observations each are required.")
    return groups


def _run_t_test(
    df: pd.DataFrame, params: dict[str, Any]
) -> tuple[StatisticalTestResult, list[AssumptionCheck], RegressionMetrics | None]:
    group_col, val_col = params["group"], params["value"]
    alpha = float(params.get("alpha", 0.05))
    groups = _split_groups(df, group_col, val_col)
    if len(groups) != 2:
        raise MethodExecutionError(f"independent_t_test requires exactly 2 groups (got {len(groups)}).")
    g1, g2 = groups
    lev_stat, lev_p = stats.levene(g1, g2)
    equal_var = bool(lev_p >= 0.05) if np.isfinite(lev_p) else False
    res = stats.ttest_ind(g1, g2, equal_var=equal_var)
    t_val = _finite(res.statistic)
    p_val = _finite(res.pvalue)

    pooled_std = math.sqrt(
        (((len(g1) - 1) * np.var(g1, ddof=1)) + ((len(g2) - 1) * np.var(g2, ddof=1)))
        / max(1, (len(g1) + len(g2) - 2))
    )
    cohens_d = _finite((g1.mean() - g2.mean()) / pooled_std) if pooled_std > 0 else None

    assumptions = [
        AssumptionCheck(
            name="homoscedasticity",
            test_name="Levene",
            statistic=_finite(lev_stat),
            p_value=_finite(lev_p),
            passed=equal_var,
            note="Used Student t-test if p >= 0.05 else Welch t-test.",
        )
    ]
    result = StatisticalTestResult(
        method_id=StatisticalMethodId.INDEPENDENT_T_TEST,
        variables=[group_col, val_col],
        sample_size=len(g1) + len(g2),
        statistic_name="t",
        statistic_value=t_val,
        p_value=p_val,
        alpha=alpha,
        reject_null=(p_val < alpha) if p_val is not None else None,
        effect_size_name="cohens_d",
        effect_size_value=cohens_d,
        extra_metrics={"equal_var_used": equal_var},
    )
    return result, assumptions, None


def _run_one_way_anova(
    df: pd.DataFrame, params: dict[str, Any]
) -> tuple[StatisticalTestResult, list[AssumptionCheck], RegressionMetrics | None]:
    group_col, val_col = params["group"], params["value"]
    alpha = float(params.get("alpha", 0.05))
    groups = _split_groups(df, group_col, val_col)
    f_stat, p_val_raw = stats.f_oneway(*groups)
    lev_stat, lev_p = stats.levene(*groups)

    all_vals = np.concatenate(groups)
    grand_mean = float(all_vals.mean())
    ss_between = sum(len(g) * ((float(g.mean()) - grand_mean) ** 2) for g in groups)
    ss_total = float(np.sum((all_vals - grand_mean) ** 2))
    eta_sq = _finite(ss_between / ss_total) if ss_total > 0 else None
    p_val = _finite(p_val_raw)

    assumptions = [
        AssumptionCheck(
            name="homoscedasticity",
            test_name="Levene",
            statistic=_finite(lev_stat),
            p_value=_finite(lev_p),
            passed=(float(lev_p) >= 0.05) if np.isfinite(lev_p) else None,
        )
    ]
    result = StatisticalTestResult(
        method_id=StatisticalMethodId.ONE_WAY_ANOVA,
        variables=[group_col, val_col],
        sample_size=len(all_vals),
        statistic_name="F",
        statistic_value=_finite(f_stat),
        p_value=p_val,
        alpha=alpha,
        reject_null=(p_val < alpha) if p_val is not None else None,
        effect_size_name="eta_squared",
        effect_size_value=eta_sq,
    )
    return result, assumptions, None


def _run_welch_anova(
    df: pd.DataFrame, params: dict[str, Any]
) -> tuple[StatisticalTestResult, list[AssumptionCheck], RegressionMetrics | None]:
    group_col, val_col = params["group"], params["value"]
    alpha = float(params.get("alpha", 0.05))
    groups = _split_groups(df, group_col, val_col)
    res = anova_oneway(groups, use_var="unequal")
    f_val = _finite(res.statistic)
    p_val = _finite(res.pvalue)
    all_vals = np.concatenate(groups)
    grand_mean = float(all_vals.mean())
    ss_between = sum(len(g) * ((float(g.mean()) - grand_mean) ** 2) for g in groups)
    ss_total = float(np.sum((all_vals - grand_mean) ** 2))
    eta_sq = _finite(ss_between / ss_total) if ss_total > 0 else None

    result = StatisticalTestResult(
        method_id=StatisticalMethodId.WELCH_ANOVA,
        variables=[group_col, val_col],
        sample_size=len(all_vals),
        statistic_name="F_welch",
        statistic_value=f_val,
        p_value=p_val,
        alpha=alpha,
        reject_null=(p_val < alpha) if p_val is not None else None,
        effect_size_name="eta_squared",
        effect_size_value=eta_sq,
    )
    return result, [], None


def _run_kruskal_wallis(
    df: pd.DataFrame, params: dict[str, Any]
) -> tuple[StatisticalTestResult, list[AssumptionCheck], RegressionMetrics | None]:
    group_col, val_col = params["group"], params["value"]
    alpha = float(params.get("alpha", 0.05))
    groups = _split_groups(df, group_col, val_col)
    h_stat, p_val_raw = stats.kruskal(*groups)
    n_total = sum(len(g) for g in groups)
    h_val = _finite(h_stat)
    p_val = _finite(p_val_raw)
    eps_sq = _finite((float(h_stat) - len(groups) + 1) / max(1, n_total - len(groups)))
    result = StatisticalTestResult(
        method_id=StatisticalMethodId.KRUSKAL_WALLIS,
        variables=[group_col, val_col],
        sample_size=n_total,
        statistic_name="H",
        statistic_value=h_val,
        p_value=p_val,
        alpha=alpha,
        reject_null=(p_val < alpha) if p_val is not None else None,
        effect_size_name="epsilon_squared",
        effect_size_value=eps_sq,
    )
    return result, [], None


MethodFn = Callable[
    [pd.DataFrame, dict[str, Any]],
    tuple[StatisticalTestResult, list[AssumptionCheck], RegressionMetrics | None],
]

METHOD_REGISTRY: dict[StatisticalMethodId, MethodFn] = {
    StatisticalMethodId.DESCRIPTIVE_STATS: _run_descriptive,
    StatisticalMethodId.PEARSON_CORRELATION: _run_pearson,
    StatisticalMethodId.SPEARMAN_CORRELATION: _run_spearman,
    StatisticalMethodId.OLS_REGRESSION: lambda df, p: _run_ols(
        df, p, StatisticalMethodId.OLS_REGRESSION
    ),
    StatisticalMethodId.SIMPLE_LINEAR_REGRESSION: lambda df, p: _run_ols(
        df, p, StatisticalMethodId.SIMPLE_LINEAR_REGRESSION
    ),
    StatisticalMethodId.MULTIPLE_LINEAR_REGRESSION: lambda df, p: _run_ols(
        df, p, StatisticalMethodId.MULTIPLE_LINEAR_REGRESSION
    ),
    StatisticalMethodId.INDEPENDENT_T_TEST: _run_t_test,
    StatisticalMethodId.ONE_WAY_ANOVA: _run_one_way_anova,
    StatisticalMethodId.WELCH_ANOVA: _run_welch_anova,
    StatisticalMethodId.KRUSKAL_WALLIS: _run_kruskal_wallis,
}


def execute_statistical_method(
    method_id: StatisticalMethodId,
    df: pd.DataFrame,
    params: dict[str, Any] | None = None,
) -> tuple[StatisticalTestResult, list[AssumptionCheck], RegressionMetrics | None]:
    """Execute one allowlisted statistical method deterministically."""
    if method_id not in METHOD_REGISTRY:
        raise MethodExecutionError(f"Statistical method '{method_id}' is not allowlisted.")
    return METHOD_REGISTRY[method_id](df, params or {})
