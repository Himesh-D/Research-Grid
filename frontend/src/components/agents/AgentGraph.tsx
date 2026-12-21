"use client";

import { useMemo } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MarkerType,
  type Edge,
  type NodeMouseHandler,
} from "@xyflow/react";
import { AGENT_DEFINITIONS } from "@/lib/agents";
import { AgentNode, type CustomAgentNode } from "@/components/agents/AgentNode";
import type { AgentId } from "@/types/research";

const nodeTypes = {
  agentNode: AgentNode,
};

const WORKFLOW_EDGES: Edge[] = [
  {
    id: "e-rl-lit",
    source: "research_lead",
    target: "literature",
    markerEnd: { type: MarkerType.ArrowClosed, color: "#64748B" },
    style: { stroke: "#64748B", strokeWidth: 1.5 },
  },
  {
    id: "e-rl-data",
    source: "research_lead",
    target: "data",
    markerEnd: { type: MarkerType.ArrowClosed, color: "#64748B" },
    style: { stroke: "#64748B", strokeWidth: 1.5 },
  },
  {
    id: "e-lit-hyp",
    source: "literature",
    target: "hypothesis",
    markerEnd: { type: MarkerType.ArrowClosed, color: "#64748B" },
    style: { stroke: "#64748B", strokeWidth: 1.5 },
  },
  {
    id: "e-data-hyp",
    source: "data",
    target: "hypothesis",
    markerEnd: { type: MarkerType.ArrowClosed, color: "#64748B" },
    style: { stroke: "#64748B", strokeWidth: 1.5 },
  },
  {
    id: "e-hyp-exp",
    source: "hypothesis",
    target: "experiment",
    markerEnd: { type: MarkerType.ArrowClosed, color: "#64748B" },
    style: { stroke: "#64748B", strokeWidth: 1.5 },
  },
  {
    id: "e-exp-critic",
    source: "experiment",
    target: "critic",
    markerEnd: { type: MarkerType.ArrowClosed, color: "#64748B" },
    style: { stroke: "#64748B", strokeWidth: 1.5 },
  },
  {
    id: "e-critic-report",
    source: "critic",
    target: "report",
    label: "APPROVED",
    labelStyle: { fontSize: 10, fill: "#15803D", fontWeight: 600 },
    markerEnd: { type: MarkerType.ArrowClosed, color: "#16A34A" },
    style: { stroke: "#16A34A", strokeWidth: 1.75 },
  },
  {
    id: "e-critic-exp-rev",
    source: "critic",
    sourceHandle: "revision-out",
    target: "experiment",
    targetHandle: "revision-in",
    label: "REVISE_EXPERIMENT",
    labelStyle: { fontSize: 9, fill: "#B45309", fontWeight: 500 },
    type: "smoothstep",
    markerEnd: { type: MarkerType.ArrowClosed, color: "#D97706" },
    style: { stroke: "#D97706", strokeWidth: 1.5, strokeDasharray: "5 4" },
  },
  {
    id: "e-critic-hyp-rev",
    source: "critic",
    sourceHandle: "revision-out",
    target: "hypothesis",
    targetHandle: "revision-in",
    label: "REVISE_HYPOTHESIS",
    labelStyle: { fontSize: 9, fill: "#B45309", fontWeight: 500 },
    type: "smoothstep",
    markerEnd: { type: MarkerType.ArrowClosed, color: "#D97706" },
    style: { stroke: "#D97706", strokeWidth: 1.5, strokeDasharray: "5 4" },
  },
];

export function AgentGraph({
  selectedAgentId,
  onSelectAgent,
}: {
  selectedAgentId: AgentId;
  onSelectAgent: (id: AgentId) => void;
}) {
  const nodes: CustomAgentNode[] = useMemo(
    () =>
      AGENT_DEFINITIONS.map((agent) => ({
        id: agent.id,
        type: "agentNode",
        position: agent.position,
        selected: agent.id === selectedAgentId,
        data: {
          agentId: agent.id,
          label: agent.shortName,
          role: agent.role,
          status: "PENDING",
        },
      })),
    [selectedAgentId]
  );

  const handleNodeClick: NodeMouseHandler<CustomAgentNode> = (_, node) => {
    onSelectAgent(node.data.agentId);
  };

  return (
    <div className="h-[520px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
      <ReactFlow
        nodes={nodes}
        edges={WORKFLOW_EDGES}
        nodeTypes={nodeTypes}
        onNodeClick={handleNodeClick}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        nodesDraggable={false}
        nodesConnectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#CBD5E1" gap={18} size={1} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
