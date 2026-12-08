"use client";

import { Background, BackgroundVariant, Panel, ReactFlow, useNodesState, useReactFlow, type NodeTypes, type EdgeTypes } from "@xyflow/react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { edgesOf, layout, stepSummary } from "@/lib/recipe";
import type { Recipe, RunView, StepType } from "@/lib/types";
import { EdgeDefs, FlowEdge, type FlowEdgeType } from "./FlowEdge";
import { IconPlus, StepIcon } from "./icons";
import { StepNode, type StepNodeType } from "./StepNode";

const nodeTypes: NodeTypes = { step: StepNode };
const edgeTypes: EdgeTypes = { flow: FlowEdge };
const FIT = { padding: "28px", maxZoom: 1 } as const;

export function Canvas({
  recipe,
  stepTypes,
  run,
  armed,
  selected,
  onSelect,
  onMove,
  onRetry,
  onAddStep,
}: {
  recipe: Recipe;
  stepTypes: StepType[];
  run: RunView | null;
  armed: boolean;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onMove: (id: string, pos: { x: number; y: number }) => void;
  onRetry: (id: string) => void;
  onAddStep: (type: string) => void;
}) {
  const typeMap = useMemo(() => Object.fromEntries(stepTypes.map((t) => [t.type, t])), [stepTypes]);
  const positions = useMemo(() => layout(recipe), [recipe]);
  const links = useMemo(() => edgesOf(recipe), [recipe]);

  const derived: StepNodeType[] = useMemo(
    () =>
      recipe.steps.map((step, index) => {
        const upstream = links.find((l) => l.target === step.id)?.source;
        const upRun = upstream ? run?.steps[upstream] : undefined;
        return {
          id: step.id,
          type: "step",
          position: positions[step.id],
          selected: selected === step.id,
          data: {
            step,
            index,
            type: typeMap[step.type],
            summary: stepSummary(step, typeMap[step.type]),
            run: run?.steps[step.id],
            input: upRun?.status === "completed" ? upRun.output : null,
            armed,
            isFirst: !links.some((l) => l.target === step.id),
            isLast: !links.some((l) => l.source === step.id),
            onRetry,
          },
        };
      }),
    [recipe, positions, links, run, typeMap, armed, selected, onRetry],
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<StepNodeType>(derived);
  useEffect(() => {
    setNodes((prev) => derived.map((n) => ({ ...n, position: prev.find((p) => p.id === n.id && p.dragging)?.position ?? n.position })));
  }, [derived, setNodes]);

  const edges: FlowEdgeType[] = useMemo(
    () =>
      links.map((l) => {
        const s = run?.steps[l.source]?.status;
        const t = run?.steps[l.target]?.status;
        const state = s === "completed" && t === "running" ? "active" : s === "completed" && t === "completed" ? "done" : armed ? "armed" : "idle";
        const pulseAt = run?.handoff?.from === l.source ? run.handoff.at : null;
        return { id: l.id, source: l.source, target: l.target, type: "flow", data: { state, pulseAt }, selectable: false };
      }),
    [links, run, armed],
  );

  return (
    <div className="relative h-full w-full">
      <EdgeDefs />
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={(_, n) => onSelect(n.id)}
        onPaneClick={() => onSelect(null)}
        onNodeDragStop={(_, n) => onMove(n.id, n.position)}
        nodesConnectable={false}
        fitView
        fitViewOptions={FIT}
        minZoom={0.4}
        maxZoom={1.6}
        proOptions={{ hideAttribution: true }}
      >
        <Background id="dots" variant={BackgroundVariant.Dots} gap={20} size={1} color="rgba(255,255,255,0.075)" />
        <FitOnChange recipeKey={`${recipe.id}:${recipe.template}:${recipe.steps.length}`} />
        <Panel position="top-left" className="!m-3">
          <AddStep stepTypes={stepTypes} onAdd={onAddStep} />
        </Panel>
        <Panel position="bottom-left" className="!m-3">
          <ZoomControls />
        </Panel>
      </ReactFlow>
    </div>
  );
}

function FitOnChange({ recipeKey }: { recipeKey: string }) {
  const rf = useReactFlow();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => rf.fitView({ ...FIT, duration: 250 }), 30);
    return () => clearTimeout(t);
  }, [recipeKey, rf]);
  return null;
}

function ZoomControls() {
  const rf = useReactFlow();
  const btn = "flex h-7 w-7 items-center justify-center text-fg-3 transition-colors hover:bg-white/[0.04] hover:text-fg";
  return (
    <div className="flex items-center border border-line-2 bg-panel/90 font-mono text-[11px] backdrop-blur">
      <button className={btn} onClick={() => rf.zoomOut({ duration: 150 })} aria-label="Zoom out">
        −
      </button>
      <span className="h-7 w-px bg-line" />
      <button className={btn} onClick={() => rf.zoomIn({ duration: 150 })} aria-label="Zoom in">
        +
      </button>
      <span className="h-7 w-px bg-line" />
      <button className="h-7 px-2.5 text-[10px] uppercase tracking-[0.12em] text-fg-3 transition-colors hover:bg-white/[0.04] hover:text-fg" onClick={() => rf.fitView({ ...FIT, duration: 200 })}>
        Fit
      </button>
    </div>
  );
}

function AddStep({ stepTypes, onAdd }: { stepTypes: StepType[]; onAdd: (type: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative" onMouseLeave={() => setOpen(false)}>
      <button
        onClick={() => setOpen((o) => !o)}
        className={`flex h-7 items-center gap-1.5 border bg-panel/90 px-2.5 font-mono text-[10px] uppercase tracking-[0.12em] backdrop-blur transition-colors ${
          open ? "border-line-3 text-fg" : "border-line-2 text-fg-3 hover:border-line-3 hover:text-fg"
        }`}
      >
        <IconPlus size={11} /> Add step
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15, ease: [0.2, 0.8, 0.2, 1] }}
            className="absolute left-0 top-8 z-20 w-72 border border-line-2 bg-raised p-1"
          >
            <div className="label px-2 pt-1.5 pb-2">Magic Hour tools · {stepTypes.length}</div>
            {stepTypes.map((t) => {
              return (
                <button
                  key={t.type}
                  onClick={() => {
                    onAdd(t.type);
                    setOpen(false);
                  }}
                  className="flex w-full items-start gap-2.5 px-2 py-2 text-left transition-colors hover:bg-white/[0.04]"
                >
                  <StepIcon type={t.type} size={13} className="mt-0.5 text-fg-2" />
                  <span className="min-w-0">
                    <span className="block text-[12.5px] text-fg">{t.label}</span>
                    <span className="block truncate font-mono text-[10px] text-fg-3">{t.type}</span>
                  </span>
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
