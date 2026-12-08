"use client";

import { motion } from "framer-motion";
import { useEffect, useRef } from "react";
import { fmtClock } from "@/lib/recipe";
import type { RunView } from "@/lib/types";
import { IconChevron } from "./icons";

const KIND: Record<string, string> = {
  run_started: "run.start",
  step_started: "step.start",
  step_progress: "step.progress",
  step_completed: "step.done",
  step_failed: "step.fail",
  run_completed: "run.done",
  run_failed: "run.fail",
};

const TONE: Record<string, string> = {
  default: "text-fg-2",
  muted: "text-fg-3",
  accent: "text-accent-3",
  danger: "text-[#ff8a92]",
  ok: "text-fg",
};

export function RunLog({ run, open, onToggle }: { run: RunView | null; open: boolean; onToggle: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const count = run?.log.length ?? 0;
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count, open]);

  return (
    <motion.section
      initial={false}
      animate={{ height: open ? 176 : 32 }}
      transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      className="flex shrink-0 flex-col overflow-hidden border-t border-line bg-sunken"
    >
      <button onClick={onToggle} className="flex h-8 shrink-0 items-center gap-3 border-b border-line px-3 text-left">
        <span className="label !text-fg-2">Run log</span>
        {run ? (
          <>
            <span className="font-mono text-[10.5px] text-fg-4">{run.id}</span>
            <span
              className={`font-mono text-[10px] uppercase tracking-[0.12em] ${
                run.status === "failed" ? "text-[#ff8a92]" : run.status === "completed" ? "text-fg-2" : "text-accent-3"
              }`}
            >
              {run.status}
            </span>
          </>
        ) : (
          <span className="font-mono text-[10.5px] text-fg-4">idle · press Run to stream events</span>
        )}
        <span className="ml-auto font-mono text-[10px] text-fg-4">{count} events</span>
        <IconChevron size={12} className={`text-fg-3 transition-transform duration-200 ${open ? "" : "rotate-180"}`} />
      </button>
      <div ref={ref} className="min-h-0 flex-1 overflow-y-auto py-1.5 font-mono text-[11px] leading-[19px]">
        {run?.log.map((l) => (
          <motion.div
            key={l.seq}
            initial={{ opacity: 0, x: -4 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.15 }}
            className="flex gap-4 px-3 hover:bg-white/[0.02]"
          >
            <span className="tabular shrink-0 text-fg-4">{fmtClock(l.ts)}</span>
            <span className={`w-[92px] shrink-0 ${l.kind.includes("fail") ? "text-[#ff8a92]" : l.kind === "step_completed" || l.kind === "run_completed" ? "text-fg-2" : "text-fg-3"}`}>
              {KIND[l.kind] ?? l.kind}
            </span>
            <span className="w-[56px] shrink-0 text-accent-3/80">{l.step ?? ""}</span>
            <span className={`truncate ${TONE[l.tone ?? "default"]}`}>{l.text}</span>
          </motion.div>
        ))}
        {run && (run.status === "running" || run.status === "queued") && (
          <div className="flex gap-4 px-3 text-fg-4">
            <span className="pulse-dot">▍</span>
          </div>
        )}
      </div>
    </motion.section>
  );
}
