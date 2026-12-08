"use client";

import { motion } from "framer-motion";
import { fmtElapsed } from "@/lib/recipe";
import type { Estimate } from "@/lib/api";
import type { RunView } from "@/lib/types";
import { IconCode, IconPanel, IconPlay, IconRetry, IconSave } from "./icons";
import { Button, Kbd, Ticker, useNow } from "./ui";

export function TopBar({
  name,
  dirty,
  saving,
  run,
  estimate,
  canRunAgain,
  onName,
  onSave,
  onRun,
  onRunAgain,
  onApi,
  onOutputs,
  onToggleSidebar,
}: {
  name: string;
  dirty: boolean;
  saving: boolean;
  run: RunView | null;
  estimate: Estimate | null;
  canRunAgain: boolean;
  onName: (v: string) => void;
  onSave: () => void;
  onRun: () => void;
  onRunAgain: () => void;
  onApi: () => void;
  onOutputs: () => void;
  onToggleSidebar: () => void;
}) {
  const running = run?.status === "running" || run?.status === "queued";
  const now = useNow(running, 100);
  const elapsed = run ? ((run.finishedAt ?? now) - run.startedAt) / 1000 : null;
  const doneCount = run ? Object.values(run.steps).filter((s) => s.status === "completed").length : 0;
  const total = run ? Object.keys(run.steps).length : 0;

  return (
    <header className="relative flex h-12 shrink-0 items-center border-b border-line bg-panel px-3">
      {/* brand */}
      <div className="flex items-center gap-2.5">
        <button onClick={onToggleSidebar} className="flex h-7 w-7 items-center justify-center text-fg-3 transition-colors hover:text-fg xl:hidden" aria-label="Toggle sidebar">
          <IconPanel size={14} />
        </button>
        <Logo />
        <span className="text-[13.5px] font-semibold tracking-[-0.015em] text-fg">Recipes</span>
        <span className="hidden border border-line-2 px-1.5 py-[3px] font-mono text-[9.5px] uppercase leading-none tracking-[0.12em] text-fg-3 sm:inline">for Magic Hour</span>
      </div>

      <span className="mx-4 h-5 w-px bg-line-2" />

      {/* recipe name */}
      <div className="flex min-w-0 items-center gap-2">
        <input
          value={name}
          onChange={(e) => onName(e.target.value)}
          spellCheck={false}
          style={{ width: `calc(${Math.min(Math.max(name.length, 6), 36)}ch + 16px)` }}
          className="h-7 min-w-0 border border-transparent bg-transparent px-1.5 text-[13px] text-fg outline-none transition-colors hover:border-line focus:border-line-3 focus:bg-sunken"
          aria-label="Recipe name"
        />
        {dirty && <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-fg-4">Unsaved</span>}
      </div>

      {/* run stats */}
      <div className="ml-auto flex items-center gap-5 pr-4 font-mono text-[11px]">
        {!run && estimate && (
          <Stat label="Est. cost">
            <span className="tabular text-fg-2">
              {estimate.partial ? "≥ " : "~ "}
              {estimate.total}
            </span>
            <span className="text-fg-4"> cr</span>
          </Stat>
        )}
        {run && (
          <motion.div initial={{ opacity: 0, y: -2 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="hidden items-center gap-5 lg:flex">
            <Stat label="Steps">
              <span className="tabular text-fg">{doneCount}</span>
              <span className="text-fg-4">/{total}</span>
            </Stat>
            <Stat label="Elapsed">
              <span className={`tabular ${running ? "text-fg" : "text-fg-2"}`}>{fmtElapsed(elapsed)}</span>
            </Stat>
            <Stat label="Credits">
              <Ticker value={run.credits} className={running ? "text-accent-3" : "text-fg"} />
            </Stat>
            {run.status === "completed" && Object.keys(run.outputs).length > 0 && (
              <button onClick={onOutputs} className="h-6 border border-line-2 px-2 text-[10px] uppercase tracking-[0.12em] text-fg-2 transition-colors hover:border-line-3 hover:text-fg">
                Outputs · {Object.keys(run.outputs).length}
              </button>
            )}
          </motion.div>
        )}
      </div>

      {/* actions */}
      <div className="flex items-center gap-1.5">
        <Button variant="ghost" onClick={onApi}>
          <IconCode size={13} /> <span className="hidden md:inline">Use via API</span>
        </Button>
        <Button variant="secondary" onClick={onSave} disabled={saving}>
          <IconSave size={13} /> {saving ? "Saving" : "Save"} <Kbd className="hidden md:inline-flex">⌘S</Kbd>
        </Button>
        {canRunAgain ? (
          <Button variant="primary" onClick={onRunAgain} disabled={running} className="min-w-[112px]">
            <IconRetry size={12} /> Run again
          </Button>
        ) : (
          <Button variant="primary" onClick={onRun} disabled={running} className="min-w-[112px]">
            {running ? (
              <>
                <span className="pulse-dot h-1.5 w-1.5 bg-white" /> Running
              </>
            ) : (
              <>
                <IconPlay size={11} /> Run <Kbd className="!border-white/30">⌘↵</Kbd>
              </>
            )}
          </Button>
        )}
      </div>

      {/* run progress hairline */}
      {run && (
        <div className="pointer-events-none absolute inset-x-0 -bottom-px h-px overflow-hidden">
          <motion.div
            className={`h-full ${run.status === "failed" ? "bg-danger" : "bg-accent-2"}`}
            initial={{ width: 0 }}
            animate={{
              width: `${total ? ((doneCount + (Object.values(run.steps).find((s) => s.status === "running")?.progress ?? 0)) / total) * 100 : 0}%`,
              opacity: run.status === "completed" ? 0 : 1,
            }}
            transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1], opacity: { delay: 0.6, duration: 0.4 } }}
          />
        </div>
      )}
    </header>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-[9.5px] uppercase tracking-[0.14em] text-fg-4">{label}</span>
      <span>{children}</span>
    </div>
  );
}

function Logo() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
      <rect x="0.5" y="0.5" width="17" height="17" fill="none" stroke="rgba(255,255,255,0.22)" />
      <rect x="4" y="4" width="4" height="4" fill="#ededef" />
      <rect x="10" y="4" width="4" height="4" fill="none" stroke="#ededef" />
      <rect x="4" y="10" width="4" height="4" fill="none" stroke="#ededef" />
      <rect x="10" y="10" width="4" height="4" fill="#a78bfa" />
    </svg>
  );
}
