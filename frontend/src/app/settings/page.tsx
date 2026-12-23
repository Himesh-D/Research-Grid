"use client";

import { useEffect, useState } from "react";
import { ArrowRight, RefreshCw, ShieldCheck } from "lucide-react";
import { useTheme } from "@/components/theme/ThemeProvider";
import { ACTIVE_PROVIDERS } from "@/lib/agents";
import { checkBackendHealth } from "@/lib/api";
import type { HealthResponse } from "@/types/research";

function stateBadge(rawState: string | undefined): {
  label: string;
  dot: string;
} {
  switch (rawState) {
    case "available":
      return { label: "Available", dot: "var(--rg-status-completed-text)" };
    case "cooling_down":
      return { label: "Cooling down", dot: "var(--rg-status-warning-text)" };
    case "rate_limited":
      return { label: "Rate limited", dot: "var(--rg-status-warning-text)" };
    case "disabled":
      return { label: "Disabled", dot: "var(--rg-subtle)" };
    case "configured_untested":
      return { label: "Configured (untested)", dot: "var(--rg-accent)" };
    case "not_configured":
      return { label: "Not configured", dot: "var(--rg-subtle)" };
    default:
      return { label: "Unknown", dot: "var(--rg-subtle)" };
  }
}

function StatusDotText({
  color,
  label,
}: {
  color: string;
  label: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--rg-text)]">
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: color }}
      />
      {label}
    </span>
  );
}

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runHealthCheck = async () => {
    setChecking(true);
    setError(null);
    try {
      const res = await checkBackendHealth();
      setHealth(res);
    } catch {
      setHealth(null);
      setError("Backend API is unreachable. Start uvicorn on port 8000.");
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    void runHealthCheck();
  }, []);

  return (
    <div className="rg-stagger mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rg-border)] pb-4">
        <h1 className="rg-page-title text-[var(--rg-text)]">Settings</h1>
        <button
          type="button"
          onClick={() => void runHealthCheck()}
          disabled={checking}
          className="rg-btn-secondary inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          {checking ? "Checking…" : "Refresh status"}
        </button>
      </header>

      {/* Appearance */}
      <section className="rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--rg-text)]">Appearance</h2>
            <p className="mt-0.5 text-xs text-[var(--rg-muted)]">
              Archival Lab (Light) or Obsidian Lab (Dark).
            </p>
          </div>
          <div className="inline-flex rounded-[5px] border border-[var(--rg-border)] bg-[var(--rg-elevated)] p-0.5">
            {(["light", "dark"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTheme(mode)}
                className={`rounded-[4px] px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                  theme === mode
                    ? "bg-[var(--rg-surface)] text-[var(--rg-text)]"
                    : "text-[var(--rg-muted)] hover:text-[var(--rg-text)]"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Provider Priority Overview */}
      <section className="overflow-hidden rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rg-border)] px-5 py-3">
          <h2 className="text-sm font-semibold text-[var(--rg-text)]">
            LLM Provider Routing
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--rg-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--rg-accent)]" aria-hidden="true" />
            Server-side credentials only
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--rg-border)] bg-[var(--rg-elevated)] px-5 py-2.5 font-mono text-[11px] text-[var(--rg-text)]">
          <span>Google Gemini (Primary)</span>
          <ArrowRight className="h-3 w-3 text-[var(--rg-muted)]" aria-hidden="true" />
          <span>Groq (Secondary)</span>
          <ArrowRight className="h-3 w-3 text-[var(--rg-muted)]" aria-hidden="true" />
          <span className="text-[var(--rg-muted)]">Ollama (Local Fallback)</span>
        </div>

        <div className="divide-y divide-[var(--rg-border)]">
          {ACTIVE_PROVIDERS.map((provider) => {
            const info = health?.providers?.[provider.id] as
              | {
                  state?: string;
                  model?: string | null;
                  cooldown_remaining_s?: number;
                  total_tokens?: number | null;
                  requests_succeeded?: number;
                  requests_failed?: number;
                  last_success_at?: string | null;
                  cloud_restricted?: boolean;
                }
              | undefined;
            const badge = stateBadge(info?.state);

            return (
              <div
                key={provider.id}
                className="flex flex-wrap items-start justify-between gap-3 px-5 py-4"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-sm font-semibold text-[var(--rg-text)]">
                      {provider.name}
                    </span>
                    <span className="text-xs text-[var(--rg-muted)]">{provider.role}</span>
                  </div>
                  <p className="text-xs text-[var(--rg-muted)]">{provider.note}</p>
                  {info ? (
                    <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 font-mono text-[10.5px] tabular-nums text-[var(--rg-muted)]">
                      <span>model: {info.model ?? "unset"}</span>
                      {typeof info.requests_succeeded === "number" ? (
                        <span>
                          ok/fail: {info.requests_succeeded}/{info.requests_failed ?? 0}
                        </span>
                      ) : null}
                      {typeof info.total_tokens === "number" ? (
                        <span>tokens: {info.total_tokens}</span>
                      ) : null}
                      {typeof info.cooldown_remaining_s === "number" &&
                      info.cooldown_remaining_s > 0 ? (
                        <span className="text-[var(--rg-status-warning-text)]">
                          cooldown: {info.cooldown_remaining_s}s
                        </span>
                      ) : null}
                      {info.cloud_restricted ? (
                        <span className="text-[var(--rg-status-warning-text)]">
                          disabled in production
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                <StatusDotText color={badge.dot} label={badge.label} />
              </div>
            );
          })}
        </div>
      </section>

      {/* Live System Health */}
      <section className="overflow-hidden rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-surface)]">
        <div className="border-b border-[var(--rg-border)] px-5 py-3">
          <h2 className="text-sm font-semibold text-[var(--rg-text)]">System Health</h2>
        </div>
        {error ? (
          <p
            role="alert"
            className="border-b border-[var(--rg-border)] px-5 py-2.5 text-xs"
            style={{
              backgroundColor: "var(--rg-status-failed-bg)",
              color: "var(--rg-status-failed-text)",
            }}
          >
            {error}
          </p>
        ) : null}
        <div className="divide-y divide-[var(--rg-border)]">
          <div className="flex items-center justify-between px-5 py-3 text-xs">
            <span className="text-[var(--rg-muted)]">Backend API (GET /api/v1/health)</span>
            <StatusDotText
              color={
                checking
                  ? "var(--rg-subtle)"
                  : health
                    ? "var(--rg-status-completed-text)"
                    : "var(--rg-status-failed-text)"
              }
              label={checking ? "Checking…" : health ? "Connected" : "Offline"}
            />
          </div>
          <div className="flex items-center justify-between px-5 py-3 text-xs">
            <span className="text-[var(--rg-muted)]">SQLite Database (WAL)</span>
            <StatusDotText
              color={
                checking
                  ? "var(--rg-subtle)"
                  : health?.db_ok
                    ? "var(--rg-status-completed-text)"
                    : "var(--rg-subtle)"
              }
              label={checking ? "Checking…" : health?.db_ok ? "Ready" : "Unknown"}
            />
          </div>
          <div className="flex items-center justify-between px-5 py-3 text-xs">
            <span className="text-[var(--rg-muted)]">Orchestrator &amp; SSE</span>
            <StatusDotText
              color={
                checking
                  ? "var(--rg-subtle)"
                  : health
                    ? "var(--rg-status-completed-text)"
                    : "var(--rg-subtle)"
              }
              label={checking ? "Checking…" : health ? "Available" : "Unknown"}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
