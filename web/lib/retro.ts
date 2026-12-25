// Original pixel art, drawn at low resolution and scaled up without smoothing.
import type { Moment } from "./cricket.ts";
import { getPrefs } from "./prefs.ts";
import { home } from "./match.ts";
import { color } from "./theme.ts";

const HEAD = ["....HHHH", "...HHHHHH", "...HHHKKK", "...HHKKDK", "....KKKK"];
const LEGS = ["...WWWWW", "...WW.WWW", "...PP..PP", "...PP..PP", "...PP..PP", "...PP..PP", "...PP..PP", "...DDD.DDD"];
const STANCE = [
  ...HEAD, "...JJJJJ", "..JJJJJJJ", "..JJJJJJJKK", "..JJJJJJKKK", "...JJJJJ..BB", "...JJJJJ..BB",
  "...WWWWW..BB", "...WW.WWW.BB", "...PP..PP.BB", "...PP..PP.BB", "...PP..PP.BB", "...PP..PP", "...PP..PP", "...DDD.DDD",
];
const SWING = [...HEAD, "...JJJJJ", "..JJJJJJJ", "..JJJJJJJKK", "..JJJJJJKKKBBBBBBB", "...JJJJJ...BBBBBBB", "...JJJJJ", ...LEGS];
const FOLLOW = [
  "BB..HHHH", "BBBHHHHHH", ".BBHHHKKK", "..BBHKKDK", "...BBKKK", "...JKKJJ", "..JJKKJJJ", "..JJJJJJJ", "..JJJJJJJ", "...JJJJJ", "...JJJJJ", ...LEGS,
];

// The small batters who run between the wickets on top of the scoreboard.
const TOP = ["..HHH", ".HHHKK", "..KKK", ".JJJJKB", "JJJJKKBB", ".JJJ..BBB", ".JJJ...BB"];
const RUN = [
  [...TOP, ".WWWW", ".WW.WW", "PP...PP", "P.....P", "D.....DD"],
  [...TOP, "..WWW", "..WWW", "..PPP", "...PP", "...DD"],
];
const BAT_UP = ["......BB", "..HHH.BB", ".HHHKKBB", "..KKK.K", ".JJJJKK", "JJJJJ", ".JJJ", ".JJJ", ".WWWW", ".W..W", ".P..P", ".DD.DD"];

const PAINT: Record<string, string> = {
  H: home.colour, J: "#1c93c7", K: "#a5673f", D: "#0b1226", W: "#ffffff", P: "#dfe6f2", B: "#e2b26a",
};

const GLYPH: Record<string, string[]> = {
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  I: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  4: ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  6: [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
};

/** One shade per glyph row, bright to deep: runs are green, out is red. */
const WORD: Record<Moment, [string, string[]]> = {
  four: ["FOUR!", ["#e6ffee", "#b8f7cb", "#86efac", "#4ade80", "#22c55e", "#16a34a", "#15803d"]],
  six: ["SIX!", ["#f4ffe6", "#dcfcb0", "#bef264", "#8ee54a", "#4ade80", "#22c55e", "#16a34a"]],
  out: ["OUT!", ["#ffe3df", "#ffc0b8", "#ff9486", "#fb6a58", "#ef4434", "#d92d20", "#b3261e"]],
};

type Ctx = CanvasRenderingContext2D;
const dot = (c: Ctx, x: number, y: number, fill: string, w = 1, h = 1) => {
  c.fillStyle = fill;
  c.fillRect(Math.round(x), Math.round(y), w, h);
};
/** The dark edge keeps white pads visible on a pale page or bright video. */
function sprite(c: Ctx, rows: string[], x: number, y: number, flip = false) {
  for (const edge of [true, false]) {
    rows.forEach((row, j) =>
      [...row].forEach((ch, i) => {
        if (!PAINT[ch]) return;
        const px = Math.round(x) + (flip ? 8 - i : i);
        if (edge) dot(c, px - 1, y + j - 1, "#0b1226", 3, 3);
        else dot(c, px, y + j, PAINT[ch]);
      }),
    );
  }
}
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
/** 12 frames a second, like the consoles. */
const step = (ms: number) => Math.floor((ms / 1000) * 12) / 12;

function word(c: Ctx, W: number, H: number, kind: Moment, t: number) {
  const [text, shades] = WORD[kind];
  const size = Math.max(1, Math.min(Math.floor((W - 4) / (text.length * 6)), Math.floor((H - 6) / 9)));
  const x0 = Math.round((W - (text.length * 6 - 1) * size) / 2);
  const rest = Math.round(H * 0.42 - 3.5 * size);
  // Drops in, dips once, then stays still so it can be read.
  const y0 = t < 0.25 ? Math.round(mix(-8 * size, rest + size, t / 0.25)) : t < 0.35 ? rest + size : rest;
  glyphs(c, text, shades, x0, y0, size);
}

function glyphs(c: Ctx, text: string, shades: string[], x0: number, y0: number, size: number) {
  for (const edge of [true, false]) {
    [...text].forEach((ch, n) =>
      GLYPH[ch].forEach((row, j) =>
        [...row].forEach((on, i) => {
          if (on !== "#") return;
          const x = x0 + (n * 6 + i) * size;
          const y = y0 + j * size;
          if (edge) dot(c, x - 1, y - 1, "#0b1226", size + 3, size + 3);
          else dot(c, x, y, shades[j], size, size);
        }),
      ),
    );
  }
}

/** Crowd, rope, turf and pitch. The crowd jumps while `cheer` seconds are running. */
export function drawStadium(c: Ctx, W: number, H: number, cheer = 0) {
  const turf = H - 16;
  dot(c, 0, 0, color.ink, W, turf);
  const crowd = ["#33477a", "#5b6ea3", "#8b96b3", "#2a3a66", "#476098"];
  for (let row = 0; row < 3; row++) {
    for (let x = (row % 2) * 2; x < W; x += 4) {
      const jump = cheer && (Math.floor(cheer * 6) + x / 2) % 3 === 0 ? 2 : 0;
      dot(c, x, turf - 12 + row * 4 - jump, crowd[(x * 7 + row * 13) % crowd.length], 2, 3);
    }
  }
  for (let x = 0; x < W; x += 16) {
    dot(c, x, turf, "#1c6b46", 8, 16);
    dot(c, x + 8, turf, "#217a50", 8, 16);
  }
  dot(c, 0, H - 5, "#c79a62", W, 3);
  for (let x = 0; x < W; x += 6) dot(c, x, turf, "#ffffff", 4, 1);
}

/** The big scene. `ms` is time since the ball; with no `kind` the batter waits. */
export function drawRetro(c: Ctx, W: number, H: number, kind?: Moment, ms = 0, clear = false) {
  const t = step(ms);
  const ground = H - 5;
  const bx = Math.round(W * 0.13);

  c.clearRect(0, 0, W, H);
  if (!clear) drawStadium(c, W, H, kind !== "out" && t > 0.6 ? t : 0);

  stumps(c, bx - 7, ground, kind === "out" && t > 0.4 ? t - 0.4 : 0);
  const pose = !kind || t < 0.3 ? STANCE : t < 0.5 || kind === "out" ? SWING : FOLLOW;
  sprite(c, pose, bx, ground - 18);
  if (!kind) return;

  // Ball in, then away along the ground, over the rope, or into the stumps.
  const hitX = bx + 17;
  const hitY = ground - 9;
  const at = (s: number): [number, number] => {
    if (s < 0.33) return [mix(W + 2, hitX, s / 0.33), mix(ground - 15, hitY, s / 0.33)];
    const u = Math.min((s - 0.33) / 1.1, 1);
    if (kind === "four") return [mix(hitX, W + 6, u), ground - 2 - Math.abs(Math.sin(u * 9.4)) * 9 * (1 - u)];
    if (kind === "six") return [mix(hitX, W * 0.94, u), mix(hitY, -8, u) - Math.sin(u * 3.14) * H * 0.25];
    return [mix(hitX, bx - 6, Math.min((s - 0.33) / 0.08, 1)), hitY];
  };
  if (kind !== "out" || t < 0.42) {
    for (let k = 4; k >= 0; k--) {
      const s = t - k * 0.05;
      if (s < 0) continue;
      const [x, y] = at(s);
      dot(c, x, y, k ? (kind === "six" ? "#f2b705" : "#8b96b3") : "#ffffff", k ? 1 : 2, k ? 1 : 2);
    }
  }
  if (kind !== "out" && t >= 0.33 && t < 0.5) {
    for (const [dx, dy] of [[0, -4], [4, 0], [0, 4], [3, -3], [3, 3]]) dot(c, hitX + dx, hitY + dy, "#fff0a3", 2, 1);
  }
  if (kind === "six") {
    [[0.24, 0.3, 1], [0.78, 0.24, 1.3], [0.52, 0.16, 1.6]].forEach(([fx, fy, start], n) => {
      const age = t - start;
      if (age < 0 || age > 0.9) return;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * 6.28;
        const r = age * H * 0.42;
        dot(c, W * fx + Math.cos(a) * r, H * fy + Math.sin(a) * r + age * age * 10, ["#f2b705", "#ffffff", "#4ade80"][(i + n) % 3], 2, 2);
      }
    });
  }
  if (t >= 0.7) word(c, W, H, kind, t - 0.7);
}

export const TAKEOVER_MS = 2100; // gone before the next ball, which comes every 2.5 seconds

/** The whole screen for a 4, a 6 or a wicket: colour bursts out from the middle in blocks and one huge number or OUT lands on it. */
export function drawTakeover(c: Ctx, W: number, H: number, kind: Moment, ms: number) {
  const t = step(ms);
  const cx = W / 2;
  const cy = H * 0.4;
  const out = kind === "out";
  const [deep, bright] = out ? ["#a30f0fd9", "#c81e1ed9"] : kind === "six" ? ["#0f8a43d9", "#1fb35ad9"] : ["#0b7a3bd9", "#15964ad9"];
  const reach = (t / 0.25) * Math.hypot(W, H) * 0.75;
  for (let y = 0; y < H; y += 6) {
    for (let x = 0; x < W; x += 6) {
      const far = Math.hypot(x + 3 - cx, y + 3 - cy);
      if (far > reach + ((x * 7 + y * 13) % 5) * 5) continue;
      // Runs send slow waves out to the rope. A wicket stays still and heavy.
      dot(c, x, y, Math.floor(far / 15 - (out ? 0 : t * 3)) % 2 ? deep : bright, 6, 6);
    }
  }

  const bits = out ? ["#e2a24a", "#f4c67a", "#ffc0b8", "#5c0808"] : ["#ffffff", "#bef264", "#86efac", "#f2b705"];
  const age = t - 0.2;
  for (let i = 0; age > 0 && i < (kind === "six" ? 90 : 45); i++) {
    const a = i * 2.4;
    const speed = 12 + ((i * 53) % 89);
    const size = 1 + (i % 3);
    dot(c, cx + Math.cos(a) * speed * age, cy + Math.sin(a) * speed * age + 45 * age * age, bits[i % bits.length], size, size);
  }

  const text = out ? "OUT" : kind === "six" ? "6" : "4";
  const size = Math.max(1, Math.min(Math.floor((W * 0.86) / (text.length * 6 - 1)), Math.floor((H * 0.6) / 7)));
  const rest = Math.round(cy - 3.5 * size);
  const y = t < 0.17 ? -8 * size : t < 0.25 ? rest + size : rest;
  const shades = out ? ["#ffffff", "#ffffff", "#fff4f2", "#ffe3df", "#ffd3cd", "#ffc0b8", "#ffb0a6"] : ["#ffffff", "#ffffff", "#f6fff0", "#ecffe0", "#dcfcc8", "#cbf7b0", "#b9f09a"];
  glyphs(c, text, shades, Math.round(cx - ((text.length * 6 - 1) * size) / 2), y, size);
}

/** Three stumps and bails; `broken` is seconds since the ball hit them. */
function stumps(c: Ctx, x0: number, ground: number, broken = 0) {
  for (let i = 0; i < 3; i++) {
    const x = x0 + i * 3;
    if (!broken) {
      dot(c, x + 1, ground - 11, "#0b1226", 1, 11);
      dot(c, x, ground - 11, "#f4c67a", 1, 11);
    } else {
      const lean = Math.min(broken * 14, 9) * (i - 1.6);
      const lift = Math.max(0, 14 * broken - 16 * broken * broken);
      for (let k = 0; k < 11; k++) dot(c, x + (lean * k) / 11, ground - k - lift, "#e2a24a", 2, 1);
    }
  }
  if (!broken) dot(c, x0, ground - 12, "#d92d20", 8, 1);
  else if (broken < 1) {
    dot(c, x0 - 2 - broken * 14, ground - 14 - 40 * broken + 40 * broken * broken, "#d92d20", 3, 1);
    dot(c, x0 + 5 + broken * 10, ground - 14 - 50 * broken + 50 * broken * broken, "#d92d20", 3, 1);
  }
}

export const LANE_H = 22;
export type LaneState = "run" | "rest" | Moment;

/**
 * The live signal: two batters keep running between the wickets on top of the scoreboard.
 * They stop when the match is not live, so movement always means the score is still coming in.
 * `clock` counts running time only, so they carry on from where they stopped.
 */
export function drawLane(c: Ctx, W: number, clock: number, state: LaneState, since = 0) {
  const t = step(clock);
  const wicketL = 2;
  const wicketR = W - 9;
  const from = wicketL + 10;
  const to = wicketR - 12;
  const trip = Math.max((to - from) / 60, 0.5); // 60 pixels a second on every width
  const lap = (t / trip) % 2;
  const u = lap < 1 ? lap : 2 - lap;
  const right = lap < 1;

  stumps(c, wicketL, LANE_H, 0);
  stumps(c, wicketR, LANE_H, state === "out" ? Math.max(step(since), 0.01) : 0);

  if (state === "rest") {
    sprite(c, RUN[1], from, LANE_H - 12);
    sprite(c, RUN[1], to, LANE_H - 12, true);
    return;
  }
  // A throw races them to the far wicket on every run.
  if (state === "run") {
    for (let k = 4; k >= 0; k--) {
      const v = (t - k * 0.05) / trip;
      if (v < 0) continue;
      const p = v % 1;
      const x = Math.floor(v) % 2 ? mix(to + 8, from, p) : mix(from, to + 8, p);
      dot(c, x, LANE_H - 9 - Math.sin(p * 3.14) * 12, k ? "#f2b705" : "#c81e1e", k ? 1 : 2, k ? 1 : 2);
    }
  }
  const cheer = state === "four" || state === "six";
  const frame = Math.floor(t * 9) % 2;
  [{ x: mix(from, to, u), flip: !right }, { x: mix(to, from, u), flip: right }].forEach(({ x, flip }, i) => {
    const hop = cheer ? (Math.floor(step(since) * 6 + i) % 2) * 3 : 0;
    const rows = cheer ? BAT_UP : state === "out" ? RUN[1] : RUN[(frame + i) % 2];
    sprite(c, rows, x, LANE_H - 12 - hop, flip);
    if (state !== "run") return;
    // Dust kicked up behind each runner.
    for (let k = 1; k <= 3; k++) {
      if ((Math.floor(t * 12) + k) % 3) dot(c, flip ? x + 9 + k * 4 : x - k * 4, LANE_H - 1 - (k % 2) * 2, "#c79a62", 2, 1);
    }
  });
}

/** The whole ground with the two batters running across it. */
export function drawGround(c: Ctx, W: number, H: number, clock: number, state: LaneState) {
  drawStadium(c, W, H);
  c.save();
  c.translate(0, H - LANE_H - 3);
  drawLane(c, W, clock, state);
  c.restore();
}

/** People who ask for less motion get a still picture instead of the sequence. */
export const lessMotion = () => getPrefs().still || matchMedia("(prefers-reduced-motion: reduce)").matches;
export const STILL_MS = 1500;
