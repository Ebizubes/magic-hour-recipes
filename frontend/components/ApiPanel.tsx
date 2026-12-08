"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { API_URL } from "@/lib/api";
import type { Recipe } from "@/lib/types";
import { Code } from "./Code";
import { IconX } from "./icons";
import { CopyButton, Label, Tag } from "./ui";

type Tab = "curl" | "python" | "node";
const PROD = "https://api.magichour.ai";

function snippets(base: string, id: string, inputs: Record<string, string>) {
  const json = JSON.stringify({ inputs }, null, 2);
  const indented = (s: string, n: number) => s.split("\n").join("\n" + " ".repeat(n));
  const pyDict = JSON.stringify(inputs, null, 4).replace(/\n}/, "\n  }").split("\n").join("\n    ");
  return {
    curl: `curl -X POST ${base}/v1/recipes/${id}/run \\
  -H "Authorization: Bearer $MAGIC_HOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '${indented(json, 4).replace(/\n {4}}$/, "\n  }")}'`,
    python: `import os, time, requests

run = requests.post(
    "${base}/v1/recipes/${id}/run",
    headers={"Authorization": f"Bearer {os.environ['MAGIC_HOUR_API_KEY']}"},
    json={"inputs": ${pyDict.replace(/\n {4}}$/, "\n    }")}},
).json()

# One call replaces every async job in the recipe. Poll, or stream run["events_url"].
while (status := requests.get(run["poll_url"]).json())["status"] not in ("completed", "failed"):
    time.sleep(2)

for ratio, video in status["outputs"].items():
    print(ratio, video["url"])`,
    node: `const res = await fetch("${base}/v1/recipes/${id}/run", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.MAGIC_HOUR_API_KEY}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ inputs: ${indented(JSON.stringify(inputs, null, 2), 2)} }),
});
const run = await res.json();

// Live step events over Server-Sent Events
const events = new EventSource(run.events_url);
events.addEventListener("run_completed", (e) => {
  const { data } = JSON.parse(e.data);
  console.log(data.outputs); // { "9:16": {...}, "1:1": {...}, "16:9": {...} }
});`,
  };
}

export function ApiPanel({ open, recipe, onClose }: { open: boolean; recipe: Recipe; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("curl");
  const [target, setTarget] = useState<"prod" | "local">("prod");
  const id = recipe.id ?? "unsaved";
  const inputs = useMemo(() => Object.fromEntries(recipe.inputs.map((i) => [i.key, i.default])), [recipe.inputs]);
  const base = target === "prod" ? PROD : API_URL;
  const code = snippets(base, id, inputs)[tab];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="absolute inset-0 z-40 bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
          />
          <motion.aside
            className="absolute inset-y-0 right-0 z-50 flex w-[600px] max-w-[92vw] flex-col border-l border-line-2 bg-panel"
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-line px-5">
              <Label className="!text-fg-2">Use via API</Label>
              <button onClick={onClose} className="flex h-7 w-7 items-center justify-center text-fg-3 transition-colors hover:text-fg" aria-label="Close">
                <IconX size={13} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="border-b border-line px-5 py-5">
                <h3 className="text-[18px] font-medium tracking-[-0.02em] text-fg">One call. Every step.</h3>
                <p className="mt-1.5 max-w-[460px] text-[13px] leading-5 text-fg-3">
                  Run this recipe from your backend with new inputs. Uploads, the {recipe.steps.length} chained jobs, polling and exports happen server-side.
                </p>

                <div className="mt-5 flex items-stretch border border-line-2 bg-sunken">
                  <span className="flex items-center border-r border-line-2 bg-accent/10 px-3 font-mono text-[11px] font-medium tracking-[0.06em] text-accent-3">POST</span>
                  <span className="flex min-w-0 flex-1 items-center truncate px-3 font-mono text-[12.5px] text-fg">
                    <span className="text-fg-4">/v1/recipes/</span>
                    <span>{id}</span>
                    <span className="text-fg-4">/run</span>
                  </span>
                  <div className="flex items-center pr-1.5">
                    <CopyButton text={`${base}/v1/recipes/${id}/run`} label="URL" />
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-4 font-mono text-[10.5px]">
                  <div className="flex items-center gap-2">
                    <span className="text-fg-4">RECIPE</span>
                    <span className="text-fg-2">{id}</span>
                    {id.startsWith("tpl_") && <Tag>template · save to fork</Tag>}
                  </div>
                  <div className="ml-auto flex border border-line-2">
                    {(["prod", "local"] as const).map((t) => (
                      <button
                        key={t}
                        onClick={() => setTarget(t)}
                        className={`h-6 px-2 uppercase tracking-[0.1em] transition-colors duration-150 ${target === t ? "bg-raised text-fg" : "text-fg-4 hover:text-fg-2"}`}
                      >
                        {t === "prod" ? "api.magichour.ai" : "this demo"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-5 py-5">
                <div className="border border-line-2 bg-sunken">
                  <div className="flex h-9 items-center border-b border-line-2">
                    {(["curl", "python", "node"] as Tab[]).map((t) => (
                      <button
                        key={t}
                        onClick={() => setTab(t)}
                        className={`relative h-full px-3.5 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors duration-150 ${
                          tab === t ? "text-fg" : "text-fg-4 hover:text-fg-2"
                        }`}
                      >
                        {t === "curl" ? "cURL" : t === "python" ? "Python" : "Node"}
                        {tab === t && <motion.span layoutId="api-tab" className="absolute inset-x-0 -bottom-px h-px bg-accent-2" transition={{ duration: 0.18 }} />}
                      </button>
                    ))}
                    <div className="ml-auto pr-2">
                      <CopyButton text={code} />
                    </div>
                  </div>
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div key={tab + target} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                      <Code src={code} lang={tab === "curl" ? "bash" : tab === "python" ? "python" : "js"} />
                    </motion.div>
                  </AnimatePresence>
                </div>

                <div className="mt-5">
                  <Label className="mb-2">Response · 202</Label>
                  <div className="border border-line bg-sunken">
                    <Code
                      lang="json"
                      src={JSON.stringify(
                        {
                          id: "run_8f2c1a9e04b1",
                          recipe_id: id,
                          status: "queued",
                          events_url: `${base}/v1/runs/run_8f2c1a9e04b1/events`,
                          poll_url: `${base}/v1/runs/run_8f2c1a9e04b1`,
                        },
                        null,
                        2,
                      )}
                    />
                  </div>
                </div>

                <dl className="mt-5 grid grid-cols-3 gap-px border border-line bg-line">
                  {[
                    ["Jobs replaced", String(recipe.steps.length)],
                    ["Inputs", String(recipe.inputs.length)],
                    ["Outputs", "3 formats"],
                  ].map(([k, v]) => (
                    <div key={k} className="bg-panel px-3 py-2.5">
                      <dt className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-fg-4">{k}</dt>
                      <dd className="mt-1 text-[14px] text-fg">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
