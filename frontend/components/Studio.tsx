"use client";

import { ReactFlowProvider } from "@xyflow/react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API_URL, api, type Estimate } from "@/lib/api";
import { cloneRecipe, newStepId } from "@/lib/recipe";
import type { Recipe, RunSummary, StepType } from "@/lib/types";
import { useRun } from "@/lib/useRun";
import { ApiPanel } from "./ApiPanel";
import { Canvas } from "./Canvas";
import { Inspector } from "./Inspector";
import { OutputsGallery } from "./OutputsGallery";
import { RunAgainDialog } from "./RunAgainDialog";
import { RunLog } from "./RunLog";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function fromTemplate(t: Recipe): Recipe {
  const r = cloneRecipe(t);
  r.id = null;
  return r;
}

export function Studio() {
  const [stepTypes, setStepTypes] = useState<StepType[]>([]);
  const [templates, setTemplates] = useState<Recipe[]>([]);
  const [saved, setSaved] = useState<Recipe[]>([]);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [apiOpen, setApiOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [againOpen, setAgainOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const galleryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flash = useCallback((msg: string) => {
    setError(msg);
    setTimeout(() => setError((e) => (e === msg ? null : e)), 4200);
  }, []);

  const refreshRuns = useCallback(() => api.runs().then(setRuns).catch(() => {}), []);

  useEffect(() => {
    Promise.all([api.stepTypes(), api.templates(), api.recipes(), api.runs()])
      .then(([types, tpls, recs, rs]) => {
        setStepTypes(types);
        setTemplates(tpls);
        setSaved(recs);
        setRuns(rs);
        setRecipe(fromTemplate(tpls[0]));
        setTemplateId(tpls[0].id);
      })
      .catch(() => setOffline(true));
  }, []);

  // When a run finishes: disarm, refresh history, reveal the outputs.
  const { run, start, retry, clear } = useRun((status) => {
    setArmed(false);
    refreshRuns();
    if (status === "completed") galleryTimer.current = setTimeout(() => setGalleryOpen(true), 650);
  });
  useEffect(() => () => {
    if (galleryTimer.current) clearTimeout(galleryTimer.current);
  }, []);

  // Price the recipe as it's edited (free; live mode asks Magic Hour's estimate API).
  useEffect(() => {
    if (!recipe) return;
    const t = setTimeout(() => {
      api.estimate({ ...recipe, id: recipe.id ?? templateId }).then(setEstimate).catch(() => setEstimate(null));
    }, 400);
    return () => clearTimeout(t);
  }, [recipe, templateId]);

  const edit = useCallback((fn: (r: Recipe) => Recipe) => {
    setRecipe((r) => (r ? fn(cloneRecipe(r)) : r));
    setDirty(true);
  }, []);

  const running = run?.status === "running" || run?.status === "queued";

  const doRun = useCallback(
    async (inputs?: Record<string, string>, useCache = false) => {
      if (!recipe || running) return;
      setGalleryOpen(false);
      setAgainOpen(false);
      setArmed(true);
      setLogOpen(true);
      await sleep(360); // let the graph arm before the first step lights up
      try {
        const values = inputs ?? Object.fromEntries(recipe.inputs.map((i) => [i.key, i.default]));
        await start({ ...recipe, id: recipe.id ?? templateId }, values, useCache);
        refreshRuns();
      } catch (e) {
        setArmed(false);
        flash(e instanceof Error ? e.message : "Run failed to start");
      }
    },
    [recipe, running, start, templateId, refreshRuns, flash],
  );

  const onRetry = useCallback(
    async (stepId: string) => {
      try {
        setArmed(true);
        await retry(stepId);
      } catch (e) {
        setArmed(false);
        flash(e instanceof Error ? e.message : "Retry failed");
      }
    },
    [retry, flash],
  );

  const save = useCallback(async () => {
    if (!recipe) return;
    setSaving(true);
    try {
      const out = recipe.id ? await api.updateRecipe(recipe) : await api.createRecipe({ ...recipe, id: null });
      setRecipe(out);
      setTemplateId(null);
      setDirty(false);
      setSaved(await api.recipes());
    } catch (e) {
      flash(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }, [recipe, flash]);

  const open = useCallback(
    (r: Recipe) => {
      if (running) return;
      clear();
      setGalleryOpen(false);
      setSelected(null);
      setDirty(false);
      setSidebarOpen(false);
      if (r.id?.startsWith("tpl_")) {
        setRecipe(fromTemplate(r));
        setTemplateId(r.id);
      } else {
        setRecipe(cloneRecipe(r));
        setTemplateId(null);
      }
    },
    [running, clear],
  );

  const addStep = useCallback(
    (type: string) => {
      const def = stepTypes.find((t) => t.type === type);
      if (!def) return;
      edit((r) => {
        const anchorIdx = selected ? r.steps.findIndex((s) => s.id === selected) : r.steps.length - 1;
        const anchor = r.steps[anchorIdx];
        const id = newStepId(r, type.split(".").pop()!);
        const params: Record<string, unknown> = Object.fromEntries(def.fields.filter((f) => !f.is_input && f.default != null).map((f) => [f.key, f.default]));
        const inputField = def.fields.find((f) => f.is_input);
        if (inputField && anchor) {
          params[inputField.key] = `$steps.${anchor.id}.output`;
          // whoever consumed the anchor now consumes the new step
          for (const s of r.steps.slice(anchorIdx + 1))
            for (const [k, v] of Object.entries(s.params)) if (v === `$steps.${anchor.id}.output`) s.params[k] = `$steps.${id}.output`;
        }
        r.steps.splice(anchorIdx + 1, 0, { id, type, params });
        r.steps.forEach((s) => (s.position = null));
        return r;
      });
    },
    [stepTypes, selected, edit],
  );

  const removeStep = useCallback(
    (id: string) => {
      edit((r) => {
        const victim = r.steps.find((s) => s.id === id);
        const upstream = victim && Object.values(victim.params).find((v) => typeof v === "string" && v.startsWith("$steps."));
        r.steps = r.steps.filter((s) => s.id !== id);
        for (const s of r.steps)
          for (const [k, v] of Object.entries(s.params)) if (v === `$steps.${id}.output`) s.params[k] = upstream ?? "";
        r.steps.forEach((s) => (s.position = null));
        return r;
      });
      setSelected(null);
    },
    [edit],
  );

  // Keyboard: ⌘↵ run, ⌘S save, Esc deselect
  const keyRef = useRef({ doRun, save, run });
  useEffect(() => {
    keyRef.current = { doRun, save, run };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key === "Enter" && !againOpen) {
        e.preventDefault();
        if (keyRef.current.run?.status === "completed") setAgainOpen(true);
        else keyRef.current.doRun();
      } else if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        keyRef.current.save();
      } else if (e.key === "Escape" && !apiOpen && !againOpen) {
        if (galleryOpen) setGalleryOpen(false);
        else setSelected(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [againOpen, apiOpen, galleryOpen]);

  const apiRecipe = useMemo(() => (recipe ? { ...recipe, id: recipe.id ?? templateId } : null), [recipe, templateId]);
  const recipeRuns = useMemo(() => runs.filter((r) => !recipe || r.recipe_id === (recipe.id ?? templateId)), [runs, recipe, templateId]);

  if (offline) return <Offline />;
  if (!recipe || !apiRecipe) return <Booting />;

  return (
    <MotionConfig reducedMotion="user">
      <ReactFlowProvider>
        <div className="relative flex h-full flex-col">
          <TopBar
            name={recipe.name}
            dirty={dirty}
            saving={saving}
            run={run}
            estimate={estimate}
            canRunAgain={run?.status === "completed"}
            onName={(v) => edit((r) => ({ ...r, name: v }))}
            onSave={save}
            onRun={() => doRun()}
            onRunAgain={() => setAgainOpen(true)}
            onApi={() => setApiOpen(true)}
            onOutputs={() => setGalleryOpen(true)}
            onToggleSidebar={() => setSidebarOpen((o) => !o)}
          />

          <div className="relative flex min-h-0 flex-1">
            <div className={`${sidebarOpen ? "absolute inset-y-0 left-0 z-40 flex" : "hidden"} xl:relative xl:flex`}>
              <Sidebar
                saved={saved}
                templates={templates}
                runs={recipeRuns}
                activeId={recipe.id}
                activeTemplate={recipe.template}
                onOpen={open}
                onNew={() => open({ ...templates[0], id: null, name: "Untitled recipe" })}
                onDelete={async (id) => {
                  await api.deleteRecipe(id);
                  setSaved(await api.recipes());
                }}
              />
            </div>

            <main className="relative flex min-w-0 flex-1 flex-col">
              <div className="relative min-h-0 flex-1">
                <Canvas
                  recipe={recipe}
                  stepTypes={stepTypes}
                  run={run}
                  armed={armed}
                  selected={selected}
                  onSelect={setSelected}
                  onMove={(id, pos) =>
                    edit((r) => {
                      const s = r.steps.find((x) => x.id === id);
                      if (s) s.position = pos;
                      return r;
                    })
                  }
                  onRetry={onRetry}
                  onAddStep={addStep}
                />
              </div>
              <RunLog run={run} open={logOpen} onToggle={() => setLogOpen((o) => !o)} />
            </main>

            <div className="hidden lg:flex">
              <Inspector
                recipe={apiRecipe}
                stepTypes={stepTypes}
                selected={selected}
                run={run}
                onSelect={setSelected}
                onParam={(stepId, key, value) =>
                  edit((r) => {
                    const s = r.steps.find((x) => x.id === stepId);
                    if (s) s.params[key] = value;
                    return r;
                  })
                }
                onInput={(key, value) =>
                  edit((r) => {
                    const i = r.inputs.find((x) => x.key === key);
                    if (i) i.default = value;
                    return r;
                  })
                }
                onRemove={removeStep}
                onOpenApi={() => setApiOpen(true)}
              />
            </div>

            <AnimatePresence>
              {galleryOpen && run && Object.keys(run.outputs).length > 0 && (
                <div className="absolute inset-0 z-30">
                  <OutputsGallery run={run} onClose={() => setGalleryOpen(false)} onRunAgain={() => setAgainOpen(true)} />
                </div>
              )}
            </AnimatePresence>
          </div>

          <ApiPanel open={apiOpen} recipe={apiRecipe} onClose={() => setApiOpen(false)} />
          <RunAgainDialog
            open={againOpen}
            recipe={recipe}
            stepTypes={stepTypes}
            lastInputs={run?.inputs ?? {}}
            estimate={estimate}
            onClose={() => setAgainOpen(false)}
            onRun={(values, useCache) => {
              edit((r) => {
                r.inputs.forEach((i) => (i.default = values[i.key] ?? i.default));
                return r;
              });
              doRun(values, useCache);
            }}
          />

          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.15 }}
                className="absolute right-4 bottom-12 z-[60] max-w-sm border border-danger/50 bg-panel px-3 py-2 font-mono text-[11px] text-[#ff9aa0]"
              >
                {error}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </ReactFlowProvider>
    </MotionConfig>
  );
}

function Booting() {
  return (
    <div className="flex h-full items-center justify-center">
      <span className="label pulse-dot">Loading recipes</span>
    </div>
  );
}

function Offline() {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="w-[420px] border border-line-2 bg-panel p-5">
        <div className="label">Backend not reachable</div>
        <p className="mt-3 text-[13px] leading-5 text-fg-2">
          Couldn&apos;t reach the Recipes API at <span className="font-mono text-fg">{API_URL}</span>. Start both servers from the repo root:
        </p>
        <pre className="mt-3 border border-line bg-sunken px-3 py-2 font-mono text-[12px] text-fg">make dev</pre>
      </div>
    </div>
  );
}
