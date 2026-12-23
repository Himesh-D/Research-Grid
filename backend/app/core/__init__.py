"""Core backend configuration and canonical error handling (API-01)."""

from .config import AppSettings
from .errors import APIError, error_response, register_exception_handlers

__all__ = [
    "APIError",
    "AppSettings",
    "error_response",
    "register_exception_handlers",
]
