"""Unit tests for SQLite persistence (DB-01) and local file storage (DB-02)."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from app.database import ResearchDatabase
from app.schemas import (
    AgentId,
    AgentStatus,
    DatasetSourceType,
    EventType,
    ExecutionEvent,
    SessionStatus,
    create_initial_state,
)
from app.services.storage import (
    LocalFileStorage,
    StorageSecurityError,
    StorageValidationError,
)


class TestResearchDatabase(unittest.TestCase):
    def test_wal_mode_crud_and_cascade_delete(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            db = ResearchDatabase(Path(tmpdir) / "research.db")
            try:
                self.assertTrue(db.ping())
                self.assertEqual(db.get_journal_mode(), "wal")

                session = db.create_session(
                    research_question="How does sleep affect memory?",
                    user_context="Public dataset test",
                )
                sid = session["id"]
                self.assertEqual(session["status"], SessionStatus.CREATED.value)

                ds = db.create_dataset(
                    filename="sleep.csv",
                    source_type=DatasetSourceType.UPLOADED_CSV,
                    storage_path="/tmp/sleep.csv",
                    sha256_hash="abc123",
                    row_count=100,
                    col_count=4,
                    session_id=sid,
                )
                self.assertEqual(ds["session_id"], sid)

                items, total = db.list_sessions()
                self.assertEqual(total, 1)
                self.assertEqual(items[0]["id"], sid)

                db.update_session_status(sid, SessionStatus.RUNNING)
                self.assertEqual(db.get_session(sid)["status"], SessionStatus.RUNNING.value)

                # Atomic checkpoint
                state = create_initial_state(
                    research_question="How does sleep affect memory?",
                    session_id=sid,
                )
                state.session_status = SessionStatus.COMPLETED
                state.agent_statuses[AgentId.RESEARCH_LEAD] = AgentStatus.COMPLETED
                db.save_state_checkpoint(state, dataset_id=ds["id"])
                self.assertEqual(len(db.get_session_child_rows(sid, "agent_executions")), 7)

                # Cascade delete removes child rows cleanly
                self.assertTrue(db.delete_session(sid))
                self.assertIsNone(db.get_session(sid))
                self.assertEqual(len(db.get_session_datasets(sid)), 0)
                self.assertEqual(len(db.get_session_child_rows(sid, "agent_executions")), 0)
            finally:
                db.close()

    def test_workflow_events_seq_and_replay(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            db = ResearchDatabase(Path(tmpdir) / "events.db")
            try:
                session = db.create_session(research_question="Event replay check")
                sid = session["id"]

                seqs = []
                for idx in range(1, 4):
                    ev = ExecutionEvent(
                        event_id=f"evt_{idx:03d}",
                        session_id=sid,
                        agent_id=AgentId.DATA,
                        event_type=EventType.AGENT_PROGRESS,
                        status=AgentStatus.RUNNING,
                        summary=f"step {idx}",
                    )
                    seqs.append(db.append_event(ev))
                self.assertEqual(seqs, sorted(seqs))
                self.assertEqual(len(set(seqs)), 3)

                # Duplicate event_id is idempotent
                dup_seq = db.append_event(
                    ExecutionEvent(
                        event_id="evt_002",
                        session_id=sid,
                        agent_id=AgentId.DATA,
                        event_type=EventType.AGENT_PROGRESS,
                        status=AgentStatus.RUNNING,
                        summary="step 2 dup",
                    )
                )
                self.assertEqual(dup_seq, seqs[1])

                replayed = db.list_events(sid, after_seq=seqs[0])
                self.assertEqual([e["event_id"] for e in replayed], ["evt_002", "evt_003"])
            finally:
                db.close()

    def test_child_table_allowlist_rejects_injection(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            db = ResearchDatabase(Path(tmpdir) / "allow.db")
            try:
                with self.assertRaises(ValueError):
                    db.get_session_child_rows("x", "research_sessions; DROP TABLE datasets;")
            finally:
                db.close()


class TestLocalFileStorage(unittest.TestCase):
    def test_save_and_read_isolated_file(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            storage = LocalFileStorage(tmpdir, max_upload_size_mb=1)
            path, digest = storage.save_bytes(
                session_id="sess-001",
                subdir="raw",
                filename="data.csv",
                data=b"a,b\n1,2\n",
            )
            self.assertTrue(path.exists())
            self.assertEqual(len(digest), 64)
            self.assertEqual(storage.read_bytes_safe(path), b"a,b\n1,2\n")

    def test_blocks_path_traversal_and_bad_extensions(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            storage = LocalFileStorage(tmpdir, max_upload_size_mb=1)

            with self.assertRaises(StorageSecurityError):
                storage.save_bytes(
                    session_id="../escape",
                    subdir="raw",
                    filename="data.csv",
                    data=b"a,b\n1,2\n",
                )

            with self.assertRaises(StorageSecurityError):
                storage.save_bytes(
                    session_id="sess-001",
                    subdir="raw",
                    filename="../../secret.csv",
                    data=b"a,b\n1,2\n",
                )

            with self.assertRaises(StorageValidationError):
                storage.save_bytes(
                    session_id="sess-001",
                    subdir="raw",
                    filename="script.exe",
                    data=b"abc",
                )

            with self.assertRaises(StorageValidationError):
                storage.save_bytes(
                    session_id="sess-001",
                    subdir="raw",
                    filename="huge.csv",
                    data=b"x" * (1024 * 1024 + 10),
                )


if __name__ == "__main__":
    unittest.main()
