"""SQLite connection factory enforcing WAL mode, foreign keys, and migrations."""

from __future__ import annotations

import sqlite3
from pathlib import Path

from app.schemas import utc_now_iso

from .schema import MIGRATIONS


def connect_sqlite(db_path: str | Path, *, timeout_s: float = 15.0) -> sqlite3.Connection:
    """Open a SQLite connection configured for concurrent SSE reads and safe FKs."""
    path_str = str(db_path)
    if path_str != ":memory:":
        path = Path(path_str)
        path.parent.mkdir(parents=True, exist_ok=True)
        path_str = str(path)

    conn = sqlite3.connect(path_str, timeout=timeout_s, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute(f"PRAGMA busy_timeout = {int(timeout_s * 1000)};")
    if path_str != ":memory:":
        conn.execute("PRAGMA journal_mode = WAL;")
    return conn


def apply_migrations(conn: sqlite3.Connection) -> list[int]:
    """Apply pending numbered migrations atomically and return applied versions."""
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            applied_at TEXT NOT NULL
        );
        """
    )
    rows = conn.execute("SELECT version FROM schema_migrations;").fetchall()
    applied = {int(row["version"]) for row in rows}

    newly_applied: list[int] = []
    for version, name, ddl in MIGRATIONS:
        if version in applied:
            continue
        with conn:
            conn.executescript(ddl)
            conn.execute(
                "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?);",
                (version, name, utc_now_iso()),
            )
        newly_applied.append(version)
    return newly_applied
