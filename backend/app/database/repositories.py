"""Modular SQLite repositories for Research Grid persistence (DB-01).

All SQL is parameterized. Multi-row state checkpoints run inside atomic
transactions. Agents never import or query this module directly.
"""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Any

from app.schemas import (
    DatasetSourceType,
    ExecutionEvent,
    ResearchState,
    SessionStatus,
    new_uuid,
    sanitize_json_numbers,
    utc_now_iso,
)

from .connection import apply_migrations, connect_sqlite


def _json_dumps(value: Any) -> str:
    return json.dumps(sanitize_json_numbers(value), ensure_ascii=False)


class ResearchDatabase:
    """Thread-safe lightweight SQLite repository layer over the 9 canonical tables."""

    def __init__(self, db_path: str | Path) -> None:
        self._db_path = str(db_path)
        self._conn = connect_sqlite(db_path)
        apply_migrations(self._conn)

    @property
    def db_path(self) -> str:
        return self._db_path

    def close(self) -> None:
        self._conn.close()

    def ping(self) -> bool:
        """Return True if the database executes a trivial health query."""
        row = self._conn.execute("SELECT 1 AS ok;").fetchone()
        return bool(row and row["ok"] == 1)

    def get_journal_mode(self) -> str:
        row = self._conn.execute("PRAGMA journal_mode;").fetchone()
        return str(row[0]).lower() if row else ""

    # ------------------------------------------------------------------
    # Sessions
    # ------------------------------------------------------------------
    def create_session(
        self,
        *,
        research_question: str,
        user_context: str | None = None,
        session_id: str | None = None,
        max_revisions: int = 2,
        status: SessionStatus = SessionStatus.CREATED,
    ) -> dict[str, Any]:
        sid = session_id or new_uuid()
        now = utc_now_iso()
        with self._conn:
            self._conn.execute(
                """
                INSERT INTO research_sessions (
                    id, research_question, user_context, domain, status,
                    revision_count, max_revisions, research_plan_json,
                    reproducibility_json, created_at, updated_at
                ) VALUES (?, ?, ?, NULL, ?, 0, ?, NULL, NULL, ?, ?);
                """,
                (sid, research_question, user_context, status.value, max_revisions, now, now),
            )
        return self.get_session(sid)  # type: ignore[return-value]

    def get_session(self, session_id: str) -> dict[str, Any] | None:
        row = self._conn.execute(
            "SELECT * FROM research_sessions WHERE id = ?;",
            (session_id,),
        ).fetchone()
        if row is None:
            return None
        return dict(row)

    def list_sessions(
        self,
        *,
        limit: int = 50,
        offset: int = 0,
        status: str | None = None,
    ) -> tuple[list[dict[str, Any]], int]:
        if status:
            total_row = self._conn.execute(
                "SELECT COUNT(*) AS cnt FROM research_sessions WHERE status = ?;",
                (status,),
            ).fetchone()
            rows = self._conn.execute(
                """
                SELECT * FROM research_sessions
                WHERE status = ?
                ORDER BY created_at DESC
                LIMIT ? OFFSET ?;
                """,
                (status, limit, offset),
            ).fetchall()
        else:
            total_row = self._conn.execute(
                "SELECT COUNT(*) AS cnt FROM research_sessions;"
            ).fetchone()
            rows = self._conn.execute(
                """
                SELECT * FROM research_sessions
                ORDER BY created_at DESC
                LIMIT ? OFFSET ?;
                """,
                (limit, offset),
            ).fetchall()
        return [dict(r) for r in rows], int(total_row["cnt"] if total_row else 0)

    def update_session_status(self, session_id: str, status: SessionStatus) -> None:
        with self._conn:
            self._conn.execute(
                "UPDATE research_sessions SET status = ?, updated_at = ? WHERE id = ?;",
                (status.value, utc_now_iso(), session_id),
            )

    def delete_session(self, session_id: str) -> bool:
        with self._conn:
            cur = self._conn.execute(
                "DELETE FROM research_sessions WHERE id = ?;",
                (session_id,),
            )
            return cur.rowcount > 0

    # ------------------------------------------------------------------
    # Datasets
    # ------------------------------------------------------------------
    def create_dataset(
        self,
        *,
        filename: str,
        source_type: DatasetSourceType,
        storage_path: str,
        sha256_hash: str,
        row_count: int = 0,
        col_count: int = 0,
        session_id: str | None = None,
        cleaned_storage_path: str | None = None,
        profile: dict[str, Any] | None = None,
        preprocessing: list[dict[str, Any]] | None = None,
        dataset_id: str | None = None,
    ) -> dict[str, Any]:
        did = dataset_id or new_uuid()
        now = utc_now_iso()
        with self._conn:
            self._conn.execute(
                """
                INSERT INTO datasets (
                    id, session_id, filename, source_type, storage_path,
                    cleaned_storage_path, sha256_hash, row_count, col_count,
                    profile_json, preprocessing_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                """,
                (
                    did,
                    session_id,
                    filename,
                    source_type.value,
                    storage_path,
                    cleaned_storage_path,
                    sha256_hash,
                    row_count,
                    col_count,
                    _json_dumps(profile) if profile is not None else None,
                    _json_dumps(preprocessing or []),
                    now,
                ),
            )
        return self.get_dataset(did)  # type: ignore[return-value]

    def attach_dataset_to_session(self, dataset_id: str, session_id: str) -> None:
        with self._conn:
            self._conn.execute(
                "UPDATE datasets SET session_id = ? WHERE id = ?;",
                (session_id, dataset_id),
            )

    def get_dataset(self, dataset_id: str) -> dict[str, Any] | None:
        row = self._conn.execute(
            "SELECT * FROM datasets WHERE id = ?;",
            (dataset_id,),
        ).fetchone()
        return dict(row) if row else None

    def get_session_datasets(self, session_id: str) -> list[dict[str, Any]]:
        rows = self._conn.execute(
            "SELECT * FROM datasets WHERE session_id = ? ORDER BY created_at ASC;",
            (session_id,),
        ).fetchall()
        return [dict(r) for r in rows]

    # ------------------------------------------------------------------
    # Workflow events (SSE persistence & Last-Event-ID replay)
    # ------------------------------------------------------------------
    def append_event(self, event: ExecutionEvent) -> int:
        """Persist an ExecutionEvent and return its monotonic SQLite `seq`."""
        payload = dict(event.payload)
        if event.summary and "summary" not in payload:
            payload["summary"] = event.summary
        with self._conn:
            cur = self._conn.execute(
                """
                INSERT OR IGNORE INTO workflow_events (
                    event_id, session_id, agent_id, event_type, status, payload_json, timestamp
                ) VALUES (?, ?, ?, ?, ?, ?, ?);
                """,
                (
                    event.event_id,
                    event.session_id,
                    event.agent_id.value if event.agent_id else None,
                    event.event_type.value,
                    event.status.value,
                    _json_dumps(payload),
                    event.timestamp,
                ),
            )
            if cur.rowcount and cur.lastrowid:
                return int(cur.lastrowid)
        row = self._conn.execute(
            "SELECT seq FROM workflow_events WHERE event_id = ?;",
            (event.event_id,),
        ).fetchone()
        return int(row["seq"]) if row else 0

    def list_events(self, session_id: str, *, after_seq: int = 0) -> list[dict[str, Any]]:
        """Return ordered events with `seq > after_seq` for SSE replay."""
        rows = self._conn.execute(
            """
            SELECT seq, event_id, session_id, agent_id, event_type, status, payload_json, timestamp
            FROM workflow_events
            WHERE session_id = ? AND seq > ?
            ORDER BY seq ASC;
            """,
            (session_id, after_seq),
        ).fetchall()
        return [dict(r) for r in rows]

    # ------------------------------------------------------------------
    # Atomic ResearchState checkpoint
    # ------------------------------------------------------------------
    def save_state_checkpoint(
        self,
        state: ResearchState,
        *,
        dataset_id: str | None = None,
        report_title: str | None = None,
        report_sections: list[dict[str, Any]] | None = None,
    ) -> None:
        """Persist a ResearchState snapshot atomically across canonical tables."""
        now = utc_now_iso()
        with self._conn:
            # Upsert session row
            self._conn.execute(
                """
                INSERT INTO research_sessions (
                    id, research_question, user_context, domain, status,
                    revision_count, max_revisions, research_plan_json,
                    reproducibility_json, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    domain = excluded.domain,
                    status = excluded.status,
                    revision_count = excluded.revision_count,
                    research_plan_json = excluded.research_plan_json,
                    reproducibility_json = excluded.reproducibility_json,
                    updated_at = excluded.updated_at;
                """,
                (
                    state.session_id,
                    state.research_question,
                    state.user_context,
                    state.research_domain,
                    state.session_status.value,
                    state.revision_count,
                    state.max_revisions,
                    state.research_plan.model_dump_json() if state.research_plan else None,
                    state.reproducibility.model_dump_json(),
                    state.created_at,
                    now,
                ),
            )

            # Sync cleaned dataset metadata & dimensions back to datasets row
            if dataset_id and state.dataset_profile is not None:
                self._conn.execute(
                    """
                    UPDATE datasets
                    SET cleaned_storage_path = COALESCE(?, cleaned_storage_path),
                        row_count = ?,
                        col_count = ?,
                        profile_json = ?,
                        preprocessing_json = ?
                    WHERE id = ?;
                    """,
                    (
                        state.cleaned_dataset_ref,
                        state.dataset_profile.row_count,
                        state.dataset_profile.col_count,
                        state.dataset_profile.model_dump_json(),
                        _json_dumps([p.model_dump() for p in state.preprocessing_history]),
                        dataset_id,
                    ),
                )

            # Persist structured failure_records (idempotent per failure_id)
            for fail in state.failure_records:
                self._conn.execute(
                    """
                    INSERT OR REPLACE INTO failure_records (
                        id, session_id, agent_id, operation_id, category,
                        error_code, exception_type, message, root_cause,
                        affected_method, affected_columns_json, expected_input,
                        actual_input, retryable, severity, attempt_number,
                        recommended_action, recovery_outcome,
                        related_dependencies_json, timestamp
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        fail.failure_id,
                        state.session_id,
                        fail.agent_id.value if fail.agent_id else None,
                        fail.operation_id,
                        fail.category.value,
                        fail.error_code,
                        fail.exception_type,
                        fail.message,
                        fail.root_cause,
                        fail.affected_method,
                        _json_dumps(fail.affected_columns),
                        fail.expected_input,
                        fail.actual_input,
                        int(fail.retryable),
                        fail.severity.value,
                        fail.attempt_number,
                        fail.recommended_action,
                        fail.recovery_outcome,
                        _json_dumps(fail.related_dependencies),
                        fail.timestamp,
                    ),
                )

            # Persist recovery_attempts (idempotent per attempt_id)
            for att in state.recovery_attempts:
                self._conn.execute(
                    """
                    INSERT OR REPLACE INTO recovery_attempts (
                        id, session_id, failure_id, agent_id, target_agent,
                        action, reason, attempt_number, input_changes_json,
                        outcome, duration_ms, timestamp
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        att.attempt_id,
                        state.session_id,
                        att.failure_id,
                        att.agent_id.value if att.agent_id else None,
                        att.target_agent.value if att.target_agent else None,
                        att.action,
                        att.reason,
                        att.attempt_number,
                        _json_dumps(att.input_changes),
                        att.outcome,
                        att.duration_ms,
                        att.timestamp,
                    ),
                )

            # Upsert literature references (immutable per source_id)
            for cite in state.verified_citations:
                self._conn.execute(
                    """
                    INSERT OR IGNORE INTO literature_references (
                        id, session_id, source_id, title, authors_json,
                        publication_year, doi, url, abstract, provider,
                        is_doi_verified, is_full_text, relevance_score, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        new_uuid(),
                        state.session_id,
                        cite.source_id,
                        cite.title,
                        _json_dumps(cite.authors),
                        cite.publication_year,
                        cite.doi,
                        cite.url,
                        cite.abstract,
                        cite.provider,
                        int(cite.is_doi_verified),
                        int(cite.is_full_text),
                        cite.relevance_score,
                        now,
                    ),
                )

            # Replace-by-append snapshot for hypotheses, experiments, critic reviews
            # using deterministic IDs where available to stay idempotent per checkpoint.
            existing_hyp_revs = {
                int(r["revision_number"])
                for r in self._conn.execute(
                    "SELECT revision_number FROM hypotheses WHERE session_id = ?;",
                    (state.session_id,),
                ).fetchall()
            }
            for hyp in state.hypotheses:
                if hyp.revision_number in existing_hyp_revs:
                    continue
                self._conn.execute(
                    """
                    INSERT INTO hypotheses (
                        id, session_id, revision_number, h0_text, h1_text,
                        variables_json, confounders_json, alpha_threshold,
                        analysis_plan_json, assumptions_json, is_testable, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        new_uuid(),
                        state.session_id,
                        hyp.revision_number,
                        hyp.h0,
                        hyp.h1,
                        _json_dumps(
                            {
                                "independent_vars": hyp.independent_vars,
                                "dependent_var": hyp.dependent_var,
                            }
                        ),
                        _json_dumps(hyp.confounders),
                        hyp.alpha,
                        hyp.method_plan.model_dump_json(),
                        _json_dumps(hyp.assumptions),
                        int(hyp.is_testable),
                        now,
                    ),
                )

            existing_exp_revs = {
                int(r["revision_number"])
                for r in self._conn.execute(
                    "SELECT revision_number FROM statistical_experiments WHERE session_id = ?;",
                    (state.session_id,),
                ).fetchall()
            }
            for exp in state.experiment_results:
                if exp.revision_number in existing_exp_revs:
                    continue
                method_label = ",".join(t.method_id.value for t in exp.tests) or "none"
                self._conn.execute(
                    """
                    INSERT INTO statistical_experiments (
                        id, session_id, hypothesis_id, dataset_id, revision_number,
                        method_id, parameters_json, results_json, assumption_checks_json,
                        chart_data_json, reproducibility_json, created_at
                    ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        new_uuid(),
                        state.session_id,
                        dataset_id,
                        exp.revision_number,
                        method_label,
                        _json_dumps(exp.reproducibility.parameters),
                        exp.model_dump_json(),
                        _json_dumps([a.model_dump() for a in exp.assumption_checks]),
                        _json_dumps([c.model_dump() for c in exp.chart_data]),
                        exp.reproducibility.model_dump_json(),
                        now,
                    ),
                )

            existing_critic_revs = {
                int(r["revision_number"])
                for r in self._conn.execute(
                    "SELECT revision_number FROM critic_reviews WHERE session_id = ?;",
                    (state.session_id,),
                ).fetchall()
            }
            for review in state.critic_feedback:
                if review.revision_number in existing_critic_revs:
                    continue
                self._conn.execute(
                    """
                    INSERT INTO critic_reviews (
                        id, session_id, revision_number, decision, strengths_json,
                        limitations_json, issues_json, revision_instructions, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        new_uuid(),
                        state.session_id,
                        review.revision_number,
                        review.decision.value,
                        _json_dumps(review.strengths),
                        _json_dumps(review.limitations),
                        _json_dumps([i.model_dump() for i in review.issues]),
                        review.revision_instructions,
                        now,
                    ),
                )

            if state.final_report_ref:
                existing_report = self._conn.execute(
                    "SELECT id FROM research_reports WHERE session_id = ? LIMIT 1;",
                    (state.session_id,),
                ).fetchone()
                if existing_report is None:
                    self._conn.execute(
                        """
                        INSERT INTO research_reports (
                            id, session_id, is_limited, title, markdown_path,
                            structured_sections_json, citations_used_json, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);
                        """,
                        (
                            new_uuid(),
                            state.session_id,
                            int(
                                state.session_status
                                in (
                                    SessionStatus.COMPLETED_WITH_LIMITATIONS,
                                    SessionStatus.INSUFFICIENT_DATA,
                                )
                            ),
                            report_title or state.research_question[:120],
                            state.final_report_ref,
                            _json_dumps(report_sections or []),
                            _json_dumps([c.source_id for c in state.verified_citations]),
                            now,
                        ),
                    )
                elif report_sections:
                    self._conn.execute(
                        """
                        UPDATE research_reports
                        SET structured_sections_json = ?,
                            citations_used_json = ?
                        WHERE id = ?;
                        """,
                        (
                            _json_dumps(report_sections),
                            _json_dumps([c.source_id for c in state.verified_citations]),
                            existing_report["id"],
                        ),
                    )

            # Upsert latest agent_executions status, LLM telemetry, and error_message per agent
            latest_errors: dict[str, str] = {}
            for err in state.errors:
                if err.agent_id is not None:
                    latest_errors[err.agent_id.value] = err.message
            latest_llm: dict[str, Any] = {}
            for meta in state.llm_metadata:
                if meta.agent_id is not None:
                    latest_llm[meta.agent_id.value] = meta

            for agent_id, agent_status in state.agent_statuses.items():
                exec_id = f"{state.session_id}:{agent_id.value}:{state.revision_count}"
                meta = latest_llm.get(agent_id.value)
                err_msg = latest_errors.get(agent_id.value)
                self._conn.execute(
                    """
                    INSERT INTO agent_executions (
                        id, session_id, agent_id, revision_number, status,
                        provider, model, input_summary_json, output_summary_json,
                        error_message, latency_ms, started_at, completed_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        status = excluded.status,
                        provider = COALESCE(excluded.provider, agent_executions.provider),
                        model = COALESCE(excluded.model, agent_executions.model),
                        error_message = COALESCE(excluded.error_message, agent_executions.error_message),
                        latency_ms = COALESCE(excluded.latency_ms, agent_executions.latency_ms),
                        completed_at = excluded.completed_at;
                    """,
                    (
                        exec_id,
                        state.session_id,
                        agent_id.value,
                        state.revision_count,
                        agent_status.value,
                        meta.provider if meta else None,
                        meta.model if meta else None,
                        err_msg,
                        meta.latency_ms if meta else None,
                        state.created_at,
                        now,
                    ),
                )

    def get_session_child_rows(self, session_id: str, table: str) -> list[dict[str, Any]]:
        """Safely query an allowlisted child table for a session."""
        allowlist = {
            "datasets",
            "agent_executions",
            "literature_references",
            "hypotheses",
            "statistical_experiments",
            "critic_reviews",
            "research_reports",
            "workflow_events",
            "failure_records",
            "recovery_attempts",
        }
        if table not in allowlist:
            raise ValueError(f"Table '{table}' is not in allowlist.")
        rows = self._conn.execute(
            f"SELECT * FROM {table} WHERE session_id = ?;",
            (session_id,),
        ).fetchall()
        return [dict(r) for r in rows]
