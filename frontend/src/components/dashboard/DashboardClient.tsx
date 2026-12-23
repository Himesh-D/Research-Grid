"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Play,
  FlaskConical,
  Crown,
  BookOpen,
  Database,
  Lightbulb,
  ShieldCheck,
  FileText,
  Plus,
  Upload,
  History,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { OrbitalNucleus } from "@/components/dashboard/OrbitalNucleus";
import { DashboardInsights } from "@/components/dashboard/DashboardInsights";
import {
  getPreviewAnimationSample,
  useDashboardMetrics,
  type DashboardMetricsData,
} from "@/hooks/useDashboardMetrics";
import type { AgentId } from "@/types/research";

const STAGE_ICONS: Record<AgentId, LucideIcon> = {
  research_lead: Crown,
  literature: BookOpen,
  data: Database,
  hypothesis: Lightbulb,
  experiment: FlaskConical,
  critic: ShieldCheck,
  report: FileText,
};

const FOLLOW_UP_PHRASES = [
  "Ready for a new question?",
  "Let\u2019s look at the evidence.",
  "Every hypothesis begins with a clear question.",
  "Precision starts with verifiable data.",
  "Seven specialists, one coordinated workflow.",
];

const VISITOR_KEY = "rg-returning-visitor";
const LAST_FOLLOWUP_KEY = "rg-last-followup";

function getKolkataTimeGreeting(): string {
  try {
    const hourStr = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      hour12: false,
    }).format(new Date());
    const hour = Number.parseInt(hourStr, 10) % 24;
    if (hour >= 5 && hour < 12) return "Good morning";
    if (hour >= 12 && hour < 17) return "Good afternoon";
    if (hour >= 17 && hour < 22) return "Good evening";
    return "Working late";
  } catch {
    return "Good day";
  }
}

function pickNextFollowUp(): string {
  let last = "";
  try {
    last = window.localStorage.getItem(LAST_FOLLOWUP_KEY) ?? "";
  } catch {
    // Ignore storage access errors
  }
  const candidates = FOLLOW_UP_PHRASES.filter((p) => p !== last);
  const chosen = candidates[Math.floor(Math.random() * candidates.length)] ?? FOLLOW_UP_PHRASES[0];
  try {
    window.localStorage.setItem(LAST_FOLLOWUP_KEY, chosen);
  } catch {
    // Ignore storage access errors
  }
  return chosen;
}

export function DashboardClient({
  liveData,
}: {
  liveData?: Partial<DashboardMetricsData>;
}) {
  const isDev = process.env.NODE_ENV !== "production";
  const [showPreviewSample, setShowPreviewSample] = useState(isDev);
  const previewSample = useMemo(
    () => (isDev ? getPreviewAnimationSample() : undefined),
    [isDev]
  );

  const effectiveLiveData =
    liveData ?? (isDev && showPreviewSample ? previewSample : undefined);
  const isPreview = isDev && !liveData && showPreviewSample;
  const metrics = useDashboardMetrics(effectiveLiveData);

  const [demoOpen, setDemoOpen] = useState(false);
  const [greetingLine, setGreetingLine] = useState<string | null>(null);

  // Client-only Asia/Kolkata greeting to avoid SSR hydration mismatches & hero shift
  useEffect(() => {
    const timeGreeting = getKolkataTimeGreeting();
    let isReturning = false;
    try {
      isReturning = window.localStorage.getItem(VISITOR_KEY) === "1";
      window.localStorage.setItem(VISITOR_KEY, "1");
    } catch {
      // Ignore storage access errors
    }
    const followUp = pickNextFollowUp();
    setGreetingLine(
      isReturning
        ? `${timeGreeting}, welcome back \u2014 ${followUp}`
        : `${timeGreeting} \u2014 ${followUp}`
    );
  }, []);

  const finding = metrics.latestFinding;

  return (
    <div className="space-y-4">
      {/* ===================================================
          1. COMPACT TWO-COLUMN HERO (Text Left, 3D Nucleus Right)
          =================================================== */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
        className="relative grid min-h-[256px] grid-cols-1 items-center gap-6 overflow-visible py-2 md:grid-cols-[1.28fr_0.92fr] lg:min-h-[282px] lg:py-1"
      >
        {/* Left Column (~58%): Greeting, Heading, Subtitle, Actions */}
        <div className="relative z-10 max-w-xl">
          {/* Fixed-height greeting slot prevents hero layout shift on mount */}
          <div className="flex min-h-[28px] items-center">
            {greetingLine ? (
              <p className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[var(--rg-text-secondary)]">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-[var(--rg-accent-cyan)]"
                />
                <span>{greetingLine}</span>
              </p>
            ) : (
              <span className="sr-only">Research Grid Workspace</span>
            )}
          </div>

          <h1 className="mt-3 text-[32px] font-bold leading-[1.12] tracking-[-0.03em] text-[var(--rg-text-primary)] sm:text-[40px] lg:text-[44px]">
            Turn Your Research
            <br />
            Ideas into{" "}
            <span className="rg-heading-gradient">Real Insights</span>
          </h1>

          <p className="mt-3 max-w-[46ch] text-[14px] leading-[1.6] text-[var(--rg-text-secondary)] sm:text-[15px]">
            Collaborate with 7 specialized AI agents to automate your scientific
            research workflow.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link
              href="/new"
              className="rg-btn-primary group inline-flex h-10 items-center justify-center gap-2 rounded-xl px-5 text-[13.5px] font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)] focus-visible:ring-offset-2"
            >
              Start New Research
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            </Link>

            <button
              type="button"
              onClick={() => setDemoOpen(true)}
              className="rg-btn-secondary inline-flex h-10 items-center justify-center gap-2 rounded-xl px-5 text-[13.5px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)]"
            >
              <Play
                className="h-3.5 w-3.5 fill-[var(--rg-accent)] text-[var(--rg-accent)] dark:fill-[var(--rg-accent-cyan)] dark:text-[var(--rg-accent-cyan)]"
                aria-hidden="true"
              />
              Watch Demo
            </button>
          </div>
        </div>

        {/* Right Column (~42%): Signature True 3D Orbital Nucleus (UNTOUCHED) */}
        <div className="relative z-10 flex items-center justify-center md:justify-end md:pr-2 lg:pr-5">
          <OrbitalNucleus />
        </div>
      </motion.section>

      {/* ===================================================
          2. UNDERSTATED STATEMENT LINE (Thin Rules Above & Below)
          =================================================== */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.45, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
        className="border-y border-[var(--rg-border)] py-3 text-center"
      >
        <p className="mx-auto max-w-3xl text-[12.5px] font-medium tracking-wide text-[var(--rg-text-secondary)]">
          An AI-assisted research space where seven agents carry your question
          from first reading to final report.
        </p>
      </motion.div>

      {/* ===================================================
          3. RESEARCH WORKFLOW CARD (7 Numbered Horizontal Nodes)
          =================================================== */}
      <motion.section
        aria-labelledby="workflow-heading"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        className="rg-surface-card rounded-xl px-6 py-4.5"
      >
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2
              id="workflow-heading"
              className="text-[15.5px] font-semibold tracking-tight text-[var(--rg-text-primary)]"
            >
              Research Workflow
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--rg-text-secondary)]">
              From idea to publication, powered by AI collaboration.
            </p>
          </div>
          <Link
            href="/workspace"
            className="rg-btn-ghost group inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-[12px] font-semibold"
          >
            View Flow
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
              strokeWidth={2}
              aria-hidden="true"
            />
          </Link>
        </div>

        <div className="relative overflow-x-auto pb-1">
          <div className="relative grid min-w-[650px] grid-cols-7 items-start">
            {/* Horizontal connecting baseline */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[7.14%] right-[7.14%] top-[22px] h-[1.5px] rounded-full"
              style={{ backgroundColor: "var(--rg-wf-line)" }}
            />

            {metrics.stages.map((stage) => {
              const Icon = STAGE_ICONS[stage.id];
              const isRunning = stage.status === "RUNNING";
              const isCompleted = stage.status === "COMPLETED";

              return (
                <Link
                  key={stage.id}
                  href="/workspace"
                  title={`${stage.number} ${stage.stageName} (${stage.agentName}) — ${stage.status}`}
                  className="group relative z-10 flex flex-col items-center px-1 text-center focus-visible:outline-none"
                >
                  <span
                    className="flex h-[44px] w-[44px] items-center justify-center rounded-full border transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-[var(--rg-accent)]"
                    style={
                      isRunning
                        ? {
                            backgroundImage: "var(--rg-wf-lead-bg)",
                            borderColor: "var(--rg-wf-lead-ring)",
                            boxShadow: "var(--rg-wf-lead-glow)",
                            color: "#FFFFFF",
                          }
                        : isCompleted
                          ? {
                              backgroundColor: "var(--rg-surface-solid)",
                              borderColor: "var(--rg-accent-cyan)",
                              color: "var(--rg-accent-cyan)",
                              boxShadow: "0 1px 4px rgba(23, 35, 68, 0.06)",
                            }
                          : {
                              backgroundColor: "var(--rg-wf-node-bg)",
                              borderColor: "var(--rg-wf-node-border)",
                              color: "var(--rg-wf-node-fg)",
                            }
                    }
                  >
                    <Icon
                      className="h-[18px] w-[18px]"
                      strokeWidth={isRunning ? 2 : 1.8}
                      aria-hidden="true"
                    />
                  </span>
                  <span
                    className={`mt-2 text-[11.5px] leading-tight transition-colors ${
                      isRunning
                        ? "font-semibold text-[var(--rg-text-primary)]"
                        : "font-medium text-[var(--rg-text-primary)]/90 group-hover:text-[var(--rg-accent)]"
                    }`}
                  >
                    <span className="font-mono text-[10px] text-[var(--rg-text-tertiary)]">
                      {stage.number}{" "}
                    </span>
                    {stage.stageName}
                  </span>
                  <span className="mt-0.5 text-[10px] leading-tight text-[var(--rg-text-tertiary)]">
                    {stage.agentName}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </motion.section>

      {/* ===================================================
          4. QUICK ACCESS (3 Equal-Width Cards)
          =================================================== */}
      <motion.section
        aria-labelledby="quick-access-heading"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="mb-2.5 flex items-center justify-between">
          <h2
            id="quick-access-heading"
            className="text-[14.5px] font-semibold tracking-tight text-[var(--rg-text-primary)]"
          >
            Quick Access
          </h2>
          <Link
            href="/workspace"
            className="rg-btn-ghost group inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-[12px] font-semibold"
          >
            Explore More
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
              strokeWidth={2}
              aria-hidden="true"
            />
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Link
            href="/new"
            className="rg-surface-card rg-surface-card-interactive group flex min-h-[82px] items-center gap-3 rounded-xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)]"
          >
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--rg-border)] transition-transform duration-200 group-hover:scale-105"
              style={{
                backgroundColor: "var(--rg-qa-1-bg)",
                color: "var(--rg-qa-1-fg)",
              }}
            >
              <Plus className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-[13.5px] font-semibold text-[var(--rg-text-primary)]">
                New Research
              </div>
              <div className="truncate text-[11.5px] text-[var(--rg-text-secondary)]">
                Start a fresh research session.
              </div>
            </div>
          </Link>

          <Link
            href="/new"
            className="rg-surface-card rg-surface-card-interactive group flex min-h-[82px] items-center gap-3 rounded-xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)]"
          >
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--rg-border)] transition-transform duration-200 group-hover:scale-105"
              style={{
                backgroundColor: "var(--rg-qa-2-bg)",
                color: "var(--rg-qa-2-fg)",
              }}
            >
              <Upload className="h-[18px] w-[18px]" strokeWidth={2.1} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-[13.5px] font-semibold text-[var(--rg-text-primary)]">
                Upload Dataset
              </div>
              <div className="truncate text-[11.5px] text-[var(--rg-text-secondary)]">
                Use your own data.
              </div>
            </div>
          </Link>

          <Link
            href="/reports"
            className="rg-surface-card rg-surface-card-interactive group flex min-h-[82px] items-center gap-3 rounded-xl px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)]"
          >
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--rg-border)] transition-transform duration-200 group-hover:scale-105"
              style={{
                backgroundColor: "var(--rg-qa-3-bg)",
                color: "var(--rg-qa-3-fg)",
              }}
            >
              <FileText className="h-[18px] w-[18px]" strokeWidth={2.1} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-[13.5px] font-semibold text-[var(--rg-text-primary)]">
                View Reports
              </div>
              <div className="truncate text-[11.5px] text-[var(--rg-text-secondary)]">
                Access past results.
              </div>
            </div>
          </Link>
        </div>
      </motion.section>

      {/* ===================================================
          5. LATEST FINDING (Full-Width Panel)
          =================================================== */}
      <motion.section
        aria-labelledby="latest-finding-heading"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface)] p-6 shadow-[var(--rg-shadow-card)]"
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id="latest-finding-heading"
            className="text-[12.5px] font-semibold uppercase tracking-wider text-[var(--rg-text-secondary)]"
          >
            Latest Finding
          </h2>
          {finding ? (
            <span className="rounded-lg border border-[var(--rg-status-completed-border)] bg-[var(--rg-status-completed-bg)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--rg-status-completed-text)]">
              {finding.criticVerdict}
            </span>
          ) : null}
        </div>

        {finding ? (
          <>
            <p className="mt-3 line-clamp-2 text-[18px] font-medium leading-[1.4] text-[var(--rg-text-primary)]">
              {finding.hypothesis}
            </p>

            <div className="mt-5 grid grid-cols-2 border-t border-[var(--rg-border)] pt-4 md:grid-cols-4">
              <div className="border-b border-r border-[var(--rg-border)] pb-3 pr-3 md:border-b-0 md:pb-0 md:pr-4">
                <div className="font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                  Test
                </div>
                <div className="mt-1 truncate font-mono text-[13px] font-medium text-[var(--rg-text-primary)]">
                  {finding.statisticalTest}
                </div>
              </div>

              <div className="border-b border-[var(--rg-border)] pb-3 pl-3 md:border-b-0 md:border-r md:px-4 md:pb-0">
                <div className="font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                  p-value
                </div>
                <div className="mt-1 font-mono text-[13px] font-medium text-[var(--rg-text-primary)]">
                  {finding.pValue !== null ? finding.pValue : "n/a"}
                </div>
              </div>

              <div className="border-r border-[var(--rg-border)] pr-3 pt-3 md:px-4 md:pt-0">
                <div className="font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                  R&sup2;
                </div>
                <div className="mt-1 font-mono text-[13px] font-medium text-[var(--rg-text-primary)]">
                  {finding.effectSize
                    ? finding.effectSize.replace(/^R²\s*=\s*/i, "")
                    : "n/a"}
                </div>
              </div>

              <div className="pl-3 pt-3 md:pl-4 md:pt-0">
                <div className="font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--rg-text-tertiary)]">
                  Sample
                </div>
                <div className="mt-1 font-mono text-[13px] font-medium text-[var(--rg-text-primary)]">
                  {finding.sampleSize !== null ? `n = ${finding.sampleSize}` : "n/a"}
                </div>
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <Link
                href={`/workspace?session=${encodeURIComponent(finding.sessionId)}`}
                className="rg-btn-ghost group inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-[12px] font-semibold"
              >
                View session
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </Link>
            </div>
          </>
        ) : (
          <p className="mt-3 text-[15px] font-medium text-[var(--rg-text-secondary)]">
            No findings yet
          </p>
        )}
      </motion.section>

      {/* ===================================================
          5. LOWER DASHBOARD: Recent Sessions + Observatory Quote Card
          =================================================== */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="grid gap-4 lg:grid-cols-2"
      >
        {/* Left: Recent Sessions (Truthful Empty State) */}
        <section
          aria-labelledby="recent-sessions-heading"
          className="rg-surface-card flex min-h-[168px] flex-col rounded-xl px-6 py-4.5"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2
              id="recent-sessions-heading"
              className="text-[14.5px] font-semibold tracking-tight text-[var(--rg-text-primary)]"
            >
              Recent Sessions
            </h2>
            <Link
              href="/history"
              className="rg-btn-ghost group inline-flex h-8 items-center gap-1 rounded-xl px-2.5 text-[12px] font-semibold"
            >
              View History
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                strokeWidth={2}
                aria-hidden="true"
              />
            </Link>
          </div>

          <div className="flex flex-1 items-center gap-4 rounded-xl border border-dashed border-[var(--rg-border-strong)] bg-[var(--rg-surface-subtle)] px-4 py-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--rg-border-strong)] bg-[var(--rg-surface)] text-[var(--rg-accent-cyan)] shadow-2xs">
              <History className="h-5 w-5" strokeWidth={1.85} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-[13px] font-semibold text-[var(--rg-text-primary)]">
                No research sessions yet
              </h3>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--rg-text-secondary)]">
                Your completed and active research sessions will appear here
                once you start a study.
              </p>
            </div>
            <Link
              href="/new"
              className="rg-btn-secondary inline-flex h-9 shrink-0 items-center rounded-xl px-3.5 text-[12px] font-semibold"
            >
              Start New
            </Link>
          </div>
        </section>

        {/* Right: Scientific Observatory Visual / Quote Card */}
        <section
          aria-label="Scientific Quote"
          className="relative min-h-[168px] overflow-hidden rounded-xl border border-[var(--rg-border)] shadow-[var(--rg-shadow-card)]"
        >
          <Image
            src="/images/observatory-light.jpg"
            alt="Scientific astronomical observatory perched on a mountain ridge at twilight"
            fill
            sizes="(max-width: 1024px) 100vw, 50vw"
            className="object-cover object-[50%_70%] dark:hidden"
          />
          <Image
            src="/images/observatory-dark.jpg"
            alt="Scientific astronomical observatory perched on a mountain ridge under a starry night sky"
            fill
            sizes="(max-width: 1024px) 100vw, 50vw"
            className="hidden object-cover object-[50%_68%] dark:block"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(96deg, rgba(32, 42, 108, 0.62) 0%, rgba(32, 42, 108, 0.28) 54%, rgba(16, 26, 62, 0.02) 100%)",
            }}
          />

          <div className="relative z-10 flex h-full flex-col justify-center px-7 py-5">
            <span
              aria-hidden="true"
              className="font-serif text-[34px] leading-none text-white/85"
            >
              &ldquo;
            </span>
            <p className="mt-0.5 max-w-[24ch] text-[16.5px] font-medium leading-[1.35] tracking-tight text-white drop-shadow-xs">
              Science is a collaborative journey of discovery.
            </p>
          </div>
        </section>
      </motion.div>

      {/* ===================================================
          6. THREE LOWER SCROLL-REVEALED GROUPS
          =================================================== */}
      <DashboardInsights
        liveData={effectiveLiveData}
        isDev={isDev}
        isPreview={isPreview}
        onTogglePreview={
          isDev && !liveData
            ? () => setShowPreviewSample((prev) => !prev)
            : undefined
        }
      />

      {/* ===================================================
          Watch Demo Truthful Modal
          =================================================== */}
      <AnimatePresence>
        {demoOpen ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="demo-dialog-title"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDemoOpen(false)}
              className="fixed inset-0 bg-[#080F24]/60 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-md rounded-xl border border-[var(--rg-border-strong)] bg-[var(--rg-surface-solid)] p-6 shadow-xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-[10.5px] font-medium uppercase tracking-wider text-[var(--rg-accent-cyan)]">
                    Workflow Tour
                  </span>
                  <h3
                    id="demo-dialog-title"
                    className="mt-1 text-[16px] font-semibold text-[var(--rg-text-primary)]"
                  >
                    Interactive Demo Preview
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDemoOpen(false)}
                  aria-label="Close demo preview"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--rg-border)] text-[var(--rg-text-secondary)] transition-colors hover:border-[var(--rg-border-strong)] hover:bg-[var(--rg-surface-subtle)] active:scale-95"
                >
                  <X className="h-4 w-4" strokeWidth={1.85} />
                </button>
              </div>
              <p className="mt-3 text-[13.5px] leading-relaxed text-[var(--rg-text-secondary)]">
                A recorded walkthrough is not attached yet. You can inspect the
                live seven-stage research pipeline and node contracts directly
                inside the Research Workspace.
              </p>
              <div className="mt-5 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setDemoOpen(false)}
                  className="rg-btn-secondary inline-flex h-9 items-center rounded-xl px-3.5 text-[12.5px] font-medium"
                >
                  Close
                </button>
                <Link
                  href="/workspace"
                  onClick={() => setDemoOpen(false)}
                  className="rg-btn-primary inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-[12.5px] font-semibold text-white"
                >
                  Open Workspace
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
                </Link>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
