import { ShieldCheck, Server } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PLANNED_PROVIDERS } from "@/lib/agents";

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Settings
        </h1>
        <p className="text-sm text-slate-600">
          Read-only overview of planned backend LLM provider integrations.
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
          aria-hidden="true"
        />
        <p>
          <strong>Security policy:</strong> API keys are{" "}
          <strong>never</strong> collected, stored, or transmitted through the
          browser. All provider credentials are configured strictly via backend
          environment variables (see{" "}
          <span className="font-mono text-xs">.env.example</span>).
        </p>
      </div>

      <Card>
        <CardHeader
          title="Planned LLM Provider Abstraction"
          description="Provider adapters will be implemented in Phase 2 inside backend/app/services/llm/."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          {PLANNED_PROVIDERS.map((provider) => (
            <div
              key={provider.id}
              className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {provider.name}
                  </h3>
                  <p className="text-xs text-slate-500">{provider.role}</p>
                </div>
                <StatusBadge status="PENDING" label={provider.status} />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                {provider.note}
              </p>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Planned Backend Connection"
          description="Frontend will communicate with FastAPI over REST and SSE once Phase 5 begins."
        />
        <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600">
          <Server className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <span>
            Target base URL:{" "}
            <span className="font-mono font-medium text-slate-800">
              NEXT_PUBLIC_API_BASE_URL
            </span>{" "}
            (not connected in Phase 1).
          </span>
        </div>
      </Card>
    </div>
  );
}
