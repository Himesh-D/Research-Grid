import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--rg-border-strong)] bg-[var(--rg-surface-subtle)] px-6 py-10 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-[var(--rg-border)] bg-[var(--rg-surface-solid)] text-[var(--rg-text-secondary)]">
        <Icon className="h-5 w-5" strokeWidth={1.65} aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-[var(--rg-text-primary)]">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-[var(--rg-text-secondary)]">
        {description}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
