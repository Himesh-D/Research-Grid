"use client";

import {
  Suspense,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowUpRight,
  ChevronDown,
  Download,
  FileText,
  Hash,
  List,
  RefreshCw,
} from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { SelectDropdown } from "@/components/ui/SelectDropdown";
import {
  ApiClientError,
  getReportExportUrl,
  getSessionReport,
  listResearchSessions,
} from "@/lib/api";
import { loadUiState, saveUiState, workspaceHref } from "@/lib/workspaceNav";
import { cn } from "@/lib/utils";
import type { SessionReportResponse, SessionSummary } from "@/types/research";

interface TocItem {
  id: string;
  number: string;
  label: string;
  isWarningSection: boolean;
}

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

function parseToc(markdown: string): TocItem[] {
  const items: TocItem[] = [];
  for (const line of markdown.split(/\r?\n/)) {
    const match = line.match(/^##\s+(.+)$/);
    if (!match) continue;
    const raw = match[1].trim();
    const numMatch = raw.match(/^(\d{1,2})\.\s*(.+)$/);
    const number = numMatch ? numMatch[1].padStart(2, "0") : String(items.length + 1).padStart(2, "0");
    const label = numMatch ? numMatch[2].trim() : raw;
    const isWarningSection = /critic|limitation/i.test(label);
    items.push({
      id: slugifyHeading(raw),
      number,
      label,
      isWarningSection,
    });
  }
  return items;
}

/**
 * Recursively transform plain text occurrences of `[SRC_###]` into styled monospace chips.
 */
function renderWithCitations(node: ReactNode): ReactNode {
  if (typeof node === "string") {
    const parts = node.split(/(\[SRC_\d{3,}\])/g);
    if (parts.length === 1) return node;
    return parts.map((part, idx) =>
      /^\[SRC_\d{3,}\]$/.test(part) ? (
        <span key={idx} className="rg-citation-chip">
          {part}
        </span>
      ) : (
        part
      )
    );
  }
  if (Array.isArray(node)) {
    return node.map((child, idx) => <span key={idx}>{renderWithCitations(child)}</span>);
  }
  return node;
}

function extractHeadingText(children: ReactNode): string {
  if (typeof children === "string") return children;
  if (typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map(extractHeadingText).join("");
  return "";
}

function ReportsContent() {
  const searchParams = useSearchParams();
  const initialId = searchParams.get("sessionId");

  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialId);
  const [report, setReport] = useState<SessionReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [reportLoading, setReportLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string>("");
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

  const loadSessions = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listResearchSessions({ limit: 50 });
      setSessions(res.items);
      if (!selectedId && res.items.length > 0) {
        const lastReportId = loadUiState<string | null>("reports:lastSessionId", null);
        const validLast =
          lastReportId && res.items.some((s) => s.session_id === lastReportId)
            ? lastReportId
            : res.items[0].session_id;
        setSelectedId(validLast);
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Could not reach the backend API."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (initialId) setSelectedId(initialId);
  }, [initialId]);

  useEffect(() => {
    if (selectedId) {
      saveUiState("reports:lastSessionId", selectedId);
    }
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId) {
      setReport(null);
      return;
    }
    let active = true;
    setReportLoading(true);
    getSessionReport(selectedId)
      .then((res) => {
        if (active) setReport(res);
      })
      .catch(() => {
        if (active) setReport(null);
      })
      .finally(() => {
        if (active) setReportLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  const tocItems = useMemo<TocItem[]>(
    () => (report?.markdown ? parseToc(report.markdown) : []),
    [report?.markdown]
  );

  // Scroll-synced IntersectionObserver for sticky TOC
  useEffect(() => {
    if (tocItems.length === 0) return;
    setActiveSection(tocItems[0].id);

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target?.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      { rootMargin: "-72px 0px -65% 0px", threshold: [0, 1] }
    );

    const nodes = tocItems
      .map((item) => document.getElementById(item.id))
      .filter((n): n is HTMLElement => Boolean(n));
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, [tocItems]);

  function scrollToSection(id: string) {
    setMobileTocOpen(false);
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <div className="rg-stagger space-y-5">
      {/* Sticky Minimal Report Action Header */}
      <header className="sticky top-[56px] z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rg-border)] bg-[var(--rg-bg)] px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-7 lg:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="rg-page-title text-[var(--rg-text)]">
            Reports
          </h1>
          {report ? (
            <span
              className="inline-flex shrink-0 items-center rounded-[6px] border px-2 py-0.5 font-mono text-[10.5px] font-medium"
              style={
                report.is_limited
                  ? {
                      backgroundColor: "var(--rg-status-warning-bg)",
                      borderColor: "var(--rg-status-warning-border)",
                      color: "var(--rg-status-warning-text)",
                    }
                  : {
                      backgroundColor: "var(--rg-status-completed-bg)",
                      borderColor: "var(--rg-status-completed-border)",
                      color: "var(--rg-status-completed-text)",
                    }
              }
            >
              {report.is_limited ? "LIMITED REPORT" : "APPROVED"} ·{" "}
              {report.citations_used.length} cited
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadSessions()}
            aria-label="Refresh reports"
            title="Refresh reports"
            className="rg-btn-secondary inline-flex h-8 w-8 items-center justify-center"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          {selectedId ? (
            <Link
              href={workspaceHref(selectedId)}
              className="rg-btn-secondary inline-flex h-8 items-center gap-1 px-3 text-xs font-medium"
            >
              Open Workspace
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
          {selectedId && report ? (
            <a
              href={getReportExportUrl(selectedId)}
              className="rg-btn-primary inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export .md
            </a>
          ) : null}
        </div>
      </header>

      {error ? (
        <p
          role="alert"
          className="rounded-[6px] border px-3.5 py-2.5 text-xs"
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
        <div className="h-72 animate-pulse rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-surface)]" />
      ) : sessions.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No reports generated yet"
          description="Reports are compiled strictly from verified citations and deterministic Python statistics."
          action={
            <Link
              href="/new"
              className="rg-btn-primary inline-flex h-9 items-center px-4 text-xs font-medium"
            >
              New Research
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          {/* Mobile Session Selector Dropdown */}
          <div className="space-y-2 lg:hidden">
            <SelectDropdown
              ariaLabel="Select research report"
              size="lg"
              fullWidth
              value={selectedId ?? ""}
              onChange={(val) => setSelectedId(val)}
              placeholder="Select a research report"
              options={sessions.map((s) => ({
                value: s.session_id,
                label: s.research_question,
                badge: s.status === "COMPLETED_WITH_LIMITATIONS" ? "LIMITED" : s.status,
              }))}
            />

            {tocItems.length > 0 ? (
              <div className="rounded-[6px] border border-[var(--rg-border)] bg-[var(--rg-surface)]">
                <button
                  type="button"
                  onClick={() => setMobileTocOpen((p) => !p)}
                  className="flex h-10 w-full items-center justify-between px-3 text-xs font-medium text-[var(--rg-text)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <List className="h-3.5 w-3.5 text-[var(--rg-muted)]" aria-hidden="true" />
                    Sections ({tocItems.length})
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 text-[var(--rg-muted)] transition-transform",
                      mobileTocOpen && "rotate-180"
                    )}
                    aria-hidden="true"
                  />
                </button>
                {mobileTocOpen ? (
                  <nav className="max-h-60 divide-y divide-[var(--rg-border)] overflow-auto border-t border-[var(--rg-border)] px-3 py-1">
                    {tocItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => scrollToSection(item.id)}
                        className="flex w-full items-center gap-2 py-2 text-left text-xs text-[var(--rg-text)]"
                      >
                        <span className="font-mono text-[10.5px] tabular-nums text-[var(--rg-muted)]">
                          {item.number}
                        </span>
                        <span className="flex-1 truncate">{item.label}</span>
                        {report?.is_limited && item.isWarningSection ? (
                          <span className="h-1.5 w-1.5 rounded-full bg-[var(--rg-status-warning-text)]" />
                        ) : null}
                      </button>
                    ))}
                  </nav>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Desktop Left Session Picker */}
          <aside className="hidden w-64 shrink-0 space-y-1 lg:sticky lg:top-[116px] lg:block">
            <div className="px-2 pb-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--rg-muted)]">
              Sessions ({sessions.length})
            </div>
            <div className="max-h-[calc(100vh-160px)] space-y-0.5 overflow-auto pr-1">
              {sessions.map((s) => {
                const isSelected = selectedId === s.session_id;
                return (
                  <button
                    key={s.session_id}
                    type="button"
                    onClick={() => setSelectedId(s.session_id)}
                    className={cn(
                      "relative w-full rounded-[6px] px-3 py-2 text-left transition-colors",
                      isSelected
                        ? "bg-[var(--rg-elevated)] text-[var(--rg-text)]"
                        : "text-[var(--rg-muted)] hover:bg-[var(--rg-elevated)]/60 hover:text-[var(--rg-text)]"
                    )}
                  >
                    {isSelected ? (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-1.5 left-0 top-1.5 w-[2px] rounded-r bg-[var(--rg-accent)]"
                      />
                    ) : null}
                    <div className="line-clamp-2 text-xs font-medium leading-snug text-[var(--rg-text)]">
                      {s.research_question}
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[10px] tabular-nums text-[var(--rg-muted)]">
                      <span className="truncate">{s.status.replaceAll("_", " ")}</span>
                      <span>{new Date(s.created_at).toLocaleDateString()}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Editorial Markdown Article View */}
          <article className="min-w-0 flex-1 rounded-[10px] border border-[var(--rg-border)] bg-[var(--rg-surface)] px-5 py-7 sm:px-9 sm:py-10">
            {reportLoading ? (
              <div className="mx-auto max-w-[72ch] space-y-4">
                <div className="h-8 w-3/4 animate-pulse rounded bg-[var(--rg-elevated)]" />
                <div className="h-4 w-full animate-pulse rounded bg-[var(--rg-elevated)]" />
                <div className="h-4 w-5/6 animate-pulse rounded bg-[var(--rg-elevated)]" />
                <div className="h-32 w-full animate-pulse rounded bg-[var(--rg-elevated)]" />
              </div>
            ) : report ? (
              <div className="rg-prose mx-auto max-w-[72ch]">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    h2: ({ children }) => {
                      const text = extractHeadingText(children);
                      const id = slugifyHeading(text);
                      return (
                        <h2 id={id} className="group flex items-baseline gap-2">
                          <span>{children}</span>
                          <a
                            href={`#${id}`}
                            aria-label={`Link to section ${text}`}
                            className="inline-flex opacity-0 transition-opacity group-hover:opacity-60"
                          >
                            <Hash className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        </h2>
                      );
                    },
                    h3: ({ children }) => {
                      const text = extractHeadingText(children);
                      const id = slugifyHeading(text);
                      return <h3 id={id}>{children}</h3>;
                    },
                    p: ({ children }) => <p>{renderWithCitations(children)}</p>,
                    li: ({ children }) => <li>{renderWithCitations(children)}</li>,
                    table: ({ children }) => (
                      <div className="overflow-x-auto">
                        <table>{children}</table>
                      </div>
                    ),
                    pre: ({ children }) => (
                      <div className="overflow-x-auto">
                        <pre>{children}</pre>
                      </div>
                    ),
                  }}
                >
                  {report.markdown}
                </ReactMarkdown>
              </div>
            ) : (
              <EmptyState
                icon={FileText}
                title="No report generated yet"
                description="This session has not produced a Markdown report yet. Open its Workspace to check execution status."
                action={
                  selectedId ? (
                    <Link
                      href={workspaceHref(selectedId)}
                      className="rg-btn-secondary inline-flex h-8 items-center gap-1 px-3 text-xs font-medium"
                    >
                      Open Workspace
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  ) : undefined
                }
              />
            )}
          </article>

          {/* Sticky Right 16-Section Table of Contents (Desktop xl+) */}
          {tocItems.length > 0 ? (
            <aside className="hidden w-56 shrink-0 xl:sticky xl:top-[116px] xl:block">
              <div className="mb-2 px-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[var(--rg-muted)]">
                Contents ({tocItems.length})
              </div>
              <nav
                aria-label="Report table of contents"
                className="max-h-[calc(100vh-160px)] space-y-0.5 overflow-auto border-l border-[var(--rg-border)]"
              >
                {tocItems.map((item) => {
                  const isActive = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => scrollToSection(item.id)}
                      className={cn(
                        "relative flex w-full items-center gap-2 py-1.5 pl-3 pr-2 text-left text-[12px] transition-colors",
                        isActive
                          ? "font-medium text-[var(--rg-text)]"
                          : "text-[var(--rg-muted)] hover:text-[var(--rg-text)]"
                      )}
                    >
                      {isActive ? (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-1 left-[-1px] top-1 w-[2px] bg-[var(--rg-accent)]"
                        />
                      ) : null}
                      <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--rg-muted)]">
                        {item.number}
                      </span>
                      <span className="flex-1 truncate">{item.label}</span>
                      {report?.is_limited && item.isWarningSection ? (
                        <span
                          title="Contains limitations or Critic findings"
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--rg-status-warning-text)]"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </nav>
            </aside>
          ) : null}
        </div>
      )}
    </div>
  );
}

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="h-72 animate-pulse rounded-[8px] border border-[var(--rg-border)] bg-[var(--rg-surface)]" />
      }
    >
      <ReportsContent />
    </Suspense>
  );
}
