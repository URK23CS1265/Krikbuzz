"use client";
import { useEffect, useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { runRate } from "@/lib/cricket";
import { caughtUp, openOver, read, useLive, useMoment, type State, type View } from "@/lib/live";
import { usePrefs } from "@/lib/prefs";
import { useSession } from "@/lib/session";
import { useWords } from "@/lib/words";
import { Dialogs, Welcome, type Dialog } from "./Account";
import { OverBalls, OverBars } from "./cricket";
import { Ask, bucketText, Chat, Predict, type Asked } from "./Fans";
import { BigScreen, FloatButton, Takeover } from "./Game";
import { goTo, Menu, useView } from "./Menu";
import { Scenery } from "./Scenery";
import { Scorecard } from "./Scorecard";

/** How fresh the score is, in words. Says plainly when it isn't. */
function Status({ m }: { m: State }) {
  const w = useWords();
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [m.at]);
  if (m.link !== "live") return <p className={`state ${m.link === "offline" ? "bad" : m.link === "catching" ? "warn" : ""}`} role="status">{w[m.link]}</p>;
  if (!m.running) return <p className="state" role="status">{w.paused}</p>;
  return <p className="status num">{m.at ? w.updated(Math.max(Math.floor((now - m.at) / 1000), 0)) : w.live}</p>;
}

/** The one thing worth saying right now. */
function Message({ m, v }: { m: State; v: View }) {
  const w = useWords();
  const last = m.balls.at(-1);
  if (m.missed) {
    const { from, count } = m.missed;
    const same = from && last && from.run === last.run && from.innings === last.innings;
    return (
      <div className="message glass">
        <p><b>{w.away}:</b> {same ? w.sum(last.score.runs - from.score.runs, last.score.wickets - from.score.wickets) : `${count} balls were bowled${from && last && from.run !== last.run ? ", and a new match started" : ""}`}</p>
        <div><Button size="small" onClick={() => { caughtUp(); goTo("scorecard"); }}>{w.seeAll}</Button><Button size="small" variant="tertiary" onClick={caughtUp}>{w.gotIt}</Button></div>
      </div>
    );
  }
  if (!last) return <div className="message" />;

  const o = m.overDone;
  const mine = o && m.mine.find((p) => p.run === o.run && p.innings === o.innings && p.over === o.over);
  const open = openOver(m.balls);
  const pick = open && m.mine.find((p) => p.run === open.run && p.innings === open.innings && p.over === open.over);
  const text = m.lastResult && v.innings === 1 && v.summary.legal < 6 ? <><b>{m.lastResult}.</b> The next match has started.</>
    : o && m.event - o.event < 2 ? <><b>{w.over(o.over)}: {w.sum(o.runs, o.wickets)}.</b> {mine?.points != null && `${w.yourPick}: ${bucketText(w, mine.bucket)}, +${mine.points}`}</>
    : <>{last.commentary}{last.commentaryBy === "ai" && <small title="Written by AI from this ball's record">AI</small>}</>;
  return (
    <div className="message">
      <p aria-live="off">{text}</p>
      {open && <div>{pick ? <span className="tone tone-none">{w.yourPick}, {w.over(open.over).toLowerCase()}: {bucketText(w, pick.bucket)}</span> : <Button size="small" onClick={() => goTo("predict")}>{w.predictOver(open.over)}</Button>}</div>}
    </div>
  );
}

const Gear = () => <svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="3.2" /><path d="M12 3v2.6M12 18.4V21M3 12h2.6M18.4 12H21M5.6 5.6l1.9 1.9M16.5 16.5l1.9 1.9M5.6 18.4l1.9-1.9M16.5 7.5l1.9-1.9" /></svg>;

/** One screen at a time. The live score stays on every screen; the menu changes what is under it. */
export function MatchApp() {
  const w = useWords();
  const prefs = usePrefs();
  const me = useSession()?.user;
  const { view } = useView();
  const m = useLive();
  const moment = useMoment();
  const [dialog, setDialog] = useState<Dialog>();
  const [asked, setAsked] = useState<Asked[]>([]); // kept here so changing screens doesn't lose the answers
  const v = read(m.balls);
  const s = v.summary;
  const live = m.link === "live" && m.running;
  const signIn = () => setDialog("account");
  useEffect(() => void document.documentElement.toggleAttribute("data-still", prefs.still), [prefs.still]);

  const last = m.balls.at(-1);
  const ready = !!last;
  const total = !ready ? <p className="total" /> : <p className="total num"><span key={m.event} className={m.event ? "bump" : ""}>{s.runs}<i>/</i>{s.wickets}</span></p>;
  const headline = !ready ? (m.link === "live" ? w.noBalls : w[m.link]) : s.done ? (v.innings === 1 ? w.target(s.runs + 1) : v.standing.text) : s.need === undefined ? w.first : w.need(s.need, s.ballsLeft);
  const need = <p className="need num">{headline}</p>;
  const screen = <BigScreen live={live} moment={moment} />;
  const buttons = (
    <div className="buttons">
      <FloatButton />
      <button className="round" aria-label={w.settings} title={w.settings} onClick={() => setDialog("settings")}>{me ? <b aria-hidden>{[...me.name][0].toUpperCase()}</b> : <Gear />}</button>
    </div>
  );
  const dialogs = <Dialogs open={dialog} setOpen={setDialog} />;

  if (!prefs.welcomed) return <><Scenery live={false} moment={null} quiet={false} /><div className="live center"><Welcome signIn={signIn} /></div>{dialogs}</>;

  const team = (t: View["batting"], cls: string, children: React.ReactNode) => (
    <div className={`team ${cls}`}><h2 className={prefs.team === t.code ? "yours" : ""}>{t.name}</h2><dl>{children}</dl></div>
  );
  return (
    <div lang={prefs.lang === "ta" ? "ta" : "en"} className="contents">
      <Scenery live={live} moment={moment} quiet={view !== "live"} />
      <Menu items={(["live", "scorecard", "predict", "chat", "ask"] as const).map((id) => ({ id, label: w[id] }))} />

      {view === "live" ? (
        <div className="live">
          <header className="topbar">
            <div>
              <h1>{v.batting.name} <span>v {v.bowling.name}</span></h1>
              <Status m={m} />
            </div>
            {buttons}
          </header>
          <section className="hero" aria-label={w.live}>
            {screen}
            <div className="score">
              {total}
              {ready && <p className="num overs">{w.innings(v.innings)}. {w.overs(Math.floor(s.legal / 6), s.legal % 6)}</p>}
              {need}
              <p className="rates num">
                {v.target !== undefined && <span>{w.target(v.target)}</span>}
                {s.legal > 0 && <span>{w.scoring(runRate(s.runs, s.legal).toFixed(1))}</span>}
                {!s.done && !!s.need && s.ballsLeft > 0 && <span>{w.needs(runRate(s.need, s.ballsLeft).toFixed(1))}</span>}
              </p>
            </div>
            <Message m={m} v={v} />
          </section>
          {moment && last && (
            <Takeover key={moment.id} kind={moment.kind}>
              <p>{last.striker}, {moment.kind === "out" ? w.out.toLowerCase() : w.runsOnly(last.runs)}</p>
              <p className="total num">{last.score.runs}<i>/</i>{last.score.wickets}</p>
            </Takeover>
          )}
          <section className={`dock glass ${ready ? "" : "invisible"}`} aria-label={w.thisOver}>
            {team(v.batting, `batting ${v.batting.code}`, [s.striker, s.nonStriker].map((b, i) => (
              <div key={b.name} className={i === 0 ? "facing" : ""}><dt>{b.name}{i === 0 && <span className="sr-only"> facing now</span>}</dt><dd className="num">{b.runs} <small>{b.balls} balls</small></dd></div>
            )))}
            <div className="this-over"><h2>{w.thisOver}</h2><OverBalls balls={s.thisOver} fresh={m.event ? m.balls.at(-1)?.seq : undefined} /></div>
            <OverBars balls={v.balls} />
            {team(v.bowling, `bowling ${v.bowling.code}`, <>
              {s.bowler && <div className="facing"><dt>{s.bowler.name}</dt><dd className="num">{s.bowler.wickets} out <small>{s.bowler.runs} runs</small></dd></div>}
              {v.innings === 2 && <div><dt>{w.innings(1)}</dt><dd className="num">{v.first.runs}/{v.first.wickets}</dd></div>}
            </>)}
          </section>
        </div>
      ) : (
        <div className="inside">
          <header className="mini glass">
            {screen}
            {total}
            <div className="mini-chase">{need}<Status m={m} /></div>
            {buttons}
          </header>
          <div className="view" key={view}>
            {view === "scorecard" && <Scorecard />}
            {view === "predict" && <Predict signIn={signIn} />}
            {view === "chat" && <Chat signIn={signIn} />}
            {view === "ask" && <Ask asked={asked} setAsked={setAsked} />}
          </div>
        </div>
      )}
      {dialogs}
    </div>
  );
}
