"""Public exports for Research Grid deterministic statistics services (STAT-01–03)."""

from .data_prep import (
    DatasetValidationError,
    compute_sha256,
    load_and_profile_csv,
    prepare_dataset,
)
from .registry import (
    METHOD_REGISTRY,
    MethodExecutionError,
    execute_statistical_method,
    get_library_versions,
)
from .synthetic import generate_synthetic_dataset

__all__ = [
    "DatasetValidationError",
    "METHOD_REGISTRY",
    "MethodExecutionError",
    "compute_sha256",
    "execute_statistical_method",
    "generate_synthetic_dataset",
    "get_library_versions",
    "load_and_profile_csv",
    "prepare_dataset",
]
