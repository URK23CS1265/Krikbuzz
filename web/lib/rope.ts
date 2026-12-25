// "The rope is the innings": every ball sits on the boundary rope, clockwise from the top, 20 overs to a lap.
import { byOver, isLegal, numbered, type Ball } from "./cricket.ts";

export type Point = { x: number; y: number; nx: number; ny: number };

/** Point at fraction `f` of the way round an ellipse, evenly spaced by distance, with its outward direction. */
export function rope(rx: number, ry: number) {
  const steps = 1440;
  const at = (i: number) => {
    const t = (i / steps) * 2 * Math.PI;
    return { x: rx * Math.sin(t), y: -ry * Math.cos(t) };
  };
  const far = [0];
  for (let i = 1; i <= steps; i++) {
    const [a, b] = [at(i - 1), at(i)];
    far.push(far[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  return (f: number): Point => {
    const want = (((f % 1) + 1) % 1) * far[steps];
    let [lo, hi] = [0, steps];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (far[mid] <= want) lo = mid;
      else hi = mid;
    }
    const { x, y } = at(lo + (want - far[lo]) / (far[hi] - far[lo]));
    const n = Math.hypot(x / rx ** 2, y / ry ** 2);
    return { x, y, nx: x / rx ** 2 / n, ny: y / ry ** 2 / n };
  };
}

export type Mark = { f: number; over: number; ball?: Ball; no?: string };

/** One mark per ball bowled and one per ball still to come. The first one still to come is next. */
export function ropeMarks(balls: Ball[], overs = 20): Mark[] {
  const done = byOver(balls);
  const no = numbered(balls);
  let seen = 0;
  return Array.from({ length: overs }, (_, over) => {
    const bowled = done[over] ?? [];
    const slots = bowled.length + Math.max(6 - bowled.filter(isLegal).length, 0);
    return Array.from({ length: slots }, (_, k): Mark => {
      const f = (over + 0.06 + (0.88 * (k + 0.5)) / slots) / overs;
      return k < bowled.length ? { f, over, ball: bowled[k], no: no[seen++].no } : { f, over };
    });
  }).flat();
}
