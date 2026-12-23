"use client";

import { useMemo, useRef, useState } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import {
  Activity,
  CheckCircle2,
  FolderKanban,
  Gauge,
  TrendingUp,
  Clock,
  AlertCircle,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { AnimatedCounter } from "@/components/dashboard/AnimatedCounter";
import {
  analyzeActivityPoints,
  filterActivityByRange,
  getWindowAxisLabels,
  useDashboardMetrics,
  type ActivityMetric,
  type ActivityPoint,
  type ActivityRange,
  type AnalyzedPoint,
  type DashboardMetricsData,
} from "@/hooks/useDashboardMetrics";
import type { AgentStatus } from "@/types/research";

const RANGE_OPTIONS: Array<{ id: ActivityRange; label: string }> = [
  { id: "7d", label: "7 Days" },
  { id: "30d", label: "30 Days" },
  { id: "90d", label: "90 Days" },
];

const METRIC_OPTIONS: Array<{ id: ActivityMetric; label: string }> = [
  { id: "tasks", label: "Tasks Completed" },
  { id: "experiments", label: "Experiments" },
  { id: "sessions", label: "Sessions" },
];

const STAGE_META: Record<
  AgentStatus,
  {
    label: string;
    dotColor: string;
    textColor: string;
    bgColor: string;
    borderColor: string;
    barColor: string;
  }
> = {
  COMPLETED: {
    label: "Completed",
    dotColor: "var(--rg-accent-cyan)",
    textColor: "var(--rg-status-completed-text)",
    bgColor: "var(--rg-status-completed-bg)",
    borderColor: "var(--rg-status-completed-border)",
    barColor: "var(--rg-accent-cyan)",
  },
  RUNNING: {
    label: "In Progress",
    dotColor: "var(--rg-accent)",
    textColor: "var(--rg-status-running-text)",
    bgColor: "var(--rg-status-running-bg)",
    borderColor: "var(--rg-status-running-border)",
    barColor: "var(--rg-accent)",
  },
  DIAGNOSING: {
    label: "Diagnosing",
    dotColor: "var(--rg-status-warning-text)",
    textColor: "var(--rg-status-warning-text)",
    bgColor: "var(--rg-status-warning-bg)",
    borderColor: "var(--rg-status-warning-border)",
    barColor: "var(--rg-status-warning-text)",
  },
  RECOVERING: {
    label: "Recovering",
    dotColor: "var(--rg-status-warning-text)",
    textColor: "var(--rg-status-warning-text)",
    bgColor: "var(--rg-status-warning-bg)",
    borderColor: "var(--rg-status-warning-border)",
    barColor: "var(--rg-status-warning-text)",
  },
  RETRYING: {
    label: "Retrying",
    dotColor: "var(--rg-accent)",
    textColor: "var(--rg-status-running-text)",
    bgColor: "var(--rg-status-running-bg)",
    borderColor: "var(--rg-status-running-border)",
    barColor: "var(--rg-accent)",
  },
  REVISION_REQUIRED: {
    label: "Requires Revision",
    dotColor: "var(--rg-status-warning-text)",
    textColor: "var(--rg-status-warning-text)",
    bgColor: "var(--rg-status-warning-bg)",
    borderColor: "var(--rg-status-warning-border)",
    barColor: "var(--rg-status-warning-text)",
  },
  FAILED: {
    label: "Failed",
    dotColor: "var(--rg-status-failed-text)",
    textColor: "var(--rg-status-failed-text)",
    bgColor: "var(--rg-status-failed-bg)",
    borderColor: "var(--rg-status-failed-border)",
    barColor: "var(--rg-status-failed-text)",
  },
  SKIPPED: {
    label: "Skipped",
    dotColor: "var(--rg-text-tertiary)",
    textColor: "var(--rg-text-secondary)",
    bgColor: "var(--rg-surface-subtle)",
    borderColor: "var(--rg-border)",
    barColor: "var(--rg-border-strong)",
  },
  PENDING: {
    label: "Pending",
    dotColor: "var(--rg-status-pending-text)",
    textColor: "var(--rg-status-pending-text)",
    bgColor: "var(--rg-status-pending-bg)",
    borderColor: "var(--rg-status-pending-border)",
    barColor: "var(--rg-surface-subtle)",
  },
};

function formatPointChange(item: AnalyzedPoint): string {
  if (item.delta === null) return "Baseline point";
  const sign = item.delta > 0 ? "+" : "";
  const pct =
    item.pctChange !== null
      ? ` (${item.pctChange > 0 ? "+" : ""}${item.pctChange}%)`
      : "";
  return `${sign}${item.delta} vs prev${pct}`;
}

function getMarkerTag(item: AnalyzedPoint): string | null {
  const tags: string[] = [];
  if (item.isMax) tags.push("Highest");
  if (item.isMin) tags.push("Lowest");
  if (item.jumpDirection === "rise") tags.push("Sharp rise");
  if (item.jumpDirection === "drop") tags.push("Sharp drop");
  return tags.length > 0 ? tags.join(" · ") : null;
}

function ActivityAreaChart({
  points,
  metric,
  range,
  revealed,
}: {
  points: ActivityPoint[];
  metric: ActivityMetric;
  range: ActivityRange;
  revealed: boolean;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const axisLabels = useMemo(() => getWindowAxisLabels(range), [range]);
  const analyzed = useMemo(
    () => analyzeActivityPoints(points, metric),
    [points, metric]
  );

  const width = 920;
  const height = 240;
  const padLeft = 56;
  const padRight = 24;
  const padTop = 22;
  const padBottom = 42;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const hasData = analyzed.length > 0;
  const values = hasData ? analyzed.map((a) => a.value) : [];
  const maxVal = hasData ? Math.max(4, Math.ceil(Math.max(...values) * 1.2)) : 4;
  const yTicks = [0, Math.round(maxVal / 2), maxVal];

  const coords = hasData
    ? analyzed.map((item, i) => {
        const x =
          analyzed.length === 1
            ? padLeft + innerW / 2
            : padLeft + (i / (analyzed.length - 1)) * innerW;
        const y = padTop + innerH - (item.value / maxVal) * innerH;
        return { x, y, item };
      })
    : [];

  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath = hasData
    ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
    : "";

  const baselinePath = `M ${padLeft} ${(padTop + innerH).toFixed(1)} L ${(padLeft + innerW).toFixed(1)} ${(padTop + innerH).toFixed(1)}`;
  const activeEntry = activeIdx !== null && coords[activeIdx] ? coords[activeIdx] : null;
  const metricLabel =
    METRIC_OPTIONS.find((m) => m.id === metric)?.label ?? "Count";

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[236px] w-full overflow-visible"
        role="img"
        aria-label={`Research activity ${metricLabel} chart for the last ${range}`}
      >
        <defs>
          <linearGradient id="rg-activity-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--rg-accent-cyan)" stopOpacity="0.24" />
            <stop offset="70%" stopColor="var(--rg-accent)" stopOpacity="0.06" />
            <stop offset="100%" stopColor="var(--rg-accent)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="rg-activity-line" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--rg-accent-cyan)" />
            <stop offset="100%" stopColor="var(--rg-accent)" />
          </linearGradient>
        </defs>

        {/* Y-axis title */}
        <text
          x={14}
          y={padTop + innerH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${padTop + innerH / 2})`}
          fill="var(--rg-text-tertiary)"
          fontSize="10"
          className="font-mono"
        >
          {metricLabel}
        </text>

        {/* Horizontal gridlines + Y ticks */}
        {yTicks.map((tick) => {
          const y = padTop + innerH - (tick / maxVal) * innerH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={padLeft + innerW}
                y2={y}
                stroke="var(--rg-border)"
                strokeWidth="1"
                strokeDasharray={tick === 0 ? undefined : "3 5"}
              />
              <text
                x={padLeft - 10}
                y={y + 3.5}
                textAnchor="end"
                fill="var(--rg-text-tertiary)"
                fontSize="10"
                className="font-mono"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Baseline axis */}
        <motion.path
          d={baselinePath}
          fill="none"
          stroke={hasData ? "var(--rg-border-strong)" : "url(#rg-activity-line)"}
          strokeWidth={hasData ? 1 : 1.5}
          strokeOpacity={hasData ? 1 : 0.45}
          initial={{ pathLength: 0 }}
          animate={revealed ? { pathLength: 1 } : { pathLength: 0 }}
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
        />

        {/* Historical area & line */}
        {hasData ? (
          <>
            <motion.path
              d={areaPath}
              fill="url(#rg-activity-area)"
              initial={{ opacity: 0 }}
              animate={revealed ? { opacity: 1 } : { opacity: 0 }}
              transition={{ duration: 0.6, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
            />
            <motion.path
              d={linePath}
              fill="none"
              stroke="url(#rg-activity-line)"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={revealed ? { pathLength: 1 } : { pathLength: 0 }}
              transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
            />

            {/* Data points + marked highlights + twice-pulse on initial appearance */}
            {coords.map(({ x, y, item }, idx) => {
              const isSelected = activeIdx === idx;
              const markerTag = getMarkerTag(item);
              const markerStroke = item.isMax
                ? "var(--rg-accent-cyan)"
                : item.isMin
                  ? "var(--rg-text-secondary)"
                  : item.jumpDirection === "rise"
                    ? "var(--rg-status-completed-text)"
                    : item.jumpDirection === "drop"
                      ? "var(--rg-status-warning-text)"
                      : "var(--rg-accent-cyan)";

              return (
                <g
                  key={`${item.point.date}-${idx}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${item.point.date}: ${item.value} ${metricLabel.toLowerCase()}, ${formatPointChange(item)}${markerTag ? `, ${markerTag}` : ""}`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onMouseLeave={() => setActiveIdx((prev) => (prev === idx ? null : prev))}
                  onFocus={() => setActiveIdx(idx)}
                  onBlur={() => setActiveIdx((prev) => (prev === idx ? null : prev))}
                  onClick={() => setActiveIdx((prev) => (prev === idx ? null : idx))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActiveIdx((prev) => (prev === idx ? null : idx));
                    } else if (e.key === "Escape") {
                      setActiveIdx(null);
                    }
                  }}
                  className="cursor-pointer outline-none"
                >
                  {/* Generous accessible tap/hover target */}
                  <circle cx={x} cy={y} r="15" fill="transparent" />

                  {/* Pulse twice on initial appearance for marked points, then stop */}
                  {item.isMarked && !prefersReducedMotion ? (
                    <motion.circle
                      cx={x}
                      cy={y}
                      r={5.5}
                      fill="none"
                      stroke={markerStroke}
                      strokeWidth={1.6}
                      initial={{ scale: 1, opacity: 0 }}
                      animate={
                        revealed
                          ? {
                              scale: [1, 2.25, 1, 2.25, 1],
                              opacity: [0, 0.72, 0, 0.72, 0],
                            }
                          : { opacity: 0 }
                      }
                      transition={{
                        duration: 1.4,
                        delay: 0.75 + idx * 0.03,
                        ease: "easeOut",
                      }}
                    />
                  ) : null}

                  {/* Outer marker ring for highest, lowest, or >=30% & >=3 jump */}
                  {item.isMarked ? (
                    <circle
                      cx={x}
                      cy={y}
                      r={isSelected ? 7.5 : 6.2}
                      fill="none"
                      stroke={markerStroke}
                      strokeWidth={1.4}
                      strokeOpacity={0.85}
                    />
                  ) : null}

                  <motion.circle
                    cx={x}
                    cy={y}
                    r={isSelected ? 4.8 : item.isMarked ? 3.9 : 3}
                    fill={item.isMarked ? markerStroke : "var(--rg-surface-solid)"}
                    stroke={
                      isSelected
                        ? "var(--rg-accent)"
                        : item.isMarked
                          ? "var(--rg-surface-solid)"
                          : "var(--rg-accent-cyan)"
                    }
                    strokeWidth={isSelected ? 2.2 : 1.8}
                    initial={{ scale: 0, opacity: 0 }}
                    animate={revealed ? { scale: 1, opacity: 1 } : { scale: 0, opacity: 0 }}
                    transition={{
                      duration: 0.22,
                      delay: 0.42 + idx * 0.03,
                    }}
                  />
                </g>
              );
            })}
          </>
        ) : null}

        {/* X-axis date ticks */}
        {(hasData ? analyzed.map((a) => a.point.label) : axisLabels).map((lbl, idx, arr) => {
          // Thin out dense date labels cleanly while preserving start/end
          const step = arr.length > 10 ? 2 : 1;
          const isEdge = idx === 0 || idx === arr.length - 1;
          if (!isEdge && idx % step !== 0) return null;

          const x =
            arr.length === 1
              ? padLeft + innerW / 2
              : padLeft + (idx / (arr.length - 1)) * innerW;
          return (
            <text
              key={`${lbl}-${idx}`}
              x={x}
              y={height - 20}
              textAnchor={
                idx === 0 ? "start" : idx === arr.length - 1 ? "end" : "middle"
              }
              fill="var(--rg-text-tertiary)"
              fontSize="10"
              className="font-mono"
            >
              {lbl}
            </text>
          );
        })}

        {/* X-axis title */}
        <text
          x={padLeft + innerW / 2}
          y={height - 4}
          textAnchor="middle"
          fill="var(--rg-text-tertiary)"
          fontSize="10"
          className="font-mono"
        >
          Date
        </text>
      </svg>

      {/* Interactive popup on hover, focus, or tap */}
      {activeEntry ? (
        <div
          role="status"
          className="pointer-events-none absolute -top-2 z-20 min-w-[148px] -translate-x-1/2 rounded-xl border border-[var(--rg-border-strong)] bg-[var(--rg-surface-solid)] px-3 py-2 text-[11px] shadow-md"
          style={{
            left: `${Math.min(88, Math.max(12, (activeEntry.x / width) * 100))}%`,
          }}
        >
          <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--rg-text-tertiary)]">
            <span>{activeEntry.item.point.date}</span>
            {getMarkerTag(activeEntry.item) ? (
              <span className="font-semibold text-[var(--rg-accent-cyan)]">
                {getMarkerTag(activeEntry.item)}
              </span>
            ) : null}
          </div>
          <div className="mt-0.5 text-[12.5px] font-semibold tabular-nums text-[var(--rg-text-primary)]">
            {activeEntry.item.value}{" "}
            <span className="text-[11px] font-normal text-[var(--rg-text-secondary)]">
              {metricLabel.toLowerCase()}
            </span>
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[var(--rg-text-secondary)]">
            {formatPointChange(activeEntry.item)}
          </div>
        </div>
      ) : null}

      {/* Truthful empty overlay when no historical records exist */}
      {!hasData ? (
        <div className="pointer-events-none absolute inset-x-0 top-[30px] flex justify-center px-4">
          <div className="flex max-w-md items-start gap-2.5 rounded-xl border border-dashed border-[var(--rg-border-strong)] bg-[var(--rg-surface)]/92 px-3.5 py-2.5 text-left backdrop-blur-xs">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rg-text-tertiary)]"
              strokeWidth={1.85}
              aria-hidden="true"
            />
            <div>
              <div className="text-[12px] font-semibold text-[var(--rg-text-primary)]">
                No historical activity recorded ({range.toUpperCase()})
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--rg-text-secondary)]">
                Completed tasks, experiments, and sessions will plot here as you
                run studies.
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Three meaningful lower dashboard groups revealed progressively on scroll:
 * 1. Research Overview
 * 2. Research Status (with sessionTitle, currentPhase, and per-stage detail)
 * 3. Research Activity (full-width chart with highest/lowest/30%+3-unit markers)
 */
export function DashboardInsights({
  liveData,
  isDev = false,
  isPreview = false,
  onTogglePreview,
}: {
  liveData?: Partial<DashboardMetricsData>;
  isDev?: boolean;
  isPreview?: boolean;
  onTogglePreview?: () => void;
}) {
  const metrics = useDashboardMetrics(liveData);
  const [range, setRange] = useState<ActivityRange>("7d");
  const [activityMetric, setActivityMetric] = useState<ActivityMetric>("tasks");

  const overviewRef = useRef<HTMLElement | null>(null);
  const statusRef = useRef<HTMLElement | null>(null);
  const activityRef = useRef<HTMLElement | null>(null);

  const overviewInView = useInView(overviewRef, { once: true, amount: 0.22 });
  const statusInView = useInView(statusRef, { once: true, amount: 0.22 });
  const activityInView = useInView(activityRef, { once: true, amount: 0.22 });

  const filteredPoints = useMemo(
    () => filterActivityByRange(metrics.activityHistory, range),
    [metrics.activityHistory, range]
  );

  const overviewCards: Array<{
    key: string;
    label: string;
    value: number;
    suffix?: string;
    meta: string;
    icon: LucideIcon;
    progress?: number;
  }> = [
    {
      key: "sessions",
      label: "Total Research Sessions",
      value: metrics.totalSessions,
      meta: isPreview
        ? "Development preview value"
        : metrics.isConnected
          ? "Saved research sessions"
          : "No sessions recorded yet",
      icon: FolderKanban,
    },
    {
      key: "completed",
      label: "Completed Tasks",
      value: metrics.completedTasks,
      meta: isPreview
        ? "Development preview value"
        : metrics.isConnected
          ? "Verified stage completions"
          : "Awaiting completed runs",
      icon: CheckCircle2,
    },
    {
      key: "active",
      label: "Currently Active Tasks",
      value: metrics.activeTasks,
      meta: isPreview
        ? "Development preview value"
        : metrics.isConnected
          ? "Currently running"
          : "No active runs",
      icon: Activity,
    },
    {
      key: "progress",
      label: "Overall Research Progress",
      value: metrics.progressPercent,
      suffix: "%",
      meta: `${metrics.completedStagesCount} of ${metrics.stages.length} stages completed`,
      icon: Gauge,
      progress: metrics.progressPercent,
    },
  ];

  return (
    <div className="space-y-4 pt-1">
      {/* ===================================================
          GROUP 1: RESEARCH OVERVIEW
          =================================================== */}
      <motion.section
        ref={overviewRef}
        aria-labelledby="research-overview-heading"
        initial={{ opacity: 0, y: 18 }}
        animate={overviewInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
        transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
        className="space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="research-overview-heading"
              className="text-[14.5px] font-semibold tracking-tight text-[var(--rg-text-primary)]"
            >
              Research Overview
            </h2>
            <p className="text-[11.5px] text-[var(--rg-text-secondary)]">
              Current research metrics across your workspace.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isDev && isPreview ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--rg-status-warning-border)] bg-[var(--rg-status-warning-bg)] px-2.5 py-1 font-mono text-[10px] font-medium text-[var(--rg-status-warning-text)]">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-[var(--rg-status-warning-text)]"
                />
                Example Data (Dev Only)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface)] px-2.5 py-1 font-mono text-[10px] font-medium text-[var(--rg-text-secondary)]">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: metrics.isConnected
                      ? "var(--rg-accent-cyan)"
                      : "var(--rg-status-pending-text)",
                  }}
                />
                {metrics.isConnected ? "Live Status" : "Standby"}
              </span>
            )}
            {isDev && onTogglePreview ? (
              <button
                type="button"
                onClick={onTogglePreview}
                className="rg-btn-secondary inline-flex h-8 items-center rounded-xl px-3 font-mono text-[10.5px] font-medium"
              >
                {isPreview ? "Show Empty State" : "Show Preview Data"}
              </button>
            ) : null}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {overviewCards.map((card, idx) => {
            const Icon = card.icon;
            return (
              <motion.div
                key={card.key}
                initial={{ opacity: 0, y: 12, scale: 0.985 }}
                animate={
                  overviewInView
                    ? { opacity: 1, y: 0, scale: 1 }
                    : { opacity: 0, y: 12, scale: 0.985 }
                }
                transition={{
                  duration: 0.42,
                  delay: 0.06 + idx * 0.06,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="rg-surface-card rg-surface-card-interactive rounded-xl px-4.5 py-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[12px] font-medium text-[var(--rg-text-secondary)]">
                    {card.label}
                  </span>
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--rg-border)]"
                    style={{
                      backgroundColor: "var(--rg-accent-cyan-soft)",
                      color: "var(--rg-accent-cyan)",
                    }}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                  </span>
                </div>

                <div className="mt-2.5 text-[24px] font-bold leading-none tracking-tight tabular-nums text-[var(--rg-text-primary)]">
                  <AnimatedCounter
                    value={card.value}
                    active={overviewInView}
                    suffix={card.suffix}
                  />
                </div>

                {typeof card.progress === "number" ? (
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--rg-surface-subtle)] ring-1 ring-[var(--rg-border)]">
                    <motion.div
                      className="h-full rounded-full"
                      style={{
                        backgroundColor: "var(--rg-accent-cyan)",
                      }}
                      initial={{ width: "0%" }}
                      animate={{
                        width: overviewInView ? `${card.progress}%` : "0%",
                      }}
                      transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </div>
                ) : null}

                <p className="mt-2 font-mono text-[10.5px] text-[var(--rg-text-tertiary)]">
                  {card.meta}
                </p>
              </motion.div>
            );
          })}
        </div>
      </motion.section>

      {/* ===================================================
          GROUP 2: RESEARCH STATUS
          =================================================== */}
      <motion.section
        ref={statusRef}
        aria-labelledby="research-status-heading"
        initial={{ opacity: 0, y: 18 }}
        animate={statusInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
        transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
        className="rg-surface-card rounded-xl px-6 py-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="research-status-heading"
              className="text-[15.5px] font-semibold tracking-tight text-[var(--rg-text-primary)]"
            >
              Research Status
            </h2>
            <p className="mt-0.5 truncate text-[12.5px] font-medium text-[var(--rg-text-secondary)]">
              {metrics.sessionTitle ?? "No active session"}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                Current Phase
              </div>
              <div className="text-[12.5px] font-semibold text-[var(--rg-text-primary)]">
                {metrics.currentStageLabel}
              </div>
            </div>
            <div className="h-7 w-px bg-[var(--rg-border)]" aria-hidden="true" />
            <div className="min-w-[56px] text-right">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                Complete
              </div>
              <div className="text-[17px] font-bold leading-tight tabular-nums text-[var(--rg-accent-cyan)]">
                <AnimatedCounter
                  value={metrics.progressPercent}
                  active={statusInView}
                  suffix="%"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Clean 7-segment horizontal progress indicator */}
        <div
          className="mt-4 grid grid-cols-7 gap-1.5"
          role="progressbar"
          aria-valuenow={metrics.progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Overall seven-stage research completion"
        >
          {metrics.stages.map((stage, idx) => {
            const meta = STAGE_META[stage.status];
            const isFilled = stage.status !== "PENDING" && stage.status !== "SKIPPED";
            return (
              <div
                key={stage.id}
                title={`${stage.number} ${stage.stageName} (${stage.agentName}): ${meta.label}`}
                className="h-2 overflow-hidden rounded-full border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)]"
              >
                <motion.div
                  className="h-full origin-left rounded-full"
                  style={{ backgroundColor: meta.barColor }}
                  initial={{ scaleX: 0 }}
                  animate={{
                    scaleX: statusInView && isFilled ? 1 : 0,
                  }}
                  transition={{
                    duration: 0.5,
                    delay: idx * 0.05,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* Compact summary row */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono text-[11px] text-[var(--rg-text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--rg-accent-cyan)]" />
              Completed:{" "}
              <strong className="tabular-nums text-[var(--rg-text-primary)]">
                <AnimatedCounter value={metrics.completedStagesCount} active={statusInView} />
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--rg-accent)]" />
              In Progress:{" "}
              <strong className="tabular-nums text-[var(--rg-text-primary)]">
                <AnimatedCounter value={metrics.inProgressStagesCount} active={statusInView} />
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--rg-status-pending-text)]" />
              Remaining:{" "}
              <strong className="tabular-nums text-[var(--rg-text-primary)]">
                <AnimatedCounter value={metrics.remainingStagesCount} active={statusInView} />
              </strong>
            </span>
            {metrics.revisionStagesCount > 0 ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--rg-status-warning-text)]" />
                Requires Revision:{" "}
                <strong className="tabular-nums text-[var(--rg-text-primary)]">
                  {metrics.revisionStagesCount}
                </strong>
              </span>
            ) : null}
            {metrics.failedStagesCount > 0 ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--rg-status-failed-text)]" />
                Failed:{" "}
                <strong className="tabular-nums text-[var(--rg-text-primary)]">
                  {metrics.failedStagesCount}
                </strong>
              </span>
            ) : null}
          </div>

          {metrics.missingFields.length > 0 ? (
            <span className="font-mono text-[10px] text-[var(--rg-text-tertiary)]">
              Missing fields: {metrics.missingFields.join(", ")}
            </span>
          ) : null}
        </div>

        {/* Seven numbered stages with short detail line */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {metrics.stages.map((stage, idx) => {
            const meta = STAGE_META[stage.status];
            return (
              <motion.div
                key={stage.id}
                initial={{ opacity: 0, y: 8 }}
                animate={statusInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
                transition={{
                  duration: 0.35,
                  delay: 0.1 + idx * 0.04,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="flex flex-col justify-between rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] px-3 py-2.5 transition-colors duration-200 hover:border-[var(--rg-border-strong)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[10px] text-[var(--rg-text-tertiary)]">
                      {stage.number}
                    </span>
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: meta.dotColor }}
                    />
                  </div>
                  <div className="mt-1 truncate text-[12px] font-semibold text-[var(--rg-text-primary)]">
                    {stage.stageName}
                  </div>
                  <div className="truncate text-[10px] text-[var(--rg-text-tertiary)]">
                    {stage.agentName}
                  </div>
                </div>

                <div className="mt-2 space-y-1">
                  <span
                    className="inline-flex w-fit items-center rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-medium"
                    style={{
                      color: meta.textColor,
                      backgroundColor: meta.bgColor,
                      borderColor: meta.borderColor,
                    }}
                  >
                    {meta.label}
                  </span>
                  <p className="line-clamp-2 text-[10.5px] leading-snug text-[var(--rg-text-secondary)]">
                    {stage.detail ?? "Awaiting detail"}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.section>

      {/* ===================================================
          GROUP 3: RESEARCH ACTIVITY (Full Card Width)
          =================================================== */}
      <motion.section
        ref={activityRef}
        aria-labelledby="research-activity-heading"
        initial={{ opacity: 0, y: 18 }}
        animate={activityInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
        transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
        className="rg-surface-card rounded-xl px-6 py-5"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--rg-border)]"
              style={{
                backgroundColor: "var(--rg-accent-cyan-soft)",
                color: "var(--rg-accent-cyan)",
              }}
            >
              <TrendingUp className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            </span>
            <div>
              <h2
                id="research-activity-heading"
                className="text-[15.5px] font-semibold tracking-tight text-[var(--rg-text-primary)]"
              >
                Research Activity
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--rg-text-secondary)]">
                Activity trend across your saved research runs. Marked points
                highlight peaks, lows, and shifts of 30%+ (3+ units).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Metric selector */}
            <div
              role="group"
              aria-label="Activity metric"
              className="inline-flex rounded-xl border border-[var(--rg-border-strong)] bg-[var(--rg-surface-subtle)] p-0.5"
            >
              {METRIC_OPTIONS.map((opt) => {
                const selected = activityMetric === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setActivityMetric(opt.id)}
                    className={`rg-filter-pill inline-flex h-8 items-center rounded-[10px] px-2.5 text-[11.5px] font-medium ${
                      selected
                        ? "rg-filter-pill-active"
                        : "text-[var(--rg-text-secondary)] hover:text-[var(--rg-text-primary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Range filters: 7 / 30 / 90 Days */}
            <div
              role="group"
              aria-label="Time range filter"
              className="inline-flex rounded-xl border border-[var(--rg-border-strong)] bg-[var(--rg-surface-subtle)] p-0.5"
            >
              {RANGE_OPTIONS.map((opt) => {
                const selected = range === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setRange(opt.id)}
                    className={`rg-filter-pill inline-flex h-8 items-center rounded-[10px] px-2.5 font-mono text-[11px] font-medium ${
                      selected
                        ? "rg-filter-pill-active"
                        : "text-[var(--rg-text-secondary)] hover:text-[var(--rg-text-primary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <ActivityAreaChart
          points={filteredPoints}
          metric={activityMetric}
          range={range}
          revealed={activityInView}
        />

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rg-border)] pt-2.5 font-mono text-[10.5px] text-[var(--rg-text-tertiary)]">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3 w-3" strokeWidth={1.85} aria-hidden="true" />
            {metrics.lastUpdatedAt
              ? `Updated: ${metrics.lastUpdatedAt}`
              : "No activity recorded yet"}
          </span>
          <span>
            {filteredPoints.length} data{" "}
            {filteredPoints.length === 1 ? "point" : "points"} in selected window
          </span>
        </div>
      </motion.section>
    </div>
  );
}
