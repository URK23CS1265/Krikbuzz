"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { ballLabel, chase, MAX_BALLS, numbered, oversText, runRate, summarize } from "@/lib/cricket";
import { useFresh, useLive, useMoment } from "@/lib/live";
import { away, home, lastSeenIndex, target } from "@/lib/match";
import { BattingCard, BowlingCard, InningsWall, OverStrip } from "./cricket";
import { BallAge, BigScreen, FloatPanel } from "./Game";
import { Stadium, StadiumKey } from "./Stadium";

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

/** Both bars use the same scale, share of the innings still to go: a longer runs bar means the chase is behind. */
function Left({ label, left, all }: { label: string; left: number; all: number }) {
  return (
    <p>
      <span className="num"><b>{left}</b> {label.toLowerCase()}</span>
      <i aria-hidden><i style={{ width: `${(left / all) * 100}%` }} /></i>
    </p>
  );
}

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
      <header className="at-head topbar">
        {state ? (
          <p className={`state ${state[1]}`} role="status">{state[0]}</p>
        ) : (
          <p>
            <b>This score updates itself.</b> <span className="num"><BallAge at={m.at} /></span>
          </p>
        )}
        <label>
          <span className="sr-only">Language</span>
          <select value={lang} onChange={(e) => setLang(e.target.value as keyof typeof CHASE)}>
            <option value="en">English</option>
            <option value="ta">தமிழ்</option>
            <option value="tg">Tanglish</option>
          </select>
        </label>
      </header>

      <section className="arena" aria-label="Score">
        <h1 className="sr-only">{home.name} batting against {away.name}</h1>
        <div className="stage">
          <Stadium balls={balls} fresh={fresh.seq} moment={moment?.kind} className="lg:hidden" />
          <Stadium balls={balls} fresh={fresh.seq} moment={moment?.kind} wide className="hidden lg:block" />
          <BigScreen live={!state} moment={moment} />
          <div className="score">
            <p className="total num"><span key={fresh.id} className={fresh.id ? "bump" : ""}>{now.runs}<i>/</i>{now.wickets}</span></p>
            <p className="num overs">{oversText(now.legal)} of 20 overs</p>
          </div>
        </div>

        <div className="chase">
          {!over && <p className="need" lang={lang === "ta" ? "ta" : "en"}>{CHASE[lang](now.need!, now.ballsLeft)}</p>}
          <p className={`tone tone-${standing.tone}`}>{standing.text}</p>
        </div>

        <div className="team batting glass">
          <h2>{home.name}</h2>
          <dl>
            {[now.striker, now.nonStriker].map((b, i) => (
              <div key={b.name} className={i === 0 ? "facing" : ""}>
                <dt>{b.name}{i === 0 && <span className="sr-only"> on strike</span>}</dt>
                <dd className="num">{b.runs} <small>{b.balls} {b.balls === 1 ? "ball" : "balls"}</small></dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="team bowling glass">
          <h2>{away.name}</h2>
          <dl>
            {now.bowler && <div className="facing"><dt>{now.bowler.name}</dt><dd className="num">{now.bowler.wickets}/{now.bowler.runs} <small>{oversText(now.bowler.legal)} overs</small></dd></div>}
            <div><dt>Made</dt><dd className="num">{target - 1}/6 <small>20 overs</small></dd></div>
          </dl>
        </div>

        <div className="lower glass">
          <OverStrip balls={now.thisOver} fresh={fresh.seq} />
          <div className="race">
            <Left label="Runs left" left={now.need!} all={target} />
            <Left label="Balls left" left={now.ballsLeft} all={MAX_BALLS} />
          </div>
          <p className="num rates">
            <span>Run rate <b>{runRate(now.runs, now.legal).toFixed(2)}</b></span>
            {!over && <span>Needed <b>{runRate(now.need!, now.ballsLeft).toFixed(2)}</b></span>}
          </p>
        </div>
      </section>

      <section className="panel at-wall">
        <h2>Every ball</h2>
        <StadiumKey />
        <div className="overflow-x-auto"><InningsWall balls={balls} fresh={fresh.seq} /></div>
      </section>

      <FloatPanel />

      <section className="panel at-bat"><BattingCard s={now} balls={balls} order={order} /></section>
      <section className="panel at-bowl"><BowlingCard s={now} /></section>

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
