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
    DIAGNOSING = "DIAGNOSING"
    RECOVERING = "RECOVERING"
    RETRYING = "RETRYING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    REVISION_REQUIRED = "REVISION_REQUIRED"
    SKIPPED = "SKIPPED"


class SessionStatus(StrEnum):
    """Lifecycle status of a research session."""

    CREATED = "CREATED"
    QUEUED = "QUEUED"
    PENDING = "PENDING"
    RUNNING = "RUNNING"
    DIAGNOSING = "DIAGNOSING"
    RECOVERING = "RECOVERING"
    RETRYING = "RETRYING"
    WAITING_FOR_USER = "WAITING_FOR_USER"
    INTERRUPTED = "INTERRUPTED"
    COMPLETED = "COMPLETED"
    COMPLETED_WITH_LIMITATIONS = "COMPLETED_WITH_LIMITATIONS"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"
    FAILED = "FAILED"


class ErrorCategory(StrEnum):
    """Structured failure categories for deterministic recovery routing."""

    PROVIDER_RATE_LIMIT = "PROVIDER_RATE_LIMIT"
    PROVIDER_UNAVAILABLE = "PROVIDER_UNAVAILABLE"
    PROVIDER_AUTHENTICATION_ERROR = "PROVIDER_AUTHENTICATION_ERROR"
    PROVIDER_TIMEOUT = "PROVIDER_TIMEOUT"
    STRUCTURED_OUTPUT_INVALID = "STRUCTURED_OUTPUT_INVALID"
    DATASET_PARSE_ERROR = "DATASET_PARSE_ERROR"
    DATASET_SCHEMA_MISMATCH = "DATASET_SCHEMA_MISMATCH"
    COLUMN_NOT_FOUND = "COLUMN_NOT_FOUND"
    INVALID_NUMERIC_TYPE = "INVALID_NUMERIC_TYPE"
    MISSING_VALUES_UNHANDLED = "MISSING_VALUES_UNHANDLED"
    INSUFFICIENT_SAMPLE_SIZE = "INSUFFICIENT_SAMPLE_SIZE"
    CONSTANT_VARIABLE = "CONSTANT_VARIABLE"
    INVALID_METHOD_PARAMETERS = "INVALID_METHOD_PARAMETERS"
    UNSUPPORTED_STATISTICAL_METHOD = "UNSUPPORTED_STATISTICAL_METHOD"
    STATISTICAL_ASSUMPTION_VIOLATION = "STATISTICAL_ASSUMPTION_VIOLATION"
    NUMERICAL_INSTABILITY = "NUMERICAL_INSTABILITY"
    SINGULAR_MATRIX = "SINGULAR_MATRIX"
    MULTICOLLINEARITY = "MULTICOLLINEARITY"
    LITERATURE_SERVICE_UNAVAILABLE = "LITERATURE_SERVICE_UNAVAILABLE"
    DATABASE_ERROR = "DATABASE_ERROR"
    INTERNAL_EXECUTION_ERROR = "INTERNAL_EXECUTION_ERROR"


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
    RESEARCH_COMPLETED_WITH_LIMITATIONS = "research_completed_with_limitations"
    RESEARCH_FAILED = "research_failed"
    RESEARCH_RESUMED = "research_resumed"
    RESEARCH_WAITING_FOR_USER = "research_waiting_for_user"
    OPERATION_STARTED = "operation_started"
    OPERATION_COMPLETED = "operation_completed"
    OPERATION_FAILED = "operation_failed"
    METHOD_VALIDATION_FAILED = "method_validation_failed"
    METHOD_EXECUTION_FAILED = "method_execution_failed"
    FAILURE_DETECTED = "failure_detected"
    DIAGNOSIS_STARTED = "diagnosis_started"
    DIAGNOSIS_COMPLETED = "diagnosis_completed"
    RECOVERY_STARTED = "recovery_started"
    RECOVERY_ACTION_SELECTED = "recovery_action_selected"
    UPSTREAM_AGENT_REACTIVATED = "upstream_agent_reactivated"
    DATASET_REVALIDATED = "dataset_revalidated"
    HYPOTHESIS_REVISION_REQUESTED = "hypothesis_revision_requested"
    RETRY_SCHEDULED = "retry_scheduled"
    RETRY_STARTED = "retry_started"
    RETRY_COMPLETED = "retry_completed"
    RETRY_FAILED = "retry_failed"
    RECOVERY_SUCCEEDED = "recovery_succeeded"
    RECOVERY_EXHAUSTED = "recovery_exhausted"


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
