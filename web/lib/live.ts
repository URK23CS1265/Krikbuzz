// One match shared by every open screen in this browser.
// shortcut: localStorage only reaches tabs on this device; other phones, PCs and OBS need the WebSocket server.
import { useEffect, useState, useSyncExternalStore } from "react";
import { eligibleBowlers, momentOf, summarize, type Ball, type Moment } from "./cricket.ts";
import { balls, battingOrder, bowlerNames, target } from "./match.ts";

export type Live = {
  balls: Ball[];
  order: string[];
  bowler: string;
  paused: boolean;
  ended: boolean;
  /** Goes up only when a ball is added, so undo and corrections never replay an animation. */
  event: number;
  /** When the last ball was entered. Missing on the untouched sample. */
  at?: number;
};

const KEY = "krikbuzz-live";
export const MOMENT_MS = 2800;
const sample: Live = { balls, order: battingOrder, bowler: bowlerNames[3], paused: false, ended: false, event: 0 };

let current: Live | undefined;
const listeners = new Set<() => void>();

function parse(raw: string | null): Live {
  try {
    const v = JSON.parse(raw ?? "null");
    if (Array.isArray(v?.balls) && Array.isArray(v.order) && typeof v.event === "number") return v;
  } catch {
    // Damaged data falls back to the sample.
  }
  return sample;
}

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // storage blocked: this tab still works on its own
  }
}

export const getLive = () => (current ??= parse(read()));

function change(next: Live) {
  current = next;
  listeners.forEach((fn) => fn());
}

const onStorage = (e: StorageEvent) => {
  if (e.key === KEY || e.key === null) change(parse(e.newValue));
};

export function subscribe(fn: () => void) {
  if (listeners.size === 0) addEventListener("storage", onStorage);
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0) {
      removeEventListener("storage", onStorage);
      current = undefined; // nobody was listening, so read again next time
    }
  };
}

export function publish(next: Live) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Same as above: keep going in this tab.
  }
  change(next);
}

export const resetLive = () => publish({ ...sample, event: getLive().event });

export const withBall = (m: Live, ball: Pick<Ball, "runs" | "extra" | "wicket">): Live => ({
  ...m,
  balls: [...m.balls, { ...ball, bowler: m.bowler, seq: (m.balls.at(-1)?.seq ?? 0) + 1 }],
  event: m.event + 1,
  at: Date.now(),
});

export const useLive = () => useSyncExternalStore(subscribe, getLive, () => sample);

export function onNewBall(play: (kind: Moment | undefined, id: number) => void) {
  let seen: number | undefined;
  const off = subscribe(() => {
    const m = getLive();
    const added = seen !== undefined && m.event > seen;
    seen = m.event;
    if (added) play(momentOf(m.balls.at(-1)), m.event);
  });
  seen = getLive().event;
  return off;
}

/** The FOUR, SIX or OUT playing right now. */
export function useMoment(preview?: Moment) {
  const [moment, setMoment] = useState<{ kind: Moment; id: number } | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const play = (kind: Moment, id: number) => {
      setMoment({ kind, id });
      clearTimeout(timer);
      timer = setTimeout(() => setMoment(null), MOMENT_MS);
    };
    if (preview) play(preview, -1);
    const off = onNewBall((kind, id) => kind && play(kind, id));
    return () => {
      off();
      clearTimeout(timer);
    };
  }, [preview]);
  return moment;
}

/** The ball that arrived while this screen was open, so undo and first load don't look like a new ball. */
export function useFresh() {
  const [fresh, setFresh] = useState<{ seq?: number; id: number }>({ id: 0 });
  useEffect(() => onNewBall((_, id) => setFresh({ seq: getLive().balls.at(-1)?.seq, id })), []);
  return fresh;
}

/** Timer in a worker: browsers slow ordinary timers down when the tab is hidden. */
export function every(ms: number, fn: () => void) {
  const url = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: "text/javascript" }));
  const worker = new Worker(url);
  worker.onmessage = fn;
  return () => {
    worker.terminate();
    URL.revokeObjectURL(url);
  };
}

// Demo match: one made-up ball every 4 seconds, for trying the screens without a scorer.
const DEMO: Pick<Ball, "runs" | "extra" | "wicket">[] = [
  { runs: 0 }, { runs: 1 }, { runs: 1 }, { runs: 2 }, { runs: 4 }, { runs: 4 }, { runs: 6 }, { runs: 6 },
  { runs: 1, extra: "wd" }, { runs: 0, wicket: "Bowled" },
];
let stopDemo: (() => void) | undefined;
let beforeDemo: Live | undefined;
let waited = 0;
const demoListeners = new Set<() => void>();

function demoBall() {
  const m = getLive();
  const s = summarize(m.balls, m.order, target);
  if (s.done || m.ended || m.paused) {
    // Leave the result up for a few balls, then start the sample again.
    if (!m.paused && ++waited > 2) {
      waited = 0;
      resetLive();
    }
    return;
  }
  const can = eligibleBowlers(m.balls, bowlerNames);
  const bowler = can.includes(m.bowler) ? m.bowler : (can[0] ?? m.bowler);
  publish(withBall({ ...m, bowler }, DEMO[Math.floor(Math.random() * DEMO.length)]));
}

/** The demo borrows the screens: the real match comes back when it stops or the page closes. */
function endDemo() {
  stopDemo?.();
  stopDemo = undefined;
  if (beforeDemo) publish({ ...beforeDemo, event: getLive().event });
  beforeDemo = undefined;
  removeEventListener("pagehide", endDemo);
}

export function toggleDemo() {
  if (stopDemo) endDemo();
  else {
    beforeDemo = getLive();
    addEventListener("pagehide", endDemo);
    resetLive();
    stopDemo = every(4000, demoBall);
    demoBall();
  }
  demoListeners.forEach((fn) => fn());
}

const onDemo = (fn: () => void) => {
  demoListeners.add(fn);
  return () => void demoListeners.delete(fn);
};
export const useDemo = () => useSyncExternalStore(onDemo, () => !!stopDemo, () => false);
