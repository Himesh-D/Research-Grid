"use client";

import { useEffect, useRef } from "react";

/**
 * Lightweight, high-DPI HTML5 Canvas rendering two intersecting harmonic
 * sine-wave interference ribbons inspired by a calibrated oscilloscope.
 *
 * - Pauses automatically when scrolled off-screen via IntersectionObserver.
 * - Renders a single crisp static frame when `prefers-reduced-motion: reduce`.
 * - Smoothly dampens cursor movement (zero jitter).
 */
export function HarmonicWaveCanvas({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let isVisible = true;
    let width = 0;
    let height = 0;
    let phase = 0;

    // Smoothly dampened pointer coordinates (normalized -1..1)
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      const midY = height * 0.56;
      const ampBase = Math.min(height * 0.32, 46);
      const strandCount = 24;
      const steps = Math.max(80, Math.floor(width / 10));
      const freqBoost = 1 + curX * 0.14;
      const ampBoost = 1 + curY * 0.18;

      // Two intersecting multi-strand harmonic ribbons
      for (let s = 0; s < strandCount; s++) {
        const norm = s / (strandCount - 1); // 0..1
        const spread = (norm - 0.5) * 1.15;
        const alpha = 0.08 + (1 - Math.abs(norm - 0.5) * 2) * 0.17;

        // Ribbon A
        ctx.beginPath();
        ctx.strokeStyle = `rgba(14, 14, 14, ${alpha.toFixed(3)})`;
        ctx.lineWidth = s === 12 ? 1.1 : 0.7;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const x = u * width;
          const envelope = Math.sin(u * Math.PI);
          const y =
            midY +
            Math.sin(u * Math.PI * 2.6 * freqBoost + t * 0.9 + spread * 1.8) *
              ampBase *
              ampBoost *
              envelope +
            Math.sin(u * Math.PI * 5.2 - t * 0.45 + norm * 2.0) * 6 * envelope;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Ribbon B (counter-phase harmonic interference)
        if (s % 2 === 0) {
          ctx.beginPath();
          ctx.strokeStyle = `rgba(14, 14, 14, ${(alpha * 0.85).toFixed(3)})`;
          ctx.lineWidth = 0.65;
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const x = u * width;
            const envelope = Math.sin(u * Math.PI);
            const y =
              midY +
              Math.cos(u * Math.PI * 2.2 * freqBoost - t * 0.75 + spread * 2.1) *
                ampBase *
                0.85 *
                envelope;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }

      // Surgical electric chartreuse crest trace
      ctx.beginPath();
      ctx.strokeStyle = "#D9F23A";
      ctx.lineWidth = 1.65;
      const peakDots: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = u * width;
        const envelope = Math.sin(u * Math.PI);
        const y =
          midY +
          Math.sin(u * Math.PI * 2.6 * freqBoost + t * 0.9) *
            ampBase *
            ampBoost *
            envelope;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);

        if (i === Math.floor(((t * 0.14) % 0.84 + 0.08) * steps)) {
          peakDots.push({ x, y });
        }
        if (i === Math.floor((((t * 0.14 + 0.45) % 0.84) + 0.08) * steps)) {
          peakDots.push({ x, y });
        }
      }
      ctx.stroke();

      // Travelling signal dots along the crest
      for (const dot of peakDots) {
        ctx.beginPath();
        ctx.fillStyle = "#0E0E0E";
        ctx.arc(dot.x, dot.y, 3.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.fillStyle = "#D9F23A";
        ctx.arc(dot.x, dot.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      targetX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      targetY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    };

    resize();
    drawFrame(1.2);

    window.addEventListener("resize", resize);
    if (!prefersReduced) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
    }

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              isVisible = Boolean(entries[0]?.isIntersecting);
            },
            { threshold: 0.01 }
          )
        : null;
    observer?.observe(canvas);

    const tick = () => {
      if (!prefersReduced && isVisible) {
        phase += 0.016;
        curX += (targetX - curX) * 0.045;
        curY += (targetY - curY) * 0.045;
        drawFrame(phase);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    if (!prefersReduced) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      observer?.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className ?? "pointer-events-none h-full w-full"}
    />
  );
}
