"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Check,
  Compass,
  FileText,
  FlaskConical,
  Lightbulb,
  Loader2,
  ShieldAlert,
  X,
} from "lucide-react";
import { AGENT_MAP } from "@/lib/agents";
import { cn } from "@/lib/utils";
import type { AgentId, AgentStatus } from "@/types/research";

export type AgentAvatarSize = "xs" | "sm" | "md" | "lg" | "showcase";

const SIZE_PX: Record<AgentAvatarSize, number> = {
  xs: 24,
  sm: 32,
  md: 48,
  lg: 84,
  showcase: 124,
};

const FALLBACK_ICON: Record<AgentId, typeof Compass> = {
  research_lead: Compass,
  literature: BookOpen,
  data: BarChart3,
  hypothesis: Lightbulb,
  experiment: FlaskConical,
  critic: ShieldAlert,
  report: FileText,
};

export interface AgentAvatarProps {
  agentId: AgentId;
  size?: AgentAvatarSize;
  variant?: "portrait" | "full";
  status?: AgentStatus;
  showStatusDot?: boolean;
  animate?: boolean;
  className?: string;
  onClick?: () => void;
}

export function AgentAvatar({
  agentId,
  size = "md",
  variant = "portrait",
  status,
  showStatusDot = false,
  animate = true,
  className,
  onClick,
}: AgentAvatarProps) {
  const [imgError, setImgError] = useState(false);
  const agent = AGENT_MAP[agentId];
  const px = SIZE_PX[size];
  const FallbackIcon = FALLBACK_ICON[agentId];

  const isRunning = status === "RUNNING";
  const isCompleted = status === "COMPLETED";
  const isRevision = status === "REVISION_REQUIRED";
  const isFailed = status === "FAILED";
  const isMuted = status === "SKIPPED";

  const frameClass = cn(
    "relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden border bg-white transition-transform duration-200",
    variant === "portrait" ? "rounded-full" : "rounded-2xl",
    isRunning && animate && "rg-avatar-running",
    isMuted && "opacity-55 grayscale",
    onClick && "cursor-pointer hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)]",
    className
  );

  const borderStyle = {
    width: px,
    height: px,
    borderColor: isRunning
      ? agent.accentColor
      : isFailed
        ? "#DC2626"
        : isRevision
          ? "#D97706"
          : isCompleted
            ? "#059669"
            : "var(--rg-border)",
    boxShadow:
      isRunning && animate
        ? `0 0 0 3px ${agent.accentColor}26, 0 6px 16px -6px ${agent.accentColor}55`
        : undefined,
  };

  const inner = imgError ? (
    <div
      className="flex h-full w-full items-center justify-center"
      style={{ backgroundColor: `${agent.accentColor}18`, color: agent.accentColor }}
    >
      <FallbackIcon style={{ width: Math.round(px * 0.48), height: Math.round(px * 0.48) }} aria-hidden="true" />
    </div>
  ) : (
    // Using native <img> for local static PNG avatars keeps sizing exact & avoids next/image optimization issues
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={agent.avatarPath}
      alt={agent.altText}
      width={px}
      height={px}
      loading="lazy"
      decoding="async"
      onError={() => setImgError(true)}
      className={cn(
        "h-full w-full object-contain",
        variant === "portrait" ? "scale-125 object-top pt-1" : "p-0.5"
      )}
    />
  );

  const dotSize = px >= 80 ? "h-5 w-5" : px >= 40 ? "h-4 w-4" : "h-3 w-3";
  const statusBadge = showStatusDot && status ? (
    <span
      title={status}
      aria-label={`${agent.name} status: ${status}`}
      className={cn(
        "absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full border-2 border-white text-white shadow-xs",
        dotSize,
        isCompleted && "bg-emerald-600",
        isRunning && "bg-sky-600",
        isRevision && "bg-amber-500",
        isFailed && "bg-rose-600",
        (!status || status === "PENDING" || status === "SKIPPED") && "bg-slate-400"
      )}
    >
      {isCompleted ? <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" /> : null}
      {isRunning ? <Loader2 className="h-2.5 w-2.5 animate-spin" aria-hidden="true" /> : null}
      {isRevision ? <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" /> : null}
      {isFailed ? <X className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" /> : null}
    </span>
  ) : null;

  const wrapper = (
    <span className="relative inline-flex shrink-0" style={{ width: px, height: px }}>
      <span className={frameClass} style={borderStyle}>
        {inner}
      </span>
      {statusBadge}
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`Inspect ${agent.name} (${agent.nickname})`}
        className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)]"
      >
        {wrapper}
      </button>
    );
  }

  return wrapper;
}
