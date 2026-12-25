"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { ballLabel, chase, numbered, oversText, runRate, summarize } from "@/lib/cricket";
import { useFresh, useLive, useMoment } from "@/lib/live";
import { away, home, lastSeenIndex, target } from "@/lib/match";
import { BattingCard, BowlingCard, InningsWall, OverStrip } from "./cricket";
import { BallAge, FloatPanel, Ground, Lane, Scene } from "./Game";

// Shown with ?status= to design each state; ages here are sample values.
const STATUS: Record<string, [string, string]> = {
  connecting: ["Connecting", ""],
  reconnecting: ["Reconnecting. Last ball 1 minute ago.", "warn"],
  catching: ["Catching up on missed balls", "warn"],
  delayed: ["Score delayed. Last ball 2 minutes ago.", "warn"],
  offline: ["Offline. Last ball 4 minutes ago.", "bad"],
  paused: ["Match paused", ""],
  break: ["Innings break", ""],
  completed: ["Match completed", ""],
};

const CHASE = {
  en: (r: number, b: number) => `Need ${r} runs from ${b} balls`,
  ta: (r: number, b: number) => `${b} பந்துகளில் ${r} ரன்கள் தேவை`,
  tg: (r: number, b: number) => `${b} ball-la ${r} runs venum`,
};

export function MatchView() {
  const [lang, setLang] = useState<keyof typeof CHASE>("en");
  const [catchUp, setCatchUp] = useState(false);
  const m = useLive();
  const moment = useMoment();
  const fresh = useFresh();
  const { balls, order } = m;
  const now = summarize(balls, order, target);
  const over = now.done || m.ended;
  const state = STATUS[useSearchParams().get("status") ?? (over ? "completed" : m.paused ? "paused" : "live")];
  const standing = chase(now, home.name, m.ended);
  const before = summarize(balls.slice(0, lastSeenIndex), order, target);
  const missed = numbered(balls).slice(lastSeenIndex);

  return (
    <>
      <header className="at-head flex items-center justify-between gap-3">
        {state ? (
          <p className={`state ${state[1]}`} role="status">{state[0]}</p>
        ) : (
          <p className="text-sm">
            <span className="font-bold text-good">This score updates itself. No need to refresh.</span>
            <br className="lg:hidden" />{" "}
            <span className="num text-quiet"><BallAge at={m.at} /></span>
          </p>
        )}
        <label className="text-sm">
          <span className="sr-only">Language</span>
          <select value={lang} onChange={(e) => setLang(e.target.value as keyof typeof CHASE)} className="panel !p-1">
            <option value="en">English</option>
            <option value="ta">தமிழ்</option>
            <option value="tg">Tanglish</option>
          </select>
        </label>
      </header>

      <div className="hero">
      <Lane live={!state} moment={moment} className="lg:hidden" />
      <section className={`board ${moment?.kind ?? ""}`} aria-label="Score">
        <h1 className="team">
          <span className="mr-2 inline-block size-3 rounded-sm" style={{ background: home.colour }} aria-hidden />
          {home.name}
        </h1>
        <div className="total mt-1 flex items-center justify-between gap-3">
          <div className="shrink-0">
            <p className="condensed bigscore"><span key={fresh.id} className={fresh.id ? "bump" : ""}>{now.runs}/{now.wickets}</span></p>
            <p className="num mt-1">{oversText(now.legal)} of 20 overs</p>
          </div>
          <div className="w-full max-w-52 min-w-0 lg:hidden"><Scene moment={moment} w={84} h={58} className="w-full rounded-md" /></div>
        </div>
        <div className="situation">
        {!over && (
          <p className="mt-3 text-2xl font-bold lg:mt-0 lg:mb-2 lg:text-5xl" lang={lang === "ta" ? "ta" : "en"}>
            {CHASE[lang](now.need!, now.ballsLeft)}
          </p>
        )}
        <p className={`tone tone-${standing.tone} ${over ? "mt-3 text-xl lg:text-4xl" : "my-1 lg:text-2xl"}`}>{standing.text}</p>
        <p className="num text-sm opacity-80 lg:my-1 lg:text-lg">
          {away.name} {target - 1}/6. Run rate {runRate(now.runs, now.legal).toFixed(2)}{!over && `, required ${runRate(now.need!, now.ballsLeft).toFixed(2)}`}
        </p>
        <div className="mt-3"><OverStrip balls={now.thisOver} fresh={fresh.seq} /></div>
        </div>
        <Ground live={!state} moment={moment} className="hidden lg:block" />
      </section>
      </div>

      <section className="panel at-wall hidden lg:block">
        <h2 className="mb-2">Every ball</h2>
        <InningsWall balls={balls} fresh={fresh.seq} />
      </section>

      <FloatPanel />

      <section className="panel at-bat hidden lg:block"><BattingCard s={now} balls={balls} order={order} /></section>
      <section className="panel at-bowl hidden lg:block"><BowlingCard s={now} /></section>

      <section className="panel lg:hidden" aria-label="Batters and bowler">
        <table>
          <thead><tr><th>Batter</th><th>Runs</th><th>Balls</th></tr></thead>
          <tbody>
            {[now.striker, now.nonStriker].map((b, i) => (
              <tr key={b.name}>
                <td className="font-semibold">{b.name}{i === 0 && <span className="text-quiet font-normal"> (on strike)</span>}</td>
                <td className="font-bold">{b.runs}</td>
                <td>{b.balls}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {now.bowler && (
          <p className="num mt-2 border-t border-line pt-2">
            <span className="font-semibold">{now.bowler.name}</span> bowling: {now.bowler.wickets} for {now.bowler.runs} in {oversText(now.bowler.legal)} overs
          </p>
        )}
      </section>

      <section className="panel at-miss">
        <h2>What did I miss?</h2>
        <p className="num mt-1">
          {before.runs}/{before.wickets} then, {now.runs}/{now.wickets} now: {now.runs - before.runs} runs and {now.wickets - before.wickets} wickets.
        </p>
        <Button variant="secondary" size="medium" className="mt-3" aria-expanded={catchUp} onClick={() => setCatchUp(!catchUp)}>
          {catchUp ? "Back to live" : `Show ${missed.length} missed balls`}
        </Button>
        {catchUp && (
          <ol className="mt-2 text-sm">
            {missed.map(({ ball: b, no }) => (
              <li key={b.seq} className="num flex justify-between border-t border-line py-1">
                <span>Over {no}</span>
                <span className="font-semibold">{ballLabel(b).join(" ")}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
