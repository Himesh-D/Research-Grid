"use client";

import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { AgentAvatar } from "@/components/agents/AgentAvatar";
import { cn } from "@/lib/utils";
import type { AgentId, AgentStatus } from "@/types/research";

export interface AgentNodeData extends Record<string, unknown> {
  agentId: AgentId;
  label: string;
  role: string;
  status: AgentStatus;
  durationMs?: number | null;
  metric?: string | null;
}

export type CustomAgentNode = Node<AgentNodeData, "agentNode">;

const CONCISE_ROLE: Record<AgentId, string> = {
  research_lead: "Scope, objectives & plan",
  literature: "Papers & DOI verification",
  data: "Profiling & data quality",
  hypothesis: "H₀/H₁ & method plan",
  experiment: "Allowlisted Python stats",
  critic: "Audit rigor & revisions",
  report: "16-section report",
};

function statusConfig(status: AgentStatus): {
  bar: string;
  dot: string;
  label: string;
  pillText: string;
  pillBg: string;
  pillBorder: string;
} {
  switch (status) {
    case "RUNNING":
      return {
        bar: "#D9F23A",
        dot: "#D9F23A",
        label: "Running",
        pillText: "var(--rg-text)",
        pillBg: "var(--rg-elevated)",
        pillBorder: "#D9F23A",
      };
    case "DIAGNOSING":
      return {
        bar: "#D97706",
        dot: "#D97706",
        label: "Diagnosing",
        pillText: "var(--rg-status-warning-text)",
        pillBg: "var(--rg-status-warning-bg)",
        pillBorder: "var(--rg-status-warning-border)",
      };
    case "RECOVERING":
      return {
        bar: "#D97706",
        dot: "#D97706",
        label: "Recovering",
        pillText: "var(--rg-status-warning-text)",
        pillBg: "var(--rg-status-warning-bg)",
        pillBorder: "var(--rg-status-warning-border)",
      };
    case "RETRYING":
      return {
        bar: "#0F766E",
        dot: "#0F766E",
        label: "Retrying",
        pillText: "var(--rg-status-running-text)",
        pillBg: "var(--rg-status-running-bg)",
        pillBorder: "var(--rg-status-running-border)",
      };
    case "COMPLETED":
      return {
        bar: "var(--rg-text)",
        dot: "var(--rg-status-completed-text)",
        label: "Completed",
        pillText: "var(--rg-status-completed-text)",
        pillBg: "var(--rg-status-completed-bg)",
        pillBorder: "var(--rg-status-completed-border)",
      };
    case "REVISION_REQUIRED":
      return {
        bar: "#A16207",
        dot: "#A16207",
        label: "Revise",
        pillText: "var(--rg-status-warning-text)",
        pillBg: "var(--rg-status-warning-bg)",
        pillBorder: "var(--rg-status-warning-border)",
      };
    case "FAILED":
      return {
        bar: "#B91C1C",
        dot: "#B91C1C",
        label: "Failed",
        pillText: "var(--rg-status-failed-text)",
        pillBg: "var(--rg-status-failed-bg)",
        pillBorder: "var(--rg-status-failed-border)",
      };
    case "SKIPPED":
      return {
        bar: "var(--rg-muted)",
        dot: "var(--rg-subtle)",
        label: "Skipped",
        pillText: "var(--rg-muted)",
        pillBg: "var(--rg-elevated)",
        pillBorder: "var(--rg-border)",
      };
    case "PENDING":
    default:
      return {
        bar: "var(--rg-border-strong)",
        dot: "var(--rg-subtle)",
        label: "Pending",
        pillText: "var(--rg-muted)",
        pillBg: "var(--rg-elevated)",
        pillBorder: "var(--rg-border)",
      };
  }
}

export function AgentNode({ data, selected }: NodeProps<CustomAgentNode>) {
  const st = statusConfig(data.status);
  const isRunning = data.status === "RUNNING" || data.status === "RETRYING";
  const isRecovering = data.status === "DIAGNOSING" || data.status === "RECOVERING";
  const isMuted = data.status === "PENDING" || data.status === "SKIPPED";
  const roleText = CONCISE_ROLE[data.agentId] ?? data.role;

  const durationLabel =
    typeof data.durationMs === "number" && data.durationMs > 0
      ? data.durationMs >= 1000
        ? `${(data.durationMs / 1000).toFixed(1)}s`
        : `${data.durationMs}ms`
      : null;

  return (
    <div
      className={cn(
        "relative w-[250px] min-w-[236px] max-w-[250px] overflow-hidden rounded-[6px] border bg-[var(--rg-surface)] transition-colors",
        selected ? "ring-[1.5px] ring-[var(--rg-text)]" : "hover:border-[var(--rg-border-strong)]",
        isMuted && "opacity-80",
        isRecovering && "ring-1 ring-amber-500/40"
      )}
      style={{
        borderColor: selected
          ? "var(--rg-text)"
          : isRunning
            ? "#D9F23A"
            : isRecovering
              ? "#D97706"
              : "var(--rg-border)",
        borderLeftWidth: "3px",
        borderLeftColor: st.bar,
      }}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-1.5 !w-1.5 !border-0 !bg-[var(--rg-border-strong)]"
      />
      <Handle
        type="target"
        position={Position.Left}
        id="recovery-in"
        className="!h-1.5 !w-1.5 !border-0 !bg-[#D97706]"
      />
      <Handle
        type="source"
        position={Position.Left}
        id="recovery-out"
        className="!h-1.5 !w-1.5 !border-0 !bg-[#D97706]"
      />
      <Handle
        type="target"
        position={Position.Right}
        id="revision-in"
        className="!h-1.5 !w-1.5 !border-0 !bg-[#A16207]"
      />

      <div className="p-2.5">
        <div className="flex items-start gap-2.5">
          <div className={cn("shrink-0 pt-0.5", isMuted && "opacity-75 grayscale-[20%]")}>
            <AgentAvatar
              agentId={data.agentId}
              size="sm"
              variant="portrait"
              status={data.status}
              animate={isRunning}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[13px] font-semibold leading-tight text-[var(--rg-text)]">
                {data.label}
              </span>
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border px-1.5 py-0.5 font-mono text-[9.5px] font-medium"
                style={{
                  color: st.pillText,
                  backgroundColor: st.pillBg,
                  borderColor: st.pillBorder,
                }}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    isRunning && "animate-pulse"
                  )}
                  style={{ backgroundColor: st.dot }}
                />
                {st.label}
              </span>
            </div>
            <div className="mt-1 truncate text-[11px] leading-snug text-[var(--rg-muted)]">
              {roleText}
            </div>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--rg-border)] pt-1.5 font-mono text-[10px] tabular-nums">
          <span className="truncate text-[var(--rg-muted)]">
            {data.metric ? data.metric : "-"}
          </span>
          {durationLabel ? (
            <span className="shrink-0 text-[var(--rg-text)]">{durationLabel}</span>
          ) : null}
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-1.5 !w-1.5 !border-0 !bg-[var(--rg-border-strong)]"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="revision-out"
        className="!h-1.5 !w-1.5 !border-0 !bg-[#A16207]"
      />
    </div>
  );
}
