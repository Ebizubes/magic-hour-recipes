"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { affectedSteps, pad2 } from "@/lib/recipe";
import type { Estimate } from "@/lib/api";
import type { Recipe, StepType } from "@/lib/types";
import { IconPlay, IconX, StepIcon } from "./icons";
import { Button, Kbd, Label } from "./ui";

export function RunAgainDialog({
  open,
  recipe,
  stepTypes,
  lastInputs,
  estimate,
  onClose,
  onRun,
}: {
  open: boolean;
  recipe: Recipe;
  stepTypes: StepType[];
  lastInputs: Record<string, string>;
  estimate: Estimate | null;
  onClose: () => void;
  onRun: (inputs: Record<string, string>, useCache: boolean) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [useCache, setUseCache] = useState(true);
  const [wasOpen, setWasOpen] = useState(false);

  // Seed the form from the last run each time the dialog opens.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setValues(Object.fromEntries(recipe.inputs.map((i) => [i.key, lastInputs[i.key] ?? i.default])));
  }

  const changed = useMemo(() => recipe.inputs.filter((i) => (values[i.key] ?? "") !== (lastInputs[i.key] ?? i.default)).map((i) => i.key), [values, recipe.inputs, lastInputs]);
  const affected = useMemo(() => affectedSteps(recipe, changed), [recipe, changed]);
  const typeMap = Object.fromEntries(stepTypes.map((t) => [t.type, t]));
  const submit = () => onRun(values, useCache);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onClose}
        >
          <motion.div
            className="w-[560px] max-w-[92vw] border border-line-2 bg-panel"
            initial={{ y: 8, opacity: 0, scale: 0.99 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 6, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-11 items-center justify-between border-b border-line px-4">
              <Label className="!text-fg-2">Run again · {recipe.name}</Label>
              <button onClick={onClose} className="text-fg-3 hover:text-fg" aria-label="Close">
                <IconX size={13} />
              </button>
            </div>

            <div className="space-y-4 px-4 py-4">
              <p className="text-[12.5px] leading-[18px] text-fg-3">Same pipeline, new inputs. Steps whose inputs did not change are reused, so they cost nothing.</p>
              {recipe.inputs.map((inp) => {
                const isChanged = changed.includes(inp.key);
                return (
                  <div key={inp.key}>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[12px] text-fg-2">{inp.label}</span>
                      <span className={`font-mono text-[10px] uppercase tracking-[0.12em] ${isChanged ? "text-accent-3" : "text-fg-4"}`}>{isChanged ? "changed" : `$inputs.${inp.key}`}</span>
                    </div>
                    <textarea
                      autoFocus={inp.key === "script"}
                      className="field"
                      rows={inp.kind === "textarea" ? 3 : 1}
                      value={values[inp.key] ?? ""}
                      onChange={(e) => setValues((v) => ({ ...v, [inp.key]: e.target.value }))}
                    />
                  </div>
                );
              })}

              <div>
                <Label className="mb-2">Plan</Label>
                <div className="border border-line">
                  {recipe.steps.map((s, i) => {
                    const reuse = useCache && !affected.has(s.id);
                    return (
                      <div key={s.id} className="flex h-8 items-center gap-2.5 border-b border-line px-3 last:border-b-0">
                        <span className="font-mono text-[10px] text-fg-4">{pad2(i + 1)}</span>
                        <StepIcon type={s.type} size={12} className="text-fg-3" />
                        <span className="text-[12.5px] text-fg-2">{s.label || typeMap[s.type]?.label}</span>
                        <span className={`ml-auto font-mono text-[10px] uppercase tracking-[0.12em] ${reuse ? "text-accent-3" : "text-fg-3"}`}>
                          {reuse ? "reuse · 0 cr" : `run · ${estimate?.steps[s.id] ?? "?"} cr`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-line px-4 py-3">
              <label className="flex cursor-pointer items-center gap-2 text-[12px] text-fg-2">
                <span
                  className={`flex h-3.5 w-3.5 items-center justify-center border transition-colors ${useCache ? "border-accent-2 bg-accent" : "border-line-3"}`}
                  onClick={() => setUseCache((u) => !u)}
                >
                  {useCache && (
                    <svg width="9" height="9" viewBox="0 0 16 16" fill="none" stroke="white" strokeWidth="2.2">
                      <path d="m3.5 8.5 3 3 6-7" />
                    </svg>
                  )}
                </span>
                <span onClick={() => setUseCache((u) => !u)}>Reuse unchanged steps</span>
              </label>
              <div className="flex items-center gap-1.5">
                <Button variant="ghost" onClick={onClose}>
                  Cancel
                </Button>
                <Button variant="primary" onClick={submit}>
                  <IconPlay size={11} /> Run <Kbd className="!border-white/30">⌘↵</Kbd>
                </Button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
