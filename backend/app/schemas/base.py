"""Shared base model and JSON-safety utilities for canonical schemas."""

from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from pydantic import BaseModel, ConfigDict, model_validator


def utc_now_iso() -> str:
    """Return the current UTC timestamp as an ISO-8601 string with Z suffix."""
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def new_uuid() -> str:
    """Return a new UUID v4 string."""
    return str(uuid4())


def sanitize_json_numbers(value: Any) -> Any:
    """Recursively replace NaN, Inf, and -Inf floats with None for valid JSON."""
    if isinstance(value, float):
        return None if not math.isfinite(value) else value
    if isinstance(value, dict):
        return {k: sanitize_json_numbers(v) for k, v in value.items()}
    if isinstance(value, list):
        return [sanitize_json_numbers(item) for item in value]
    if isinstance(value, tuple):
        return tuple(sanitize_json_numbers(item) for item in value)
    return value


class CanonicalModel(BaseModel):
    """Base Pydantic v2 model for all Research Grid shared contracts.

    Guarantees:
    - Non-finite floats (NaN, Inf, -Inf) are converted to None so serialized JSON
      never emits invalid tokens (rules.md Section 6).
    - Extra unknown fields are rejected by default to prevent contract drift.
    """

    model_config = ConfigDict(
        extra="forbid",
        populate_by_name=True,
        str_strip_whitespace=False,
        validate_assignment=True,
        ser_json_inf_nan="null",
    )

    @model_validator(mode="before")
    @classmethod
    def _sanitize_non_finite_floats(cls, data: Any) -> Any:
        return sanitize_json_numbers(data)
