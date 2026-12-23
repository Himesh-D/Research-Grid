import { cn } from "@/lib/utils";

/**
 * Official ResearchGrid 2x2 grid emblem matching frontend/src/app/icon.svg
 * and favicon.ico. Single source of truth used across AppShell, mobile drawer,
 * and the landing page.
 */
export function ResearchGridLogo({
  size = 24,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="6" fill="#141918" />
      <rect x="7" y="7" width="7" height="7" rx="1" fill="#2FA39A" />
      <rect x="18" y="7" width="7" height="7" rx="1" fill="#E6EAE8" fillOpacity="0.78" />
      <rect x="7" y="18" width="7" height="7" rx="1" fill="#E6EAE8" fillOpacity="0.78" />
      <rect x="18" y="18" width="7" height="7" rx="1" fill="#2FA39A" />
    </svg>
  );
}

/** Scientifically inspired orbital loading indicator matching the Research Grid mark. */
export function OrbitalLoader({
  size = 36,
  label = "Loading",
  className,
}: {
  size?: number;
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-label={label}
      className={cn("inline-flex items-center gap-2.5", className)}
    >
      <span
        className="relative inline-flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <span className="absolute inset-0 rounded-full border border-[var(--rg-border)]" />
        <span className="rg-loader-orbit absolute inset-0 rounded-full border-2 border-transparent border-t-[var(--rg-accent)] border-r-[var(--rg-accent-cyan)]" />
        <span
          className="rounded-full"
          style={{
            width: Math.max(8, size * 0.28),
            height: Math.max(8, size * 0.28),
            background:
              "radial-gradient(circle at 35% 30%, var(--rg-nuc-core-top), var(--rg-accent) 62%, var(--rg-nuc-core-deep))",
          }}
        />
      </span>
      <span className="sr-only">{label}</span>
    </div>
  );
}
