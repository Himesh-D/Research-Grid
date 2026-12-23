"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  badge?: string;
  disabled?: boolean;
}

interface SelectDropdownProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options: SelectOption<T>[];
  placeholder?: string;
  id?: string;
  ariaLabel?: string;
  disabled?: boolean;
  size?: "sm" | "md" | "lg";
  align?: "left" | "right";
  className?: string;
  menuClassName?: string;
  fullWidth?: boolean;
}

const SIZE_STYLES = {
  sm: "h-8 px-2.5 text-xs",
  md: "h-9 px-3 text-xs",
  lg: "h-10 px-3 text-[13.5px]",
} as const;

export function SelectDropdown<T extends string = string>({
  value,
  onChange,
  options,
  placeholder = "Select an option",
  id,
  ariaLabel,
  disabled = false,
  size = "md",
  align = "left",
  className,
  menuClassName,
  fullWidth = false,
}: SelectDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const generatedId = useId();
  const listboxId = `${id ?? generatedId}-listbox`;

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      const idx = options.findIndex((o) => o.value === value && !o.disabled);
      setActiveIndex(idx >= 0 ? idx : options.findIndex((o) => !o.disabled));
    }
  }, [open, options, value]);

  function findNextEnabled(start: number, step: 1 | -1): number {
    if (options.length === 0) return -1;
    let idx = start;
    for (let i = 0; i < options.length; i++) {
      idx = (idx + step + options.length) % options.length;
      if (!options[idx].disabled) return idx;
    }
    return -1;
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;

    if (!open) {
      if (
        event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Enter" ||
        event.key === " "
      ) {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => findNextEnabled(prev, 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => findNextEnabled(prev, -1));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(options.findIndex((o) => !o.disabled));
    } else if (event.key === "End") {
      event.preventDefault();
      for (let i = options.length - 1; i >= 0; i--) {
        if (!options[i].disabled) {
          setActiveIndex(i);
          break;
        }
      }
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const chosen = options[activeIndex];
      if (chosen && !chosen.disabled) {
        onChange(chosen.value);
        setOpen(false);
      }
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div
      ref={containerRef}
      className={cn("relative inline-block", fullWidth && "w-full")}
    >
      <button
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={cn(
          "flex items-center justify-between gap-2 rounded-[6px] border border-[var(--rg-border-strong)] bg-[var(--rg-surface)] font-sans text-left text-[var(--rg-text)] shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition-colors duration-150",
          "hover:border-[var(--rg-accent)] hover:bg-[var(--rg-elevated)]/60",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--rg-accent)]",
          open && "border-[var(--rg-accent)] ring-2 ring-[var(--rg-accent)]/20 bg-[var(--rg-surface)]",
          disabled && "cursor-not-allowed opacity-50",
          SIZE_STYLES[size],
          fullWidth ? "w-full" : "min-w-[140px]",
          className
        )}
      >
        <span
          className={cn(
            "truncate font-medium",
            !selectedOption && "font-normal text-[var(--rg-muted)]"
          )}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-[var(--rg-text)]/70 transition-transform duration-150",
            open && "rotate-180 text-[var(--rg-accent)]"
          )}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {open ? (
          <motion.ul
            ref={listRef}
            id={listboxId}
            role="listbox"
            initial={{ opacity: 0, y: -4, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -3, scale: 0.99 }}
            transition={{ duration: 0.13, ease: [0.22, 1, 0.36, 1] }}
            style={{ backgroundColor: "var(--rg-surface)" }}
            className={cn(
              "absolute z-[60] mt-1.5 max-h-64 min-w-full overflow-y-auto rounded-[8px] border border-[var(--rg-border-strong)] p-1.5 shadow-[0_14px_34px_rgba(0,0,0,0.18)] ring-1 ring-black/5 dark:shadow-[0_16px_40px_rgba(0,0,0,0.65)] dark:ring-white/10",
              align === "right" ? "right-0" : "left-0",
              menuClassName
            )}
          >
            {options.length === 0 ? (
              <li className="px-2.5 py-2 text-xs text-[var(--rg-muted)]">
                No options available
              </li>
            ) : (
              options.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isActive = idx === activeIndex;
                return (
                  <li
                    key={opt.value}
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={opt.disabled}
                    onMouseEnter={() => {
                      if (!opt.disabled) setActiveIndex(idx);
                    }}
                    onClick={() => {
                      if (opt.disabled) return;
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex cursor-pointer items-center justify-between gap-2.5 rounded-[5px] px-2.5 py-1.5 text-left transition-colors duration-100",
                      opt.disabled && "cursor-not-allowed opacity-40",
                      isSelected
                        ? "bg-[var(--rg-accent-soft)] text-[var(--rg-text)]"
                        : isActive && !opt.disabled
                          ? "bg-[var(--rg-elevated)] text-[var(--rg-text)]"
                          : "text-[var(--rg-text)]"
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "truncate text-xs",
                            isSelected ? "font-semibold" : "font-medium"
                          )}
                        >
                          {opt.label}
                        </span>
                        {opt.badge ? (
                          <span className="shrink-0 rounded-[4px] border border-[var(--rg-border)] bg-[var(--rg-elevated)] px-1.5 py-0.5 font-mono text-[9.5px] text-[var(--rg-muted)]">
                            {opt.badge}
                          </span>
                        ) : null}
                      </div>
                      {opt.description ? (
                        <p className="mt-0.5 truncate text-[11px] text-[var(--rg-muted)]">
                          {opt.description}
                        </p>
                      ) : null}
                    </div>
                    {isSelected ? (
                      <Check
                        className="h-3.5 w-3.5 shrink-0 text-[var(--rg-accent)]"
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                    ) : null}
                  </li>
                );
              })
            )}
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
