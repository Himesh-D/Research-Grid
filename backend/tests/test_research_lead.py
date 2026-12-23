"""Unit tests for the Research Lead Agent (ORCH-03)."""

from __future__ import annotations

import sys
import unittest
from pathlib import Path
from typing import Any

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.agents.research_lead import (  # noqa: E402
    build_research_lead_user_prompt,
    run_research_lead,
)
from app.schemas import (  # noqa: E402
    AgentId,
    AgentStatus,
    ColumnProfile,
    DatasetProfile,
    DatasetSourceType,
    EventType,
    LLMMetadata,
    ResearchPlan,
    create_initial_state,
)
from app.services.llm import LLMTransientError, StructuredLLMResult  # noqa: E402


class _FakeLLMProvider:
    """Deterministic fake LLMProvider for unit testing agent logic."""

    def __init__(self, result: ResearchPlan | None = None, error: Exception | None = None) -> None:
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
            latency_ms=5,
            total_tokens=42,
            succeeded=True,
        )
        return StructuredLLMResult(parsed=self._result, metadata=meta, attempts=[meta])


class TestResearchLeadAgent(unittest.TestCase):
    def test_valid_question_produces_plan_and_updates_state(self) -> None:
        state = create_initial_state(
            research_question="Is daily study time associated with final math grade?",
            user_context="High school observational dataset.",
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

        expected_plan = ResearchPlan(
            domain="Education",
            objectives=["Assess association between studytime and G3."],
            scope="Observational analysis; association only, not causal proof.",
            required_tasks=["literature", "data", "hypothesis", "experiment", "critic", "report"],
            search_keywords=["study time", "academic performance"],
            is_supported=True,
            warnings=[],
        )
        llm = _FakeLLMProvider(result=expected_plan)

        out = run_research_lead(state, llm)

        # Caller's state must not be mutated
        self.assertIsNone(state.research_plan)
        self.assertEqual(state.agent_statuses[AgentId.RESEARCH_LEAD], AgentStatus.PENDING)

        # Updated state assertions
        self.assertEqual(out.agent_statuses[AgentId.RESEARCH_LEAD], AgentStatus.COMPLETED)
        self.assertEqual(out.research_domain, "Education")
        self.assertEqual(out.research_objectives, expected_plan.objectives)
        self.assertEqual(out.research_plan, expected_plan)
        self.assertEqual(len(out.llm_metadata), 1)
        self.assertEqual(len(out.errors), 0)
        self.assertEqual(
            [e.event_type for e in out.execution_history],
            [EventType.AGENT_STARTED, EventType.AGENT_COMPLETED],
        )
        self.assertIn("studytime", llm.calls[0]["user_prompt"])
        self.assertIn("<DATASET_METADATA>", llm.calls[0]["user_prompt"])

    def test_ambiguous_or_unsupported_question_flags_warnings(self) -> None:
        state = create_initial_state(
            research_question="Is science better than art for society?"
        )
        plan = ResearchPlan(
            domain="General",
            objectives=[],
            scope="Normative question; not empirically testable with tabular data.",
            required_tasks=[],
            search_keywords=[],
            is_supported=False,
            unsupported_reason="Value judgment cannot be tested empirically.",
            warnings=["Question is subjective and ambiguous."],
        )
        llm = _FakeLLMProvider(result=plan)

        out = run_research_lead(state, llm)

        self.assertEqual(out.agent_statuses[AgentId.RESEARCH_LEAD], AgentStatus.COMPLETED)
        self.assertFalse(out.research_plan.is_supported)  # type: ignore[union-attr]
        codes = [w.code for w in out.warnings]
        self.assertIn("RESEARCH_PLAN_WARNING", codes)
        self.assertIn("UNSUPPORTED_RESEARCH_QUESTION", codes)

    def test_trivially_short_question_skips_llm_call(self) -> None:
        state = create_initial_state(research_question="???")
        llm = _FakeLLMProvider(
            result=ResearchPlan(domain="ShouldNotBeCalled", is_supported=True)
        )

        out = run_research_lead(state, llm)

        self.assertEqual(len(llm.calls), 0)
        self.assertEqual(out.agent_statuses[AgentId.RESEARCH_LEAD], AgentStatus.COMPLETED)
        self.assertFalse(out.research_plan.is_supported)  # type: ignore[union-attr]
        self.assertEqual(out.warnings[0].code, "UNSUPPORTED_RESEARCH_QUESTION")

    def test_llm_failure_records_error_without_fabricating_plan(self) -> None:
        state = create_initial_state(
            research_question="Does air humidity correlate with NO2 concentration?"
        )
        llm = _FakeLLMProvider(error=LLMTransientError("Upstream timeout"))

        out = run_research_lead(state, llm)

        self.assertEqual(out.agent_statuses[AgentId.RESEARCH_LEAD], AgentStatus.FAILED)
        self.assertIsNone(out.research_plan)
        self.assertEqual(len(out.errors), 1)
        self.assertEqual(out.errors[0].code, "RESEARCH_LEAD_LLM_FAILED")
        self.assertEqual(out.execution_history[-1].event_type, EventType.AGENT_FAILED)

    def test_prompt_marks_missing_dataset_profile_explicitly(self) -> None:
        state = create_initial_state(
            research_question="Does acidity affect wine quality score?"
        )
        prompt = build_research_lead_user_prompt(state)
        self.assertIn('"available": false', prompt)
        self.assertIn("do not assume column names", prompt)


if __name__ == "__main__":
    unittest.main()
