"""Immutable [SRC_###] citation registry and validation utilities (LIT-02)."""

from __future__ import annotations

import re

from app.schemas import CitationRecord, PaperRecord

from .client import deduplicate_papers

_SOURCE_ID_RE = re.compile(r"\[(SRC_\d{3,})\]")


class CitationValidationError(ValueError):
    """Raised when text references a [SRC_###] ID absent from the verified registry."""


def build_citation_registry(papers: list[PaperRecord]) -> list[CitationRecord]:
    """Convert deduplicated PaperRecords into immutable [SRC_###] CitationRecords."""
    unique_papers = deduplicate_papers(papers)
    registry: list[CitationRecord] = []
    for idx, paper in enumerate(unique_papers, start=1):
        source_id = f"SRC_{idx:03d}"
        registry.append(
            CitationRecord(
                source_id=source_id,
                title=paper.title,
                authors=list(paper.authors),
                publication_year=paper.publication_year,
                doi=paper.doi,
                url=paper.url,
                abstract=paper.abstract,
                provider=paper.provider,
                is_doi_verified=paper.is_doi_verified,
                is_full_text=paper.is_full_text,
                relevance_score=paper.relevance_score,
            )
        )
    return registry


def extract_source_ids(text: str) -> list[str]:
    """Extract unique [SRC_###] citation IDs referenced inside Markdown text."""
    seen: set[str] = set()
    ordered: list[str] = []
    for match in _SOURCE_ID_RE.findall(text):
        if match not in seen:
            seen.add(match)
            ordered.append(match)
    return ordered


def validate_citation_references(
    text: str,
    registry: list[CitationRecord],
) -> list[str]:
    """Validate that every [SRC_###] token exists in the registry; return used IDs."""
    valid_ids = {c.source_id for c in registry}
    used_ids = extract_source_ids(text)
    unknown = [sid for sid in used_ids if sid not in valid_ids]
    if unknown:
        raise CitationValidationError(
            "Report references unknown citation ID(s): " + ", ".join(unknown)
        )
    return used_ids


def format_bibliography_entry(record: CitationRecord) -> str:
    """Render one deterministic bibliography entry strictly from CitationRecord."""
    authors = ", ".join(record.authors) if record.authors else "Unknown authors"
    year = str(record.publication_year) if record.publication_year else "n.d."
    doi_part = (
        f" DOI: {record.doi} ({'verified' if record.is_doi_verified else 'unverified'})."
        if record.doi
        else " DOI: not available."
    )
    access_label = "full text" if record.is_full_text else "metadata/abstract only"
    return f"- **[{record.source_id}]** {authors} ({year}). *{record.title}*.{doi_part} [{access_label}; source: {record.provider}]"
