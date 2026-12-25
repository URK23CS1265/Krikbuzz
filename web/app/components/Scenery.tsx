"use client";
import { useEffect, useRef } from "react";
import type { Moment } from "@/lib/cricket";
import { lessMotion } from "@/lib/retro";

/**
 * The ground itself: original artwork, rendered in Blender (see /art). It stays dark so the score is the brightest thing.
 * The ball keeps turning while the score is live. A 4, a 6 or a wicket lights the edges; on the Live screen a Takeover covers it.
 */
export function Scenery({ live, moment, quiet }: { live: boolean; moment: { kind: Moment; id: number } | null; quiet: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  // Near things shift more than far things as the mouse moves, which gives the picture depth.
  useEffect(() => {
    if (lessMotion() || !matchMedia("(hover: hover)").matches) return;
    const move = (e: PointerEvent) => {
      ref.current?.style.setProperty("--mx", String(e.clientX / innerWidth - 0.5));
      ref.current?.style.setProperty("--my", String(e.clientY / innerHeight - 0.5));
    };
    addEventListener("pointermove", move);
    return () => removeEventListener("pointermove", move);
  }, []);
  const plate = (name: string, cls: string) => (
    <picture>
      <source media="(min-aspect-ratio: 1/1)" srcSet={`/art/wide${name}.webp`} />
      <img src={`/art/tall${name}.webp`} alt="" className={cls} />
    </picture>
  );
  return (
    <div ref={ref} className={`scenery ${quiet ? "quiet" : ""} ${moment?.kind ?? ""}`} aria-hidden>
      {plate("", "plate")}
      {/* Loaded ahead, because the wicket Takeover shows it for only two seconds. */}
      {plate("-out", "hidden")}
      <div className="team-light" />
      <div className="shade" />
      <div className="ball-shadow" />
      <div className="ball-path"><div className={`ball ${live ? "" : "still"}`} /></div>
    </div>
  );
}
