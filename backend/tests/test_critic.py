"""Planted-error evaluation tests for the Critic Agent (ORCH-05)."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path
from typing import Any

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.agents.critic import run_critic, run_deterministic_checks  # noqa: E402
from app.schemas import (  # noqa: E402
    AgentId,
    AgentStatus,
    AssumptionCheck,
    CitationRecord,
    CriticDecision,
    CriticReview,
    EventType,
    ExperimentResult,
    HypothesisSpec,
    LLMMetadata,
    ResearchPlan,
    StatisticalMethodId,
    StatisticalTestResult,
    create_initial_state,
)
from app.services.llm import LLMTransientError, StructuredLLMResult  # noqa: E402


class _FakeLLMProvider:
    def __init__(self, result: CriticReview | None = None, error: Exception | None = None) -> None:
        self.provider_name = "fake"
        self._result = result
        self._error = error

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
        if self._error is not None:
            raise self._error
        assert self._result is not None
        meta = LLMMetadata(
            agent_id=agent_id,
            provider="fake",
            model="fake-model",
            latency_ms=6,
            total_tokens=70,
            succeeded=True,
        )
        return StructuredLLMResult(parsed=self._result, metadata=meta, attempts=[meta])


def _make_clean_state():
    state = create_initial_state(
        research_question="Is studytime associated with final math grade G3?"
    )
    state.research_plan = ResearchPlan(domain="Education", is_supported=True)
    state.verified_citations = [
        CitationRecord(
            source_id="SRC_001",
            title="Study Habits and Grades",
            doi="10.1000/valid.doi.2023",
            provider="openalex",
            is_doi_verified=True,
        )
    ]
    state.hypotheses.append(
        HypothesisSpec(
            h0="There is no association between studytime and G3.",
            h1="There is a non-zero association between studytime and G3.",
            independent_vars=["studytime"],
            dependent_var="G3",
            alpha=0.05,
            is_testable=True,
            supporting_source_ids=["SRC_001"],
            rationale="Observational analysis; associational framing only.",
        )
    )
    state.experiment_results.append(
        ExperimentResult(
            tests=[
                StatisticalTestResult(
                    method_id=StatisticalMethodId.SPEARMAN_CORRELATION,
                    variables=["studytime", "G3"],
                    sample_size=395,
                    statistic_name="rho",
                    statistic_value=0.12,
                    p_value=0.017,
                    alpha=0.05,
                    reject_null=True,
                )
            ],
            assumption_checks=[
                AssumptionCheck(name="monotonicity", passed=True, note="Checked via scatter plot.")
            ],
        )
    )
    return state


class TestCriticAgent(unittest.TestCase):
    def test_clean_state_can_be_approved(self) -> None:
        state = _make_clean_state()
        self.assertEqual(run_deterministic_checks(state), [])

        llm = _FakeLLMProvider(
            result=CriticReview(
                decision=CriticDecision.APPROVED,
                strengths=["Verified DOI, consistent p-value, non-causal framing."],
            )
        )
        out = run_critic(state, llm)

        self.assertEqual(len(state.critic_feedback), 0)  # caller state untouched
        self.assertEqual(out.agent_statuses[AgentId.CRITIC], AgentStatus.COMPLETED)
        self.assertEqual(out.critic_decision, CriticDecision.APPROVED)
        self.assertEqual(len(out.critic_feedback), 1)
        self.assertEqual(out.execution_history[-1].event_type, EventType.AGENT_COMPLETED)

    def test_planted_fake_doi_is_flagged(self) -> None:
        state = _make_clean_state()
        state.verified_citations.append(
            CitationRecord(
                source_id="SRC_002",
                title="Suspicious Paper",
                doi="not-a-valid-doi",
                provider="openalex",
                is_doi_verified=False,
            )
        )
        codes = {i.code for i in run_deterministic_checks(state)}
        self.assertIn("MALFORMED_DOI", codes)

    def test_planted_mismatched_pvalue_blocks_llm_approval(self) -> None:
        state = _make_clean_state()
        state.experiment_results[0].tests[0].p_value = 0.25
        state.experiment_results[0].tests[0].reject_null = True  # WRONG: 0.25 >= 0.05

        llm = _FakeLLMProvider(
            result=CriticReview(decision=CriticDecision.APPROVED)  # LLM wrongly tries to approve
        )
        out = run_critic(state, llm)

        self.assertEqual(out.critic_decision, CriticDecision.REVISE_EXPERIMENT)
        self.assertIn("P_VALUE_DECISION_MISMATCH", {i.code for i in out.critic_feedback[0].issues})

    def test_planted_causal_overclaim_blocks_llm_approval(self) -> None:
        state = _make_clean_state()
        state.hypotheses[0].h1 = "More study time directly causes higher final grades."

        llm = _FakeLLMProvider(
            result=CriticReview(decision=CriticDecision.APPROVED)
        )
        out = run_critic(state, llm)

        self.assertEqual(out.critic_decision, CriticDecision.REVISE_HYPOTHESIS)
        self.assertIn("CAUSAL_OVERCLAIM", {i.code for i in out.critic_feedback[0].issues})

    def test_untestable_hypothesis_forces_insufficient_data(self) -> None:
        state = _make_clean_state()
        state.hypotheses[0].is_testable = False
        state.hypotheses[0].untestable_reason = "Required column missing."

        llm = _FakeLLMProvider(result=CriticReview(decision=CriticDecision.APPROVED))
        out = run_critic(state, llm)

        self.assertEqual(out.critic_decision, CriticDecision.INSUFFICIENT_DATA)
        self.assertIn("UNTESTABLE_HYPOTHESIS", {i.code for i in out.critic_feedback[0].issues})

    def test_llm_failure_records_failed_decision_without_fabricating_review(self) -> None:
        state = _make_clean_state()
        llm = _FakeLLMProvider(error=LLMTransientError("LLM timeout"))

        out = run_critic(state, llm)

        self.assertEqual(out.agent_statuses[AgentId.CRITIC], AgentStatus.FAILED)
        self.assertEqual(out.critic_decision, CriticDecision.FAILED)
        self.assertEqual(len(out.critic_feedback), 0)
        self.assertEqual(out.errors[0].code, "CRITIC_LLM_FAILED")


if __name__ == "__main__":
    unittest.main()
