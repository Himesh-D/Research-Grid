import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import type { AgentStatus, SessionStatus } from "@/types/research";

type StatusValue = AgentStatus | SessionStatus | "FOUNDATION";

const STATUS_STYLE_MAP: Record<StatusValue, CSSProperties> = {
  PENDING: {
    backgroundColor: "var(--rg-status-pending-bg)",
    color: "var(--rg-status-pending-text)",
    borderColor: "var(--rg-status-pending-border)",
  },
  CREATED: {
    backgroundColor: "var(--rg-status-pending-bg)",
    color: "var(--rg-status-pending-text)",
    borderColor: "var(--rg-status-pending-border)",
  },
  RUNNING: {
    backgroundColor: "var(--rg-status-running-bg)",
    color: "var(--rg-status-running-text)",
    borderColor: "var(--rg-status-running-border)",
  },
  QUEUED: {
    backgroundColor: "var(--rg-status-running-bg)",
    color: "var(--rg-status-running-text)",
    borderColor: "var(--rg-status-running-border)",
  },
  DIAGNOSING: {
    backgroundColor: "var(--rg-status-warning-bg)",
    color: "var(--rg-status-warning-text)",
    borderColor: "var(--rg-status-warning-border)",
  },
  RECOVERING: {
    backgroundColor: "var(--rg-status-warning-bg)",
    color: "var(--rg-status-warning-text)",
    borderColor: "var(--rg-status-warning-border)",
  },
  RETRYING: {
    backgroundColor: "var(--rg-status-running-bg)",
    color: "var(--rg-status-running-text)",
    borderColor: "var(--rg-status-running-border)",
  },
  WAITING_FOR_USER: {
    backgroundColor: "var(--rg-status-warning-bg)",
    color: "var(--rg-status-warning-text)",
    borderColor: "var(--rg-status-warning-border)",
  },
  INTERRUPTED: {
    backgroundColor: "var(--rg-status-failed-bg)",
    color: "var(--rg-status-failed-text)",
    borderColor: "var(--rg-status-failed-border)",
  },
  COMPLETED: {
    backgroundColor: "var(--rg-status-completed-bg)",
    color: "var(--rg-status-completed-text)",
    borderColor: "var(--rg-status-completed-border)",
  },
  COMPLETED_WITH_LIMITATIONS: {
    backgroundColor: "var(--rg-status-warning-bg)",
    color: "var(--rg-status-warning-text)",
    borderColor: "var(--rg-status-warning-border)",
  },
  REVISION_REQUIRED: {
    backgroundColor: "var(--rg-status-warning-bg)",
    color: "var(--rg-status-warning-text)",
    borderColor: "var(--rg-status-warning-border)",
  },
  INSUFFICIENT_DATA: {
    backgroundColor: "var(--rg-status-warning-bg)",
    color: "var(--rg-status-warning-text)",
    borderColor: "var(--rg-status-warning-border)",
  },
  FAILED: {
    backgroundColor: "var(--rg-status-failed-bg)",
    color: "var(--rg-status-failed-text)",
    borderColor: "var(--rg-status-failed-border)",
  },
  SKIPPED: {
    backgroundColor: "transparent",
    color: "var(--rg-text-secondary)",
    borderColor: "var(--rg-border-strong)",
  },
  FOUNDATION: {
    backgroundColor: "var(--rg-status-foundation-bg)",
    color: "var(--rg-status-foundation-text)",
    borderColor: "var(--rg-status-foundation-border)",
  },
};

const STATUS_DOT_MAP: Record<StatusValue, string> = {
  PENDING: "var(--rg-status-pending-text)",
  CREATED: "var(--rg-status-pending-text)",
  RUNNING: "var(--rg-status-running-text)",
  QUEUED: "var(--rg-status-running-text)",
  DIAGNOSING: "var(--rg-status-warning-text)",
  RECOVERING: "var(--rg-status-warning-text)",
  RETRYING: "var(--rg-status-running-text)",
  WAITING_FOR_USER: "var(--rg-status-warning-text)",
  INTERRUPTED: "var(--rg-status-failed-text)",
  COMPLETED: "var(--rg-status-completed-text)",
  COMPLETED_WITH_LIMITATIONS: "var(--rg-status-warning-text)",
  REVISION_REQUIRED: "var(--rg-status-warning-text)",
  INSUFFICIENT_DATA: "var(--rg-status-warning-text)",
  FAILED: "var(--rg-status-failed-text)",
  SKIPPED: "var(--rg-text-tertiary)",
  FOUNDATION: "var(--rg-accent)",
};

const DEFAULT_LABELS: Partial<Record<StatusValue, string>> = {
  REVISION_REQUIRED: "Requires Review",
};

export function StatusBadge({
  status,
  label,
  className,
}: {
  status: StatusValue;
  label?: string;
  className?: string;
}) {
  return (
    <span
      style={STATUS_STYLE_MAP[status]}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10.5px] font-medium tracking-wide",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: STATUS_DOT_MAP[status] }}
      />
      {label ?? DEFAULT_LABELS[status] ?? status.replaceAll("_", " ")}
    </span>
  );
}
