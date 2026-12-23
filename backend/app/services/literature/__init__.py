"""Public exports for Research Grid literature & citation services (LIT-01–02)."""

from .citations import (
    CitationValidationError,
    build_citation_registry,
    extract_source_ids,
    format_bibliography_entry,
    validate_citation_references,
)
from .client import (
    HTTPGetFn,
    LiteratureAPIError,
    LiteratureClient,
    deduplicate_papers,
    normalize_doi,
)

__all__ = [
    "CitationValidationError",
    "HTTPGetFn",
    "LiteratureAPIError",
    "LiteratureClient",
    "build_citation_registry",
    "deduplicate_papers",
    "extract_source_ids",
    "format_bibliography_entry",
    "normalize_doi",
    "validate_citation_references",
]
