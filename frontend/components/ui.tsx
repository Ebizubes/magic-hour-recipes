"use client";

import { animate, useMotionValue, useMotionValueEvent, useReducedMotion } from "framer-motion";
import { forwardRef, useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const base =
  "relative inline-flex select-none items-center justify-center gap-1.5 whitespace-nowrap border text-[12.5px] font-medium tracking-[-0.005em] " +
  "transition-[background-color,border-color,color,transform,box-shadow] duration-150 ease-[var(--ease-out)] " +
  "active:translate-y-px disabled:pointer-events-none disabled:opacity-40 focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent-2";

const variants: Record<Variant, string> = {
  primary:
    "border-accent-2/60 bg-accent text-white hover:bg-[#9a70f8] hover:border-accent-3/80 " +
    "shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_0_0_1px_rgba(139,92,246,0.15)] active:bg-[#7c4ff0] active:shadow-[inset_0_1px_2px_rgba(0,0,0,0.3)]",
  secondary: "border-line-2 bg-raised text-fg hover:border-line-3 hover:bg-[#17171b] active:bg-[#101013]",
  ghost: "border-transparent bg-transparent text-fg-2 hover:text-fg hover:bg-white/[0.04] hover:border-line",
  danger: "border-danger/40 bg-danger/10 text-[#ff9aa0] hover:border-danger/70 hover:bg-danger/15",
};

const sizes = { sm: "h-7 px-2.5", md: "h-8 px-3", lg: "h-9 px-4" } as const;

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: keyof typeof sizes }
>(function Button({ variant = "secondary", size = "md", className = "", ...rest }, ref) {
  return <button ref={ref} className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...rest} />;
});

export function Kbd({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={`inline-flex h-4 min-w-4 items-center justify-center border border-current/25 px-1 font-mono text-[9.5px] leading-none opacity-70 ${className}`}
    >
      {children}
    </kbd>
  );
}

export function Label({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`label ${className}`}>{children}</div>;
}

export function Tag({ children, tone = "default", className = "" }: { children: ReactNode; tone?: "default" | "accent" | "danger"; className?: string }) {
  const t =
    tone === "accent"
      ? "border-accent-2/40 text-accent-3 bg-accent/10"
      : tone === "danger"
        ? "border-danger/40 text-[#ff9aa0] bg-danger/10"
        : "border-line-2 text-fg-3";
  return (
    <span className={`inline-flex h-[18px] items-center border px-1.5 font-mono text-[9.5px] uppercase tracking-[0.1em] ${t} ${className}`}>
      {children}
    </span>
  );
}

/** A number that ticks toward its value. */
export function Ticker({ value, className = "" }: { value: number; className?: string }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(value);
  const [shown, setShown] = useState(value);
  useMotionValueEvent(mv, "change", (v) => setShown(Math.round(v)));
  useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    const c = animate(mv, value, { duration: Math.min(0.9, 0.25 + Math.abs(value - mv.get()) / 300), ease: [0.2, 0.8, 0.2, 1] });
    return () => c.stop();
  }, [value, mv, reduce]);
  return <span className={`tabular ${className}`}>{shown.toLocaleString()}</span>;
}

/** Re-render on an interval while `active` (for live timers). */
export function useNow(active: boolean, ms = 100) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [active, ms]);
  return now;
}

export function CopyButton({ text, className = "", label = "Copy" }: { text: string; className?: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1400);
      }}
      className={`inline-flex h-6 items-center gap-1.5 border border-line-2 bg-raised px-2 font-mono text-[10px] uppercase tracking-[0.1em] text-fg-2 transition-colors duration-150 hover:border-line-3 hover:text-fg ${className}`}
    >
      {done ? (
        <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="m3.5 8.5 3 3 6-7" />
        </svg>
      ) : (
        <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25">
          <path d="M5.5 5.5h8v8h-8z" />
          <path d="M10.5 5.5v-3h-8v8h3" />
        </svg>
      )}
      {done ? "Copied" : label}
    </button>
  );
}
