import Link from "next/link";
import {
  PlusCircle,
  Network,
  History,
  FileText,
  Users,
  ArrowRight,
  Info,
} from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { AGENT_DEFINITIONS } from "@/lib/agents";

const WORKFLOW_STEPS = [
  "Research Lead validates the question and produces a structured plan.",
  "Literature and Data agents execute in parallel to gather verified evidence and profile the dataset.",
  "Hypothesis Agent formulates testable H0/H1 hypotheses, confounders, and pre-registered alpha.",
  "Experiment Agent executes allowlisted Python statistics (pandas, NumPy, SciPy, statsmodels).",
  "Critic Agent audits assumptions, alignment, and causal language with up to 2 bounded revisions.",
  "Report Agent synthesizes a 16-section Markdown report with resolved verified citations.",
];

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Research Grid
            </h1>
            <StatusBadge status="FOUNDATION" label="Phase 1 Foundation" />
          </div>
          <p className="text-sm text-slate-600">
            Seven-agent scientific research automation platform built around
            LangGraph, deterministic Python statistics, and verified literature.
          </p>
        </div>
        <Link
          href="/new"
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
        >
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
          New Research
        </Link>
      </div>

      {/* Foundation Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-sm text-indigo-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
        <p>
          You are viewing the <strong>Phase 1 UI foundation</strong>. Counts
          below reflect real workspace state—no simulated runs, fake citations,
          or fabricated statistical results are displayed.
        </p>
      </div>

      {/* Truthful Overview Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Research Sessions</span>
            <History className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900">0</div>
          <p className="mt-1 text-xs text-slate-500">SQLite not connected yet</p>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Runs</span>
            <Network className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900">0</div>
          <p className="mt-1 text-xs text-slate-500">SSE stream pending Phase 5</p>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Generated Reports</span>
            <FileText className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900">0</div>
          <p className="mt-1 text-xs text-slate-500">Markdown export planned</p>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Specialized Agents</span>
            <Users className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-slate-900">7</div>
          <p className="mt-1 text-xs text-slate-500">All statuses: PENDING</p>
        </Card>
      </div>

      {/* Seven-Agent Team Overview */}
      <Card>
        <CardHeader
          title="Seven-Agent Research Team"
          description="Planned LangGraph agent roles, canonical identifiers, and module ownership."
          action={
            <Link
              href="/workspace"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Inspect workflow graph
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {AGENT_DEFINITIONS.map((agent) => (
            <div
              key={agent.id}
              className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/50 p-3.5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {agent.shortName}
                  </h3>
                  <StatusBadge status="PENDING" />
                </div>
                <p className="mt-0.5 text-xs font-medium text-slate-500">
                  {agent.role}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {agent.description}
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2 text-[11px] text-slate-500">
                <span className="font-mono">{agent.id}</span>
                <span>{agent.owner}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Bottom Grid: Recent Research + Workflow Guide */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Recent Research Sessions"
            description="Persisted runs will appear here once FastAPI and SQLite are connected."
          />
          <EmptyState
            icon={History}
            title="No research sessions yet"
            description="Start by exploring the New Research form or inspecting the interactive 7-agent workflow graph."
            action={
              <Link
                href="/new"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Open New Research
              </Link>
            }
          />
        </Card>

        <Card>
          <CardHeader
            title="How the Workflow Works"
            description="Planned execution sequence with parallel branches and bounded critique."
          />
          <ol className="space-y-2.5 text-sm text-slate-600">
            {WORKFLOW_STEPS.map((step, index) => (
              <li key={step} className="flex items-start gap-3">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[11px] font-semibold text-indigo-700">
                  {index + 1}
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}
