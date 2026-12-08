"use client";

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { AnimatePresence, motion } from "framer-motion";
import { memo } from "react";
import { fmtElapsed, NODE_W, pad2 } from "@/lib/recipe";
import type { Artifact, RecipeStep, StepRun, StepType } from "@/lib/types";
import { IconCheck, IconRetry, StepIcon } from "./icons";
import { Thumb } from "./Thumb";
import { useNow } from "./ui";

export type StepNodeData = {
  step: RecipeStep;
  index: number;
  type: StepType | undefined;
  summary: string;
  run: StepRun | undefined;
  input: Artifact | null; // upstream output, shown under the scanline while running
  armed: boolean;
  isFirst: boolean;
  isLast: boolean;
  onRetry: (stepId: string) => void;
};

export type StepNodeType = Node<StepNodeData, "step">;

const EASE = [0.2, 0.8, 0.2, 1] as const;
// header (28px) + half of the 16:9 thumbnail
const HANDLE_Y = 28 + (NODE_W * 9) / 16 / 2;

function ExportFrames({ outputs }: { outputs: Record<string, Artifact> }) {
  const order: [string, string][] = [
    ["9:16", "aspect-[9/16]"],
    ["1:1", "aspect-square"],
    ["16:9", "aspect-[16/9]"],
  ];
  return (
    <div className="absolute inset-0 flex items-center justify-center gap-2 bg-sunken">
      {order
        .filter(([k]) => outputs[k])
        .map(([k, cls]) => (
          <div key={k} className={`relative h-[54px] ${cls} border border-line-2`}>
            <Thumb artifact={outputs[k]} />
          </div>
        ))}
    </div>
  );
}

function StepNodeImpl({ data, selected }: NodeProps<StepNodeType>) {
  const { step, index, type, summary, run, input, armed, isFirst, isLast, onRetry } = data;
  const status = run?.status ?? "pending";
  const running = status === "running";
  const failed = status === "failed";
  const done = status === "completed";
  const now = useNow(running, 100);
  const elapsed = running && run?.startedAt ? (now - run.startedAt) / 1000 : run?.elapsed ?? null;
  const label = step.label || type?.label || step.type;

  const border = failed
    ? "border-danger/70"
    : running
      ? "border-accent-2/90 shadow-[0_0_0_1px_rgba(139,92,246,0.35),0_0_24px_-6px_rgba(139,92,246,0.55)]"
      : selected
        ? "border-fg-2/70"
        : done
          ? "border-line-3"
          : armed
            ? "border-white/40 shadow-[0_0_0_1px_rgba(255,255,255,0.06)]"
            : "border-line-2 hover:border-line-3";

  return (
    <div
      style={{ width: NODE_W, transitionDelay: armed && status === "pending" ? `${index * 70}ms` : "0ms" }}
      className={`group relative border bg-panel transition-[border-color,box-shadow] duration-200 ease-[var(--ease-out)] ${border}`}
    >
      {!isFirst && <Handle type="target" position={Position.Left} isConnectable={false} style={{ top: HANDLE_Y }} />}
      {!isLast && <Handle type="source" position={Position.Right} isConnectable={false} style={{ top: HANDLE_Y }} />}

      {/* header */}
      <div
        className={`flex h-7 items-center gap-2 border-b px-2.5 transition-colors duration-200 ${
          running ? "border-accent-2/30 bg-accent/[0.07]" : "border-line"
        }`}
      >
        <span className={`font-mono text-[10px] tracking-[0.12em] ${running ? "text-accent-3" : "text-fg-3"}`}>{pad2(index + 1)}</span>
        <span className="h-3 w-px bg-line-2" />
        <StepIcon type={step.type} size={12} className={running ? "text-accent-3" : "text-fg-2"} />
        <span className={`truncate font-mono text-[10px] uppercase tracking-[0.12em] ${running ? "text-fg" : "text-fg-2"}`}>{label}</span>
        <span className="ml-auto flex items-center">
          {running && <span className="pulse-dot h-1.5 w-1.5 bg-accent-2" />}
          {done && !run?.cached && <IconCheck size={12} className="text-fg" />}
          {done && run?.cached && <span className="font-mono text-[9px] tracking-[0.12em] text-accent-3">CACHED</span>}
          {failed && <span className="h-1.5 w-1.5 bg-danger" />}
          {status === "pending" && <span className={`h-1.5 w-1.5 border ${armed ? "border-fg-2" : "border-fg-4"}`} />}
        </span>
      </div>

      {/* thumbnail 16:9 */}
      <div className="relative aspect-video overflow-hidden border-b border-line bg-sunken">
        <AnimatePresence mode="popLayout">
          {done && run?.output ? (
            <motion.div
              key={run.output.url + (run.cached ? "c" : "")}
              className="absolute inset-0"
              initial={{ opacity: 0, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: EASE }}
            >
              {Object.keys(run.outputs).length > 1 ? <ExportFrames outputs={run.outputs} /> : <Thumb artifact={run.output} />}
            </motion.div>
          ) : running ? (
            <motion.div key="running" className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
              {input && (
                <div className="absolute inset-0 opacity-35 grayscale">
                  <Thumb artifact={input} />
                </div>
              )}
              <div className="shimmer absolute inset-0" />
              <div className="scanline" />
              <div className="absolute inset-x-0 bottom-0 h-px bg-accent/20">
                <motion.div
                  className="h-full bg-accent-2"
                  initial={false}
                  animate={{ width: `${Math.round((run?.progress ?? 0) * 100)}%` }}
                  transition={{ duration: 0.25, ease: "linear" }}
                />
              </div>
            </motion.div>
          ) : (
            <motion.div key="idle" className="hatch absolute inset-0 flex items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="flex flex-col items-center gap-1.5">
                <StepIcon type={step.type} size={16} className={failed ? "text-danger/70" : "text-fg-4"} />
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-fg-4">
                  {failed ? "No output" : type?.output_kind === "videos" ? "3 formats" : type?.output_kind ?? "output"}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* body */}
      <div className="px-2.5 pt-2 pb-2.5">
        <div className="truncate text-[12.5px] leading-[18px] text-fg">{type?.tool ?? step.type}</div>
        <div className="truncate font-mono text-[10.5px] leading-4 text-fg-3">{summary}</div>
        {failed && run?.error && (
          <>
            <div className="mt-2 border-l border-danger/60 pl-2 font-mono text-[10.5px] leading-[15px] text-[#ff9aa0] line-clamp-3">{run.error}</div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onRetry(step.id);
              }}
              className="nodrag mt-2.5 flex h-7 w-full items-center justify-center gap-1.5 border border-danger/50 font-mono text-[10px] uppercase tracking-[0.12em] text-[#ff9aa0] transition-colors duration-150 hover:border-danger hover:bg-danger/10"
            >
              <IconRetry size={11} /> Retry from here
            </button>
          </>
        )}
      </div>

      {/* footer */}
      <div className="flex h-7 items-center gap-2 border-t border-line px-2.5 font-mono text-[10px] tracking-[0.06em]">
        {failed ? (
          <span className="uppercase text-[#ff8a92]">Failed</span>
        ) : (
          <span className={`min-w-0 truncate uppercase ${running ? "text-accent-3" : done ? "text-fg-2" : "text-fg-4"}`}>
            {running ? `${run?.message ?? "Starting"} ${Math.round((run?.progress ?? 0) * 100)}%` : done ? (run?.cached ? "Reused" : "Done") : "Ready"}
          </span>
        )}
        <span className={`tabular ml-auto shrink-0 ${running ? "text-fg" : "text-fg-3"}`}>{fmtElapsed(elapsed)}</span>
        <span className="h-3 w-px shrink-0 bg-line-2" />
        <span className={`tabular shrink-0 whitespace-nowrap ${done && (run?.credits ?? 0) > 0 ? "text-fg-2" : "text-fg-4"}`}>{done ? run?.credits ?? 0 : "--"} CR</span>
      </div>
    </div>
  );
}

export const StepNode = memo(StepNodeImpl);
