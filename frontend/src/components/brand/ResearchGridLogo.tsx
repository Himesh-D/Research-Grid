import { cn } from "@/lib/utils";

/**
 * Clean open orbital/nucleus Research Grid logo matching the reference brand mark.
 * Three intersecting thin elliptical orbits around a subtle central nucleus dot.
 * Single source of truth used in sidebar, mobile header, and OrbitalLoader.
 */
export function ResearchGridLogo({
  size = 38,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      {/* Three symmetrical intersecting orbital rings */}
      <ellipse
        cx="22"
        cy="22"
        rx="17"
        ry="7"
        transform="rotate(0 22 22)"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeOpacity="0.92"
      />
      <ellipse
        cx="22"
        cy="22"
        rx="17"
        ry="7"
        transform="rotate(60 22 22)"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeOpacity="0.92"
      />
      <ellipse
        cx="22"
        cy="22"
        rx="17"
        ry="7"
        transform="rotate(120 22 22)"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeOpacity="0.92"
      />
      {/* Central nucleus */}
      <circle cx="22" cy="22" r="2.6" fill="var(--rg-accent)" />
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
