"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { fmtElapsed, pad2, refInput, refStep } from "@/lib/recipe";
import type { Recipe, RecipeStep, RunView, StepField, StepType } from "@/lib/types";
import { IconCode, IconTrash, IconUpload, StepIcon } from "./icons";
import { Thumb } from "./Thumb";
import { Button, CopyButton, Label, Tag } from "./ui";

type Props = {
  recipe: Recipe;
  stepTypes: StepType[];
  selected: string | null;
  run: RunView | null;
  onSelect: (id: string | null) => void;
  onParam: (stepId: string, key: string, value: unknown) => void;
  onInput: (key: string, value: string) => void;
  onRemove: (stepId: string) => void;
  onOpenApi: () => void;
};

export function Inspector(props: Props) {
  const step = props.recipe.steps.find((s) => s.id === props.selected) ?? null;
  return (
    <aside className="flex h-full w-[296px] shrink-0 flex-col border-l border-line bg-panel">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step?.id ?? "recipe"}
          initial={{ opacity: 0, x: 6 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -6 }}
          transition={{ duration: 0.15, ease: [0.2, 0.8, 0.2, 1] }}
          className="flex min-h-0 flex-1 flex-col"
        >
          {step ? <StepPanel {...props} step={step} /> : <RecipePanel {...props} />}
        </motion.div>
      </AnimatePresence>
    </aside>
  );
}

function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="border-b border-line px-4 py-4">
      <div className="mb-3 flex items-center justify-between">
        <Label>{title}</Label>
        {right}
      </div>
      {children}
    </section>
  );
}

function RecipePanel({ recipe, stepTypes, run, onSelect, onInput, onOpenApi }: Props) {
  const typeMap = Object.fromEntries(stepTypes.map((t) => [t.type, t]));
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="border-b border-line px-4 pt-4 pb-4">
        <Label>Recipe</Label>
        <div className="mt-2 text-[15px] font-medium tracking-[-0.01em] text-fg">{recipe.name}</div>
        {recipe.description && <p className="mt-1 text-[12.5px] leading-[18px] text-fg-3">{recipe.description}</p>}
      </div>

      <Section title={`Inputs · ${recipe.inputs.length}`} right={<span className="font-mono text-[10px] text-fg-4">swap per run</span>}>
        <div className="space-y-3">
          {recipe.inputs.map((inp) => (
            <div key={inp.key}>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[12px] text-fg-2">{inp.label}</span>
                <span className="font-mono text-[10px] text-fg-4">$inputs.{inp.key}</span>
              </div>
              <textarea className="field" rows={inp.kind === "textarea" ? 3 : 1} value={inp.default} onChange={(e) => onInput(inp.key, e.target.value)} />
            </div>
          ))}
        </div>
      </Section>

      <Section title={`Pipeline · ${recipe.steps.length} steps`}>
        <ol className="-mx-1">
          {recipe.steps.map((s, i) => {
            const st = run?.steps[s.id]?.status;
            return (
              <li key={s.id}>
                <button onClick={() => onSelect(s.id)} className="group flex h-8 w-full items-center gap-2.5 px-1 text-left transition-colors hover:bg-white/[0.03]">
                  <span className="font-mono text-[10px] text-fg-4">{pad2(i + 1)}</span>
                  <StepIcon type={s.type} size={12} className="text-fg-3 group-hover:text-fg-2" />
                  <span className="whitespace-nowrap text-[12.5px] text-fg-2 group-hover:text-fg">{s.label || typeMap[s.type]?.label}</span>
                  <span className="truncate font-mono text-[10px] text-fg-4">{typeMap[s.type]?.tool}</span>
                  <span className="ml-auto">
                    {st === "completed" && <span className="block h-1.5 w-1.5 bg-fg-2" />}
                    {st === "running" && <span className="pulse-dot block h-1.5 w-1.5 bg-accent-2" />}
                    {st === "failed" && <span className="block h-1.5 w-1.5 bg-danger" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </Section>

      <Section title="API">
        <div className="mb-3 flex items-center justify-between border border-line bg-sunken px-2.5 py-2">
          <div className="min-w-0">
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-fg-4">Recipe ID</div>
            <div className="truncate font-mono text-[12px] text-fg">{recipe.id ?? "unsaved"}</div>
          </div>
          {recipe.id && <CopyButton text={recipe.id} label="Copy" />}
        </div>
        <Button variant="secondary" className="w-full" onClick={onOpenApi}>
          <IconCode size={13} /> Use via API
        </Button>
      </Section>
    </div>
  );
}

function StepPanel({ recipe, stepTypes, step, run, onParam, onInput, onRemove, onSelect }: Props & { step: RecipeStep }) {
  const type = stepTypes.find((t) => t.type === step.type);
  const index = recipe.steps.findIndex((s) => s.id === step.id);
  const sr = run?.steps[step.id];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="border-b border-line px-4 pt-4 pb-4">
          <div className="flex items-center justify-between">
            <Label>
              Step {pad2(index + 1)} / {step.label || type?.label}
            </Label>
            <button onClick={() => onSelect(null)} className="font-mono text-[10px] uppercase tracking-[0.12em] text-fg-4 transition-colors hover:text-fg-2">
              Esc
            </button>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <StepIcon type={step.type} size={14} className="text-fg-2" />
            <span className="text-[15px] font-medium tracking-[-0.01em] text-fg">{type?.tool}</span>
          </div>
          {type?.description && <p className="mt-1.5 text-[12.5px] leading-[18px] text-fg-3">{type.description}</p>}
        </div>

        <Section title="Settings">
          <div className="space-y-3.5">
            {type?.fields.map((f) => (
              <FieldControl key={f.key} field={f} step={step} recipe={recipe} onParam={onParam} onInput={onInput} />
            ))}
          </div>
        </Section>

        {sr && sr.status !== "pending" && (
          <Section title="Last run" right={<Tag tone={sr.status === "failed" ? "danger" : sr.status === "running" ? "accent" : "default"}>{sr.cached ? "cached" : sr.status}</Tag>}>
            {sr.output && (
              <div className="mb-3 aspect-video border border-line">
                <Thumb artifact={sr.output} playOnHover />
              </div>
            )}
            <dl className="grid grid-cols-2 gap-px border border-line bg-line font-mono text-[11px]">
              {[
                ["Elapsed", fmtElapsed(sr.elapsed)],
                ["Credits", String(sr.credits)],
              ].map(([k, v]) => (
                <div key={k} className="bg-panel px-2.5 py-2">
                  <dt className="text-[9.5px] uppercase tracking-[0.12em] text-fg-4">{k}</dt>
                  <dd className="tabular mt-0.5 text-fg">{v}</dd>
                </div>
              ))}
            </dl>
            {sr.error && <p className="mt-3 border-l border-danger/60 pl-2 font-mono text-[11px] leading-4 text-[#ff9aa0]">{sr.error}</p>}
          </Section>
        )}
      </div>
      <div className="border-t border-line p-3">
        <Button variant="ghost" size="sm" className="w-full !justify-start text-fg-3" onClick={() => onRemove(step.id)} disabled={recipe.steps.length <= 1}>
          <IconTrash size={12} /> Remove step
        </Button>
      </div>
    </div>
  );
}

function FieldControl({
  field,
  step,
  recipe,
  onParam,
  onInput,
}: {
  field: StepField;
  step: RecipeStep;
  recipe: Recipe;
  onParam: Props["onParam"];
  onInput: Props["onInput"];
}) {
  const raw = step.params[field.key] ?? field.default;
  const boundInput = refInput(raw);
  const inputDef = boundInput ? recipe.inputs.find((i) => i.key === boundInput) : undefined;

  const head = (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <span className="text-[12px] text-fg-2">{field.label}</span>
      {boundInput && <Tag tone="accent">Run input</Tag>}
    </div>
  );
  const help = field.help && <p className="mt-1.5 text-[11px] leading-4 text-fg-4">{field.help}</p>;

  if (field.is_input) {
    const src = refStep(raw);
    const srcIdx = recipe.steps.findIndex((s) => s.id === src);
    return (
      <div>
        {head}
        <div className="flex h-8 items-center gap-2 border border-dashed border-line-2 px-2.5 font-mono text-[11px] text-fg-3">
          <span className="text-fg-4">←</span>
          {src ? (
            <>
              <span className="text-fg-2">
                {pad2(srcIdx + 1)} / {src}
              </span>
              <span className="text-fg-4">.output</span>
            </>
          ) : (
            <span className="text-danger">not connected</span>
          )}
        </div>
      </div>
    );
  }

  if (boundInput && inputDef) {
    return (
      <div>
        {head}
        <textarea className="field" rows={inputDef.kind === "textarea" ? 4 : 1} value={inputDef.default} onChange={(e) => onInput(boundInput, e.target.value)} />
        <p className="mt-1.5 font-mono text-[10px] text-fg-4">$inputs.{boundInput}</p>
      </div>
    );
  }

  switch (field.kind) {
    case "select":
      return (
        <div>
          {head}
          <select className="field h-8 !py-0" value={String(raw ?? "")} onChange={(e) => onParam(step.id, field.key, e.target.value)}>
            {field.options?.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
          {help}
        </div>
      );
    case "number":
      return (
        <div>
          {head}
          <input type="number" className="field tabular h-8 font-mono" value={Number(raw ?? 0)} min={1} max={60} onChange={(e) => onParam(step.id, field.key, Number(e.target.value))} />
          {help}
        </div>
      );
    case "multiselect": {
      const vals = (raw as string[]) ?? [];
      return (
        <div>
          {head}
          <div className="flex gap-px border border-line bg-line">
            {field.options?.map((o) => {
              const on = vals.includes(o);
              return (
                <button
                  key={o}
                  onClick={() => onParam(step.id, field.key, on ? vals.filter((v) => v !== o) : field.options!.filter((x) => x === o || vals.includes(x)))}
                  className={`h-8 flex-1 font-mono text-[11px] transition-colors duration-150 ${on ? "bg-raised text-fg" : "bg-panel text-fg-4 hover:text-fg-2"}`}
                >
                  {o}
                </button>
              );
            })}
          </div>
          {help}
        </div>
      );
    }
    case "textarea":
      return (
        <div>
          {head}
          <textarea className="field" rows={4} value={String(raw ?? "")} onChange={(e) => onParam(step.id, field.key, e.target.value)} />
          {help}
        </div>
      );
    default:
      return field.key === "image_url" ? (
        <UploadField value={String(raw ?? "")} head={head} help={help} onChange={(v) => onParam(step.id, field.key, v)} />
      ) : (
        <div>
          {head}
          <input className="field h-8" value={String(raw ?? "")} onChange={(e) => onParam(step.id, field.key, e.target.value)} />
          {help}
        </div>
      );
  }
}

function UploadField({ value, head, help, onChange }: { value: string; head: React.ReactNode; help: React.ReactNode; onChange: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      {head}
      <div className="flex gap-1.5">
        <input className="field h-8 min-w-0 font-mono text-[11px]" placeholder="https://… or upload" value={value} onChange={(e) => onChange(e.target.value)} />
        <Button
          size="md"
          variant="secondary"
          className="shrink-0"
          disabled={busy}
          onClick={() => ref.current?.click()}
          aria-label="Upload image"
        >
          <IconUpload size={12} />
        </Button>
        <input
          ref={ref}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setBusy(true);
            try {
              onChange((await api.upload(file)).url);
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>
      {value && (
        <button className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-fg-4 hover:text-fg-2" onClick={() => onChange("")}>
          Clear, generate instead
        </button>
      )}
      {help}
    </div>
  );
}
