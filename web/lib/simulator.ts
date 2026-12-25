// The fake live match. Pure: given the balls so far it decides the next one, so it can resume after a restart.
import { eligibleBowlers, isLegal, momentOf, runRate, summarize, type Ball, type Dismissal, type Extra } from "./cricket.ts";
import { teams, type TeamCode } from "./match.ts";

/** What is stored and sent. It is also a `Ball`, so the server and every screen share one engine. */
export type LiveBall = Ball & {
  type: "ball";
  matchId: string;
  /** Goes up each time the demo match starts again. */
  run: number;
  innings: 1 | 2;
  /** 1 to 20. */
  over: number;
  /** 1 to 6. A wide or no ball shares the number of the ball still to be bowled. */
  ball: number;
  batting: TeamCode;
  striker: string;
  nonStriker: string;
  score: { runs: number; wickets: number; legal: number };
  target?: number;
  at: string;
  commentary?: string;
  commentaryBy?: "ai" | "template";
};

const FIRST: TeamCode = "MEL";
export const sides = (innings: 1 | 2) => (innings === 1 ? { batting: FIRST, bowling: "VAI" as TeamCode } : { batting: "VAI" as TeamCode, bowling: FIRST });

export function position(balls: LiveBall[]) {
  const last = balls.at(-1);
  const run = last?.run ?? 1;
  const thisRun = balls.filter((b) => b.run === run);
  const first = thisRun.filter((b) => b.innings === 1);
  const second = thisRun.filter((b) => b.innings === 2);
  const one = summarize(first, teams[FIRST].order);
  const target = one.done ? one.runs + 1 : undefined;
  if (!one.done) return { run, innings: 1 as const, balls: first, target: undefined, state: one };
  const two = summarize(second, teams.VAI.order, target);
  // The match is over, so the next ball starts it again. There is no break: the feed must never go quiet for 3 seconds.
  if (two.done) return { run: run + 1, innings: 1 as const, balls: [], target: undefined, state: summarize([], teams[FIRST].order) };
  return { run, innings: 2 as const, balls: second, target, state: two };
}

type Outcome = { runs: number; extra?: Extra; wicket?: Dismissal };
const ODDS: [number, Outcome][] = [
  [330, { runs: 0 }], [335, { runs: 1 }], [75, { runs: 2 }], [8, { runs: 3 }], [115, { runs: 4 }], [48, { runs: 6 }],
  [35, { runs: 1, extra: "wd" }], [8, { runs: 1, extra: "nb" }], [8, { runs: 1, extra: "b" }], [10, { runs: 1, extra: "lb" }],
  [22, { runs: 0, wicket: "Caught" }], [11, { runs: 0, wicket: "Bowled" }], [6, { runs: 0, wicket: "LBW" }], [3, { runs: 0, wicket: "Stumped" }], [4, { runs: 0, wicket: "Run out" }],
];
const TOTAL = ODDS.reduce((n, [w]) => n + w, 0);

export function nextBall(matchId: string, history: LiveBall[], seq: number, random = Math.random): LiveBall {
  const now = position(history);
  const { batting, bowling } = sides(now.innings);
  const startOfOver = now.state.legal % 6 === 0 && !(now.balls.at(-1) && !isLegal(now.balls.at(-1)!) );
  const can = eligibleBowlers(now.balls, teams[bowling].bowlers);
  const previous = now.balls.at(-1)?.bowler;
  const bowler = !startOfOver && previous ? previous : pickBowler(can, now.balls, now.state.legal, random);

  let pick = random() * TOTAL;
  let outcome = ODDS.find(([w]) => (pick -= w) < 0)?.[1] ?? { runs: 0 };
  if (now.state.freeHit && outcome.wicket && outcome.wicket !== "Run out") outcome = { runs: 0 };

  const ball: Ball = { seq, bowler, ...outcome };
  const after = summarize([...now.balls, ball], teams[batting].order, now.target);
  return {
    ...ball,
    type: "ball",
    matchId,
    run: now.run,
    innings: now.innings,
    over: Math.floor(now.state.legal / 6) + 1,
    ball: (now.state.legal % 6) + 1,
    batting,
    striker: now.state.striker.name,
    nonStriker: now.state.nonStriker.name,
    score: { runs: after.runs, wickets: after.wickets, legal: after.legal },
    target: now.target,
    at: new Date().toISOString(),
  };
}

/** Nobody may be left with overs that would have to be bowled back to back at the end. */
function pickBowler(can: string[], balls: Ball[], legal: number, random: () => number) {
  const left = (n: string) => 4 - Math.floor(balls.filter((b) => b.bowler === n && isLegal(b)).length / 6);
  const overs = (120 - legal) / 6;
  const must = can.filter((n) => left(n) * 2 > overs);
  const from = must.length ? must : can;
  return from[Math.floor(random() * from.length)];
}

const say = <T,>(seq: number, lines: T[]) => lines[seq % lines.length];

/** One factual line for a ball, used until AI has written one, and whenever it can't. */
export function templateLine(b: LiveBall): string {
  const { bowler, striker, seq } = b;
  const score = `${teams[b.batting].name} ${b.score.runs}/${b.score.wickets}`;
  if (b.wicket === "Run out") return `${striker} is run out! ${score}.`;
  if (b.wicket) return say(seq, [`Out! ${bowler} gets ${striker}, ${b.wicket === "LBW" ? "leg before wicket" : b.wicket.toLowerCase()}. ${score}.`, `${striker} has to go, ${b.wicket === "LBW" ? "leg before wicket" : b.wicket.toLowerCase()}. A big moment for ${bowler}. ${score}.`]);
  if (b.extra === "wd") return `${bowler} strays wide. One extra run, and the ball will be bowled again.`;
  if (b.extra === "nb") return `No ball from ${bowler}. One extra run, and the next one is a free hit.`;
  if (b.extra) return `They take one off the ${b.extra === "b" ? "bye" : "leg bye"}. ${score}.`;
  const kind = momentOf(b);
  if (kind === "six") return say(seq, [`Six! ${striker} sends ${bowler} over the rope. ${score}.`, `That is huge from ${striker}. Six runs off ${bowler}. ${score}.`]);
  if (kind === "four") return say(seq, [`Four! ${striker} finds the rope off ${bowler}. ${score}.`, `${striker} times it well and it races away for four. ${score}.`]);
  if (b.runs === 0) return say(seq, [`${bowler} to ${striker}, no run.`, `Good ball from ${bowler}. ${striker} can't score.`, `${striker} keeps ${bowler} out. No run.`]);
  return say(seq, [`${striker} takes ${b.runs === 1 ? "a single" : `${b.runs} runs`} off ${bowler}.`, `${bowler} to ${striker}, ${b.runs === 1 ? "one run" : `${b.runs} runs`}. ${score}.`]);
}

/** The facts AI may use for a ball. Anything outside this is rejected. */
export function ballFacts(b: LiveBall) {
  const balls = 120 - b.score.legal;
  const need = b.target === undefined ? undefined : Math.max(b.target - b.score.runs, 0);
  return {
    bowler: b.bowler,
    batter: b.striker,
    result: b.wicket ? `${b.striker} is out, ${b.wicket}` : b.extra ? `${{ wd: "wide", nb: "no ball", b: "bye", lb: "leg bye" }[b.extra]}, ${b.runs} run` : `${b.runs} runs`,
    battingTeam: teams[b.batting].name,
    score: `${b.score.runs}/${b.score.wickets}`,
    over: b.over,
    ball: b.ball,
    ...(need !== undefined && { runsNeeded: need, ballsLeft: balls, runsNeededPerOver: balls ? Number(runRate(need, balls).toFixed(1)) : 0 }),
  };
}

/** The over a fan can predict now: the first one with no ball in it yet. */
export function openOver(balls: LiveBall[]) {
  const p = position(balls);
  const last = p.balls.at(-1);
  const current = Math.floor(p.state.legal / 6) + 1;
  const over = last && last.over === current ? current + 1 : current;
  return over <= 20 ? { run: p.run, innings: p.innings, over } : undefined;
}
