"use client";

import { useState } from "react";
import {
  FileSearch,
  Database,
  Lightbulb,
  FlaskConical,
  ShieldAlert,
  FileText,
  Clock,
  AlertTriangle,
} from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { AgentGraph } from "@/components/agents/AgentGraph";
import { AgentDetailPanel } from "@/components/agents/AgentDetailPanel";
import { AGENT_MAP } from "@/lib/agents";
import { cn } from "@/lib/utils";
import type { AgentId } from "@/types/research";

type WorkspaceTab =
  | "overview"
  | "literature"
  | "dataset"
  | "hypotheses"
  | "experiments"
  | "critic"
  | "report";

const TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "literature", label: "Literature" },
  { id: "dataset", label: "Dataset" },
  { id: "hypotheses", label: "Hypotheses" },
  { id: "experiments", label: "Experiments" },
  { id: "critic", label: "Critic Review" },
  { id: "report", label: "Final Report" },
];

export default function WorkspacePage() {
  const [selectedAgentId, setSelectedAgentId] = useState<AgentId>("research_lead");
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const selectedAgent = AGENT_MAP[selectedAgentId];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Research Workspace
            </h1>
            <StatusBadge status="PENDING" label="No Active Session" />
          </div>
          <p className="text-sm text-slate-600">
            Interactive seven-agent LangGraph topology with parallel{" "}
            <span className="font-mono text-xs">literature</span> and{" "}
            <span className="font-mono text-xs">data</span> branches and bounded
            Critic revision paths.
          </p>
        </div>
      </div>

      {/* Graph + Detail Panel */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>Click any agent node to inspect its role and contracts.</span>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-slate-500" />
                Forward flow
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 border-t-2 border-dashed border-amber-500" />
                Revision loop
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-green-600" />
                Approved
              </span>
            </div>
          </div>
          <AgentGraph
            selectedAgentId={selectedAgentId}
            onSelectAgent={setSelectedAgentId}
          />
        </div>
        <div>
          <AgentDetailPanel agent={selectedAgent} status="PENDING" />
        </div>
      </div>

      {/* Output Tabs */}
      <Card>
        <div
          role="tablist"
          aria-label="Research output sections"
          className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200 pb-px"
        >
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "whitespace-nowrap border-b-2 px-3.5 py-2 text-sm font-medium transition-colors",
                activeTab === tab.id
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "overview" ? (
          <EmptyState
            icon={Clock}
            title="Execution timeline awaits backend integration"
            description="Once FastAPI, LangGraph, and SSE streaming are connected in Phases 4–5, real-time agent lifecycle events and revision counts will appear here."
          />
        ) : null}

        {activeTab === "literature" ? (
          <EmptyState
            icon={FileSearch}
            title="No literature retrieved yet"
            description="Verified papers, DOI status, abstract-only indicators, and research gaps from the Literature Agent will appear here."
          />
        ) : null}

        {activeTab === "dataset" ? (
          <EmptyState
            icon={Database}
            title="No dataset profile available"
            description="Dataset dimensions, column types, missing-value reports, outliers, and preprocessing logs from the Data Agent will appear here."
          />
        ) : null}

        {activeTab === "hypotheses" ? (
          <EmptyState
            icon={Lightbulb}
            title="No hypotheses formulated yet"
            description="Null (H0) and alternative (H1) hypotheses, variables, confounders, pre-registered alpha, and method rationale will appear here."
          />
        ) : null}

        {activeTab === "experiments" ? (
          <EmptyState
            icon={FlaskConical}
            title="No statistical experiments executed"
            description="Actual Python-computed descriptive stats, correlations, OLS regression metrics, confidence intervals, effect sizes, and Recharts plots will appear here."
          />
        ) : null}

        {activeTab === "critic" ? (
          <EmptyState
            icon={ShieldAlert}
            title="No Critic review available"
            description="Structured methodological critique, assumption checks, causal-claim flags, citation audits, and routing decisions will appear here."
          />
        ) : null}

        {activeTab === "report" ? (
          <EmptyState
            icon={FileText}
            title="No final report generated"
            description="The 16-section scientific report with resolved [SRC_###] verified references, limitations, and Markdown export will appear here."
          />
        ) : null}
      </Card>

      {/* Warnings & Limitations Area */}
      <Card>
        <CardHeader
          title="Warnings & Limitations"
          description="Methodological warnings, data-quality flags, and API notices will be collected here."
        />
        <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-600">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
            aria-hidden="true"
          />
          <span>
            No active session warnings. Synthetic data disclosures, missing
            literature warnings, and Critic revision notes will display here
            during live runs.
          </span>
        </div>
      </Card>
    </div>
  );
}
