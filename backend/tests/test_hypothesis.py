"""Unit tests for the Hypothesis Agent (ORCH-04)."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path
from typing import Any

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.agents.hypothesis import run_hypothesis  # noqa: E402
from app.schemas import (  # noqa: E402
    AgentId,
    AgentStatus,
    AnalysisPlan,
    CitationRecord,
    ColumnProfile,
    CriticDecision,
    CriticIssue,
    CriticReview,
    DatasetProfile,
    DatasetSourceType,
    EventType,
    HypothesisSpec,
    LLMMetadata,
    LiteratureSummary,
    ResearchPlan,
    SeverityLevel,
    StatisticalMethodId,
    create_initial_state,
)
from app.services.llm import LLMTransientError, StructuredLLMResult  # noqa: E402


class _FakeLLMProvider:
    def __init__(self, result: HypothesisSpec | None = None, error: Exception | None = None) -> None:
        self.provider_name = "fake"
        self._result = result
        self._error = error
        self.calls: list[dict[str, Any]] = []

    def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        schema: type[Any],
        temperature: float | None = None,
        max_tokens: int | None = None,
        timeout_s: float | None = None,
        agent_id: AgentId | None = None,
        revision_number: int = 0,
    ) -> StructuredLLMResult[Any]:
        self.calls.append(
            {
                "system_prompt": system_prompt,
                "user_prompt": user_prompt,
                "schema": schema,
                "agent_id": agent_id,
                "revision_number": revision_number,
            }
        )
        if self._error is not None:
            raise self._error
        assert self._result is not None
        meta = LLMMetadata(
            agent_id=agent_id,
            provider="fake",
            model="fake-model",
            latency_ms=4,
            total_tokens=60,
            succeeded=True,
        )
        return StructuredLLMResult(parsed=self._result, metadata=meta, attempts=[meta])


def _make_base_state():
    state = create_initial_state(
        research_question="Is studytime associated with final math grade G3?"
    )
    state.research_plan = ResearchPlan(
        domain="Education",
        objectives=["Evaluate association between studytime and G3."],
        is_supported=True,
    )
    state.dataset_profile = DatasetProfile(
        filename="student_perf.csv",
        source_type=DatasetSourceType.UPLOADED_CSV,
        row_count=395,
        col_count=2,
        columns=[
            ColumnProfile(
                name="studytime", dtype="int64", non_null_count=395, missing_count=0,
                missing_ratio=0.0, unique_count=4,
            ),
            ColumnProfile(
                name="G3", dtype="int64", non_null_count=395, missing_count=0,
                missing_ratio=0.0, unique_count=18,
            ),
        ],
    )
    state.literature_findings = LiteratureSummary(summary="Prior studies report modest positive associations.")
    state.verified_citations = [
        CitationRecord(
            source_id="SRC_001",
            title="Study Time and Academic Performance",
            publication_year=2023,
            provider="openalex",
            is_doi_verified=True,
        )
    ]
    return state


class TestHypothesisAgent(unittest.TestCase):
    def test_testable_hypothesis_appends_history_and_sets_plan(self) -> None:
        state = _make_base_state()
        spec = HypothesisSpec(
            h0="There is no correlation between studytime and G3.",
            h1="There is a non-zero correlation between studytime and G3.",
            independent_vars=["studytime"],
            dependent_var="G3",
            confounders=["absences"],
            alpha=0.05,
            method_plan=AnalysisPlan(
                methods=[StatisticalMethodId.SPEARMAN_CORRELATION],
                alpha=0.05,
                rationale="Ordinal studytime variable.",
            ),
            assumptions=["Independent observations"],
            is_testable=True,
            supporting_source_ids=["SRC_001"],
        )
        llm = _FakeLLMProvider(result=spec)

        out = run_hypothesis(state, llm)

        self.assertEqual(len(state.hypotheses), 0)  # caller state not mutated
        self.assertEqual(out.agent_statuses[AgentId.HYPOTHESIS], AgentStatus.COMPLETED)
        self.assertEqual(len(out.hypotheses), 1)
        self.assertTrue(out.hypotheses[0].is_testable)
        self.assertEqual(out.statistical_analysis_plan.methods, [StatisticalMethodId.SPEARMAN_CORRELATION])  # type: ignore[union-attr]
        self.assertEqual(out.hypotheses[0].supporting_source_ids, ["SRC_001"])
        self.assertEqual(
            [e.event_type for e in out.execution_history],
            [EventType.AGENT_STARTED, EventType.AGENT_COMPLETED],
        )

    def test_unknown_variable_and_unverified_citation_are_caught(self) -> None:
        state = _make_base_state()
        spec = HypothesisSpec(
            h0="No association between sleep_hours and G3.",
            h1="Association between sleep_hours and G3.",
            independent_vars=["sleep_hours"],  # not in dataset_profile
            dependent_var="G3",
            alpha=0.05,
            is_testable=True,
            supporting_source_ids=["SRC_001", "SRC_999"],  # SRC_999 not verified
        )
        llm = _FakeLLMProvider(result=spec)

        out = run_hypothesis(state, llm)

        self.assertFalse(out.hypotheses[0].is_testable)
        self.assertEqual(out.hypotheses[0].supporting_source_ids, ["SRC_001"])
        codes = {w.code for w in out.warnings}
        self.assertIn("UNVERIFIED_HYPOTHESIS_CITATION_REMOVED", codes)
        self.assertIn("UNKNOWN_HYPOTHESIS_VARIABLE", codes)
        self.assertIn("UNTESTABLE_HYPOTHESIS", codes)

    def test_revision_preserves_prior_hypothesis_and_includes_critic_feedback(self) -> None:
        state = _make_base_state()
        prior = HypothesisSpec(
            revision_number=0,
            h0="Initial H0",
            h1="Initial H1",
            independent_vars=["studytime"],
            dependent_var="G3",
            is_testable=True,
        )
        state.hypotheses.append(prior)
        state.revision_count = 1
        state.critic_feedback.append(
            CriticReview(
                revision_number=0,
                decision=CriticDecision.REVISE_HYPOTHESIS,
                issues=[
                    CriticIssue(
                        code="CAUSAL_OVERCLAIM",
                        category="methodology",
                        severity=SeverityLevel.ERROR,
                        description="Use associational language instead of causal wording.",
                    )
                ],
                revision_instructions="Rephrase H0/H1 as observational association.",
            )
        )

        revised = HypothesisSpec(
            revision_number=0,  # agent must sync this to state.revision_count (1)
            h0="No association between studytime and G3.",
            h1="Non-zero association between studytime and G3.",
            independent_vars=["studytime"],
            dependent_var="G3",
            is_testable=True,
        )
        llm = _FakeLLMProvider(result=revised)

        out = run_hypothesis(state, llm)

        self.assertEqual(len(out.hypotheses), 2)
        self.assertEqual(out.hypotheses[0].revision_number, 0)
        self.assertEqual(out.hypotheses[1].revision_number, 1)
        self.assertIn("CAUSAL_OVERCLAIM", llm.calls[0]["user_prompt"])

    def test_llm_failure_records_error_without_fabricating_hypothesis(self) -> None:
        state = _make_base_state()
        llm = _FakeLLMProvider(error=LLMTransientError("Provider unavailable"))

        out = run_hypothesis(state, llm)

        self.assertEqual(out.agent_statuses[AgentId.HYPOTHESIS], AgentStatus.FAILED)
        self.assertEqual(len(out.hypotheses), 0)
        self.assertEqual(len(out.errors), 1)
        self.assertEqual(out.errors[0].code, "HYPOTHESIS_LLM_FAILED")


if __name__ == "__main__":
    unittest.main()
