import { cn } from "@/lib/utils";
import type { AgentStatus, SessionStatus } from "@/types/research";

type StatusValue = AgentStatus | SessionStatus | "FOUNDATION";

const STATUS_STYLES: Record<StatusValue, string> = {
  PENDING: "bg-slate-100 text-slate-600 border-slate-200",
  CREATED: "bg-slate-100 text-slate-600 border-slate-200",
  RUNNING: "bg-blue-50 text-blue-700 border-blue-200",
  COMPLETED: "bg-green-50 text-green-700 border-green-200",
  COMPLETED_WITH_LIMITATIONS: "bg-amber-50 text-amber-700 border-amber-200",
  REVISION_REQUIRED: "bg-amber-50 text-amber-700 border-amber-200",
  INSUFFICIENT_DATA: "bg-amber-50 text-amber-700 border-amber-200",
  FAILED: "bg-red-50 text-red-700 border-red-200",
  SKIPPED: "bg-white text-slate-500 border-slate-300",
  FOUNDATION: "bg-indigo-50 text-indigo-700 border-indigo-200",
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
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide",
        STATUS_STYLES[status],
        className
      )}
    >
      {label ?? status.replaceAll("_", " ")}
    </span>
  );
}
