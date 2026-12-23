"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  EdgeLabelRenderer,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  useNodesInitialized,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type EdgeTypes,
  type NodeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Info,
  Maximize2,
  Minimize2,
  RotateCcw,
  Scan,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AgentNode, type CustomAgentNode } from "@/components/agents/AgentNode";
import { AGENT_DEFINITIONS } from "@/lib/agents";
import type { AgentId, AgentStatus } from "@/types/research";

const nodeTypes: NodeTypes = {
  agentNode: AgentNode,
};

/**
 * Custom right-side orthogonal loop edge with explicit horizontal arc offset
 * and a crisp floating pill label so parallel revision arcs never collide.
 */
function RevisionLoopEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  style,
  markerEnd,
  label,
  data,
}: EdgeProps) {
  const offset = typeof data?.arcOffset === "number" ? data.arcOffset : 60;
  const r = 10;
  const isLeft = offset < 0;
  const outerX = isLeft
    ? Math.min(sourceX, targetX) + offset
    : Math.max(sourceX, targetX) + offset;

  const path = isLeft
    ? [
        `M ${sourceX} ${sourceY}`,
        `L ${outerX + r} ${sourceY}`,
        `Q ${outerX} ${sourceY} ${outerX} ${sourceY - r}`,
        `L ${outerX} ${targetY + r}`,
        `Q ${outerX} ${targetY} ${outerX + r} ${targetY}`,
        `L ${targetX} ${targetY}`,
      ].join(" ")
    : [
        `M ${sourceX} ${sourceY}`,
        `L ${outerX - r} ${sourceY}`,
        `Q ${outerX} ${sourceY} ${outerX} ${sourceY - r}`,
        `L ${outerX} ${targetY + r}`,
        `Q ${outerX} ${targetY} ${outerX - r} ${targetY}`,
        `L ${targetX} ${targetY}`,
      ].join(" ");

  const labelY = (sourceY + targetY) / 2;

  return (
    <>
      <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd} />
      {label ? (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${outerX}px, ${labelY}px)`,
              pointerEvents: "none",
              zIndex: 10,
            }}
            className="nodrag nopan whitespace-nowrap rounded-[4px] border border-[var(--rg-border)] bg-[var(--rg-surface)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--rg-status-warning-text)]"
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

/**
 * Standard smoothstep edge with a crisp floating pill badge rendered above strokes.
 */
function LabeledFlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  style,
  markerEnd,
  label,
}: EdgeProps) {
  const midY = sourceY + (targetY - sourceY) * 0.5;
  const r = 8;
  const dx = targetX - sourceX;
  let path: string;

  if (Math.abs(dx) < 4) {
    path = `M ${sourceX} ${sourceY} L ${targetX} ${targetY}`;
  } else {
    const dir = dx > 0 ? 1 : -1;
    path = [
      `M ${sourceX} ${sourceY}`,
      `L ${sourceX} ${midY - r}`,
      `Q ${sourceX} ${midY} ${sourceX + dir * r} ${midY}`,
      `L ${targetX - dir * r} ${midY}`,
      `Q ${targetX} ${midY} ${targetX} ${midY + r}`,
      `L ${targetX} ${targetY}`,
    ].join(" ");
  }

  const lx = sourceX + dx * 0.5;
  const ly = midY;

  return (
    <>
      <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd} />
      {label ? (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)`,
              pointerEvents: "none",
              zIndex: 10,
            }}
            className="nodrag nopan whitespace-nowrap rounded-[4px] border border-[var(--rg-border)] bg-[var(--rg-surface)] px-2 py-0.5 font-mono text-[9.5px] text-[var(--rg-muted)]"
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

const edgeTypes: EdgeTypes = {
  revisionLoop: RevisionLoopEdge,
  labeledFlow: LabeledFlowEdge,
};

// Centered, balanced coordinates for 250px-wide cards
// research_lead -> (literature || data) -> hypothesis -> experiment -> critic -> report
const STABLE_POSITIONS: Record<AgentId, { x: number; y: number }> = {
  research_lead: { x: 185, y: 12 },
  literature: { x: 20, y: 146 },
  data: { x: 350, y: 146 },
  hypothesis: { x: 185, y: 280 },
  experiment: { x: 185, y: 414 },
  critic: { x: 185, y: 548 },
  report: { x: 185, y: 682 },
};

export interface AgentCollaborationGraphProps {
  agentStatuses: Record<AgentId, AgentStatus>;
  selectedAgent: AgentId;
  onSelectAgent: (agentId: AgentId) => void;
  revisionCount?: number;
  maxRevisions?: number;
  durationsMs?: Partial<Record<AgentId, number | null>>;
  metrics?: Partial<Record<AgentId, string | null>>;
}

function GraphCanvasInner({
  agentStatuses,
  selectedAgent,
  onSelectAgent,
  revisionCount = 0,
  maxRevisions = 2,
  durationsMs,
  metrics,
}: AgentCollaborationGraphProps) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const nodesInitialized = useNodesInitialized();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const hasFittedRef = useRef(false);
  const [hoveredNode, setHoveredNode] = useState<AgentId | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hasSize, setHasSize] = useState(false);
  const [flowReady, setFlowReady] = useState(false);

  const recenter = useCallback(
    (duration = 0) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 50 || rect.height < 50) return;
      void fitView({ padding: 0.18, maxZoom: 1.05, duration });
    },
    [fitView]
  );

  // Latch ReactFlow mounted once container has real dimensions; never unmount on transient 0×0 frames.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let rafId: number | null = null;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w < 50 || h < 50) return;

      setHasSize((prev) => (prev ? prev : true));

      const prevSize = lastSizeRef.current;
      const changed = Math.abs(prevSize.w - w) > 2 || Math.abs(prevSize.h - h) > 2;
      if (changed) {
        lastSizeRef.current = { w, h };
        if (flowReady && nodesInitialized) {
          if (rafId !== null) window.cancelAnimationFrame(rafId);
          rafId = window.requestAnimationFrame(() => recenter(0));
        }
      }
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [flowReady, nodesInitialized, recenter]);

  // Fit reliably once React Flow finishes initializing and measuring all 7 agent nodes.
  useEffect(() => {
    if (!flowReady || !nodesInitialized || hasFittedRef.current) return;
    const rafId = window.requestAnimationFrame(() => {
      hasFittedRef.current = true;
      recenter(0);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [flowReady, nodesInitialized, recenter]);

  const nodes = useMemo<CustomAgentNode[]>(() => {
    return AGENT_DEFINITIONS.map((agent) => ({
      id: agent.id,
      type: "agentNode",
      position: STABLE_POSITIONS[agent.id],
      selected: selectedAgent === agent.id,
      data: {
        agentId: agent.id,
        label: agent.shortName,
        role: agent.shortRole,
        status: agentStatuses[agent.id] ?? "PENDING",
        durationMs: durationsMs?.[agent.id] ?? null,
        metric: metrics?.[agent.id] ?? null,
      },
    }));
  }, [agentStatuses, selectedAgent, durationsMs, metrics]);

  const edges = useMemo<Edge[]>(() => {
    const isCompleted = (id: AgentId) => agentStatuses[id] === "COMPLETED";
    const isRunning = (id: AgentId) => agentStatuses[id] === "RUNNING";
    const isRevising = (id: AgentId) => agentStatuses[id] === "REVISION_REQUIRED";

    const edgeOpacity = (source: AgentId, target: AgentId): number => {
      if (!hoveredNode) return 1;
      return hoveredNode === source || hoveredNode === target ? 1 : 0.35;
    };

    const flowEdge = (
      id: string,
      source: AgentId,
      target: AgentId,
      label?: string
    ): Edge => {
      const active = isRunning(target);
      const done = isCompleted(source) && (isCompleted(target) || active);
      const strokeColor = active
        ? "#D9F23A"
        : done
          ? "var(--rg-status-completed-text)"
          : "var(--rg-border-strong)";

      return {
        id,
        source,
        target,
        type: "labeledFlow",
        label,
        className: active ? "rg-edge-running" : undefined,
        style: {
          stroke: strokeColor,
          strokeWidth: active ? 2.2 : done ? 1.7 : 1.3,
          opacity: edgeOpacity(source, target),
          transition: "opacity 150ms ease, stroke 200ms ease",
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 13,
          height: 13,
          color: active ? "#D9F23A" : done ? "#0F766E" : "#8E9995",
        },
      };
    };

    const list: Edge[] = [
      flowEdge("e-rl-lit", "research_lead", "literature", "parallel"),
      flowEdge("e-rl-data", "research_lead", "data", "parallel"),
      flowEdge("e-lit-hyp", "literature", "hypothesis"),
      flowEdge("e-data-hyp", "data", "hypothesis"),
      flowEdge("e-hyp-exp", "hypothesis", "experiment"),
      flowEdge("e-exp-critic", "experiment", "critic"),
      flowEdge("e-critic-rep", "critic", "report"),
    ];

    const expRevActive =
      isRevising("experiment") || (revisionCount > 0 && isRunning("experiment"));
    const hypRevActive =
      isRevising("hypothesis") || (revisionCount > 0 && isRunning("hypothesis"));
    const dataRecoveryActive =
      agentStatuses.data === "RECOVERING" ||
      agentStatuses.experiment === "DIAGNOSING" ||
      agentStatuses.experiment === "RECOVERING";
    const expLabel =
      revisionCount > 0 ? `rev ${revisionCount}/${maxRevisions}` : "revise exp";

    // Left-side recovery arc: Experiment -> Data (activated on recoverable data errors)
    if (dataRecoveryActive || agentStatuses.experiment === "FAILED") {
      list.push({
        id: "e-exp-recover-data",
        source: "experiment",
        sourceHandle: "recovery-out",
        target: "data",
        targetHandle: "recovery-in",
        type: "revisionLoop",
        label: dataRecoveryActive ? "recover data" : "data check",
        data: { arcOffset: -64 },
        className: dataRecoveryActive ? "rg-edge-running" : undefined,
        style: {
          stroke: "#D97706",
          strokeWidth: dataRecoveryActive ? 2 : 1.25,
          strokeDasharray: "4 4",
          opacity: dataRecoveryActive ? 0.95 : 0.6,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 12,
          height: 12,
          color: "#D97706",
        },
      });
    }

    // Inner arc: Critic -> Experiment (+56px right)
    list.push({
      id: "e-critic-rev-exp",
      source: "critic",
      sourceHandle: "revision-out",
      target: "experiment",
      targetHandle: "revision-in",
      type: "revisionLoop",
      label: expLabel,
      data: { arcOffset: 56 },
      className: expRevActive ? "rg-edge-running" : undefined,
      style: {
        stroke: "var(--rg-status-warning-text)",
        strokeWidth: expRevActive ? 2 : 1.45,
        strokeDasharray: "5 5",
        opacity:
          hoveredNode && hoveredNode !== "critic" && hoveredNode !== "experiment"
            ? 0.25
            : 0.9,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 13,
        height: 13,
        color: "#A16207",
      },
    });

    // Outer arc: Critic -> Hypothesis (+132px right, completely clear of inner arc)
    list.push({
      id: "e-critic-rev-hyp",
      source: "critic",
      sourceHandle: "revision-out",
      target: "hypothesis",
      targetHandle: "revision-in",
      type: "revisionLoop",
      label: "revise hyp",
      data: { arcOffset: 132 },
      className: hypRevActive ? "rg-edge-running" : undefined,
      style: {
        stroke: "var(--rg-status-warning-text)",
        strokeWidth: hypRevActive ? 2 : 1.25,
        strokeDasharray: "4 5",
        opacity:
          hoveredNode && hoveredNode !== "critic" && hoveredNode !== "hypothesis"
            ? 0.22
            : 0.72,
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 12,
        height: 12,
        color: "#A16207",
      },
    });

    return list;
  }, [agentStatuses, revisionCount, maxRevisions, hoveredNode]);

  async function toggleFullscreen() {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen denial
    }
  }

  return (
    <div
      ref={containerRef}
      className="relative h-[540px] w-full overflow-hidden rounded-[6px] border border-[var(--rg-border)] bg-[var(--rg-bg)] sm:h-[620px]"
      role="region"
      aria-label="Live agent collaboration workflow graph"
    >
      {/* Minimal Top-Right Floating Toolbar */}
      <div className="absolute right-3 top-3 z-20 flex items-center gap-0.5 rounded-[6px] border border-[var(--rg-border)] bg-[var(--rg-surface)] p-1">
        <button
          type="button"
          onClick={() => void zoomIn({ duration: 150 })}
          title="Zoom in"
          aria-label="Zoom in"
          className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--rg-muted)] hover:bg-[var(--rg-elevated)] hover:text-[var(--rg-text)]"
        >
          <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => void zoomOut({ duration: 150 })}
          title="Zoom out"
          aria-label="Zoom out"
          className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--rg-muted)] hover:bg-[var(--rg-elevated)] hover:text-[var(--rg-text)]"
        >
          <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => recenter(200)}
          title="Fit to viewport"
          aria-label="Fit to viewport"
          className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--rg-muted)] hover:bg-[var(--rg-elevated)] hover:text-[var(--rg-text)]"
        >
          <Scan className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => recenter(200)}
          title="Reset layout"
          aria-label="Reset layout"
          className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--rg-muted)] hover:bg-[var(--rg-elevated)] hover:text-[var(--rg-text)]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          title={isFullscreen ? "Exit fullscreen" : "Expand"}
          aria-label={isFullscreen ? "Exit fullscreen" : "Expand graph"}
          className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--rg-muted)] hover:bg-[var(--rg-elevated)] hover:text-[var(--rg-text)]"
        >
          {isFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
        <span className="mx-0.5 h-4 w-px bg-[var(--rg-border)]" aria-hidden="true" />
        <button
          type="button"
          onClick={() => setLegendOpen((p) => !p)}
          title="Legend"
          aria-label="Toggle graph legend"
          aria-expanded={legendOpen}
          className="inline-flex h-7 items-center gap-1 rounded-[4px] px-2 font-mono text-[10px] text-[var(--rg-muted)] hover:bg-[var(--rg-elevated)] hover:text-[var(--rg-text)]"
        >
          <Info className="h-3 w-3" aria-hidden="true" />
          Legend
        </button>
      </div>

      {/* Collapsible Legend */}
      {legendOpen ? (
        <div className="absolute left-3 top-3 z-20 w-52 space-y-2 rounded-[6px] border border-[var(--rg-border)] bg-[var(--rg-surface)] p-3 text-[11px] text-[var(--rg-muted)]">
          <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--rg-text)]">
            Legend
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="h-[2px] w-4 bg-[var(--rg-status-completed-text)]" />
              <span>Completed path</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-0 w-4 border-t-2 border-dashed border-[#D9F23A]" />
              <span>Running edge</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-0 w-4 border-t-2 border-dashed border-[var(--rg-status-warning-text)]" />
              <span>Revision loop (max {maxRevisions})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-1 bg-[var(--rg-text)]" />
              <span>Completed node</span>
            </div>
          </div>
        </div>
      ) : null}

      {hasSize ? (
        <ReactFlow
          style={{ width: "100%", height: "100%" }}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          fitViewOptions={{ padding: 0.18, maxZoom: 1.05 }}
          onInit={() => setFlowReady(true)}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable
          minZoom={0.4}
          maxZoom={1.5}
          onNodeClick={(_, node) => onSelectAgent(node.id as AgentId)}
          onNodeMouseEnter={(_, node) => setHoveredNode(node.id as AgentId)}
          onNodeMouseLeave={() => setHoveredNode(null)}
        >
          <Background
            variant={BackgroundVariant.Dots}
            color="var(--rg-graph-grid)"
            gap={20}
            size={1}
          />
        </ReactFlow>
      ) : null}
    </div>
  );
}

export function AgentCollaborationGraph(props: AgentCollaborationGraphProps) {
  return (
    <ReactFlowProvider>
      <GraphCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
