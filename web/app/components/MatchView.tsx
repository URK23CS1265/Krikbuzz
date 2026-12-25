"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { byOver, chase, MAX_BALLS, oversPlain, runRate, summarize } from "@/lib/cricket";
import { useFresh, useLive, useMoment } from "@/lib/live";
import { away, home, lastSeenIndex, target } from "@/lib/match";
import { BattingCard, BowlingCard, OverBalls, OverList } from "./cricket";
import { BallAge, BigScreen, FloatPanel } from "./Game";
import { Menu, useView, type Item } from "./Menu";
import { Stadium } from "./Stadium";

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

/** One screen at a time. The live score stays on every screen; the menu changes what is under it. */
export function MatchView({ extra, children }: { extra: Item; children?: React.ReactNode }) {
  const [lang, setLang] = useState<keyof typeof CHASE>("en");
  const [side, setSide] = useState<"batting" | "bowling">("batting");
  const { view } = useView();
  const m = useLive();
  const moment = useMoment();
  const fresh = useFresh();
  const { balls, order } = m;
  const now = summarize(balls, order, target);
  const over = now.done || m.ended;
  const state = STATUS[useSearchParams().get("status") ?? (over ? "completed" : m.paused ? "paused" : "live")];
  const standing = chase(now, home.name, m.ended);
  const before = summarize(balls.slice(0, lastSeenIndex), order, target);
  const missedRuns = Math.max(now.runs - before.runs, 0);
  const missedOut = Math.max(now.wickets - before.wickets, 0);
  const s = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

  const need = !over && <p className="need" lang={lang === "ta" ? "ta" : "en"}>{CHASE[lang](now.need!, now.ballsLeft)}</p>;
  const tone = <p className={`tone tone-${standing.tone}`}>{standing.text}</p>;
  const total = <p className="total num"><span key={fresh.id} className={fresh.id ? "bump" : ""}>{now.runs}<i>/</i>{now.wickets}</span></p>;
  const screen = <BigScreen live={!state} moment={moment} />;

  return (
    <>
      <Menu items={[
        { id: "live", label: "Live" },
        { id: "overs", label: "Overs" },
        { id: "players", label: "Players" },
        { id: "missed", label: "Missed" },
        { id: "float", label: "Pop out" },
        extra,
      ]} />
      <h1 className="sr-only">{home.name} batting against {away.name}</h1>

      {view === "live" ? (
        <div className="live">
          <header className="topbar">
            {state ? (
              <p className={`state ${state[1]}`} role="status">{state[0]}</p>
            ) : (
              <p><b>This score updates itself.</b> <span className="num"><BallAge at={m.at} /></span></p>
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
            <div className="stage">
              <Stadium balls={balls} fresh={fresh.seq} moment={moment?.kind} className="lg:hidden" />
              <Stadium balls={balls} fresh={fresh.seq} moment={moment?.kind} wide className="hidden lg:block" />
              {screen}
              <div className="score">
                {total}
                <p className="num overs">{oversPlain(now.legal)}</p>
              </div>
            </div>

            <div className="chase">{need}{tone}</div>

            <div className="team batting glass">
              <h2>{home.name}</h2>
              <dl>
                {[now.striker, now.nonStriker].map((b, i) => (
                  <div key={b.name} className={i === 0 ? "facing" : ""}>
                    <dt>{b.name}{i === 0 && <span className="sr-only"> facing now</span>}</dt>
                    <dd className="num">{s(b.runs, "run")} <small>from {s(b.balls, "ball")}</small></dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="team bowling glass">
              <h2>{away.name}</h2>
              <dl>
                {now.bowler && <div className="facing"><dt>{now.bowler.name}</dt><dd className="num">{now.bowler.wickets} out <small>for {s(now.bowler.runs, "run")}</small></dd></div>}
                <div><dt>Total</dt><dd className="num">{s(target - 1, "run")}</dd></div>
              </dl>
            </div>

            <div className="lower glass">
              <OverBalls balls={now.thisOver} fresh={fresh.seq} />
              <div className="race">
                <Left label="Runs left" left={now.need!} all={target} />
                <Left label="Balls left" left={now.ballsLeft} all={MAX_BALLS} />
              </div>
              <p className="num rates">
                <span>Scoring <b>{runRate(now.runs, now.legal).toFixed(1)}</b> an over</span>
                {!over && <span>Needs <b>{runRate(now.need!, now.ballsLeft).toFixed(1)}</b> an over</span>}
              </p>
            </div>
          </section>
        </div>
      ) : (
        <div className="inside">
          <header className="mini glass">
            {screen}
            {total}
            <div className="mini-chase">{state ? <p className={`state ${state[1]}`}>{state[0]}</p> : need}{tone}</div>
          </header>

          <div className="view" key={view}>
            {view === "overs" && <section className="panel"><h2>Over by over</h2><OverList balls={balls} fresh={fresh.seq} done={over} /></section>}

            {view === "players" && (
              <>
                <div className="switch lg:hidden" role="group" aria-label="Choose a team">
                  {([["batting", home.name], ["bowling", away.name]] as const).map(([id, name]) => (
                    <button key={id} aria-pressed={side === id} onClick={() => setSide(id)}>{name}</button>
                  ))}
                </div>
                <div className="cards">
                  <section className={`panel ${side === "batting" ? "" : "hidden lg:block"}`}><h2 className="hidden lg:block">{home.name} batting</h2><BattingCard s={now} balls={balls} /></section>
                  <section className={`panel ${side === "bowling" ? "" : "hidden lg:block"}`}><h2 className="hidden lg:block">{away.name} bowling</h2><BowlingCard s={now} /></section>
                </div>
              </>
            )}

            {view === "missed" && (
              <section className="panel">
                <h2>While you were away</h2>
                <p className="num mt-1 text-quiet">
                  {missedRuns || missedOut ? `${s(missedRuns, "run")} scored and ${s(missedOut, "batter")} out. The score went from ${before.runs}/${before.wickets} to ${now.runs}/${now.wickets}.` : "Nothing has changed since you last looked."}
                </p>
                <OverList balls={balls} fresh={fresh.seq} done={over} after={byOver(balls.slice(0, lastSeenIndex)).length} />
              </section>
            )}

            {view === "float" && <FloatPanel />}
            {view === extra.id && <section className="panel">{children}</section>}
          </div>
        </div>
      )}
    </>
  );
}
