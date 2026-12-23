"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, type ReactNode } from "react";
import { useTheme } from "@/components/theme/ThemeProvider";
import { cn } from "@/lib/utils";

const OrbitalNucleusScene = dynamic(
  () =>
    import("@/components/dashboard/OrbitalNucleusScene").then(
      (mod) => mod.OrbitalNucleusScene
    ),
  { ssr: false }
);

class WebGLErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: ReactNode; children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function NucleusFallback() {
  return (
    <div
      className="relative flex h-full w-full items-center justify-center"
      aria-hidden="true"
    >
      <div
        className="h-[40%] w-[40%] rounded-full"
        style={{
          background:
            "radial-gradient(circle at 34% 28%, var(--rg-nuc-core-top) 0%, var(--rg-accent) 48%, var(--rg-nuc-core-deep) 92%)",
          boxShadow: "0 0 36px var(--rg-nuc-halo-1)",
        }}
      />
      <div
        className="absolute h-[76%] w-[76%] rounded-full border"
        style={{
          borderColor: "var(--rg-border-accent)",
          transform: "rotate(-20deg) scaleY(0.42)",
        }}
      />
      <div
        className="absolute h-[72%] w-[72%] rounded-full border"
        style={{
          borderColor: "var(--rg-accent-cyan)",
          opacity: 0.55,
          transform: "rotate(28deg) scaleY(0.42)",
        }}
      />
    </div>
  );
}

/**
 * Hero-mounted 3D Orbital Nucleus powered by Three.js + React Three Fiber.
 * Adapts lighting and materials smoothly between Light and Dark themes,
 * respects prefers-reduced-motion, and degrades gracefully if WebGL is unavailable.
 */
export function OrbitalNucleus({ className }: { className?: string }) {
  const { theme, mounted } = useTheme();
  const [reducedMotion, setReducedMotion] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const fallback = <NucleusFallback />;

  return (
    <div
      className={cn(
        "relative flex aspect-square w-full max-w-[280px] select-none items-center justify-center sm:max-w-[310px] lg:max-w-[332px]",
        className
      )}
      role="img"
      aria-label="Interactive 3D orbital nucleus representing Research Grid's seven collaborating AI agents"
    >
      {/* Subtle restrained atmospheric aura behind the 3D WebGL stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-[8%] rounded-full opacity-55 blur-3xl"
        style={{
          background:
            "radial-gradient(circle at 50% 48%, var(--rg-nuc-halo-1) 0%, var(--rg-nuc-halo-2) 42%, transparent 72%)",
        }}
      />

      {/* Fine concentric calibration arcs matching the scientific backdrop */}
      <svg
        viewBox="0 0 400 400"
        fill="none"
        className="pointer-events-none absolute -inset-[8%] h-[116%] w-[116%] opacity-75"
        aria-hidden="true"
      >
        <circle cx="200" cy="200" r="190" stroke="var(--rg-hero-arc)" strokeWidth="0.9" />
        <circle cx="200" cy="200" r="158" stroke="var(--rg-hero-arc-soft)" strokeWidth="0.85" />
        <circle
          cx="200"
          cy="200"
          r="128"
          stroke="var(--rg-hero-arc)"
          strokeWidth="0.75"
          strokeDasharray="2 7"
        />
      </svg>

      {/* Real-time 3D WebGL Canvas */}
      <div className="relative z-10 h-full w-full">
        {mounted && !webglFailed ? (
          <WebGLErrorBoundary fallback={fallback}>
            <OrbitalNucleusScene
              theme={theme}
              reducedMotion={reducedMotion}
              onContextError={() => setWebglFailed(true)}
            />
          </WebGLErrorBoundary>
        ) : (
          fallback
        )}
      </div>
    </div>
  );
}
