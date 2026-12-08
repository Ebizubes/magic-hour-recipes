"use client";

import type { Recipe, RunSummary } from "@/lib/types";
import { IconPlus, IconTrash } from "./icons";
import { Label } from "./ui";

function ago(ts: number) {
  const s = Math.max(0, Date.now() / 1000 - ts);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

export function Sidebar({
  saved,
  templates,
  runs,
  activeId,
  activeTemplate,
  onOpen,
  onNew,
  onDelete,
}: {
  saved: Recipe[];
  templates: Recipe[];
  runs: RunSummary[];
  activeId: string | null;
  activeTemplate: string | null;
  onOpen: (r: Recipe) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}) {
  const row = (active: boolean) =>
    `group relative flex w-full items-center gap-2 px-3 text-left transition-colors duration-150 ${
      active ? "bg-white/[0.045] text-fg" : "text-fg-2 hover:bg-white/[0.025] hover:text-fg"
    }`;

  return (
    <aside className="flex h-full w-[216px] shrink-0 flex-col border-r border-line bg-panel">
      <div className="flex items-center justify-between px-3 pt-4 pb-2">
        <Label>Saved recipes</Label>
        <button onClick={onNew} className="flex h-5 w-5 items-center justify-center text-fg-3 transition-colors hover:text-fg" aria-label="New recipe">
          <IconPlus size={12} />
        </button>
      </div>
      <div className="max-h-[38%] overflow-y-auto">
        {saved.length === 0 && <p className="px-3 pb-3 text-[12px] leading-[18px] text-fg-4">Nothing saved yet. Save a recipe to rerun it with new inputs or call it over the API.</p>}
        {saved.map((r) => {
          const active = r.id === activeId;
          return (
            <div key={r.id} className={`${row(active)} h-9`}>
              {active && <span className="absolute inset-y-1.5 left-0 w-px bg-accent-2" />}
              <button className="flex min-w-0 flex-1 items-center gap-2" onClick={() => onOpen(r)}>
                <span className="truncate text-[12.5px]">{r.name}</span>
                <span className="ml-auto font-mono text-[10px] text-fg-4">{r.steps.length}</span>
              </button>
              <button
                onClick={() => onDelete(r.id!)}
                className="hidden h-5 w-5 items-center justify-center text-fg-4 transition-colors hover:text-danger group-hover:flex"
                aria-label={`Delete ${r.name}`}
              >
                <IconTrash size={11} />
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-2 border-t border-line px-3 pt-4 pb-2">
        <Label>Templates</Label>
      </div>
      <div>
        {templates.map((t) => {
          const active = !activeId && activeTemplate === t.template;
          return (
            <button key={t.id} onClick={() => onOpen(t)} className={`${row(active)} flex-col !items-start py-2.5`}>
              {active && <span className="absolute inset-y-2 left-0 w-px bg-accent-2" />}
              <span className="flex w-full items-center">
                <span className="text-[12.5px]">{t.name}</span>
                <span className="ml-auto font-mono text-[10px] text-fg-4">{t.steps.length} steps</span>
              </span>
              <span className="mt-0.5 line-clamp-2 text-[11.5px] leading-4 text-fg-4">{t.description}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex min-h-0 flex-1 flex-col border-t border-line">
        <div className="px-3 pt-4 pb-2">
          <Label>Recent runs</Label>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pb-2">
          {runs.length === 0 && <p className="px-3 text-[12px] text-fg-4">No runs yet.</p>}
          {runs.slice(0, 12).map((r) => (
            <div key={r.id} className="flex h-7 items-center gap-2 px-3 font-mono text-[10.5px] text-fg-3">
              <span className={`h-1.5 w-1.5 shrink-0 ${r.status === "completed" ? "bg-fg-2" : r.status === "failed" ? "bg-danger" : "pulse-dot bg-accent-2"}`} />
              <span className="truncate text-fg-2">{r.id.replace("run_", "")}</span>
              <span className="tabular ml-auto text-fg-4">{r.credits} cr</span>
              <span className="tabular w-7 text-right text-fg-4">{ago(r.created_at)}</span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
