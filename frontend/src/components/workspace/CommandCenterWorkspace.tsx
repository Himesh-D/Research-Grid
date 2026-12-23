"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Play,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { AgentAvatar } from "@/components/agents/AgentAvatar";
import { SelectDropdown } from "@/components/ui/SelectDropdown";
import { AgentCollaborationGraph } from "@/components/workspace/AgentCollaborationGraph";
import { useSessionEvents } from "@/hooks/useSessionEvents";
import { AGENT_DEFINITIONS, AGENT_MAP } from "@/lib/agents";
import {
  ApiClientError,
  clearApiCache,
  getAgentOutput,
  getReportExportUrl,
  getResearchSession,
  getSessionDiagnosticsUrl,
  getSessionReport,
  getSessionStatistics,
  listResearchSessions,
  retryResearchSession,
  startResearchSession,
} from "@/lib/api";
import {
  formatScientificPValue,
  loadUiState,
  reportHref,
  saveLastSessionId,
  saveUiState,
  workspaceHref,
} from "@/lib/workspaceNav";
import { cn } from "@/lib/utils";
import type {
  AgentId,
  AgentOutputResponse,
  AgentStatus,
  SessionDetail,
  SessionReportResponse,
  SessionStatisticsResponse,
  SessionStatus,
  SessionSummary,
  SseWorkflowEvent,
} from "@/types/research";

const TERMINAL_STATUSES = new Set<SessionStatus>([
  "COMPLETED",
  "COMPLETED_WITH_LIMITATIONS",
  "INSUFFICIENT_DATA",
  "FAILED",
]);

function statusStyle(status: SessionStatus | AgentStatus): {
  bg: string;
  border: string;
  text: string;
  label: string;
} {
  switch (status) {
    case "COMPLETED":
      return {
        bg: "var(--rg-status-completed-bg)",
        border: "var(--rg-status-completed-border)",
        text: "var(--rg-status-completed-text)",
        label: "Completed",
      };
    case "COMPLETED_WITH_LIMITATIONS":
      return {
        bg: "var(--rg-status-warning-bg)",
        border: "var(--rg-status-warning-border)",
        text: "var(--rg-status-warning-text)",
        label: "With limitations",
      };
    case "REVISION_REQUIRED":
      return {
        bg: "var(--rg-status-warning-bg)",
        border: "var(--rg-status-warning-border)",
        text: "var(--rg-status-warning-text)",
        label: "Revising",
      };
    case "RUNNING":
      return {
        bg: "var(--rg-status-running-bg)",
        border: "var(--rg-status-running-border)",
        text: "var(--rg-status-running-text)",
        label: "Running",
      };
    case "DIAGNOSING":
      return {
        bg: "var(--rg-status-warning-bg)",
        border: "var(--rg-status-warning-border)",
        text: "var(--rg-status-warning-text)",
        label: "Diagnosing",
      };
    case "RECOVERING":
      return {
        bg: "var(--rg-status-warning-bg)",
        border: "var(--rg-status-warning-border)",
        text: "var(--rg-status-warning-text)",
        label: "Recovering",
      };
    case "RETRYING":
      return {
        bg: "var(--rg-status-running-bg)",
        border: "var(--rg-status-running-border)",
        text: "var(--rg-status-running-text)",
        label: "Retrying",
      };
    case "WAITING_FOR_USER":
      return {
        bg: "var(--rg-status-warning-bg)",
        border: "var(--rg-status-warning-border)",
        text: "var(--rg-status-warning-text)",
        label: "Needs input",
      };
    case "INTERRUPTED":
      return {
        bg: "var(--rg-status-failed-bg)",
        border: "var(--rg-status-failed-border)",
        text: "var(--rg-status-failed-text)",
        label: "Interrupted",
      };
    case "QUEUED":
      return {
        bg: "var(--rg-status-running-bg)",
        border: "var(--rg-status-running-border)",
        text: "var(--rg-status-running-text)",
        label: "Queued",
      };
    case "FAILED":
    case "INSUFFICIENT_DATA":
      return {
        bg: "var(--rg-status-failed-bg)",
        border: "var(--rg-status-failed-border)",
        text: "var(--rg-status-failed-text)",
        label: status === "INSUFFICIENT_DATA" ? "Insufficient data" : "Failed",
      };
    case "CREATED":
      return {
        bg: "var(--rg-status-foundation-bg)",
        border: "var(--rg-status-foundation-border)",
        text: "var(--rg-status-foundation-text)",
        label: "Ready",
      };
    case "SKIPPED":
      return {
        bg: "var(--rg-elevated)",
        border: "var(--rg-border)",
        text: "var(--rg-muted)",
        label: "Skipped",
      };
    case "PENDING":
    default:
      return {
        bg: "var(--rg-elevated)",
        border: "var(--rg-border)",
        text: "var(--rg-muted)",
        label: "Waiting",
      };
  }
}

function safeParseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  if (raw !== null && raw !== undefined) return raw as T;
  return fallback;
}

function formatDuration(startIso?: string | null, endIso?: string | null): string {
  if (!startIso) return "-";
  const start = Date.parse(startIso);
  const end = endIso ? Date.parse(endIso) : Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return "-";
  const sec = Math.floor((end - start) / 1000);
  if (sec < 60) return `${sec}s`;
  return `${Math.floor(sec / 60)}m ${sec % 60}s`;
}

export function CommandCenterWorkspace({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [sessionsList, setSessionsList] = useState<SessionSummary[]>([]);
  const [session, setSession] = useState<SessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [launching, setLaunching] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);

  // Mission Overview collapsed by default so DAG + Monitor own the viewport
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<AgentId>("research_lead");
  const [agentOutput, setAgentOutput] = useState<AgentOutputResponse | null>(null);
  const [stats, setStats] = useState<SessionStatisticsResponse | null>(null);
  const [report, setReport] = useState<SessionReportResponse | null>(null);
  const [inspectorTab, setInspectorTab] = useState<"inspector" | "diagnostics" | "timeline" | "raw">("inspector");
  // Mobile segmented tab switcher
  const [mobilePane, setMobilePane] = useState<"graph" | "monitor" | "inspector">("graph");

  const isTerminal = session ? TERMINAL_STATUSES.has(session.status) : false;
  const isReadyToLaunch = session?.status === "CREATED" || session?.status === "PENDING";
  const isRetryable =
    session?.status === "FAILED" ||
    session?.status === "INTERRUPTED" ||
    session?.status === "WAITING_FOR_USER";
  const shouldStream = Boolean(
    session &&
      !isTerminal &&
      (session.status === "RUNNING" ||
        session.status === "DIAGNOSING" ||
        session.status === "RECOVERING" ||
        session.status === "RETRYING")
  );

  const {
    events: sseEvents,
    agentStatuses: sseStatuses,
    connectionState,
    terminalEvent,
    error: sseError,
  } = useSessionEvents(sessionId, shouldStream);

  const loadSnapshot = useCallback(async (id: string) => {
    setLoadError(null);
    try {
      const detail = await getResearchSession(id);
      setSession(detail);
      saveLastSessionId(id);
      const [statRes, repRes] = await Promise.all([
        getSessionStatistics(id).catch(() => null),
        detail.has_report ? getSessionReport(id).catch(() => null) : Promise.resolve(null),
      ]);
      setStats(statRes);
      setReport(repRes);
    } catch (err) {
      setSession(null);
      setLoadError(
        err instanceof ApiClientError
          ? err.message
          : "Could not load the requested research session."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // Restore non-authoritative UI view state per session after mount
  useEffect(() => {
    setOverviewOpen(loadUiState<boolean>(`ws:${sessionId}:overview`, false));
    setSelectedAgent(loadUiState<AgentId>(`ws:${sessionId}:agent`, "research_lead"));
    setInspectorTab(
      loadUiState<"inspector" | "diagnostics" | "timeline" | "raw">(`ws:${sessionId}:tab`, "inspector")
    );
    setMobilePane(
      loadUiState<"graph" | "monitor" | "inspector">(`ws:${sessionId}:mobilePane`, "graph")
    );
  }, [sessionId]);

  useEffect(() => {
    saveUiState(`ws:${sessionId}:overview`, overviewOpen);
  }, [sessionId, overviewOpen]);

  useEffect(() => {
    saveUiState(`ws:${sessionId}:agent`, selectedAgent);
  }, [sessionId, selectedAgent]);

  useEffect(() => {
    saveUiState(`ws:${sessionId}:tab`, inspectorTab);
  }, [sessionId, inspectorTab]);

  useEffect(() => {
    saveUiState(`ws:${sessionId}:mobilePane`, mobilePane);
  }, [sessionId, mobilePane]);

  useEffect(() => {
    setLoading(true);
    void loadSnapshot(sessionId);
    listResearchSessions({ limit: 40 })
      .then((res) => setSessionsList(res.items))
      .catch(() => setSessionsList([]));
  }, [sessionId, loadSnapshot]);

  useEffect(() => {
    if (terminalEvent) void loadSnapshot(sessionId);
  }, [terminalEvent, sessionId, loadSnapshot]);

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
  }, [sessionId, selectedAgent, terminalEvent, session?.updated_at]);

  const effectiveStatuses = useMemo<Record<AgentId, AgentStatus>>(() => {
    const out: Record<AgentId, AgentStatus> = {
      research_lead: "PENDING",
      literature: "PENDING",
      data: "PENDING",
      hypothesis: "PENDING",
      experiment: "PENDING",
      critic: "PENDING",
      report: "PENDING",
    };
    for (const def of AGENT_DEFINITIONS) {
      const persisted = session?.agent_statuses?.[def.id];
      if (persisted) out[def.id] = persisted;
      const live = sseStatuses[def.id];
      if (shouldStream && live && live !== "PENDING") out[def.id] = live;
    }
    return out;
  }, [session, sseStatuses, shouldStream]);

  const durationsMs = useMemo<Partial<Record<AgentId, number | null>>>(() => {
    const map: Partial<Record<AgentId, number | null>> = {};
    for (const exec of session?.agent_executions ?? []) {
      if (typeof exec.latency_ms === "number") {
        map[exec.agent_id] = exec.latency_ms;
      }
    }
    return map;
  }, [session?.agent_executions]);

  // Real agent-specific compact output metrics (hidden when unavailable)
  const agentMetrics = useMemo<Partial<Record<AgentId, string | null>>>(() => {
    if (!session) return {};
    const plan = session.research_plan as { objectives?: string[] } | null;
    const latestExp = stats?.experiments?.[stats.experiments.length - 1] as
      | { tests?: Array<{ method_id: string }> }
      | undefined;
    const testCount = latestExp?.tests?.length ?? 0;
    const citeCount = report?.citations_used?.length ?? 0;
    return {
      research_lead: plan?.objectives?.length
        ? `${plan.objectives.length} objective${plan.objectives.length === 1 ? "" : "s"}`
        : null,
      literature: citeCount > 0 ? `${citeCount} ref${citeCount === 1 ? "" : "s"}` : null,
      data: session.dataset ? `${session.dataset.row_count}×${session.dataset.col_count}` : null,
      hypothesis: session.research_plan ? "formulated" : null,
      experiment: testCount > 0 ? `${testCount} test${testCount === 1 ? "" : "s"}` : null,
      critic: session.latest_critic_decision
        ? `${session.latest_critic_decision} · ${session.revision_count}/${session.max_revisions}`
        : null,
      report: report?.sections?.length ? `${report.sections.length} sections` : null,
    };
  }, [session, stats, report]);

  const mergedEvents = useMemo<SseWorkflowEvent[]>(() => {
    const byId = new Map<string, SseWorkflowEvent>();
    for (const ev of session?.events ?? []) byId.set(ev.event_id, ev);
    for (const ev of sseEvents) byId.set(ev.event_id, ev);
    return Array.from(byId.values()).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
  }, [session?.events, sseEvents]);

  const completedUniqueCount = useMemo(
    () => AGENT_DEFINITIONS.filter((a) => effectiveStatuses[a.id] === "COMPLETED").length,
    [effectiveStatuses]
  );

  const handleLaunch = async () => {
    if (!session || launching || !isReadyToLaunch) return;
    setLaunching(true);
    setLaunchError(null);
    try {
      await startResearchSession(sessionId);
      await loadSnapshot(sessionId);
    } catch (err) {
      setLaunchError(
        err instanceof ApiClientError
          ? err.message
          : "Could not start workflow execution."
      );
    } finally {
      setLaunching(false);
    }
  };

  const handleRetry = async () => {
    if (!session || launching || !isRetryable) return;
    setLaunching(true);
    setLaunchError(null);
    try {
      await retryResearchSession(sessionId);
      await loadSnapshot(sessionId);
    } catch (err) {
      setLaunchError(
        err instanceof ApiClientError
          ? err.message
          : "Could not retry this research session."
      );
    } finally {
      setLaunching(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[340px] flex-col items-center justify-center gap-2 rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-surface)] p-8 text-xs text-[var(--rg-muted)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--rg-accent)]" aria-hidden="true" />
        <span>Loading session…</span>
      </div>
    );
  }

  if (loadError || !session) {
    return (
      <div
        role="alert"
        className="space-y-3 rounded-[8px] border p-5 text-sm"
        style={{
          backgroundColor: "var(--rg-status-failed-bg)",
          borderColor: "var(--rg-status-failed-border)",
          color: "var(--rg-status-failed-text)",
        }}
      >
        <div className="flex items-center gap-2 font-semibold">
          <XCircle className="h-4 w-4" aria-hidden="true" />
          <span>Session unavailable</span>
        </div>
        <p className="text-xs text-[var(--rg-text)]">
          {loadError ?? `Session "${sessionId}" was not found.`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/history" className="rg-btn-secondary inline-flex h-8 items-center px-3 text-xs font-medium">
            History
          </Link>
          <Link href="/new" className="rg-btn-primary inline-flex h-8 items-center px-3 text-xs font-medium">
            New Research
          </Link>
        </div>
      </div>
    );
  }

  const sessStyle = statusStyle(session.status);
  const selectedMeta = AGENT_MAP[selectedAgent];
  const selectedExec = session.agent_executions
    ?.filter((e) => e.agent_id === selectedAgent)
    .slice(-1)[0];
  const planObj = (session.research_plan ?? null) as {
    objectives?: string[];
    scope?: string;
    warnings?: string[];
  } | null;

  return (
    <div className="space-y-4">
      {/* Compact Command Header */}
      <header className="space-y-3 border-b border-[var(--rg-border)] pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center rounded-[6px] border px-2 py-0.5 font-mono text-[10.5px] font-medium"
                style={{
                  backgroundColor: sessStyle.bg,
                  borderColor: sessStyle.border,
                  color: sessStyle.text,
                }}
              >
                {sessStyle.label}
              </span>
              {session.latest_critic_decision ? (
                <span className="font-mono text-[11px] text-[var(--rg-muted)]">
                  Critic: {session.latest_critic_decision}
                </span>
              ) : null}
              {shouldStream ? (
                <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[var(--rg-accent)]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--rg-accent)]" />
                  {connectionState}
                </span>
              ) : null}
            </div>
            <h1 className="rg-question-title text-[var(--rg-text)]">
              {session.research_question}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--rg-muted)]">
              <span>{completedUniqueCount}/7 agents</span>
              <span>
                rev {session.revision_count}/{session.max_revisions}
              </span>
              {session.dataset ? (
                <span>
                  {session.dataset.filename} ({session.dataset.row_count}×{session.dataset.col_count}
                  {session.dataset.original_row_count &&
                  session.dataset.original_row_count !== session.dataset.row_count
                    ? ` cleaned from ${session.dataset.original_row_count}×${session.dataset.original_col_count ?? session.dataset.col_count}`
                    : ""}
                  )
                </span>
              ) : null}
              {(session.recovery_attempts?.length ?? 0) > 0 ? (
                <span className="text-[var(--rg-status-warning-text)]">
                  {session.recovery_attempts?.length} recovery attempt(s)
                </span>
              ) : null}
              <span>{formatDuration(session.created_at, isTerminal ? session.updated_at : null)}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sessionsList.length > 1 ? (
              <SelectDropdown
                ariaLabel="Switch session"
                size="sm"
                align="right"
                value={sessionId}
                className="max-w-[210px]"
                menuClassName="min-w-[280px]"
                onChange={(val) => {
                  if (val && val !== sessionId) {
                    router.push(workspaceHref(val));
                  }
                }}
                options={sessionsList.map((s) => ({
                  value: s.session_id,
                  label: s.research_question,
                  badge: s.status === "COMPLETED_WITH_LIMITATIONS" ? "LIMITED" : s.status,
                }))}
              />
            ) : null}

            <button
              type="button"
              onClick={() => {
                clearApiCache(`/sessions/${encodeURIComponent(sessionId)}`);
                void loadSnapshot(sessionId);
              }}
              title="Refresh session"
              aria-label="Refresh session"
              className="rg-btn-secondary inline-flex h-8 w-8 items-center justify-center"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {isReadyToLaunch ? (
              <button
                type="button"
                disabled={launching}
                onClick={() => void handleLaunch()}
                className="rg-btn-primary inline-flex h-8 items-center gap-1.5 px-3.5 text-xs font-medium"
              >
                {launching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {launching ? "Launching…" : "Launch Research"}
              </button>
            ) : null}

            {isRetryable ? (
              <>
                <button
                  type="button"
                  disabled={launching}
                  onClick={() => void handleRetry()}
                  className="rg-btn-primary inline-flex h-8 items-center gap-1.5 px-3.5 text-xs font-medium"
                >
                  {launching ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {launching ? "Retrying…" : "Retry Failed Session"}
                </button>
                <a
                  href={getSessionDiagnosticsUrl(sessionId)}
                  target="_blank"
                  rel="noreferrer"
                  className="rg-btn-secondary inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Diagnostics
                </a>
              </>
            ) : null}

            {report ? (
              <>
                <Link
                  href={reportHref(sessionId)}
                  className="rg-btn-secondary inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Report
                </Link>
                <a
                  href={getReportExportUrl(sessionId)}
                  className="rg-btn-primary inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export .md
                </a>
              </>
            ) : null}
          </div>
        </div>

        {/* Collapsible Mission Overview (default collapsed) */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setOverviewOpen((p) => !p)}
            className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[var(--rg-muted)] hover:text-[var(--rg-text)]"
          >
            {overviewOpen ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Mission details & provenance
          </button>
          {overviewOpen ? (
            <div className="mt-2.5 grid gap-4 rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-surface)] p-4 text-xs sm:grid-cols-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--rg-muted)]">
                  Objectives
                </div>
                {planObj?.objectives?.length ? (
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[var(--rg-text)]">
                    {planObj.objectives.slice(0, 4).map((o, i) => (
                      <li key={i}>{o}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-[var(--rg-muted)]">Pending Research Lead.</p>
                )}
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--rg-muted)]">
                  Dataset
                </div>
                <p className="mt-1.5 font-mono text-[11px] text-[var(--rg-text)]">
                  {session.dataset
                    ? `${session.dataset.filename} · ${session.dataset.columns.join(", ")}`
                    : "None attached"}
                </p>
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--rg-muted)]">
                  Session ID
                </div>
                <p className="mt-1.5 break-all font-mono text-[11px] text-[var(--rg-text)]">
                  {session.session_id}
                </p>
                {stats?.experiments?.length ? (
                  <p className="mt-1 font-mono text-[10.5px] text-[var(--rg-muted)]">
                    {stats.experiments.length} experiment revision(s)
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>

        {launchError ? (
          <p
            role="alert"
            className="rounded-[6px] border px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--rg-status-failed-bg)",
              borderColor: "var(--rg-status-failed-border)",
              color: "var(--rg-status-failed-text)",
            }}
          >
            {launchError}
          </p>
        ) : null}

        {session.status === "COMPLETED_WITH_LIMITATIONS" ? (
          <div
            className="flex items-start gap-2 rounded-[6px] border px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--rg-status-warning-bg)",
              borderColor: "var(--rg-status-warning-border)",
              color: "var(--rg-status-warning-text)",
            }}
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Technical execution completed with unresolved Critic limitations (rev{" "}
              {session.revision_count}/{session.max_revisions}). Inspect the Critic review before citing results.
            </span>
          </div>
        ) : null}

        {sseError && shouldStream ? (
          <p className="font-mono text-xs text-[var(--rg-status-warning-text)]">{sseError}</p>
        ) : null}
      </header>

      {/* Mobile Segmented Tab Switcher */}
      <div
        role="tablist"
        aria-label="Workspace panels"
        className="grid grid-cols-3 rounded-[6px] border border-[var(--rg-border)] bg-[var(--rg-elevated)] p-0.5 text-xs lg:hidden"
      >
        {(["graph", "monitor", "inspector"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={mobilePane === tab}
            onClick={() => setMobilePane(tab)}
            className={cn(
              "min-h-[36px] rounded-[4px] font-medium capitalize transition-colors",
              mobilePane === tab
                ? "bg-[var(--rg-surface)] text-[var(--rg-text)] shadow-xs"
                : "text-[var(--rg-muted)]"
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Main Split: DAG + High-Density Execution Monitor */}
      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div
          className={cn(
            "lg:col-span-8",
            mobilePane !== "graph" && "hidden lg:block"
          )}
        >
          <AgentCollaborationGraph
            agentStatuses={effectiveStatuses}
            selectedAgent={selectedAgent}
            onSelectAgent={(id) => {
              setSelectedAgent(id);
              setInspectorTab("inspector");
              setMobilePane("inspector");
            }}
            revisionCount={session.revision_count}
            maxRevisions={session.max_revisions}
            durationsMs={durationsMs}
            metrics={agentMetrics}
          />
        </div>

        {/* High-Density Telemetry Execution Monitor */}
        <aside
          className={cn(
            "rg-fade-up rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-surface)] lg:col-span-4",
            mobilePane !== "monitor" && "hidden lg:block"
          )}
        >
          <div className="flex items-center justify-between border-b border-[var(--rg-border)] px-3.5 py-2.5">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--rg-muted)]">
              Execution Telemetry
            </h2>
            <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--rg-text)]">
              {completedUniqueCount}/7
            </span>
          </div>

          <div className="h-[2px] w-full bg-[var(--rg-elevated)]">
            <div
              className="h-full bg-[var(--rg-status-completed-text)] transition-all duration-300"
              style={{ width: `${Math.round((completedUniqueCount / 7) * 100)}%` }}
            />
          </div>

          <div className="divide-y divide-[var(--rg-border)]">
            {AGENT_DEFINITIONS.map((agent) => {
              const st = statusStyle(effectiveStatuses[agent.id]);
              const isSelected = selectedAgent === agent.id;
              const lat = durationsMs[agent.id];
              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => {
                    setSelectedAgent(agent.id);
                    setInspectorTab("inspector");
                    setMobilePane("inspector");
                  }}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs transition-colors",
                    isSelected
                      ? "bg-[var(--rg-accent-soft)]"
                      : "hover:bg-[var(--rg-elevated)]/60"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "h-1.5 w-1.5 shrink-0 rounded-full",
                        effectiveStatuses[agent.id] === "RUNNING" && "animate-pulse"
                      )}
                      style={{ backgroundColor: st.text }}
                    />
                    <span className="truncate font-medium text-[var(--rg-text)]">
                      {agent.shortName}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 font-mono text-[10.5px] tabular-nums">
                    {typeof lat === "number" && lat > 0 ? (
                      <span className="text-[var(--rg-muted)]">
                        {lat >= 1000 ? `${(lat / 1000).toFixed(1)}s` : `${lat}ms`}
                      </span>
                    ) : null}
                    <span style={{ color: st.text }}>{st.label}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="border-t border-[var(--rg-border)] px-3.5 py-2.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--rg-muted)]">
                Events ({mergedEvents.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setInspectorTab("timeline");
                  setMobilePane("inspector");
                }}
                className="font-mono text-[10.5px] text-[var(--rg-accent)] hover:underline"
              >
                All logs
              </button>
            </div>
            <div className="max-h-48 space-y-1.5 overflow-auto pr-1 font-mono text-[10.5px]">
              {mergedEvents.length === 0 ? (
                <p className="font-sans text-xs text-[var(--rg-muted)]">
                  {isReadyToLaunch ? "Ready to launch." : "No events recorded."}
                </p>
              ) : (
                mergedEvents
                  .slice(-8)
                  .reverse()
                  .map((ev) => (
                    <div
                      key={ev.event_id}
                      className="flex items-start justify-between gap-2 border-b border-[var(--rg-border)]/60 pb-1 last:border-0"
                    >
                      <div className="min-w-0 flex-1 truncate text-[var(--rg-text)]">
                        <span className="text-[var(--rg-accent)]">#{ev.seq}</span>{" "}
                        {ev.event_type}
                        {ev.agent_id ? (
                          <span className="text-[var(--rg-muted)]"> · {ev.agent_id}</span>
                        ) : null}
                      </div>
                      <span className="shrink-0 tabular-nums text-[var(--rg-muted)]">
                        {new Date(ev.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Tailored Agent Inspector & Activity Timeline */}
      <section
        className={cn(
          "overflow-hidden rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-surface)]",
          mobilePane !== "inspector" && "hidden lg:block"
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rg-border)] px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <AgentAvatar
              agentId={selectedAgent}
              size="xs"
              variant="portrait"
              status={effectiveStatuses[selectedAgent]}
            />
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 className="text-sm font-semibold text-[var(--rg-text)]">
                {selectedMeta.name}
              </h2>
              {selectedExec?.provider ? (
                <span className="font-mono text-[10.5px] tabular-nums text-[var(--rg-muted)]">
                  {selectedExec.provider}
                  {selectedExec.model ? `/${selectedExec.model}` : ""}
                  {typeof selectedExec.latency_ms === "number"
                    ? ` · ${selectedExec.latency_ms}ms`
                    : ""}
                </span>
              ) : null}
            </div>
          </div>

          <div className="inline-flex rounded-[6px] border border-[var(--rg-border)] bg-[var(--rg-elevated)] p-0.5 text-xs">
            {(["inspector", "diagnostics", "timeline", "raw"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setInspectorTab(tab)}
                className={cn(
                  "rounded-[4px] px-2.5 py-1 font-medium capitalize transition-colors",
                  inspectorTab === tab
                    ? "bg-[var(--rg-surface)] text-[var(--rg-text)]"
                    : "text-[var(--rg-muted)] hover:text-[var(--rg-text)]"
                )}
              >
                {tab === "timeline"
                  ? `Timeline (${mergedEvents.length})`
                  : tab === "diagnostics"
                    ? `Diagnostics${(session.failure_records?.length ?? 0) > 0 ? ` (${session.failure_records?.length})` : ""}`
                    : tab}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4">
          {inspectorTab === "diagnostics" ? (
            <DiagnosticsPanel session={session} selectedAgent={selectedAgent} />
          ) : inspectorTab === "timeline" ? (
            mergedEvents.length === 0 ? (
              <p className="text-xs text-[var(--rg-muted)]">No events persisted yet.</p>
            ) : (
              <div className="max-h-96 divide-y divide-[var(--rg-border)] overflow-auto">
                {mergedEvents.map((ev) => (
                  <div
                    key={ev.event_id}
                    className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-mono text-[11px] text-[var(--rg-accent)]">
                        #{ev.seq}
                      </span>{" "}
                      <span className="font-medium text-[var(--rg-text)]">
                        {ev.event_type}
                      </span>
                      {ev.agent_id ? (
                        <span className="ml-1.5 font-mono text-[11px] text-[var(--rg-muted)]">
                          [{ev.agent_id}]
                        </span>
                      ) : null}
                      {ev.summary ? (
                        <p className="mt-0.5 text-[var(--rg-muted)]">{ev.summary}</p>
                      ) : null}
                    </div>
                    <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[var(--rg-muted)]">
                      {new Date(ev.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )
          ) : inspectorTab === "raw" ? (
            <pre className="max-h-96 overflow-auto rounded-[6px] border border-[var(--rg-border)] bg-[var(--rg-elevated)] p-3 font-mono text-[11px] text-[var(--rg-text)]">
              {agentOutput && agentOutput.revisions.length > 0
                ? JSON.stringify(agentOutput.revisions, null, 2)
                : "No persisted output."}
            </pre>
          ) : (
            <StructuredAgentInspector
              agentId={selectedAgent}
              output={agentOutput}
              session={session}
              report={report}
            />
          )}
        </div>
      </section>
    </div>
  );
}

function DiagnosticsPanel({
  session,
  selectedAgent,
}: {
  session: SessionDetail;
  selectedAgent: AgentId;
}) {
  const [copied, setCopied] = useState(false);
  const failures = session.failure_records ?? [];
  const attempts = session.recovery_attempts ?? [];
  const agentFailures = failures.filter((f) => !f.agent_id || f.agent_id === selectedAgent);
  const shownFailures = agentFailures.length > 0 ? agentFailures : failures;
  const fallbackExec = session.agent_executions?.find(
    (e) => e.agent_id === selectedAgent && e.error_message
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(
          {
            session_id: session.session_id,
            status: session.status,
            failure_summary: session.failure_summary,
            failure_records: failures,
            recovery_attempts: attempts,
          },
          null,
          2
        )
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard denial
    }
  };

  if (shownFailures.length === 0 && !fallbackExec && attempts.length === 0) {
    return (
      <p className="text-xs text-[var(--rg-muted)]">
        No failure diagnostics or recovery attempts recorded for this session.
      </p>
    );
  }

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--rg-muted)]">
          Failure Investigation & Recovery History
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="rg-btn-secondary inline-flex h-7 items-center gap-1.5 px-2.5 text-[11px] font-medium"
        >
          {copied ? "Copied" : "Copy diagnostics"}
        </button>
      </div>

      {shownFailures.length > 0 ? (
        <div className="space-y-2.5">
          {shownFailures.map((f) => (
            <div
              key={f.failure_id}
              className="space-y-1.5 rounded-[6px] border p-3"
              style={{
                backgroundColor: "var(--rg-status-failed-bg)",
                borderColor: "var(--rg-status-failed-border)",
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px]">
                <span className="font-semibold text-[var(--rg-status-failed-text)]">
                  {f.category} · {f.error_code}
                </span>
                <span className="text-[var(--rg-muted)]">
                  {f.retryable ? "Retryable" : "Non-retryable"} · attempt {f.attempt_number}
                </span>
              </div>
              <p className="text-[var(--rg-text)]">{f.message}</p>
              {f.root_cause ? (
                <p className="text-[var(--rg-muted)]">
                  <strong className="text-[var(--rg-text)]">Root cause:</strong> {f.root_cause}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[10.5px] text-[var(--rg-muted)]">
                {f.affected_method ? <span>method: {f.affected_method}</span> : null}
                {f.affected_columns.length > 0 ? (
                  <span>cols: {f.affected_columns.join(", ")}</span>
                ) : null}
                {f.exception_type ? <span>type: {f.exception_type}</span> : null}
                {f.recovery_outcome ? <span>outcome: {f.recovery_outcome}</span> : null}
              </div>
            </div>
          ))}
        </div>
      ) : fallbackExec ? (
        <div
          className="rounded-[6px] border p-3 font-mono text-[11px]"
          style={{
            backgroundColor: "var(--rg-status-failed-bg)",
            borderColor: "var(--rg-status-failed-border)",
            color: "var(--rg-status-failed-text)",
          }}
        >
          {fallbackExec.error_message}
        </div>
      ) : null}

      {attempts.length > 0 ? (
        <div className="space-y-1.5 border-t border-[var(--rg-border)] pt-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--rg-muted)]">
            Recovery Attempts ({attempts.length})
          </div>
          <div className="divide-y divide-[var(--rg-border)]">
            {attempts.map((a) => (
              <div key={a.attempt_id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <span className="font-mono text-[11px] font-medium text-[var(--rg-text)]">
                    #{a.attempt_number} {a.action}
                  </span>
                  {a.target_agent ? (
                    <span className="ml-1.5 font-mono text-[10.5px] text-[var(--rg-muted)]">
                      → {a.target_agent}
                    </span>
                  ) : null}
                  <p className="mt-0.5 text-[var(--rg-muted)]">{a.reason}</p>
                </div>
                <span className="font-mono text-[10.5px] text-[var(--rg-status-warning-text)]">
                  {a.outcome}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StructuredAgentInspector({
  agentId,
  output,
  session,
  report,
}: {
  agentId: AgentId;
  output: AgentOutputResponse | null;
  session: SessionDetail;
  report: SessionReportResponse | null;
}) {
  const revs = output?.revisions ?? [];
  if (revs.length === 0 && agentId !== "report") {
    return (
      <p className="text-xs text-[var(--rg-muted)]">
        No persisted output for {AGENT_MAP[agentId].name} yet.
      </p>
    );
  }

  if (agentId === "research_lead") {
    const plan = revs[0] as {
      domain?: string;
      scope?: string;
      objectives?: string[];
      warnings?: string[];
    };
    return (
      <div className="space-y-3 text-xs">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--rg-muted)]">
              Domain
            </div>
            <p className="mt-0.5 text-[var(--rg-text)]">{plan.domain ?? "-"}</p>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--rg-muted)]">
              Scope
            </div>
            <p className="mt-0.5 text-[var(--rg-text)]">{plan.scope ?? "-"}</p>
          </div>
        </div>
        {plan.objectives?.length ? (
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--rg-muted)]">
              Objectives
            </div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[var(--rg-text)]">
              {plan.objectives.map((o, i) => (
                <li key={i}>{o}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {plan.warnings?.length ? (
          <div
            className="rounded-[6px] border p-2.5"
            style={{
              backgroundColor: "var(--rg-status-warning-bg)",
              borderColor: "var(--rg-status-warning-border)",
              color: "var(--rg-status-warning-text)",
            }}
          >
            <div className="font-semibold">Warnings</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[var(--rg-text)]">
              {plan.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    );
  }

  if (agentId === "literature") {
    return (
      <div className="divide-y divide-[var(--rg-border)]">
        {revs.map((p, idx) => {
          const authors = safeParseJson<string[]>(p.authors_json, []);
          const doi = typeof p.doi === "string" ? p.doi : null;
          return (
            <div key={String(p.source_id ?? idx)} className="py-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rg-citation-chip">
                  [{String(p.source_id ?? `SRC_${idx + 1}`)}]
                </span>
                <span className="font-mono text-[10.5px] tabular-nums text-[var(--rg-muted)]">
                  {p.publication_year ? String(p.publication_year) : "n.d."} ·{" "}
                  {p.is_full_text ? "full-text" : "metadata/abstract"}
                </span>
              </div>
              <div className="mt-1 font-medium text-[var(--rg-text)]">
                {String(p.title ?? "Untitled")}
              </div>
              {authors.length > 0 ? (
                <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--rg-muted)]">
                  {authors.slice(0, 4).join(", ")}
                </p>
              ) : null}
              {doi ? (
                <a
                  href={`https://doi.org/${doi.replace(/^https?:\/\/doi\.org\//i, "")}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 font-mono text-[10.5px] text-[var(--rg-accent)] hover:underline"
                >
                  {doi}
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  }

  if (agentId === "data") {
    const ds = revs[0] as {
      filename?: string;
      source_type?: string;
      profile?: {
        row_count?: number;
        col_count?: number;
        columns?: Array<{ name: string; dtype: string; missing_count: number; is_constant?: boolean }>;
      };
    };
    const cols = ds.profile?.columns ?? [];
    return (
      <div className="space-y-3 text-xs">
        <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--rg-muted)]">
          <span>file: {ds.filename}</span>
          <span>
            shape: {ds.profile?.row_count ?? "-"}×{ds.profile?.col_count ?? "-"}
          </span>
          <span>source: {ds.source_type}</span>
        </div>
        {cols.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--rg-border)] font-mono text-[10px] uppercase tracking-wider text-[var(--rg-muted)]">
                  <th className="py-2 pr-4">Column</th>
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 pr-4">Missing</th>
                  <th className="py-2">Constant</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--rg-border)] font-mono text-[11px] tabular-nums">
                {cols.map((c) => (
                  <tr key={c.name}>
                    <td className="py-2 pr-4 font-medium text-[var(--rg-text)]">{c.name}</td>
                    <td className="py-2 pr-4 text-[var(--rg-muted)]">{c.dtype}</td>
                    <td className="py-2 pr-4">{c.missing_count}</td>
                    <td className="py-2">{c.is_constant ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    );
  }

  if (agentId === "hypothesis") {
    return (
      <div className="divide-y divide-[var(--rg-border)] text-xs">
        {revs.map((h, i) => {
          const vars = safeParseJson<{ independent_vars?: string[]; dependent_var?: string }>(
            h.variables_json,
            {}
          );
          const confounders = safeParseJson<string[]>(h.confounders_json, []);
          const plan = safeParseJson<{ alternative?: string }>(h.analysis_plan_json, {});
          return (
            <div key={i} className="space-y-1.5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] tabular-nums text-[var(--rg-muted)]">
                <span>rev {String(h.revision_number ?? i)}</span>
                <span>
                  α={String(h.alpha_threshold ?? 0.05)} · alt={plan.alternative ?? "two-sided"}
                </span>
              </div>
              <p className="text-[var(--rg-text)]">
                <strong>H₀:</strong> {String(h.h0_text ?? "-")}
              </p>
              <p className="text-[var(--rg-text)]">
                <strong>H₁:</strong> {String(h.h1_text ?? "-")}
              </p>
              <p className="font-mono text-[11px] text-[var(--rg-muted)]">
                X=[{(vars.independent_vars ?? []).join(", ")}] → Y={vars.dependent_var ?? "-"}
                {confounders.length ? ` · confounders=[${confounders.join(", ")}]` : ""}
              </p>
            </div>
          );
        })}
      </div>
    );
  }

  if (agentId === "experiment") {
    const latest = revs[revs.length - 1] as {
      tests?: Array<{
        method_id: string;
        sample_size?: number | null;
        statistic_name?: string | null;
        statistic_value?: number | null;
        p_value?: number | null;
        confidence_interval?: { level: number; lower: number | null; upper: number | null } | null;
        extra_metrics?: { alternative?: string };
      }>;
      assumption_checks?: Array<{ name: string; test_name?: string; passed?: boolean | null; note?: string }>;
      reproducibility?: { parameters?: { revision_adjustments?: string[] } };
    };
    const tests = (latest?.tests ?? []).filter((t) => t.method_id !== "descriptive_stats");
    const checks = latest?.assumption_checks ?? [];
    const adjustments = latest?.reproducibility?.parameters?.revision_adjustments ?? [];
    return (
      <div className="space-y-3 text-xs">
        {adjustments.length > 0 ? (
          <p className="rounded-[6px] border border-[var(--rg-border)] bg-[var(--rg-elevated)] px-3 py-2 text-[var(--rg-text)]">
            <strong>Revision adjustments:</strong> {adjustments.join(" ")}
          </p>
        ) : null}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--rg-border)] font-mono text-[10px] uppercase tracking-wider text-[var(--rg-muted)]">
                <th className="py-2 pr-4">Method</th>
                <th className="py-2 pr-4">n</th>
                <th className="py-2 pr-4">Statistic</th>
                <th className="py-2 pr-4">p-value</th>
                <th className="py-2 pr-4">95% CI</th>
                <th className="py-2">Alt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rg-border)] font-mono text-[11px] tabular-nums">
              {tests.map((t, i) => (
                <tr key={i}>
                  <td className="py-2 pr-4 font-medium text-[var(--rg-text)]">{t.method_id}</td>
                  <td className="py-2 pr-4">{t.sample_size ?? "-"}</td>
                  <td className="py-2 pr-4">
                    {t.statistic_name ?? "stat"}=
                    {typeof t.statistic_value === "number" ? t.statistic_value.toFixed(4) : "-"}
                  </td>
                  <td className="py-2 pr-4">{formatScientificPValue(t.p_value)}</td>
                  <td className="py-2 pr-4">
                    {t.confidence_interval &&
                    t.confidence_interval.lower !== null &&
                    t.confidence_interval.upper !== null
                      ? `[${t.confidence_interval.lower.toFixed(4)}, ${t.confidence_interval.upper.toFixed(4)}]`
                      : "unavailable"}
                  </td>
                  <td className="py-2">{t.extra_metrics?.alternative ?? "two-sided"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {checks.length > 0 ? (
          <div className="divide-y divide-[var(--rg-border)] border-t border-[var(--rg-border)] pt-2">
            {checks.map((c, i) => (
              <div key={i} className="flex flex-wrap items-baseline justify-between gap-2 py-1.5">
                <span className="text-[var(--rg-text)]">
                  <strong>{c.name}</strong>{" "}
                  <span className="text-[var(--rg-muted)]">({c.note})</span>
                </span>
                <span className="font-mono text-[10.5px] text-[var(--rg-muted)]">
                  {c.passed === true ? "PASS" : c.passed === false ? "VIOLATED" : "REVIEW"}
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  if (agentId === "critic") {
    const sorted = [...revs].sort(
      (a, b) => Number(b.revision_number ?? 0) - Number(a.revision_number ?? 0)
    );
    return (
      <div className="divide-y divide-[var(--rg-border)] text-xs">
        {sorted.map((cr, i) => {
          const issues = safeParseJson<Array<{ code: string; severity: string; description: string }>>(
            cr.issues_json,
            []
          );
          return (
            <div key={i} className="space-y-2 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--rg-text)]">
                  Revision {String(cr.revision_number ?? 0)}
                </span>
                <span className="font-mono text-[10.5px] text-[var(--rg-status-warning-text)]">
                  {String(cr.decision ?? "UNKNOWN")}
                </span>
              </div>
              {issues.length > 0 ? (
                <ul className="space-y-1">
                  {issues.map((iss, j) => (
                    <li key={j} className="text-[var(--rg-muted)]">
                      <span className="font-mono text-[10.5px] text-[var(--rg-text)]">
                        [{iss.severity}] {iss.code}:
                      </span>{" "}
                      {iss.description}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[var(--rg-muted)]">No issues recorded.</p>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-2 text-xs">
      {report ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-semibold text-[var(--rg-text)]">{report.title}</div>
            <p className="font-mono text-[11px] tabular-nums text-[var(--rg-muted)]">
              {report.is_limited ? "LIMITED REPORT" : "APPROVED"} · {report.sections.length}{" "}
              sections · {report.citations_used.length} citations
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href={reportHref(session.session_id)}
              className="rg-btn-secondary inline-flex h-8 items-center px-3 text-xs font-medium"
            >
              Open Report
            </Link>
            <a
              href={getReportExportUrl(session.session_id)}
              className="rg-btn-primary inline-flex h-8 items-center px-3 text-xs font-medium"
            >
              Export .md
            </a>
          </div>
        </div>
      ) : (
        <p className="text-[var(--rg-muted)]">No final report generated yet.</p>
      )}
    </div>
  );
}
