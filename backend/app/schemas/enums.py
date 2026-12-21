"""Canonical enums shared across backend, SQLite, SSE, and frontend."""

from __future__ import annotations

from enum import StrEnum


class AgentId(StrEnum):
    """Identifiers for the seven specialized research agents."""

    RESEARCH_LEAD = "research_lead"
    LITERATURE = "literature"
    DATA = "data"
    HYPOTHESIS = "hypothesis"
    EXPERIMENT = "experiment"
    CRITIC = "critic"
    REPORT = "report"


class AgentStatus(StrEnum):
    """Lifecycle status of an individual agent execution."""

    PENDING = "PENDING"
    RUNNING = "RUNNING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    REVISION_REQUIRED = "REVISION_REQUIRED"
    SKIPPED = "SKIPPED"


class SessionStatus(StrEnum):
    """Lifecycle status of a research session."""

    CREATED = "CREATED"
    PENDING = "PENDING"
    RUNNING = "RUNNING"
    COMPLETED = "COMPLETED"
    COMPLETED_WITH_LIMITATIONS = "COMPLETED_WITH_LIMITATIONS"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"
    FAILED = "FAILED"


class CriticDecision(StrEnum):
    """Decision returned by the Critic Agent for workflow routing."""

    APPROVED = "APPROVED"
    REVISE_HYPOTHESIS = "REVISE_HYPOTHESIS"
    REVISE_EXPERIMENT = "REVISE_EXPERIMENT"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"
    FAILED = "FAILED"


class DatasetSourceType(StrEnum):
    """Provenance category of a session dataset."""

    UPLOADED_CSV = "UPLOADED_CSV"
    SYNTHETIC = "SYNTHETIC"


class EventType(StrEnum):
    """Canonical Server-Sent Event (SSE) types."""

    RESEARCH_STARTED = "research_started"
    AGENT_STARTED = "agent_started"
    AGENT_PROGRESS = "agent_progress"
    AGENT_COMPLETED = "agent_completed"
    AGENT_FAILED = "agent_failed"
    REVISION_REQUESTED = "revision_requested"
    RESEARCH_COMPLETED = "research_completed"
    RESEARCH_FAILED = "research_failed"


class SeverityLevel(StrEnum):
    """Severity classification for warnings and Critic issues."""

    INFO = "INFO"
    WARNING = "WARNING"
    ERROR = "ERROR"
    CRITICAL = "CRITICAL"


class StatisticalMethodId(StrEnum):
    """Allowlisted deterministic statistical methods (architecture.md Section 9)."""

    DESCRIPTIVE_STATS = "descriptive_stats"
    PEARSON_CORRELATION = "pearson_correlation"
    SPEARMAN_CORRELATION = "spearman_correlation"
    OLS_REGRESSION = "ols_regression"
    INDEPENDENT_T_TEST = "independent_t_test"
    ONE_WAY_ANOVA = "one_way_anova"
    WELCH_ANOVA = "welch_anova"
    KRUSKAL_WALLIS = "kruskal_wallis"
    SIMPLE_LINEAR_REGRESSION = "simple_linear_regression"
    MULTIPLE_LINEAR_REGRESSION = "multiple_linear_regression"


class SyntheticPreset(StrEnum):
    """Supported synthetic dataset generator presets."""

    EDUCATION = "education"
    ENVIRONMENT = "environment"
    FOOD_SCIENCE = "food_science"
    CUSTOM = "custom"


class NoiseLevel(StrEnum):
    """Noise levels for synthetic dataset generation."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
