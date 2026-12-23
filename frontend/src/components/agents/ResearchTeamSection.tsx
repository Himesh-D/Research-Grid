"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { AGENT_DEFINITIONS, type ExtendedAgentDefinition } from "@/lib/agents";
import { AgentAvatar } from "@/components/agents/AgentAvatar";
import type { AgentId, AgentStatus } from "@/types/research";

interface ResearchTeamSectionProps {
  statuses?: Partial<Record<AgentId, AgentStatus>>;
  title?: string;
}

export function ResearchTeamSection({
  statuses,
  title = "Research Team",
}: ResearchTeamSectionProps) {
  const [selected, setSelected] = useState<ExtendedAgentDefinition | null>(null);

  return (
    <section
      aria-label={title}
      className="rounded-[10px] border border-[var(--rg-border)] bg-[var(--rg-surface)] p-4 sm:p-5"
    >
      <div className="mb-3.5 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight text-[var(--rg-text)]">
          {title}
        </h2>
        <span className="font-mono text-[11px] tabular-nums text-[var(--rg-muted)]">
          7 agents · max 2 revisions
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {AGENT_DEFINITIONS.map((agent) => {
          const st = statuses?.[agent.id];
          const isSelected = selected?.id === agent.id;
          return (
            <button
              key={agent.id}
              type="button"
              onClick={() => setSelected(isSelected ? null : agent)}
              className="flex items-start gap-2.5 rounded-[8px] border p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)] xl:flex-col xl:gap-2"
              style={{
                borderColor: isSelected ? "var(--rg-accent)" : "var(--rg-border)",
                backgroundColor: isSelected ? "var(--rg-accent-soft)" : "var(--rg-bg)",
              }}
            >
              <AgentAvatar
                agentId={agent.id}
                size="sm"
                variant="portrait"
                status={st}
                showStatusDot={Boolean(st)}
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-semibold text-[var(--rg-text)]">
                  {agent.shortName}
                </div>
                <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[var(--rg-muted)]">
                  {agent.shortRole}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {selected ? (
        <div className="mt-3 flex items-start gap-3 rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-elevated)] p-3.5">
          <AgentAvatar agentId={selected.id} size="sm" variant="portrait" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[13px] font-semibold text-[var(--rg-text)]">
                  {selected.name}
                  <span className="ml-2 font-mono text-[11px] font-normal text-[var(--rg-muted)]">
                    {selected.role}
                  </span>
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close agent details"
                onClick={() => setSelected(null)}
                className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] text-[var(--rg-muted)] hover:bg-[var(--rg-surface)] hover:text-[var(--rg-text)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-[var(--rg-muted)]">
              {selected.description}
            </p>
            <div className="flex flex-wrap gap-x-5 gap-y-1 pt-1 font-mono text-[11px] text-[var(--rg-muted)]">
              <span>
                <strong className="text-[var(--rg-text)]">In:</strong> {selected.inputs.join(", ")}
              </span>
              <span>
                <strong className="text-[var(--rg-text)]">Out:</strong> {selected.outputs.join(", ")}
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
