"""Unit tests for the multi-agent workflow orchestrator (ORCH-06)."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from app.graph import (
    ResearchWorkflow,
    route_after_critic,
    route_after_parallel_sync,
    route_after_research_lead,
)
from app.schemas import (
    AgentId,
    AgentStatus,
    AnalysisPlan,
    CriticDecision,
    CriticIssue,
    CriticReview,
    DatasetSourceType,
    EventType,
    HypothesisSpec,
    LLMMetadata,
    PaperRecord,
    ResearchPlan,
    SessionStatus,
    SeverityLevel,
    StatisticalMethodId,
    create_initial_state,
)
from app.services.literature import LiteratureAPIError
from app.services.llm import StructuredLLMResult


class FakeLLMProvider:
    """Scripted LLMProvider for deterministic workflow transition testing."""

    provider_name = "fake"

    def __init__(self, responses: dict[AgentId, list[object]]) -> None:
        self._responses = {k: list(v) for k, v in responses.items()}

    def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        schema: type,
        agent_id: AgentId | None = None,
        revision_number: int = 0,
        temperature: float = 0.0,
        max_tokens: int = 1024,
        timeout_s: float = 10.0,
    ) -> StructuredLLMResult:
        queue = self._responses.get(agent_id, [])
        if not queue:
            raise AssertionError(f"Unexpected LLM call for {agent_id}")
        item = queue.pop(0) if len(queue) > 1 else queue[0]
        meta = LLMMetadata(
            provider="fake",
            model="fake-model",
            agent_id=agent_id,
            revision_number=revision_number,
            latency_ms=1,
            succeeded=True,
        )
        return StructuredLLMResult(parsed=item, metadata=meta, attempts=[meta])


class FakeLitClient:
    def __init__(self, papers: list[PaperRecord] | None = None, fail: bool = False) -> None:
        self._papers = papers or []
        self._fail = fail

    def search_papers(self, query: str, *, max_results: int = 8, verify_dois: bool = True):
        if self._fail:
            raise LiteratureAPIError("Simulated OpenAlex outage")
        return list(self._papers)


def _sample_plan(supported: bool = True) -> ResearchPlan:
    return ResearchPlan(
        domain="education",
        objectives=["Assess association between study hours and final score."],
        scope="Observational CSV analysis",
        required_tasks=["literature", "data", "hypothesis", "experiment", "critic", "report"],
        search_keywords=["study hours", "exam score"],
        is_supported=supported,
        unsupported_reason=None if supported else "Purely normative opinion question.",
    )


def _sample_hypothesis() -> HypothesisSpec:
    return HypothesisSpec(
        revision_number=0,
        h0="There is no linear association between study_hours and exam_score.",
        h1="There is a non-zero linear association between study_hours and exam_score.",
        independent_vars=["study_hours"],
        dependent_var="exam_score",
        confounders=["prior_gpa"],
        alpha=0.05,
        method_plan=AnalysisPlan(
            revision_number=0,
            methods=[StatisticalMethodId.PEARSON_CORRELATION],
            rationale="Both variables are continuous numeric columns.",
            alpha=0.05,
            is_exploratory=False,
        ),
        assumptions=["Linearity", "Normality"],
        is_testable=True,
        supporting_source_ids=["SRC_001"],
        rationale="Observational analysis; does not prove causation.",
    )


def _sample_paper() -> PaperRecord:
    return PaperRecord(
        title="Study Time and Academic Outcomes",
        authors=["A. Researcher"],
        publication_year=2024,
        doi="10.1000/testdoi123",
        url="https://example.org/paper",
        abstract="Study time is associated with exam performance.",
        provider="openalex",
        is_doi_verified=True,
        is_full_text=False,
    )


def _write_csv(path: Path) -> Path:
    rows = ["study_hours,exam_score,prior_gpa"]
    for i in range(1, 21):
        rows.append(f"{i},{45 + i * 2.5 + (i % 3)},{2.5 + (i % 5) * 0.3:.2f}")
    path.write_text("\n".join(rows), encoding="utf-8")
    return path


class TestRoutingHelpers(unittest.TestCase):
    def test_routing_rules(self) -> None:
        state = create_initial_state(research_question="Valid empirical research question?")
        state.agent_statuses[AgentId.RESEARCH_LEAD] = AgentStatus.COMPLETED
        state.research_plan = _sample_plan(supported=True)
        self.assertEqual(route_after_research_lead(state), "parallel")

        state.research_plan = _sample_plan(supported=False)
        self.assertEqual(route_after_research_lead(state), "insufficient_data")

        state.agent_statuses[AgentId.RESEARCH_LEAD] = AgentStatus.FAILED
        self.assertEqual(route_after_research_lead(state), "failed")

        state.agent_statuses[AgentId.DATA] = AgentStatus.FAILED
        self.assertEqual(route_after_parallel_sync(state), "failed")

        state.agent_statuses[AgentId.DATA] = AgentStatus.COMPLETED
        state.agent_statuses[AgentId.LITERATURE] = AgentStatus.FAILED
        self.assertEqual(route_after_parallel_sync(state), "hypothesis")

        state.critic_decision = CriticDecision.REVISE_EXPERIMENT
        state.revision_count = 0
        state.max_revisions = 2
        self.assertEqual(route_after_critic(state), "revise_experiment")

        state.revision_count = 2
        self.assertEqual(route_after_critic(state), "limited_report")


class TestResearchWorkflow(unittest.TestCase):
    def test_full_approved_workflow_and_events(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            csv_path = _write_csv(Path(tmpdir) / "study.csv")
            llm = FakeLLMProvider(
                {
                    AgentId.RESEARCH_LEAD: [_sample_plan()],
                    AgentId.HYPOTHESIS: [_sample_hypothesis()],
                    AgentId.CRITIC: [
                        CriticReview(
                            revision_number=0,
                            decision=CriticDecision.APPROVED,
                            strengths=["Clear associational framing."],
                            limitations=["Observational dataset."],
                            issues=[],
                        )
                    ],
                }
            )
            events = []
            checkpoints = []
            workflow = ResearchWorkflow(
                llm_provider=llm,
                lit_client=FakeLitClient(papers=[_sample_paper()]),
            )
            initial = create_initial_state(
                research_question="Is study time associated with exam score?",
                dataset_ref=str(csv_path),
                dataset_source_type=DatasetSourceType.UPLOADED_CSV,
            )
            final, markdown = workflow.run(
                initial,
                cleaned_output_path=Path(tmpdir) / "cleaned.csv",
                report_output_dir=Path(tmpdir) / "reports",
                event_callback=events.append,
                checkpoint_callback=checkpoints.append,
            )

            self.assertEqual(final.session_status, SessionStatus.COMPLETED)
            self.assertTrue(final.final_report_ref and Path(final.final_report_ref).exists())
            self.assertIn("Study Time and Academic Outcomes", markdown)
            self.assertEqual(final.revision_count, 0)
            self.assertEqual(len(final.verified_citations), 1)
            self.assertEqual(events[0].event_type, EventType.RESEARCH_STARTED)
            self.assertEqual(events[-1].event_type, EventType.RESEARCH_COMPLETED)
            self.assertGreaterEqual(len(checkpoints), 5)

    def test_literature_outage_continues_gracefully(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            csv_path = _write_csv(Path(tmpdir) / "study.csv")
            llm = FakeLLMProvider(
                {
                    AgentId.RESEARCH_LEAD: [_sample_plan()],
                    AgentId.HYPOTHESIS: [_sample_hypothesis()],
                    AgentId.CRITIC: [
                        CriticReview(
                            revision_number=0,
                            decision=CriticDecision.APPROVED,
                            strengths=["Sound stats."],
                            limitations=["No literature available."],
                            issues=[],
                        )
                    ],
                }
            )
            workflow = ResearchWorkflow(
                llm_provider=llm,
                lit_client=FakeLitClient(fail=True),
            )
            initial = create_initial_state(
                research_question="Is study time associated with exam score?",
                dataset_ref=str(csv_path),
            )
            final, markdown = workflow.run(initial)
            self.assertEqual(final.session_status, SessionStatus.COMPLETED)
            self.assertEqual(len(final.verified_citations), 0)
            self.assertTrue(any(w.code == "literature_unavailable" for w in final.warnings))
            self.assertTrue(len(markdown) > 0)

    def test_malformed_data_halts_workflow(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            bad_csv = Path(tmpdir) / "missing.csv"
            llm = FakeLLMProvider({AgentId.RESEARCH_LEAD: [_sample_plan()]})
            workflow = ResearchWorkflow(
                llm_provider=llm,
                lit_client=FakeLitClient(papers=[]),
            )
            initial = create_initial_state(
                research_question="Is study time associated with exam score?",
                dataset_ref=str(bad_csv),
            )
            final, markdown = workflow.run(initial)
            self.assertEqual(final.session_status, SessionStatus.FAILED)
            self.assertEqual(markdown, "")

    def test_bounded_revision_loop_exhaustion_produces_limited_report(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            csv_path = _write_csv(Path(tmpdir) / "study.csv")
            revise_review = CriticReview(
                revision_number=0,
                decision=CriticDecision.REVISE_EXPERIMENT,
                strengths=[],
                limitations=["Needs additional robustness check."],
                issues=[
                    CriticIssue(
                        code="NEED_ROBUSTNESS",
                        category="statistics",
                        severity=SeverityLevel.WARNING,
                        description="Run sensitivity check.",
                    )
                ],
                revision_instructions="Re-run experiment with robustness check.",
            )
            llm = FakeLLMProvider(
                {
                    AgentId.RESEARCH_LEAD: [_sample_plan()],
                    AgentId.HYPOTHESIS: [_sample_hypothesis()],
                    AgentId.CRITIC: [revise_review, revise_review, revise_review],
                }
            )
            events = []
            workflow = ResearchWorkflow(
                llm_provider=llm,
                lit_client=FakeLitClient(papers=[_sample_paper()]),
            )
            initial = create_initial_state(
                research_question="Is study time associated with exam score?",
                dataset_ref=str(csv_path),
                max_revisions=2,
            )
            final, markdown = workflow.run(initial, event_callback=events.append)
            self.assertEqual(final.session_status, SessionStatus.COMPLETED_WITH_LIMITATIONS)
            self.assertEqual(final.revision_count, 2)
            self.assertEqual(len(final.experiment_results), 3)
            self.assertEqual(len(final.critic_feedback), 3)
            self.assertEqual(
                sum(1 for e in events if e.event_type == EventType.REVISION_REQUESTED),
                2,
            )
            self.assertTrue(len(markdown) > 0)

    def test_revise_hypothesis_then_approve(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            csv_path = _write_csv(Path(tmpdir) / "study.csv")
            llm = FakeLLMProvider(
                {
                    AgentId.RESEARCH_LEAD: [_sample_plan()],
                    AgentId.HYPOTHESIS: [_sample_hypothesis(), _sample_hypothesis()],
                    AgentId.CRITIC: [
                        CriticReview(
                            revision_number=0,
                            decision=CriticDecision.REVISE_HYPOTHESIS,
                            strengths=[],
                            limitations=["Refine confounders."],
                            issues=[],
                            revision_instructions="Clarify confounder note.",
                        ),
                        CriticReview(
                            revision_number=1,
                            decision=CriticDecision.APPROVED,
                            strengths=["Confounder addressed."],
                            limitations=[],
                            issues=[],
                        ),
                    ],
                }
            )
            workflow = ResearchWorkflow(
                llm_provider=llm,
                lit_client=FakeLitClient(papers=[_sample_paper()]),
            )
            initial = create_initial_state(
                research_question="Is study time associated with exam score?",
                dataset_ref=str(csv_path),
                max_revisions=2,
            )
            final, _ = workflow.run(initial)
            self.assertEqual(final.session_status, SessionStatus.COMPLETED)
            self.assertEqual(final.revision_count, 1)
            self.assertEqual(len(final.hypotheses), 2)


if __name__ == "__main__":
    unittest.main()
