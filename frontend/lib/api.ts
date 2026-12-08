import type { Recipe, RunSummary, StepType } from "./types";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787").replace(/\/$/, "");

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail ?? body);
    } catch {}
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export interface Estimate {
  mode: "mock" | "live";
  steps: Record<string, number | null>;
  total: number;
  partial: boolean;
}

export interface RunHandle {
  id: string;
  recipe_id: string | null;
  status: string;
  mode: "mock" | "live";
  events_url: string;
  poll_url: string;
}

export const api = {
  health: () => req<{ ok: boolean; mode: "mock" | "live"; has_key: boolean }>("/v1/health"),
  stepTypes: () => req<StepType[]>("/v1/step-types"),
  templates: () => req<Recipe[]>("/v1/templates"),
  recipes: () => req<Recipe[]>("/v1/recipes"),
  createRecipe: (r: Recipe) => req<Recipe>("/v1/recipes", { method: "POST", body: JSON.stringify(r) }),
  updateRecipe: (r: Recipe) => req<Recipe>(`/v1/recipes/${r.id}`, { method: "PUT", body: JSON.stringify(r) }),
  deleteRecipe: (id: string) => req<{ ok: boolean }>(`/v1/recipes/${id}`, { method: "DELETE" }),
  runInline: (recipe: Recipe, inputs: Record<string, string>, useCache: boolean) =>
    req<RunHandle>("/v1/runs", { method: "POST", body: JSON.stringify({ recipe, inputs, use_cache: useCache }) }),
  estimate: (recipe: Recipe, inputs: Record<string, string> = {}) =>
    req<Estimate>("/v1/estimate", { method: "POST", body: JSON.stringify({ recipe, inputs }) }),
  retry: (runId: string, fromStep: string) =>
    req<RunHandle>(`/v1/runs/${runId}/retry`, { method: "POST", body: JSON.stringify({ from_step: fromStep }) }),
  runs: (recipeId?: string) => req<RunSummary[]>(`/v1/runs${recipeId ? `?recipe_id=${encodeURIComponent(recipeId)}` : ""}`),
  upload: async (file: File) => {
    const body = new FormData();
    body.append("file", file);
    const res = await fetch(`${API_URL}/v1/uploads`, { method: "POST", body });
    if (!res.ok) throw new Error("Upload failed");
    return (await res.json()) as { url: string };
  },
  downloadUrl: (runId: string, key: string) => `${API_URL}/v1/runs/${runId}/download/${encodeURIComponent(key)}`,
  downloadAllUrl: (runId: string) => `${API_URL}/v1/runs/${runId}/download.zip`,
};
