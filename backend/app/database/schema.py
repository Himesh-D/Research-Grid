"""Numbered SQLite migrations for all 9 canonical Research Grid tables (DB-01)."""

from __future__ import annotations

MIGRATIONS: list[tuple[int, str, str]] = [
    (
        1,
        "initial_canonical_schema",
        """
        CREATE TABLE IF NOT EXISTS research_sessions (
            id TEXT PRIMARY KEY,
            research_question TEXT NOT NULL,
            user_context TEXT,
            domain TEXT,
            status TEXT NOT NULL,
            revision_count INTEGER NOT NULL DEFAULT 0,
            max_revisions INTEGER NOT NULL DEFAULT 2,
            research_plan_json TEXT,
            reproducibility_json TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_research_sessions_status
            ON research_sessions (status);

        CREATE TABLE IF NOT EXISTS datasets (
            id TEXT PRIMARY KEY,
            session_id TEXT,
            filename TEXT NOT NULL,
            source_type TEXT NOT NULL,
            storage_path TEXT NOT NULL,
            cleaned_storage_path TEXT,
            sha256_hash TEXT NOT NULL,
            row_count INTEGER NOT NULL DEFAULT 0,
            col_count INTEGER NOT NULL DEFAULT 0,
            profile_json TEXT,
            preprocessing_json TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (session_id) REFERENCES research_sessions (id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_datasets_session_id
            ON datasets (session_id);

        CREATE TABLE IF NOT EXISTS agent_executions (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL,
            agent_id TEXT NOT NULL,
            revision_number INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL,
            provider TEXT,
            model TEXT,
            input_summary_json TEXT,
            output_summary_json TEXT,
            error_message TEXT,
            latency_ms INTEGER,
            started_at TEXT,
            completed_at TEXT,
            FOREIGN KEY (session_id) REFERENCES research_sessions (id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_agent_executions_session_id
            ON agent_executions (session_id);

        CREATE TABLE IF NOT EXISTS literature_references (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL,
            source_id TEXT NOT NULL,
            title TEXT NOT NULL,
            authors_json TEXT NOT NULL,
            publication_year INTEGER,
            doi TEXT,
            url TEXT,
            abstract TEXT,
            provider TEXT,
            is_doi_verified INTEGER NOT NULL DEFAULT 0,
            is_full_text INTEGER NOT NULL DEFAULT 0,
            relevance_score REAL,
            created_at TEXT NOT NULL,
            UNIQUE (session_id, source_id),
            FOREIGN KEY (session_id) REFERENCES research_sessions (id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_literature_references_session_id
            ON literature_references (session_id);

        CREATE TABLE IF NOT EXISTS hypotheses (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL,
            revision_number INTEGER NOT NULL,
            h0_text TEXT NOT NULL,
            h1_text TEXT NOT NULL,
            variables_json TEXT NOT NULL,
            confounders_json TEXT NOT NULL,
            alpha_threshold REAL NOT NULL,
            analysis_plan_json TEXT NOT NULL,
            assumptions_json TEXT NOT NULL,
            is_testable INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            FOREIGN KEY (session_id) REFERENCES research_sessions (id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_hypotheses_session_id
            ON hypotheses (session_id);

        CREATE TABLE IF NOT EXISTS statistical_experiments (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL,
            hypothesis_id TEXT,
            dataset_id TEXT,
            revision_number INTEGER NOT NULL,
            method_id TEXT NOT NULL,
            parameters_json TEXT NOT NULL,
            results_json TEXT NOT NULL,
            assumption_checks_json TEXT NOT NULL,
            chart_data_json TEXT NOT NULL,
            reproducibility_json TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (session_id) REFERENCES research_sessions (id) ON DELETE CASCADE,
            FOREIGN KEY (hypothesis_id) REFERENCES hypotheses (id) ON DELETE SET NULL,
            FOREIGN KEY (dataset_id) REFERENCES datasets (id) ON DELETE SET NULL
        );

        CREATE INDEX IF NOT EXISTS idx_statistical_experiments_session_id
            ON statistical_experiments (session_id);

        CREATE TABLE IF NOT EXISTS critic_reviews (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL,
            revision_number INTEGER NOT NULL,
            decision TEXT NOT NULL,
            strengths_json TEXT NOT NULL,
            limitations_json TEXT NOT NULL,
            issues_json TEXT NOT NULL,
            revision_instructions TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (session_id) REFERENCES research_sessions (id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_critic_reviews_session_id
            ON critic_reviews (session_id);

        CREATE TABLE IF NOT EXISTS research_reports (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL,
            is_limited INTEGER NOT NULL DEFAULT 0,
            title TEXT NOT NULL,
            markdown_path TEXT,
            structured_sections_json TEXT NOT NULL,
            citations_used_json TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (session_id) REFERENCES research_sessions (id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_research_reports_session_id
            ON research_reports (session_id);

        CREATE TABLE IF NOT EXISTS workflow_events (
            seq INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id TEXT NOT NULL UNIQUE,
            session_id TEXT NOT NULL,
            agent_id TEXT,
            event_type TEXT NOT NULL,
            status TEXT NOT NULL,
            payload_json TEXT NOT NULL,
            timestamp TEXT NOT NULL,
            FOREIGN KEY (session_id) REFERENCES research_sessions (id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_workflow_events_session_seq
            ON workflow_events (session_id, seq);
        """,
    ),
    (
        2,
        "add_recovery_and_failure_diagnostics",
        """
        CREATE TABLE IF NOT EXISTS failure_records (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL,
            agent_id TEXT,
            operation_id TEXT NOT NULL,
            category TEXT NOT NULL,
            error_code TEXT NOT NULL,
            exception_type TEXT,
            message TEXT NOT NULL,
            root_cause TEXT,
            affected_method TEXT,
            affected_columns_json TEXT NOT NULL,
            expected_input TEXT,
            actual_input TEXT,
            retryable INTEGER NOT NULL DEFAULT 0,
            severity TEXT NOT NULL,
            attempt_number INTEGER NOT NULL DEFAULT 1,
            recommended_action TEXT,
            recovery_outcome TEXT,
            related_dependencies_json TEXT NOT NULL,
            timestamp TEXT NOT NULL,
            FOREIGN KEY (session_id) REFERENCES research_sessions (id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_failure_records_session_id
            ON failure_records (session_id);

        CREATE TABLE IF NOT EXISTS recovery_attempts (
            id TEXT PRIMARY KEY,
            session_id TEXT NOT NULL,
            failure_id TEXT,
            agent_id TEXT,
            target_agent TEXT,
            action TEXT NOT NULL,
            reason TEXT,
            attempt_number INTEGER NOT NULL DEFAULT 1,
            input_changes_json TEXT NOT NULL,
            outcome TEXT NOT NULL,
            duration_ms INTEGER,
            timestamp TEXT NOT NULL,
            FOREIGN KEY (session_id) REFERENCES research_sessions (id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_recovery_attempts_session_id
            ON recovery_attempts (session_id);
        """,
    ),
]
