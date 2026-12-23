"""SSE real-time workflow event streaming with `Last-Event-ID` replay (SSE-01)."""

from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncIterator
from typing import Any

from fastapi import APIRouter, Header, Query, Request
from fastapi.responses import StreamingResponse

from app.core import APIError
from app.schemas import EventType, SessionStatus

router = APIRouter(prefix="/api/v1/sessions", tags=["events"])

_TERMINAL_EVENTS = {EventType.RESEARCH_COMPLETED.value, EventType.RESEARCH_FAILED.value}
_TERMINAL_STATUSES = {
    SessionStatus.COMPLETED.value,
    SessionStatus.COMPLETED_WITH_LIMITATIONS.value,
    SessionStatus.INSUFFICIENT_DATA.value,
    SessionStatus.FAILED.value,
}


def _parse_last_seq(last_event_id: str | None) -> int:
    if not last_event_id:
        return 0
    raw = last_event_id.strip()
    if raw.isdigit():
        return int(raw)
    return 0


def _format_sse_frame(row: dict[str, Any]) -> str:
    payload = {}
    try:
        payload = json.loads(row.get("payload_json") or "{}")
    except json.JSONDecodeError:
        payload = {}

    data = {
        "event_id": row["event_id"],
        "seq": row["seq"],
        "session_id": row["session_id"],
        "agent_id": row["agent_id"],
        "event_type": row["event_type"],
        "status": row["status"],
        "timestamp": row["timestamp"],
        "summary": payload.get("summary", ""),
        "error": payload.get("error"),
        "payload": payload,
    }
    return (
        f"id: {row['seq']}\n"
        f"event: {row['event_type']}\n"
        f"data: {json.dumps(data, ensure_ascii=False)}\n\n"
    )


@router.get("/{session_id}/events")
async def stream_session_events(
    request: Request,
    session_id: str,
    last_event_id: str | None = Header(default=None, alias="Last-Event-ID"),
    poll_interval: float = Query(default=0.25, ge=0.05, le=2.0),
) -> StreamingResponse:
    db = request.app.state.db
    if db.get_session(session_id) is None:
        raise APIError(status_code=404, code="NOT_FOUND", message=f"Session '{session_id}' not found.")

    start_seq = _parse_last_seq(last_event_id)

    async def event_generator() -> AsyncIterator[str]:
        cursor = start_seq
        idle_ticks = 0
        heartbeat_every = max(1, int(15.0 / poll_interval))
        while True:
            rows = db.list_events(session_id, after_seq=cursor)
            if rows:
                idle_ticks = 0
            for row in rows:
                cursor = int(row["seq"])
                yield _format_sse_frame(row)
                if row["event_type"] in _TERMINAL_EVENTS:
                    return

            if await request.is_disconnected():
                return

            session = db.get_session(session_id)
            if session and session["status"] in _TERMINAL_STATUSES:
                # Drain any events written right before status transitioned
                tail = db.list_events(session_id, after_seq=cursor)
                for row in tail:
                    cursor = int(row["seq"])
                    yield _format_sse_frame(row)
                return

            idle_ticks += 1
            if idle_ticks >= heartbeat_every:
                idle_ticks = 0
                yield ": heartbeat\n\n"

            await asyncio.sleep(poll_interval)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
