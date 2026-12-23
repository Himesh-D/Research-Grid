"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";

interface AnimatedCounterProps {
  /** Target real numerical value from application state */
  value: number;
  /** Whether this section has entered the viewport for its one-time initial reveal */
  active: boolean;
  /** Optional suffix such as "%" */
  suffix?: string;
  /** Optional duration in ms (auto-scaled gently when omitted) */
  durationMs?: number;
  className?: string;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Eased numerical counter separating visual animation state from real data.
 * - Stays at 0 until `active` becomes true on initial viewport reveal.
 * - Counts smoothly from 0 -> `value` once.
 * - On subsequent live updates while mounted, tweens smoothly from the
 *   previous displayed value -> new `value` without restarting from 0.
 * - Respects prefers-reduced-motion.
 */
export function AnimatedCounter({
  value,
  active,
  suffix = "",
  durationMs,
  className,
}: AnimatedCounterProps) {
  const prefersReducedMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(0);
  const lastTargetRef = useRef<number | null>(null);
  const hasRevealedRef = useRef(false);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    if (!active) return;

    const fromValue = hasRevealedRef.current ? (lastTargetRef.current ?? 0) : 0;
    const toValue = Number.isFinite(value) ? value : 0;

    // Skip animation if already revealed with identical value
    if (hasRevealedRef.current && lastTargetRef.current === toValue) {
      return;
    }

    hasRevealedRef.current = true;
    lastTargetRef.current = toValue;

    if (prefersReducedMotion || fromValue === toValue) {
      setDisplayValue(toValue);
      return;
    }

    const delta = Math.abs(toValue - fromValue);
    const resolvedDuration =
      durationMs ?? Math.min(1150, Math.max(480, 420 + delta * 14));

    const startTime = performance.now();

    function tick(now: number) {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / resolvedDuration, 1);
      const eased = easeOutCubic(progress);
      setDisplayValue(Math.round(fromValue + (toValue - fromValue) * eased));

      if (progress < 1) {
        frameRef.current = window.requestAnimationFrame(tick);
      } else {
        setDisplayValue(toValue);
        frameRef.current = null;
      }
    }

    frameRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [active, value, durationMs, prefersReducedMotion]);

  return (
    <span className={className}>
      {displayValue}
      {suffix}
    </span>
  );
}
