"use client";

import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { cn } from "@/lib/utils";
import type { AgentId, AgentStatus } from "@/types/research";

export interface AgentNodeData extends Record<string, unknown> {
  agentId: AgentId;
  label: string;
  role: string;
  status: AgentStatus;
}

export type CustomAgentNode = Node<AgentNodeData, "agentNode">;

export function AgentNode({ data, selected }: NodeProps<CustomAgentNode>) {
  return (
    <div
      className={cn(
        "w-52 rounded-xl border bg-white px-3.5 py-2.5 transition-colors",
        selected
          ? "border-indigo-600 ring-2 ring-indigo-600/20"
          : "border-slate-200 hover:border-slate-300"
      )}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border-slate-300 !bg-slate-400"
      />
      <Handle
        type="target"
        position={Position.Left}
        id="revision-in"
        className="!h-2 !w-2 !border-amber-400 !bg-amber-500"
      />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[13px] font-semibold text-slate-900">
            {data.label}
          </div>
          <div className="truncate text-[11px] text-slate-500">{data.role}</div>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between">
        <span className="font-mono text-[10px] text-slate-400">
          {data.agentId}
        </span>
        <StatusBadge status={data.status} />
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-slate-300 !bg-slate-400"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="revision-out"
        className="!h-2 !w-2 !border-amber-400 !bg-amber-500"
      />
    </div>
  );
}
