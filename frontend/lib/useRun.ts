"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, type RunHandle } from "./api";
import type { Artifact, LogLine, Recipe, RunEvent, RunView, StepRun } from "./types";

const EVENT_TYPES = [
  "run_started",
  "step_started",
  "step_progress",
  "step_completed",
  "step_failed",
  "run_completed",
  "run_failed",
] as const;

const emptyStep = (): StepRun => ({
  status: "pending",
  progress: 0,
  message: null,
  startedAt: null,
  elapsed: null,
  credits: 0,
  cached: false,
  output: null,
  outputs: {},
  error: null,
});

function line(e: RunEvent, text: string, tone: LogLine["tone"] = "default"): LogLine {
  return { seq: e.seq, ts: e.ts * 1000, kind: e.type, step: e.step_id, text, tone };
}

export function applyEvent(run: RunView, e: RunEvent): RunView {
  if (e.seq <= run.lastSeq) return run;
  const next: RunView = { ...run, steps: { ...run.steps }, log: run.log, lastSeq: e.seq };
  const id = e.step_id ?? "";
  const step = id ? { ...(next.steps[id] ?? emptyStep()) } : null;
  const d = e.data as Record<string, unknown>;
  const push = (l: LogLine) => (next.log = [...next.log, l].slice(-400));

  switch (e.type) {
    case "run_started": {
      next.status = "running";
      const steps = (d.steps as string[]) ?? [];
      push(line(e, `${d.retry ? "retry from " + d.from_step : "recipe=" + JSON.stringify(d.recipe)}  steps=${steps.length}`, "muted"));
      break;
    }
    case "step_started":
      Object.assign(step!, { ...emptyStep(), status: "running", startedAt: Date.now() });
      push(line(e, `${d.tool}`));
      break;
    case "step_progress": {
      const msg = (d.message as string) ?? null;
      if (msg && msg !== step!.message) push(line(e, `${msg.toLowerCase()}`, "muted"));
      step!.progress = Number(d.progress ?? 0);
      step!.message = msg;
      break;
    }
    case "step_completed":
      Object.assign(step!, {
        status: "completed",
        progress: 1,
        output: (d.output as Artifact) ?? null,
        outputs: (d.outputs as Record<string, Artifact>) ?? {},
        credits: Number(d.credits ?? 0),
        cached: Boolean(d.cached),
        elapsed: Number(d.elapsed ?? 0),
      });
      next.credits = Number(d.total_credits ?? next.credits);
      next.handoff = { from: id, to: "", at: Date.now() };
      push(
        line(
          e,
          d.cached ? `reused from cache  0 cr` : `done in ${Number(d.elapsed).toFixed(1)}s  +${d.credits} cr`,
          d.cached ? "accent" : "ok",
        ),
      );
      break;
    case "step_failed":
      Object.assign(step!, { status: "failed", error: String(d.error ?? "Failed"), elapsed: Number(d.elapsed ?? 0) });
      push(line(e, String(d.error ?? "failed"), "danger"));
      break;
    case "run_completed":
      next.status = "completed";
      next.finishedAt = Date.now();
      next.outputs = (d.outputs as Record<string, Artifact>) ?? {};
      next.credits = Number(d.credits ?? next.credits);
      push(line(e, `${Object.keys(next.outputs).length} outputs  ${Number(d.elapsed).toFixed(1)}s  ${d.credits} credits`, "ok"));
      break;
    case "run_failed":
      next.status = "failed";
      next.finishedAt = Date.now();
      push(line(e, `stopped at ${d.failed_step}. Fix the step and retry from there.`, "danger"));
      break;
  }
  if (id && step) next.steps[id] = step;
  return next;
}

export function useRun(onSettled?: (status: "completed" | "failed") => void) {
  const [run, setRun] = useState<RunView | null>(null);
  const source = useRef<EventSource | null>(null);
  const settled = useRef(onSettled);
  useEffect(() => {
    settled.current = onSettled;
  });

  const close = () => {
    source.current?.close();
    source.current = null;
  };

  const listen = useCallback((handle: RunHandle, after: number) => {
    close();
    const es = new EventSource(`${handle.events_url}?after=${after}`);
    source.current = es;
    const onEvent = (msg: MessageEvent) => {
      const e = JSON.parse(msg.data) as RunEvent;
      setRun((r) => (r && r.id === e.run_id ? applyEvent(r, e) : r));
      if (e.type === "run_completed" || e.type === "run_failed") {
        close();
        settled.current?.(e.type === "run_completed" ? "completed" : "failed");
      }
    };
    EVENT_TYPES.forEach((t) => es.addEventListener(t, onEvent as EventListener));
    es.onerror = () => {
      // The server closes the stream after the terminal event; anything else is a real drop.
      if (es.readyState === EventSource.CLOSED) close();
    };
  }, []);

  useEffect(() => close, []);

  const start = useCallback(
    async (recipe: Recipe, inputs: Record<string, string>, useCache: boolean) => {
      const handle = await api.runInline(recipe, inputs, useCache);
      const steps: Record<string, StepRun> = {};
      recipe.steps.forEach((s) => (steps[s.id] = emptyStep()));
      setRun({
        id: handle.id,
        status: "queued",
        mode: handle.mode,
        steps,
        credits: 0,
        startedAt: Date.now(),
        finishedAt: null,
        log: [],
        outputs: {},
        lastSeq: 0,
        handoff: null,
        inputs,
      });
      listen(handle, 0);
      return handle;
    },
    [listen],
  );

  const retry = useCallback(
    async (fromStep: string) => {
      if (!run) return;
      const handle = await api.retry(run.id, fromStep);
      setRun((r) => {
        if (!r) return r;
        const steps = { ...r.steps };
        let reset = false;
        for (const k of Object.keys(steps)) {
          if (k === fromStep) reset = true;
          if (reset) steps[k] = emptyStep();
        }
        const credits = Object.values(steps).reduce((a, s) => a + s.credits, 0);
        return { ...r, status: "queued", steps, credits, finishedAt: null, outputs: {} };
      });
      listen(handle, run.lastSeq);
    },
    [run, listen],
  );

  const clear = useCallback(() => {
    close();
    setRun(null);
  }, []);

  return { run, start, retry, clear };
}
