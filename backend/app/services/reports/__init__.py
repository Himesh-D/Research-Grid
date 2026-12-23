"""Public exports for Research Grid scientific report renderer (REPORT-01)."""

from .renderer import CANONICAL_HEADINGS, build_canonical_sections, render_markdown_report

__all__ = [
    "CANONICAL_HEADINGS",
    "build_canonical_sections",
    "render_markdown_report",
]
