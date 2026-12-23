"""Pure routing rules for the 7-agent research workflow (architecture.md Section 5)."""

from __future__ import annotations

from app.schemas import AgentId, AgentStatus, CriticDecision, ResearchState


def route_after_research_lead(state: ResearchState) -> str:
    """Route after `research_lead`: run parallel branches or halt gracefully."""
    status = state.agent_statuses.get(AgentId.RESEARCH_LEAD)
    if status == AgentStatus.FAILED:
        return "failed"
    if state.research_plan is not None and not state.research_plan.is_supported:
        return "insufficient_data"
    return "parallel"


def route_after_parallel_sync(state: ResearchState) -> str:
    """Route after both `literature` and `data` complete.

    - If `data` failed, halt as `failed` (cannot test hypotheses without valid data).
    - `literature` failure/degradation is allowed to proceed with explicit warnings.
    """
    data_status = state.agent_statuses.get(AgentId.DATA)
    if data_status == AgentStatus.FAILED:
        return "failed"
    return "hypothesis"


def route_after_critic(state: ResearchState) -> str:
    """Route after `critic` according to decision and bounded `max_revisions`."""
    decision = state.critic_decision

    if decision == CriticDecision.APPROVED:
        return "report"

    if decision == CriticDecision.FAILED or decision is None:
        return "failed"

    if decision == CriticDecision.INSUFFICIENT_DATA:
        return "limited_report"

    # Bounded revision loops: never exceed max_revisions
    if state.revision_count >= state.max_revisions:
        return "limited_report"

    if decision == CriticDecision.REVISE_HYPOTHESIS:
        return "revise_hypothesis"

    if decision == CriticDecision.REVISE_EXPERIMENT:
        return "revise_experiment"

    return "failed"
