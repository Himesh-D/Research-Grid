"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { AgentAvatar } from "@/components/agents/AgentAvatar";
import { AGENT_DEFINITIONS, AGENT_MAP } from "@/lib/agents";
import {
  getAgentOutput,
  getReportExportUrl,
  getResearchSession,
  getSessionReport,
  getSessionStatistics,
} from "@/lib/api";
import { useSessionEvents } from "@/hooks/useSessionEvents";
import type {
  AgentId,
  AgentOutputResponse,
  AgentStatus,
  SessionDetail,
  SessionReportResponse,
  SessionStatisticsResponse,
} from "@/types/research";

function StatusChip({ status }: { status: AgentStatus }) {
  if (status === "COMPLETED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        Done
      </span>
    );
  }
  if (status === "RUNNING") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10.5px] font-medium text-sky-700 dark:bg-sky-950/40 dark:text-sky-300">
        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
        Running
      </span>
    );
  }
  if (status === "FAILED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10.5px] font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
        <XCircle className="h-3 w-3" aria-hidden="true" />
        Failed
      </span>
    );
  }
  if (status === "REVISION_REQUIRED") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
        Revise
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
      Waiting
    </span>
  );
}

export function LiveSessionMonitor({ sessionId }: { sessionId: string }) {
  const { events, agentStatuses, connectionState, terminalEvent, error: sseError } =
    useSessionEvents(sessionId, true);

  const [session, setSession] = useState<SessionDetail | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<AgentId>("research_lead");
  const [agentOutput, setAgentOutput] = useState<AgentOutputResponse | null>(null);
  const [stats, setStats] = useState<SessionStatisticsResponse | null>(null);
  const [report, setReport] = useState<SessionReportResponse | null>(null);
  const [loadingError, setLoadingError] = useState<string | null>(null);

  const loadSnapshot = async (id: string) => {
    try {
      setLoadingError(null);
      const detail = await getResearchSession(id);
      setSession(detail);
      if (detail.has_report) {
        const rep = await getSessionReport(id).catch(() => null);
        setReport(rep);
      }
      const statRes = await getSessionStatistics(id).catch(() => null);
      setStats(statRes);
    } catch (err) {
      setLoadingError(
        err instanceof Error ? err.message : "Could not load session details."
      );
    }
  };

  useEffect(() => {
    void loadSnapshot(sessionId);
  }, [sessionId, terminalEvent]);

  useEffect(() => {
    let active = true;
    getAgentOutput(sessionId, selectedAgent)
      .then((res) => {
        if (active) setAgentOutput(res);
      })
      .catch(() => {
        if (active) setAgentOutput(null);
      });
    return () => {
      active = false;
    };
  }, [sessionId, selectedAgent, terminalEvent]);

  const effectiveStatus = (id: AgentId): AgentStatus => {
    const sse = agentStatuses[id];
    if (sse && sse !== "PENDING") return sse;
    return session?.agent_statuses?.[id] ?? "PENDING";
  };

  const isTerminalSession =
    session?.status === "COMPLETED" ||
    session?.status === "COMPLETED_WITH_LIMITATIONS" ||
    session?.status === "INSUFFICIENT_DATA" ||
    session?.status === "FAILED";

  const failedExecution = session?.agent_executions?.find(
    (exec) => exec.status === "FAILED"
  );
  const failedEvent = events.find(
    (evt) =>
      evt.event_type === "agent_failed" || evt.event_type === "research_failed"
  );
  const diagnosticError =
    failedExecution?.error_message ||
    session?.failure_summary ||
    failedEvent?.error ||
    failedEvent?.summary ||
    null;

  const selectedMeta = AGENT_MAP[selectedAgent];
  const selectedExecution = session?.agent_executions
    ?.filter((e) => e.agent_id === selectedAgent)
    .slice(-1)[0];

  return (
    <div className="mb-6 space-y-4 rounded-xl border border-[var(--rg-border-accent)] bg-[var(--rg-surface)] p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-[var(--rg-accent-soft)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--rg-accent)]">
              LIVE SESSION
            </span>
            <span className="font-mono text-xs text-[var(--rg-text-tertiary)]">{sessionId}</span>
            <span className="rounded-full border border-[var(--rg-border)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--rg-text-secondary)]">
              SSE: {connectionState}
            </span>
          </div>
          <h2 className="mt-1.5 text-base font-semibold text-[var(--rg-text-primary)]">
            {session?.research_question ?? "Loading research session..."}
          </h2>
          {session ? (
            <p className="mt-0.5 text-xs text-[var(--rg-text-secondary)]">
              Status: <strong>{session.status}</strong> · Revisions:{" "}
              {session.revision_count}/{session.max_revisions}
              {session.dataset_source_type ? ` · Data: ${session.dataset_source_type}` : ""}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadSnapshot(sessionId)}
            className="rg-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
          {report ? (
            <>
              <Link
                href={`/reports?sessionId=${encodeURIComponent(sessionId)}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--rg-border-accent)] bg-[var(--rg-accent-soft)] px-3 py-1.5 text-xs font-medium text-[var(--rg-accent)] hover:opacity-90"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                View Report
              </Link>
              <a
                href={getReportExportUrl(sessionId)}
                className="rg-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export .md
              </a>
            </>
          ) : null}
        </div>
      </div>

      {loadingError ? (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">
          {loadingError}
        </p>
      ) : null}
      {session?.status === "FAILED" || failedExecution ? (
        <div
          role="alert"
          className="space-y-1.5 rounded-lg border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-100"
        >
          <div className="flex flex-wrap items-center gap-2 font-semibold">
            <XCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            <span>
              Execution failed
              {failedExecution
                ? ` in ${AGENT_MAP[failedExecution.agent_id]?.name ?? failedExecution.agent_id}`
                : ""}
            </span>
          </div>
          {diagnosticError ? (
            <p className="font-mono text-[11px] leading-relaxed text-rose-800 dark:text-rose-200">
              {diagnosticError}
            </p>
          ) : (
            <p className="text-rose-800 dark:text-rose-200">
              Inspect the event log and agent executions below for diagnostic details.
            </p>
          )}
          <p className="text-[11px] text-rose-700/90 dark:text-rose-300/90">
            Recovery guidance: check configured LLM provider credentials/model in{" "}
            <Link href="/settings" className="underline">
              Settings
            </Link>{" "}
            (or start local Ollama if using offline fallback), then start a new research run.
            Completed artifacts and diagnostic records for this session are preserved.
          </p>
        </div>
      ) : null}
      {sseError && !isTerminalSession ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          {sseError}
        </p>
      ) : null}

      {/* Live Research Team Strip (horizontally scrollable on small screens) */}
      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {AGENT_DEFINITIONS.map((agent) => {
          const isActive = selectedAgent === agent.id;
          const st = effectiveStatus(agent.id);
          return (
            <button
              key={agent.id}
              type="button"
              onClick={() => setSelectedAgent(agent.id)}
              className="flex min-w-[118px] shrink-0 flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)]"
              style={{
                borderColor: isActive ? agent.accentColor : "var(--rg-border)",
                backgroundColor: isActive ? `${agent.accentColor}0F` : "var(--rg-surface-subtle)",
              }}
            >
              <AgentAvatar
                agentId={agent.id}
                size="md"
                variant="full"
                status={st}
                showStatusDot
              />
              <span className="text-[11.5px] font-semibold leading-tight text-[var(--rg-text-primary)]">
                {agent.shortName}
              </span>
              <StatusChip status={st} />
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AgentAvatar agentId={selectedAgent} size="xs" variant="portrait" />
              <h3 className="text-xs font-semibold text-[var(--rg-text-primary)]">
                {selectedMeta.name} Output
                {stats?.experiments?.length ? ` · ${stats.experiments.length} exp.` : ""}
              </h3>
            </div>
            {selectedExecution?.provider ? (
              <span className="font-mono text-[10px] text-[var(--rg-text-tertiary)]">
                {selectedExecution.provider}
                {selectedExecution.model ? ` / ${selectedExecution.model}` : ""}
                {typeof selectedExecution.latency_ms === "number"
                  ? ` · ${selectedExecution.latency_ms}ms`
                  : ""}
              </span>
            ) : null}
          </div>
          {selectedExecution?.error_message ? (
            <p className="mt-2 rounded border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-mono text-[11px] text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
              {selectedExecution.error_message}
            </p>
          ) : null}
          <pre className="mt-2 max-h-56 overflow-auto rounded border border-[var(--rg-border)] bg-[var(--rg-surface)] p-2.5 font-mono text-[11px] text-[var(--rg-text-primary)]">
            {agentOutput && agentOutput.revisions.length > 0
              ? JSON.stringify(agentOutput.revisions, null, 2)
              : "No persisted output for this agent yet."}
          </pre>
        </div>

        <div className="rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-3">
          <h3 className="text-xs font-semibold text-[var(--rg-text-primary)]">
            Live SSE Event Log ({events.length})
          </h3>
          <div className="mt-2 max-h-56 space-y-2 overflow-auto rounded border border-[var(--rg-border)] bg-[var(--rg-surface)] p-2.5">
            {events.length === 0 ? (
              <p className="text-[11px] text-[var(--rg-text-secondary)]">
                Waiting for workflow events…
              </p>
            ) : (
              events.map((evt) => (
                <div
                  key={evt.event_id}
                  className="flex items-start gap-2 border-b border-[var(--rg-border)]/60 pb-1.5 text-[11px] last:border-0"
                >
                  {evt.agent_id ? (
                    <AgentAvatar agentId={evt.agent_id} size="xs" variant="portrait" />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <span className="font-mono text-[var(--rg-accent)]">#{evt.seq}</span>{" "}
                    <span className="font-medium text-[var(--rg-text-primary)]">
                      {evt.event_type}
                    </span>
                    {evt.agent_id ? (
                      <span className="text-[var(--rg-text-tertiary)]"> [{evt.agent_id}]</span>
                    ) : null}
                    {evt.summary ? (
                      <p className="text-[var(--rg-text-secondary)]">{evt.summary}</p>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
