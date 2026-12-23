"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Download, Maximize2, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import type {
  ComputedExperimentResult,
  CorrelationCell,
  HistogramBin,
} from "@/lib/workspaceStats";

export function downloadSvgAsPng(svgId: string, filename: string) {
  const svgEl = document.getElementById(svgId);
  if (!svgEl) return;
  const xml = new XMLSerializer().serializeToString(svgEl);
  const img = new Image();
  const svgBlob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  img.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1120;
    canvas.height = 840;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const bg =
        getComputedStyle(document.documentElement)
          .getPropertyValue("--rg-surface-solid")
          .trim() || "#FFFFFF";
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = pngUrl;
      a.download = filename;
      a.click();
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

/**
 * Consistent card structure for every graph:
 * title, one-line description, controls row, result tiles (if any), chart, legend.
 */
export function ChartFrame({
  title,
  description,
  svgId,
  pngFilename,
  controls,
  resultTiles,
  legend,
  children,
}: {
  title: string;
  description: string;
  svgId: string;
  pngFilename: string;
  controls?: ReactNode;
  resultTiles?: ReactNode;
  legend?: ReactNode;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setExpanded(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  return (
    <div className="flex h-full flex-col justify-between gap-3 rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface)] p-5">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-semibold text-[var(--rg-text-primary)]">
              {title}
            </h3>
            <p className="mt-0.5 text-[12px] text-[var(--rg-text-secondary)]">
              {description}
            </p>
          </div>
          <div className="flex items-center gap-1.5 print:hidden">
            <button
              type="button"
              onClick={() => downloadSvgAsPng(svgId, pngFilename)}
              title="Download PNG"
              aria-label={`Download ${title} as PNG`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] text-[var(--rg-text-secondary)] hover:border-[var(--rg-accent)] hover:text-[var(--rg-text-primary)]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setExpanded(true)}
              title="Expand to full screen"
              aria-label={`Expand ${title} to full screen`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] text-[var(--rg-text-secondary)] hover:border-[var(--rg-accent)] hover:text-[var(--rg-text-primary)]"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {controls ? (
          <div className="flex flex-wrap items-center gap-2">{controls}</div>
        ) : null}

        {resultTiles ? <div>{resultTiles}</div> : null}
      </div>

      <div className="min-h-[420px] w-full">{children}</div>

      {legend ? (
        <div className="border-t border-[var(--rg-border)] pt-2.5">{legend}</div>
      ) : null}

      {expanded ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A1128]/80 p-6 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <div className="w-full max-w-5xl space-y-4 rounded-xl border border-[var(--rg-border-strong)] bg-[var(--rg-surface-solid)] p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-semibold text-[var(--rg-text-primary)]">
                  {title}
                </h3>
                <p className="text-[12px] text-[var(--rg-text-secondary)]">
                  {description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Close full screen chart"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--rg-border)] text-[var(--rg-text-secondary)] hover:text-[var(--rg-text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-[460px] w-full">{children}</div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function HistogramChart({
  svgId = "chart-histogram",
  bins,
  mean,
  median,
  column,
}: {
  svgId?: string;
  bins: HistogramBin[];
  mean: number;
  median: number;
  column: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (bins.length === 0) return null;

  const maxCount = Math.max(1, ...bins.map((b) => b.count));
  const w = 560;
  const h = 420;
  const padL = 54;
  const padB = 56;
  const padT = 24;
  const padR = 24;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const barW = innerW / bins.length;

  const minVal = bins[0].min;
  const maxVal = bins[bins.length - 1].max;
  const span = maxVal - minVal || 1;
  const toX = (v: number) => padL + ((v - minVal) / span) * innerW;

  // Whole-number Y ticks
  const yTicks = Array.from(
    new Set([0, Math.round(maxCount / 2), maxCount])
  ).sort((a, b) => a - b);

  return (
    <div className="relative h-full min-h-[420px] w-full rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-2">
      <svg
        id={svgId}
        viewBox={`0 0 ${w} ${h}`}
        className="h-[404px] w-full"
        role="img"
        aria-label={`Histogram of ${column}`}
      >
        {yTicks.map((tick) => {
          const y = padT + innerH - (tick / maxCount) * innerH;
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={padL + innerW}
                y2={y}
                stroke="var(--rg-graph-grid)"
                strokeDasharray={tick === 0 ? undefined : "3 4"}
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="var(--rg-text-tertiary)"
                className="font-mono"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {bins.map((b, i) => {
          const barH = (b.count / maxCount) * innerH;
          const x = padL + i * barW + 5;
          const y = padT + innerH - barH;
          const isHover = hoverIdx === i;
          return (
            <g
              key={b.label}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              <motion.rect
                x={x}
                width={Math.max(12, barW - 10)}
                rx="4"
                fill="var(--rg-graph-primary)"
                fillOpacity={isHover ? 1 : 0.82}
                initial={
                  prefersReducedMotion
                    ? { y, height: Math.max(2, barH) }
                    : { y: padT + innerH, height: 0 }
                }
                animate={{ y, height: Math.max(2, barH) }}
                transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
              />
              <text
                x={x + Math.max(12, barW - 10) / 2}
                y={padT + innerH + 18}
                textAnchor="middle"
                fontSize="9.5"
                fill="var(--rg-text-tertiary)"
                className="font-mono"
              >
                {`${Math.round(b.min)}–${Math.round(b.max)}`}
              </text>
            </g>
          );
        })}

        {/* Exact Mean & Median lines */}
        <line
          x1={toX(mean)}
          y1={padT}
          x2={toX(mean)}
          y2={padT + innerH}
          stroke="var(--rg-graph-comparison)"
          strokeWidth="2"
        />
        <line
          x1={toX(median)}
          y1={padT}
          x2={toX(median)}
          y2={padT + innerH}
          stroke="var(--rg-graph-outlier)"
          strokeWidth="2"
          strokeDasharray="4 3"
        />

        <text
          x={padL + innerW / 2}
          y={h - 10}
          textAnchor="middle"
          fontSize="11"
          fill="var(--rg-text-secondary)"
          className="font-mono"
        >
          {column}
        </text>
        <text
          x={14}
          y={padT + innerH / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${padT + innerH / 2})`}
          fontSize="11"
          fill="var(--rg-text-secondary)"
          className="font-mono"
        >
          Count (rows)
        </text>
      </svg>

      {hoverIdx !== null && bins[hoverIdx] ? (
        <div className="pointer-events-none absolute right-4 top-4 rounded-lg border border-[var(--rg-border-strong)] bg-[var(--rg-surface-solid)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--rg-text-primary)] shadow-md">
          {bins[hoverIdx].label}: <strong>{bins[hoverIdx].count}</strong> rows
        </div>
      ) : null}
    </div>
  );
}

export function CorrelationHeatmap({
  columns,
  cells,
  onSelectPair,
}: {
  columns: string[];
  cells: CorrelationCell[];
  onSelectPair?: (xCol: string, yCol: string) => void;
}) {
  if (columns.length === 0) return null;

  return (
    <div className="flex min-h-[420px] flex-col justify-between gap-4 rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-4">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-center font-mono text-[12px]">
          <thead>
            <tr>
              <th className="p-2 text-left text-[var(--rg-text-tertiary)]" />
              {columns.map((c) => (
                <th
                  key={c}
                  className="p-2 font-medium text-[var(--rg-text-secondary)]"
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {columns.map((rCol) => (
              <tr key={rCol}>
                <td className="p-2 text-left font-medium text-[var(--rg-text-secondary)]">
                  {rCol}
                </td>
                {columns.map((cCol) => {
                  const cell = cells.find((c) => c.row === rCol && c.col === cCol);
                  const r = cell?.r ?? 0;
                  const isDiagonal = rCol === cCol;
                  const clickable = !isDiagonal && Boolean(onSelectPair);
                  const intensity = isDiagonal ? 0.16 : Math.min(0.82, 0.14 + Math.abs(r) * 0.65);
                  const bg = isDiagonal
                    ? "var(--rg-surface)"
                    : r >= 0
                      ? `rgba(79, 70, 229, ${intensity.toFixed(2)})`
                      : `rgba(8, 145, 178, ${intensity.toFixed(2)})`;
                  return (
                    <td key={`${rCol}-${cCol}`} className="p-1">
                      <button
                        type="button"
                        disabled={!clickable}
                        onClick={() => clickable && onSelectPair?.(cCol, rCol)}
                        title={
                          clickable
                            ? `Open scatter plot: ${cCol} vs ${rCol} (r = ${r.toFixed(2)})`
                            : undefined
                        }
                        className="w-full rounded-lg border border-[var(--rg-border)] py-6 font-mono text-[12.5px] font-semibold text-[var(--rg-text-primary)] transition-all hover:border-[var(--rg-accent)] disabled:cursor-default disabled:hover:border-[var(--rg-border)]"
                        style={{ backgroundColor: bg }}
                      >
                        {r.toFixed(2)}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Compact color scale */}
      <div className="flex items-center gap-3 rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface)] px-3 py-2 font-mono text-[10.5px] text-[var(--rg-text-secondary)]">
        <span>−1.0</span>
        <div
          className="h-2.5 flex-1 rounded-full"
          style={{
            background:
              "linear-gradient(90deg, rgba(8,145,178,0.8) 0%, rgba(163,176,201,0.18) 50%, rgba(79,70,229,0.8) 100%)",
          }}
        />
        <span>+1.0</span>
      </div>
    </div>
  );
}

export interface ExploreScatterPoint {
  id: number;
  x: number;
  y: number;
  isOutlier: boolean;
  excluded?: boolean;
}

export function ExperimentPlot({
  svgId = "chart-experiment",
  result,
  previewWithoutOutlier = false,
  exploreMode = false,
  exploredPoints,
  xRangeMax,
  onUpdateExploredPoints,
  exploredGroupPoints,
  onUpdateExploredGroupPoints,
}: {
  svgId?: string;
  result: ComputedExperimentResult;
  previewWithoutOutlier?: boolean;
  exploreMode?: boolean;
  exploredPoints?: ExploreScatterPoint[];
  xRangeMax?: number | null;
  onUpdateExploredPoints?: (pts: ExploreScatterPoint[]) => void;
  exploredGroupPoints?: Array<{ group: string; values: number[]; excludedIndices: number[] }>;
  onUpdateExploredGroupPoints?: (
    groups: Array<{ group: string; values: number[]; excludedIndices: number[] }>
  ) => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverText, setHoverText] = useState<string | null>(null);
  const [zoom, setZoom] = useState<1 | 1.5 | 2>(1);
  const [showTrendLine, setShowTrendLine] = useState(true);
  const [draggingId, setDraggingId] = useState<number | null>(null);

  const w = 560;
  const h = 420;
  const padL = 56;
  const padR = 24;
  const padT = 24;
  const padB = 50;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  if (result.scatterPoints && result.scatterPoints.length > 0) {
    const basePoints: ExploreScatterPoint[] =
      exploreMode && exploredPoints
        ? exploredPoints
        : result.scatterPoints.map((p, idx) => ({
            id: idx,
            x: p.x,
            y: p.y,
            isOutlier: p.isOutlier,
            excluded: false,
          }));

    const activePoints = basePoints.filter((p) => {
      if (p.excluded) return false;
      if (previewWithoutOutlier && p.isOutlier) return false;
      if (exploreMode && typeof xRangeMax === "number" && p.x > xRangeMax) return false;
      return true;
    });

    const allXs = basePoints.map((p) => p.x);
    const allYs = basePoints.map((p) => p.y);
    const rawMinX = Math.min(...allXs);
    const rawMaxX = Math.max(...allXs);
    const rawMinY = Math.min(...allYs);
    const rawMaxY = Math.max(...allYs);

    const cx = (rawMinX + rawMaxX) / 2;
    const cy = (rawMinY + rawMaxY) / 2;
    const halfX = ((rawMaxX - rawMinX) || 1) / (2 * zoom);
    const halfY = ((rawMaxY - rawMinY) || 1) / (2 * zoom);

    const minX = cx - halfX;
    const maxX = cx + halfX;
    const minY = cy - halfY;
    const maxY = cy + halfY;
    const spanX = maxX - minX || 1;
    const spanY = maxY - minY || 1;

    const toPxX = (x: number) => padL + ((x - minX) / spanX) * innerW;
    const toPxY = (y: number) => padT + innerH - ((y - minY) / spanY) * innerH;
    const fromPx = (pxX: number, pxY: number) => ({
      x: Number((minX + ((pxX - padL) / innerW) * spanX).toFixed(1)),
      y: Number((minY + ((padT + innerH - pxY) / innerH) * spanY).toFixed(1)),
    });

    const fit = result.fitLine;
    const y1 = fit ? fit.slope * minX + fit.intercept : minY;
    const y2 = fit ? fit.slope * maxX + fit.intercept : maxY;

    return (
      <div className="space-y-2.5">
        {/* Zoom & Reset Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => (z === 1 ? 1.5 : z === 1.5 ? 2 : 2))}
              aria-label="Zoom in"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface)] px-2 text-[11px] text-[var(--rg-text-secondary)] hover:text-[var(--rg-text-primary)]"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
              {zoom}x
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => (z === 2 ? 1.5 : 1))}
              aria-label="Zoom out"
              className="inline-flex h-7 items-center rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface)] px-2 text-[11px] text-[var(--rg-text-secondary)] hover:text-[var(--rg-text-primary)]"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {zoom !== 1 ? (
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface)] px-2 text-[11px] text-[var(--rg-text-secondary)] hover:text-[var(--rg-text-primary)]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset zoom
              </button>
            ) : null}
          </div>

          {fit ? (
            <button
              type="button"
              onClick={() => setShowTrendLine((s) => !s)}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface)] px-2.5 font-mono text-[10.5px] text-[var(--rg-text-secondary)] hover:border-[var(--rg-accent)]"
            >
              <span
                className="h-0.5 w-4"
                style={{
                  backgroundColor: showTrendLine
                    ? "var(--rg-graph-comparison)"
                    : "var(--rg-border-strong)",
                }}
              />
              {showTrendLine
                ? "Linear trend (guide only)"
                : "Show linear trend"}
            </button>
          ) : null}
        </div>

        <div className="relative min-h-[420px] w-full rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-2">
          <svg
            ref={svgRef}
            id={svgId}
            viewBox={`0 0 ${w} ${h}`}
            className="h-[404px] w-full select-none"
            role="img"
            aria-label={`Scatter plot of ${result.xColumn} vs ${result.yColumn}`}
            onPointerMove={(e) => {
              if (!exploreMode || draggingId === null || !svgRef.current || !onUpdateExploredPoints) return;
              const rect = svgRef.current.getBoundingClientRect();
              const pxX = ((e.clientX - rect.left) / rect.width) * w;
              const pxY = ((e.clientY - rect.top) / rect.height) * h;
              const coords = fromPx(pxX, pxY);
              onUpdateExploredPoints(
                basePoints.map((pt) =>
                  pt.id === draggingId ? { ...pt, x: coords.x, y: coords.y } : pt
                )
              );
            }}
            onPointerUp={() => setDraggingId(null)}
            onDoubleClick={(e) => {
              if (!exploreMode || !svgRef.current || !onUpdateExploredPoints) return;
              const rect = svgRef.current.getBoundingClientRect();
              const pxX = ((e.clientX - rect.left) / rect.width) * w;
              const pxY = ((e.clientY - rect.top) / rect.height) * h;
              const coords = fromPx(pxX, pxY);
              const nextId =
                basePoints.length > 0
                  ? Math.max(...basePoints.map((p) => p.id)) + 1
                  : 0;
              onUpdateExploredPoints([
                ...basePoints,
                { id: nextId, x: coords.x, y: coords.y, isOutlier: false },
              ]);
            }}
          >
            {/* Gridlines */}
            {[minY, (minY + maxY) / 2, maxY].map((val, idx) => {
              const y = toPxY(val);
              return (
                <g key={idx}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={padL + innerW}
                    y2={y}
                    stroke="var(--rg-graph-grid)"
                    strokeDasharray={idx === 0 ? undefined : "3 4"}
                  />
                  <text
                    x={padL - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fill="var(--rg-text-tertiary)"
                    className="font-mono"
                  >
                    {val.toFixed(1)}
                  </text>
                </g>
              );
            })}

            {[minX, (minX + maxX) / 2, maxX].map((val, idx) => (
              <text
                key={idx}
                x={toPxX(val)}
                y={padT + innerH + 18}
                textAnchor="middle"
                fontSize="10"
                fill="var(--rg-text-tertiary)"
                className="font-mono"
              >
                {val.toFixed(1)}
              </text>
            ))}

            {fit && showTrendLine && !previewWithoutOutlier && !exploreMode ? (
              <motion.line
                x1={toPxX(minX)}
                y1={toPxY(y1)}
                x2={toPxX(maxX)}
                y2={toPxY(y2)}
                stroke="var(--rg-graph-comparison)"
                strokeWidth="2"
                strokeDasharray="4 3"
                initial={prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
              />
            ) : null}

            {activePoints.map((pt) => {
              const cxPx = toPxX(pt.x);
              const cyPx = toPxY(pt.y);
              return (
                <g
                  key={pt.id}
                  onPointerDown={() => exploreMode && setDraggingId(pt.id)}
                  onClick={(e) => {
                    if (exploreMode && e.shiftKey && onUpdateExploredPoints) {
                      onUpdateExploredPoints(
                        basePoints.map((p) =>
                          p.id === pt.id ? { ...p, excluded: true } : p
                        )
                      );
                    }
                  }}
                  onMouseEnter={() =>
                    setHoverText(
                      `${result.xColumn}=${pt.x}, ${result.yColumn}=${pt.y}${pt.isOutlier ? " (Outlier)" : ""}${exploreMode ? " · Drag or Shift+Click to exclude" : ""}`
                    )
                  }
                  onMouseLeave={() => setHoverText(null)}
                  className={exploreMode ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"}
                >
                  <motion.circle
                    cx={cxPx}
                    r={pt.isOutlier ? 5.8 : 4.5}
                    fill={
                      pt.isOutlier
                        ? "var(--rg-graph-outlier)"
                        : "var(--rg-graph-primary)"
                    }
                    fillOpacity="0.92"
                    initial={prefersReducedMotion ? { cy: cyPx } : { cy: padT + innerH }}
                    animate={{ cy: cyPx }}
                    transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                  />
                  {pt.isOutlier ? (
                    <text
                      x={cxPx - 8}
                      y={cyPx - 10}
                      textAnchor="end"
                      fontSize="9.5"
                      fill="var(--rg-graph-outlier)"
                      className="font-mono"
                    >
                      Outlier ({pt.x}, {pt.y})
                    </text>
                  ) : null}
                </g>
              );
            })}

            <text
              x={padL + innerW / 2}
              y={h - 10}
              textAnchor="middle"
              fontSize="11"
              fill="var(--rg-text-secondary)"
              className="font-mono"
            >
              {result.xColumn}
            </text>
            <text
              x={14}
              y={padT + innerH / 2}
              textAnchor="middle"
              transform={`rotate(-90 14 ${padT + innerH / 2})`}
              fontSize="11"
              fill="var(--rg-text-secondary)"
              className="font-mono"
            >
              {result.yColumn}
            </text>
          </svg>

          {hoverText ? (
            <div className="pointer-events-none absolute right-4 top-4 rounded-lg border border-[var(--rg-border-strong)] bg-[var(--rg-surface-solid)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--rg-text-primary)] shadow-md">
              {hoverText}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  if (result.groupBoxes && result.groupBoxes.length > 0) {
    const groups =
      exploreMode && exploredGroupPoints
        ? exploredGroupPoints.map((g) => {
            const active = g.values
              .filter((_, i) => !g.excludedIndices.includes(i))
              .sort((a, b) => a - b);
            const n = active.length;
            return {
              group: g.group,
              n,
              min: active[0] ?? 0,
              q1: active[Math.floor(n * 0.25)] ?? 0,
              median: active[Math.floor(n * 0.5)] ?? 0,
              q3: active[Math.floor(n * 0.75)] ?? 0,
              max: active[n - 1] ?? 0,
              points: g.values,
              excludedIndices: g.excludedIndices,
            };
          })
        : result.groupBoxes.map((b) => ({ ...b, excludedIndices: [] as number[] }));

    const allVals = groups.flatMap((g) => [g.min, g.max]);
    const minY = Math.min(...allVals);
    const maxY = Math.max(...allVals);
    const spanY = maxY - minY || 1;
    const toPxY = (y: number) => padT + innerH - ((y - minY) / spanY) * innerH;
    const colW = innerW / groups.length;

    return (
      <div className="relative min-h-[420px] w-full rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-2">
        <svg
          id={svgId}
          viewBox={`0 0 ${w} ${h}`}
          className="h-[404px] w-full"
          role="img"
          aria-label={`Box plot of ${result.yColumn} by ${result.xColumn}`}
        >
          {[minY, (minY + maxY) / 2, maxY].map((val, idx) => {
            const y = toPxY(val);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + innerW}
                  y2={y}
                  stroke="var(--rg-graph-grid)"
                  strokeDasharray={idx === 0 ? undefined : "3 4"}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill="var(--rg-text-tertiary)"
                  className="font-mono"
                >
                  {val.toFixed(1)}
                </text>
              </g>
            );
          })}

          {groups.map((box, idx) => {
            const cx = padL + idx * colW + colW / 2;
            const bw = 64;
            return (
              <g
                key={box.group}
                onMouseEnter={() =>
                  setHoverText(
                    `${box.group} (n=${box.n}): Median=${box.median.toFixed(1)}, Q1=${box.q1.toFixed(1)}, Q3=${box.q3.toFixed(1)}`
                  )
                }
                onMouseLeave={() => setHoverText(null)}
                className="cursor-pointer"
              >
                <line
                  x1={cx}
                  y1={toPxY(box.max)}
                  x2={cx}
                  y2={toPxY(box.min)}
                  stroke="var(--rg-text-secondary)"
                  strokeWidth="1.5"
                />
                <motion.rect
                  x={cx - bw / 2}
                  width={bw}
                  rx="4"
                  fill="var(--rg-graph-primary)"
                  fillOpacity="0.28"
                  stroke="var(--rg-graph-primary)"
                  strokeWidth="1.5"
                  initial={
                    prefersReducedMotion
                      ? { y: toPxY(box.q3), height: Math.max(4, toPxY(box.q1) - toPxY(box.q3)) }
                      : { y: padT + innerH, height: 0 }
                  }
                  animate={{
                    y: toPxY(box.q3),
                    height: Math.max(4, toPxY(box.q1) - toPxY(box.q3)),
                  }}
                  transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                />
                <line
                  x1={cx - bw / 2}
                  y1={toPxY(box.median)}
                  x2={cx + bw / 2}
                  y2={toPxY(box.median)}
                  stroke="var(--rg-graph-comparison)"
                  strokeWidth="2.5"
                />
                {box.points.map((pt, pIdx) => {
                  if (box.excludedIndices.includes(pIdx)) return null;
                  const jitter = ((pIdx % 5) - 2) * 8;
                  return (
                    <circle
                      key={pIdx}
                      cx={cx + jitter}
                      cy={toPxY(pt)}
                      r="3.8"
                      fill="var(--rg-text-primary)"
                      fillOpacity="0.78"
                      onClick={() => {
                        if (exploreMode && exploredGroupPoints && onUpdateExploredGroupPoints) {
                          onUpdateExploredGroupPoints(
                            exploredGroupPoints.map((g) =>
                              g.group === box.group
                                ? {
                                    ...g,
                                    excludedIndices: [...g.excludedIndices, pIdx],
                                  }
                                : g
                            )
                          );
                        }
                      }}
                    />
                  );
                })}
                <text
                  x={cx}
                  y={padT + innerH + 20}
                  textAnchor="middle"
                  fontSize="11"
                  fill="var(--rg-text-secondary)"
                  className="font-mono"
                >
                  {box.group} (n={box.n})
                </text>
              </g>
            );
          })}

          <text
            x={padL + innerW / 2}
            y={h - 10}
            textAnchor="middle"
            fontSize="11"
            fill="var(--rg-text-secondary)"
            className="font-mono"
          >
            {result.xColumn}
          </text>
          <text
            x={14}
            y={padT + innerH / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${padT + innerH / 2})`}
            fontSize="11"
            fill="var(--rg-text-secondary)"
            className="font-mono"
          >
            {result.yColumn}
          </text>
        </svg>

        {hoverText ? (
          <div className="pointer-events-none absolute right-4 top-4 rounded-lg border border-[var(--rg-border-strong)] bg-[var(--rg-surface-solid)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--rg-text-primary)] shadow-md">
            {hoverText}
          </div>
        ) : null}
      </div>
    );
  }

  return null;
}

export function EffectSizeCIChart({
  results,
}: {
  results: ComputedExperimentResult[];
}) {
  if (results.length === 0) return null;

  return (
    <div className="space-y-4">
      {results.map((r) => {
        const minV = Math.min(-1, r.ci95Low - 0.3, 0);
        const maxV = Math.max(1, r.ci95High + 0.3, 0);
        const span = maxV - minV || 1;
        const w = 520;
        const h = 92;
        const padL = 40;
        const padR = 24;
        const innerW = w - padL - padR;
        const toX = (v: number) => padL + ((v - minV) / span) * innerW;

        return (
          <div
            key={r.id}
            className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface)] p-3"
          >
            <div className="mb-1 flex items-center justify-between font-mono text-[11px]">
              <span className="font-semibold text-[var(--rg-text-primary)]">
                {r.hypothesisId} · {r.effectSizeLabel} = {r.effectSizeValue.toFixed(3)}
              </span>
              <span className="text-[var(--rg-text-secondary)]">
                95% CI [{r.ci95Low.toFixed(3)}, {r.ci95High.toFixed(3)}]
              </span>
            </div>
            <svg
              viewBox={`0 0 ${w} ${h}`}
              className="h-[92px] w-full"
              role="img"
              aria-label={`Effect size and 95% CI for ${r.hypothesisId}`}
            >
              <line
                x1={toX(0)}
                y1={14}
                x2={toX(0)}
                y2={56}
                stroke="var(--rg-border-strong)"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />
              <line
                x1={padL}
                y1={56}
                x2={padL + innerW}
                y2={56}
                stroke="var(--rg-border)"
              />
              {[minV, 0, maxV].map((tick, idx) => (
                <text
                  key={idx}
                  x={toX(tick)}
                  y={74}
                  textAnchor="middle"
                  fontSize="9.5"
                  fill="var(--rg-text-tertiary)"
                  className="font-mono"
                >
                  {tick.toFixed(1)}
                </text>
              ))}
              <line
                x1={toX(r.ci95Low)}
                y1={35}
                x2={toX(r.ci95High)}
                y2={35}
                stroke="var(--rg-graph-comparison)"
                strokeWidth="2.5"
              />
              <circle cx={toX(r.effectSizeValue)} cy={35} r="5" fill="var(--rg-graph-primary)" />
            </svg>
          </div>
        );
      })}
    </div>
  );
}
