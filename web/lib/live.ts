// The live match as this fan sees it. One socket feeds every screen, and it recovers by itself.
import { useEffect, useState, useSyncExternalStore } from "react";
import { chase, momentOf, summarize, type Moment } from "./cricket.ts";
import { teams, type TeamCode } from "./match.ts";
import { api, getSession, onSession } from "./session.ts";
import { openOver, sides, type LiveBall } from "./simulator.ts";

export const MOMENT_MS = 2800;
export type Chat = { id: number; userId: string; name: string; text: string; at: string };
export type Leader = { rank: number; id: string; name: string; points: number; exact: number; attempts: number };
export type Prediction = { run: number; innings: number; over: number; bucket: string; points: number | null; actual: number | null };
export type OverDone = { run: number; innings: number; over: number; runs: number; wickets: number; bucket: string };
export type Votes = { choice: TeamCode | null; votes: Record<TeamCode, number> };
export type Emoji = "heart" | "clap" | "fire" | "cheer";
export type Link = "connecting" | "catching" | "live" | "offline";

export type State = {
  link: Link;
  running: boolean;
  /** Balls of the match being played now, both innings. */
  balls: LiveBall[];
  /** When the last live ball reached this device. */
  at?: number;
  /** Goes up for each ball that arrives live, never for replayed ones. */
  event: number;
  missed?: { from: LiveBall | undefined; count: number };
  overDone?: OverDone & { event: number };
  lastResult?: string;
  chat: Chat[];
  leaders: Leader[];
  /** Places gained (or lost, below zero) since the over before. */
  moved: Record<string, number>;
  mine: Prediction[];
  /** This device's vote and everyone's. Missing until the server has answered. */
  vote?: Votes;
  watching: number;
  reactions: Record<Emoji, number>;
};

const EMPTY: State = { link: "connecting", running: true, balls: [], event: 0, chat: [], leaders: [], moved: {}, mine: [], watching: 0, reactions: { heart: 0, clap: 0, fire: 0, cheer: 0 } };
const SEEN = "krikbuzz-seen";
let state = EMPTY;
const listeners = new Set<() => void>();
const set = (part: Partial<State>) => {
  state = { ...state, ...part };
  listeners.forEach((fn) => fn());
};
export const getLive = () => state;

// ---------- the socket ----------
let socket: WebSocket | undefined;
let retry: ReturnType<typeof setTimeout> | undefined;
let tries = 0;
let heard = 0;
let everyMs = 2500;
let replay: LiveBall[] | undefined;

function connect() {
  clearTimeout(retry);
  if (typeof navigator !== "undefined" && navigator.onLine === false) return set({ link: "offline" });
  const last = state.balls.at(-1)?.seq;
  set({ link: last ? "catching" : "connecting" });
  replay = [];
  heard = Date.now();
  const s = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws?matchId=demo${last ? `&since=${last}` : ""}`);
  socket = s;
  s.onmessage = (e) => {
    if (s !== socket) return;
    heard = Date.now();
    receive(JSON.parse(e.data));
  };
  s.onclose = () => {
    if (s !== socket) return;
    set({ link: "offline" });
    // Spread out, so a whole crowd does not come back in the same moment.
    const wait = Math.min(500 * 2 ** tries++, 8000) * (0.5 + Math.random() / 2);
    retry = setTimeout(connect, wait);
  };
}

function drop() {
  const old = socket;
  socket = undefined;
  old?.close();
}

function add(balls: LiveBall[], more: LiveBall[]) {
  let all = balls;
  for (const b of more) {
    const last = all.at(-1);
    if (last && b.seq <= last.seq) continue;
    all = last && b.run !== last.run ? [b] : [...all, b];
  }
  return all;
}

function resultOf(balls: LiveBall[]) {
  const v = read(balls);
  return v.innings === 2 && v.summary.done ? v.standing.text : undefined;
}

type Message =
  | LiveBall
  | { type: "live"; lastSeq: number; running: boolean; everyMs: number }
  | { type: "status"; running: boolean }
  | { type: "commentary"; ballSeq: number; text: string; by: "ai" }
  | ({ type: "over" } & OverDone)
  | { type: "leaderboard"; leaders: Leader[] }
  | { type: "chat"; message: Chat }
  | { type: "votes"; votes: Votes["votes"] }
  | { type: "room"; watching: number; reactions: State["reactions"] };

function receive(m: Message) {
  switch (m.type) {
    case "ball": {
      if (replay) return void replay.push(m);
      if (m.seq <= (state.balls.at(-1)?.seq ?? 0)) return;
      const lastResult = m.run !== state.balls.at(-1)?.run ? resultOf(state.balls) : state.lastResult;
      set({ balls: add(state.balls, [m]), at: Date.now(), event: state.event + 1, lastResult, link: "live" });
      if (document.visibilityState === "visible") remember(m);
      return;
    }
    case "live": {
      const got = replay ?? [];
      replay = undefined;
      tries = 0;
      everyMs = m.everyMs;
      const seen = remembered();
      const known = state.balls.at(-1) ?? seen;
      if (state.balls.length && m.lastSeq < known!.seq) {
        // The server's record was reset, so its numbers began again. Start over with it.
        set({ balls: [], missed: undefined });
        drop();
        return connect();
      }
      const count = known ? got.filter((b) => b.seq > known.seq).length + (known.run !== got[0]?.run && got.length && !state.balls.length ? got[0].seq - known.seq - 1 : 0) : 0;
      const balls = add(state.balls, got);
      set({ balls, link: "live", running: m.running, at: got.length ? Date.now() : state.at, missed: count >= 3 ? { from: known, count } : state.missed });
      if (balls.length) remember(balls[balls.length - 1]);
      void api<{ messages: Chat[] }>("GET", "/matches/demo/chat").then((r) => set({ chat: r.messages }), () => {});
      void api<{ leaderboard: Leader[] }>("GET", "/matches/demo/leaderboard").then((r) => set({ leaders: r.leaderboard }), () => {});
      void loadMine();
      void api<Votes>("GET", "/matches/demo/vote").then((vote) => set({ vote }), () => {});
      return;
    }
    case "room":
      return set({ watching: m.watching, reactions: m.reactions });
    case "votes":
      if (state.vote) set({ vote: { ...state.vote, votes: m.votes } });
      return;
    case "status":
      return set({ running: m.running });
    case "commentary":
      return set({ balls: state.balls.map((b) => (b.seq === m.ballSeq ? { ...b, commentary: m.text, commentaryBy: m.by } : b)) });
    case "over":
      set({ overDone: { ...m, event: state.event } });
      if (state.mine.some((p) => p.points === null)) void loadMine();
      return;
    case "leaderboard":
      return set({ leaders: m.leaders, moved: Object.fromEntries(m.leaders.map((l) => [l.id, (state.leaders.find((o) => o.id === l.id)?.rank ?? l.rank) - l.rank])) });
    case "chat":
      if (!state.chat.some((c) => c.id === m.message.id)) set({ chat: [...state.chat, m.message].slice(-80) });
  }
}

export const castVote = async (team: TeamCode) => set({ vote: await api<Votes>("POST", "/matches/demo/vote", { team }) });
export const react = (emoji: Emoji) => api("POST", "/matches/demo/reactions", { emoji });

export async function loadMine() {
  if (!getSession()) return set({ mine: [] });
  await api<{ predictions: Prediction[] }>("GET", "/matches/demo/predictions").then((r) => set({ mine: r.predictions }), () => {});
}

// ---------- what this fan has already seen ----------
function remember(b: LiveBall) {
  try {
    const { commentary: _, ...rest } = b;
    localStorage.setItem(SEEN, JSON.stringify(rest));
  } catch {
    // Without storage there is simply no catch-up after closing the page.
  }
}
function remembered(): LiveBall | undefined {
  try {
    const b = JSON.parse(localStorage.getItem(SEEN) ?? "null");
    return typeof b?.seq === "number" && b.score ? b : undefined;
  } catch {
    return undefined;
  }
}
export const caughtUp = () => set({ missed: undefined });

// ---------- keeping it alive ----------
let stop: (() => void) | undefined;
function begin() {
  const offline = () => {
    drop();
    clearTimeout(retry);
    set({ link: "offline" });
  };
  const online = () => {
    tries = 0;
    drop();
    connect();
  };
  // A phone that slept, or a network that died quietly, leaves an open socket that says nothing.
  const quiet = () => state.link !== "offline" && state.running && Date.now() - heard > everyMs * 3 + 3000;
  const check = () => quiet() && online();
  const wake = () => document.visibilityState === "visible" && (check(), state.balls.length && remember(state.balls[state.balls.length - 1]));
  const watch = setInterval(check, 3000);
  addEventListener("offline", offline);
  addEventListener("online", online);
  document.addEventListener("visibilitychange", wake);
  const off = onSession(() => void loadMine());
  connect();
  return () => {
    clearInterval(watch);
    clearTimeout(retry);
    removeEventListener("offline", offline);
    removeEventListener("online", online);
    document.removeEventListener("visibilitychange", wake);
    off();
    drop();
  };
}

export function subscribe(fn: () => void) {
  listeners.add(fn);
  stop ??= begin();
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0) {
      stop?.();
      stop = undefined;
    }
  };
}
export const useLive = () => useSyncExternalStore(subscribe, getLive, () => EMPTY);

// ---------- reading it ----------
/** Everything a screen shows, worked out from the balls alone. */
export function read(balls: LiveBall[], innings?: 1 | 2) {
  const of = innings ?? balls.at(-1)?.innings ?? 1;
  const { batting, bowling } = sides(of);
  const mine = balls.filter((b) => b.innings === of);
  const first = summarize(balls.filter((b) => b.innings === 1), teams[sides(1).batting].order);
  const target = of === 2 ? first.runs + 1 : undefined;
  const summary = summarize(mine, teams[batting].order, target);
  return { innings: of, batting: teams[batting], bowling: teams[bowling], balls: mine, target, first, summary, standing: chase(summary, teams[batting].name) };
}
export type View = ReturnType<typeof read>;
export const teamList = [teams.VAI, teams.MEL];
export type { TeamCode };
export { openOver };

export function onNewBall(play: (kind: Moment | undefined, id: number) => void) {
  let seen = state.event;
  return subscribe(() => {
    if (state.event === seen) return;
    seen = state.event;
    play(momentOf(state.balls.at(-1)), seen);
  });
}

/** The FOUR, SIX or OUT playing right now. */
export function useMoment() {
  const [moment, setMoment] = useState<{ kind: Moment; id: number } | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const off = onNewBall((kind, id) => {
      if (!kind) return;
      setMoment({ kind, id });
      clearTimeout(timer);
      timer = setTimeout(() => setMoment(null), MOMENT_MS);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, []);
  return moment;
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
