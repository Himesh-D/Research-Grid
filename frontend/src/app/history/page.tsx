"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  FileText,
  History,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { SelectDropdown } from "@/components/ui/SelectDropdown";
import {
  ApiClientError,
  deleteResearchSession,
  listResearchSessions,
} from "@/lib/api";
import { loadUiState, reportHref, saveUiState, workspaceHref } from "@/lib/workspaceNav";
import type { SessionStatus, SessionSummary } from "@/types/research";

const STATUS_OPTIONS: Array<SessionStatus | "ALL"> = [
  "ALL",
  "COMPLETED",
  "COMPLETED_WITH_LIMITATIONS",
  "RUNNING",
  "DIAGNOSING",
  "RECOVERING",
  "RETRYING",
  "WAITING_FOR_USER",
  "INTERRUPTED",
  "FAILED",
  "INSUFFICIENT_DATA",
  "CREATED",
];

function StatusPill({ status }: { status: SessionStatus }) {
  const s =
    status === "COMPLETED"
      ? {
          bg: "var(--rg-status-completed-bg)",
          border: "var(--rg-status-completed-border)",
          text: "var(--rg-status-completed-text)",
          label: "Completed",
        }
      : status === "COMPLETED_WITH_LIMITATIONS"
        ? {
            bg: "var(--rg-status-warning-bg)",
            border: "var(--rg-status-warning-border)",
            text: "var(--rg-status-warning-text)",
            label: "Limitations",
          }
        : status === "DIAGNOSING" ||
            status === "RECOVERING" ||
            status === "RETRYING" ||
            status === "WAITING_FOR_USER"
          ? {
              bg: "var(--rg-status-warning-bg)",
              border: "var(--rg-status-warning-border)",
              text: "var(--rg-status-warning-text)",
              label:
                status === "WAITING_FOR_USER"
                  ? "Needs Input"
                  : status.charAt(0) + status.slice(1).toLowerCase(),
            }
          : status === "RUNNING" || status === "PENDING" || status === "QUEUED"
            ? {
                bg: "var(--rg-status-running-bg)",
                border: "var(--rg-status-running-border)",
                text: "var(--rg-status-running-text)",
                label:
                  status === "RUNNING"
                    ? "Running"
                    : status === "QUEUED"
                      ? "Queued"
                      : "Pending",
              }
            : status === "FAILED" ||
                status === "INSUFFICIENT_DATA" ||
                status === "INTERRUPTED"
              ? {
                  bg: "var(--rg-status-failed-bg)",
                  border: "var(--rg-status-failed-border)",
                  text: "var(--rg-status-failed-text)",
                  label:
                    status === "INSUFFICIENT_DATA"
                      ? "Insufficient"
                      : status === "INTERRUPTED"
                        ? "Interrupted"
                        : "Failed",
                }
              : {
                  bg: "var(--rg-status-foundation-bg)",
                  border: "var(--rg-status-foundation-border)",
                  text: "var(--rg-status-foundation-text)",
                  label: "Ready",
                };

  return (
    <span
      className="inline-flex shrink-0 items-center rounded-[6px] border px-2 py-0.5 font-mono text-[10.5px] font-medium"
      style={{ backgroundColor: s.bg, borderColor: s.border, color: s.text }}
    >
      {s.label}
    </span>
  );
}

export default function HistoryPage() {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<SessionStatus | "ALL">("ALL");
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listResearchSessions({
        limit: 100,
        status: statusFilter === "ALL" ? undefined : statusFilter,
      });
      setSessions(res.items);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not load sessions from the backend API."
      );
      setSessions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setQuery(loadUiState<string>("history:query", ""));
    setStatusFilter(loadUiState<SessionStatus | "ALL">("history:status", "ALL"));
  }, []);

  useEffect(() => {
    saveUiState("history:query", query);
  }, [query]);

  useEffect(() => {
    saveUiState("history:status", statusFilter);
  }, [statusFilter]);

  useEffect(() => {
    void loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const handleDelete = async (session: SessionSummary) => {
    const confirmed = window.confirm(
      `Delete research session?\n\n"${session.research_question}"\n\nThis removes the persisted SQLite record and its child records.`
    );
    if (!confirmed) return;
    try {
      await deleteResearchSession(session.session_id);
      await loadSessions();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not delete the selected session."
      );
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.research_question.toLowerCase().includes(q) ||
        (s.domain ?? "").toLowerCase().includes(q) ||
        s.status.toLowerCase().includes(q) ||
        s.session_id.toLowerCase().includes(q)
    );
  }, [query, sessions]);

  return (
    <div className="rg-stagger space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rg-border)] pb-4">
        <div className="flex items-baseline gap-2.5">
          <h1 className="rg-page-title text-[var(--rg-text)]">
            History
          </h1>
          <span className="font-mono text-xs tabular-nums text-[var(--rg-muted)]">
            {filtered.length}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadSessions()}
            aria-label="Refresh history"
            className="rg-btn-secondary inline-flex h-8 w-8 items-center justify-center"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <Link
            href="/reports"
            scroll={true}
            className="rg-btn-secondary inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium transition-colors"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Reports
          </Link>
          <Link
            href="/new"
            className="rg-btn-primary inline-flex h-8 items-center gap-1.5 px-3.5 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Research
          </Link>
        </div>
      </header>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--rg-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search research history"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by question, domain, status, or ID…"
            className="h-9 w-full rounded-[6px] border border-[var(--rg-border)] bg-[var(--rg-surface)] pl-8 pr-3 text-xs text-[var(--rg-text)] placeholder:text-[var(--rg-muted)] focus:border-[var(--rg-accent)] focus:outline-none"
          />
        </div>
        <SelectDropdown<SessionStatus | "ALL">
          ariaLabel="Filter by status"
          size="md"
          align="right"
          value={statusFilter}
          onChange={setStatusFilter}
          className="min-w-[168px]"
          options={STATUS_OPTIONS.map((opt) => ({
            value: opt,
            label:
              opt === "ALL"
                ? "All statuses"
                : opt.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()),
          }))}
        />
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-[6px] border px-3 py-2 text-xs"
          style={{
            backgroundColor: "var(--rg-status-failed-bg)",
            borderColor: "var(--rg-status-failed-border)",
            color: "var(--rg-status-failed-text)",
          }}
        >
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-14 animate-pulse rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-surface)]"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={History}
          title={sessions.length === 0 ? "No persisted sessions" : "No matching sessions"}
          description={
            sessions.length === 0
              ? "Start a research study to persist sessions, experiments, and reports."
              : "Adjust your search query or status filter."
          }
          action={
            <Link href="/new" className="rg-btn-secondary inline-flex h-8 items-center px-3 text-xs font-medium">
              New Research
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-surface)]">
          {/* Desktop Structured Table Header */}
          <div className="hidden grid-cols-12 items-center border-b border-[var(--rg-border)] bg-[var(--rg-elevated)] px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--rg-muted)] md:grid">
            <div className="col-span-5">Question</div>
            <div className="col-span-2">Status</div>
            <div className="col-span-1">Rev</div>
            <div className="col-span-2">Created</div>
            <div className="col-span-2 text-right">Actions</div>
          </div>

          <div className="divide-y divide-[var(--rg-border)]">
            {filtered.map((session) => (
              <div
                key={session.session_id}
                className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-[var(--rg-elevated)]/40 md:grid md:grid-cols-12 md:items-center md:gap-3"
              >
                <div className="min-w-0 md:col-span-5">
                  <Link
                    href={workspaceHref(session.session_id)}
                    className="block truncate text-[13px] font-medium text-[var(--rg-text)] hover:text-[var(--rg-accent)]"
                  >
                    {session.research_question}
                  </Link>
                  <span className="font-mono text-[10.5px] text-[var(--rg-muted)]">
                    {session.domain ?? "Unspecified"}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 md:contents">
                  <div className="flex items-center gap-2 md:col-span-2">
                    <StatusPill status={session.status} />
                  </div>
                  <div className="hidden font-mono text-xs tabular-nums text-[var(--rg-muted)] md:col-span-1 md:block">
                    {session.revision_count}/{session.max_revisions}
                  </div>
                  <div className="font-mono text-[11px] tabular-nums text-[var(--rg-muted)] md:col-span-2">
                    {new Date(session.created_at).toLocaleDateString()}
                  </div>
                  <div className="flex items-center justify-end gap-1 md:col-span-2">
                    <Link
                      href={workspaceHref(session.session_id)}
                      title="Open Workspace"
                      aria-label={`Open workspace for ${session.session_id}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--rg-muted)] hover:bg-[var(--rg-elevated)] hover:text-[var(--rg-text)]"
                    >
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link
                      href={reportHref(session.session_id)}
                      title="View Report"
                      aria-label={`View report for ${session.session_id}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--rg-muted)] hover:bg-[var(--rg-elevated)] hover:text-[var(--rg-text)]"
                    >
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleDelete(session)}
                      title="Delete session"
                      aria-label={`Delete session ${session.session_id}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--rg-muted)] hover:bg-[var(--rg-status-failed-bg)] hover:text-[var(--rg-status-failed-text)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
