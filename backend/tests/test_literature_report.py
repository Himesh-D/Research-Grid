"""Unit tests for LIT-01..03 and REPORT-01..02."""

from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path
from typing import Any

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.agents.literature import run_literature  # noqa: E402
from app.agents.report import run_report  # noqa: E402
from app.schemas import (  # noqa: E402
    AgentId,
    AgentStatus,
    CitationRecord,
    CriticDecision,
    PaperRecord,
    SessionStatus,
    create_initial_state,
)
from app.services.literature import (  # noqa: E402
    CitationValidationError,
    LiteratureAPIError,
    LiteratureClient,
    build_citation_registry,
    deduplicate_papers,
    validate_citation_references,
)
from app.services.reports import CANONICAL_HEADINGS, render_markdown_report  # noqa: E402


class TestLiteratureAndCitations(unittest.TestCase):
    def test_dedup_by_doi_and_title_year(self) -> None:
        papers = [
            PaperRecord(title="Study Time Effects", publication_year=2022, doi="https://doi.org/10.1000/ABC", provider="openalex"),
            PaperRecord(title="Duplicate DOI", publication_year=2022, doi="10.1000/abc", provider="openalex"),
            PaperRecord(title="study time effects!", publication_year=2022, doi=None, provider="openalex"),
        ]
        deduped = deduplicate_papers(papers)
        self.assertEqual(len(deduped), 1)
        self.assertEqual(deduped[0].doi, "10.1000/abc")

    def test_citation_validator_blocks_unknown_ids(self) -> None:
        reg = build_citation_registry(
            [PaperRecord(title="Paper A", publication_year=2023, provider="openalex")]
        )
        self.assertEqual(validate_citation_references("Supported by [SRC_001].", reg), ["SRC_001"])
        with self.assertRaises(CitationValidationError):
            validate_citation_references("Fabricated [SRC_999].", reg)

    def test_literature_agent_success_and_outage_degradation(self) -> None:
        def fake_get(url: str, headers: dict[str, str], params: dict[str, Any], timeout: float) -> tuple[int, dict[str, Any]]:
            if "openalex.org" in url:
                return 200, {
                    "results": [
                        {
                            "title": "Empirical Study of Study Time",
                            "publication_year": 2023,
                            "doi": "https://doi.org/10.1000/xyz",
                            "authorships": [{"author": {"display_name": "Ada Lovelace"}}],
                            "abstract_inverted_index": {"Study": [0], "time": [1], "matters.": [2]},
                        }
                    ]
                }
            return 200, {"message": {"DOI": "10.1000/xyz"}}

        state = create_initial_state(research_question="Does study time relate to grades?")
        out = run_literature(state, lit_client=LiteratureClient(http_get=fake_get))
        self.assertEqual(out.agent_statuses[AgentId.LITERATURE], AgentStatus.COMPLETED)
        self.assertEqual(len(out.verified_citations), 1)
        self.assertTrue(out.verified_citations[0].is_doi_verified)
        self.assertFalse(out.verified_citations[0].is_full_text)

        # Outage must degrade gracefully with zero fabricated citations
        def outage_get(url: str, headers: dict[str, str], params: dict[str, Any], timeout: float) -> tuple[int, dict[str, Any]]:
            raise LiteratureAPIError("timeout")

        degraded = run_literature(state, lit_client=LiteratureClient(http_get=outage_get))
        self.assertEqual(degraded.agent_statuses[AgentId.LITERATURE], AgentStatus.COMPLETED)
        self.assertEqual(len(degraded.verified_citations), 0)
        self.assertIn("literature_unavailable", {w.code for w in degraded.warnings})


class TestReportRendererAndAgent(unittest.TestCase):
    def test_16_section_report_approved_and_limited(self) -> None:
        state = create_initial_state(research_question="Does acidity relate to wine quality?")
        state.verified_citations = [
            CitationRecord(source_id="SRC_001", title="Wine Chemistry", publication_year=2021, provider="openalex")
        ]
        state.critic_decision = CriticDecision.APPROVED

        artifact, md = render_markdown_report(state, is_limited=False)
        self.assertEqual(len(artifact.sections), len(CANONICAL_HEADINGS))
        self.assertEqual(len(artifact.sections), 16)
        self.assertIn("not computed", md)
        self.assertIn("[SRC_001]", md)

        with tempfile.TemporaryDirectory() as tmp:
            done_state, done_md = run_report(state, output_dir=tmp)
            self.assertEqual(done_state.session_status, SessionStatus.COMPLETED)
            self.assertIsNotNone(done_state.final_report_ref)
            self.assertTrue(Path(done_state.final_report_ref).exists())  # type: ignore[arg-type]
            self.assertIn("## 16. References & Reproducibility Metadata", done_md)

        state.critic_decision = CriticDecision.REVISE_EXPERIMENT
        lim_state, lim_md = run_report(state)
        self.assertEqual(lim_state.session_status, SessionStatus.COMPLETED_WITH_LIMITATIONS)
        self.assertIn("COMPLETED WITH LIMITATIONS", lim_md)


if __name__ == "__main__":
    unittest.main()
