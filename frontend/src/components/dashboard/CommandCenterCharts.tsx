"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AGENT_MAP } from "@/lib/agents";
import { formatScientificPValue, workspaceHref } from "@/lib/workspaceNav";
import type {
  AgentId,
  SessionDetail,
  SessionStatisticsResponse,
  SessionSummary,
} from "@/types/research";

interface TestRow {
  method_id: string;
  sample_size?: number | null;
  statistic_name?: string | null;
  statistic_value?: number | null;
  p_value?: number | null;
  effect_size_name?: string | null;
  effect_size_value?: number | null;
  confidence_interval?: {
    level: number;
    lower: number | null;
    upper: number | null;
  } | null;
}

export function CommandCenterCharts({
  sessions,
  latestDetail,
  latestStats,
}: {
  sessions: SessionSummary[];
  latestDetail: SessionDetail | null;
  latestStats: SessionStatisticsResponse | null;
}) {
  // 1. Real Effect Sizes & 95% CIs from latest session's latest experiment revision
  const forestTests = useMemo<TestRow[]>(() => {
    const exps = latestStats?.experiments ?? [];
    if (exps.length === 0) return [];
    const latest = exps[exps.length - 1] as { tests?: TestRow[] };
    return (latest?.tests ?? []).filter(
      (t) =>
        t.method_id !== "descriptive_stats" &&
        typeof (t.effect_size_value ?? t.statistic_value) === "number"
    );
  }, [latestStats]);

  // 2. Real LLM Execution Latency by Agent (latest revision per agent)
  const latencyBars = useMemo(() => {
    const byAgent = new Map<AgentId, { latency: number; model: string | null }>();
    for (const exec of latestDetail?.agent_executions ?? []) {
      if (typeof exec.latency_ms === "number" && exec.latency_ms > 0) {
        byAgent.set(exec.agent_id, {
          latency: exec.latency_ms,
          model: exec.model,
        });
      }
    }
    return Array.from(byAgent.entries())
      .map(([agentId, info]) => ({
        agentId,
        name: AGENT_MAP[agentId]?.shortName ?? agentId,
        latency: info.latency,
        model: info.model,
      }))
      .sort((a, b) => b.latency - a.latency);
  }, [latestDetail]);

  const maxLatency = useMemo(
    () => Math.max(1, ...latencyBars.map((b) => b.latency)),
    [latencyBars]
  );

  // 3. Real SQLite Session Outcome Distribution
  const outcomeCounts = useMemo(() => {
    const counts = {
      completed: 0,
      limited: 0,
      active: 0,
      failed: 0,
    };
    for (const s of sessions) {
      if (s.status === "COMPLETED") counts.completed += 1;
      else if (s.status === "COMPLETED_WITH_LIMITATIONS") counts.limited += 1;
      else if (s.status === "RUNNING" || s.status === "PENDING" || s.status === "CREATED")
        counts.active += 1;
      else counts.failed += 1;
    }
    return counts;
  }, [sessions]);

  const totalSessions = Math.max(1, sessions.length);

  return (
    <section
      aria-label="Verified research telemetry charts"
      className="grid grid-cols-1 gap-5 lg:grid-cols-12"
    >
      {/* Chart 1: Nature-style Effect Size & 95% CI Forest Plot */}
      <div className="rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-surface)] p-5 lg:col-span-5">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <div>
            <h2 className="text-[14px] font-semibold tracking-tight text-[var(--rg-text)]">
              Effect Sizes &amp; 95% CI
            </h2>
            <p className="font-mono text-[10.5px] text-[var(--rg-muted)]">
              Latest computed experiment (deterministic Python)
            </p>
          </div>
          {latestDetail ? (
            <Link
              href={workspaceHref(latestDetail.session_id)}
              className="inline-flex items-center gap-0.5 font-mono text-[10.5px] text-[var(--rg-accent)] hover:underline"
            >
              Inspect
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          ) : null}
        </div>

        {forestTests.length === 0 ? (
          <div className="rounded-[6px] border border-dashed border-[var(--rg-border)] bg-[var(--rg-bg)] px-4 py-8 text-center text-xs text-[var(--rg-muted)]">
            No statistical tests executed yet.
          </div>
        ) : (
          <div className="space-y-4">
            {forestTests.map((t, idx) => {
              const val = Number(t.effect_size_value ?? t.statistic_value ?? 0);
              const isCorr =
                t.method_id.includes("correlation") ||
                t.effect_size_name === "r" ||
                t.effect_size_name === "rho";
              const minDomain = isCorr ? -1 : Math.min(0, val);
              const maxDomain = isCorr ? 1 : Math.max(1, val * 1.15);
              const span = maxDomain - minDomain || 1;
              const toPct = (v: number) =>
                Math.max(0, Math.min(100, ((v - minDomain) / span) * 100));

              const ciLow =
                t.confidence_interval?.lower !== null &&
                t.confidence_interval?.lower !== undefined
                  ? t.confidence_interval.lower
                  : null;
              const ciHigh =
                t.confidence_interval?.upper !== null &&
                t.confidence_interval?.upper !== undefined
                  ? t.confidence_interval.upper
                  : null;
              const zeroPct = toPct(0);
              const ptPct = toPct(val);

              return (
                <div key={`${t.method_id}-${idx}`} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--rg-text)]">
                      {t.method_id.replaceAll("_", " ")}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--rg-muted)]">
                      {t.statistic_name ?? "est"}={val.toFixed(4)} · p=
                      {formatScientificPValue(t.p_value)}
                    </span>
                  </div>

                  {/* Hairline Forest Plot Track */}
                  <div className="relative h-6 w-full rounded-[4px] bg-[var(--rg-elevated)]/65">
                    {/* Zero reference rule */}
                    <div
                      aria-hidden="true"
                      className="absolute bottom-1 top-1 w-px border-l border-dashed border-[var(--rg-border-strong)]"
                      style={{ left: `${zeroPct}%` }}
                    />
                    {/* 95% CI whisker */}
                    {ciLow !== null && ciHigh !== null ? (
                      <div
                        aria-hidden="true"
                        className="absolute top-1/2 h-[2px] -translate-y-1/2 bg-[var(--rg-accent)]"
                        style={{
                          left: `${toPct(ciLow)}%`,
                          width: `${Math.max(1.2, toPct(ciHigh) - toPct(ciLow))}%`,
                        }}
                      />
                    ) : null}
                    {/* Point estimate dot */}
                    <div
                      title={`${t.method_id}: ${val.toFixed(4)}`}
                      className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--rg-surface)] bg-[var(--rg-accent)]"
                      style={{ left: `${ptPct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-[var(--rg-muted)]">
                    <span>{isCorr ? "-1.0" : minDomain.toFixed(2)}</span>
                    <span>
                      {ciLow !== null && ciHigh !== null
                        ? `95% CI [${ciLow.toFixed(3)}, ${ciHigh.toFixed(3)}]`
                        : "CI unavailable"}
                    </span>
                    <span>{isCorr ? "+1.0" : maxDomain.toFixed(2)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Chart 2: Real Measured Agent Execution Latency */}
      <div className="rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-surface)] p-5 lg:col-span-4">
        <div className="mb-3">
          <h2 className="text-[14px] font-semibold tracking-tight text-[var(--rg-text)]">
            Agent Latency Telemetry
          </h2>
          <p className="font-mono text-[10.5px] text-[var(--rg-muted)]">
            Measured provider response time (latest run)
          </p>
        </div>

        {latencyBars.length === 0 ? (
          <div className="rounded-[6px] border border-dashed border-[var(--rg-border)] bg-[var(--rg-bg)] px-4 py-8 text-center text-xs text-[var(--rg-muted)]">
            No LLM latency telemetry recorded yet.
          </div>
        ) : (
          <div className="space-y-3">
            {latencyBars.map((row) => {
              const pct = Math.max(4, Math.round((row.latency / maxLatency) * 100));
              return (
                <div key={row.agentId} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--rg-text)]">{row.name}</span>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--rg-muted)]">
                      {row.latency >= 1000
                        ? `${(row.latency / 1000).toFixed(2)}s`
                        : `${row.latency}ms`}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-[2px] bg-[var(--rg-elevated)]">
                    <div
                      className="h-full bg-[var(--rg-accent)] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {row.model ? (
                    <div className="font-mono text-[9.5px] text-[var(--rg-muted)]">
                      {row.model}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Chart 3: Real Persisted Session Outcomes */}
      <div className="rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-surface)] p-5 lg:col-span-3">
        <div className="mb-3">
          <h2 className="text-[14px] font-semibold tracking-tight text-[var(--rg-text)]">
            Session Outcomes
          </h2>
          <p className="font-mono text-[10.5px] tabular-nums text-[var(--rg-muted)]">
            {sessions.length} persisted in SQLite
          </p>
        </div>

        {sessions.length === 0 ? (
          <div className="rounded-[6px] border border-dashed border-[var(--rg-border)] bg-[var(--rg-bg)] px-4 py-8 text-center text-xs text-[var(--rg-muted)]">
            No sessions yet.
          </div>
        ) : (
          <div className="space-y-4">
            {/* Stacked proportion bar */}
            <div className="flex h-3 w-full overflow-hidden rounded-[3px] bg-[var(--rg-elevated)]">
              {outcomeCounts.completed > 0 ? (
                <div
                  title={`Completed: ${outcomeCounts.completed}`}
                  style={{
                    width: `${(outcomeCounts.completed / totalSessions) * 100}%`,
                    backgroundColor: "var(--rg-status-completed-text)",
                  }}
                />
              ) : null}
              {outcomeCounts.limited > 0 ? (
                <div
                  title={`With limitations: ${outcomeCounts.limited}`}
                  style={{
                    width: `${(outcomeCounts.limited / totalSessions) * 100}%`,
                    backgroundColor: "var(--rg-status-warning-text)",
                  }}
                />
              ) : null}
              {outcomeCounts.active > 0 ? (
                <div
                  title={`Active/Ready: ${outcomeCounts.active}`}
                  style={{
                    width: `${(outcomeCounts.active / totalSessions) * 100}%`,
                    backgroundColor: "var(--rg-accent)",
                  }}
                />
              ) : null}
              {outcomeCounts.failed > 0 ? (
                <div
                  title={`Failed/Insufficient: ${outcomeCounts.failed}`}
                  style={{
                    width: `${(outcomeCounts.failed / totalSessions) * 100}%`,
                    backgroundColor: "var(--rg-status-failed-text)",
                  }}
                />
              ) : null}
            </div>

            <div className="divide-y divide-[var(--rg-border)] text-xs">
              {[
                { label: "Approved", value: outcomeCounts.completed, color: "var(--rg-status-completed-text)" },
                { label: "With limitations", value: outcomeCounts.limited, color: "var(--rg-status-warning-text)" },
                { label: "Active / Ready", value: outcomeCounts.active, color: "var(--rg-accent)" },
                { label: "Failed / Insuff.", value: outcomeCounts.failed, color: "var(--rg-status-failed-text)" },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between py-2">
                  <span className="inline-flex items-center gap-2 text-[var(--rg-muted)]">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-[2px]"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.label}
                  </span>
                  <span className="font-mono font-medium tabular-nums text-[var(--rg-text)]">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
