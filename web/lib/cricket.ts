export const DISMISSALS = ["Bowled", "Caught", "LBW", "Run out", "Stumped"] as const;
export type Dismissal = (typeof DISMISSALS)[number];
export type Extra = "wd" | "nb" | "b" | "lb";
export type Ball = { seq: number; bowler: string; runs: number; extra?: Extra; wicket?: Dismissal };

export const MAX_BALLS = 120; // 20 overs

export const isLegal = (b: Ball) => b.extra !== "wd" && b.extra !== "nb";
export const oversPlain = (legal: number) => {
  const [o, b] = [Math.floor(legal / 6), legal % 6];
  if (!o && b) return `${b} ${b === 1 ? "ball" : "balls"} into 20 overs`;
  return b ? `${o} ${o === 1 ? "over" : "overs"} and ${b} ${b === 1 ? "ball" : "balls"} of 20 overs` : `${o} of 20 overs`;
};
export const oversText = (legal: number) => `${Math.floor(legal / 6)}.${legal % 6}`;
/** Scorebook ball number for the nth legal ball: the sixth of the 17th over is 16.6, not 17.0. */
export const ballNumber = (n: number) => `${Math.floor((n - 1) / 6)}.${((n - 1) % 6) + 1}`;
export const runRate = (runs: number, legal: number) => (legal > 0 ? (runs * 6) / legal : 0);

/** Short label and spoken word, so a delivery is never identified by colour alone. */
export function ballLabel(b: Ball): [string, string] {
  if (b.wicket) return ["W", "OUT"];
  if (b.extra === "wd") return ["WD", "WIDE"];
  if (b.extra === "nb") return ["NB", "NO BALL"];
  if (b.extra === "b") return [`${b.runs}B`, "BYE"];
  if (b.extra === "lb") return [`${b.runs}LB`, "LEG BYE"];
  if (b.runs === 4) return ["4", "FOUR"];
  if (b.runs === 6) return ["6", "SIX"];
  return [String(b.runs), b.runs === 0 ? "DOT" : b.runs === 1 ? "RUN" : "RUNS"];
}

export type Moment = "four" | "six" | "out";
/** The balls worth an animation. */
export function momentOf(b?: Ball): Moment | undefined {
  if (b?.wicket) return "out";
  if (!b || b.extra) return undefined;
  return b.runs === 6 ? "six" : b.runs === 4 ? "four" : undefined;
}

export type Batter = { name: string; runs: number; balls: number; fours: number; sixes: number; out?: Dismissal };
export type Bowler = { name: string; legal: number; runs: number; wickets: number };

// shortcut: no runs off the bat on a no-ball, no extra runs on a wide, run-outs score no runs
// and remove the striker. The real engine (Release 1) needs all of these.
export function summarize(balls: Ball[], order: string[], target?: number) {
  const batters: Batter[] = order.slice(0, 2).map((name) => ({ name, runs: 0, balls: 0, fours: 0, sixes: 0 }));
  const bowlers = new Map<string, Bowler>();
  let [striker, other] = [0, 1];
  let runs = 0;
  let wickets = 0;
  let legal = 0;
  let thisOver: Ball[] = [];
  let freeHit = false;
  let lastOut: Batter | undefined;

  for (const b of balls) {
    if (legal % 6 === 0 && thisOver.some(isLegal)) thisOver = [];
    thisOver.push(b);
    runs += b.runs;

    const bowler = bowlers.get(b.bowler) ?? { name: b.bowler, legal: 0, runs: 0, wickets: 0 };
    bowlers.set(b.bowler, bowler);
    if (b.extra !== "b" && b.extra !== "lb") bowler.runs += b.runs;

    const bat = batters[striker];
    if (b.extra !== "wd") bat.balls++;
    if (!b.extra) {
      bat.runs += b.runs;
      if (b.runs === 4) bat.fours++;
      if (b.runs === 6) bat.sixes++;
    }

    if (b.wicket) {
      wickets++;
      bat.out = b.wicket;
      lastOut = bat;
      if (b.wicket !== "Run out") bowler.wickets++;
      if (batters.length < order.length) {
        striker = batters.push({ name: order[batters.length], runs: 0, balls: 0, fours: 0, sixes: 0 }) - 1;
      }
    } else if (b.extra !== "wd" && b.extra !== "nb" && b.runs % 2 === 1) {
      [striker, other] = [other, striker];
    }

    if (isLegal(b)) {
      freeHit = false;
      legal++;
      bowler.legal++;
      if (legal % 6 === 0) [striker, other] = [other, striker];
    } else if (b.extra === "nb") {
      freeHit = true;
    }
  }

  const done = wickets >= 10 || legal >= MAX_BALLS || (target !== undefined && runs >= target);
  const need = target === undefined ? undefined : Math.max(target - runs, 0);
  return {
    runs,
    wickets,
    legal,
    need,
    ballsLeft: MAX_BALLS - legal,
    done,
    freeHit,
    lastOut,
    thisOver,
    batters,
    striker: batters[striker],
    nonStriker: batters[other],
    bowler: balls.length ? bowlers.get(balls[balls.length - 1].bowler) : undefined,
    bowlers: [...bowlers.values()],
  };
}
export type Summary = ReturnType<typeof summarize>;

/** Good, close or bad from the batting side's view. The words carry the meaning; colour only repeats it. */
export type Tone = "good" | "warn" | "bad";
export function chase(s: Summary, team: string, ended = false): { text: string; tone: Tone } {
  if (s.need === undefined) return { text: "Batting first", tone: "good" };
  const need = s.need;
  if (need === 0) return { text: `${team} won by ${10 - s.wickets} wicket${s.wickets === 9 ? "" : "s"}`, tone: "good" };
  if (s.done || ended) {
    return need === 1 ? { text: "Match tied", tone: "warn" } : { text: `${team} lost by ${need - 1} run${need === 2 ? "" : "s"}`, tone: "bad" };
  }
  if (s.legal === 0) return { text: "Chase starts now", tone: "warn" };
  const gap = runRate(need, s.ballsLeft) - runRate(s.runs, s.legal);
  if (gap <= 0) return { text: "Ahead", tone: "good" };
  return gap <= 2 ? { text: "Slightly behind", tone: "warn" } : { text: "Far behind", tone: "bad" };
}

/** Nobody bowls two overs in a row or more than four. shortcut: hard-coded T20 rule, make it a match setting. */
export function eligibleBowlers(balls: Ball[], names: string[]) {
  const legal = balls.filter(isLegal);
  const lastOver = legal.length && legal.length % 6 === 0 && isLegal(balls[balls.length - 1]) ? balls[balls.length - 1].bowler : undefined;
  return names.filter((n) => n !== lastOver && legal.filter((b) => b.bowler === n).length < 24);
}

/** Every ball with its scorebook number. A wide or no-ball shares the number of the ball still to be bowled. */
export function numbered(balls: Ball[]) {
  let legal = 0;
  return balls.map((ball) => ({ ball, no: ballNumber(isLegal(ball) ? ++legal : legal + 1) }));
}

/** Balls grouped by over; an over closes on its sixth legal ball. */
export function byOver(balls: Ball[]) {
  const overs: Ball[][] = [];
  let legal = 0;
  for (const b of balls) {
    const i = Math.floor(legal / 6);
    (overs[i] ??= []).push(b);
    if (isLegal(b)) legal++;
  }
  return overs;
}

/** Two-team share that always sums to 100. null when there are no votes. */
export function share(a: number, b: number): [number, number] | null {
  if (a + b === 0) return null;
  const first = Math.round((a * 100) / (a + b));
  return [first, 100 - first];
}
