"use client";

import { motion } from "framer-motion";
import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { fmtElapsed } from "@/lib/recipe";
import type { Artifact, RunView } from "@/lib/types";
import { IconDownload, IconX } from "./icons";
import { Button, Label } from "./ui";

const FRAMES: { key: string; label: string; ratio: number }[] = [
  { key: "9:16", label: "TikTok / Reels", ratio: 9 / 16 },
  { key: "1:1", label: "Feed", ratio: 1 },
  { key: "16:9", label: "YouTube", ratio: 16 / 9 },
];

export function OutputsGallery({ run, onClose, onRunAgain }: { run: RunView; onClose: () => void; onRunAgain: () => void }) {
  const frames = FRAMES.filter((f) => run.outputs[f.key]);
  const elapsed = run.finishedAt ? (run.finishedAt - run.startedAt) / 1000 : null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="absolute inset-0 z-30 flex flex-col bg-bg/[0.86] backdrop-blur-[6px]"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 8, opacity: 0 }}
        transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
        className="m-auto flex w-full max-w-[1320px] flex-col px-10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-end justify-between border-b border-line pb-4">
          <div>
            <Label>Outputs · {run.id}</Label>
            <div className="mt-2 flex items-baseline gap-3">
              <h2 className="text-[20px] font-medium tracking-[-0.02em] text-fg">{frames.length} formats, ready to post</h2>
              <span className="font-mono text-[11px] text-fg-3">
                {fmtElapsed(elapsed)} · {run.credits} credits · {Object.keys(run.steps).length} steps
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Button variant="ghost" onClick={onRunAgain}>
              Run again with new inputs
            </Button>
            <a href={api.downloadAllUrl(run.id)}>
              <Button variant="primary">
                <IconDownload size={13} /> Download all
              </Button>
            </a>
            <Button variant="ghost" onClick={onClose} aria-label="Close outputs" className="!px-2">
              <IconX size={13} />
            </Button>
          </div>
        </div>

        {/* frames share one height, widths follow the true aspect ratio */}
        <div
          className="grid items-end gap-5"
          style={{ gridTemplateColumns: frames.map((f) => `minmax(0, ${f.ratio}fr)`).join(" ") }}
        >
          {frames.map((f, i) => (
            <motion.div
              key={f.key}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: 0.06 * i + 0.05, ease: [0.2, 0.8, 0.2, 1] }}
            >
              <Frame artifact={run.outputs[f.key]} ratio={f.ratio} />
              <div className="mt-3 flex items-start gap-2">
                <div className="min-w-0">
                  <div className="truncate font-mono text-[10.5px] uppercase tracking-[0.14em] text-fg">{f.label}</div>
                  <div className="tabular mt-1 truncate font-mono text-[10.5px] text-fg-4">
                    {f.key} · {run.outputs[f.key].width}×{run.outputs[f.key].height}
                  </div>
                </div>
                <a
                  href={api.downloadUrl(run.id, f.key)}
                  title={`Download ${f.key} MP4`}
                  aria-label={`Download ${f.label} MP4`}
                  className="ml-auto inline-flex h-7 w-7 shrink-0 items-center justify-center border border-line-2 text-fg-2 transition-colors hover:border-line-3 hover:bg-white/[0.04] hover:text-fg"
                >
                  <IconDownload size={12} />
                </a>
              </div>
            </motion.div>
          ))}
        </div>
        <p className="mt-5 font-mono text-[10.5px] text-fg-4">Hover to preview. Muted autoplay.</p>
      </motion.div>
    </motion.div>
  );
}

function Frame({ artifact, ratio }: { artifact: Artifact; ratio: number }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  return (
    <div
      className={`group relative w-full overflow-hidden border bg-sunken transition-colors duration-200 ${playing ? "border-line-3" : "border-line-2"}`}
      style={{ aspectRatio: ratio }}
      onMouseEnter={() => {
        ref.current?.play().catch(() => {});
        setPlaying(true);
      }}
      onMouseLeave={() => {
        ref.current?.pause();
        setPlaying(false);
      }}
    >
      <video ref={ref} src={artifact.url} poster={artifact.poster ?? undefined} muted loop playsInline preload="auto" className="absolute inset-0 h-full w-full object-cover" />
      <div className={`absolute left-2 top-2 flex items-center gap-1.5 bg-black/60 px-1.5 py-1 font-mono text-[9.5px] uppercase tracking-[0.12em] transition-opacity duration-150 ${playing ? "opacity-100" : "opacity-0"}`}>
        <span className="pulse-dot h-1.5 w-1.5 bg-accent-2" /> Preview
      </div>
    </div>
  );
}
