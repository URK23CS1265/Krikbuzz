"use client";
import { useEffect, useRef, useState } from "react";
import type { Moment } from "@/lib/cricket";
import { prepareFloat, toggleFloat, useFloat } from "@/lib/float";
import { artReady, drawGround, drawLane, drawRetro, LANE_H, lessMotion, STILL_MS, TAKEOVER_MS, type LaneState } from "@/lib/scene";

type Now = { kind: Moment; id: number } | null;
const FRAME_MS = 33;
/** Canvases are drawn in their own units and scaled up to the screen's real pixels, so edges stay sharp. */
function fit(canvas: HTMLCanvasElement, w: number, h: number) {
  const k = ((canvas.clientHeight || h) * devicePixelRatio) / h;
  if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) Object.assign(canvas, { width: Math.round(w * k), height: Math.round(h * k) });
  const c = canvas.getContext("2d")!;
  c.setTransform(k, 0, 0, k, 0, 0);
  return c;
}

const Announce = ({ moment }: { moment: Now }) => (
  <span className="sr-only" role="status">{moment && { four: "Four runs", six: "Six runs", out: "Wicket" }[moment.kind]}</span>
);

/** A canvas `h` units tall, as wide as its box. Draws nothing while hidden by the layout. */
function useArt(h: number, paint: (c: CanvasRenderingContext2D, w: number, since: number) => void, moving: boolean, key: string) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const start = performance.now();
    const draw = () => {
      if (!canvas.clientHeight) return;
      const w = Math.round((canvas.clientWidth * h) / canvas.clientHeight);
      const c = fit(canvas, w, h);
      c.clearRect(0, 0, w, h);
      paint(c, w, lessMotion() ? STILL_MS : performance.now() - start);
    };
    const size = new ResizeObserver(draw);
    size.observe(canvas);
    void artReady().then(draw);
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

/** The stream overlay's moment: the ball and the word, on a see-through background. */
export function Scene({ moment, w, h, clear, className }: { moment: Now; w: number; h: number; clear?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const kind = moment?.kind;
  const id = moment?.id;
  useEffect(() => {
    const canvas = ref.current!;
    const start = performance.now();
    const draw = () => drawRetro(fit(canvas, w, h), w, h, kind, lessMotion() ? STILL_MS : performance.now() - start, clear);
    draw();
    void artReady().then(draw);
    if (!kind || lessMotion()) return;
    const timer = setInterval(draw, FRAME_MS);
    return () => clearInterval(timer);
  }, [kind, id, w, h, clear]);
  return (
    <>
      <canvas ref={ref} className={`scene ${className ?? ""}`} aria-hidden />
      <Announce moment={moment} />
    </>
  );
}

/** The live signal: the ball keeps travelling above the score for as long as the score is live. */
export function Lane({ live, moment, className, style }: { live: boolean; moment: Now; className?: string; style?: React.CSSProperties }) {
  const clock = useRef(0);
  const state: LaneState = moment?.kind ?? (live ? "run" : "rest");
  const ref = useArt(LANE_H, (c, w, since) => {
    if (state === "run") clock.current += FRAME_MS;
    drawLane(c, w, clock.current, state, since);
  }, state !== "rest", `${state}${moment?.id}`);
  return <canvas ref={ref} height={LANE_H} className={`lane ${className ?? ""}`} style={style} aria-hidden />;
}

const SCREEN_H = 42;
/** The stadium's LED screen. The ball travels across it while the score is live; FOUR, SIX and OUT play on it. */
export function BigScreen({ live, moment }: { live: boolean; moment: Now }) {
  const clock = useRef(0);
  const ref = useArt(SCREEN_H, (c, w, since) => {
    if (moment) return drawRetro(c, w, SCREEN_H, moment.kind, since);
    if (live) clock.current += FRAME_MS;
    drawGround(c, w, SCREEN_H, clock.current, live ? "run" : "rest");
  }, live || !!moment, `${live}${moment?.id}`);
  return (
    <div className={`screen ${moment?.kind ?? ""}`}>
      <canvas ref={ref} aria-hidden />
      <Announce moment={moment} />
    </div>
  );
}

/** A 4, a 6 or a wicket takes the whole Live screen, with the new score on it. Mount with a new key for each one. */
export function Takeover({ kind, children }: { kind: Moment; children: React.ReactNode }) {
  const [shown, setShown] = useState(true);
  const [still] = useState(children); // keeps this ball's name and score if another ball arrives early
  const [calm] = useState(lessMotion);
  useEffect(() => {
    const timer = setTimeout(() => setShown(false), TAKEOVER_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className={`takeover ${kind} ${calm ? "calm" : ""} ${shown ? "" : "over"}`} aria-hidden>
      <div className="tk-art" />
      {kind === "out" && <div className="tk-art broken" />}
      <div className="tk-wash" />
      <p className="tk-word">{{ four: "4", six: "6", out: "OUT" }[kind]}</p>
      <div className="tk-ball"><i /></div>
      <div className="tk-card">{still}</div>
    </div>
  );
}

/** The browser floats the score above other apps, the way video sites do. Hidden where that isn't possible. */
export function FloatButton() {
  const state = useFloat();
  const [blocked, setBlocked] = useState(false);
  useEffect(() => void prepareFloat(), []);
  if (state === "unsupported") return null;
  const label = state === "open" ? "Close the floating score" : "Float the score over other apps";
  return (
    <>
      <button className="round" disabled={state === "loading"} aria-label={label} title={label} onClick={() => toggleFloat().then(() => setBlocked(false), () => setBlocked(true))}>
        <svg viewBox="0 0 24 24" aria-hidden><rect x="3" y="4.5" width="18" height="13" rx="2.5" /><rect x="11.5" y="11" width="9.5" height="8.5" rx="2" fill="currentColor" /></svg>
      </button>
      {blocked && <span role="alert" className="sr-only">The browser blocked the window. Try again.</span>}
    </>
  );
}
