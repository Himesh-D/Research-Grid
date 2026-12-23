"""16-section scientific Markdown report renderer & citation resolver (REPORT-01).

All numbers come strictly from executed Python ExperimentResult objects; missing
metrics are labeled `"not computed"`. Every `[SRC_###]` reference is validated
against `state.verified_citations` by application code.
"""

from __future__ import annotations

from app.schemas import CriticDecision, DatasetSourceType, ReportArtifact, ReportSection, ResearchState
from app.services.literature import format_bibliography_entry, validate_citation_references

CANONICAL_HEADINGS: tuple[str, ...] = (
    "Title & Metadata",
    "Executive Summary",
    "Research Question & Objectives",
    "Literature Background & Verified Sources",
    "Research Gaps",
    "Dataset Overview & Provenance",
    "Data Quality & Preprocessing Log",
    "Formulated Hypotheses",
    "Statistical Analysis Plan",
    "Experimental Results",
    "Assumption Checks & Diagnostics",
    "Effect Sizes & Confidence Intervals",
    "Critic Review & Revision History",
    "Limitations & Scientific Integrity Notes",
    "Conclusions & Next Steps",
    "References & Reproducibility Metadata",
)


def _fmt_num(val: float | int | None, digits: int = 4) -> str:
    if val is None:
        return "not computed"
    if isinstance(val, int):
        return str(val)
    if val != 0.0 and abs(val) < 1e-4:
        return f"{val:.3e}"
    return f"{val:.{digits}f}"


def _fmt_p(val: float | None) -> str:
    if val is None:
        return "not computed"
    if val == 0.0:
        return "0.0 (below floating-point precision / asymptotic limit)"
    if val < 1e-4:
        return f"{val:.3e}"
    return f"{val:.4f}"


def build_canonical_sections(state: ResearchState, *, is_limited: bool) -> list[ReportSection]:
    """Build all 16 canonical Markdown report sections strictly from ResearchState."""
    latest_hyp = state.hypotheses[-1] if state.hypotheses else None
    latest_exp = state.experiment_results[-1] if state.experiment_results else None
    latest_critic = state.critic_feedback[-1] if state.critic_feedback else None
    profile = state.dataset_profile
    is_synthetic = state.dataset_source_type == DatasetSourceType.SYNTHETIC

    # 1. Title & Metadata
    banner = (
        "> **STATUS: COMPLETED WITH LIMITATIONS** — Unresolved critiques or incomplete evidence remain.\n\n"
        if is_limited
        else ""
    )
    synth_note = (
        "\n- **Data Warning:** SYNTHETIC dataset — must NOT be presented as real-world evidence."
        if is_synthetic
        else ""
    )
    s1 = (
        f"{banner}- **Session ID:** `{state.session_id}`\n"
        f"- **Domain:** {state.research_domain or 'not specified'}\n"
        f"- **Dataset Source Type:** `{state.dataset_source_type.value}`{synth_note}\n"
        f"- **Revision Count:** {state.revision_count} / {state.max_revisions}\n"
        f"- **Critic Decision:** `{state.critic_decision.value if state.critic_decision else 'not computed'}`"
    )

    # 2. Executive Summary
    summary_parts = [f"Research question evaluated: *{state.research_question}*."]
    if latest_exp and latest_exp.tests:
        summary_parts.append(
            f"Executed {len(latest_exp.tests)} allowlisted deterministic statistical test(s)."
        )
    else:
        summary_parts.append("Statistical test results: not computed.")
    if is_limited:
        summary_parts.append("This report is issued with explicit limitations for human review.")
    s2 = " ".join(summary_parts)

    # 3. Research Question & Objectives
    obj_lines = [f"- {o}" for o in state.research_objectives] or ["- not computed"]
    s3 = f"**Question:** {state.research_question}\n\n**Objectives:**\n" + "\n".join(obj_lines)

    # 4. Literature Background & Verified Sources
    if state.verified_citations:
        cite_refs = ", ".join(f"[{c.source_id}]" for c in state.verified_citations)
        lit_text = state.literature_findings.summary if state.literature_findings else ""
        s4 = (
            f"{lit_text or 'Retrieved metadata/abstract-only records (no full-text review performed).'}"
            f"\n\n**Verified Source IDs:** {cite_refs}"
        )
    else:
        s4 = "No verified literature records were retrieved (literature unavailable or not run)."

    # 5. Research Gaps
    gaps = state.literature_findings.research_gaps if state.literature_findings else []
    s5 = "\n".join(f"- {g}" for g in gaps) if gaps else "not computed"

    # 6. Dataset Overview & Provenance
    if profile:
        s6 = (
            f"- **Filename:** `{profile.filename}`\n"
            f"- **Source Type:** `{profile.source_type.value}`\n"
            f"- **SHA-256:** `{profile.sha256_hash or 'not computed'}`\n"
            f"- **Dimensions:** {profile.row_count} rows × {profile.col_count} columns\n"
            f"- **Duplicate Rows:** {profile.duplicate_row_count}"
        )
    else:
        s6 = "not computed"

    # 7. Data Quality & Preprocessing Log
    if state.preprocessing_history:
        s7 = "\n".join(
            f"- **{step.step_name}:** {step.description}"
            for step in state.preprocessing_history
        )
    else:
        s7 = "No preprocessing steps recorded."

    # 8. Formulated Hypotheses
    if state.hypotheses:
        blocks = []
        for h in state.hypotheses:
            blocks.append(
                f"### Revision {h.revision_number}\n"
                f"- **H0:** {h.h0}\n- **H1:** {h.h1}\n"
                f"- **Alpha:** {h.alpha} | **Testable:** {h.is_testable}\n"
                f"- **Variables:** independent={h.independent_vars}, dependent={h.dependent_var or 'none'}"
            )
        s8 = "\n\n".join(blocks)
    else:
        s8 = "not computed"

    # 9. Statistical Analysis Plan
    plan = state.statistical_analysis_plan
    if plan:
        methods = ", ".join(m.value for m in plan.methods) or "none"
        alt = getattr(plan, "alternative", "two-sided")
        s9 = (
            f"- **Allowlisted Methods:** `{methods}`\n"
            f"- **Planned Significance Level (alpha):** {plan.alpha}\n"
            f"- **Alternative Direction:** `{alt}`\n"
            f"- **Plan Provenance:** Generated internally before execution (not formally pre-registered)\n"
            f"- **Exploratory:** {plan.is_exploratory}\n"
            f"- **Rationale:** {plan.rationale or 'not provided'}"
        )
    else:
        s9 = "not computed"

    # 10. Experimental Results
    if latest_exp and latest_exp.tests:
        lines = []
        for t in latest_exp.tests:
            if t.method_id.value == "descriptive_stats":
                summary = (t.extra_metrics or {}).get("summary") or {}
                if summary:
                    lines.append("- **descriptive_stats** (no hypothesis test / p-value applicable):")
                    lines.append("  | Variable | n | Missing | Mean | SD | Min | Q1 | Median | Q3 | Max | Skew |")
                    lines.append("  |---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|")
                    for col_name, st in summary.items():
                        lines.append(
                            f"  | `{col_name}` | {_fmt_num(st.get('count'), 0)} | {_fmt_num(st.get('missing'), 0)} | "
                            f"{_fmt_num(st.get('mean'))} | {_fmt_num(st.get('std'))} | {_fmt_num(st.get('min'))} | "
                            f"{_fmt_num(st.get('q1'))} | {_fmt_num(st.get('median'))} | {_fmt_num(st.get('q3'))} | "
                            f"{_fmt_num(st.get('max'))} | {_fmt_num(st.get('skew'))} |"
                        )
                else:
                    lines.append("- **descriptive_stats:** summary unavailable.")
            else:
                alt = (t.extra_metrics or {}).get("alternative")
                alt_txt = f", alternative=`{alt}`" if alt else ""
                lines.append(
                    f"- **{t.method_id.value}** (`n={t.sample_size if t.sample_size is not None else 'not computed'}`{alt_txt}): "
                    f"{t.statistic_name or 'stat'}={_fmt_num(t.statistic_value)}, "
                    f"p={_fmt_p(t.p_value)}, reject_null={t.reject_null}"
                )
        s10 = "\n".join(lines)
    else:
        s10 = "not computed"

    # 11. Assumption Checks & Diagnostics
    if latest_exp and latest_exp.assumption_checks:
        s11 = "\n".join(
            f"- **{a.name}** ({a.test_name or 'check'}): stat={_fmt_num(a.statistic)}, "
            f"p={_fmt_p(a.p_value)}, passed={a.passed}. {a.note}"
            for a in latest_exp.assumption_checks
        )
    else:
        s11 = "not computed"

    # 12. Effect Sizes & Confidence Intervals
    if latest_exp and (latest_exp.effect_sizes or latest_exp.confidence_intervals):
        es_lines = [f"- **{k}:** {_fmt_num(v)}" for k, v in latest_exp.effect_sizes.items()]
        ci_lines = [
            f"- **{k}** ({int(ci.level * 100)}% CI): [{_fmt_num(ci.lower)}, {_fmt_num(ci.upper)}]"
            for k, ci in latest_exp.confidence_intervals.items()
        ]
        s12 = "\n".join([*es_lines, *ci_lines])
    else:
        s12 = "not computed"

    # 13. Critic Review & Revision History
    if state.critic_feedback:
        c_blocks = []
        for cr in state.critic_feedback:
            issue_lines = [f"  - [{i.severity.value}] `{i.code}`: {i.description}" for i in cr.issues]
            c_blocks.append(
                f"### Review {cr.revision_number} — `{cr.decision.value}`\n"
                + ("\n".join(issue_lines) if issue_lines else "  - No issues flagged.")
            )
        s13 = "\n\n".join(c_blocks)
    else:
        s13 = "not computed"

    # 14. Limitations & Scientific Integrity Notes
    lims = [
        "- Observational analyses establish association, **not** causation.",
        "- A p-value is not the probability that H0 is true; failing to reject H0 does not prove H0.",
        "- Human peer review is required before drawing real-world conclusions.",
    ]
    if is_synthetic:
        lims.append("- Findings come from a **SYNTHETIC** dataset, not real-world data.")
    if latest_critic:
        lims.extend(f"- {lim}" for lim in latest_critic.limitations)
    for w in state.warnings:
        lims.append(f"- [{w.code}] {w.message}")
    s14 = "\n".join(lims)

    # 15. Conclusions & Next Steps
    if is_limited:
        s15 = (
            "Execution completed with unresolved limitations or insufficient evidence. "
            "Review flagged Critic issues and dataset assumptions before further testing."
        )
    elif state.critic_decision == CriticDecision.APPROVED:
        s15 = (
            "The workflow passed deterministic scientific-integrity checks and Critic review. "
            "Verify findings independently before citing or deploying in real-world decisions."
        )
    else:
        s15 = "Conclusions pending Critic approval."

    # 16. References & Reproducibility Metadata
    bib = (
        "\n".join(format_bibliography_entry(c) for c in state.verified_citations)
        if state.verified_citations
        else "No verified external references."
    )
    lib_ver = (
        ", ".join(f"{k}={v}" for k, v in sorted(state.reproducibility.library_versions.items()))
        or "not computed"
    )
    s16 = (
        f"### Bibliography\n{bib}\n\n"
        f"### Reproducibility\n"
        f"- **Dataset SHA-256:** `{state.reproducibility.dataset_sha256 or 'not computed'}`\n"
        f"- **Methods:** `{', '.join(state.reproducibility.method_ids) or 'not computed'}`\n"
        f"- **Library Versions:** `{lib_ver}`"
    )

    bodies = (s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12, s13, s14, s15, s16)
    return [
        ReportSection(section_number=idx, heading=heading, content_markdown=body)
        for idx, (heading, body) in enumerate(zip(CANONICAL_HEADINGS, bodies), start=1)
    ]


def render_markdown_report(state: ResearchState, *, is_limited: bool = False) -> tuple[ReportArtifact, str]:
    """Render the full 16-section Markdown report and validate all [SRC_###] refs."""
    sections = build_canonical_sections(state, is_limited=is_limited)
    title = f"Research Report — {state.research_question.strip()[:100]}"
    parts = [f"# {title}\n"]
    for sec in sections:
        parts.append(f"\n## {sec.section_number}. {sec.heading}\n\n{sec.content_markdown}\n")
    markdown = "\n".join(parts).strip() + "\n"

    # Strict code-side validation against immutable verified_citations registry
    used_ids = validate_citation_references(markdown, state.verified_citations)

    limitations_summary = [w.message for w in state.warnings]
    artifact = ReportArtifact(
        title=title,
        sections=sections,
        citation_ids_used=used_ids,
        is_limited=is_limited,
        limitations_summary=limitations_summary,
    )
    return artifact, markdown
