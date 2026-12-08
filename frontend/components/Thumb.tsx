"use client";

import { useRef } from "react";
import type { Artifact } from "@/lib/types";

/** An artifact shown inside a fixed frame: contained over a blurred fill of itself. */
export function Thumb({ artifact, playOnHover = false, className = "" }: { artifact: Artifact; playOnHover?: boolean; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const still = artifact.kind === "image" ? artifact.url : artifact.poster;

  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-sunken ${className}`}
      onMouseEnter={() => playOnHover && ref.current?.play().catch(() => {})}
      onMouseLeave={() => {
        if (playOnHover && ref.current) {
          ref.current.pause();
          ref.current.currentTime = 0;
        }
      }}
    >
      {still && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={still} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-125 object-cover opacity-50 blur-xl" />
      )}
      {artifact.kind === "video" ? (
        <video
          ref={ref}
          src={artifact.url}
          poster={artifact.poster ?? undefined}
          muted
          loop
          playsInline
          preload="metadata"
          className="absolute inset-0 h-full w-full object-contain"
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={artifact.url} alt="" className="absolute inset-0 h-full w-full object-contain" />
      )}
    </div>
  );
}
