"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus, LayoutGrid, FileText } from "lucide-react";
import { ResearchTeamSection } from "@/components/agents/ResearchTeamSection";
import { CommandCenterCharts } from "@/components/dashboard/CommandCenterCharts";
import { AGENT_DEFINITIONS } from "@/lib/agents";
import {
  listResearchSessions,
  getResearchSession,
  getSessionStatistics,
} from "@/lib/api";
import { reportHref, workspaceHref } from "@/lib/workspaceNav";
import type {
  SessionDetail,
  SessionStatisticsResponse,
  SessionSummary,
} from "@/types/research";

function StatusLabel({ status }: { status: string }) {
  const styles =
    status === "COMPLETED"
      ? {
          bg: "var(--rg-status-completed-bg)",
          border: "var(--rg-status-completed-border)",
          text: "var(--rg-status-completed-text)",
          label: "Completed",
        }
      : status === "COMPLETED_WITH_LIMITATIONS"
        ? {
            bg: "var(--rg-status-warning-bg)",
            border: "var(--rg-status-warning-border)",
            text: "var(--rg-status-warning-text)",
            label: "With limitations",
          }
        : status === "RUNNING" || status === "PENDING"
          ? {
              bg: "var(--rg-status-running-bg)",
              border: "var(--rg-status-running-border)",
              text: "var(--rg-status-running-text)",
              label: status === "RUNNING" ? "Running" : "Pending",
            }
          : status === "FAILED" || status === "INSUFFICIENT_DATA"
            ? {
                bg: "var(--rg-status-failed-bg)",
                border: "var(--rg-status-failed-border)",
                text: "var(--rg-status-failed-text)",
                label: status === "INSUFFICIENT_DATA" ? "Insufficient data" : "Failed",
              }
            : {
                bg: "var(--rg-status-pending-bg)",
                border: "var(--rg-status-pending-border)",
                text: "var(--rg-status-pending-text)",
                label: "Ready",
              };

  return (
    <span
      className="inline-flex shrink-0 items-center rounded-[6px] border px-2 py-0.5 font-mono text-[10.5px] font-medium"
      style={{
        backgroundColor: styles.bg,
        borderColor: styles.border,
        color: styles.text,
      }}
    >
      {styles.label}
    </span>
  );
}

export function DashboardClient() {
  const [recentSessions, setRecentSessions] = useState<SessionSummary[]>([]);
  const [latestDetail, setLatestDetail] = useState<SessionDetail | null>(null);
  const [latestStats, setLatestStats] = useState<SessionStatisticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    listResearchSessions({ limit: 50 })
      .then(async (res) => {
        if (!active) return;
        setRecentSessions(res.items);
        if (res.items.length > 0) {
          const sid = res.items[0].session_id;
          const [detail, stats] = await Promise.all([
            getResearchSession(sid).catch(() => null),
            getSessionStatistics(sid).catch(() => null),
          ]);
          if (active) {
            setLatestDetail(detail);
            setLatestStats(stats);
          }
        }
      })
      .catch(() => {
        if (active) setRecentSessions([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const latestSession = recentSessions[0] ?? null;
  const recentEvents = (latestDetail?.events ?? []).slice(-6).reverse();

  return (
    <div className="rg-stagger space-y-6">
      {/* Compact Utility-First Workbench Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--rg-border)] pb-4">
        <div>
          <h1 className="rg-page-title text-[var(--rg-text)]">
            Research Workbench
          </h1>
          <p className="mt-0.5 text-[13px] text-[var(--rg-muted)]">
            Coordinate seven specialized agents from question to verified report.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/new"
            className="rg-btn-primary inline-flex min-h-[40px] items-center gap-1.5 px-4 text-[13px] font-medium sm:min-h-[34px]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Research
          </Link>
          <Link
            href={latestSession ? workspaceHref(latestSession.session_id) : "/workspace"}
            className="rg-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 px-3.5 text-[13px] font-medium sm:min-h-[34px]"
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            Open Workspace
          </Link>
        </div>
      </header>

      {/* Sleek Horizontal 7-Stage Workflow Strip (scrollable on mobile) */}
      <section aria-label="Research workflow stages" className="overflow-x-auto pb-1">
        <div className="flex min-w-[680px] snap-x items-center justify-between rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-surface)] px-4 py-3">
          {AGENT_DEFINITIONS.map((agent, idx) => {
            const st = latestDetail?.agent_statuses?.[agent.id];
            const isDone = st === "COMPLETED";
            const isRun = st === "RUNNING";
            return (
              <div key={agent.id} className="flex flex-1 snap-start items-center">
                <Link
                  href={latestSession ? workspaceHref(latestSession.session_id) : "/workspace"}
                  className="flex items-center gap-2 rounded-[6px] px-1.5 py-1 transition-colors hover:bg-[var(--rg-elevated)]"
                >
                  <span
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border font-mono text-[10.5px] font-semibold tabular-nums"
                    style={
                      isDone
                        ? {
                            backgroundColor: "var(--rg-status-completed-bg)",
                            borderColor: "var(--rg-status-completed-border)",
                            color: "var(--rg-status-completed-text)",
                          }
                        : isRun
                          ? {
                              backgroundColor: "var(--rg-status-running-bg)",
                              borderColor: "var(--rg-status-running-border)",
                              color: "var(--rg-status-running-text)",
                            }
                          : {
                              backgroundColor: "var(--rg-elevated)",
                              borderColor: "var(--rg-border)",
                              color: "var(--rg-muted)",
                            }
                    }
                  >
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span className="whitespace-nowrap text-xs font-medium text-[var(--rg-text)]">
                    {agent.shortName}
                  </span>
                </Link>
                {idx < AGENT_DEFINITIONS.length - 1 ? (
                  <div
                    aria-hidden="true"
                    className="mx-1 h-px flex-1 bg-[var(--rg-border)]"
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* Primary Focal Point: Latest Finding (Editorial Abstract Card) */}
      <section
        aria-labelledby="latest-finding-heading"
        className="rounded-[10px] border border-[var(--rg-border)] bg-[var(--rg-surface)] p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="latest-finding-heading"
            className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--rg-muted)]"
          >
            Latest Finding
          </h2>
          {latestSession ? <StatusLabel status={latestSession.status} /> : null}
        </div>

        {loading ? (
          <div className="mt-3 h-16 animate-pulse rounded-[6px] bg-[var(--rg-elevated)]" />
        ) : latestSession ? (
          <>
            <p className="rg-question-title mt-2.5 max-w-[70ch] text-[var(--rg-text)]">
              {latestSession.research_question}
            </p>

            <div className="mt-5 grid grid-cols-2 divide-y divide-[var(--rg-border)] border-t border-[var(--rg-border)] pt-4 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              <div className="pb-3 pr-3 sm:pb-0 sm:pr-4">
                <div className="font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--rg-muted)]">
                  Domain
                </div>
                <div className="mt-1 text-sm font-medium text-[var(--rg-text)]">
                  {latestSession.domain ?? "Unspecified"}
                </div>
              </div>
              <div className="pb-3 pl-3 sm:px-4 sm:pb-0">
                <div className="font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--rg-muted)]">
                  Dataset
                </div>
                <div className="mt-1 truncate font-mono text-sm tabular-nums text-[var(--rg-text)]">
                  {latestDetail?.dataset
                    ? `${latestDetail.dataset.filename} (${latestDetail.dataset.row_count}×${latestDetail.dataset.col_count})`
                    : "-"}
                </div>
              </div>
              <div className="pr-3 pt-3 sm:px-4 sm:pt-0">
                <div className="font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--rg-muted)]">
                  Revisions
                </div>
                <div className="mt-1 font-mono text-sm tabular-nums text-[var(--rg-text)]">
                  {latestSession.revision_count}/{latestSession.max_revisions}
                </div>
              </div>
              <div className="pl-3 pt-3 sm:pl-4 sm:pt-0">
                <div className="font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--rg-muted)]">
                  Critic Verdict
                </div>
                <div className="mt-1 font-mono text-sm text-[var(--rg-text)]">
                  {latestDetail?.latest_critic_decision ?? "Pending"}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--rg-border)] pt-3.5">
              {latestDetail?.has_report ? (
                <Link
                  href={reportHref(latestSession.session_id)}
                  className="rg-btn-secondary inline-flex min-h-[36px] items-center gap-1.5 px-3 text-xs font-medium"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Read Report
                </Link>
              ) : null}
              <Link
                href={workspaceHref(latestSession.session_id)}
                className="rg-btn-ghost inline-flex min-h-[36px] items-center gap-1 px-2.5 text-xs font-medium text-[var(--rg-accent)]"
              >
                Open Workspace
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </>
        ) : (
          <p className="mt-3 text-sm text-[var(--rg-muted)]">
            No research sessions yet. Click <strong>New Research</strong> to begin.
          </p>
        )}
      </section>

      {/* Proven Real-Data Scientific Charts */}
      <CommandCenterCharts
        sessions={recentSessions}
        latestDetail={latestDetail}
        latestStats={latestStats}
      />

      {/* Balanced Grid: Recent Sessions + Research Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          aria-labelledby="recent-sessions-heading"
          className="rounded-[10px] border border-[var(--rg-border)] bg-[var(--rg-surface)] p-5 lg:col-span-7"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2
              id="recent-sessions-heading"
              className="text-sm font-semibold tracking-tight text-[var(--rg-text)]"
            >
              Recent Sessions
            </h2>
            <Link
              href="/history"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--rg-muted)] hover:text-[var(--rg-text)]"
            >
              View all
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          {recentSessions.length === 0 ? (
            <div className="rounded-[8px] border border-dashed border-[var(--rg-border)] bg-[var(--rg-bg)] px-4 py-8 text-center text-xs text-[var(--rg-muted)]">
              No persisted sessions found in SQLite.
            </div>
          ) : (
            <div className="divide-y divide-[var(--rg-border)] border-t border-[var(--rg-border)]">
              {recentSessions.map((session) => (
                <Link
                  key={session.session_id}
                  href={workspaceHref(session.session_id)}
                  className="flex min-h-[48px] items-center justify-between gap-3 py-3 transition-colors hover:bg-[var(--rg-elevated)]/50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium text-[var(--rg-text)]">
                      {session.research_question}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-[var(--rg-muted)]">
                      <span>{session.domain ?? "Unspecified"}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Rev {session.revision_count}/{session.max_revisions}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{new Date(session.created_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                  <StatusLabel status={session.status} />
                </Link>
              ))}
            </div>
          )}
        </section>

        <section
          aria-labelledby="research-activity-heading"
          className="rounded-[10px] border border-[var(--rg-border)] bg-[var(--rg-surface)] p-5 lg:col-span-5"
        >
          <h2
            id="research-activity-heading"
            className="mb-3 text-sm font-semibold tracking-tight text-[var(--rg-text)]"
          >
            Research Activity
          </h2>

          {recentEvents.length === 0 ? (
            <div className="rounded-[8px] border border-dashed border-[var(--rg-border)] bg-[var(--rg-bg)] px-4 py-8 text-center text-xs text-[var(--rg-muted)]">
              Execution events will appear here after launching a study.
            </div>
          ) : (
            <div className="divide-y divide-[var(--rg-border)] border-t border-[var(--rg-border)]">
              {recentEvents.map((ev) => (
                <div key={ev.event_id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-mono text-[10.5px] font-medium tabular-nums text-[var(--rg-accent)]">
                        #{ev.seq}
                      </span>
                      <span className="font-medium text-[var(--rg-text)]">
                        {ev.event_type}
                      </span>
                      {ev.agent_id ? (
                        <span className="font-mono text-[10.5px] text-[var(--rg-muted)]">
                          {ev.agent_id}
                        </span>
                      ) : null}
                    </div>
                    {ev.summary ? (
                      <p className="mt-0.5 line-clamp-1 text-[11.5px] text-[var(--rg-muted)]">
                        {ev.summary}
                      </p>
                    ) : null}
                  </div>
                  <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[var(--rg-muted)]">
                    {new Date(ev.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Compact 7-Agent Roster */}
      <ResearchTeamSection statuses={latestDetail?.agent_statuses} />
    </div>
  );
}
