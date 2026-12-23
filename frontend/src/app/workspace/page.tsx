"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  GitCompare,
  LayoutGrid,
  Play,
  RotateCcw,
  Sliders,
  X,
  XCircle,
} from "lucide-react";
import { AnimatedCounter } from "@/components/dashboard/AnimatedCounter";
import {
  ChartFrame,
  CorrelationHeatmap,
  EffectSizeCIChart,
  ExperimentPlot,
  HistogramChart,
  type ExploreScatterPoint,
} from "@/components/workspace/WorkspaceCharts";
import {
  deriveReportFromState,
  getEmptyWorkspaceSession,
  getExampleWorkspaceSession,
  STAGE_ORDER,
  type StageStatus,
  type WorkspaceSessionData,
  type WorkspaceStageId,
} from "@/lib/workspaceService";
import {
  computeColumnSummaries,
  computeCorrelationMatrix,
  computeHistogram,
  countDuplicateRows,
  formatPValue,
  runCorrelationExperiment,
  runGroupComparisonExperiment,
  type DataRow,
} from "@/lib/workspaceStats";
import { cn } from "@/lib/utils";

function statusSymbol(status: StageStatus): string {
  if (status === "done") return "✓";
  if (status === "running") return "●";
  if (status === "needs_changes") return "⚠";
  if (status === "failed") return "✕";
  return "○";
}

function StatusBadgePill({ status }: { status: StageStatus }) {
  const cfg =
    status === "done"
      ? {
          symbol: "✓",
          label: "Done",
          bg: "var(--rg-status-completed-bg)",
          border: "var(--rg-status-completed-border)",
          text: "var(--rg-status-completed-text)",
        }
      : status === "running"
        ? {
            symbol: "●",
            label: "Running",
            bg: "var(--rg-status-running-bg)",
            border: "var(--rg-status-running-border)",
            text: "var(--rg-status-running-text)",
          }
        : status === "needs_changes"
          ? {
              symbol: "⚠",
              label: "Needs changes",
              bg: "var(--rg-status-warning-bg)",
              border: "var(--rg-status-warning-border)",
              text: "var(--rg-status-warning-text)",
            }
          : status === "failed"
            ? {
                symbol: "✕",
                label: "Failed",
                bg: "var(--rg-status-failed-bg)",
                border: "var(--rg-status-failed-border)",
                text: "var(--rg-status-failed-text)",
              }
            : {
                symbol: "○",
                label: "Waiting",
                bg: "var(--rg-status-pending-bg)",
                border: "var(--rg-status-pending-border)",
                text: "var(--rg-status-pending-text)",
              };

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-medium"
      style={{
        backgroundColor: cfg.bg,
        borderColor: cfg.border,
        color: cfg.text,
      }}
    >
      <span aria-hidden="true">{cfg.symbol}</span>
      <span>{cfg.label}</span>
    </span>
  );
}

const STAGE_INTRO: Record<WorkspaceStageId, string> = {
  plan: "Defines the study objectives, scope, and statistical method.",
  literature: "Collects and screens supporting or contrasting research papers.",
  data: "Profiles the dataset, computes summary statistics, and checks distributions.",
  hypotheses: "Formulates testable null (H0) and alternative (H1) hypotheses.",
  experiments: "Runs deterministic statistical tests and checks test assumptions.",
  review: "Audits statistical validity, assumptions, and claim strength.",
  report: "Synthesizes the final answer, key numbers, and limitations.",
};

const STAT_DEFINITIONS = {
  SD: "Standard Deviation: average spread of values around the mean.",
  median: "Median: the middle value when all observations are sorted.",
  pValue: "p-value: probability of observing this result (or more extreme) if H0 is true.",
  effectSize: "Effect size: standardized magnitude of the relationship or difference.",
  CI: "Confidence Interval: 95% range of plausible values for the true population parameter.",
};

export default function WorkspacePage() {
  const [dataMode, setDataMode] = useState<"empty" | "example">("empty");
  const [session, setSession] = useState<WorkspaceSessionData>(() =>
    getEmptyWorkspaceSession()
  );
  const [activeStage, setActiveStage] = useState<WorkspaceStageId>("plan");
  const [allGraphsView, setAllGraphsView] = useState(false);

  const [stagesCollapsed, setStagesCollapsed] = useState(false);
  const [agentStripOpen, setAgentStripOpen] = useState(false);

  const [selectedHistCol, setSelectedHistCol] = useState("study_hours");
  const [histBinsCount, setHistBinsCount] = useState(5);
  const [heatmapScatterPair, setHeatmapScatterPair] = useState<{
    x: string;
    y: string;
  } | null>(null);
  const [previewWithoutOutlier, setPreviewWithoutOutlier] = useState(false);

  // Explore Mode state (never mutates actual session, report, review, exports, or history)
  const [exploreDataMode, setExploreDataMode] = useState(false);
  const [exploredRows, setExploredRows] = useState<DataRow[]>([]);
  const [exploreFilterMin, setExploreFilterMin] = useState<string>("");
  const [exploreAddValue, setExploreAddValue] = useState<string>("");

  const [exploreExpMode, setExploreExpMode] = useState(false);
  const [exploredScatterPts, setExploredScatterPts] = useState<ExploreScatterPoint[]>([]);
  const [exploreXMax, setExploreXMax] = useState<number>(20);
  const [exploredGroups, setExploredGroups] = useState<
    Array<{ group: string; values: number[]; excludedIndices: number[] }>
  >([]);

  const [exportOpen, setExportOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [evidenceTrailId, setEvidenceTrailId] = useState<string | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [editingHypId, setEditingHypId] = useState<string | null>(null);
  const [editH1Draft, setEditH1Draft] = useState("");

  useEffect(() => {
    try {
      if (window.localStorage.getItem("rg-ws-stages-collapsed") === "1") {
        setStagesCollapsed(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!heatmapScatterPair) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setHeatmapScatterPair(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [heatmapScatterPair]);

  function toggleStagesCollapsed() {
    setStagesCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("rg-ws-stages-collapsed", next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  function initExploreFromSession(nextSession: WorkspaceSessionData) {
    setExploredRows(nextSession.dataset.rows.map((r) => ({ ...r })));
    const exp1 = nextSession.experiments[0];
    if (exp1?.scatterPoints) {
      setExploredScatterPts(
        exp1.scatterPoints.map((p, idx) => ({
          id: idx,
          x: p.x,
          y: p.y,
          isOutlier: p.isOutlier,
          excluded: false,
        }))
      );
      setExploreXMax(Math.max(...exp1.scatterPoints.map((p) => p.x)));
    }
    const exp2 = nextSession.experiments[1];
    if (exp2?.groupBoxes) {
      setExploredGroups(
        exp2.groupBoxes.map((b) => ({
          group: b.group,
          values: [...b.points],
          excludedIndices: [],
        }))
      );
    }
  }

  function switchDataMode(next: "empty" | "example") {
    setDataMode(next);
    setAllGraphsView(false);
    setEvidenceTrailId(null);
    setEditingHypId(null);
    setHeatmapScatterPair(null);
    setPreviewWithoutOutlier(false);
    setExploreDataMode(false);
    setExploreExpMode(false);
    if (next === "empty") {
      setSession(getEmptyWorkspaceSession());
    } else {
      const ex = getExampleWorkspaceSession();
      setSession(ex);
      initExploreFromSession(ex);
    }
  }

  const isEmpty = session.mode === "empty";

  const columnSummaries = useMemo(
    () =>
      isEmpty
        ? []
        : computeColumnSummaries(session.dataset.rows, session.dataset.columns),
    [isEmpty, session.dataset.rows, session.dataset.columns]
  );

  const filteredExploredRows = useMemo(() => {
    const minNum = Number(exploreFilterMin);
    if (!exploreFilterMin.trim() || !Number.isFinite(minNum)) return exploredRows;
    return exploredRows.filter((r) => Number(r[selectedHistCol]) >= minNum);
  }, [exploredRows, exploreFilterMin, selectedHistCol]);

  const exploredSummaries = useMemo(
    () =>
      isEmpty
        ? []
        : computeColumnSummaries(filteredExploredRows, session.dataset.columns),
    [isEmpty, filteredExploredRows, session.dataset.columns]
  );

  const numericSummaries = useMemo(
    () => columnSummaries.filter((c) => c.kind === "numeric"),
    [columnSummaries]
  );

  const textSummaries = useMemo(
    () => columnSummaries.filter((c) => c.kind === "text"),
    [columnSummaries]
  );

  const numericColumns = useMemo(
    () => numericSummaries.map((c) => c.column),
    [numericSummaries]
  );

  const histogramData = useMemo(() => {
    if (isEmpty || !selectedHistCol) return { bins: [], mean: 0, median: 0 };
    const rowsToUse = exploreDataMode ? filteredExploredRows : session.dataset.rows;
    return computeHistogram(rowsToUse, selectedHistCol, histBinsCount);
  }, [
    isEmpty,
    selectedHistCol,
    exploreDataMode,
    filteredExploredRows,
    session.dataset.rows,
    histBinsCount,
  ]);

  const correlationCells = useMemo(
    () =>
      isEmpty
        ? []
        : computeCorrelationMatrix(session.dataset.rows, numericColumns),
    [isEmpty, session.dataset.rows, numericColumns]
  );

  const heatmapPairResult = useMemo(() => {
    if (isEmpty || !heatmapScatterPair) return null;
    return runCorrelationExperiment(
      session.dataset.rows,
      heatmapScatterPair.x,
      heatmapScatterPair.y,
      "PAIR",
      "pearson"
    );
  }, [isEmpty, heatmapScatterPair, session.dataset.rows]);

  const totalMissing = useMemo(
    () => columnSummaries.reduce((acc, c) => acc + c.missing, 0),
    [columnSummaries]
  );

  const duplicateCount = useMemo(
    () => (isEmpty ? 0 : countDuplicateRows(session.dataset.rows)),
    [isEmpty, session.dataset.rows]
  );

  function appendVersionAndLog(
    prev: WorkspaceSessionData,
    label: string,
    summary: string,
    stage: WorkspaceStageId
  ): Pick<WorkspaceSessionData, "versions" | "activityLog"> {
    const nextNum = prev.versions.length + 1;
    const topExp = prev.experiments[0];
    return {
      versions: [
        ...prev.versions,
        {
          id: `v${nextNum}`,
          label: `v${nextNum} (${label})`,
          timestamp: new Date().toLocaleTimeString(),
          summary,
          hypothesesCount: prev.hypotheses.length,
          experimentsCount: prev.experiments.length,
          topTest: topExp?.testName ?? "—",
          topPValue: topExp ? topExp.pValue.toFixed(4) : "—",
        },
      ],
      activityLog: [
        ...prev.activityLog,
        {
          id: `log-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString(),
          stage,
          message: summary,
        },
      ],
    };
  }

  function handleRetryLiterature() {
    if (isEmpty) return;
    setSession((prev) => {
      const next: WorkspaceSessionData = {
        ...prev,
        stages: {
          ...prev.stages,
          literature: {
            ...prev.stages.literature,
            status: "done",
            warnings: [],
            issueDetail: undefined,
          },
          hypotheses: {
            ...prev.stages.hypotheses,
            status: "needs_changes",
            issueDetail: {
              whatHappened: "Literature sources were updated.",
              whatToDo: "Re-run Hypotheses or click Run to refresh.",
              whatItAffects: "Hypotheses, Experiments, Review, and Report.",
              actionLabel: "Re-run stage",
              actionKind: "rerun_stage",
            },
          },
          experiments: {
            ...prev.stages.experiments,
            status: "needs_changes",
            issueDetail: {
              whatHappened: "Upstream stage changed.",
              whatToDo: "Re-run Experiments to confirm results.",
              whatItAffects: "Experiments, Review, and Report.",
              actionLabel: "Re-run stage",
              actionKind: "rerun_stage",
            },
          },
          review: {
            ...prev.stages.review,
            status: "needs_changes",
            issueDetail: {
              whatHappened: "Upstream stages changed.",
              whatToDo: "Re-run Review after Experiments update.",
              whatItAffects: "Report approval.",
              actionLabel: "Re-run stage",
              actionKind: "rerun_stage",
            },
          },
          report: {
            ...prev.stages.report,
            status: "needs_changes",
            issueDetail: {
              whatHappened: "Upstream stages changed.",
              whatToDo: "Re-run to refresh final report.",
              whatItAffects: "Final Report.",
              actionLabel: "Re-run stage",
              actionKind: "rerun_stage",
            },
          },
        },
      };
      next.report = deriveReportFromState(next);
      return {
        ...next,
        ...appendVersionAndLog(
          next,
          "Retry Literature",
          "Literature retried; downstream stages marked Needs changes.",
          "literature"
        ),
      };
    });
  }

  function handleApplyExperimentFix() {
    if (isEmpty) return;
    setSession((prev) => {
      const prevExp1 = prev.experiments[0];
      const updatedExp1 = runCorrelationExperiment(
        prev.dataset.rows,
        "study_hours",
        "final_grade",
        "H1",
        "spearman",
        prevExp1
          ? {
              testName: prevExp1.testName,
              statisticLabel: prevExp1.statisticLabel,
              statisticValue: prevExp1.statisticValue,
              pValue: prevExp1.pValue,
              effectSizeLabel: prevExp1.effectSizeLabel,
              effectSizeValue: prevExp1.effectSizeValue,
              reason: "Normality assumption failed (|skew| >= 1.0) on study_hours.",
            }
          : undefined
      );
      const nextExperiments = [updatedExp1, ...prev.experiments.slice(1)];
      const next: WorkspaceSessionData = {
        ...prev,
        experiments: nextExperiments,
        overallStatus: "done",
        stages: {
          ...prev.stages,
          experiments: {
            ...prev.stages.experiments,
            status: "done",
            warnings: [],
            issueDetail: undefined,
          },
          review: {
            ...prev.stages.review,
            status: "done",
            issueDetail: undefined,
          },
          report: {
            ...prev.stages.report,
            status: "done",
            issueDetail: undefined,
          },
        },
      };
      next.report = deriveReportFromState(next);
      return {
        ...next,
        ...appendVersionAndLog(
          next,
          "Apply Fix",
          "Switched H1 from Pearson to Spearman Rank Correlation and updated Report.",
          "experiments"
        ),
      };
    });
  }

  function handleRunAll() {
    if (isEmpty) return;
    setSession((prev) => {
      const recomputed = prev.hypotheses
        .filter((h) => h.selected)
        .map((h) =>
          h.kind === "correlation"
            ? runCorrelationExperiment(
                prev.dataset.rows,
                h.xColumn,
                h.yColumn,
                h.id,
                "spearman"
              )
            : runGroupComparisonExperiment(
                prev.dataset.rows,
                h.xColumn,
                h.yColumn,
                h.id
              )
        );
      const next: WorkspaceSessionData = {
        ...prev,
        experiments: recomputed,
        overallStatus: "done",
        stages: {
          ...prev.stages,
          plan: { ...prev.stages.plan, status: "done", issueDetail: undefined },
          literature: { ...prev.stages.literature, status: "done", issueDetail: undefined },
          data: { ...prev.stages.data, status: "done", issueDetail: undefined },
          hypotheses: { ...prev.stages.hypotheses, status: "done", issueDetail: undefined },
          experiments: { ...prev.stages.experiments, status: "done", issueDetail: undefined },
          review: { ...prev.stages.review, status: "done", issueDetail: undefined },
          report: { ...prev.stages.report, status: "done", issueDetail: undefined },
        },
      };
      next.report = deriveReportFromState(next);
      return {
        ...next,
        ...appendVersionAndLog(
          next,
          "Re-run",
          "Re-ran selected hypotheses and synchronized Report.",
          "experiments"
        ),
      };
    });
  }

  function triggerDownload(filename: string, content: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    setExportOpen(false);
  }

  function handleExportMarkdown() {
    const prefix =
      session.mode === "example"
        ? "> **Example data — not real research results.**\n\n"
        : "";
    const md = `${prefix}# ${session.title}\n\n**Question:** ${session.researchQuestion}\n\n## Final Answer\n${session.report.finalAnswer}\n\n## Key Numbers\n${session.report.keyNumbers.map((k) => `- ${k}`).join("\n")}\n\n## Limitations\n${session.report.limitations.map((l) => `- ${l}`).join("\n")}\n`;
    triggerDownload("research-report.md", md, "text/markdown");
  }

  function handleExportCsv() {
    const cols = session.dataset.columns;
    const header = cols.join(",");
    const body = session.dataset.rows
      .map((r) => cols.map((c) => String(r[c] ?? "")).join(","))
      .join("\n");
    const comment = session.mode === "example" ? "# Example data\n" : "";
    triggerDownload("dataset.csv", `${comment}${header}\n${body}`, "text/csv");
  }

  function handleExportJson() {
    triggerDownload(
      "workspace-settings.json",
      JSON.stringify(
        {
          mode: session.mode,
          title: session.title,
          plan: session.plan,
          hypotheses: session.hypotheses,
        },
        null,
        2
      ),
      "application/json"
    );
  }

  const currentStageInfo = session.stages[activeStage];

  return (
    <div className="space-y-6">
      {/* ===================================================
          HEADER
          =================================================== */}
      <header className="rg-surface-card flex flex-wrap items-start justify-between gap-4 rounded-xl p-5 print:hidden">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-[20px] font-semibold tracking-tight text-[var(--rg-text-primary)]">
              {session.title}
            </h1>
            <StatusBadgePill status={session.overallStatus} />
            {session.mode === "example" ? (
              <span className="rounded-md border border-[var(--rg-status-warning-border)] bg-[var(--rg-status-warning-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--rg-status-warning-text)]">
                Example data
              </span>
            ) : null}
          </div>
          <p className="text-[13px] text-[var(--rg-text-secondary)]">
            {session.researchQuestion}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Workspace data mode"
            className="inline-flex rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-0.5"
          >
            <button
              type="button"
              onClick={() => switchDataMode("empty")}
              className={cn(
                "rounded-[10px] px-3 py-1.5 text-[12px] font-medium transition-colors",
                dataMode === "empty"
                  ? "bg-[var(--rg-surface-solid)] text-[var(--rg-text-primary)] shadow-2xs"
                  : "text-[var(--rg-text-secondary)] hover:text-[var(--rg-text-primary)]"
              )}
            >
              Empty
            </button>
            <button
              type="button"
              onClick={() => switchDataMode("example")}
              className={cn(
                "rounded-[10px] px-3 py-1.5 text-[12px] font-medium transition-colors",
                dataMode === "example"
                  ? "bg-[var(--rg-surface-solid)] text-[var(--rg-text-primary)] shadow-2xs"
                  : "text-[var(--rg-text-secondary)] hover:text-[var(--rg-text-primary)]"
              )}
            >
              Example data
            </button>
          </div>

          <button
            type="button"
            disabled={isEmpty}
            onClick={() => setAllGraphsView((p) => !p)}
            className={cn(
              "rg-btn-secondary inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-[12.5px] font-semibold",
              allGraphsView && "border-[var(--rg-accent)] text-[var(--rg-accent)]"
            )}
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            All graphs
          </button>

          <button
            type="button"
            disabled={isEmpty}
            onClick={handleRunAll}
            className="rg-btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-[12.5px] font-semibold text-white"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Run
          </button>

          <div className="relative">
            <button
              type="button"
              disabled={isEmpty}
              onClick={() => setExportOpen((p) => !p)}
              className="rg-btn-secondary inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-[12.5px] font-semibold"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {exportOpen && !isEmpty ? (
              <div className="absolute right-0 top-10 z-30 w-48 rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-solid)] p-1.5 shadow-xl">
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="block w-full rounded-lg px-3 py-2 text-left text-[12.5px] text-[var(--rg-text-primary)] hover:bg-[var(--rg-surface-subtle)]"
                >
                  Report (Markdown)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    setAllGraphsView(false);
                    setActiveStage("report");
                    window.setTimeout(() => window.print(), 80);
                  }}
                  className="block w-full rounded-lg px-3 py-2 text-left text-[12.5px] text-[var(--rg-text-primary)] hover:bg-[var(--rg-surface-subtle)]"
                >
                  Report (Print to PDF)
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="block w-full rounded-lg px-3 py-2 text-left text-[12.5px] text-[var(--rg-text-primary)] hover:bg-[var(--rg-surface-subtle)]"
                >
                  Data (CSV)
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="block w-full rounded-lg px-3 py-2 text-left text-[12.5px] text-[var(--rg-text-primary)] hover:bg-[var(--rg-surface-subtle)]"
                >
                  Settings (JSON)
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {/* ===================================================
          12-COLUMN GRID (24px = gap-6)
          =================================================== */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* LEFT: STICKY COLLAPSIBLE STAGES PANEL */}
        <aside
          className={cn(
            "rg-surface-card sticky top-[66px] z-20 rounded-xl p-3 print:hidden",
            stagesCollapsed ? "lg:col-span-1" : "lg:col-span-3"
          )}
        >
          <div className="mb-2 flex items-center justify-between px-1.5">
            {!stagesCollapsed ? (
              <h2 className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                Stages
              </h2>
            ) : null}
            <button
              type="button"
              onClick={toggleStagesCollapsed}
              aria-label={stagesCollapsed ? "Expand stages panel" : "Collapse stages panel"}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface)] text-[var(--rg-text-secondary)] hover:border-[var(--rg-accent)] hover:text-[var(--rg-text-primary)]"
            >
              {stagesCollapsed ? (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          <nav aria-label="Research stages" className="space-y-1">
            {STAGE_ORDER.map((stageId, idx) => {
              const info = session.stages[stageId];
              const isSelected = !allGraphsView && activeStage === stageId;
              return (
                <button
                  key={stageId}
                  type="button"
                  title={`${info.label} — ${info.status}`}
                  onClick={() => {
                    setAllGraphsView(false);
                    setActiveStage(stageId);
                  }}
                  className={cn(
                    "flex w-full items-center rounded-xl border py-2.5 text-left transition-colors",
                    stagesCollapsed ? "justify-center px-1" : "justify-between gap-2 px-3",
                    isSelected
                      ? "border-[var(--rg-border-accent)] bg-[var(--rg-soft-violet)] text-[var(--rg-text-primary)]"
                      : "border-transparent text-[var(--rg-text-secondary)] hover:bg-[var(--rg-surface-subtle)] hover:text-[var(--rg-text-primary)]"
                  )}
                >
                  {stagesCollapsed ? (
                    <span className="font-mono text-[13px]" aria-hidden="true">
                      {statusSymbol(info.status)}
                    </span>
                  ) : (
                    <>
                      <span className="truncate text-[13px] font-medium">
                        <span className="mr-1.5 font-mono text-[10.5px] text-[var(--rg-text-tertiary)]">
                          0{idx + 1}
                        </span>
                        {info.label}
                      </span>
                      <StatusBadgePill status={info.status} />
                    </>
                  )}
                </button>
              );
            })}
          </nav>

          {!isEmpty && session.versions.length > 0 && !stagesCollapsed ? (
            <button
              type="button"
              onClick={() => setCompareOpen((p) => !p)}
              className="rg-btn-secondary mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-[12px] font-semibold"
            >
              <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
              {compareOpen ? "Hide compare" : `Compare (${session.versions.length})`}
            </button>
          ) : null}
        </aside>

        {/* CENTER WORK AREA */}
        <section
          className={cn(
            "space-y-6",
            stagesCollapsed ? "lg:col-span-11" : "lg:col-span-9"
          )}
        >
          {/* COMPACT COLLAPSIBLE AGENT STRIP */}
          {!allGraphsView ? (
            <div className="rg-surface-card rounded-xl print:hidden">
              <button
                type="button"
                aria-expanded={agentStripOpen}
                onClick={() => setAgentStripOpen((p) => !p)}
                className="flex w-full flex-wrap items-center justify-between gap-2 px-5 py-3 text-left"
              >
                <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                    Agent
                  </span>
                  <span className="font-semibold text-[var(--rg-text-primary)]">
                    {currentStageInfo.agentName}
                  </span>
                  <span className="text-[var(--rg-text-tertiary)]">·</span>
                  <span className="text-[var(--rg-text-secondary)]">
                    {currentStageInfo.taskSummary}
                  </span>
                </div>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 text-[var(--rg-text-tertiary)] transition-transform",
                    agentStripOpen && "rotate-180"
                  )}
                  aria-hidden="true"
                />
              </button>

              {agentStripOpen ? (
                <div className="grid gap-4 border-t border-[var(--rg-border)] px-5 py-3 text-[12px] sm:grid-cols-3">
                  <div>
                    <div className="font-mono text-[10px] uppercase text-[var(--rg-text-tertiary)]">
                      Inputs
                    </div>
                    <div className="mt-1 text-[var(--rg-text-secondary)]">
                      {currentStageInfo.inputs.join(", ")}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase text-[var(--rg-text-tertiary)]">
                      Outputs
                    </div>
                    <div className="mt-1 text-[var(--rg-text-primary)]">
                      {currentStageInfo.outputs.join(", ")}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] uppercase text-[var(--rg-text-tertiary)]">
                      Warnings
                    </div>
                    <div className="mt-1 text-[var(--rg-status-warning-text)]">
                      {currentStageInfo.warnings.length > 0
                        ? currentStageInfo.warnings.join(" ")
                        : "None"}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* ALL GRAPHS 2x2 VIEW */}
          {allGraphsView && !isEmpty ? (
            <div className="space-y-6">
              <div className="sticky top-[66px] z-20 flex items-center justify-between rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-solid)] px-5 py-3.5 shadow-xs">
                <div>
                  <h2 className="text-[16px] font-semibold text-[var(--rg-text-primary)]">
                    All graphs
                  </h2>
                  <p className="text-[12.5px] text-[var(--rg-text-secondary)]">
                    2×2 overview of distribution, correlations, H1 scatter, and H2 box plot.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAllGraphsView(false)}
                  className="rg-btn-secondary h-8 rounded-lg px-3 text-[12px] font-semibold"
                >
                  Back to stage
                </button>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <ChartFrame
                  title={`Histogram — ${selectedHistCol}`}
                  description="Shows how often each range of values occurs."
                  svgId="all-chart-hist"
                  pngFilename="histogram.png"
                >
                  <HistogramChart
                    svgId="all-chart-hist"
                    bins={histogramData.bins}
                    mean={histogramData.mean}
                    median={histogramData.median}
                    column={selectedHistCol}
                  />
                </ChartFrame>

                <ChartFrame
                  title="Correlation heatmap (Pearson r)"
                  description="Shows how strongly pairs of numeric variables move together."
                  svgId="all-chart-heatmap"
                  pngFilename="correlation-heatmap.png"
                >
                  <CorrelationHeatmap
                    columns={numericColumns}
                    cells={correlationCells}
                    onSelectPair={(x, y) => setHeatmapScatterPair({ x, y })}
                  />
                </ChartFrame>

                {session.experiments[0] ? (
                  <ChartFrame
                    title={`${session.experiments[0].hypothesisId} — ${session.experiments[0].testName}`}
                    description="Shows whether final grade rises with study hours."
                    svgId="all-chart-h1"
                    pngFilename="h1-scatter.png"
                  >
                    <ExperimentPlot
                      svgId="all-chart-h1"
                      result={session.experiments[0]}
                    />
                  </ChartFrame>
                ) : null}

                {session.experiments[1] ? (
                  <ChartFrame
                    title={`${session.experiments[1].hypothesisId} — ${session.experiments[1].testName}`}
                    description="Compares final grades with and without school support."
                    svgId="all-chart-h2"
                    pngFilename="h2-boxplot.png"
                  >
                    <ExperimentPlot
                      svgId="all-chart-h2"
                      result={session.experiments[1]}
                    />
                  </ChartFrame>
                ) : null}
              </div>
            </div>
          ) : (
            /* MAIN STAGE CARD */
            <div className="rg-surface-card space-y-6 rounded-xl p-6">
              {/* Solid Sticky Stage Header */}
              <div className="sticky top-[66px] z-20 -mx-6 -mt-6 flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-[var(--rg-border)] bg-[var(--rg-surface-solid)] px-6 py-4 print:static print:border-none">
                <div>
                  <h2 className="text-[16px] font-semibold text-[var(--rg-text-primary)]">
                    {currentStageInfo.label}
                  </h2>
                  <p className="mt-0.5 text-[13px] text-[var(--rg-text-secondary)]">
                    {STAGE_INTRO[activeStage]}
                  </p>
                </div>
                <StatusBadgePill status={currentStageInfo.status} />
              </div>

              {/* Actionable Issue Box */}
              {currentStageInfo.issueDetail &&
              (currentStageInfo.status === "failed" ||
                currentStageInfo.status === "needs_changes") ? (
                <div
                  className="space-y-2 rounded-xl border p-4 text-[12.5px] print:hidden"
                  style={{
                    backgroundColor:
                      currentStageInfo.status === "failed"
                        ? "var(--rg-status-failed-bg)"
                        : "var(--rg-status-warning-bg)",
                    borderColor:
                      currentStageInfo.status === "failed"
                        ? "var(--rg-status-failed-border)"
                        : "var(--rg-status-warning-border)",
                    color: "var(--rg-text-primary)",
                  }}
                >
                  <div>
                    <strong>What happened:</strong>{" "}
                    {currentStageInfo.issueDetail.whatHappened}
                  </div>
                  <div>
                    <strong>What to do:</strong>{" "}
                    {currentStageInfo.issueDetail.whatToDo}
                  </div>
                  <div>
                    <strong>What it affects:</strong>{" "}
                    {currentStageInfo.issueDetail.whatItAffects}
                  </div>
                  <button
                    type="button"
                    onClick={
                      currentStageInfo.issueDetail.actionKind === "retry_literature"
                        ? handleRetryLiterature
                        : currentStageInfo.issueDetail.actionKind === "apply_fix"
                          ? handleApplyExperimentFix
                          : handleRunAll
                    }
                    className="rg-btn-primary mt-1 inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-[12px] font-semibold text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    {currentStageInfo.issueDetail.actionLabel}
                  </button>
                </div>
              ) : null}

              {isEmpty ? (
                <div className="rounded-xl border border-dashed border-[var(--rg-border-strong)] bg-[var(--rg-surface-subtle)] p-8 text-center">
                  <p className="text-[14px] font-medium text-[var(--rg-text-primary)]">
                    No {currentStageInfo.label.toLowerCase()} data yet
                  </p>
                  <p className="mt-1 text-[12.5px] text-[var(--rg-text-secondary)]">
                    Create a study in New Research or switch to Example data above
                    to inspect {currentStageInfo.label.toLowerCase()} outputs.
                  </p>
                </div>
              ) : (
                <>
                  {/* PLAN */}
                  {activeStage === "plan" ? (
                    <div className="space-y-4 text-[13px]">
                      <div className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-4">
                        <div className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                          Objectives
                        </div>
                        <ul className="mt-1.5 list-inside list-disc space-y-1 text-[var(--rg-text-primary)]">
                          {session.plan.objectives.map((o) => (
                            <li key={o}>{o}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="grid gap-6 sm:grid-cols-2">
                        <div className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-4">
                          <div className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                            Scope
                          </div>
                          <p className="mt-1 text-[var(--rg-text-primary)]">
                            {session.plan.scope}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-4">
                          <div className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                            Method
                          </div>
                          <p className="mt-1 text-[var(--rg-text-primary)]">
                            {session.plan.method}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {/* LITERATURE */}
                  {activeStage === "literature" ? (
                    <div className="space-y-3">
                      {session.papers.map((p) => (
                        <div
                          key={p.sourceId}
                          className="flex items-start justify-between gap-3 rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-4"
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-[10.5px] text-[var(--rg-accent-cyan)]">
                              {p.sourceId} · {p.year} · {p.journal}
                            </div>
                            <div className="mt-0.5 text-[13.5px] font-medium text-[var(--rg-text-primary)]">
                              {p.title}
                            </div>
                            <div className="mt-0.5 text-[11.5px] text-[var(--rg-text-secondary)]">
                              {p.authors} · DOI: {p.doi}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setSession((prev) => {
                                const next: WorkspaceSessionData = {
                                  ...prev,
                                  papers: prev.papers.map((item) =>
                                    item.sourceId === p.sourceId
                                      ? { ...item, included: !item.included }
                                      : item
                                  ),
                                };
                                next.report = deriveReportFromState(next);
                                return next;
                              })
                            }
                            className={cn(
                              "shrink-0 rounded-lg border px-2.5 py-1 text-[11.5px] font-medium",
                              p.included
                                ? "border-[var(--rg-status-completed-border)] bg-[var(--rg-status-completed-bg)] text-[var(--rg-status-completed-text)]"
                                : "border-[var(--rg-border)] bg-[var(--rg-surface)] text-[var(--rg-text-secondary)]"
                            )}
                          >
                            {p.included ? "Included" : "Excluded"}
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {/* DATA */}
                  {activeStage === "data" ? (
                    <div className="space-y-6">
                      {/* Overview Cards with 1s AnimatedCounter */}
                      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
                        {[
                          { k: "Rows", v: session.dataset.rows.length },
                          { k: "Columns", v: session.dataset.columns.length },
                          { k: "Missing", v: totalMissing },
                          { k: "Duplicates", v: duplicateCount },
                        ].map((card) => (
                          <div
                            key={card.k}
                            className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-4"
                          >
                            <div className="font-mono text-[10px] uppercase text-[var(--rg-text-tertiary)]">
                              {card.k}
                            </div>
                            <div className="mt-1 font-mono text-[20px] font-semibold text-[var(--rg-text-primary)]">
                              <AnimatedCounter value={card.v} active durationMs={1000} />
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Explore Mode Bar for Summary Statistics */}
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Sliders className="h-4 w-4 text-[var(--rg-accent)]" aria-hidden="true" />
                          <span className="text-[12.5px] font-semibold text-[var(--rg-text-primary)]">
                            Explore Mode (Statistics &amp; Histogram)
                          </span>
                          {exploreDataMode ? (
                            <span className="rounded-md border border-[var(--rg-status-warning-border)] bg-[var(--rg-status-warning-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--rg-status-warning-text)]">
                              Exploration only
                            </span>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setExploreDataMode((p) => !p)}
                            className={cn(
                              "rounded-lg border px-3 py-1 text-[12px] font-semibold",
                              exploreDataMode
                                ? "border-[var(--rg-accent)] bg-[var(--rg-soft-violet)] text-[var(--rg-text-primary)]"
                                : "border-[var(--rg-border)] bg-[var(--rg-surface)] text-[var(--rg-text-secondary)]"
                            )}
                          >
                            {exploreDataMode ? "Exit Explore" : "Enable Explore"}
                          </button>
                          {exploreDataMode ? (
                            <button
                              type="button"
                              onClick={() => {
                                setExploredRows(session.dataset.rows.map((r) => ({ ...r })));
                                setExploreFilterMin("");
                                setExploreAddValue("");
                              }}
                              className="rg-btn-secondary inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11.5px] font-semibold"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              Reset to actual
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {exploreDataMode ? (
                        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface)] p-4 text-[12px]">
                          <label className="flex items-center gap-2 text-[var(--rg-text-secondary)]">
                            Filter {selectedHistCol} ≥
                            <input
                              type="number"
                              value={exploreFilterMin}
                              onChange={(e) => setExploreFilterMin(e.target.value)}
                              placeholder="min"
                              className="w-20 rounded-lg border border-[var(--rg-input-border)] bg-[var(--rg-input-bg)] px-2 py-1 font-mono text-[var(--rg-input-text)]"
                            />
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              value={exploreAddValue}
                              onChange={(e) => setExploreAddValue(e.target.value)}
                              placeholder={`Add ${selectedHistCol}`}
                              className="w-28 rounded-lg border border-[var(--rg-input-border)] bg-[var(--rg-input-bg)] px-2 py-1 font-mono text-[var(--rg-input-text)]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const v = Number(exploreAddValue);
                                if (!Number.isFinite(v)) return;
                                setExploredRows((prev) => [
                                  ...prev,
                                  {
                                    ...prev[0],
                                    [selectedHistCol]: v,
                                  },
                                ]);
                                setExploreAddValue("");
                              }}
                              className="rg-btn-primary h-7 rounded-lg px-3 text-[11.5px] font-semibold text-white"
                            >
                              Add value
                            </button>
                          </div>
                        </div>
                      ) : null}

                      {/* Numeric Variable Cards (Actual vs Explored side-by-side when exploring) */}
                      <div className="grid gap-6 sm:grid-cols-3">
                        {numericSummaries.map((col) => {
                          const expCol = exploredSummaries.find(
                            (c) => c.column === col.column && c.kind === "numeric"
                          );
                          const span = col.max - col.min || 1;
                          const medPct = ((col.median - col.min) / span) * 100;
                          const tooFew =
                            exploreDataMode && (!expCol || expCol.kind !== "numeric" || expCol.count < 2);
                          return (
                            <div
                              key={col.column}
                              className="flex h-full flex-col justify-between rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-4"
                            >
                              <div>
                                <div className="font-mono text-[12px] font-semibold text-[var(--rg-accent-cyan)]">
                                  {col.column}
                                </div>
                                <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px]">
                                  <div>
                                    <span className="text-[var(--rg-text-tertiary)]">
                                      Mean:{" "}
                                    </span>
                                    <strong className="text-[var(--rg-text-primary)]">
                                      {col.mean.toFixed(2)}
                                    </strong>
                                  </div>
                                  <div>
                                    <span
                                      title={STAT_DEFINITIONS.median}
                                      className="cursor-help underline decoration-dotted text-[var(--rg-text-tertiary)]"
                                    >
                                      Median:{" "}
                                    </span>
                                    <strong className="text-[var(--rg-text-primary)]">
                                      {col.median.toFixed(2)}
                                    </strong>
                                  </div>
                                  <div>
                                    <span
                                      title={STAT_DEFINITIONS.SD}
                                      className="cursor-help underline decoration-dotted text-[var(--rg-text-tertiary)]"
                                    >
                                      SD:{" "}
                                    </span>
                                    <strong className="text-[var(--rg-text-primary)]">
                                      {col.sd.toFixed(2)}
                                    </strong>
                                  </div>
                                  <div>
                                    <span className="text-[var(--rg-text-tertiary)]">
                                      Range:{" "}
                                    </span>
                                    <strong className="text-[var(--rg-text-primary)]">
                                      {col.min}–{col.max}
                                    </strong>
                                  </div>
                                </div>

                                {exploreDataMode ? (
                                  <div className="mt-2 rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface)] p-2 font-mono text-[10.5px]">
                                    <div className="text-[var(--rg-status-warning-text)]">
                                      Explored (n={expCol?.count ?? 0})
                                    </div>
                                    {tooFew ? (
                                      <div className="mt-0.5 text-[var(--rg-text-secondary)]">
                                        Too few values
                                      </div>
                                    ) : expCol && expCol.kind === "numeric" ? (
                                      <div className="mt-0.5 text-[var(--rg-text-primary)]">
                                        Mean {expCol.mean.toFixed(2)} · Med{" "}
                                        {expCol.median.toFixed(2)} · SD {expCol.sd.toFixed(2)}
                                      </div>
                                    ) : null}
                                  </div>
                                ) : null}

                                <div className="mt-3 h-2 w-full rounded-full bg-[var(--rg-surface)] ring-1 ring-[var(--rg-border)]">
                                  <div
                                    className="relative h-full rounded-full bg-[var(--rg-accent)]/40"
                                    style={{ width: "100%" }}
                                  >
                                    <span
                                      className="absolute top-1/2 h-3 w-1.5 -translate-y-1/2 rounded-full bg-[var(--rg-accent-cyan)]"
                                      style={{ left: `${Math.min(96, Math.max(2, medPct))}%` }}
                                    />
                                  </div>
                                </div>
                              </div>
                              <p className="mt-3 text-[11.5px] leading-relaxed text-[var(--rg-text-secondary)]">
                                {col.plainSentence}
                              </p>
                            </div>
                          );
                        })}
                      </div>

                      {/* Full Numeric Table */}
                      <div className="overflow-x-auto rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)]">
                        <table className="min-w-full divide-y divide-[var(--rg-border)] font-mono text-[11.5px]">
                          <thead>
                            <tr className="text-left text-[var(--rg-text-tertiary)]">
                              <th className="px-3 py-2.5">Numeric Column</th>
                              <th className="px-3 py-2.5">Count</th>
                              <th className="px-3 py-2.5">Missing</th>
                              <th className="px-3 py-2.5">Mean</th>
                              <th className="px-3 py-2.5" title={STAT_DEFINITIONS.median}>
                                Median
                              </th>
                              <th className="px-3 py-2.5" title={STAT_DEFINITIONS.SD}>
                                SD
                              </th>
                              <th className="px-3 py-2.5">Min</th>
                              <th className="px-3 py-2.5">Max</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--rg-border)] text-[var(--rg-text-primary)]">
                            {numericSummaries.map((col) => (
                              <tr key={col.column}>
                                <td className="px-3 py-2 font-semibold">{col.column}</td>
                                <td className="px-3 py-2">{col.count}</td>
                                <td className="px-3 py-2">{col.missing}</td>
                                <td className="px-3 py-2">{col.mean.toFixed(2)}</td>
                                <td className="px-3 py-2">{col.median.toFixed(2)}</td>
                                <td className="px-3 py-2">{col.sd.toFixed(2)}</td>
                                <td className="px-3 py-2">{col.min}</td>
                                <td className="px-3 py-2">{col.max}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Separate Categories Table */}
                      {textSummaries.length > 0 ? (
                        <div className="overflow-x-auto rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)]">
                          <table className="min-w-full divide-y divide-[var(--rg-border)] font-mono text-[11.5px]">
                            <thead>
                              <tr className="text-left text-[var(--rg-text-tertiary)]">
                                <th className="px-3 py-2.5">Categorical Column</th>
                                <th className="px-3 py-2.5">Count</th>
                                <th className="px-3 py-2.5">Missing</th>
                                <th className="px-3 py-2.5">Unique</th>
                                <th className="px-3 py-2.5">Top Value</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--rg-border)] text-[var(--rg-text-primary)]">
                              {textSummaries.map((col) => (
                                <tr key={col.column}>
                                  <td className="px-3 py-2 font-semibold">{col.column}</td>
                                  <td className="px-3 py-2">{col.count}</td>
                                  <td className="px-3 py-2">{col.missing}</td>
                                  <td className="px-3 py-2">{col.uniqueCount}</td>
                                  <td className="px-3 py-2">
                                    {col.topValue} ({col.topCount})
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : null}

                      {/* 2 Equal-Width, Equal-Height Graphs */}
                      <div className="grid gap-6 lg:grid-cols-2">
                        <ChartFrame
                          title={`Histogram — ${selectedHistCol}`}
                          description="Shows how often each range of values occurs."
                          svgId="chart-histogram"
                          pngFilename="histogram.png"
                          controls={
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                aria-label="Histogram variable"
                                value={selectedHistCol}
                                onChange={(e) => setSelectedHistCol(e.target.value)}
                                className="rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] px-2.5 py-1 text-[11.5px] text-[var(--rg-text-primary)]"
                              >
                                {numericColumns.map((col) => (
                                  <option key={col} value={col}>
                                    {col}
                                  </option>
                                ))}
                              </select>
                              <label className="flex items-center gap-1.5 font-mono text-[10.5px] text-[var(--rg-text-secondary)]">
                                Bins: {histBinsCount}
                                <input
                                  type="range"
                                  min={4}
                                  max={12}
                                  value={histBinsCount}
                                  onChange={(e) => setHistBinsCount(Number(e.target.value))}
                                  className="w-20 accent-[var(--rg-accent)]"
                                />
                              </label>
                            </div>
                          }
                          legend={
                            <div className="flex flex-wrap gap-4 font-mono text-[10.5px] text-[var(--rg-text-secondary)]">
                              <span>Purple bars: Count</span>
                              <span>Cyan line: Mean ({histogramData.mean.toFixed(2)})</span>
                              <span>Amber dashed: Median ({histogramData.median.toFixed(2)})</span>
                            </div>
                          }
                        >
                          <HistogramChart
                            bins={histogramData.bins}
                            mean={histogramData.mean}
                            median={histogramData.median}
                            column={selectedHistCol}
                          />
                        </ChartFrame>

                        <ChartFrame
                          title="Correlation heatmap (Pearson r)"
                          description="Shows how strongly pairs of numeric variables move together."
                          svgId="chart-heatmap"
                          pngFilename="correlation-heatmap.png"
                          legend={
                            <div className="font-mono text-[10.5px] text-[var(--rg-text-secondary)]">
                              Click any off-diagonal cell to inspect its scatter plot.
                            </div>
                          }
                        >
                          <CorrelationHeatmap
                            columns={numericColumns}
                            cells={correlationCells}
                            onSelectPair={(x, y) => setHeatmapScatterPair({ x, y })}
                          />
                        </ChartFrame>
                      </div>
                    </div>
                  ) : null}

                  {/* HYPOTHESES */}
                  {activeStage === "hypotheses" ? (
                    <div className="space-y-3">
                      {session.hypotheses.map((h) => (
                        <div
                          key={h.id}
                          className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-4 text-[12.5px]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-[var(--rg-accent-cyan)]">
                              {h.id} · {h.label}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingHypId(h.id);
                                  setEditH1Draft(h.h1);
                                }}
                                className="rounded-lg border border-[var(--rg-border)] px-2 py-0.5 text-[11px] text-[var(--rg-text-secondary)] hover:text-[var(--rg-text-primary)]"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setSession((prev) => ({
                                    ...prev,
                                    hypotheses: prev.hypotheses.map((item) =>
                                      item.id === h.id
                                        ? { ...item, selected: !item.selected }
                                        : item
                                    ),
                                  }))
                                }
                                className={cn(
                                  "rounded-lg border px-2 py-0.5 text-[11px] font-medium",
                                  h.selected
                                    ? "border-[var(--rg-border-accent)] bg-[var(--rg-soft-violet)] text-[var(--rg-text-primary)]"
                                    : "border-[var(--rg-border)] text-[var(--rg-text-secondary)]"
                                )}
                              >
                                {h.selected ? "Selected" : "Deselected"}
                              </button>
                            </div>
                          </div>
                          <p className="mt-2 text-[var(--rg-text-secondary)]">
                            <strong>H0:</strong> {h.h0}
                          </p>
                          {editingHypId === h.id ? (
                            <div className="mt-2 flex gap-2">
                              <input
                                type="text"
                                value={editH1Draft}
                                onChange={(e) => setEditH1Draft(e.target.value)}
                                className="flex-1 rounded-lg border border-[var(--rg-input-border)] bg-[var(--rg-input-bg)] px-2.5 py-1 text-[12px] text-[var(--rg-input-text)]"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setSession((prev) => {
                                    const next: WorkspaceSessionData = {
                                      ...prev,
                                      hypotheses: prev.hypotheses.map((item) =>
                                        item.id === h.id
                                          ? { ...item, h1: editH1Draft }
                                          : item
                                      ),
                                      stages: {
                                        ...prev.stages,
                                        experiments: {
                                          ...prev.stages.experiments,
                                          status: "needs_changes",
                                          issueDetail: {
                                            whatHappened: `${h.id} was edited.`,
                                            whatToDo: "Click Run to re-test hypotheses.",
                                            whatItAffects: "Experiments, Review, Report.",
                                            actionLabel: "Re-run stage",
                                            actionKind: "rerun_stage",
                                          },
                                        },
                                      },
                                    };
                                    next.report = deriveReportFromState(next);
                                    return {
                                      ...next,
                                      ...appendVersionAndLog(
                                        next,
                                        "Edit H1",
                                        `Edited ${h.id}; Experiments marked Needs changes.`,
                                        "hypotheses"
                                      ),
                                    };
                                  });
                                  setEditingHypId(null);
                                }}
                                className="rg-btn-primary rounded-lg px-3 py-1 text-[11.5px] font-semibold text-white"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <p className="mt-1 text-[var(--rg-text-primary)]">
                              <strong>H1:</strong> {h.h1}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {/* EXPERIMENTS */}
                  {activeStage === "experiments" ? (
                    <div className="space-y-6">
                      {/* Explore Mode Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Sliders className="h-4 w-4 text-[var(--rg-accent)]" aria-hidden="true" />
                          <span className="text-[12.5px] font-semibold text-[var(--rg-text-primary)]">
                            Explore Mode (Drag, add, or exclude points)
                          </span>
                          {exploreExpMode ? (
                            <span className="rounded-md border border-[var(--rg-status-warning-border)] bg-[var(--rg-status-warning-bg)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--rg-status-warning-text)]">
                              Exploration only
                            </span>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setExploreExpMode((p) => !p)}
                            className={cn(
                              "rounded-lg border px-3 py-1 text-[12px] font-semibold",
                              exploreExpMode
                                ? "border-[var(--rg-accent)] bg-[var(--rg-soft-violet)] text-[var(--rg-text-primary)]"
                                : "border-[var(--rg-border)] bg-[var(--rg-surface)] text-[var(--rg-text-secondary)]"
                            )}
                          >
                            {exploreExpMode ? "Exit Explore" : "Enable Explore"}
                          </button>
                          {exploreExpMode ? (
                            <button
                              type="button"
                              onClick={() => initExploreFromSession(session)}
                              className="rg-btn-secondary inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11.5px] font-semibold"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              Reset to actual
                            </button>
                          ) : null}
                        </div>
                      </div>

                      <div className="grid gap-6 lg:grid-cols-2">
                        {session.experiments.map((exp, idx) => {
                          const isScatter = Boolean(exp.scatterPoints);
                          return (
                            <ChartFrame
                              key={exp.id}
                              title={`${exp.hypothesisId} — ${exp.testName}`}
                              description={
                                isScatter
                                  ? "Shows whether final grade rises with study hours."
                                  : "Compares final grades with and without school support."
                              }
                              svgId={`chart-${exp.id}`}
                              pngFilename={`${exp.id}.png`}
                              controls={
                                <div className="flex flex-wrap items-center gap-2">
                                  {isScatter && exp.scatterPoints?.some((p) => p.isOutlier) ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewWithoutOutlier((p) => !p)
                                      }
                                      className={cn(
                                        "rounded-lg border px-2.5 py-1 text-[11px] font-medium",
                                        previewWithoutOutlier
                                          ? "border-[var(--rg-accent)] bg-[var(--rg-soft-violet)] text-[var(--rg-text-primary)]"
                                          : "border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] text-[var(--rg-text-secondary)]"
                                      )}
                                    >
                                      {previewWithoutOutlier
                                        ? "Showing without outlier"
                                        : "Preview without outlier"}
                                    </button>
                                  ) : null}
                                  {isScatter && exploreExpMode ? (
                                    <label className="flex items-center gap-1.5 font-mono text-[10.5px] text-[var(--rg-text-secondary)]">
                                      Max X: {exploreXMax}
                                      <input
                                        type="range"
                                        min={2}
                                        max={20}
                                        value={exploreXMax}
                                        onChange={(e) => setExploreXMax(Number(e.target.value))}
                                        className="w-20 accent-[var(--rg-accent)]"
                                      />
                                    </label>
                                  ) : null}
                                </div>
                              }
                              resultTiles={
                                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                  <div className="rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-2">
                                    <div className="font-mono text-[9.5px] uppercase text-[var(--rg-text-tertiary)]">
                                      Statistic
                                    </div>
                                    <div className="font-mono text-[12px] font-semibold text-[var(--rg-text-primary)]">
                                      {exp.statisticLabel} = {exp.statisticValue.toFixed(3)}
                                    </div>
                                  </div>
                                  <div
                                    title={STAT_DEFINITIONS.pValue}
                                    className="rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-2"
                                  >
                                    <div className="font-mono text-[9.5px] uppercase text-[var(--rg-text-tertiary)]">
                                      p-value
                                    </div>
                                    <div className="font-mono text-[12px] font-semibold text-[var(--rg-text-primary)]">
                                      {formatPValue(exp.pValue)}
                                    </div>
                                  </div>
                                  <div
                                    title={STAT_DEFINITIONS.effectSize}
                                    className="rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-2"
                                  >
                                    <div className="font-mono text-[9.5px] uppercase text-[var(--rg-text-tertiary)]">
                                      Effect size
                                    </div>
                                    <div className="font-mono text-[12px] font-semibold text-[var(--rg-text-primary)]">
                                      {exp.effectSizeLabel} = {exp.effectSizeValue.toFixed(3)}
                                    </div>
                                  </div>
                                  <div
                                    title={STAT_DEFINITIONS.CI}
                                    className="rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-2"
                                  >
                                    <div className="font-mono text-[9.5px] uppercase text-[var(--rg-text-tertiary)]">
                                      95% CI
                                    </div>
                                    <div className="font-mono text-[11px] font-semibold text-[var(--rg-text-primary)]">
                                      [{exp.ci95Low.toFixed(2)}, {exp.ci95High.toFixed(2)}]
                                    </div>
                                  </div>
                                </div>
                              }
                              legend={
                                <div className="space-y-1 font-mono text-[10.5px] text-[var(--rg-text-secondary)]">
                                  {typeof exp.meanDiff === "number" ? (
                                    <div>
                                      Mean difference = {exp.meanDiff.toFixed(2)} (95% CI [
                                      {exp.meanDiffCiLow?.toFixed(2)},{" "}
                                      {exp.meanDiffCiHigh?.toFixed(2)}])
                                    </div>
                                  ) : null}
                                  {exp.switchedFrom ? (
                                    <div>
                                      Prior: {exp.switchedFrom.testName} (
                                      {exp.switchedFrom.statisticLabel} ={" "}
                                      {exp.switchedFrom.statisticValue.toFixed(3)},{" "}
                                      {formatPValue(exp.switchedFrom.pValue)}) —{" "}
                                      {exp.switchedFrom.reason}
                                    </div>
                                  ) : null}
                                </div>
                              }
                            >
                              <ExperimentPlot
                                svgId={`chart-${exp.id}`}
                                result={exp}
                                previewWithoutOutlier={previewWithoutOutlier}
                                exploreMode={exploreExpMode}
                                exploredPoints={idx === 0 ? exploredScatterPts : undefined}
                                xRangeMax={idx === 0 ? exploreXMax : undefined}
                                onUpdateExploredPoints={
                                  idx === 0 ? setExploredScatterPts : undefined
                                }
                                exploredGroupPoints={idx === 1 ? exploredGroups : undefined}
                                onUpdateExploredGroupPoints={
                                  idx === 1 ? setExploredGroups : undefined
                                }
                              />
                            </ChartFrame>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {/* REVIEW */}
                  {activeStage === "review" ? (
                    <div className="space-y-4">
                      {session.critic.issues.map((iss) => (
                        <div
                          key={iss.id}
                          className="flex items-start gap-2.5 rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-3.5 text-[12.5px] text-[var(--rg-text-primary)]"
                        >
                          <AlertTriangle
                            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--rg-status-warning-text)]"
                            aria-hidden="true"
                          />
                          <span>{iss.message}</span>
                        </div>
                      ))}
                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSession((prev) => ({
                              ...prev,
                              critic: { ...prev.critic, decision: "approved" },
                              stages: {
                                ...prev.stages,
                                review: {
                                  ...prev.stages.review,
                                  status: "done",
                                  issueDetail: undefined,
                                },
                              },
                            }))
                          }
                          className="rg-btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-[12.5px] font-semibold text-white"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSession((prev) => ({
                              ...prev,
                              critic: {
                                ...prev.critic,
                                decision: "revision_requested",
                              },
                              stages: {
                                ...prev.stages,
                                review: {
                                  ...prev.stages.review,
                                  status: "needs_changes",
                                },
                                experiments: {
                                  ...prev.stages.experiments,
                                  status: "needs_changes",
                                  issueDetail: {
                                    whatHappened: "Critic requested a revision.",
                                    whatToDo: "Re-run Experiments or Apply fix.",
                                    whatItAffects: "Experiments, Review, Report.",
                                    actionLabel: "Re-run stage",
                                    actionKind: "rerun_stage",
                                  },
                                },
                              },
                            }))
                          }
                          className="rg-btn-secondary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-[12.5px] font-semibold"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Request revision
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {/* REPORT */}
                  {activeStage === "report" ? (
                    <article className="mx-auto max-w-3xl space-y-6 text-[13.5px] leading-relaxed text-[var(--rg-text-primary)]">
                      <div className="border-b border-[var(--rg-border)] pb-4">
                        <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--rg-accent-cyan)]">
                          {session.mode === "example" ? "Example data" : "Research Report"} ·{" "}
                          {new Date().toISOString().slice(0, 10)}
                        </div>
                        <h3 className="mt-1 text-[22px] font-semibold tracking-tight">
                          {session.title}
                        </h3>
                      </div>

                      <nav
                        aria-label="Report table of contents"
                        className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-4 text-[12px] print:hidden"
                      >
                        <div className="mb-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                          Table of Contents
                        </div>
                        <div className="grid gap-1 sm:grid-cols-3">
                          {[
                            "Abstract",
                            "1. Question and objectives",
                            "2. Literature",
                            "3. Data (Table 1)",
                            "4. Methods",
                            "5. Results",
                            "6. Critic review",
                            "7. Discussion",
                            "8. Limitations",
                            "9. Conclusion",
                            "References",
                            "Appendix: change log",
                          ].map((sec) => (
                            <span key={sec} className="text-[var(--rg-text-secondary)]">
                              {sec}
                            </span>
                          ))}
                        </div>
                      </nav>

                      <section className="space-y-1.5">
                        <h4 className="text-[15px] font-semibold">Abstract</h4>
                        <p className="text-[var(--rg-text-secondary)]">
                          {session.report.finalAnswer}
                        </p>
                      </section>

                      <section className="space-y-1.5">
                        <h4 className="text-[15px] font-semibold">
                          1. Question and objectives
                        </h4>
                        <p className="text-[var(--rg-text-secondary)]">
                          {session.researchQuestion}
                        </p>
                        <ul className="list-inside list-disc text-[var(--rg-text-secondary)]">
                          {session.plan.objectives.map((o) => (
                            <li key={o}>{o}</li>
                          ))}
                        </ul>
                      </section>

                      <section className="space-y-1.5">
                        <h4 className="text-[15px] font-semibold">2. Literature</h4>
                        <p className="text-[var(--rg-text-secondary)]">
                          {session.papers.filter((p) => p.included).length} of{" "}
                          {session.papers.length} screened references included (
                          {session.mode === "example"
                            ? "fictional example placeholders"
                            : "verified references"}
                          ).
                        </p>
                      </section>

                      <section className="rg-print-avoid-break space-y-2">
                        <h4 className="text-[15px] font-semibold">
                          3. Data (Table 1: Summary Statistics)
                        </h4>
                        <div className="overflow-x-auto rounded-xl border border-[var(--rg-border)]">
                          <table className="min-w-full divide-y divide-[var(--rg-border)] font-mono text-[11px]">
                            <thead>
                              <tr className="text-left text-[var(--rg-text-tertiary)]">
                                <th className="px-3 py-2">Variable</th>
                                <th className="px-3 py-2">n</th>
                                <th className="px-3 py-2">Mean</th>
                                <th className="px-3 py-2">Median</th>
                                <th className="px-3 py-2">SD</th>
                                <th className="px-3 py-2">Range</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--rg-border)]">
                              {numericSummaries.map((c) => (
                                <tr key={c.column}>
                                  <td className="px-3 py-1.5 font-semibold">{c.column}</td>
                                  <td className="px-3 py-1.5">{c.count}</td>
                                  <td className="px-3 py-1.5">{c.mean.toFixed(2)}</td>
                                  <td className="px-3 py-1.5">{c.median.toFixed(2)}</td>
                                  <td className="px-3 py-1.5">{c.sd.toFixed(2)}</td>
                                  <td className="px-3 py-1.5">
                                    {c.min}–{c.max}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </section>

                      <section className="space-y-1.5">
                        <h4 className="text-[15px] font-semibold">4. Methods</h4>
                        <p className="text-[var(--rg-text-secondary)]">
                          {session.plan.method}.
                        </p>
                      </section>

                      <section className="rg-print-avoid-break space-y-3">
                        <h4 className="text-[15px] font-semibold">5. Results</h4>
                        {session.report.conclusions.map((conc) => (
                          <div
                            key={conc.id}
                            className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-3.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold">
                                {conc.hypothesisId}: {conc.statement}
                              </span>
                              <span className="font-mono text-[11px] font-semibold text-[var(--rg-accent-cyan)]">
                                {conc.verdict}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setEvidenceTrailId((prev) =>
                                  prev === conc.id ? null : conc.id
                                )
                              }
                              className="mt-1.5 font-mono text-[11px] text-[var(--rg-accent)] hover:underline print:hidden"
                            >
                              {evidenceTrailId === conc.id
                                ? "Hide evidence trail"
                                : "Open evidence trail →"}
                            </button>
                            {evidenceTrailId === conc.id ? (
                              <div className="mt-2 rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface)] p-2.5 font-mono text-[11px] text-[var(--rg-text-secondary)]">
                                Test: {conc.experimentId} · Columns:{" "}
                                {conc.columnsUsed.join(", ")} · Papers:{" "}
                                {conc.paperIds.join(", ")}
                              </div>
                            ) : null}
                          </div>
                        ))}
                        <figure className="space-y-2">
                          <EffectSizeCIChart results={session.experiments} />
                          <figcaption className="text-center font-mono text-[11px] text-[var(--rg-text-tertiary)]">
                            Figure 1. Effect size and 95% confidence interval per hypothesis.
                          </figcaption>
                        </figure>
                      </section>

                      <section className="space-y-1.5">
                        <h4 className="text-[15px] font-semibold">6. Critic review</h4>
                        <ul className="list-inside list-disc text-[var(--rg-text-secondary)]">
                          {session.critic.issues.map((i) => (
                            <li key={i.id}>{i.message}</li>
                          ))}
                        </ul>
                      </section>

                      <section className="space-y-1.5">
                        <h4 className="text-[15px] font-semibold">7. Discussion</h4>
                        <p className="text-[var(--rg-text-secondary)]">
                          {session.report.finalAnswer}
                        </p>
                      </section>

                      <section className="space-y-1.5">
                        <h4 className="text-[15px] font-semibold">8. Limitations</h4>
                        <ul className="list-inside list-disc text-[var(--rg-text-secondary)]">
                          {session.report.limitations.map((lim) => (
                            <li key={lim}>{lim}</li>
                          ))}
                        </ul>
                      </section>

                      <section className="space-y-1.5">
                        <h4 className="text-[15px] font-semibold">9. Conclusion</h4>
                        <p className="text-[var(--rg-text-secondary)]">
                          {session.report.finalAnswer}
                        </p>
                      </section>

                      <section className="space-y-1.5">
                        <h4 className="text-[15px] font-semibold">References</h4>
                        <ul className="space-y-1 font-mono text-[11px] text-[var(--rg-text-secondary)]">
                          {session.papers
                            .filter((p) => p.included)
                            .map((p) => (
                              <li key={p.sourceId}>
                                [{p.sourceId}] {p.authors} ({p.year}). {p.title}.{" "}
                                {p.journal}. DOI: {p.doi}
                              </li>
                            ))}
                        </ul>
                      </section>

                      <section className="space-y-1.5">
                        <h4 className="text-[15px] font-semibold">
                          Appendix: change log
                        </h4>
                        <ul className="space-y-1 font-mono text-[11px] text-[var(--rg-text-secondary)]">
                          {session.versions.map((v) => (
                            <li key={v.id}>
                              {v.label} ({v.timestamp}): {v.summary}
                            </li>
                          ))}
                        </ul>
                      </section>
                    </article>
                  ) : null}
                </>
              )}

              {/* Side-by-side Version Compare */}
              {compareOpen && session.versions.length > 0 ? (
                <div className="border-t border-[var(--rg-border)] pt-4 print:hidden">
                  <div className="mb-2 text-[12.5px] font-semibold text-[var(--rg-text-primary)]">
                    Version Compare
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {session.versions.slice(-2).map((v) => (
                      <div
                        key={v.id}
                        className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-3 text-[12px]"
                      >
                        <div className="font-mono font-semibold text-[var(--rg-accent-cyan)]">
                          {v.label}
                        </div>
                        <div className="mt-1 text-[var(--rg-text-primary)]">
                          {v.summary}
                        </div>
                        <div className="mt-1.5 font-mono text-[11px] text-[var(--rg-text-secondary)]">
                          {v.topTest} · p = {v.topPValue}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </section>
      </div>

      {/* ===================================================
          HEATMAP SCATTER MODAL
          =================================================== */}
      {heatmapPairResult ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A1128]/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Scatter plot ${heatmapPairResult.xColumn} vs ${heatmapPairResult.yColumn}`}
        >
          <div className="w-full max-w-4xl space-y-4 rounded-xl border border-[var(--rg-border-strong)] bg-[var(--rg-surface-solid)] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-semibold text-[var(--rg-text-primary)]">
                  {heatmapPairResult.xColumn} vs {heatmapPairResult.yColumn}
                </h3>
                <p className="mt-0.5 text-[12.5px] text-[var(--rg-text-secondary)]">
                  Each dot is one row; the line shows the overall trend. (r ={" "}
                  {heatmapPairResult.statisticValue.toFixed(3)}, n ={" "}
                  {heatmapPairResult.n})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHeatmapScatterPair(null)}
                aria-label="Close scatter modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--rg-border)] text-[var(--rg-text-secondary)] hover:text-[var(--rg-text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ExperimentPlot
              svgId="modal-heatmap-scatter"
              result={heatmapPairResult}
            />
          </div>
        </div>
      ) : null}

      {/* ===================================================
          COLLAPSIBLE ACTIVITY LOG BELOW
          =================================================== */}
      <section className="rg-surface-card rounded-xl print:hidden">
        <button
          type="button"
          aria-expanded={logOpen}
          onClick={() => setLogOpen((p) => !p)}
          className="flex w-full items-center justify-between px-5 py-3 text-left text-[13px] font-semibold text-[var(--rg-text-primary)]"
        >
          <span>Activity log ({session.activityLog.length})</span>
          <ChevronDown
            className={cn(
              "h-4 w-4 text-[var(--rg-text-tertiary)] transition-transform",
              logOpen && "rotate-180"
            )}
            aria-hidden="true"
          />
        </button>
        {logOpen ? (
          <div className="border-t border-[var(--rg-border)] px-5 py-3">
            {session.activityLog.length === 0 ? (
              <p className="text-[12px] text-[var(--rg-text-tertiary)]">
                No activity recorded yet.
              </p>
            ) : (
              <ul className="space-y-1.5 font-mono text-[11.5px] text-[var(--rg-text-secondary)]">
                {session.activityLog.map((entry) => (
                  <li key={entry.id}>
                    <span className="text-[var(--rg-text-tertiary)]">
                      [{entry.timestamp}]
                    </span>{" "}
                    <span className="text-[var(--rg-accent-cyan)]">
                      {entry.stage}
                    </span>
                    : {entry.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </section>
    </div>
  );
}
