"""Regression tests for scientific validation, dataset metadata, and Workspace hydration."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from app.agents.research_lead import build_research_lead_user_prompt
from app.schemas import (
    ColumnProfile,
    DatasetProfile,
    DatasetSourceType,
    ExperimentResult,
    StatisticalMethodId,
    StatisticalTestResult,
    create_initial_state,
)
from app.services.reports.renderer import render_markdown_report
from app.services.statistics.registry import execute_statistical_method


def _sample_education_df() -> pd.DataFrame:
    return pd.DataFrame(
        {
            "study_hours": [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
            "exam_score": [52, 55, 58, 62, 65, 69, 72, 76, 79, 82, 85, 89, 92, 95, 97],
            "attendance_pct": [70, 72, 75, 76, 78, 80, 82, 85, 86, 88, 90, 91, 93, 95, 96],
        }
    )


def test_pearson_directional_alternative_and_diagnostics() -> None:
    df = _sample_education_df()
    res_two, checks, _ = execute_statistical_method(
        StatisticalMethodId.PEARSON_CORRELATION,
        df,
        {"x": "study_hours", "y": "exam_score", "alpha": 0.05, "alternative": "two-sided"},
    )
    res_gt, _, _ = execute_statistical_method(
        StatisticalMethodId.PEARSON_CORRELATION,
        df,
        {"x": "study_hours", "y": "exam_score", "alpha": 0.05, "alternative": "greater"},
    )
    assert res_two.extra_metrics["alternative"] == "two-sided"
    assert res_gt.extra_metrics["alternative"] == "greater"
    assert res_gt.p_value is not None and res_two.p_value is not None
    assert res_gt.p_value == pytest.approx(res_two.p_value / 2.0, rel=1e-6)
    names = {c.name for c in checks}
    assert "linearity_comparison" in names
    assert "independence" in names


def test_spearman_bootstrap_ci_and_diagnostics() -> None:
    df = _sample_education_df()
    res, checks, _ = execute_statistical_method(
        StatisticalMethodId.SPEARMAN_CORRELATION,
        df,
        {"x": "study_hours", "y": "exam_score", "alpha": 0.05, "alternative": "greater"},
    )
    assert res.confidence_interval is not None
    assert res.confidence_interval.lower is not None
    assert res.confidence_interval.upper is not None
    assert res.extra_metrics["alternative"] == "greater"
    assert res.p_value is not None and res.p_value > 0.0
    check_names = {c.name for c in checks}
    assert "tied_ranks" in check_names
    assert "monotonicity" in check_names
    assert "independence" in check_names


def test_ols_includes_breusch_pagan_and_durbin_watson() -> None:
    df = _sample_education_df()
    _, checks, _ = execute_statistical_method(
        StatisticalMethodId.MULTIPLE_LINEAR_REGRESSION,
        df,
        {"x": ["study_hours", "attendance_pct"], "y": "exam_score", "alpha": 0.05},
    )
    names = {c.name for c in checks}
    assert "homoscedasticity_residuals" in names
    assert "autocorrelation_residuals" in names
    assert "normality_residuals" in names


def test_research_lead_prompt_receives_initial_dataset_profile() -> None:
    profile = DatasetProfile(
        filename="s.csv",
        source_type=DatasetSourceType.UPLOADED_CSV,
        sha256_hash="abc123",
        row_count=15,
        col_count=3,
        columns=[
            ColumnProfile(
                name="study_hours",
                dtype="int64",
                non_null_count=15,
                missing_count=0,
                missing_ratio=0.0,
                unique_count=15,
            )
        ],
    )
    state = create_initial_state(
        research_question="Is weekly study time positively associated with final exam score?",
        dataset_ref="storage/s.csv",
        dataset_profile=profile,
    )
    prompt = build_research_lead_user_prompt(state)
    assert '"available": true' in prompt
    assert '"study_hours"' in prompt
    assert "not yet computed" not in prompt


def test_report_renderer_scientific_p_value_and_descriptive_table() -> None:
    df = _sample_education_df()
    desc, _, _ = execute_statistical_method(
        StatisticalMethodId.DESCRIPTIVE_STATS,
        df,
        {"variables": ["study_hours", "exam_score"]},
    )
    pearson, checks, _ = execute_statistical_method(
        StatisticalMethodId.PEARSON_CORRELATION,
        df,
        {"x": "study_hours", "y": "exam_score", "alpha": 0.05, "alternative": "greater"},
    )
    state = create_initial_state(
        research_question="Is weekly study time positively associated with final exam score?",
    )
    state.experiment_results.append(
        ExperimentResult(
            revision_number=0,
            hypothesis_revision=0,
            tests=[desc, pearson],
            assumption_checks=checks,
        )
    )
    _, md = render_markdown_report(state, is_limited=True)
    # Must show scientific notation instead of misleading p=0.0000
    assert "p=0.0000" not in md
    assert "e-" in md
    # Must render actual descriptive statistics table
    assert "| Variable | n | Missing | Mean | SD |" in md
    assert "| `study_hours` |" in md
    # Must not falsely describe internally generated plan as formally pre-registered
    assert "not formally pre-registered" in md or "Pre-registered Alpha" not in md
