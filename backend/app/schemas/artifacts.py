"""Canonical agent input/output artifact schemas (architecture.md Section 5 & 9)."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import Field, field_validator

from .base import CanonicalModel
from .envelopes import ReproducibilityMeta, WarningRecord
from .enums import (
    CriticDecision,
    DatasetSourceType,
    NoiseLevel,
    SeverityLevel,
    StatisticalMethodId,
    SyntheticPreset,
)


# ---------------------------------------------------------------------------
# Research Lead Agent (Member 1)
# ---------------------------------------------------------------------------


class ResearchPlan(CanonicalModel):
    """Structured output of the Research Lead Agent."""

    domain: str | None = None
    objectives: list[str] = Field(default_factory=list)
    scope: str = ""
    required_tasks: list[str] = Field(default_factory=list)
    search_keywords: list[str] = Field(default_factory=list)
    is_supported: bool = True
    unsupported_reason: str | None = None
    warnings: list[str] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Data Agent & Synthetic Generator (Member 2)
# ---------------------------------------------------------------------------


class ColumnProfile(CanonicalModel):
    """Statistical summary of a single dataset column."""

    name: str = Field(..., min_length=1)
    dtype: str = Field(..., min_length=1)
    non_null_count: int = Field(..., ge=0)
    missing_count: int = Field(..., ge=0)
    missing_ratio: float = Field(..., ge=0.0, le=1.0)
    unique_count: int = Field(..., ge=0)
    is_constant: bool = False
    sample_values: list[Any] = Field(default_factory=list)
    numeric_summary: dict[str, float | None] | None = None


class DatasetProfile(CanonicalModel):
    """Bounded summary profile of a session dataset (never stores raw rows)."""

    filename: str = Field(..., min_length=1)
    source_type: DatasetSourceType
    sha256_hash: str | None = None
    row_count: int = Field(..., ge=0)
    col_count: int = Field(..., ge=0)
    original_row_count: int | None = Field(default=None, ge=0)
    original_col_count: int | None = Field(default=None, ge=0)
    parsed_row_count: int | None = Field(default=None, ge=0)
    parsed_col_count: int | None = Field(default=None, ge=0)
    rows_removed: int = Field(default=0, ge=0)
    cols_removed: int = Field(default=0, ge=0)
    removed_columns: list[str] = Field(default_factory=list)
    delimiter: str | None = None
    decimal_separator: str | None = None
    encoding: str | None = None
    dataset_version: int = Field(default=1, ge=1)
    column_mapping: dict[str, str] = Field(default_factory=dict)
    duplicate_row_count: int = Field(default=0, ge=0)
    columns: list[ColumnProfile] = Field(default_factory=list)
    sentinel_codes_detected: list[str] = Field(default_factory=list)
    outlier_summary: dict[str, int] = Field(default_factory=dict)
    warnings: list[str] = Field(default_factory=list)


class PreprocessingStep(CanonicalModel):
    """Immutable audit record of a single deterministic preprocessing action."""

    step_name: str = Field(..., min_length=1)
    description: str = Field(..., min_length=1)
    columns_affected: list[str] = Field(default_factory=list)
    rows_affected: int = Field(default=0, ge=0)
    parameters: dict[str, Any] = Field(default_factory=dict)


class SyntheticDatasetConfig(CanonicalModel):
    """Configuration for the clearly labeled synthetic dataset generator."""

    preset: SyntheticPreset = SyntheticPreset.EDUCATION
    row_count: int = Field(default=200, ge=10, le=50000)
    noise_level: NoiseLevel = NoiseLevel.MEDIUM
    random_seed: int = Field(default=42)
    custom_description: str | None = None


# ---------------------------------------------------------------------------
# Charts (shared by Data & Experiment Agents)
# ---------------------------------------------------------------------------


class ChartSeries(CanonicalModel):
    """Recharts-ready series payload persisted with experiments/EDA."""

    chart_id: str = Field(..., min_length=1)
    title: str = Field(..., min_length=1)
    chart_type: str = Field(..., min_length=1)
    x_label: str = ""
    y_label: str = ""
    data: list[dict[str, Any]] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)


class DataResult(CanonicalModel):
    """Structured output of the Data Agent."""

    dataset_profile: DatasetProfile
    cleaned_dataset_ref: str | None = None
    preprocessing_history: list[PreprocessingStep] = Field(default_factory=list)
    chart_data: list[ChartSeries] = Field(default_factory=list)
    warnings: list[WarningRecord] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Literature Agent (Member 3)
# ---------------------------------------------------------------------------


class CitationRecord(CanonicalModel):
    """Immutable verified citation entry keyed by source_id (SRC_###)."""

    source_id: str = Field(..., pattern=r"^SRC_\d{3,}$")
    title: str = Field(..., min_length=1)
    authors: list[str] = Field(default_factory=list)
    publication_year: int | None = Field(default=None, ge=1000, le=2200)
    doi: str | None = None
    url: str | None = None
    abstract: str | None = None
    provider: str = Field(..., min_length=1)
    is_doi_verified: bool = False
    is_full_text: bool = False
    relevance_score: float | None = Field(default=None, ge=0.0, le=1.0)


class PaperRecord(CanonicalModel):
    """Normalized scholarly paper metadata returned by literature retrieval."""

    title: str = Field(..., min_length=1)
    authors: list[str] = Field(default_factory=list)
    publication_year: int | None = Field(default=None, ge=1000, le=2200)
    doi: str | None = None
    url: str | None = None
    abstract: str | None = None
    venue: str | None = None
    provider: str = Field(..., min_length=1)
    is_doi_verified: bool = False
    is_full_text: bool = False
    relevance_score: float | None = Field(default=None, ge=0.0, le=1.0)


class LiteratureSummary(CanonicalModel):
    """Synthesized literature context stored inside ResearchState."""

    summary: str = ""
    key_findings: list[str] = Field(default_factory=list)
    research_gaps: list[str] = Field(default_factory=list)
    coverage_notes: list[str] = Field(default_factory=list)
    abstract_only_count: int = Field(default=0, ge=0)
    full_text_count: int = Field(default=0, ge=0)


class LiteratureResult(CanonicalModel):
    """Structured output of the Literature Agent."""

    papers: list[PaperRecord] = Field(default_factory=list)
    citations: list[CitationRecord] = Field(default_factory=list)
    summary: LiteratureSummary = Field(default_factory=LiteratureSummary)
    warnings: list[WarningRecord] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Hypothesis Agent (Member 1)
# ---------------------------------------------------------------------------


class AnalysisPlan(CanonicalModel):
    """Planned statistical analysis plan bound to a hypothesis revision."""

    revision_number: int = Field(default=0, ge=0)
    methods: list[StatisticalMethodId] = Field(default_factory=list)
    alpha: float = Field(default=0.05, gt=0.0, lt=1.0)
    alternative: Literal["two-sided", "greater", "less"] = "two-sided"
    rationale: str = ""
    assumptions_to_check: list[str] = Field(default_factory=list)
    is_exploratory: bool = False


class HypothesisSpec(CanonicalModel):
    """Structured output of the Hypothesis Agent (immutable per revision)."""

    revision_number: int = Field(default=0, ge=0)
    h0: str = Field(..., min_length=1, description="Null hypothesis statement.")
    h1: str = Field(..., min_length=1, description="Alternative hypothesis statement.")
    alternative: Literal["two-sided", "greater", "less"] = "two-sided"
    independent_vars: list[str] = Field(default_factory=list)
    dependent_var: str | None = None
    confounders: list[str] = Field(default_factory=list)
    alpha: float = Field(default=0.05, gt=0.0, lt=1.0)
    method_plan: AnalysisPlan = Field(default_factory=AnalysisPlan)
    assumptions: list[str] = Field(default_factory=list)
    is_testable: bool = True
    untestable_reason: str | None = None
    supporting_source_ids: list[str] = Field(default_factory=list)
    rationale: str = ""


# ---------------------------------------------------------------------------
# Experiment Agent (Member 2 — deterministic Python only)
# ---------------------------------------------------------------------------


class ConfidenceInterval(CanonicalModel):
    """Lower/upper confidence interval bounds (None if non-finite or uncomputed)."""

    level: float = Field(default=0.95, gt=0.0, lt=1.0)
    lower: float | None = None
    upper: float | None = None


class AssumptionCheck(CanonicalModel):
    """Result of a statistical assumption check (normality, homoscedasticity, etc.)."""

    name: str = Field(..., min_length=1)
    test_name: str | None = None
    statistic: float | None = None
    p_value: float | None = Field(default=None, ge=0.0, le=1.0)
    passed: bool | None = None
    note: str = ""


class StatisticalTestResult(CanonicalModel):
    """Structured numeric result from an allowlisted statistical method."""

    method_id: StatisticalMethodId
    variables: list[str] = Field(default_factory=list)
    sample_size: int | None = Field(default=None, ge=0)
    statistic_name: str | None = None
    statistic_value: float | None = None
    p_value: float | None = Field(default=None, ge=0.0, le=1.0)
    alpha: float | None = Field(default=0.05, gt=0.0, lt=1.0)
    reject_null: bool | None = None
    effect_size_name: str | None = None
    effect_size_value: float | None = None
    confidence_interval: ConfidenceInterval | None = None
    extra_metrics: dict[str, Any] = Field(default_factory=dict)
    warnings: list[str] = Field(default_factory=list)


class RegressionMetrics(CanonicalModel):
    """Summary metrics for OLS / linear regression models."""

    r_squared: float | None = None
    adj_r_squared: float | None = None
    f_statistic: float | None = None
    f_p_value: float | None = Field(default=None, ge=0.0, le=1.0)
    robust_se_used: bool = False
    coefficients: dict[str, float | None] = Field(default_factory=dict)
    std_errors: dict[str, float | None] = Field(default_factory=dict)
    p_values: dict[str, float | None] = Field(default_factory=dict)
    vif: dict[str, float | None] = Field(default_factory=dict)
    residual_diagnostics: dict[str, Any] = Field(default_factory=dict)


class ExperimentResult(CanonicalModel):
    """Structured output of the Experiment Agent (immutable per revision)."""

    revision_number: int = Field(default=0, ge=0)
    hypothesis_revision: int = Field(default=0, ge=0)
    tests: list[StatisticalTestResult] = Field(default_factory=list)
    regression_metrics: RegressionMetrics | None = None
    assumption_checks: list[AssumptionCheck] = Field(default_factory=list)
    effect_sizes: dict[str, float | None] = Field(default_factory=dict)
    confidence_intervals: dict[str, ConfidenceInterval] = Field(default_factory=dict)
    chart_data: list[ChartSeries] = Field(default_factory=list)
    reproducibility: ReproducibilityMeta = Field(default_factory=ReproducibilityMeta)
    warnings: list[WarningRecord] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Critic Agent (Member 1)
# ---------------------------------------------------------------------------


class CriticIssue(CanonicalModel):
    """Individual methodological, statistical, or citation issue flagged by Critic."""

    code: str = Field(..., min_length=1)
    category: str = Field(..., min_length=1)
    severity: SeverityLevel = SeverityLevel.WARNING
    description: str = Field(..., min_length=1)
    evidence: str | None = None
    suggested_fix: str | None = None
    detected_by_rule: bool = False


class CriticReview(CanonicalModel):
    """Structured output of the Critic Agent (immutable per revision)."""

    revision_number: int = Field(default=0, ge=0)
    decision: CriticDecision
    strengths: list[str] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    issues: list[CriticIssue] = Field(default_factory=list)
    revision_instructions: str | None = None
    confidence_note: str = ""


# ---------------------------------------------------------------------------
# Report Agent (Member 3)
# ---------------------------------------------------------------------------


class ReportSection(CanonicalModel):
    """Single canonical section of the 16-section scientific Markdown report."""

    section_number: int = Field(..., ge=1, le=16)
    heading: str = Field(..., min_length=1)
    content_markdown: str = ""


class ReportArtifact(CanonicalModel):
    """Structured output of the Report Agent."""

    title: str = Field(..., min_length=1)
    sections: list[ReportSection] = Field(default_factory=list)
    markdown_path: str | None = None
    citation_ids_used: list[str] = Field(default_factory=list)
    is_limited: bool = False
    limitations_summary: list[str] = Field(default_factory=list)

    @field_validator("citation_ids_used")
    @classmethod
    def _validate_source_ids(cls, values: list[str]) -> list[str]:
        import re

        pattern = re.compile(r"^SRC_\d{3,}$")
        for sid in values:
            if not pattern.match(sid):
                raise ValueError(f"Invalid citation source_id format: {sid!r}")
        return values
