"""Unit tests for canonical Research Grid Pydantic v2 schemas (ORCH-01)."""

from __future__ import annotations

import json
import math
import sys
import unittest
from pathlib import Path

from pydantic import ValidationError

# Ensure backend/ is importable whether run via unittest or pytest
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.schemas import (  # noqa: E402
    AgentId,
    AgentStatus,
    CitationRecord,
    ConfidenceInterval,
    CriticDecision,
    CriticReview,
    DatasetSourceType,
    ErrorDetail,
    ErrorEnvelope,
    EventType,
    ExecutionEvent,
    ExperimentResult,
    HypothesisSpec,
    ReportArtifact,
    ReportSection,
    ResearchState,
    SessionStatus,
    StatisticalMethodId,
    StatisticalTestResult,
    create_initial_state,
)


class TestCanonicalEnums(unittest.TestCase):
    def test_agent_ids_match_contract(self) -> None:
        self.assertEqual(
            [a.value for a in AgentId],
            [
                "research_lead",
                "literature",
                "data",
                "hypothesis",
                "experiment",
                "critic",
                "report",
            ],
        )

    def test_status_enums_match_contract(self) -> None:
        self.assertEqual(
            {s.value for s in AgentStatus},
            {
                "PENDING",
                "RUNNING",
                "DIAGNOSING",
                "RECOVERING",
                "RETRYING",
                "COMPLETED",
                "FAILED",
                "REVISION_REQUIRED",
                "SKIPPED",
            },
        )
        self.assertEqual(
            {s.value for s in SessionStatus},
            {
                "CREATED",
                "QUEUED",
                "PENDING",
                "RUNNING",
                "DIAGNOSING",
                "RECOVERING",
                "RETRYING",
                "WAITING_FOR_USER",
                "INTERRUPTED",
                "COMPLETED",
                "COMPLETED_WITH_LIMITATIONS",
                "INSUFFICIENT_DATA",
                "FAILED",
            },
        )
        self.assertEqual(
            {d.value for d in CriticDecision},
            {
                "APPROVED",
                "REVISE_HYPOTHESIS",
                "REVISE_EXPERIMENT",
                "INSUFFICIENT_DATA",
                "FAILED",
            },
        )
        self.assertEqual(
            {t.value for t in DatasetSourceType},
            {"UPLOADED_CSV", "SYNTHETIC"},
        )


class TestJsonSafetyAndValidation(unittest.TestCase):
    def test_nan_and_inf_sanitized_to_none_and_valid_json(self) -> None:
        result = StatisticalTestResult(
            method_id=StatisticalMethodId.PEARSON_CORRELATION,
            variables=["study_time", "grade"],
            sample_size=100,
            statistic_name="r",
            statistic_value=math.nan,
            p_value=float("inf"),
            effect_size_value=float("-inf"),
            confidence_interval=ConfidenceInterval(
                level=0.95,
                lower=float("nan"),
                upper=float("inf"),
            ),
            extra_metrics={"nested": [1.0, math.nan, {"bad": math.inf}]},
        )

        self.assertIsNone(result.statistic_value)
        self.assertIsNone(result.p_value)
        self.assertIsNone(result.effect_size_value)
        self.assertIsNotNone(result.confidence_interval)
        self.assertIsNone(result.confidence_interval.lower)
        self.assertIsNone(result.confidence_interval.upper)
        self.assertEqual(result.extra_metrics["nested"], [1.0, None, {"bad": None}])

        raw_json = result.model_dump_json()
        parsed = json.loads(raw_json, parse_constant=lambda c: (_ for _ in ()).throw(ValueError(c)))
        self.assertIsNone(parsed["statistic_value"])
        self.assertIsNone(parsed["p_value"])

    def test_extra_fields_rejected(self) -> None:
        with self.assertRaises(ValidationError):
            ErrorDetail(code="BAD_INPUT", message="Invalid", unexpected_field=True)  # type: ignore[call-arg]

    def test_citation_source_id_pattern(self) -> None:
        valid = CitationRecord(source_id="SRC_001", title="Sample Paper", provider="openalex")
        self.assertEqual(valid.source_id, "SRC_001")

        with self.assertRaises(ValidationError):
            CitationRecord(source_id="FAKE_1", title="Invalid ID", provider="openalex")

        with self.assertRaises(ValidationError):
            ReportArtifact(title="Report", citation_ids_used=["SRC_001", "BAD_ID"])

    def test_statistical_bounds(self) -> None:
        with self.assertRaises(ValidationError):
            HypothesisSpec(h0="No effect", h1="Effect exists", alpha=1.5)

        with self.assertRaises(ValidationError):
            StatisticalTestResult(method_id=StatisticalMethodId.OLS_REGRESSION, p_value=1.2)

        with self.assertRaises(ValidationError):
            ReportSection(section_number=17, heading="Invalid Section")


class TestResearchStateAndEnvelopes(unittest.TestCase):
    def test_create_initial_state_defaults(self) -> None:
        state = create_initial_state(
            research_question="Does study time correlate with final grade?",
            dataset_source_type=DatasetSourceType.SYNTHETIC,
            dataset_ref="storage/sessions/abc/raw/synth.csv",
        )
        self.assertEqual(state.session_status, SessionStatus.CREATED)
        self.assertEqual(state.revision_count, 0)
        self.assertEqual(state.max_revisions, 2)
        self.assertTrue(state.reproducibility.is_synthetic)
        self.assertEqual(len(state.agent_statuses), 7)
        self.assertTrue(all(v == AgentStatus.PENDING for v in state.agent_statuses.values()))
        self.assertTrue(state.created_at.endswith("Z"))

    def test_state_round_trip_json(self) -> None:
        state = create_initial_state(research_question="Test question?")
        state.experiment_results.append(ExperimentResult(revision_number=0))
        state.critic_feedback.append(
            CriticReview(revision_number=0, decision=CriticDecision.APPROVED)
        )
        dumped = state.model_dump_json()
        restored = ResearchState.model_validate_json(dumped)
        self.assertEqual(restored.session_id, state.session_id)
        self.assertEqual(restored.critic_feedback[0].decision, CriticDecision.APPROVED)

    def test_error_envelope_and_sse_event(self) -> None:
        envelope = ErrorEnvelope(
            error=ErrorDetail(
                code="INVALID_DATASET",
                message="Uploaded file exceeds max size.",
                details={"max_mb": 20},
            )
        )
        self.assertEqual(envelope.error.code, "INVALID_DATASET")

        event = ExecutionEvent(
            session_id="sess-1",
            agent_id=AgentId.EXPERIMENT,
            event_type=EventType.AGENT_COMPLETED,
            status=AgentStatus.COMPLETED,
            summary="Executed OLS regression.",
        )
        self.assertTrue(event.event_id.startswith("evt_"))
        self.assertIsNone(event.error)


if __name__ == "__main__":
    unittest.main()
