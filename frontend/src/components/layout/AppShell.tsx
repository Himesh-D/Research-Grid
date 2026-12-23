"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Home,
  Compass,
  LayoutGrid,
  History,
  FileText,
  Settings,
  Menu,
  X,
  Search,
  Bell,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ResearchGridLogo } from "@/components/brand/ResearchGridLogo";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { StatusBadge } from "@/components/ui/StatusBadge";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", shortLabel: "Dashboard", icon: Home },
  { href: "/new", label: "New Research", shortLabel: "New Research", icon: Compass },
  { href: "/workspace", label: "Research Workspace", shortLabel: "Workspace", icon: LayoutGrid },
  { href: "/history", label: "Research History", shortLabel: "History", icon: History },
  { href: "/reports", label: "Reports", shortLabel: "Reports", icon: FileText },
  { href: "/settings", label: "Settings", shortLabel: "Settings", icon: Settings },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const notifRef = useRef<HTMLDivElement | null>(null);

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
        searchInputRef.current?.focus();
      } else if (event.key === "Escape") {
        setMobileOpen(false);
        setNotifOpen(false);
        setSearchFocused(false);
        searchInputRef.current?.blur();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (!notifOpen) return;
    function handlePointerDown(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    }
    window.addEventListener("mousedown", handlePointerDown);
    return () => window.removeEventListener("mousedown", handlePointerDown);
  }, [notifOpen]);

  function renderNavLinks(layoutGroup: string, collapsed = false) {
    return (
      <nav aria-label="Main navigation" className="flex flex-col gap-1 px-2.5">
        {NAV_ITEMS.map(({ href, label, shortLabel, icon: Icon }) => {
          const isActive =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              title={label}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "group relative flex items-center rounded-xl py-2 text-[12.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)]",
                collapsed ? "justify-center px-2" : "gap-2.5 px-3",
                isActive
                  ? "font-semibold text-[var(--rg-accent)] dark:text-white"
                  : "font-medium text-[var(--rg-text-secondary)] hover:bg-[var(--rg-soft-violet)]/60 hover:text-[var(--rg-text-primary)]"
              )}
            >
              {isActive ? (
                <motion.span
                  layoutId={layoutGroup}
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="pointer-events-none absolute inset-0 rounded-xl border border-[var(--rg-border-accent)] bg-[var(--rg-soft-violet)] shadow-xs"
                />
              ) : null}
              {isActive ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 top-1/2 h-4.5 w-[3px] -translate-y-1/2 rounded-r-full bg-[var(--rg-accent)] dark:bg-[var(--rg-accent-cyan)]"
                />
              ) : null}
              <Icon
                className={cn(
                  "relative z-10 h-[16px] w-[16px] shrink-0 transition-colors",
                  isActive
                    ? "text-[var(--rg-accent)] dark:text-[var(--rg-accent-cyan)]"
                    : "text-[var(--rg-text-secondary)] group-hover:text-[var(--rg-text-primary)]"
                )}
                strokeWidth={isActive ? 2.1 : 1.85}
                aria-hidden="true"
              />
              {!collapsed ? (
                <span className="relative z-10 truncate">{shortLabel}</span>
              ) : null}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <div className="rg-atmosphere flex min-h-screen text-[var(--rg-text-primary)]">
      {/* Subtle sweeping orbital geometry in background */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="xMidYMin slice"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full"
      >
        <circle cx="1140" cy="210" r="340" stroke="var(--rg-hero-arc)" strokeWidth="1" />
        <circle cx="1140" cy="210" r="460" stroke="var(--rg-hero-arc-soft)" strokeWidth="0.9" />
        <ellipse
          cx="1140"
          cy="210"
          rx="540"
          ry="180"
          transform="rotate(-18 1140 210)"
          stroke="var(--rg-hero-arc)"
          strokeWidth="0.85"
        />
        <ellipse
          cx="140"
          cy="860"
          rx="320"
          ry="150"
          transform="rotate(24 140 860)"
          stroke="var(--rg-hero-arc-soft)"
          strokeWidth="1"
        />
      </svg>

      {/* Collapsible Desktop Left Sidebar */}
      <aside
        className={cn(
          "sticky top-0 z-20 hidden h-screen shrink-0 flex-col justify-between border-r border-[var(--rg-border)] py-5 transition-[width] duration-200 ease-out lg:flex",
          sidebarCollapsed ? "w-[72px]" : "w-[166px]"
        )}
        style={{ backgroundColor: "var(--rg-sidebar-bg)" }}
      >
        {/* Separate edge toggle button apart from logo & text */}
        <button
          type="button"
          onClick={toggleSidebarCollapsed}
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!sidebarCollapsed}
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="absolute -right-3.5 top-[56px] z-30 inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--rg-border-strong)] bg-[var(--rg-surface-solid)] text-[var(--rg-text-secondary)] shadow-xs transition-colors hover:border-[var(--rg-accent)] hover:text-[var(--rg-accent)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)]"
        >
          {sidebarCollapsed ? (
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
          ) : (
            <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
          )}
        </button>

        <div>
          <Link
            href="/"
            title="ResearchGrid"
            className={cn(
              "mb-7 flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)]",
              sidebarCollapsed ? "justify-center px-2" : "gap-2 px-3"
            )}
          >
            <ResearchGridLogo
              size={28}
              className="text-[var(--rg-text-primary)]"
            />
            {!sidebarCollapsed ? (
              <div className="min-w-0 leading-none">
                <div className="whitespace-nowrap text-[14.5px] tracking-tight">
                  <span className="font-semibold text-[var(--rg-text-primary)]">
                    Research
                  </span>
                  <span className="font-normal text-[var(--rg-accent)]">
                    Grid
                  </span>
                </div>
                <div className="mt-1 whitespace-nowrap font-mono text-[7px] font-medium uppercase tracking-[0.12em] text-[var(--rg-text-tertiary)]">
                  SCIENTIFIC PLATFORM
                </div>
              </div>
            ) : null}
          </Link>

          {renderNavLinks("rg-sidebar-active", sidebarCollapsed)}
        </div>

        {/* Bottom neutral researcher profile */}
        <div
          className={cn(
            "border-t border-[var(--rg-border)] pt-4",
            sidebarCollapsed ? "flex flex-col items-center px-2" : "px-3"
          )}
        >
          <div
            className={cn(
              "flex items-center",
              sidebarCollapsed ? "justify-center" : "gap-2.5"
            )}
          >
            <div
              title="Researcher Workspace"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white shadow-xs"
              style={{
                background:
                  "linear-gradient(135deg, var(--rg-accent) 0%, var(--rg-accent-cyan) 100%)",
              }}
              aria-hidden="true"
            >
              RG
            </div>
            {!sidebarCollapsed ? (
              <div className="min-w-0">
                <div className="truncate text-[12px] font-semibold leading-tight text-[var(--rg-text-primary)]">
                  Researcher
                </div>
                <div className="truncate text-[10px] text-[var(--rg-text-secondary)]">
                  Workspace
                </div>
              </div>
            ) : null}
          </div>
          {!sidebarCollapsed ? (
            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--rg-border-strong)] bg-[var(--rg-surface)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--rg-text-secondary)] shadow-2xs">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-emerald-500"
              />
              Online
            </div>
          ) : (
            <span
              title="Online"
              aria-label="Online"
              className="mt-2 h-2 w-2 rounded-full bg-emerald-500"
            />
          )}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-[#080F24]/55 backdrop-blur-xs"
              aria-hidden="true"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: -240 }}
              animate={{ x: 0 }}
              exit={{ x: -240 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              aria-label="Mobile navigation"
              className="relative z-10 flex w-[228px] flex-col justify-between border-r border-[var(--rg-border)] py-5"
              style={{ backgroundColor: "var(--rg-sidebar-bg)" }}
            >
              <div>
                <div className="mb-6 flex items-center justify-between px-4">
                  <Link
                    href="/"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2"
                  >
                    <ResearchGridLogo
                      size={26}
                      className="text-[var(--rg-text-primary)]"
                    />
                    <div className="leading-none">
                      <div className="whitespace-nowrap text-[14px] tracking-tight">
                        <span className="font-semibold text-[var(--rg-text-primary)]">
                          Research
                        </span>
                        <span className="font-normal text-[var(--rg-accent)]">
                          Grid
                        </span>
                      </div>
                      <div className="mt-0.5 whitespace-nowrap font-mono text-[7px] font-medium uppercase tracking-[0.12em] text-[var(--rg-text-tertiary)]">
                        SCIENTIFIC PLATFORM
                      </div>
                    </div>
                  </Link>
                  <button
                    type="button"
                    aria-label="Close navigation menu"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg p-1.5 text-[var(--rg-text-secondary)] hover:bg-[var(--rg-surface-subtle)]"
                  >
                    <X className="h-4.5 w-4.5" strokeWidth={1.85} />
                  </button>
                </div>
                {renderNavLinks("rg-mobile-active")}
              </div>

              <div className="border-t border-[var(--rg-border)] px-4 pt-3 text-[11px] text-[var(--rg-text-secondary)]">
                Research Workspace
              </div>
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Main Column */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Compact Top Navigation Bar (~66px preserved) */}
        <header
          className="sticky top-0 z-30 flex h-[66px] items-center justify-between gap-4 border-b border-[var(--rg-border)]/70 px-4 backdrop-blur-md sm:px-7 lg:px-9"
          style={{ backgroundColor: "var(--rg-topbar-bg)" }}
        >
          {/* Left: Mobile toggle + Search pill with visible shortcut */}
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--rg-border-strong)] bg-[var(--rg-surface)] text-[var(--rg-text-primary)] shadow-2xs transition-colors hover:border-[var(--rg-accent)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)] lg:hidden"
            >
              <Menu className="h-5 w-5" strokeWidth={1.85} />
            </button>

            <div className="relative w-full max-w-[460px]">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--rg-text-secondary)]"
                strokeWidth={1.9}
                aria-hidden="true"
              />
              <label htmlFor="rg-global-search" className="sr-only">
                Search Research Grid
              </label>
              <input
                ref={searchInputRef}
                id="rg-global-search"
                type="search"
                value={searchValue}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="Search anything... (Ctrl + K)"
                className="h-9 w-full rounded-xl border border-[var(--rg-border-strong)] bg-[var(--rg-surface)] pl-10 pr-16 text-[13px] text-[var(--rg-text-primary)] shadow-2xs placeholder:text-[var(--rg-text-secondary)]/85 transition-all focus:border-[var(--rg-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--rg-accent-soft)]"
              />
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--rg-text-secondary)] sm:inline-block">
                Ctrl K
              </kbd>

              <AnimatePresence>
                {searchFocused && searchValue.trim().length > 0 ? (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.16 }}
                    className="absolute left-0 right-0 top-11 rounded-xl border border-[var(--rg-border-strong)] bg-[var(--rg-surface-solid)] p-3 text-xs text-[var(--rg-text-secondary)] shadow-lg"
                  >
                    Search across saved sessions, findings, and reports will
                    appear once a research session is stored.
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>

          {/* Right: Notification, Theme Toggle, Profile Avatar */}
          <div className="flex items-center gap-2.5">
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                aria-expanded={notifOpen}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--rg-border-strong)] bg-[var(--rg-surface)] text-[var(--rg-text-primary)] shadow-2xs transition-all duration-200 hover:-translate-y-px hover:border-[var(--rg-accent)] hover:text-[var(--rg-accent)] active:translate-y-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)]"
              >
                <Bell className="h-[16px] w-[16px]" strokeWidth={1.9} aria-hidden="true" />
              </button>

              <AnimatePresence>
                {notifOpen ? (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 top-11 z-40 w-72 rounded-xl border border-[var(--rg-border-strong)] bg-[var(--rg-surface-solid)] p-4 shadow-xl"
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--rg-text-primary)]">
                        Notifications
                      </span>
                      <StatusBadge status="PENDING" label="0 unread" />
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--rg-text-secondary)]">
                      No workflow alerts yet. Updates from active research
                      sessions will appear here.
                    </p>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            <ThemeToggle />

            <div
              title="Researcher Workspace"
              aria-label="Researcher profile"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--rg-border-accent)] text-[11px] font-semibold text-white shadow-xs"
              style={{
                background:
                  "linear-gradient(135deg, var(--rg-accent) 0%, var(--rg-accent-cyan) 100%)",
              }}
            >
              RG
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 pb-7 pt-3 sm:px-7 lg:px-9">
          {children}
        </main>
      </div>
    </div>
  );
}
