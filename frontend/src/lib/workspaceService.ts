import {
  formatPValue,
  runCorrelationExperiment,
  runGroupComparisonExperiment,
  type ComputedExperimentResult,
  type DataRow,
} from "@/lib/workspaceStats";

/**
 * Expected backend data shapes for Research Workspace.
 * All workspace data access is isolated in this service so the live FastAPI
 * endpoints (/api/v1/sessions/{id}, /outputs/{agent}, /statistics, /report)
 * can replace the local/example state cleanly.
 */

export type WorkspaceStageId =
  | "plan"
  | "literature"
  | "data"
  | "hypotheses"
  | "experiments"
  | "review"
  | "report";

export type StageStatus =
  | "done"
  | "running"
  | "waiting"
  | "needs_changes"
  | "failed";

export interface StageStatusInfo {
  id: WorkspaceStageId;
  label: string;
  agentName: string;
  taskSummary: string;
  status: StageStatus;
  inputs: string[];
  outputs: string[];
  warnings: string[];
  issueDetail?: {
    whatHappened: string;
    whatToDo: string;
    whatItAffects: string;
    actionLabel: string;
    actionKind?: "retry_literature" | "apply_fix" | "rerun_stage";
  };
}

export interface LiteraturePaper {
  sourceId: string;
  title: string;
  authors: string;
  year: number;
  journal: string;
  doi: string;
  included: boolean;
  isFictionalExample?: boolean;
}

export interface WorkspaceHypothesis {
  id: string;
  label: string;
  h0: string;
  h1: string;
  xColumn: string;
  yColumn: string;
  kind: "correlation" | "group_comparison";
  selected: boolean;
}

export interface CriticIssue {
  id: string;
  severity: "warning" | "info";
  message: string;
  resolved: boolean;
}

export interface ReportConclusion {
  id: string;
  hypothesisId: string;
  verdict: "Supported" | "Not enough evidence";
  statement: string;
  experimentId: string;
  columnsUsed: string[];
  paperIds: string[];
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  stage: WorkspaceStageId;
  message: string;
}

export interface WorkspaceVersion {
  id: string;
  label: string;
  timestamp: string;
  summary: string;
  hypothesesCount: number;
  experimentsCount: number;
  topTest: string;
  topPValue: string;
}

export interface WorkspaceSessionData {
  mode: "empty" | "example" | "live";
  sessionId: string | null;
  title: string;
  researchQuestion: string;
  overallStatus: StageStatus;
  stages: Record<WorkspaceStageId, StageStatusInfo>;
  plan: {
    objectives: string[];
    scope: string;
    method: string;
  };
  papers: LiteraturePaper[];
  dataset: {
    label: string;
    columns: string[];
    rows: DataRow[];
  };
  hypotheses: WorkspaceHypothesis[];
  experiments: ComputedExperimentResult[];
  critic: {
    decision: "pending" | "approved" | "revision_requested";
    issues: CriticIssue[];
  };
  report: {
    finalAnswer: string;
    keyNumbers: string[];
    limitations: string[];
    conclusions: ReportConclusion[];
  };
  versions: WorkspaceVersion[];
  activityLog: ActivityLogEntry[];
}

export const STAGE_ORDER: WorkspaceStageId[] = [
  "plan",
  "literature",
  "data",
  "hypotheses",
  "experiments",
  "review",
  "report",
];

// Fixed small Example dataset (study_hours, absences, final_grade, school_support)
const EXAMPLE_ROWS: DataRow[] = [
  { study_hours: 2, absences: 10, final_grade: 54, school_support: "no" },
  { study_hours: 4, absences: 6, final_grade: 63, school_support: "no" },
  { study_hours: 5, absences: 4, final_grade: 68, school_support: "yes" },
  { study_hours: 3, absences: 8, final_grade: 58, school_support: "no" },
  { study_hours: 7, absences: 2, final_grade: 79, school_support: "yes" },
  { study_hours: 8, absences: 1, final_grade: 84, school_support: "yes" },
  { study_hours: 6, absences: 3, final_grade: 73, school_support: "no" },
  { study_hours: 9, absences: 0, final_grade: 88, school_support: "yes" },
  { study_hours: 1, absences: 12, final_grade: 49, school_support: "no" },
  { study_hours: 5, absences: 5, final_grade: 66, school_support: "yes" },
  { study_hours: 7, absences: 3, final_grade: 77, school_support: "no" },
  { study_hours: 10, absences: 1, final_grade: 91, school_support: "yes" },
  { study_hours: 4, absences: 7, final_grade: 61, school_support: "no" },
  { study_hours: 6, absences: 2, final_grade: 75, school_support: "yes" },
  { study_hours: 18, absences: 15, final_grade: 52, school_support: "no" },
];

/**
 * Derives report conclusions, key numbers, and overall status strictly from
 * the current shared state so Report, Review, Statuses, and Charts never drift.
 */
export function deriveReportFromState(
  session: WorkspaceSessionData
): WorkspaceSessionData["report"] {
  const includedPapers = session.papers.filter((p) => p.included);
  const paperIds = includedPapers.map((p) => p.sourceId);

  const conclusions: ReportConclusion[] = session.experiments.map((exp, idx) => {
    const hyp = session.hypotheses.find((h) => h.id === exp.hypothesisId);
    const supported = exp.pValue < 0.05;
    return {
      id: `conc-${idx + 1}`,
      hypothesisId: exp.hypothesisId,
      verdict: supported ? "Supported" : "Not enough evidence",
      statement: hyp?.h1 ?? `${exp.xColumn} vs ${exp.yColumn}`,
      experimentId: exp.id,
      columnsUsed: [exp.xColumn, exp.yColumn],
      paperIds: paperIds.slice(0, 2),
    };
  });

  const keyNumbers = session.experiments.map(
    (exp) =>
      `${exp.hypothesisId} (${exp.testName}): ${exp.statisticLabel} = ${exp.statisticValue.toFixed(3)}, ${formatPValue(exp.pValue)}, ${exp.effectSizeLabel} = ${exp.effectSizeValue.toFixed(3)} (95% CI [${exp.ci95Low.toFixed(3)}, ${exp.ci95High.toFixed(3)}])`
  );

  const supportedCount = conclusions.filter((c) => c.verdict === "Supported").length;
  const finalAnswer =
    session.experiments.length === 0
      ? ""
      : `${supportedCount} of ${conclusions.length} tested hypotheses reached statistical significance at α = 0.05. ${
          conclusions
            .map((c) => `${c.hypothesisId}: ${c.verdict}`)
            .join("; ")
        }.`;

  const limitations = [
    ...(session.mode === "example"
      ? ["Example data only (n = 15) — for workspace demonstration, not scientific inference."]
      : []),
    "Observational design cannot establish causal effects.",
    ...(session.experiments.some((e) => e.hasAssumptionFailure)
      ? ["One or more parametric assumptions failed; non-parametric alternatives should be used."]
      : []),
  ];

  return {
    finalAnswer,
    keyNumbers,
    limitations,
    conclusions,
  };
}

export function getEmptyWorkspaceSession(): WorkspaceSessionData {
  return {
    mode: "empty",
    sessionId: null,
    title: "No active research session",
    researchQuestion:
      "Start a new research session or switch to Example data to inspect the workspace.",
    overallStatus: "waiting",
    stages: {
      plan: {
        id: "plan",
        label: "Plan",
        agentName: "Research Lead",
        taskSummary: "Define study objectives, scope, and method.",
        status: "waiting",
        inputs: ["Research question", "Domain"],
        outputs: ["Objectives", "Scope", "Method"],
        warnings: [],
      },
      literature: {
        id: "literature",
        label: "Literature",
        agentName: "Literature Agent",
        taskSummary: "Collect and screen relevant papers.",
        status: "waiting",
        inputs: ["Research plan", "Keywords"],
        outputs: ["Screened papers"],
        warnings: [],
      },
      data: {
        id: "data",
        label: "Data",
        agentName: "Data Agent",
        taskSummary: "Profile dataset and compute summary statistics.",
        status: "waiting",
        inputs: ["Dataset"],
        outputs: ["Summary statistics", "Distributions"],
        warnings: [],
      },
      hypotheses: {
        id: "hypotheses",
        label: "Hypotheses",
        agentName: "Hypothesis Agent",
        taskSummary: "Formulate testable H0 and H1 statements.",
        status: "waiting",
        inputs: ["Literature", "Dataset profile"],
        outputs: ["H0 / H1 hypotheses"],
        warnings: [],
      },
      experiments: {
        id: "experiments",
        label: "Experiments",
        agentName: "Experiment Agent",
        taskSummary: "Execute deterministic statistical tests.",
        status: "waiting",
        inputs: ["Selected hypotheses", "Dataset"],
        outputs: ["Test statistics", "p-values", "95% CIs"],
        warnings: [],
      },
      review: {
        id: "review",
        label: "Review",
        agentName: "Critic Agent",
        taskSummary: "Audit assumptions, claims, and evidence.",
        status: "waiting",
        inputs: ["Experiments", "Hypotheses"],
        outputs: ["Verdict", "Revision notes"],
        warnings: [],
      },
      report: {
        id: "report",
        label: "Report",
        agentName: "Report Agent",
        taskSummary: "Compile final conclusions and limitations.",
        status: "waiting",
        inputs: ["All approved outputs"],
        outputs: ["Final report", "Exports"],
        warnings: [],
      },
    },
    plan: {
      objectives: [],
      scope: "",
      method: "",
    },
    papers: [],
    dataset: {
      label: "No dataset loaded",
      columns: [],
      rows: [],
    },
    hypotheses: [],
    experiments: [],
    critic: {
      decision: "pending",
      issues: [],
    },
    report: {
      finalAnswer: "",
      keyNumbers: [],
      limitations: [],
      conclusions: [],
    },
    versions: [],
    activityLog: [],
  };
}

export function getExampleWorkspaceSession(): WorkspaceSessionData {
  const hypotheses: WorkspaceHypothesis[] = [
    {
      id: "H1",
      label: "Study Hours vs. Final Grade",
      h0: "Weekly study hours have no linear association with final grade.",
      h1: "Higher weekly study hours are associated with higher final grades.",
      xColumn: "study_hours",
      yColumn: "final_grade",
      kind: "correlation",
      selected: true,
    },
    {
      id: "H2",
      label: "School Support vs. Final Grade",
      h0: "Mean final grade does not differ between students with and without school support.",
      h1: "Mean final grade differs between students with and without school support.",
      xColumn: "school_support",
      yColumn: "final_grade",
      kind: "group_comparison",
      selected: true,
    },
  ];

  const exp1 = runCorrelationExperiment(
    EXAMPLE_ROWS,
    "study_hours",
    "final_grade",
    "H1",
    "pearson"
  );
  const exp2 = runGroupComparisonExperiment(
    EXAMPLE_ROWS,
    "school_support",
    "final_grade",
    "H2"
  );

  const base: WorkspaceSessionData = {
    mode: "example",
    sessionId: "example-study-01",
    title: "Example data: Study Time & Final Grade",
    researchQuestion:
      "Is weekly study time associated with final mathematics grade, and does school support make a difference?",
    overallStatus: "needs_changes",
    stages: {
      plan: {
        id: "plan",
        label: "Plan",
        agentName: "Research Lead",
        taskSummary: "Scoped objectives, correlational + comparative design.",
        status: "done",
        inputs: ["Research question", "Education domain"],
        outputs: ["2 objectives", "Analysis plan"],
        warnings: [],
      },
      literature: {
        id: "literature",
        label: "Literature",
        agentName: "Literature Agent",
        taskSummary: "Querying academic sources for study-time evidence.",
        status: "failed",
        inputs: ["Keywords: study hours, mathematics grade"],
        outputs: ["3 fictional placeholder papers"],
        warnings: ["Literature API timed out during secondary query."],
        issueDetail: {
          whatHappened: "Secondary literature lookup timed out after 10s.",
          whatToDo: "Click Retry to re-fetch literature sources.",
          whatItAffects: "Literature, Hypotheses, and Report citations.",
          actionLabel: "Retry",
          actionKind: "retry_literature",
        },
      },
      data: {
        id: "data",
        label: "Data",
        agentName: "Data Agent",
        taskSummary: "Profiled 15 example rows and 4 columns.",
        status: "done",
        inputs: ["Example data (study_hours, absences, final_grade, school_support)"],
        outputs: ["Column statistics", "Histogram", "Correlation matrix"],
        warnings: [],
      },
      hypotheses: {
        id: "hypotheses",
        label: "Hypotheses",
        agentName: "Hypothesis Agent",
        taskSummary: "Generated 2 testable H0/H1 hypotheses.",
        status: "done",
        inputs: ["Plan", "Data profile"],
        outputs: ["H1 (Correlation)", "H2 (Group Comparison)"],
        warnings: [],
      },
      experiments: {
        id: "experiments",
        label: "Experiments",
        agentName: "Experiment Agent",
        taskSummary: "Executed statistical tests in the browser.",
        status: exp1.hasAssumptionFailure ? "needs_changes" : "done",
        inputs: ["H1, H2", "Example dataset"],
        outputs: ["Pearson r / Spearman ρ", "Welch's t-test"],
        warnings: exp1.hasAssumptionFailure
          ? ["Normality assumption failed for study_hours (skewness >= 1.0)."]
          : [],
        issueDetail: exp1.hasAssumptionFailure
          ? {
              whatHappened:
                "Pearson correlation normality assumption failed due to skewed study_hours.",
              whatToDo:
                "Apply fix to switch H1 to non-parametric Spearman Rank Correlation.",
              whatItAffects: "Experiments, Review, and Report.",
              actionLabel: "Apply fix",
              actionKind: "apply_fix",
            }
          : undefined,
      },
      review: {
        id: "review",
        label: "Review",
        agentName: "Critic Agent",
        taskSummary: "Awaiting final assumption fix and approval.",
        status: "waiting",
        inputs: ["Experiment results", "Hypotheses"],
        outputs: ["Critic verdict"],
        warnings: [],
      },
      report: {
        id: "report",
        label: "Report",
        agentName: "Report Agent",
        taskSummary: "Synthesize final answer, key numbers, and limitations.",
        status: "done",
        inputs: ["All upstream outputs"],
        outputs: ["Conclusions", "Effect size chart", "Exports"],
        warnings: ["Example data only — not real-world evidence."],
      },
    },
    plan: {
      objectives: [
        "Measure the association between weekly study hours and final grade.",
        "Compare final grades between students with and without school support.",
      ],
      scope: "Example data · Education · 15 student records",
      method: "Pearson/Spearman correlation and Welch's t-test (α = 0.05)",
    },
    papers: [
      {
        sourceId: "EX_001",
        title: "[Fictional Example] Study Habits and Secondary Math Outcomes",
        authors: "A. Researcher, B. Analyst",
        year: 2024,
        journal: "Journal of Example Education",
        doi: "10.0000/example.001",
        included: true,
        isFictionalExample: true,
      },
      {
        sourceId: "EX_002",
        title: "[Fictional Example] School Support Programs and Attendance",
        authors: "C. Scholar",
        year: 2023,
        journal: "Example Pedagogy Review",
        doi: "10.0000/example.002",
        included: true,
        isFictionalExample: true,
      },
      {
        sourceId: "EX_003",
        title: "[Fictional Example] Unrelated Remote Learning Survey",
        authors: "D. Author",
        year: 2021,
        journal: "Example Archive",
        doi: "10.0000/example.003",
        included: false,
        isFictionalExample: true,
      },
    ],
    dataset: {
      label: "Example data (15 rows × 4 columns)",
      columns: ["study_hours", "absences", "final_grade", "school_support"],
      rows: EXAMPLE_ROWS,
    },
    hypotheses,
    experiments: [exp1, exp2],
    critic: {
      decision: "pending",
      issues: [
        {
          id: "iss-1",
          severity: "warning",
          message: "Observational example data supports association, not causation.",
          resolved: false,
        },
        {
          id: "iss-2",
          severity: "info",
          message: "Switch H1 to Spearman Rank Correlation if normality fails.",
          resolved: false,
        },
      ],
    },
    report: {
      finalAnswer: "",
      keyNumbers: [],
      limitations: [],
      conclusions: [],
    },
    versions: [
      {
        id: "v1",
        label: "v1 (Initial)",
        timestamp: "Initial load",
        summary: "Pearson correlation on H1 + Welch's t-test on H2",
        hypothesesCount: 2,
        experimentsCount: 2,
        topTest: exp1.testName,
        topPValue: exp1.pValue.toFixed(4),
      },
    ],
    activityLog: [
      {
        id: "log-1",
        timestamp: "00:01",
        stage: "plan",
        message: "Research Lead scoped 2 objectives.",
      },
      {
        id: "log-2",
        timestamp: "00:02",
        stage: "literature",
        message: "Literature Agent failed on secondary query (Retry available).",
      },
      {
        id: "log-3",
        timestamp: "00:03",
        stage: "data",
        message: "Data Agent profiled 15 example rows.",
      },
      {
        id: "log-4",
        timestamp: "00:04",
        stage: "experiments",
        message: "Experiment Agent flagged normality warning on H1.",
      },
    ],
  };

  base.report = deriveReportFromState(base);
  return base;
}

/**
 * Placeholder for future FastAPI integration.
 */
export async function fetchWorkspaceSession(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _sessionId: string
): Promise<WorkspaceSessionData | null> {
  return null;
}
