export type FieldKind = "text" | "textarea" | "select" | "number" | "toggle" | "multiselect";

export interface StepField {
  key: string;
  label: string;
  kind: FieldKind;
  default: unknown;
  options: string[] | null;
  help: string | null;
  is_input: boolean;
}

export interface StepType {
  type: string;
  label: string;
  tool: string;
  description: string;
  output_kind: "image" | "video" | "videos";
  fields: StepField[];
}

export interface RecipeInput {
  key: string;
  label: string;
  kind: "text" | "textarea" | "image";
  default: string;
  help?: string | null;
}

export interface RecipeStep {
  id: string;
  type: string;
  label?: string | null;
  params: Record<string, unknown>;
  position?: { x: number; y: number } | null;
}

export interface Recipe {
  id: string | null;
  name: string;
  description: string;
  template: string | null;
  inputs: RecipeInput[];
  steps: RecipeStep[];
  created_at?: number | null;
  updated_at?: number | null;
}

export interface Artifact {
  kind: "image" | "video" | "audio";
  url: string;
  path?: string | null;
  remote_url?: string | null;
  width?: number | null;
  height?: number | null;
  duration?: number | null;
  label?: string | null;
  poster?: string | null;
}

export type StepStatus = "pending" | "running" | "completed" | "failed" | "skipped";

export interface StepRun {
  status: StepStatus;
  progress: number;
  message: string | null;
  startedAt: number | null; // client clock (ms)
  elapsed: number | null; // seconds, from server
  credits: number;
  cached: boolean;
  output: Artifact | null;
  outputs: Record<string, Artifact>;
  error: string | null;
}

export interface LogLine {
  seq: number;
  ts: number;
  kind: string;
  step: string | null;
  text: string;
  tone?: "default" | "accent" | "danger" | "muted" | "ok";
}

export interface RunView {
  id: string;
  status: "queued" | "running" | "completed" | "failed";
  mode: "mock" | "live";
  steps: Record<string, StepRun>;
  credits: number;
  startedAt: number;
  finishedAt: number | null;
  log: LogLine[];
  outputs: Record<string, Artifact>;
  lastSeq: number;
  handoff: { from: string; to: string; at: number } | null;
  inputs: Record<string, string>;
}

export interface RunEvent {
  seq: number;
  type: string;
  ts: number;
  run_id: string;
  step_id: string | null;
  data: Record<string, unknown>;
}

export interface RunSummary {
  id: string;
  recipe_id: string | null;
  status: string;
  credits: number;
  created_at: number;
  finished_at: number | null;
  mode: string;
  inputs: Record<string, string>;
}
