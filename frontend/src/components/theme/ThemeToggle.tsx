"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme/ThemeProvider";

export function ThemeToggle() {
  const { theme, mounted, toggleTheme } = useTheme();
  const isDark = mounted ? theme === "dark" : false;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      disabled={!mounted}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Dark mode active (switch to light)" : "Light mode active (switch to dark)"}
      aria-pressed={isDark}
      className="relative inline-flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl border transition-all duration-200 hover:-translate-y-px hover:border-[var(--rg-accent)] active:translate-y-0 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rg-accent)] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
      style={{
        backgroundColor: "var(--rg-toggle-bg)",
        borderColor: "var(--rg-toggle-border)",
        boxShadow: "var(--rg-toggle-shadow)",
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-[2px] rounded-[10px] opacity-90"
        style={{
          backgroundColor: isDark
            ? "rgba(89, 201, 234, 0.14)"
            : "rgba(81, 70, 216, 0.10)",
        }}
      />
      <AnimatePresence mode="wait" initial={false}>
        {isDark ? (
          <motion.span
            key="sun"
            initial={{ rotate: -80, opacity: 0, scale: 0.68 }}
            animate={{ rotate: 0, opacity: 1, scale: 1 }}
            exit={{ rotate: 80, opacity: 0, scale: 0.68 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex items-center justify-center text-[#59C9EA]"
          >
            <Sun className="h-[16px] w-[16px]" strokeWidth={2.1} aria-hidden="true" />
          </motion.span>
        ) : (
          <motion.span
            key="moon"
            initial={{ rotate: 80, opacity: 0, scale: 0.68 }}
            animate={{ rotate: 0, opacity: 1, scale: 1 }}
            exit={{ rotate: -80, opacity: 0, scale: 0.68 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex items-center justify-center text-[#5146D8]"
          >
            <Moon className="h-[16px] w-[16px]" strokeWidth={2.1} aria-hidden="true" />
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}
