"use client";

import { useEffect, useRef, useState } from "react";
import { getSessionEventsUrl } from "@/lib/api";
import type {
  AgentId,
  AgentStatus,
  SseEventType,
  SseWorkflowEvent,
} from "@/types/research";

const ALL_EVENT_TYPES: SseEventType[] = [
  "research_started",
  "agent_started",
  "agent_progress",
  "agent_completed",
  "agent_failed",
  "revision_requested",
  "research_completed",
  "research_completed_with_limitations",
  "research_failed",
  "research_resumed",
  "research_waiting_for_user",
  "operation_started",
  "operation_completed",
  "operation_failed",
  "method_validation_failed",
  "method_execution_failed",
  "failure_detected",
  "diagnosis_started",
  "diagnosis_completed",
  "recovery_started",
  "recovery_action_selected",
  "upstream_agent_reactivated",
  "dataset_revalidated",
  "hypothesis_revision_requested",
  "retry_scheduled",
  "retry_started",
  "retry_completed",
  "retry_failed",
  "recovery_succeeded",
  "recovery_exhausted",
];

const INITIAL_STATUSES: Record<AgentId, AgentStatus> = {
  research_lead: "PENDING",
  literature: "PENDING",
  data: "PENDING",
  hypothesis: "PENDING",
  experiment: "PENDING",
  critic: "PENDING",
  report: "PENDING",
};

export type SseConnectionState =
  | "idle"
  | "connecting"
  | "open"
  | "reconnecting"
  | "closed"
  | "error";

export interface UseSessionEventsResult {
  events: SseWorkflowEvent[];
  agentStatuses: Record<AgentId, AgentStatus>;
  connectionState: SseConnectionState;
  terminalEvent: SseWorkflowEvent | null;
  error: string | null;
  lastSeq: number;
}

/**
 * Subscribe to the live FastAPI SSE stream for a research session (`SSE-01`).
 * Deduplicates by `event_id`, reconciles with persisted snapshot events,
 * and skips opening a stream for terminal sessions.
 */
export function useSessionEvents(
  sessionId: string | null | undefined,
  enabled = true
): UseSessionEventsResult {
  const [events, setEvents] = useState<SseWorkflowEvent[]>([]);
  const [agentStatuses, setAgentStatuses] =
    useState<Record<AgentId, AgentStatus>>({ ...INITIAL_STATUSES });
  const [connectionState, setConnectionState] =
    useState<SseConnectionState>("idle");
  const [terminalEvent, setTerminalEvent] = useState<SseWorkflowEvent | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [lastSeq, setLastSeq] = useState(0);

  const seenIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    seenIdsRef.current = new Set();
    setEvents([]);
    setAgentStatuses({ ...INITIAL_STATUSES });
    setTerminalEvent(null);
    setError(null);
    setLastSeq(0);

    if (!sessionId || !enabled) {
      setConnectionState("idle");
      return;
    }

    setConnectionState("connecting");
    const source = new EventSource(getSessionEventsUrl(sessionId));
    let closedByTerminal = false;

    const handleFrame = (rawEvent: MessageEvent<string>) => {
      let parsed: SseWorkflowEvent;
      try {
        parsed = JSON.parse(rawEvent.data) as SseWorkflowEvent;
      } catch {
        return;
      }

      if (!parsed?.event_id || seenIdsRef.current.has(parsed.event_id)) {
        return;
      }
      seenIdsRef.current.add(parsed.event_id);

      setEvents((prev) => [...prev, parsed]);
      if (typeof parsed.seq === "number") {
        setLastSeq((prev) => Math.max(prev, parsed.seq));
      }

      if (parsed.agent_id && parsed.status) {
        const validStatuses: AgentStatus[] = [
          "PENDING",
          "RUNNING",
          "DIAGNOSING",
          "RECOVERING",
          "RETRYING",
          "COMPLETED",
          "FAILED",
          "REVISION_REQUIRED",
          "SKIPPED",
        ];
        if (validStatuses.includes(parsed.status as AgentStatus)) {
          setAgentStatuses((prev) => ({
            ...prev,
            [parsed.agent_id as AgentId]: parsed.status as AgentStatus,
          }));
        }
      }

      if (
        parsed.event_type === "research_completed" ||
        parsed.event_type === "research_completed_with_limitations" ||
        parsed.event_type === "research_failed"
      ) {
        closedByTerminal = true;
        setTerminalEvent(parsed);
        setConnectionState("closed");
        source.close();
      }
    };

    source.onopen = () => {
      setConnectionState("open");
      setError(null);
    };

    source.onerror = () => {
      if (closedByTerminal) return;
      setConnectionState("reconnecting");
      setError("Live event stream interrupted; reconnecting…");
    };

    for (const evtType of ALL_EVENT_TYPES) {
      source.addEventListener(evtType, handleFrame as EventListener);
    }

    return () => {
      closedByTerminal = true;
      for (const evtType of ALL_EVENT_TYPES) {
        source.removeEventListener(evtType, handleFrame as EventListener);
      }
      source.close();
    };
  }, [sessionId, enabled]);

  return {
    events,
    agentStatuses,
    connectionState,
    terminalEvent,
    error,
    lastSeq,
  };
}
