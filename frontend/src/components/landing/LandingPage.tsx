"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useInView } from "framer-motion";
import { ArrowRight, Menu, X } from "lucide-react";
import { AgentAvatar } from "@/components/agents/AgentAvatar";
import { ResearchGridLogo } from "@/components/brand/ResearchGridLogo";
import { HarmonicWaveCanvas } from "@/components/landing/HarmonicWaveCanvas";
import { cn } from "@/lib/utils";

const EASE_CAL = [0.22, 1, 0.36, 1] as const;

const PIPELINE_STEPS = [
  {
    index: "01",
    agentId: "research_lead" as const,
    name: "Research Lead",
    code: "research_lead",
    description: "Validates scope, defines objectives, creates research plan.",
    tag: null,
  },
  {
    index: "02",
    agentId: "literature" as const,
    name: "Literature",
    code: "literature",
    description: "Retrieves OpenAlex papers, deduplicates, verifies Crossref DOIs.",
    tag: "parallel",
  },
  {
    index: "03",
    agentId: "data" as const,
    name: "Data",
    code: "data",
    description: "Profiles CSV/TSV/XLSX/JSON datasets, flags missing values & outliers.",
    tag: "parallel",
  },
  {
    index: "04",
    agentId: "hypothesis" as const,
    name: "Hypothesis",
    code: "hypothesis",
    description: "Formulates H₀/H₁, directional tails, confounders, and analysis plan.",
    tag: null,
  },
  {
    index: "05",
    agentId: "experiment" as const,
    name: "Experiment",
    code: "experiment",
    description: "Executes allowlisted Python tests (pandas, SciPy, statsmodels).",
    tag: null,
  },
  {
    index: "06",
    agentId: "critic" as const,
    name: "Critic",
    code: "critic",
    description: "Applies deterministic integrity rules and routes bounded revisions (max_revisions = 2).",
    tag: "loop ≤ 2",
  },
  {
    index: "07",
    agentId: "report" as const,
    name: "Report",
    code: "report",
    description: "Compiles the canonical 16-section Markdown report with [SRC_###] citations.",
    tag: null,
  },
] as const;

const PREVIEW_TABS = [
  { id: "dag", label: "01 DAG Orchestration" },
  { id: "monitor", label: "02 Execution Monitor" },
  { id: "report", label: "03 16-Section Report" },
] as const;

const DAG_NODES = [
  { x: 108, y: 14, id: "01", label: "Research Lead", step: 0 },
  { x: 14, y: 96, id: "02", label: "Literature", step: 1 },
  { x: 202, y: 96, id: "03", label: "Data Profile", step: 1 },
  { x: 108, y: 176, id: "04", label: "Hypothesis", step: 2 },
  { x: 108, y: 242, id: "05", label: "Experiment", step: 3 },
  { x: 108, y: 308, id: "06", label: "Critic Review", step: 4 },
  { x: 108, y: 374, id: "07", label: "Final Report", step: 5 },
] as const;

const STAGE_LABELS = [
  "01 Research Lead",
  "02 Literature ‖ 03 Data",
  "04 Hypothesis",
  "05 Experiment",
  "06 Critic Review",
  "07 Final Report",
];

function CountUpMetric({
  target,
  decimals = 0,
  prefix = "",
  active,
}: {
  target: number;
  decimals?: number;
  prefix?: string;
  active: boolean;
}) {
  const [val, setVal] = useState(target);

  useEffect(() => {
    if (!active) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setVal(target);
      return;
    }
    const duration = 680;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(target * eased);
      if (p < 1) raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [active, target]);

  return (
    <>
      {prefix}
      {val.toFixed(decimals)}
    </>
  );
}

export function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState<"dag" | "monitor" | "report">("dag");

  // Live animated FIG. 01 DAG cycle (paused when user hovers/clicks a node)
  const [dagStep, setDagStep] = useState(3);
  const [dagCycleCount, setDagCycleCount] = useState(0);
  const [dagPaused, setDagPaused] = useState(false);

  const previewSectionRef = useRef<HTMLElement | null>(null);
  const previewInView = useInView(previewSectionRef, { once: true, amount: 0.25 });

  useEffect(() => {
    if (dagPaused) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setDagStep((prev) => {
        const next = (prev + 1) % 6;
        if (next === 0) setDagCycleCount((c) => c + 1);
        return next;
      });
    }, 2200);
    return () => window.clearInterval(timer);
  }, [dagPaused]);

  const showRevisionPulse = dagStep === 4 && dagCycleCount % 2 === 1;

  return (
    <div className="min-h-screen bg-[#F1F2EE] text-[#0E0E0E] selection:bg-[#D9F23A] selection:text-[#0E0E0E]">
      {/* 1. Minimal Sticky Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#D0D3CC] bg-[#F1F2EE]/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <ResearchGridLogo size={22} className="text-[#0E0E0E]" />
            <span className="font-serif text-[19px] font-semibold tracking-tight text-[#0E0E0E]">
              ResearchGrid
            </span>
          </Link>

          <nav aria-label="Landing navigation" className="hidden items-center gap-7 md:flex">
            {[
              { href: "#workflow", label: "Workflow" },
              { href: "#architecture", label: "Architecture" },
              { href: "#verification", label: "Verification" },
            ].map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="text-sm text-[#5A5E57] transition-colors duration-150 hover:text-[#0E0E0E]"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <Link
              href="/workspace"
              className="inline-flex h-9 items-center rounded-[4px] border border-[#D0D3CC] bg-[#FFFFFF] px-3.5 text-xs font-medium text-[#0E0E0E] transition-colors duration-150 hover:border-[#0E0E0E]"
            >
              Open Workspace
            </Link>
            <Link
              href="/new"
              className="group inline-flex h-9 items-center gap-1.5 rounded-[4px] bg-[#0E0E0E] px-4 text-xs font-medium text-[#F1F2EE] transition-colors duration-150 hover:bg-[#262924]"
            >
              Start Research
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </div>

          <button
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((p) => !p)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] border border-[#D0D3CC] bg-[#FFFFFF] text-[#0E0E0E] md:hidden"
          >
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>

        {/* Mobile Drop Drawer */}
        {menuOpen ? (
          <div className="border-t border-[#D0D3CC] bg-[#F1F2EE] px-5 py-4 md:hidden">
            <div className="flex flex-col gap-3">
              {[
                { href: "#workflow", label: "Workflow" },
                { href: "#architecture", label: "Architecture" },
                { href: "#verification", label: "Verification" },
              ].map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="py-1 text-sm text-[#0E0E0E]"
                >
                  {item.label}
                </Link>
              ))}
              <div className="mt-2 flex flex-col gap-2 border-t border-[#D0D3CC] pt-3">
                <Link
                  href="/workspace"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex h-10 items-center justify-center rounded-[4px] border border-[#D0D3CC] bg-[#FFFFFF] text-xs font-medium text-[#0E0E0E]"
                >
                  Open Workspace
                </Link>
                <Link
                  href="/new"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[4px] bg-[#0E0E0E] text-xs font-medium text-[#F1F2EE]"
                >
                  Start Research
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        ) : null}
      </header>

      <main>
        {/* 2. Split Editorial Hero with Animated Harmonic Signal Wave */}
        <section className="relative overflow-hidden">
          <div className="relative z-10 mx-auto grid min-h-[82vh] max-w-7xl items-center gap-12 px-5 py-14 sm:px-8 lg:grid-cols-12 lg:py-16">
            <div className="flex flex-col justify-between space-y-7 lg:col-span-7">
              <div className="space-y-6">
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease: EASE_CAL }}
                  className="inline-flex items-center gap-2 rounded-[4px] border border-[#D0D3CC] bg-[#FFFFFF] px-2.5 py-1 font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#0E0E0E]"
                >
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#D9F23A] ring-1 ring-[#0E0E0E]/30" />
                  7-Agent Scientific Workbench
                </motion.div>

                <motion.h1
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.48, delay: 0.05, ease: EASE_CAL }}
                  className="font-serif text-[44px] font-semibold leading-[1.03] tracking-[-0.025em] text-[#0E0E0E] sm:text-[62px] lg:text-[68px]"
                >
                  Rigorous science, orchestrated across seven specialized agents.
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.1, ease: EASE_CAL }}
                  className="max-w-[54ch] text-[15.5px] leading-[1.6] text-[#5A5E57] sm:text-[16.5px]"
                >
                  From raw CSV and literature DOI verification to deterministic Python
                  statistics, bounded Critic revisions, and a 16-section Markdown report,
                  running locally or on free-tier inference.
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.42, delay: 0.15, ease: EASE_CAL }}
                  className="flex flex-wrap items-center gap-4 pt-1"
                >
                  <Link
                    href="/new"
                    className="group inline-flex h-11 items-center gap-2 rounded-[4px] bg-[#0E0E0E] px-5 text-sm font-medium text-[#F1F2EE] transition-colors duration-150 hover:bg-[#262924]"
                  >
                    Launch New Study
                    <ArrowRight
                      className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </Link>
                  <Link
                    href="/workspace"
                    className="inline-flex h-11 items-center border-b border-[#0E0E0E] text-sm font-medium text-[#0E0E0E] transition-colors duration-150 hover:border-[#5A5E57] hover:text-[#5A5E57]"
                  >
                    Explore Live Workspace
                  </Link>
                </motion.div>
              </div>

              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.5, delay: 0.22 }}
                className="border-t border-[#D0D3CC] pt-4 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#5A5E57] tabular-nums"
              >
                OpenAlex + Crossref DOIs · SciPy / statsmodels · SQLite WAL · Gemini + Groq + Ollama
              </motion.div>
            </div>

            {/* Right Column: Live Animated FIG. 01 DAG Topology */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.12, ease: EASE_CAL }}
              className="lg:col-span-5"
            >
              <div
                className="relative border border-[#D0D3CC] bg-[#F1F2EE]/95 p-4 sm:p-6"
                onMouseLeave={() => setDagPaused(false)}
              >
                <span aria-hidden="true" className="hidden sm:block absolute -left-1.5 -top-1.5 h-3 w-3 border-l border-t border-[#0E0E0E]" />
                <span aria-hidden="true" className="hidden sm:block absolute -right-1.5 -top-1.5 h-3 w-3 border-r border-t border-[#0E0E0E]" />
                <span aria-hidden="true" className="hidden sm:block absolute -bottom-1.5 -left-1.5 h-3 w-3 border-b border-l border-[#0E0E0E]" />
                <span aria-hidden="true" className="hidden sm:block absolute -bottom-1.5 -right-1.5 h-3 w-3 border-b border-r border-[#0E0E0E]" />

                <svg
                  viewBox="0 0 420 430"
                  className="h-auto w-full"
                  role="img"
                  aria-label="Interactive looping DAG topology schematic showing Research Lead splitting into parallel Literature and Data branches, merging into Hypothesis, Experiment, Critic with bounded revision loops, and Final Report."
                >
                  <defs>
                    <pattern id="rg-schematic-dots" width="16" height="16" patternUnits="userSpaceOnUse">
                      <circle cx="1" cy="1" r="0.8" fill="#C4C8BF" />
                    </pattern>
                  </defs>
                  <rect width="420" height="430" fill="url(#rg-schematic-dots)" />

                  {/* Static base connectors */}
                  <g fill="none" stroke="#C4C8BF" strokeWidth="1.2">
                    <path d="M 190 56 V 76 H 96 V 96" />
                    <path d="M 190 56 V 76 H 284 V 96" />
                    <path d="M 96 138 V 158 H 190 V 176" />
                    <path d="M 284 138 V 158 H 190 V 176" />
                    <path d="M 190 218 V 242" />
                    <path d="M 190 284 V 308" />
                    <path d="M 190 350 V 374" />
                  </g>

                  {/* Travelling active connector trace */}
                  <g fill="none" stroke="#0E0E0E" strokeWidth="1.5">
                    {dagStep === 1 ? (
                      <>
                        <path className="rg-svg-flow" d="M 190 56 V 76 H 96 V 96" />
                        <path className="rg-svg-flow" d="M 190 56 V 76 H 284 V 96" />
                      </>
                    ) : null}
                    {dagStep === 2 ? (
                      <>
                        <path className="rg-svg-flow" d="M 96 138 V 158 H 190 V 176" />
                        <path className="rg-svg-flow" d="M 284 138 V 158 H 190 V 176" />
                      </>
                    ) : null}
                    {dagStep === 3 ? <path className="rg-svg-flow" d="M 190 218 V 242" /> : null}
                    {dagStep === 4 ? <path className="rg-svg-flow" d="M 190 284 V 308" /> : null}
                    {dagStep === 5 ? <path className="rg-svg-flow" d="M 190 350 V 374" /> : null}
                  </g>

                  {/* Bounded Critic revision arcs */}
                  <g fill="none" stroke="#A16207" strokeWidth={showRevisionPulse ? "1.8" : "1.15"} strokeDasharray="4 4">
                    <path className={showRevisionPulse ? "rg-svg-flow" : undefined} d="M 272 329 H 336 V 263 H 272" />
                    <path d="M 272 329 H 386 V 197 H 272" opacity="0.6" />
                  </g>
                  <rect x="314" y="288" width="46" height="16" rx="2" fill="#F1F2EE" stroke={showRevisionPulse ? "#A16207" : "#D0D3CC"} />
                  <text x="337" y="299" textAnchor="middle" fontFamily="monospace" fontSize="8" fill="#A16207">rev ≤ 2</text>

                  {/* Parallel label */}
                  <rect x="163" y="68" width="54" height="15" rx="2" fill="#F1F2EE" stroke="#D0D3CC" />
                  <text x="190" y="78.5" textAnchor="middle" fontFamily="monospace" fontSize="7.5" fill="#5A5E57">PARALLEL</text>

                  {/* Interactive cycling nodes */}
                  {DAG_NODES.map((n) => {
                    const active = dagStep === n.step;
                    return (
                      <g
                        key={n.id}
                        className="cursor-pointer"
                        onMouseEnter={() => {
                          setDagPaused(true);
                          setDagStep(n.step);
                        }}
                        onClick={() => {
                          setDagPaused(true);
                          setDagStep(n.step);
                        }}
                      >
                        <rect
                          x={n.x}
                          y={n.y}
                          width="164"
                          height="42"
                          rx="3"
                          fill={active ? "#0E0E0E" : "#FFFFFF"}
                          stroke={active ? "#0E0E0E" : "#D0D3CC"}
                          strokeWidth="1.2"
                          style={{ transition: "fill 220ms ease, stroke 220ms ease" }}
                        />
                        <rect
                          x={n.x}
                          y={n.y}
                          width="3"
                          height="42"
                          fill={active ? "#D9F23A" : "#0E0E0E"}
                          style={{ transition: "fill 220ms ease" }}
                        />
                        <text
                          x={n.x + 14}
                          y={n.y + 25}
                          fontFamily="monospace"
                          fontSize="9"
                          fill={active ? "#D9F23A" : "#5A5E57"}
                        >
                          {n.id}
                        </text>
                        <text
                          x={n.x + 34}
                          y={n.y + 25}
                          fontFamily="sans-serif"
                          fontSize="11"
                          fontWeight="600"
                          fill={active ? "#F1F2EE" : "#0E0E0E"}
                        >
                          {n.label}
                        </text>
                        {active ? (
                          <circle cx={n.x + 150} cy={n.y + 21} r="3" fill="#D9F23A" />
                        ) : null}
                      </g>
                    );
                  })}
                </svg>

                <div className="mt-4 flex items-center justify-between border-t border-[#D0D3CC] pt-3 font-mono text-[10px] uppercase tracking-[0.06em] text-[#5A5E57]">
                  <span className="truncate">Fig. 01: {STAGE_LABELS[dagStep]}</span>
                  <span className="inline-flex shrink-0 items-center gap-1.5">
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full bg-[#D9F23A] ring-1 ring-[#0E0E0E]/30",
                        !dagPaused && "animate-pulse"
                      )}
                    />
                    {dagPaused ? "Paused" : "Cycling"}
                  </span>
                </div>
              </div>
            </motion.div>
          </div>

          {/* High-DPI Oscilloscope Harmonic Interference Ribbon along Hero bottom edge */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-28 sm:h-36">
            <HarmonicWaveCanvas className="h-full w-full opacity-90" />
          </div>
        </section>

        {/* 3. Interactive Obsidian Command Center Preview */}
        <section
          ref={previewSectionRef}
          id="architecture"
          className="bg-[#0E0E0E] px-5 py-20 text-[#F1F2EE] sm:px-8"
        >
          <div className="mx-auto max-w-7xl space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-2">
                <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#8A9490]">
                  The Command Center
                </p>
                <h2 className="font-serif text-3xl font-semibold tracking-tight text-[#F1F2EE] sm:text-4xl">
                  Built like a scientific instrument, not a chatbot.
                </h2>
              </div>
              <span className="inline-flex items-center gap-2 rounded-[4px] border border-[#D9F23A]/40 bg-[#D9F23A]/10 px-2.5 py-1 font-mono text-[11px] font-medium text-[#D9F23A]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#D9F23A]" />
                max_revisions = 2
              </span>
            </div>

            <div className="overflow-hidden rounded-[6px] border border-[#262924] bg-[#141614]">
              {/* Sliding layoutId Active Tab Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262924] px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-1">
                  {PREVIEW_TABS.map((tab) => {
                    const active = previewTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPreviewTab(tab.id)}
                        className={cn(
                          "relative rounded-[4px] px-3 py-1.5 font-mono text-[11px] transition-colors duration-150",
                          active ? "font-medium text-[#0E0E0E]" : "text-[#8A9490] hover:text-[#F1F2EE]"
                        )}
                      >
                        {active ? (
                          <motion.span
                            layoutId="landing-preview-tab"
                            transition={{ type: "spring", stiffness: 460, damping: 36 }}
                            className="absolute inset-0 rounded-[4px] bg-[#D9F23A]"
                          />
                        ) : null}
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[#8A9490]">
                  Preview Specimen
                </span>
              </div>

              {/* Staggered Fade-Slide Preview Body */}
              <div className="p-6 sm:p-8">
                <AnimatePresence mode="wait">
                  {previewTab === "dag" ? (
                    <motion.div
                      key="dag"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.22, ease: EASE_CAL }}
                      className="space-y-6"
                    >
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                        {PIPELINE_STEPS.map((s) => (
                          <div
                            key={s.index}
                            className="rounded-[4px] border border-[#262924] bg-[#0E0E0E] p-3"
                          >
                            <div className="flex items-center justify-between font-mono text-[10px] text-[#8A9490]">
                              <span>{s.index}</span>
                              <span className="h-1.5 w-1.5 rounded-full bg-[#D9F23A]" />
                            </div>
                            <div className="mt-2 text-xs font-semibold text-[#F1F2EE]">{s.name}</div>
                            <div className="mt-0.5 font-mono text-[9.5px] text-[#8A9490]">
                              {s.tag ?? "seq"}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 divide-y divide-[#262924] rounded-[4px] border border-[#262924] bg-[#0E0E0E] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                        <div className="p-4">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8A9490]">
                            Method
                          </div>
                          <div className="mt-1 font-mono text-sm font-medium text-[#F1F2EE]">
                            OLS Regression (HC3)
                          </div>
                        </div>
                        <div className="p-4">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8A9490]">
                            p-value
                          </div>
                          <div className="mt-1 font-mono text-sm font-medium tabular-nums text-[#F1F2EE]">
                            <CountUpMetric target={0.0024} decimals={4} active={previewInView} />
                          </div>
                        </div>
                        <div className="p-4">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8A9490]">
                            R²
                          </div>
                          <div className="mt-1 font-mono text-sm font-medium tabular-nums text-[#F1F2EE]">
                            <CountUpMetric target={0.28} decimals={2} active={previewInView} />
                          </div>
                        </div>
                        <div className="p-4">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8A9490]">
                            Sample
                          </div>
                          <div className="mt-1 font-mono text-sm font-medium tabular-nums text-[#F1F2EE]">
                            <CountUpMetric target={395} decimals={0} prefix="n = " active={previewInView} />
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  ) : previewTab === "monitor" ? (
                    <motion.div
                      key="monitor"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.22, ease: EASE_CAL }}
                      className="divide-y divide-[#262924] rounded-[4px] border border-[#262924] bg-[#0E0E0E] font-mono text-xs"
                    >
                      {[
                        { seq: "#01", agent: "research_lead", msg: "Produced plan with 3 objectives.", time: "13:12:04" },
                        { seq: "#02", agent: "literature", msg: "Retrieved 8 OpenAlex records (parallel).", time: "13:12:06" },
                        { seq: "#03", agent: "data", msg: "Profiled dataset (15×3, 0 missing).", time: "13:12:06" },
                        { seq: "#04", agent: "experiment", msg: "Executed deterministic SciPy tests.", time: "13:12:11" },
                        { seq: "#05", agent: "critic", msg: "Revision requested (1/2): assumption checks.", time: "13:12:14" },
                      ].map((row) => (
                        <div key={row.seq} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                          <div className="flex items-center gap-3">
                            <span className="text-[#D9F23A]">{row.seq}</span>
                            <span className="text-[#F1F2EE]">{row.agent}</span>
                            <span className="text-[#8A9490]">{row.msg}</span>
                          </div>
                          <span className="tabular-nums text-[#8A9490]">{row.time}</span>
                        </div>
                      ))}
                    </motion.div>
                  ) : (
                    <motion.div
                      key="report"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.22, ease: EASE_CAL }}
                      className="grid gap-6 rounded-[4px] border border-[#262924] bg-[#0E0E0E] p-6 md:grid-cols-12"
                    >
                      <div className="space-y-2 md:col-span-8">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-[#D9F23A]">
                          10. Experimental Results
                        </div>
                        <p className="font-serif text-lg leading-relaxed text-[#F1F2EE]">
                          Observed statistical association is evaluated against planned{" "}
                          <span className="font-mono text-sm">alpha = 0.05</span> with full
                          reproducibility metadata and immutable scholarly references{" "}
                          <span className="rounded border border-[#262924] bg-[#141614] px-1.5 py-0.5 font-mono text-[11px] text-[#D9F23A]">
                            [SRC_001]
                          </span>
                          .
                        </p>
                      </div>
                      <div className="space-y-1.5 border-t border-[#262924] pt-4 font-mono text-[11px] text-[#8A9490] md:col-span-4 md:border-l md:border-t-0 md:pl-5 md:pt-0">
                        <div className="text-[#F1F2EE]">01 Title &amp; Metadata</div>
                        <div>08 Formulated Hypotheses</div>
                        <div>11 Assumption Checks</div>
                        <div>13 Critic &amp; Revisions</div>
                        <div>16 References &amp; SHA-256</div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </section>

        {/* 4. The 7-Stage Pipeline (Swiss Specimen Grid with Scroll Reveal & Hover Inversion) */}
        <section id="workflow" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#5A5E57]">
                Workflow Topology
              </p>
              <h2 className="font-serif text-3xl font-semibold tracking-tight text-[#0E0E0E] sm:text-4xl">
                The seven-stage research pipeline
              </h2>
            </div>
            <Link
              href="/dashboard"
              className="group inline-flex items-center gap-1 font-mono text-xs text-[#0E0E0E] underline underline-offset-4 hover:text-[#5A5E57]"
            >
              Open Command Center
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </div>

          <div className="grid grid-cols-1 border-l border-t border-[#D0D3CC] sm:grid-cols-2 lg:grid-cols-4">
            {PIPELINE_STEPS.map((step, i) => (
              <motion.div
                key={step.index}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.36, delay: i * 0.04, ease: EASE_CAL }}
                className="group flex flex-col justify-between border-b border-r border-[#D0D3CC] bg-[#FFFFFF] p-5 transition-colors duration-150 hover:bg-[#F7F8F5]"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium tabular-nums text-[#5A5E57]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#D0D3CC] transition-colors duration-150 group-hover:bg-[#D9F23A] group-hover:ring-1 group-hover:ring-[#0E0E0E]/30" />
                      {step.index}
                    </span>
                    {step.tag ? (
                      <span className="rounded-[3px] border border-[#D0D3CC] bg-[#F1F2EE] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[#0E0E0E] transition-colors duration-150 group-hover:border-[#0E0E0E] group-hover:bg-[#0E0E0E] group-hover:text-[#D9F23A]">
                        {step.tag}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2.5">
                    <AgentAvatar agentId={step.agentId} size="sm" variant="portrait" />
                    <div>
                      <h3 className="text-[14px] font-semibold text-[#0E0E0E]">
                        {step.name}
                      </h3>
                      <p className="font-mono text-[10px] text-[#5A5E57]">{step.code}</p>
                    </div>
                  </div>
                  <p className="text-[13px] leading-relaxed text-[#5A5E57]">
                    {step.description}
                  </p>
                </div>
              </motion.div>
            ))}

            <Link
              href="/new"
              className="group flex flex-col justify-between border-b border-r border-[#D0D3CC] bg-[#0E0E0E] p-5 text-[#F1F2EE] transition-colors duration-150 hover:bg-[#191B18]"
            >
              <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#D9F23A]">
                Start
              </span>
              <div className="space-y-2">
                <div className="font-serif text-xl font-semibold">Run your own dataset</div>
                <div className="inline-flex items-center gap-1.5 font-mono text-xs text-[#D9F23A]">
                  Launch New Study
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </div>
              </div>
            </Link>
          </div>
        </section>

        {/* 5. Integrity & Trust Architecture */}
        <section id="verification" className="border-t border-[#D0D3CC] bg-[#FFFFFF] px-5 py-20 sm:px-8">
          <div className="mx-auto max-w-7xl">
            <div className="mb-10 max-w-2xl space-y-2">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#5A5E57]">
                Verification Architecture
              </p>
              <h2 className="font-serif text-3xl font-semibold tracking-tight text-[#0E0E0E] sm:text-4xl">
                Why trust this over a generic LLM wrapper?
              </h2>
            </div>

            <div className="grid grid-cols-1 divide-y divide-[#D0D3CC] border-y border-[#D0D3CC] md:grid-cols-3 md:divide-x md:divide-y-0">
              {[
                {
                  index: "01",
                  title: "Immutable Citations ([SRC_###])",
                  body: "Every scholarly claim traces directly to a deduplicated OpenAlex/Crossref DOI registry with zero hallucinated references.",
                },
                {
                  index: "02",
                  title: "Deterministic Statistics",
                  body: "Allowlisted Python scripts run via SciPy and statsmodels with zero arbitrary LLM code execution.",
                },
                {
                  index: "03",
                  title: "Zero-Cost, Local-First Stack",
                  body: "Powered by Google Gemini free tier, Groq fallback, and local Ollama offline inference with SQLite WAL persistence and no paid API keys in the browser.",
                },
              ].map((item, i) => (
                <motion.div
                  key={item.index}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.36, delay: i * 0.06, ease: EASE_CAL }}
                  className="space-y-3 py-8 md:px-6 md:first:pl-0 md:last:pr-0"
                >
                  <span className="font-mono text-[11px] font-medium tabular-nums text-[#5A5E57]">
                    {item.index}
                  </span>
                  <h3 className="text-[16px] font-semibold tracking-tight text-[#0E0E0E]">
                    {item.title}
                  </h3>
                  <p className="text-[14px] leading-relaxed text-[#5A5E57]">{item.body}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* 6. Editorial CTA & Minimal Footer */}
      <section className="bg-[#0E0E0E] px-5 py-20 text-[#F1F2EE] sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 sm:flex-row sm:items-end">
          <div className="space-y-3">
            <h2 className="font-serif text-4xl font-semibold tracking-tight text-[#F1F2EE] sm:text-5xl">
              Ready to run your next study?
            </h2>
            <p className="max-w-lg text-sm text-[#8A9490]">
              Upload a CSV dataset, formulate your research question, and observe seven
              specialized agents execute transparently from hypothesis to final report.
            </p>
          </div>
          <Link
            href="/new"
            className="group inline-flex h-12 shrink-0 items-center gap-2 rounded-[4px] bg-[#D9F23A] px-6 text-sm font-semibold text-[#0E0E0E] transition-colors duration-150 hover:bg-[#c8e030]"
          >
            Start New Research
            <ArrowRight
              className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
        </div>

        <footer className="mx-auto mt-16 flex max-w-7xl flex-wrap items-center justify-between gap-4 border-t border-[#262924] pt-6 text-xs text-[#8A9490]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-serif text-sm font-semibold text-[#F1F2EE]">
              ResearchGrid
            </span>
            <span className="font-mono text-[10.5px]">
              NASSCOM Generative AI Global Certification · Team Abstract Crew
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-mono text-[11px]">
            <Link href="/dashboard" className="hover:text-[#F1F2EE]">
              Dashboard
            </Link>
            <Link href="/workspace" className="hover:text-[#F1F2EE]">
              Workspace
            </Link>
            <Link href="/history" className="hover:text-[#F1F2EE]">
              History
            </Link>
            <Link href="/settings" className="hover:text-[#F1F2EE]">
              Settings
            </Link>
            <span className="inline-flex items-center gap-1.5 text-[#F1F2EE]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#D9F23A]" />
              System Online
            </span>
          </div>
        </footer>
      </section>
    </div>
  );
}
