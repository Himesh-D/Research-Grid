"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Compass,
  History,
  Home,
  LayoutGrid,
  Search,
  Settings,
  X,
} from "lucide-react";
import { listResearchSessions } from "@/lib/api";
import type { SessionSummary } from "@/types/research";

interface CommandItem {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  href: string;
  icon: typeof Home;
}

const STATIC_COMMANDS: CommandItem[] = [
  { id: "nav-dashboard", group: "Navigate", label: "Command Center", subtitle: "Overview, charts & research team", href: "/dashboard", icon: Home },
  { id: "nav-new", group: "Actions", label: "Start New Research", subtitle: "Configure question & upload CSV", href: "/new", icon: Compass },
  { id: "nav-workspace", group: "Navigate", label: "Research Workspace", subtitle: "Agent graph, stats & logs", href: "/workspace", icon: LayoutGrid },
  { id: "nav-history", group: "Navigate", label: "Research History", subtitle: "Browse persisted SQLite sessions", href: "/history", icon: History },
  { id: "nav-settings", group: "Navigate", label: "Settings", subtitle: "Theme, providers & system health", href: "/settings", icon: Settings },
];

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 20);
    listResearchSessions({ limit: 8 })
      .then((res) => setSessions(res.items))
      .catch(() => setSessions([]));
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const sessionItems: CommandItem[] = sessions.map((s) => ({
      id: `session-${s.session_id}`,
      group: "Recent Sessions",
      label: s.research_question,
      subtitle: `${s.status}${s.domain ? ` · ${s.domain}` : ""}`,
      href: `/workspace?sessionId=${encodeURIComponent(s.session_id)}`,
      icon: LayoutGrid,
    }));
    const all = [...STATIC_COMMANDS, ...sessionItems];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.subtitle ?? "").toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [query, sessions]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const runItem = (item: CommandItem) => {
    onClose();
    router.push(item.href);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[12vh]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-surface)] shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--rg-border)] px-3.5 py-2.5">
          <Search className="h-4 w-4 text-[var(--rg-text-secondary)]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                onClose();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((prev) =>
                  items.length ? (prev - 1 + items.length) % items.length : 0
                );
              } else if (e.key === "Enter" && items[activeIndex]) {
                e.preventDefault();
                runItem(items[activeIndex]);
              }
            }}
            placeholder="Jump to page, start research, or open a session..."
            className="w-full bg-transparent text-sm text-[var(--rg-text-primary)] placeholder:text-[var(--rg-text-tertiary)] focus:outline-none"
          />
          <button
            type="button"
            aria-label="Close command palette"
            onClick={onClose}
            className="rounded p-1 text-[var(--rg-text-secondary)] hover:bg-[var(--rg-surface-subtle)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-72 overflow-auto p-1.5">
          {items.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-[var(--rg-text-secondary)]">
              No matching commands or sessions.
            </p>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => runItem(item)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors"
                  style={{
                    backgroundColor: active ? "var(--rg-accent-soft)" : "transparent",
                  }}
                >
                  <Icon
                    className="h-4 w-4 shrink-0 text-[var(--rg-accent)]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-[var(--rg-text-primary)]">
                      {item.label}
                    </div>
                    {item.subtitle ? (
                      <div className="truncate text-[11px] text-[var(--rg-text-secondary)]">
                        {item.subtitle}
                      </div>
                    ) : null}
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-[var(--rg-text-tertiary)]">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
