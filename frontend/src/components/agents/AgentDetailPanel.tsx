import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { AgentDefinition, AgentStatus } from "@/types/research";

export function AgentDetailPanel({
  agent,
  status = "PENDING",
}: {
  agent: AgentDefinition;
  status?: AgentStatus;
}) {
  return (
    <Card className="flex h-full flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900">
            {agent.name}
          </h3>
          <p className="text-xs text-slate-500">{agent.role}</p>
        </div>
        <StatusBadge status={status} />
      </div>

      <p className="text-sm leading-relaxed text-slate-600">
        {agent.description}
      </p>

      <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs">
        <div>
          <span className="block text-slate-400">Canonical ID</span>
          <span className="font-mono font-medium text-slate-800">
            {agent.id}
          </span>
        </div>
        <div>
          <span className="block text-slate-400">Accountable Owner</span>
          <span className="font-medium text-slate-800">{agent.owner}</span>
        </div>
      </div>

      <div>
        <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Inputs
        </h4>
        <ul className="space-y-1 text-sm text-slate-600">
          {agent.inputs.map((item) => (
            <li key={item} className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
              {item}
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Outputs
        </h4>
        <ul className="space-y-1 text-sm text-slate-600">
          {agent.outputs.map((item) => (
            <li key={item} className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
              {item}
            </li>
          ))}
        </ul>
      </div>

      <p className="mt-auto rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
        Execution is not connected in Phase 1. Status stays{" "}
        <span className="font-mono font-medium text-slate-700">PENDING</span>{" "}
        until LangGraph and SSE integration are implemented.
      </p>
    </Card>
  );
}
