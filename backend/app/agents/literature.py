"""Literature Agent (LIT-03) — originally assigned to Member 3 (Abhinav).

Retrieves genuine scholarly metadata via OpenAlex + Crossref DOI verification,
builds the immutable `[SRC_###]` registry, marks abstract-only coverage honestly,
and degrades gracefully with `literature_unavailable` warnings on API outages.
"""

from __future__ import annotations

from app.schemas import (
    AgentId,
    AgentStatus,
    EventType,
    ExecutionEvent,
    LiteratureSummary,
    ResearchState,
    SeverityLevel,
    WarningRecord,
    utc_now_iso,
)
from app.services.literature import (
    LiteratureAPIError,
    LiteratureClient,
    build_citation_registry,
)

AGENT_ID = AgentId.LITERATURE


def run_literature(
    state: ResearchState,
    *,
    lit_client: LiteratureClient | None = None,
    max_results: int = 8,
    verify_dois: bool = True,
) -> ResearchState:
    """Execute the Literature Agent and return an updated ResearchState copy."""
    updated = state.model_copy(deep=True)
    updated.agent_statuses[AGENT_ID] = AgentStatus.RUNNING
    updated.updated_at = utc_now_iso()
    updated.execution_history.append(
        ExecutionEvent(
            session_id=updated.session_id,
            agent_id=AGENT_ID,
            event_type=EventType.AGENT_STARTED,
            status=AgentStatus.RUNNING,
            summary="Literature Agent started scholarly metadata retrieval.",
        )
    )

    keywords = (
        updated.research_plan.search_keywords
        if (updated.research_plan and updated.research_plan.search_keywords)
        else []
    )
    query = " ".join(keywords) if keywords else updated.research_question
    client = lit_client or LiteratureClient()

    try:
        papers = client.search_papers(query, max_results=max_results, verify_dois=verify_dois)
    except LiteratureAPIError as exc:
        # Graceful degradation per architecture.md Section 5 — NEVER fabricate citations
        updated.warnings.append(
            WarningRecord(
                agent_id=AGENT_ID,
                code="literature_unavailable",
                message=f"External literature API unavailable; continuing without fabricated sources ({exc}).",
                severity=SeverityLevel.WARNING,
            )
        )
        updated.literature_findings = LiteratureSummary(
            summary="External literature retrieval unavailable; zero papers added.",
            coverage_notes=["API outage or rate limit encountered; abstract/full-text review not performed."],
            abstract_only_count=0,
            full_text_count=0,
        )
        updated.agent_statuses[AGENT_ID] = AgentStatus.COMPLETED
        updated.updated_at = utc_now_iso()
        updated.execution_history.append(
            ExecutionEvent(
                session_id=updated.session_id,
                agent_id=AGENT_ID,
                event_type=EventType.AGENT_COMPLETED,
                status=AgentStatus.COMPLETED,
                summary="Literature API unavailable; continued gracefully with explicit warning.",
                payload={"citation_count": 0, "degraded": True},
            )
        )
        return updated

    citations = build_citation_registry(papers)
    abstract_only = sum(1 for c in citations if not c.is_full_text)
    full_text = sum(1 for c in citations if c.is_full_text)

    updated.verified_citations = citations
    updated.literature_findings = LiteratureSummary(
        summary=(
            f"Retrieved {len(citations)} unique scholarly record(s) via OpenAlex "
            f"({abstract_only} metadata/abstract-only, {full_text} full text)."
        ),
        research_gaps=(
            ["Metadata/abstract-only retrieval cannot verify full-text methodologies or subgroup analyses."]
            if citations
            else ["No matching scholarly records retrieved for the current query."]
        ),
        coverage_notes=[
            "Only metadata and abstracts were inspected; full texts were not read."
        ],
        abstract_only_count=abstract_only,
        full_text_count=full_text,
    )

    updated.agent_statuses[AGENT_ID] = AgentStatus.COMPLETED
    updated.updated_at = utc_now_iso()
    updated.execution_history.append(
        ExecutionEvent(
            session_id=updated.session_id,
            agent_id=AGENT_ID,
            event_type=EventType.AGENT_COMPLETED,
            status=AgentStatus.COMPLETED,
            summary=f"Stored {len(citations)} verified citation record(s) in registry.",
            payload={"citation_count": len(citations), "degraded": False},
        )
    )
    return updated
