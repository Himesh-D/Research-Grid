"use client";

import { useMemo } from "react";
import type { AgentId, AgentStatus } from "@/types/research";

export type ActivityRange = "7d" | "30d" | "90d";
export type ActivityMetric = "tasks" | "experiments" | "sessions";

export interface DashboardStageItem {
  id: AgentId;
  number: string;
  stageName: string;
  agentName: string;
  status: AgentStatus;
  /** Short live detail line from backend state (e.g. "14 sources collected") */
  detail: string | null;
}

export interface LatestFinding {
  sessionId: string;
  sessionTitle: string;
  hypothesis: string;
  statisticalTest: string;
  pValue: number | null;
  effectSize: string | null;
  sampleSize: number | null;
  criticVerdict: string;
}

export interface ActivityPoint {
  /** ISO-8601 date string (YYYY-MM-DD) from backend history */
  date: string;
  /** Display label such as "Dec 21" */
  label: string;
  tasks: number;
  experiments: number;
  sessions: number;
}

export interface AnalyzedPoint {
  point: ActivityPoint;
  value: number;
  delta: number | null;
  pctChange: number | null;
  isMax: boolean;
  isMin: boolean;
  isJump: boolean;
  jumpDirection: "rise" | "drop" | null;
  isMarked: boolean;
}

export interface DashboardMetricsData {
  /** True only when live FastAPI + SQLite state is connected */
  isConnected: boolean;
  sessionTitle: string | null;
  currentPhase: string | null;
  totalSessions: number;
  completedTasks: number;
  activeTasks: number;
  stages: DashboardStageItem[];
  latestFinding: LatestFinding | null;
  /** Actual chronological activity history (empty when no backend data exists) */
  activityHistory: ActivityPoint[];
  /** ISO timestamp of the latest synced update, if connected */
  lastUpdatedAt: string | null;
}

export interface ComputedDashboardMetrics extends DashboardMetricsData {
  completedStagesCount: number;
  inProgressStagesCount: number;
  revisionStagesCount: number;
  failedStagesCount: number;
  remainingStagesCount: number;
  progressPercent: number;
  currentStageLabel: string;
  missingFields: string[];
}

export const CANONICAL_WORKFLOW_STAGES: Array<{
  id: AgentId;
  number: string;
  stageName: string;
  agentName: string;
}> = [
  { id: "research_lead", number: "01", stageName: "Scope", agentName: "Research Lead" },
  { id: "literature", number: "02", stageName: "Survey", agentName: "Literature" },
  { id: "data", number: "03", stageName: "Records", agentName: "Data" },
  { id: "hypothesis", number: "04", stageName: "Conjecture", agentName: "Hypothesis" },
  { id: "experiment", number: "05", stageName: "Trial", agentName: "Experiment" },
  { id: "critic", number: "06", stageName: "Scrutiny", agentName: "Critic" },
  { id: "report", number: "07", stageName: "Synthesis", agentName: "Report" },
];

/**
 * Truthful default state.
 * All counts are 0, stages are PENDING, and details/findings are null
 * until live backend state is provided.
 */
export const INITIAL_TRUTHFUL_DATA: DashboardMetricsData = {
  isConnected: false,
  sessionTitle: null,
  currentPhase: null,
  totalSessions: 0,
  completedTasks: 0,
  activeTasks: 0,
  stages: CANONICAL_WORKFLOW_STAGES.map((stage) => ({
    ...stage,
    status: "PENDING",
    detail: null,
  })),
  latestFinding: null,
  activityHistory: [],
  lastUpdatedAt: null,
};

const PREVIEW_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function buildPreviewActivitySeries(): ActivityPoint[] {
  // Deterministic illustrative values strictly for development animation preview.
  const offsets: Array<{
    daysAgo: number;
    tasks: number;
    experiments: number;
    sessions: number;
  }> = [
    { daysAgo: 84, tasks: 3, experiments: 1, sessions: 1 },
    { daysAgo: 72, tasks: 5, experiments: 2, sessions: 1 },
    { daysAgo: 61, tasks: 4, experiments: 2, sessions: 0 },
    { daysAgo: 49, tasks: 9, experiments: 5, sessions: 2 },
    { daysAgo: 38, tasks: 6, experiments: 2, sessions: 1 },
    { daysAgo: 28, tasks: 11, experiments: 5, sessions: 2 },
    { daysAgo: 21, tasks: 7, experiments: 3, sessions: 1 },
    { daysAgo: 14, tasks: 13, experiments: 6, sessions: 2 },
    { daysAgo: 9, tasks: 8, experiments: 4, sessions: 1 },
    { daysAgo: 6, tasks: 5, experiments: 2, sessions: 1 },
    { daysAgo: 5, tasks: 9, experiments: 6, sessions: 1 },
    { daysAgo: 4, tasks: 6, experiments: 3, sessions: 0 },
    { daysAgo: 3, tasks: 12, experiments: 5, sessions: 2 },
    { daysAgo: 2, tasks: 15, experiments: 8, sessions: 2 },
    { daysAgo: 1, tasks: 10, experiments: 4, sessions: 1 },
    { daysAgo: 0, tasks: 16, experiments: 7, sessions: 2 },
  ];

  const anchorMs = Date.UTC(2026, 11, 22);
  return offsets.map((entry) => {
    const d = new Date(anchorMs - entry.daysAgo * 24 * 60 * 60 * 1000);
    return {
      date: d.toISOString().slice(0, 10),
      label: `${PREVIEW_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`,
      tasks: entry.tasks,
      experiments: entry.experiments,
      sessions: entry.sessions,
    };
  });
}

/**
 * Development-only animation preview data. Returns truthful empty state in production.
 */
export function getPreviewAnimationSample(): DashboardMetricsData {
  if (process.env.NODE_ENV === "production") {
    return INITIAL_TRUTHFUL_DATA;
  }

  return {
    isConnected: false,
    sessionTitle: "Study Time & Mathematics Grade Association",
    currentPhase: "05 Trial (Experiment)",
    totalSessions: 12,
    completedTasks: 87,
    activeTasks: 3,
    stages: [
      { ...CANONICAL_WORKFLOW_STAGES[0], status: "COMPLETED", detail: "3 objectives scoped" },
      { ...CANONICAL_WORKFLOW_STAGES[1], status: "COMPLETED", detail: "14 sources collected" },
      { ...CANONICAL_WORKFLOW_STAGES[2], status: "COMPLETED", detail: "395 rows profiled" },
      { ...CANONICAL_WORKFLOW_STAGES[3], status: "COMPLETED", detail: "H1 pre-registered (α = 0.05)" },
      { ...CANONICAL_WORKFLOW_STAGES[4], status: "RUNNING", detail: "OLS & Spearman running" },
      { ...CANONICAL_WORKFLOW_STAGES[5], status: "PENDING", detail: "Awaiting trial results" },
      { ...CANONICAL_WORKFLOW_STAGES[6], status: "PENDING", detail: "Awaiting scrutiny" },
    ],
    latestFinding: {
      sessionId: "demo-preview",
      sessionTitle: "Study Time & Mathematics Grade Association",
      hypothesis: "Weekly study time positively associates with final mathematics grade after controlling for absences.",
      statisticalTest: "OLS Regression (HC3)",
      pValue: 0.0024,
      effectSize: "R² = 0.28",
      sampleSize: 395,
      criticVerdict: "APPROVED",
    },
    activityHistory: buildPreviewActivitySeries(),
    lastUpdatedAt: "2026-12-22 19:15 IST",
  };
}

/**
 * Separates real application data from visual animation state.
 */
export function useDashboardMetrics(
  liveData?: Partial<DashboardMetricsData>
): ComputedDashboardMetrics {
  return useMemo(() => {
    const merged: DashboardMetricsData = {
      ...INITIAL_TRUTHFUL_DATA,
      ...liveData,
      stages: liveData?.stages ?? INITIAL_TRUTHFUL_DATA.stages,
      activityHistory: liveData?.activityHistory ?? INITIAL_TRUTHFUL_DATA.activityHistory,
    };

    const totalStages = merged.stages.length || 1;
    let completedStagesCount = 0;
    let inProgressStagesCount = 0;
    let revisionStagesCount = 0;
    let failedStagesCount = 0;
    let currentStage: DashboardStageItem | undefined;

    for (const stage of merged.stages) {
      if (stage.status === "COMPLETED") {
        completedStagesCount += 1;
      } else if (stage.status === "RUNNING") {
        inProgressStagesCount += 1;
        if (!currentStage) currentStage = stage;
      } else if (stage.status === "REVISION_REQUIRED") {
        revisionStagesCount += 1;
        if (!currentStage) currentStage = stage;
      } else if (stage.status === "FAILED") {
        failedStagesCount += 1;
        if (!currentStage) currentStage = stage;
      }
    }

    const remainingStagesCount = Math.max(
      0,
      totalStages - completedStagesCount - inProgressStagesCount - failedStagesCount
    );

    const progressPercent = Math.round((completedStagesCount / totalStages) * 100);

    const currentStageLabel =
      merged.currentPhase ??
      (currentStage
        ? `${currentStage.number} ${currentStage.stageName} (${currentStage.agentName})`
        : completedStagesCount === totalStages
          ? "07 Synthesis Complete"
          : "No active stage");

    const missingFields: string[] = [];
    if (!merged.sessionTitle) missingFields.push("sessionTitle");
    if (!merged.currentPhase) missingFields.push("currentPhase");
    if (merged.stages.some((s) => s.detail === null)) missingFields.push("stage.detail");

    return {
      ...merged,
      completedStagesCount,
      inProgressStagesCount,
      revisionStagesCount,
      failedStagesCount,
      remainingStagesCount,
      progressPercent,
      currentStageLabel,
      missingFields,
    };
  }, [liveData]);
}

/** Filters historical points strictly within the requested window. */
export function filterActivityByRange(
  points: ActivityPoint[],
  range: ActivityRange
): ActivityPoint[] {
  if (points.length === 0) return [];
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  const anchor = Math.max(...points.map((p) => Date.parse(p.date)).filter(Number.isFinite));
  const cutoff = anchor - days * 24 * 60 * 60 * 1000;
  return points.filter((point) => {
    const ts = Date.parse(point.date);
    return Number.isFinite(ts) && ts >= cutoff;
  });
}

/**
 * Analyzes points to mark:
 * - highest point (isMax)
 * - lowest point (isMin)
 * - any rise or drop of >= 30% AND >= 3 units from the previous point (isJump)
 */
export function analyzeActivityPoints(
  points: ActivityPoint[],
  metric: ActivityMetric
): AnalyzedPoint[] {
  if (points.length === 0) return [];

  const values = points.map((p) => p[metric]);
  const maxVal = Math.max(...values);
  const minVal = Math.min(...values);

  // Mark the first occurrence of max and min when values tie
  const firstMaxIdx = values.indexOf(maxVal);
  const firstMinIdx = values.indexOf(minVal);

  return points.map((point, idx) => {
    const value = point[metric];
    const prev = idx > 0 ? points[idx - 1][metric] : null;
    const delta = prev !== null ? value - prev : null;
    const pctChange =
      prev !== null && prev > 0
        ? Math.round(((value - prev) / prev) * 100)
        : prev === 0 && value > 0
          ? 100
          : null;

    const absDelta = delta !== null ? Math.abs(delta) : 0;
    const isJump =
      delta !== null &&
      absDelta >= 3 &&
      (prev === 0 ? true : Math.abs(delta) / (prev ?? 1) >= 0.3);

    const jumpDirection: "rise" | "drop" | null = isJump
      ? delta! > 0
        ? "rise"
        : "drop"
      : null;

    const isMax = idx === firstMaxIdx && maxVal !== minVal;
    const isMin = idx === firstMinIdx && maxVal !== minVal;

    return {
      point,
      value,
      delta,
      pctChange,
      isMax,
      isMin,
      isJump,
      jumpDirection,
      isMarked: isMax || isMin || isJump,
    };
  });
}

/** Generates clean calendar axis labels for the selected window. */
export function getWindowAxisLabels(range: ActivityRange): string[] {
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  const steps = range === "7d" ? 6 : 4;
  const labels: string[] = [];
  const now = new Date();

  for (let i = steps; i >= 0; i--) {
    const offsetDays = Math.round((days - 1) * (i / steps));
    const d = new Date(now);
    d.setDate(now.getDate() - offsetDays);
    labels.push(
      d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })
    );
  }
  return labels;
}
