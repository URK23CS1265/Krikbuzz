// The creator tools' own match: a prototype that stays in this browser.
// shortcut: the scorer does not post to the match server yet, so OBS and other devices don't see it.
import { useEffect, useState, useSyncExternalStore } from "react";
import { momentOf, type Ball, type Moment } from "./cricket.ts";
import { balls, battingOrder, bowlerNames } from "./match.ts";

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
