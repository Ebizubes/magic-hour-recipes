import type { Recipe, RecipeStep, StepType } from "./types";

export const NODE_W = 216;
export const NODE_GAP = 56;

export const pad2 = (n: number) => String(n).padStart(2, "0");

export function refStep(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const m = /^\$steps\.([^.]+)\.output/.exec(value);
  return m ? m[1] : null;
}

export function refInput(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const m = /^\$inputs\.([^.]+)$/.exec(value);
  return m ? m[1] : null;
}

export function edgesOf(recipe: Recipe): { id: string; source: string; target: string }[] {
  const out: { id: string; source: string; target: string }[] = [];
  for (const step of recipe.steps) {
    for (const v of Object.values(step.params)) {
      const src = refStep(v);
      if (src) out.push({ id: `${src}->${step.id}`, source: src, target: step.id });
    }
  }
  return out;
}

export function layout(recipe: Recipe): Record<string, { x: number; y: number }> {
  const pos: Record<string, { x: number; y: number }> = {};
  recipe.steps.forEach((s, i) => {
    pos[s.id] = s.position ?? { x: i * (NODE_W + NODE_GAP), y: 0 };
  });
  return pos;
}

/** Steps that must rerun when the given inputs change (direct + downstream). */
export function affectedSteps(recipe: Recipe, changedInputs: string[]): Set<string> {
  const affected = new Set<string>();
  for (const step of recipe.steps) {
    const vals = Object.values(step.params);
    const direct = vals.some((v) => {
      const k = refInput(v);
      return k !== null && changedInputs.includes(k);
    });
    const upstream = vals.some((v) => {
      const s = refStep(v);
      return s !== null && affected.has(s);
    });
    if (direct || upstream) affected.add(step.id);
  }
  return affected;
}

export function stepSummary(step: RecipeStep, type: StepType | undefined): string {
  const p = step.params;
  switch (step.type) {
    case "image.generate":
      return p.image_url ? "uploaded image" : [p.model, p.aspect_ratio, p.resolution].filter(Boolean).join(" · ");
    case "video.talking":
      return [p.engine, p.engine === "ugc-ad" ? p.model : p.voice || "voice", `${p.duration ?? 5}s`].filter(Boolean).join(" · ");
    case "video.subtitles":
      return `style · ${p.template ?? "karaoke"}`;
    case "video.translate":
      return `${p.target_language ?? "Spanish"} · ${p.resolution ?? "480p"}`;
    case "video.export":
      return ((p.formats as string[]) ?? []).join(" · ");
    default:
      return type?.tool ?? step.type;
  }
}

export function fmtElapsed(seconds: number | null | undefined): string {
  if (seconds == null || !isFinite(seconds)) return "--:--.-";
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${pad2(m)}:${rest.toFixed(1).padStart(4, "0")}`;
}

export function fmtClock(ts: number): string {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, "0")}`;
}

export function newStepId(recipe: Recipe, base: string): string {
  let i = 1;
  let id = base;
  while (recipe.steps.some((s) => s.id === id)) id = `${base}${++i}`;
  return id;
}

export function cloneRecipe(r: Recipe): Recipe {
  return JSON.parse(JSON.stringify(r));
}
