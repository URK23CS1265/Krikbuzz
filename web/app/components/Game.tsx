"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import type { Moment } from "@/lib/cricket";
import { prepareFloat, toggleFloat, useFloat } from "@/lib/float";
import { toggleDemo, useDemo } from "@/lib/live";
import { drawGround, drawLane, drawRetro, LANE_H, lessMotion, STILL_MS, type LaneState } from "@/lib/retro";

type Now = { kind: Moment; id: number } | null;
const FRAME_MS = 83;

const Announce = ({ moment }: { moment: Now }) => (
  <span className="sr-only" role="status">{moment && { four: "Four runs", six: "Six runs", out: "Wicket" }[moment.kind]}</span>
);

/** A canvas `h` pixels tall in game pixels, as wide as its box. Draws nothing while hidden by the layout. */
function useArt(h: number, paint: (c: CanvasRenderingContext2D, w: number, since: number) => void, moving: boolean, key: string) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const c = canvas.getContext("2d")!;
    const start = performance.now();
    const draw = () => {
      if (!canvas.clientHeight) return;
      const w = Math.round((canvas.clientWidth * h) / canvas.clientHeight);
      if (canvas.width !== w) canvas.width = w;
      c.clearRect(0, 0, w, h);
      paint(c, w, lessMotion() ? STILL_MS : performance.now() - start);
    };
    const size = new ResizeObserver(draw);
    size.observe(canvas);
    const timer = moving && !lessMotion() ? setInterval(draw, FRAME_MS) : undefined;
    return () => {
      size.disconnect();
      clearInterval(timer);
    };
    // `key` names everything `paint` depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [h, moving, key]);
  return ref;
}

/** Batter beside the score. Waits quietly, then plays FOUR, SIX or OUT. */
export function Scene({ moment, w, h, clear, className }: { moment: Now; w: number; h: number; clear?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const kind = moment?.kind;
  const id = moment?.id;
  useEffect(() => {
    const c = ref.current!.getContext("2d")!;
    const start = performance.now();
    const draw = () => drawRetro(c, w, h, kind, lessMotion() ? STILL_MS : performance.now() - start, clear);
    draw();
    if (!kind || lessMotion()) return;
    const timer = setInterval(draw, FRAME_MS);
    return () => clearInterval(timer);
  }, [kind, id, w, h, clear]);
  return (
    <>
      <canvas ref={ref} width={w} height={h} className={`pixel ${className ?? ""}`} aria-hidden />
      <Announce moment={moment} />
    </>
  );
}

/** The live signal: batters run on top of the scoreboard for as long as the score is live. */
export function Lane({ live, moment, className, style }: { live: boolean; moment: Now; className?: string; style?: React.CSSProperties }) {
  const clock = useRef(0);
  const state: LaneState = moment?.kind ?? (live ? "run" : "rest");
  const ref = useArt(LANE_H, (c, w, since) => {
    if (state === "run") clock.current += FRAME_MS;
    drawLane(c, w, clock.current, state, since);
  }, state !== "rest", `${state}${moment?.id}`);
  return <canvas ref={ref} height={LANE_H} className={`pixel lane ${className ?? ""}`} style={style} aria-hidden />;
}

const GROUND_H = 42;
/** PC only: the full-width stadium. The batters run across it, and FOUR, SIX and OUT take it over. */
export function Ground({ live, moment, className }: { live: boolean; moment: Now; className?: string }) {
  const clock = useRef(0);
  const ref = useArt(GROUND_H, (c, w, since) => {
    if (moment) return drawRetro(c, w, GROUND_H, moment.kind, since);
    if (live) clock.current += FRAME_MS;
    drawGround(c, w, GROUND_H, clock.current, live ? "run" : "rest");
  }, live || !!moment, `${live}${moment?.id}`);
  return (
    <div className={className}>
      <canvas ref={ref} height={GROUND_H} className="pixel ground" aria-hidden />
      <Announce moment={moment} />
    </div>
  );
}

/** Seconds since the last ball, counting up on its own. */
export function BallAge({ at }: { at?: number }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [at]);
  if (!at || !now) return <>Waiting for the next ball</>;
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 2) return <>New ball just now</>;
  const m = Math.floor(s / 60);
  return <>Last ball {m ? `${m} minute${m > 1 ? "s" : ""}` : `${s} seconds`} ago</>;
}

export function FloatPanel() {
  const state = useFloat();
  const demo = useDemo();
  const [error, setError] = useState(false);
  useEffect(() => void prepareFloat(), []);
  return (
    <section className="panel at-float">
      <h2>Keep the score on top</h2>
      <p className="mt-1 text-sm text-quiet">
        {state === "unsupported"
          ? "This browser can't float a score over other apps. Open this page in Chrome or Edge."
          : "Opens a small score window that stays above your other apps. Keep this browser open; you can minimise it."}{" "}
        The demo match plays made-up balls, then puts your own match back.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {state !== "unsupported" && (
          <Button size="large" disabled={state === "loading"} onClick={() => toggleFloat().then(() => setError(false), () => setError(true))}>
            {state === "open" ? "Close floating score" : "Float the score"}
          </Button>
        )}
        <Button size="large" variant="secondary" aria-pressed={demo} onClick={toggleDemo}>{demo ? "Stop demo match" : "Play demo match"}</Button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-wicket">The browser blocked the window. Tap Float the score again.</p>}
    </section>
  );
}
