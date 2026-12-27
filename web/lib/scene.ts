// The match animations: the rendered stadium, a spinning ball and large type, drawn on canvases
// (the big screen, the signal line, the stream overlay and the floating score).
import type { Moment } from "./cricket.ts";
import { getPrefs } from "./prefs.ts";
import { color } from "./theme.ts";

type Ctx = CanvasRenderingContext2D;
export const LANE_H = 22;
export type LaneState = "run" | "rest" | Moment;
export const TAKEOVER_MS = 2100; // gone before the next ball, which comes every 2.5 seconds
export const STILL_MS = 1500;
/** People who ask for less motion get a still picture instead of the sequence. */
export const lessMotion = () => getPrefs().still || matchMedia("(prefers-reduced-motion: reduce)").matches;

const WORD: Record<Moment, string> = { four: "FOUR", six: "SIX", out: "OUT" };
const WASH: Record<Moment, string> = { four: "#0f7a3d", six: "#0f7a3d", out: "#8f0d12" };

const load = (name: string) => {
  if (typeof Image === "undefined") return undefined;
  const image = new Image();
  image.src = `/art/${name}.webp`;
  return image;
};
// Loaded as soon as the app is, so the first wicket doesn't flash blank. The tall pair is for the full screen on phones.
const art = { wide: load("wide"), out: load("wide-out"), ball: load("ball"), tall: load("tall"), tallOut: load("tall-out") };
/** Resolves when the pictures can be drawn, for canvases that don't repaint by themselves. */
export const artReady = () => Promise.all(Object.values(art).map((i) => i?.decode().catch(() => {})));

const clamp = (v: number) => Math.min(Math.max(v, 0), 1);
const ease = (v: number) => 1 - (1 - clamp(v)) ** 3;
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

/** The ball sheet holds 24 views of one turn, 300px each. */
function ball(c: Ctx, x: number, y: number, r: number, seconds: number) {
  const sheet = art.ball;
  const f = Math.floor(seconds * 24) % 24;
  if (sheet?.complete && sheet.naturalWidth) return c.drawImage(sheet, (f % 6) * 300, Math.floor(f / 6) * 300, 300, 300, x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4);
  c.fillStyle = color.wicket;
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
}

function word(c: Ctx, text: string, x: number, y: number, size: number, grow: number) {
  c.save();
  c.translate(x, y);
  c.scale(grow, grow);
  c.font = `800 ${size}px ${getComputedStyle(document.body).fontFamily}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.shadowColor = "#0007";
  c.shadowBlur = size / 3;
  c.fillStyle = "#ffffff";
  c.fillText(text, 0, size * 0.04);
  c.restore();
}

export function drawStadium(c: Ctx, W: number, H: number, out = false) {
  c.fillStyle = color.ink;
  c.fillRect(0, 0, W, H);
  const image = out ? art.out : art.wide;
  if (!image?.complete || !image.naturalWidth) return;
  const k = Math.max(W / image.naturalWidth, H / image.naturalHeight);
  const [w, h] = [image.naturalWidth * k, image.naturalHeight * k];
  c.drawImage(image, (W - w) * 0.3, (H - h) * 0.6, w, h);
}

/** `ms` is time since the ball. With no `kind` this is the quiet stadium. `clear` leaves the background see-through. */
export function drawRetro(c: Ctx, W: number, H: number, kind?: Moment, ms = 0, clear = false) {
  const t = ms / 1000;
  c.clearRect(0, 0, W, H);
  const hit = kind === "out" ? 0.35 : 0.2;
  if (!clear) drawStadium(c, W, H, kind === "out" && t >= hit);
  if (!kind) return;
  if (!clear) {
    c.globalAlpha = 0.74 * ease((t - hit) / 0.25);
    c.fillStyle = WASH[kind];
    c.fillRect(0, 0, W, H);
    c.globalAlpha = 1;
  }

  // Four skims away along the ground, six climbs and comes closer, a wicket goes into the stumps.
  const at = (s: number): [number, number, number] => {
    if (kind === "out") {
      const u = clamp(s / hit);
      return [mix(W * 1.05, W * 0.14, u), mix(H * 0.3, H * 0.65, u), H * 0.1];
    }
    const u = clamp(s / 1.1);
    if (kind === "four") return [mix(-W * 0.05, W * 1.1, u), H * 0.84 - Math.abs(Math.sin(u * 9.4)) * H * 0.2 * (1 - u), H * 0.1];
    return [mix(-W * 0.05, W * 1.1, u), H * 0.9 - Math.sin(u * 2.3) * H * (clear ? 0.6 : 0.8), H * mix(0.07, 0.24, u)];
  };
  if (kind === "out" ? t < hit : t < 1.1) {
    for (let k = 8; k >= 0; k--) {
      const s = t - k * 0.025;
      if (s < 0) continue;
      const [x, y, r] = at(s);
      // Over a stream there is no background to hide the canvas edge, so the ball fades out before reaching it.
      const fade = clear ? clamp((Math.min(x, W - x) - r) / (H * 0.3)) : 1;
      c.globalAlpha = fade;
      if (!k) ball(c, x, y, r, t);
      else {
        c.globalAlpha = 0.3 * (1 - k / 9) * fade;
        c.fillStyle = "#ffffff";
        c.beginPath();
        c.arc(x, y, r * (1 - k / 12), 0, 7);
        c.fill();
      }
      c.globalAlpha = 1;
    }
  }
  if (t < hit + 0.1) return;
  const u = ease((t - hit - 0.1) / 0.3);
  c.globalAlpha = u;
  const size = Math.min(H * 0.66, W * 0.3);
  if (clear) {
    // Over a stream the word needs its own colour behind it.
    c.fillStyle = WASH[kind];
    c.beginPath();
    c.font = `800 ${size}px ${getComputedStyle(document.body).fontFamily}`;
    const wide = c.measureText(WORD[kind]).width + size * 0.7;
    c.roundRect((W - wide) / 2, H / 2 - size * 0.6, wide, size * 1.2, size * 0.3);
    c.fill();
  }
  word(c, WORD[kind], W / 2, H / 2, size, mix(1.8, 1, u));
  c.globalAlpha = 1;
}

function stumps(c: Ctx, x: number, broken: number) {
  c.strokeStyle = "#c08a4e";
  c.lineWidth = 1.6;
  c.lineCap = "round";
  for (let i = -1; i <= 1; i++) {
    c.beginPath();
    c.moveTo(x + i * 3, LANE_H - 3);
    c.lineTo(x + i * (3 + broken * 6), LANE_H - 16 + Math.abs(i) * broken * 3);
    c.stroke();
  }
}

/**
 * The live signal: the ball keeps travelling between the two sets of stumps, leaving a trail.
 * It stops when the match is not live, so movement always means the score is still coming in.
 * `clock` counts running time only, so it carries on from where it stopped.
 */
export function drawLane(c: Ctx, W: number, clock: number, state: LaneState, since = 0) {
  const from = 26;
  const to = W - 26;
  const trip = Math.max((to - from) / 110, 0.8); // seconds from one end to the other
  const at = (s: number): [number, number] => {
    const lap = (((s / trip) % 2) + 2) % 2;
    const u = lap < 1 ? lap : 2 - lap;
    return [mix(from, to, u), LANE_H - 8 - Math.abs(Math.sin(u * Math.PI * 3)) * 8];
  };

  c.lineCap = "round";
  c.lineWidth = 2;
  c.strokeStyle = state === "rest" ? "#b9b3a4" : state === "run" ? "#0a7e7855" : WASH[state];
  c.beginPath();
  c.moveTo(12, LANE_H - 2);
  c.lineTo(W - 12, LANE_H - 2);
  c.stroke();
  stumps(c, 17, 0);
  stumps(c, W - 17, state === "out" ? ease(since / 300) : 0);

  if (state === "rest") return void ball(c, (from + to) / 2, LANE_H - 8, 6, 0);
  if (state !== "run") {
    const wide = Math.min(W * 0.6, 64) * ease(since / 250);
    c.fillStyle = WASH[state];
    c.beginPath();
    c.roundRect((W - wide) / 2, 2, wide, LANE_H - 5, (LANE_H - 5) / 2);
    c.fill();
    return word(c, WORD[state], W / 2, LANE_H / 2 - 0.5, 12, ease(since / 250));
  }
  const t = clock / 1000;
  for (let k = 14; k > 0; k--) {
    const [x, y] = at(t - k * 0.022);
    c.globalAlpha = 0.5 * (1 - k / 15);
    c.fillStyle = "#0a7e78";
    c.beginPath();
    c.arc(x, y, 4.5 * (1 - k / 20), 0, 7);
    c.fill();
  }
  c.globalAlpha = 1;
  ball(c, ...at(t), 6, t);
}

/** The stadium with the ball travelling across the pitch. The picture already has its own stumps. */
export function drawGround(c: Ctx, W: number, H: number, clock: number, state: LaneState) {
  drawStadium(c, W, H);
  const r = H * 0.07;
  const at = (s: number): [number, number] => {
    const lap = (((s / 2.4) % 2) + 2) % 2;
    const u = lap < 1 ? lap : 2 - lap;
    return [mix(W * 0.08, W * 0.92, u), H * 0.88 - Math.abs(Math.sin(u * Math.PI * 2)) * H * 0.3];
  };
  const t = clock / 1000;
  if (state === "run") {
    c.fillStyle = "#ffffff";
    for (let k = 12; k > 0; k--) {
      c.globalAlpha = 0.45 * (1 - k / 13);
      c.beginPath();
      c.arc(...at(t - k * 0.03), r * (1 - k / 18), 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
  }
  ball(c, ...at(t), r, t);
}
