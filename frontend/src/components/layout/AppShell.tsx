"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  Home,
  Compass,
  LayoutGrid,
  History,
  Settings,
  Menu,
  X,
  Search,
  Plus,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ResearchGridLogo } from "@/components/brand/ResearchGridLogo";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { checkBackendHealth, listResearchSessions } from "@/lib/api";
import { workspaceHref } from "@/lib/workspaceNav";
import type { SessionSummary } from "@/types/research";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Command Center", icon: Home },
  { href: "/new", label: "New Research", icon: Compass },
  { href: "/workspace", label: "Workspace", icon: LayoutGrid },
  { href: "/history", label: "History", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

function routeTitle(pathname: string): string {
  if (pathname === "/dashboard") return "Research Command Center";
  if (pathname.startsWith("/new")) return "New Research Study";
  if (pathname.startsWith("/workspace")) return "Research Workspace";
  if (pathname.startsWith("/history")) return "Archival History";
  if (pathname.startsWith("/reports")) return "Scientific Reports";
  if (pathname.startsWith("/settings")) return "System Settings";
  return "ResearchGrid";
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [recentSessions, setRecentSessions] = useState<SessionSummary[]>([]);

  useEffect(() => {
    let active = true;
    const refreshShell = () => {
      checkBackendHealth()
        .then((res) => {
          if (active) setBackendOnline(res.status === "ok");
        })
        .catch(() => {
          if (active) setBackendOnline(false);
        });
      listResearchSessions({ limit: 4 })
        .then((res) => {
          if (active) setRecentSessions(res.items);
        })
        .catch(() => {
          if (active) setRecentSessions([]);
        });
    };
    refreshShell();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshShell();
    }, 30000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    try {
      if (window.localStorage.getItem("rg-sidebar-collapsed") === "1") {
        setSidebarCollapsed(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  function toggleSidebarCollapsed() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("rg-sidebar-collapsed", next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if (event.key === "Escape") {
        setMobileOpen(false);
        setCommandOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  function renderApiIndicator(compact = false) {
    const dotColor =
      backendOnline === true
        ? "#2DD4BF"
        : backendOnline === false
          ? "#EAB308"
          : "#8A9490";
    return (
      <div
        className={cn(
          "inline-flex items-center gap-2 text-[11.5px]",
          compact && "justify-center"
        )}
        style={{ color: "var(--rg-sidebar-muted)" }}
        title={
          backendOnline === true
            ? "API Connected"
            : backendOnline === false
              ? "API Offline"
              : "Connecting…"
        }
      >
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: dotColor }}
        />
        {!compact ? (
          <span className="truncate font-mono text-[10.5px]">
            {backendOnline === true
              ? "API Connected"
              : backendOnline === false
                ? "API Offline"
                : "Connecting…"}
          </span>
        ) : null}
      </div>
    );
  }

  function renderNavLinks(collapsed = false) {
    return (
      <nav aria-label="Main navigation" className="flex flex-col gap-0.5 px-2.5">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const isActive = pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              prefetch={true}
              title={label}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex h-9 items-center rounded-[5px] text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30",
                collapsed ? "justify-center px-2" : "gap-2.5 px-2.5",
                isActive ? "font-medium text-white" : "hover:text-white"
              )}
              style={{
                backgroundColor: isActive ? "var(--rg-sidebar-active)" : "transparent",
                color: isActive ? "#FFFFFF" : "var(--rg-sidebar-muted)",
              }}
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.7} aria-hidden="true" />
              {!collapsed ? <span className="truncate">{label}</span> : null}
            </Link>
          );
        })}
      </nav>
    );
  }

  function renderRecentSection(collapsed = false) {
    if (collapsed || recentSessions.length === 0) return null;
    return (
      <div
        className="mt-4 border-t px-2.5 pt-4"
        style={{ borderColor: "var(--rg-sidebar-divider)" }}
      >
        <div
          className="mb-1.5 px-2.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.12em]"
          style={{ color: "var(--rg-sidebar-muted)" }}
        >
          Recent Sessions
        </div>
        <div className="flex flex-col gap-0.5">
          {recentSessions.map((s) => (
            <Link
              key={s.session_id}
              href={workspaceHref(s.session_id)}
              onClick={() => setMobileOpen(false)}
              className="block truncate rounded-[5px] px-2.5 py-1.5 text-[12px] transition-colors hover:bg-white/[0.06] hover:text-white"
              style={{ color: "var(--rg-sidebar-ink)" }}
              title={s.research_question}
            >
              {s.research_question}
            </Link>
          ))}
        </div>
      </div>
    );
  }

  // Full-bleed editorial landing page on `/` (no sidebar / command bar)
  if (pathname === "/") {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen bg-[var(--rg-bg)] text-[var(--rg-text)]">
      {/* Anchored Dark Mineral Charcoal Sidebar (Light & Dark Modes) */}
      <aside
        className={cn(
          "sticky top-0 z-20 hidden h-screen shrink-0 flex-col justify-between py-4 transition-[width] duration-150 lg:flex",
          sidebarCollapsed ? "w-[60px]" : "w-[232px]"
        )}
        style={{
          backgroundColor: "var(--rg-sidebar)",
          color: "var(--rg-sidebar-ink)",
        }}
      >
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div
            className={cn(
              "mb-5 flex items-center",
              sidebarCollapsed ? "justify-center px-2" : "justify-between px-4"
            )}
          >
            <Link href="/" title="ResearchGrid" className="flex items-center gap-2.5">
              <ResearchGridLogo size={22} className="text-white" />
              {!sidebarCollapsed ? (
                <span className="font-serif text-[18px] font-semibold tracking-tight text-white">
                  ResearchGrid
                </span>
              ) : null}
            </Link>
            {!sidebarCollapsed ? (
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                aria-label="Collapse sidebar"
                className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] hover:bg-white/[0.08] hover:text-white"
                style={{ color: "var(--rg-sidebar-muted)" }}
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {sidebarCollapsed ? (
            <div className="mb-3 flex justify-center">
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                aria-label="Expand sidebar"
                className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] hover:bg-white/[0.08] hover:text-white"
                style={{ color: "var(--rg-sidebar-muted)" }}
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {renderNavLinks(sidebarCollapsed)}
          {renderRecentSection(sidebarCollapsed)}
        </div>

        <div
          className={cn(
            "border-t pt-3",
            sidebarCollapsed ? "flex justify-center px-2" : "px-4"
          )}
          style={{ borderColor: "var(--rg-sidebar-divider)" }}
        >
          {renderApiIndicator(sidebarCollapsed)}
        </div>
      </aside>

      {/* Mobile Slide-Over Dark Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/55"
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            aria-label="Mobile navigation"
            className="relative z-10 flex w-[252px] flex-col justify-between py-4"
            style={{
              backgroundColor: "var(--rg-sidebar)",
              color: "var(--rg-sidebar-ink)",
            }}
          >
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="mb-5 flex items-center justify-between px-4">
                <Link
                  href="/"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5"
                >
                  <ResearchGridLogo size={22} className="text-white" />
                  <span className="font-serif text-[18px] font-semibold tracking-tight text-white">
                    ResearchGrid
                  </span>
                </Link>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] hover:bg-white/[0.08]"
                  style={{ color: "var(--rg-sidebar-muted)" }}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              {renderNavLinks(false)}
              {renderRecentSection(false)}
            </div>
            <div
              className="border-t px-4 pt-3"
              style={{ borderColor: "var(--rg-sidebar-divider)" }}
            >
              {renderApiIndicator(false)}
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Flat Editorial Command Bar sitting directly on --rg-bg */}
        <header className="sticky top-0 z-30 flex h-[56px] items-center justify-between gap-3 border-b border-[var(--rg-border)] bg-[var(--rg-bg)] px-4 lg:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[5px] border border-[var(--rg-border)] bg-[var(--rg-surface)] text-[var(--rg-text)] lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="truncate font-serif text-[20px] font-semibold tracking-tight text-[var(--rg-text)]">
              {routeTitle(pathname)}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Open command palette"
              className="hidden h-8 items-center gap-2 rounded-[5px] border border-[var(--rg-border)] bg-[var(--rg-surface)] px-2.5 text-xs text-[var(--rg-muted)] transition-colors hover:border-[var(--rg-border-strong)] sm:flex"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Search</span>
              <kbd className="rounded border border-[var(--rg-border)] bg-[var(--rg-elevated)] px-1 font-mono text-[10px]">
                Ctrl K
              </kbd>
            </button>
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Search"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] border border-[var(--rg-border)] bg-[var(--rg-surface)] text-[var(--rg-muted)] sm:hidden"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <ThemeToggle />

            {pathname !== "/new" ? (
              <Link
                href="/new"
                className="rg-btn-primary hidden h-8 items-center gap-1.5 px-3 text-xs font-medium sm:inline-flex"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New Research
              </Link>
            ) : null}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6 sm:px-6 lg:px-7">
          <motion.div
            key={pathname}
            initial={{ opacity: 0.72 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
        </main>
      </div>

      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  );
}
