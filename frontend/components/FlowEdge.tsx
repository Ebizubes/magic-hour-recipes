"use client";

import { getBezierPath, type Edge, type EdgeProps } from "@xyflow/react";
import { animate, useReducedMotion } from "framer-motion";
import { memo, useEffect, useRef, useState } from "react";

export type FlowEdgeData = {
  state: "idle" | "armed" | "active" | "done";
  pulseAt: number | null; // when upstream finished: a dot travels to the next node
};
export type FlowEdgeType = Edge<FlowEdgeData, "flow">;

function FlowEdgeImpl({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps<FlowEdgeType>) {
  const [path] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, curvature: 0.35 });
  const pathRef = useRef<SVGPathElement>(null);
  const dotRef = useRef<SVGGElement>(null);
  const [traveling, setTraveling] = useState(false);
  const reduce = useReducedMotion();
  const state = data?.state ?? "idle";
  const pulseAt = data?.pulseAt ?? null;

  useEffect(() => {
    if (!pulseAt || reduce || Date.now() - pulseAt > 1200) return;
    const p = pathRef.current;
    const dot = dotRef.current;
    if (!p || !dot) return;
    const len = p.getTotalLength();
    setTraveling(true);
    const controls = animate(0, 1, {
      duration: 0.7,
      ease: [0.45, 0, 0.2, 1],
      onUpdate: (t) => {
        const pt = p.getPointAtLength(t * len);
        dot.setAttribute("transform", `translate(${pt.x} ${pt.y})`);
      },
      onComplete: () => setTraveling(false),
    });
    return () => controls.stop();
  }, [pulseAt, reduce]);

  const stroke =
    state === "active" ? "rgba(167,139,250,0.55)" : state === "done" ? "rgba(255,255,255,0.28)" : state === "armed" ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.12)";

  return (
    <g>
      <path ref={pathRef} id={id} d={path} fill="none" stroke={stroke} strokeWidth={1} style={{ transition: "stroke 200ms cubic-bezier(.2,.8,.2,1)" }} />
      {state === "active" && !reduce && (
        <path d={path} fill="none" stroke="rgba(196,181,253,0.7)" strokeWidth={1} strokeDasharray="2 10">
          <animate attributeName="stroke-dashoffset" from="24" to="0" dur="0.9s" repeatCount="indefinite" />
        </path>
      )}
      <g ref={dotRef} style={{ opacity: traveling ? 1 : 0, transition: "opacity 120ms" }}>
        <circle r={9} fill="url(#dot-glow)" />
        <circle r={2.25} fill="#ede9fe" />
      </g>
    </g>
  );
}

export const FlowEdge = memo(FlowEdgeImpl);

/** Shared SVG defs for the glowing dot. Render once inside the canvas. */
export function EdgeDefs() {
  return (
    <svg width="0" height="0" className="absolute">
      <defs>
        <radialGradient id="dot-glow">
          <stop offset="0%" stopColor="rgba(196,181,253,0.9)" />
          <stop offset="40%" stopColor="rgba(139,92,246,0.35)" />
          <stop offset="100%" stopColor="rgba(139,92,246,0)" />
        </radialGradient>
      </defs>
    </svg>
  );
}
