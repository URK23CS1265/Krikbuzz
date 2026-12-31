// Ask the Match. A question is matched to one of these lookups (by AI, or by words when there is no AI).
// Code works out the answer from stored balls, so there is nothing for a model to make up. Anything else is refused.
import { byOver, runRate, type Summary } from "../lib/cricket.ts";
import { teams, type TeamCode } from "../lib/match.ts";
import type { Match } from "./match.ts";

export const LOOKUPS = [
  "score", "target_and_need", "run_rate", "top_scorer", "best_bowler", "player_batting", "player_bowling", "over", "this_over", "last_over", "best_over",
  "sixes", "fours", "wickets", "extras", "batting_now", "bowling_now", "last_ball", "balls_left", "first_innings", "teams", "none",
] as const;
export type Lookup = { lookup: (typeof LOOKUPS)[number]; player?: string | null; over?: number | null };
export const PLAYERS = Object.values(teams).flatMap((t) => t.order);
export const REFUSAL = "I can't answer that from this match's record. Try asking about the score, a player, an over, sixes or wickets.";

const s = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

// Every word a question may use when there is no AI to read it. A word outside this list ("Kohli", "rain", "win") means
// the question asks for something the lookups don't cover, so it is refused rather than half answered.
const KNOWN = new Set(`a an and are at been by did do does far for from given gave got had has have hit how i in is it made make many me much now of off on so taken tell the their
there they this to was were what whats which who whos with current currently still
all balls ball bat batter batters batting batsman batted best biggest boundaries boundary bowl bowled bowler bowlers bowling byes bye chase chasing crease deliveries delivery dismissed econ economy expensive extra extras
facing fallen figures first four fours highest innings last latest leading left lost match more most needed need no not of out over overs per playing previous rate remain remaining required run runs score scorer scored scoring
balance six sixes spell striker target team teams top total wicket wickets wide wides
enna evlo evalavu yaaru yaar yaru irukku iruku innum venum vendum la ku indha match-la adichadhu adichanga pottadhu eduthadhu eduthanga aachu poduraanga adikiraanga`.split(/\s+/));
const TEAM_WORDS = Object.values(teams).flatMap((t) => t.name.toLowerCase().split(" "));
const NAMES = new Set(PLAYERS.map((p) => p.toLowerCase()));

/** Picks a lookup from words alone: English and common Tanglish. */
export function pickByWords(question: string): Lookup {
  const q = question.toLowerCase().replace(/[’']s\b/g, "").replace(/\b6s\b/g, "sixes").replace(/\b4s\b/g, "fours");
  const words: string[] = q.match(/[\p{L}\p{M}]+/gu) ?? [];
  const numbers = q.match(/\d+/g) ?? [];
  const named = PLAYERS.filter((p) => words.includes(p.toLowerCase()));
  const over = Number(q.match(/\bover\s*(?:no\.?|number)?\s*(\d{1,2})\b/)?.[1] ?? q.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+over\b/)?.[1]) || (/\bfirst over\b/.test(q) ? 1 : undefined);
  const strange = words.some((w) => !KNOWN.has(w) && !NAMES.has(w) && !TEAM_WORDS.includes(w) && !/^(st|nd|rd|th|s|number)$/.test(w));
  if (strange || named.length > 1 || (named.length && over) || numbers.length > (over && !/\bfirst over\b/.test(q) ? 1 : 0)) return { lookup: "none" };
  if (/\b(last|previous|first) (match|wicket|six|four|ball|innings|team|batter|bowler)/.test(q) && !/\b(last|previous) ball\b|\bfirst innings\b/.test(q)) return { lookup: "none" };
  if (/\bnot\b/.test(q)) return { lookup: "none" };
  if (named.length) return { lookup: /\b(bowl\w*|wickets?|econ\w*|spell|given|gave|figures)\b/.test(q) ? "player_bowling" : "player_batting", player: named[0] };
  if (over) return { lookup: "over", over };
  if (/\b(last|previous) over\b/.test(q)) return { lookup: "last_over" };
  if (/\b(this|current|indha) over\b/.test(q)) return { lookup: "this_over" };
  if (/\b(best|biggest|most expensive|highest).*\bover\b/.test(q)) return { lookup: "best_over" };
  if (/\b(best|top|leading).*\bbowl|\bmost wickets\b/.test(q)) return { lookup: "best_bowler" };
  if (/\bmost (sixes|fours|boundar\w+|extras)\b/.test(q)) return { lookup: "none" };
  if (/\b(top|highest|best|most|leading).*(scor|run|bat)/.test(q)) return { lookup: "top_scorer" };
  if (/\b(run ?rate|per over|rate)\b/.test(q)) return { lookup: "run_rate" };
  if (/\b(balls?|overs?).*(left|remain|irukk?u)/.test(q)) return { lookup: "balls_left" };
  if (/\b(target|need|needed|required|venum|vendum|chase|chasing)\b/.test(q)) return { lookup: "target_and_need" };
  if (/\b(six|sixes)\b/.test(q)) return { lookup: "sixes" };
  if (/\b(four|fours|boundar\w+)\b/.test(q)) return { lookup: "fours" };
  if (/\b(extras?|wides?|byes?)\b/.test(q)) return { lookup: "extras" };
  if (/\b(last|latest|previous) (ball|delivery)\b/.test(q)) return { lookup: "last_ball" };
  if (/\b(wickets?|out|dismissed)\b/.test(q)) return { lookup: "wickets" };
  if (/\b(who|whos|yaaru?|yaru).*\b(batting|bat|crease|facing|striker|adikiraanga)\b/.test(q)) return { lookup: "batting_now" };
  if (/\b(who|whos|yaaru?|yaru).*\b(bowling|poduraanga)\b/.test(q)) return { lookup: "bowling_now" };
  if (/\bfirst innings\b/.test(q)) return { lookup: "first_innings" };
  if (/\b(which|what|who).*\bteams?\b|\bplaying\b/.test(q)) return { lookup: "teams" };
  if (/\b(score|runs?|total)\b/.test(q)) return { lookup: "score" };
  return { lookup: "none" };
}

export function answer(match: Match, pick: Lookup): string {
  const now = match.now();
  const live = now.second ?? now.first;
  const sum: Summary = live.summary;
  const both = [now.first, ...(now.second ? [now.second] : [])];
  const name = (t: TeamCode) => teams[t].name;
  const bowlingSide = name(live.team === "VAI" ? "MEL" : "VAI");
  if (sum.legal === 0 && live.balls.length === 0 && pick.lookup !== "teams") return "The first ball hasn't been bowled yet.";
  switch (pick.lookup) {
    case "score":
      return `${name(live.team)} are ${sum.runs}/${sum.wickets} after ${overs(sum.legal)}.`;
    case "target_and_need":
      if (now.target === undefined) return `${name(live.team)} are batting first, so there is no target yet. They are ${sum.runs}/${sum.wickets}.`;
      return sum.need ? `The target is ${now.target}. ${name(live.team)} need ${s(sum.need, "run")} from ${s(sum.ballsLeft, "ball")}.` : `The target was ${now.target}, and ${name(live.team)} have reached it.`;
    case "run_rate":
      return `${name(live.team)} are scoring ${runRate(sum.runs, sum.legal).toFixed(1)} an over${sum.need && sum.ballsLeft ? ` and need ${runRate(sum.need, sum.ballsLeft).toFixed(1)} an over` : ""}.`;
    case "top_scorer": {
      const all = both.flatMap((i) => i.summary.batters.map((b) => ({ ...b, team: i.team })));
      const top = Math.max(...all.map((b) => b.runs));
      const best = all.filter((b) => b.runs === top);
      return best.length === 1 ? `${best[0].name} of ${name(best[0].team)} has the most runs: ${top} from ${s(best[0].balls, "ball")}.` : `${best.map((b) => b.name).join(" and ")} are level on ${s(top, "run")}.`;
    }
    case "best_bowler": {
      const all = both.flatMap((i) => i.summary.bowlers);
      const top = Math.max(0, ...all.map((b) => b.wickets));
      if (!top) return "No bowler has taken a wicket yet.";
      const least = Math.min(...all.filter((b) => b.wickets === top).map((b) => b.runs));
      const best = all.filter((b) => b.wickets === top && b.runs === least);
      return `${best.map((b) => b.name).join(" and ")} ${best.length > 1 ? "have" : "has"} the best figures: ${s(top, "wicket")} for ${s(least, "run")}.`;
    }
    case "player_batting": {
      const row = both.flatMap((i) => i.summary.batters).find((b) => b.name === pick.player);
      if (!row) return pick.player ? `${pick.player} hasn't batted in this match.` : REFUSAL;
      return `${row.name} has ${s(row.runs, "run")} from ${s(row.balls, "ball")}, with ${s(row.fours, "four")} and ${row.sixes} ${row.sixes === 1 ? "six" : "sixes"}.${row.out ? ` Out, ${row.out === "LBW" ? "leg before wicket" : row.out.toLowerCase()}.` : " Not out."}`;
    }
    case "player_bowling": {
      const row = both.flatMap((i) => i.summary.bowlers).find((b) => b.name === pick.player);
      return row ? `${row.name} has taken ${s(row.wickets, "wicket")} for ${s(row.runs, "run")} in ${overs(row.legal)}.` : pick.player ? `${pick.player} hasn't bowled in this match.` : REFUSAL;
    }
    case "over": {
      const o = pick.over ? byOver(live.balls)[pick.over - 1] : undefined;
      if (!o) return pick.over && pick.over <= 20 ? `Over ${pick.over} of this innings hasn't been bowled yet.` : REFUSAL;
      return `Over ${pick.over} of this innings: ${s(o.reduce((n, b) => n + b.runs, 0), "run")} and ${s(o.filter((b) => b.wicket).length, "wicket")}, bowled by ${o[0].bowler}.`;
    }
    case "this_over":
    case "last_over": {
      const done = Math.floor(sum.legal / 6);
      const n = pick.lookup === "last_over" ? done : byOver(live.balls).length;
      return n ? answer(match, { lookup: "over", over: n }) : "No over has been finished in this innings yet.";
    }
    case "best_over": {
      const totals = byOver(live.balls).map((o) => o.reduce((n, b) => n + b.runs, 0));
      const top = Math.max(...totals);
      const which = totals.flatMap((t, i) => (t === top ? [i + 1] : []));
      return `The biggest over of this innings is ${which.length > 1 ? `shared by overs ${which.join(" and ")}` : `over ${which[0]}`}, with ${s(top, "run")}.`;
    }
    case "sixes":
    case "fours": {
      const each = both.map((i) => `${name(i.team)} ${i.summary.batters.reduce((n, b) => n + b[pick.lookup as "sixes" | "fours"], 0)}`);
      return `${pick.lookup === "sixes" ? "Sixes" : "Fours"} so far: ${each.join(", ")}.`;
    }
    case "wickets": {
      const out = sum.batters.filter((b) => b.out);
      return out.length ? `${name(live.team)} have lost ${s(out.length, "wicket")}: ${out.map((b) => `${b.name} (${b.runs})`).join(", ")}.` : `${name(live.team)} haven't lost a wicket.`;
    }
    case "extras":
      return `${name(live.team)} have ${s(live.balls.filter((b) => b.extra).reduce((n, b) => n + b.runs, 0), "extra run")}.`;
    case "batting_now":
      return sum.done ? "This innings is over." : `${sum.striker.name} is facing on ${sum.striker.runs}, with ${sum.nonStriker.name} on ${sum.nonStriker.runs}.`;
    case "bowling_now":
      return sum.bowler ? `${sum.bowler.name} is bowling for ${bowlingSide}: ${s(sum.bowler.wickets, "wicket")} for ${s(sum.bowler.runs, "run")}.` : REFUSAL;
    case "last_ball": {
      const b = live.balls.at(-1)!;
      return `${b.bowler} to ${b.striker}: ${b.wicket ? `out, ${b.wicket.toLowerCase()}` : b.extra ? `${{ wd: "wide", nb: "no ball", b: "bye", lb: "leg bye" }[b.extra]}, ${s(b.runs, "run")}` : b.runs ? s(b.runs, "run") : "no run"}.`;
    }
    case "balls_left":
      return `${s(sum.ballsLeft, "ball")} left in this innings.`;
    case "first_innings":
      return `${name(now.first.team)} ${now.second ? "made" : "are"} ${now.first.summary.runs}/${now.first.summary.wickets} in ${overs(now.first.summary.legal)}.`;
    case "teams":
      return `${teams.VAI.name} are playing ${teams.MEL.name} in a T20 match.`;
    default:
      return REFUSAL;
  }
}

/** What the chat AI may quote: today's score, the over, the last ball and the leaders, all worked out by code. */
export function chatFacts(match: Match): string {
  const lookups = ["score", "target_and_need", "this_over", "last_ball", "batting_now", "top_scorer", "wickets"] as const;
  return [...new Set(lookups.map((lookup) => answer(match, { lookup })))].join(" ");
}

/** Without AI, only a line that asks something (with ?, or a question word and no !) is answered, so "what a six!" gets no reply. */
export const looksLikeQuestion = (text: string) => /\?/.test(text) || (!/!/.test(text) && /^\s*(what|whats|who|whos|how|which|tell|enna|evlo|evalavu|yaaru|yaar|yaru)\b/i.test(text));

function overs(legal: number) {
  const [o, b] = [Math.floor(legal / 6), legal % 6];
  return [o ? s(o, "over") : "", b ? s(b, "ball") : ""].filter(Boolean).join(" and ") || "0 overs";
}
