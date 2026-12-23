import * as ss from "simple-statistics";

export type DataRow = Record<string, string | number | null>;

export interface NumericColumnStats {
  column: string;
  kind: "numeric";
  count: number;
  missing: number;
  mean: number;
  median: number;
  sd: number;
  min: number;
  max: number;
  q1: number;
  q3: number;
  plainSentence: string;
}

export interface TextColumnStats {
  column: string;
  kind: "text";
  count: number;
  missing: number;
  uniqueCount: number;
  topValue: string;
  topCount: number;
}

export type ColumnSummaryStats = NumericColumnStats | TextColumnStats;

export interface HistogramBin {
  label: string;
  min: number;
  max: number;
  count: number;
}

export interface CorrelationCell {
  row: string;
  col: string;
  r: number;
}

export interface AssumptionCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface SwitchedTestInfo {
  testName: string;
  statisticLabel: string;
  statisticValue: number;
  pValue: number;
  effectSizeLabel: string;
  effectSizeValue: number;
  reason: string;
}

export interface ScatterPoint {
  x: number;
  y: number;
  isOutlier: boolean;
  label?: string;
}

export interface ComputedExperimentResult {
  id: string;
  hypothesisId: string;
  testName: string;
  alternativeTestName?: string;
  xColumn: string;
  yColumn: string;
  groupColumn?: string;
  n: number;
  statisticLabel: string;
  statisticValue: number;
  pValue: number;
  effectSizeLabel: string;
  effectSizeValue: number;
  ci95Low: number;
  ci95High: number;
  /** Separate mean difference & its 95% CI for group comparisons */
  meanDiff?: number;
  meanDiffCiLow?: number;
  meanDiffCiHigh?: number;
  assumptions: AssumptionCheck[];
  hasAssumptionFailure: boolean;
  switchedFrom?: SwitchedTestInfo;
  scatterPoints?: ScatterPoint[];
  fitLine?: { slope: number; intercept: number };
  groupBoxes?: Array<{
    group: string;
    n: number;
    min: number;
    q1: number;
    median: number;
    q3: number;
    max: number;
    points: number[];
  }>;
}

export interface ThreePartExplanation {
  whatThisShows: string;
  howToReadIt: string;
  whatItMeansHere: string;
}

export function formatPValue(p: number): string {
  if (p < 0.001) return "p < 0.001";
  return `p = ${p.toFixed(4)}`;
}

// Normal CDF approximation (Abramowitz & Stegun 7.1.26)
function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
  const prob =
    d *
    t *
    (0.31938153 +
      t *
        (-0.356563782 +
          t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - prob : prob;
}

function twoTailedPFromT(tStat: number, df: number): number {
  const absT = Math.abs(tStat);
  const z =
    df > 2
      ? (absT * (1 - 1 / (4 * df))) / Math.sqrt(1 + (absT * absT) / (2 * df))
      : absT;
  const p = 2 * (1 - normalCdf(z));
  return Math.max(0.0001, Math.min(1, p));
}

export function countDuplicateRows(rows: DataRow[]): number {
  const seen = new Set<string>();
  let duplicates = 0;
  for (const row of rows) {
    const key = JSON.stringify(row);
    if (seen.has(key)) duplicates += 1;
    else seen.add(key);
  }
  return duplicates;
}

export function computeColumnSummaries(
  rows: DataRow[],
  columns: string[]
): ColumnSummaryStats[] {
  return columns.map((col) => {
    const rawValues = rows.map((r) => r[col]);
    const nonNull = rawValues.filter(
      (v) => v !== null && v !== undefined && String(v).trim() !== ""
    );
    const missing = rawValues.length - nonNull.length;
    const nums = nonNull
      .map((v) => Number(v))
      .filter((n) => Number.isFinite(n));

    if (nums.length > 0 && nums.length === nonNull.length) {
      const sorted = [...nums].sort((a, b) => a - b);
      const mean = ss.mean(nums);
      const median = ss.medianSorted(sorted);
      const sd = nums.length > 1 ? ss.sampleStandardDeviation(nums) : 0;
      const min = sorted[0];
      const max = sorted[sorted.length - 1];
      const q1 = ss.quantileSorted(sorted, 0.25);
      const q3 = ss.quantileSorted(sorted, 0.75);
      const iqr = q3 - q1;
      const highOutliers = nums.filter((v) => v > q3 + 1.5 * iqr).length;
      const lowOutliers = nums.filter((v) => v < q1 - 1.5 * iqr).length;

      let plainSentence = `Most values are near ${median.toFixed(1)} (range ${min}–${max}).`;
      if (highOutliers === 1) {
        plainSentence = `Most values are near ${median.toFixed(1)}; one is unusually high (${max}).`;
      } else if (highOutliers > 1) {
        plainSentence = `Most values are near ${median.toFixed(1)}; ${highOutliers} are unusually high.`;
      } else if (lowOutliers === 1) {
        plainSentence = `Most values are near ${median.toFixed(1)}; one is unusually low (${min}).`;
      }

      return {
        column: col,
        kind: "numeric",
        count: nums.length,
        missing,
        mean,
        median,
        sd,
        min,
        max,
        q1,
        q3,
        plainSentence,
      };
    }

    const freq = new Map<string, number>();
    for (const v of nonNull) {
      const s = String(v);
      freq.set(s, (freq.get(s) ?? 0) + 1);
    }
    let topValue = "-";
    let topCount = 0;
    for (const [k, c] of freq.entries()) {
      if (c > topCount) {
        topValue = k;
        topCount = c;
      }
    }

    return {
      column: col,
      kind: "text",
      count: nonNull.length,
      missing,
      uniqueCount: freq.size,
      topValue,
      topCount,
    };
  });
}

export function computeHistogram(
  rows: DataRow[],
  column: string,
  binCount = 6
): { bins: HistogramBin[]; mean: number; median: number } {
  const nums = rows
    .map((r) => Number(r[column]))
    .filter((n) => Number.isFinite(n));

  if (nums.length === 0) return { bins: [], mean: 0, median: 0 };
  const minVal = ss.min(nums);
  const maxVal = ss.max(nums);
  const mean = ss.mean(nums);
  const median = ss.median(nums);

  if (minVal === maxVal) {
    return {
      bins: [{ label: `${minVal}`, min: minVal, max: maxVal, count: nums.length }],
      mean,
      median,
    };
  }

  const step = (maxVal - minVal) / binCount;
  const bins: HistogramBin[] = Array.from({ length: binCount }, (_, i) => {
    const bMin = minVal + i * step;
    const bMax = i === binCount - 1 ? maxVal : minVal + (i + 1) * step;
    return {
      label: `${bMin.toFixed(1)}–${bMax.toFixed(1)}`,
      min: bMin,
      max: bMax,
      count: 0,
    };
  });

  for (const val of nums) {
    const idx = Math.min(
      binCount - 1,
      Math.max(0, Math.floor((val - minVal) / step))
    );
    bins[idx].count += 1;
  }

  return { bins, mean, median };
}

export function computeCorrelationMatrix(
  rows: DataRow[],
  numericColumns: string[]
): CorrelationCell[] {
  const cells: CorrelationCell[] = [];
  for (const rCol of numericColumns) {
    for (const cCol of numericColumns) {
      if (rCol === cCol) {
        cells.push({ row: rCol, col: cCol, r: 1 });
        continue;
      }
      const pairs = rows
        .map((row) => [Number(row[rCol]), Number(row[cCol])] as const)
        .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b));
      if (pairs.length < 3) {
        cells.push({ row: rCol, col: cCol, r: 0 });
      } else {
        const xs = pairs.map((p) => p[0]);
        const ys = pairs.map((p) => p[1]);
        cells.push({
          row: rCol,
          col: cCol,
          r: ss.sampleCorrelation(xs, ys),
        });
      }
    }
  }
  return cells;
}

function assignRanks(values: number[]): number[] {
  const indexed = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(values.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].v === indexed[i].v) {
      j += 1;
    }
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) {
      ranks[indexed[k].i] = avgRank;
    }
    i = j + 1;
  }
  return ranks;
}

export function runCorrelationExperiment(
  rows: DataRow[],
  xColumn: string,
  yColumn: string,
  hypothesisId: string,
  mode: "pearson" | "spearman",
  switchedFrom?: SwitchedTestInfo
): ComputedExperimentResult {
  const pairs = rows
    .map((r) => [Number(r[xColumn]), Number(r[yColumn])] as const)
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));

  const xs = pairs.map((p) => p[0]);
  const ys = pairs.map((p) => p[1]);
  const n = pairs.length;

  const r =
    mode === "pearson"
      ? ss.sampleCorrelation(xs, ys)
      : ss.sampleCorrelation(assignRanks(xs), assignRanks(ys));

  const clampedR = Math.max(-0.9999, Math.min(0.9999, r));
  const tStat =
    n > 2 ? (clampedR * Math.sqrt(n - 2)) / Math.sqrt(1 - clampedR * clampedR) : 0;
  const pValue = twoTailedPFromT(tStat, Math.max(1, n - 2));

  // Fisher z 95% CI for r / rho
  const z = 0.5 * Math.log((1 + clampedR) / (1 - clampedR));
  const se = n > 3 ? 1 / Math.sqrt(n - 3) : 0.5;
  const ci95Low = Math.tanh(z - 1.96 * se);
  const ci95High = Math.tanh(z + 1.96 * se);

  const reg = ss.linearRegression(pairs.map(([x, y]) => [x, y]));

  // Outlier detection via IQR on X
  const sortedX = [...xs].sort((a, b) => a - b);
  const q1X = ss.quantileSorted(sortedX, 0.25);
  const q3X = ss.quantileSorted(sortedX, 0.75);
  const iqrX = q3X - q1X;

  const scatterPoints: ScatterPoint[] = pairs.map(([x, y]) => {
    const isOutlier = x > q3X + 1.5 * iqrX || x < q1X - 1.5 * iqrX;
    return {
      x,
      y,
      isOutlier,
      label: isOutlier ? `Outlier (${x}, ${y})` : undefined,
    };
  });

  const skewX = n > 2 ? Math.abs(ss.sampleSkewness(xs)) : 0;
  const skewY = n > 2 ? Math.abs(ss.sampleSkewness(ys)) : 0;
  const normalityOk = skewX < 1.0 && skewY < 1.0;

  const assumptions: AssumptionCheck[] = [
    {
      name: "Sample size (n ≥ 10)",
      passed: n >= 10,
      detail: `n = ${n}`,
    },
    {
      name: "Approximate normality (|skew| < 1.0)",
      passed: mode === "spearman" ? true : normalityOk,
      detail:
        mode === "spearman"
          ? "Rank-based test (normality not required)"
          : `skew(${xColumn})=${skewX.toFixed(2)}, skew(${yColumn})=${skewY.toFixed(2)}`,
    },
  ];

  return {
    id: `exp-${hypothesisId}`,
    hypothesisId,
    testName: mode === "pearson" ? "Pearson Correlation" : "Spearman Rank Correlation",
    alternativeTestName: mode === "pearson" ? "Spearman Rank Correlation" : undefined,
    xColumn,
    yColumn,
    n,
    statisticLabel: mode === "pearson" ? "r" : "ρ",
    statisticValue: r,
    pValue,
    effectSizeLabel: mode === "pearson" ? "r" : "ρ",
    effectSizeValue: r,
    ci95Low,
    ci95High,
    assumptions,
    hasAssumptionFailure: assumptions.some((a) => !a.passed),
    switchedFrom,
    scatterPoints,
    fitLine: { slope: reg.m, intercept: reg.b },
  };
}

export function runGroupComparisonExperiment(
  rows: DataRow[],
  groupColumn: string,
  yColumn: string,
  hypothesisId: string
): ComputedExperimentResult {
  const groupsMap = new Map<string, number[]>();
  for (const row of rows) {
    const g = row[groupColumn];
    const y = Number(row[yColumn]);
    if (g !== null && g !== undefined && String(g).trim() !== "" && Number.isFinite(y)) {
      const key = String(g);
      const list = groupsMap.get(key) ?? [];
      list.push(y);
      groupsMap.set(key, list);
    }
  }

  const entries = Array.from(groupsMap.entries()).slice(0, 2);
  const [g1Name, g1Vals] = entries[0] ?? ["Group A", [0]];
  const [g2Name, g2Vals] = entries[1] ?? ["Group B", [0]];

  const n1 = g1Vals.length;
  const n2 = g2Vals.length;
  const mean1 = ss.mean(g1Vals);
  const mean2 = ss.mean(g2Vals);
  const sd1 = n1 > 1 ? ss.sampleStandardDeviation(g1Vals) : 0;
  const sd2 = n2 > 1 ? ss.sampleStandardDeviation(g2Vals) : 0;

  const seDiff = Math.sqrt((sd1 * sd1) / Math.max(1, n1) + (sd2 * sd2) / Math.max(1, n2));
  const tStat = seDiff > 0 ? (mean1 - mean2) / seDiff : 0;
  const pValue = twoTailedPFromT(tStat, Math.max(1, n1 + n2 - 2));

  // Cohen's d and its own 95% CI (Hedges & Olkin SE)
  const pooledSd = Math.sqrt(
    (Math.max(1, n1 - 1) * sd1 * sd1 + Math.max(1, n2 - 1) * sd2 * sd2) /
      Math.max(1, n1 + n2 - 2)
  );
  const cohensD = pooledSd > 0 ? (mean1 - mean2) / pooledSd : 0;
  const seD = Math.sqrt(
    (n1 + n2) / Math.max(1, n1 * n2) + (cohensD * cohensD) / Math.max(1, 2 * (n1 + n2))
  );
  const ci95Low = cohensD - 1.96 * seD;
  const ci95High = cohensD + 1.96 * seD;

  // Separate mean difference & its 95% CI
  const meanDiff = mean1 - mean2;
  const meanDiffCiLow = meanDiff - 1.96 * seDiff;
  const meanDiffCiHigh = meanDiff + 1.96 * seDiff;

  const groupBoxes = [
    { name: g1Name, vals: [...g1Vals].sort((a, b) => a - b) },
    { name: g2Name, vals: [...g2Vals].sort((a, b) => a - b) },
  ].map(({ name, vals }) => ({
    group: name,
    n: vals.length,
    min: vals[0],
    q1: ss.quantileSorted(vals, 0.25),
    median: ss.medianSorted(vals),
    q3: ss.quantileSorted(vals, 0.75),
    max: vals[vals.length - 1],
    points: vals,
  }));

  return {
    id: `exp-${hypothesisId}`,
    hypothesisId,
    testName: "Welch's t-test",
    xColumn: groupColumn,
    yColumn,
    groupColumn,
    n: n1 + n2,
    statisticLabel: "t",
    statisticValue: tStat,
    pValue,
    effectSizeLabel: "Cohen's d",
    effectSizeValue: cohensD,
    ci95Low,
    ci95High,
    meanDiff,
    meanDiffCiLow,
    meanDiffCiHigh,
    assumptions: [
      {
        name: "Independent groups",
        passed: n1 >= 3 && n2 >= 3,
        detail: `${g1Name}: n=${n1}, ${g2Name}: n=${n2}`,
      },
      {
        name: "Unequal variance allowed (Welch)",
        passed: true,
        detail: `SDs: ${sd1.toFixed(2)} vs ${sd2.toFixed(2)}`,
      },
    ],
    hasAssumptionFailure: false,
    groupBoxes,
  };
}

export function explainExperimentThreePart(
  res: ComputedExperimentResult
): ThreePartExplanation {
  const sig = res.pValue < 0.05;
  const pText = formatPValue(res.pValue);

  if (res.groupBoxes) {
    return {
      whatThisShows: `Compares ${res.yColumn} across ${res.xColumn} groups (n = ${res.n}) using ${res.testName}.`,
      howToReadIt:
        "Each box shows the middle 50% of scores, the cyan line is the median, and dots are individual observations.",
      whatItMeansHere: `${sig ? "There is a statistically significant difference" : "There is not enough evidence of a difference"} (${pText}, ${res.effectSizeLabel} = ${res.effectSizeValue.toFixed(3)}, 95% CI [${res.ci95Low.toFixed(3)}, ${res.ci95High.toFixed(3)}]).`,
    };
  }

  return {
    whatThisShows: `Measures the relationship between ${res.xColumn} and ${res.yColumn} across n = ${res.n} observations using ${res.testName}.`,
    howToReadIt:
      "Each dot is one observation, the dashed line shows the linear trend, and values closer to ±1 indicate a stronger link.",
    whatItMeansHere: `${sig ? "The association is statistically significant" : "The association is not statistically significant"} (${res.statisticLabel} = ${res.statisticValue.toFixed(3)}, ${pText}, 95% CI [${res.ci95Low.toFixed(3)}, ${res.ci95High.toFixed(3)}]).`,
  };
}
