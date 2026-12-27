"use client";
import { useEffect, useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { Modal } from "@openuidev/react-ui/Modal";
import { oversText, runRate } from "@/lib/cricket";
import { caughtUp, react, read, useLive, useMoment, type Emoji, type State, type View } from "@/lib/live";
import { usePrefs } from "@/lib/prefs";
import { MATCH_LINE, TOSS } from "@/lib/sample";
import { useSession } from "@/lib/session";
import { useWords } from "@/lib/words";
import { Dialogs, Welcome, type Dialog } from "./Account";
import { OverBalls } from "./cricket";
import { Ask, bucketText, Chat, type Asked } from "./Fans";
import { BigScreen, FloatButton, Lane, Takeover } from "./Game";
import { goTo, useView } from "./Menu";
import { Pages, Segments } from "./Pages";
import { Scorecard } from "./Scorecard";
import { Creators, Me, Moment, Recap, Schedule, Table, VoteScreen } from "./Screens";

// shortcut: the words on these newer screens are English only; add them to lib/words.ts once a Tamil speaker has checked the rest.

const ICONS = {
  today: <path d="M4 11.5 12 4l8 7.5V20h-5v-5H9v5H4z" />,
  live: <path d="M3 12h3l2.5-6 4 12 3-9 1.5 3h4" />,
  vote: <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>,
  creators: <><circle cx="9" cy="9" r="3" /><path d="M3.5 19c.5-3.5 2.8-5 5.5-5s5 1.5 5.5 5M16 6.5a3 3 0 0 1 0 5.5M17.5 14.5c1.7.6 2.7 2 3 4.5" /></>,
  me: <><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c.6-4 3.4-6 7-6s6.4 2 7 6" /></>,
};
type Tab = keyof typeof ICONS;
/** Screens that sit inside a tab, and addresses from older versions. */
const TAB: Record<string, Tab> = { today: "today", live: "live", scorecard: "live", ask: "live", moment: "live", chat: "live", vote: "vote", predict: "vote", creators: "creators", me: "me", recap: "me" };

function Nav({ tab }: { tab: Tab }) {
  const w = useWords();
  const names: Record<Tab, string> = { today: w.today, live: w.live, vote: w.vote, creators: w.creators, me: w.me };
  return (
    <nav className="nav" aria-label="Main menu">
      <a className="brand" href="?view=today" onClick={(e) => { e.preventDefault(); goTo("today"); }}>Krikbuzz</a>
      {(Object.keys(ICONS) as Tab[]).map((id) => (
        <a key={id} href={`?view=${id}`} aria-current={tab === id ? "page" : undefined} onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          goTo(id);
        }}>
          <svg viewBox="0 0 24 24" aria-hidden>{ICONS[id]}</svg><span>{names[id]}</span>
        </a>
      ))}
    </nav>
  );
}

/** Says how fresh the score is, and plainly when it isn't. */
function Signal({ m }: { m: State }) {
  const w = useWords();
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [m.at]);
  if (m.link !== "live") return <span className="signal off" role="status">{w[m.link]}</span>;
  if (!m.running) return <span className="signal off" role="status">{w.paused}</span>;
  return <span className="signal"><i aria-hidden /><i aria-hidden /><i aria-hidden />{m.at ? w.updated(Math.max(Math.floor((now - m.at) / 1000), 0)) : w.live}</span>;
}

const Badge = ({ team }: { team: View["batting"] }) => <span className="badge" style={{ background: team.colour }} aria-hidden>{team.code}</span>;

function ScoreCard({ m, v, big, moment }: { m: State; v: View; big?: boolean; moment: ReturnType<typeof useMoment> }) {
  const w = useWords();
  const s = v.summary;
  const ready = m.balls.length > 0;
  const live = m.link === "live" && m.running;
  const chase = v.target !== undefined;
  const headline = !ready ? w.connecting : s.done ? (v.innings === 1 ? w.target(s.runs + 1) : v.standing.text) : s.need === undefined ? w.first : w.need(s.need, s.ballsLeft);
  return (
    <section className={`scorecard ${big ? "big" : ""}`} aria-label={w.live}>
      <Lane live={live} moment={moment} className="signal-lane" />
      <div className="sc-top"><Signal m={m} /><span className="pill">{MATCH_LINE}</span></div>
      <div className="sc-teams">
        <span><Badge team={v.batting} /><b>{v.batting.name}</b></span>
        <span className="quiet">v {v.bowling.name}</span>
      </div>
      <p className="sc-score num">
        {ready ? <><span key={m.event} className={m.event ? "bump" : ""}>{s.runs}/{s.wickets}</span> <small>{oversText(s.legal)} overs</small></> : "–"}
      </p>
      <p className="sc-need num">{headline}</p>
      {chase && <div className="progress" role="img" aria-label={`${s.runs} of ${v.target} runs`}><span style={{ width: `${Math.min((s.runs / v.target!) * 100, 100)}%` }} /></div>}
      <p className="sc-rates num">
        {chase && <span>{w.target(v.target!)}</span>}
        {s.legal > 0 && <span>{w.scoring(runRate(s.runs, s.legal).toFixed(1))}</span>}
        {!s.done && !!s.need && s.ballsLeft > 0 && <span>{w.needs(runRate(s.need, s.ballsLeft).toFixed(1))}</span>}
        {m.watching > 0 && <span>{m.watching} watching now</span>}
      </p>
    </section>
  );
}

const EMOJI: [Emoji, string, string][] = [["heart", "❤️", "Love it"], ["clap", "👏", "Clap"], ["fire", "🔥", "Fire"], ["cheer", "📣", "Cheer"]];

/** Totals are what everyone watching has tapped; your own tap also floats up straight away. */
export function Reactions({ m }: { m: State }) {
  const [floating, setFloating] = useState<{ id: number; face: string }[]>([]);
  const [error, setError] = useState("");
  const tap = (emoji: Emoji, face: string) => {
    const id = performance.now();
    setFloating((all) => [...all, { id, face }].slice(-8));
    setTimeout(() => setFloating((all) => all.filter((f) => f.id !== id)), 1200);
    localStorage.setItem("krikbuzz-reacted", String(Number(localStorage.getItem("krikbuzz-reacted") ?? 0) + 1));
    react(emoji).then(() => setError(""), (e) => setError(e.message));
  };
  return (
    <div className="reactions">
      {EMOJI.map(([id, face, name]) => (
        <button key={id} type="button" aria-label={`${name}, ${m.reactions[id]} so far`} disabled={m.link !== "live"} onClick={() => tap(id, face)}>
          <span aria-hidden>{face}</span><b className="num">{m.reactions[id]}</b>
        </button>
      ))}
      {floating.map((f) => <span key={f.id} className="float-emoji" aria-hidden style={{ left: `${(f.id % 80) + 8}%` }}>{f.face}</span>)}
      {error && <span role="alert" className="sr-only">{error}</span>}
    </div>
  );
}

/** The words for the latest ball, or how the over just went. */
function Commentary({ m, v }: { m: State; v: View }) {
  const w = useWords();
  const last = m.balls.at(-1);
  if (!last) return null;
  const o = m.overDone;
  const mine = o && m.mine.find((p) => p.run === o.run && p.innings === o.innings && p.over === o.over);
  return (
    <p className="commentary" aria-live="off">
      {m.lastResult && v.innings === 1 && v.summary.legal < 6 ? <><b>{m.lastResult}.</b> The next match has started.</>
        : o && m.event - o.event < 2 ? <><b>{w.over(o.over)}: {w.sum(o.runs, o.wickets)}.</b> {mine?.points != null && `${w.yourPick}: ${bucketText(w, mine.bucket)}, +${mine.points}`}</>
        : <>{last.commentary}{last.commentaryBy === "ai" && <small title="Written by AI from this ball's record">AI</small>}</>}
    </p>
  );
}

function ThisOver({ m, v }: { m: State; v: View }) {
  const w = useWords();
  const s = v.summary;
  return (
    <section className={`card over-card ${m.balls.length ? "" : "invisible"}`}>
      <div className="over-line"><h2>{w.thisOver}</h2><OverBalls balls={s.thisOver} fresh={m.event ? m.balls.at(-1)?.seq : undefined} /></div>
      <Commentary m={m} v={v} />
      <dl>
        {[s.striker, s.nonStriker].map((b, i) => <div key={b.name}><dt>{b.name}{i === 0 ? " *" : ""}</dt><dd className="num">{b.runs} ({b.balls})</dd></div>)}
        {s.bowler && <div><dt>{s.bowler.name} bowling</dt><dd className="num">{s.bowler.wickets}/{s.bowler.runs}</dd></div>}
      </dl>
    </section>
  );
}

function Missed({ m }: { m: State }) {
  const w = useWords();
  const last = m.balls.at(-1);
  if (!m.missed || !last) return null;
  const { from, count } = m.missed;
  const same = from && from.run === last.run && from.innings === last.innings;
  return (
    <div className="card missed" role="status">
      <p><b>{w.away}:</b> {same ? w.sum(last.score.runs - from.score.runs, last.score.wickets - from.score.wickets) : `${count} balls were bowled`}</p>
      <div><Button size="small" onClick={() => { caughtUp(); goTo("scorecard"); }}>{w.seeAll}</Button><Button size="small" variant="tertiary" onClick={caughtUp}>{w.gotIt}</Button></div>
    </div>
  );
}

/** The full-page card for a lost connection. The score behind it is the last one received. */
function Offline({ v, close }: { v: View; close: () => void }) {
  return (
    <div className="offline" role="alertdialog" aria-label="You're offline">
      <svg viewBox="0 0 120 120" aria-hidden><path className="hill" d="M0 100q30-24 62-8t58-4v32H0z" /><path className="bat" d="m78 14 10 6-4 9 4 2-30 62q-3 6-9 3l-5-3q-5-3-1-9l37-60 1 1z" /><circle className="seam" cx="40" cy="96" r="10" /></svg>
      <h1>You&apos;re offline</h1>
      <p>The score catches up by itself when you&apos;re back, with every ball you missed.</p>
      <p className="num last">{v.batting.name} {v.summary.runs}/{v.summary.wickets}, {oversText(v.summary.legal)} overs when the connection dropped</p>
      <Button size="large" onClick={close}>Dismiss</Button>
    </div>
  );
}

export function FanApp() {
  const w = useWords();
  const prefs = usePrefs();
  const me = useSession()?.user;
  const view = useView();
  const tab = TAB[view] ?? "today";
  const m = useLive();
  const moment = useMoment();
  const [dialog, setDialog] = useState<Dialog>();
  const [asked, setAsked] = useState<Asked[]>([]);
  const [part, setPart] = useState<"match" | "schedule" | "table">("match");
  const [replay, setReplay] = useState<{ kind: "four" | "six" | "out"; id: number }>();
  const [dismissed, setDismissed] = useState(false);
  const [lost, setLost] = useState(false);
  const [toss, setToss] = useState(true);
  const v = read(m.balls);
  const [outs, setOuts] = useState(false);
  const fallen = v.summary.batters.filter((b) => b.out);
  const last = m.balls.at(-1);
  const signIn = () => setDialog("account");

  useEffect(() => void document.documentElement.toggleAttribute("data-still", prefs.still), [prefs.still]);
  useEffect(() => {
    const t = setTimeout(() => setToss(false), 5000);
    return () => clearTimeout(t);
  }, [prefs.welcomed]);
  // A short blip or a deploy should not flash a full-screen warning, and retries must not flicker it.
  const down = m.link !== "live";
  useEffect(() => {
    if (!down) {
      setLost(false);
      setDismissed(false);
      return;
    }
    const t = setTimeout(() => setLost(true), 2500);
    return () => clearTimeout(t);
  }, [down]);
  // A wicket, four or six while the app is in the background, for fans who asked to be told.
  useEffect(() => {
    if (!moment || !last || !document.hidden || localStorage.getItem("krikbuzz-notify") !== "on" || window.Notification?.permission !== "granted") return;
    new Notification({ four: "Four!", six: "Six!", out: "Wicket!" }[moment.kind], { body: `${last.striker}. ${v.batting.name} ${last.score.runs}/${last.score.wickets}`, tag: "krikbuzz" });
  }, [moment?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const dialogs = <Dialogs open={dialog} setOpen={setDialog} />;
  if (!prefs.welcomed) return <div className="app centred"><Welcome signIn={signIn} />{dialogs}</div>;

  const playing = replay ?? moment;
  const header = (title: React.ReactNode, note?: React.ReactNode) => (
    <header className="head">
      <div>{note && <p className="quiet">{note}</p>}<h1>{title}</h1></div>
      <div className="head-buttons">
        <FloatButton />
        <button className="round" aria-label={w.settings} title={w.settings} onClick={() => setDialog("settings")}>{me ? <b aria-hidden>{[...me.name][0].toUpperCase()}</b> : <svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="3.2" /><path d="M12 3v2.6M12 18.4V21M3 12h2.6M18.4 12H21M5.6 5.6l1.9 1.9M16.5 16.5l1.9 1.9M5.6 18.4l1.9-1.9M16.5 7.5l1.9-1.9" /></svg>}</button>
      </div>
    </header>
  );
  const tools = (
    <div className="tools">
      {([["live", "Room"], ["scorecard", "History"], ["ask", "Ask"], ["moment", "Moment"]] as const).map(([id, text]) => (
        <button key={id} type="button" aria-current={(view === "chat" ? "live" : view) === id ? "page" : undefined} onClick={() => goTo(id)}>{text}</button>
      ))}
      <button type="button" onClick={() => setOuts(true)}>Wickets</button>
    </div>
  );

  return (
    <div lang={prefs.lang === "ta" ? "ta" : "en"} className="app">
      <Nav tab={tab} />
      <main className={`screen-${view}`} key={tab}>
        {tab === "today" && (
          <>
            {header(me ? me.name : "Matchday", "Welcome to")}
            <Missed m={m} />
            <Segments label="Today" value={part} onChange={setPart} items={[["match", "Match"], ["schedule", "Schedule"], ["table", "Table"]]} />
            {part === "match" ? (
              <div className="today">
                <ScoreCard m={m} v={v} big moment={moment} />
                <div className="today-side">
                  {toss && <p className="card toss" role="status">{TOSS}</p>}
                  <BigScreen live={m.link === "live" && m.running} moment={moment} />
                  <button className="card link" onClick={() => goTo("vote")}><b>Fan vote</b><span>{m.vote?.choice ? "You've voted. See the totals" : "Which team are you backing?"}</span></button>
                  <button className="card link wide" onClick={() => goTo("recap")}><b>My match recap</b><span>What you did tonight, ready to share</span></button>
                </div>
                <button className="cta" onClick={() => goTo("live")}>Enter Live Room</button>
              </div>
            ) : part === "schedule" ? <Schedule /> : <Table />}
          </>
        )}

        {tab === "live" && (
          <>
            {tools}
            {view === "scorecard" ? <Scorecard />
              : view === "ask" ? <Ask asked={asked} setAsked={setAsked} />
              : view === "moment" ? <Moment replay={(kind) => { setReplay({ kind, id: performance.now() }); setTimeout(() => setReplay(undefined), 2200); }} />
              : (
                <div className="room">
                  <div className="room-score">
                    <ScoreCard m={m} v={v} moment={moment} />
                    <Missed m={m} />
                    <Reactions m={m} />
                    <ThisOver m={m} v={v} />
                  </div>
                  <Chat signIn={signIn} />
                  <aside className="room-side">
                    <div className="card"><h2>Watching together</h2><p className="huge num">{m.watching}</p><p className="quiet">people connected now</p></div>
                    <BigScreen live={m.link === "live" && m.running} moment={moment} />
                    <div className="card"><h2>Room manners</h2><p>Be kind. Back your team without putting others down.</p></div>
                  </aside>
                </div>
              )}
          </>
        )}

        {tab === "vote" && <>{header("Vote and predict", "Have your say")}<VoteScreen signIn={signIn} /></>}
        {tab === "creators" && <>{header("Creator rooms", "Rooms in your language")}<Creators moment={moment} /></>}
        {tab === "me" && (view === "recap" ? <Recap /> : <>{header(me ? me.name : "You", "Your account")}<Me open={setDialog} /></>)}
      </main>

      {playing && last && (tab === "today" || tab === "live") && (
        <Takeover key={playing.id} kind={playing.kind}>
          <p>{replay ? "Replay" : `${last.striker}, ${playing.kind === "out" ? w.out.toLowerCase() : w.runsOnly(last.runs)}`}</p>
          <p className="total num">{last.score.runs}<i>/</i>{last.score.wickets}</p>
        </Takeover>
      )}
      {lost && !dismissed && last && <Offline v={v} close={() => setDismissed(true)} />}
      <Modal title={`Wickets: ${v.batting.name}`} size="sm" open={outs} onOpenChange={setOuts}>
        {fallen.length === 0 ? <p>No wickets yet.</p> : (
          <Pages>
            <ul>{fallen.map((b) => <li key={b.name} data-row className="row"><span><b>{b.name}</b> {b.out}</span><span className="num">{b.runs} ({b.balls})</span></li>)}</ul>
          </Pages>
        )}
      </Modal>
      {dialogs}
    </div>
  );
}
