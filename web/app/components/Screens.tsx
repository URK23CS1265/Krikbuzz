"use client";
import { useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { Modal } from "@openuidev/react-ui/Modal";
import { byOver, momentOf, runRate, summarize, type Moment as Kind } from "@/lib/cricket";
import { castVote, read, useLive, type useMoment } from "@/lib/live";
import { teams, type TeamCode } from "@/lib/match";
import { creators, fixtures, LANGUAGES, LEAGUE, sides6, table } from "@/lib/sample";
import { useSession } from "@/lib/session";
import type { Dialog } from "./Account";
import { SupportBar } from "./cricket";
import { Predict, Standings, usePick } from "./Fans";
import { BigScreen } from "./Game";
import { goTo } from "./Menu";
import { Pages, Segments } from "./Pages";

const Badge = ({ code }: { code: string }) => <span className="badge" style={{ background: sides6[code].colour }} aria-hidden>{code}</span>;

// ---------- schedule ----------
const dayOf = (days: number) => new Date(Date.now() + days * 86_400_000);
const dayName = (days: number) => dayOf(days).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** A calendar file, so the reminder lives in the fan's own calendar and works with the app closed. */
function addToCalendar(f: (typeof fixtures)[number]) {
  const date = dayOf(f.day).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const start = new Date(`${date}T${f.time}:00+05:30`);
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Krikbuzz//EN", "BEGIN:VEVENT", `UID:match-${f.id}-${date}@krikbuzz`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(new Date(+start + 4 * 3_600_000))}`, `SUMMARY:${sides6[f.home].name} v ${sides6[f.away].name}`, `LOCATION:${f.ground}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  download(new Blob([ics], { type: "text/calendar" }), `krikbuzz-match-${f.id}.ics`);
}
function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function Schedule() {
  return (
    <section className="card fill">
      <h2>Upcoming matches <small>Sample schedule</small></h2>
      <Pages>
        <ul className="fixtures">
          {fixtures.map((f) => (
            <li key={f.id} data-row>
              <p className="quiet num">{dayName(f.day)}, {f.time} IST, Match {f.id}</p>
              <p className="versus"><span><Badge code={f.home} />{sides6[f.home].name}</span><span className="quiet">v</span><span><Badge code={f.away} />{sides6[f.away].name}</span></p>
              <p className="row"><span className="quiet">{f.ground}</span><Button size="small" variant="secondary" onClick={() => addToCalendar(f)}>Remind me</Button></p>
            </li>
          ))}
        </ul>
      </Pages>
    </section>
  );
}

export function Table() {
  return (
    <section className="card fill">
      <h2>{LEAGUE} <small>Sample standings</small></h2>
      <Pages>
        <table>
          <thead><tr><th>Team</th><th><abbr title="Matches played">Played</abbr></th><th>Won</th><th>Lost</th><th>Points</th><th><abbr title="Net run rate">NRR</abbr></th></tr></thead>
          <tbody>
            {table.map((r, i) => (
              <tr key={r.team} data-row className={i < 4 ? "in" : ""}>
                <td><span className="team-cell"><b>{i + 1}</b><Badge code={r.team} /><span>{sides6[r.team].name}</span></span></td>
                <td>{r.p}</td><td>{r.w}</td><td>{r.l}</td><td><b>{r.w * 2}</b></td><td>{r.nrr}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Pages>
      <p className="quiet">The top four go through to the playoffs.</p>
    </section>
  );
}

// ---------- vote and predict ----------
function FanVote({ closed }: { closed?: boolean }) {
  const { vote, link } = useLive();
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const asking = !closed && (!vote?.choice || changing);
  const choose = async (team: TeamCode) => {
    setBusy(true);
    setError("");
    await castVote(team).then(() => setChanging(false), (e) => setError(e.message));
    setBusy(false);
  };
  return (
    <section className="card fan-vote">
      <h2>{closed ? "Voting has closed. Fan support, final" : "Who are you backing?"}</h2>
      <div className="faces">
        {Object.values(teams).map((t) => (
          <button key={t.code} type="button" aria-pressed={vote?.choice === t.code} disabled={!vote || busy || link !== "live" || !asking} onClick={() => void choose(t.code as TeamCode)}>
            <span className="badge big" style={{ background: t.colour }} aria-hidden>{t.code}</span><b>{t.name}</b>
          </button>
        ))}
      </div>
      {asking ? <p className="quiet note">Totals show after you vote, so nobody is swayed. One vote per device.</p>
        : vote && <><SupportBar votes={vote.votes} closed={closed} />{!closed && <button type="button" className="text-btn" onClick={() => setChanging(true)}>Change my vote</button>}</>}
      {error && <p role="alert" className="notice bad">{error}</p>}
    </section>
  );
}

/** What the last overs brought, to help with the next pick. */
function RunsByOver() {
  const { balls } = useLive();
  const overs = byOver(read(balls).balls).map((o, i) => ({ over: i + 1, runs: o.reduce((n, b) => n + b.runs, 0) })).slice(-6);
  const top = Math.max(...overs.map((o) => o.runs), 1);
  return (
    <section className="card overs-chart">
      <h2>Runs in the last overs</h2>
      {overs.length === 0 ? <p className="quiet">The first over will show here.</p> : (
        <ol>{overs.map((o) => <li key={o.over}><b className="num">{o.runs}</b><span><i style={{ height: `${(o.runs / top) * 100}%` }} /></span><small>Over {o.over}</small></li>)}</ol>
      )}
    </section>
  );
}

export function VoteScreen({ signIn, closed, initial = "vote" }: { initial?: "vote" | "predict"; signIn: () => void; closed?: boolean }) {
  const [part, setPart] = useState<"vote" | "predict">(initial);
  const [standings, setStandings] = useState(false);
  const p = usePick(signIn);
  return (
    <>
      <Segments className="short-only" label="Vote or predict" value={part} onChange={setPart} items={[["vote", "Fan vote"], ["predict", "Next over"]]} />
      <div className="vote-screen" data-part={part}>
        <FanVote closed={closed} />
        <Predict p={p} />
        <RunsByOver />
        <div className="vote-actions">
          <button type="button" className="cta" disabled={!p.open || !!p.pick || !p.choice || p.busy} onClick={() => void p.submit()}>
            {p.pick ? "Prediction locked in" : p.choice ? "Submit prediction" : "Choose a range to predict"}
          </button>
          <p className="quiet">One pick per over, and it can&apos;t be changed after you submit. <button type="button" className="text-btn" onClick={() => setStandings(true)}>Leaders and your picks</button></p>
        </div>
        <section className="card board-card"><Standings /></section>
      </div>
      <Modal title="Leaders and your picks" size="sm" open={standings} onOpenChange={setStandings}><Standings /></Modal>
    </>
  );
}

// ---------- creators ----------
export function Creators({ moment }: { moment: ReturnType<typeof useMoment> }) {
  const m = useLive();
  const v = read(m.balls);
  const [lang, setLang] = useState<"All" | (typeof LANGUAGES)[number]>("All");
  const [pickedId, setPicked] = useState<string>();
  const [wide, setWide] = useState(false);
  const [following, setFollowing] = useState<string[]>(() => JSON.parse((typeof localStorage !== "undefined" && localStorage.getItem("krikbuzz-follow")) || "[]"));
  const list = creators.filter((c) => lang === "All" || c.lang === lang);
  const c = list.find((x) => x.id === pickedId) ?? list[0];
  const follow = () => {
    const next = following.includes(c.id) ? following.filter((f) => f !== c.id) : [...following, c.id];
    setFollowing(next);
    localStorage.setItem("krikbuzz-follow", JSON.stringify(next));
  };
  const leader = m.leaders.find((l) => l.points > 0); // nobody leads on nought
  return (
    <div className={`creator-room ${wide ? "wide" : ""}`}>
      <section className="card who">
        <span className="badge big" style={{ background: c.backs ? teams[c.backs].colour : "#5d6b73" }} aria-hidden>{c.name[0]}</span>
        <p><b>{c.name}</b><span className="quiet">Cricket in {c.lang}. {c.about}</span></p>
        <button type="button" className="follow" aria-pressed={following.includes(c.id)} onClick={follow}>{following.includes(c.id) ? "✓ Following" : "Follow"}</button>
        {list.length > 1 && <button type="button" className="text-btn next" onClick={() => setPicked(list[(list.indexOf(c) + 1) % list.length].id)}>Next creator</button>}
      </section>
      <Segments label="Language" value={lang} onChange={setLang} items={(["All", ...LANGUAGES] as const).map((l) => [l, l] as const)} />
      <section className="stage">
        <p className="pill">Sample creator, no video yet</p>
        <BigScreen live={m.link === "live" && m.running} moment={moment} />
        <p className="stage-score num">{v.batting.name} {v.summary.runs}/{v.summary.wickets}</p>
      </section>
      <section className="card poll">
        <h2>Audience choice poll</h2>
        <p className="quiet">Who are you backing?</p>
        {m.vote?.choice ? <SupportBar votes={m.vote.votes} /> : <button type="button" className="text-btn" onClick={() => goTo("vote")}>Vote to see the totals</button>}
      </section>
      <section className="card others">
        <h2>Creators <small>Sample profiles</small></h2>
        <Pages key={lang}>
          <ul>{list.map((x) => <li key={x.id} data-row><button type="button" aria-pressed={x.id === c.id} onClick={() => setPicked(x.id)}><b>{x.name}</b><span>{x.lang}. {x.about}</span></button></li>)}</ul>
        </Pages>
      </section>
      <section className="card honour">
        <p className="label">Supporter recognition</p>
        <b>{leader ? `${leader.name} leads tonight` : "Nobody leads yet"}</b>
        <span>{leader ? `${leader.points} prediction points` : "Predict an over to get on the board"}</span>
      </section>
      <button type="button" className="cta navy" onClick={() => setWide(!wide)}>{wide ? "Leave the room" : "Join Creator Room"}</button>
    </div>
  );
}

// ---------- the moment ----------
function Line({ points, at }: { points: number[]; at: number }) {
  const top = Math.max(...points, 1);
  const x = (i: number) => (i / Math.max(points.length - 1, 1)) * 100;
  const y = (p: number) => 95 - (p / top) * 85;
  const xy = points.map((p, i) => `${x(i)},${y(p)}`);
  return (
    <div className="chart-box">
      <div className="plot">
        <svg className="chart" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`Runs after each over, up to ${points.at(-1)}`}>
          <path d={`M0,100 L${xy.join(" L")} L100,100Z`} className="area" />
          <polyline points={xy.join(" ")} />
        </svg>
        <i className="mark" aria-hidden style={{ left: `${x(at)}%`, top: `${y(points[at])}%` }} />
      </div>
      <p className="axis num" aria-hidden><span>Over 1</span><span>{Math.ceil(points.length / 2)}</span><span>{points.length}</span></p>
    </div>
  );
}

export function Moment({ replay }: { replay: (kind: Kind, score: { runs: number; wickets: number }) => void }) {
  const { balls } = useLive();
  const v = read(balls);
  const at = v.balls.findLastIndex((b) => momentOf(b));
  const ball = v.balls[at];
  if (!ball) return <section className="card fill empty-moment"><h2>No big moment yet</h2><p className="quiet">The first four, six or wicket of this innings will show up here.</p></section>;
  const kind = momentOf(ball)!;
  const title = kind === "out" ? `${ball.striker} is out` : `${ball.striker} hits a ${kind}`;
  let total = 0;
  const worm = byOver(v.balls).map((o) => (total += o.reduce((n, b) => n + b.runs, 0)));
  const recent = v.balls.filter((b) => b.over > ball.over - 3 && ["four", "six"].includes(momentOf(b) ?? "")).length;
  const after = summarize(v.balls.slice(0, at + 1), v.batting.order, v.target);
  const before = summarize(v.balls.slice(0, at), v.batting.order, v.target);
  const rate = (s: typeof after) => (v.target ? (s.need && s.ballsLeft ? runRate(s.need, s.ballsLeft).toFixed(1) : "0") : s.legal ? runRate(s.runs, s.legal).toFixed(1) : "0");
  const stats = [
    ["Fours and sixes, last 3 overs", String(recent)],
    [v.target ? "Runs needed per over" : "Scoring rate", `${rate(before)} to ${rate(after)}`],
    ["Score after this ball", `${ball.score.runs}/${ball.score.wickets}`],
  ];
  return (
    <div className="moment">
      <section className={`moment-hero ${kind}`}>
        <span className="pill">Over {ball.over}, ball {ball.ball}</span>
        <div>
          <h1>{title}</h1>
          <p>{ball.commentary}{ball.commentaryBy === "ai" && <small> (AI)</small>}</p>
          <button type="button" className="replay" onClick={() => replay(kind, ball.score)}>▶ Replay this moment</button>
        </div>
      </section>
      <section className="card worm">
        <h2>Runs, over by over</h2>
        <p className="big num">{v.batting.code} {v.summary.runs}</p>
        <Line points={worm} at={Math.min(ball.over - 1, worm.length - 1)} />
      </section>
      <dl className="stats">{stats.map(([name, n]) => <div key={name} className="card"><dt>{name}</dt><dd className="num">{n}</dd></div>)}</dl>
      <section className="why">
        <b>Why it matters</b>
        <p>{kind === "out" ? `${v.batting.name} lost a wicket, ${after.wickets} down now.` : `The ${kind} took ${v.batting.name} to ${ball.score.runs}${v.target && after.need ? `, with ${after.need} still to get from ${after.ballsLeft} balls` : ""}.`}</p>
      </section>
    </div>
  );
}

// ---------- me ----------
export function Me({ open }: { open: (d: Dialog) => void }) {
  const me = useSession()?.user;
  const [notify, setNotify] = useState(() => typeof localStorage !== "undefined" && localStorage.getItem("krikbuzz-notify") === "on");
  const [refused, setRefused] = useState(false);
  /** Permission is not enough: Android Chrome grants it and then refuses to show the alert. */
  const canAlert = async () => {
    try {
      if ((await Notification.requestPermission()) !== "granted") return false;
      new Notification("Match alerts are on", { tag: "krikbuzz" });
      return true;
    } catch {
      return false;
    }
  };
  const toggle = async () => {
    const on = !notify && (await canAlert());
    setRefused(!notify && !on);
    setNotify(on);
    localStorage.setItem("krikbuzz-notify", on ? "on" : "off");
  };
  return (
    <div className="me">
      <button className="card link" onClick={() => open(me ? "settings" : "account")}><b>{me ? "Signed in" : "Sign in"}</b><span>{me ? me.email : "Needed to predict and chat"}</span></button>
      <button className="card link" onClick={() => open("settings")}><b>Settings</b><span>Language, your team, animations</span></button>
      <button className="card link" onClick={() => goTo("recap")}><b>My match recap</b><span>Share what you did tonight</span></button>
      <button className="card link" aria-pressed={notify} onClick={() => void toggle()}><b>Match alerts: {notify ? "on" : "off"}</b><span>{refused ? "This browser can't show alerts" : "Fours, sixes and wickets while the app is in the background"}</span></button>
      <Schedule />
    </div>
  );
}

// ---------- recap ----------
export function Recap() {
  const me = useSession()?.user;
  const { balls, mine, vote, chat } = useLive();
  const v = read(balls);
  const [line, setLine] = useState(() => (typeof localStorage !== "undefined" && localStorage.getItem("krikbuzz-line")) || "I was there for every ball.");
  const [said, setSaid] = useState("");
  const [off, setOff] = useState<string[]>([]);
  const on = (k: string) => !off.includes(k);
  const facts: [string, number][] = [
    ["Votes cast", vote?.choice ? 1 : 0],
    ["Predictions right", mine.filter((p) => p.points === 10).length],
    ["Reactions", Number((typeof localStorage !== "undefined" && localStorage.getItem("krikbuzz-reacted")) || 0)],
    ["Recent messages", chat.filter((c) => c.userId === me?.id).length],
  ];
  const score = `${v.batting.name} ${v.summary.runs}/${v.summary.wickets}`;
  const text = ["I was there.", on("Match score") && `${score} against ${v.bowling.name}.`, on("My numbers") && facts.map(([n, c]) => `${n}: ${c}`).join(", "), on("Fan line") && `"${line}"`, "(Krikbuzz, simulated match)"].filter(Boolean).join(" ");
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setSaid("Copied. Paste it anywhere.");
      }
    } catch {
      setSaid("Nothing was shared.");
    }
  };
  const save = () => {
    const c = document.createElement("canvas");
    [c.width, c.height] = [1080, 1350];
    const g = c.getContext("2d")!;
    g.fillStyle = "#0f1f4b";
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#fff";
    const write = (t: string, y: number, size: number) => {
      g.font = `600 ${size}px sans-serif`;
      g.fillText(t, 80, y, 920);
    };
    write("I was there.", 220, 110);
    if (on("Match score")) {
      write(score, 420, 80);
      write(`against ${v.bowling.name}`, 500, 44);
    }
    if (on("My numbers")) facts.forEach(([name, n], i) => write(`${name}: ${n}`, 660 + i * 90, 52));
    if (on("Fan line")) write(`"${line}"`, 1100, 46);
    write("Krikbuzz, simulated match", 1270, 34);
    c.toBlob((b) => b && download(b, "krikbuzz-recap.png"));
  };
  return (
    <div className="recap">
      <section className="recap-card">
        <p className="quiet">My match recap</p>
        <h1>I was there.</h1>
        <p>{v.batting.name} v {v.bowling.name}</p>
        <p className="sc-score num">{v.summary.runs}/{v.summary.wickets}</p>
        <dl>{facts.map(([name, n]) => <div key={name}><dt>{name}</dt><dd className="num">{n}</dd></div>)}</dl>
        <ul className="moments">{v.balls.filter((b) => momentOf(b)).slice(-3).map((b) => <li key={b.seq}><span className="num">{b.over - 1}.{b.ball}</span> {momentOf(b) === "out" ? `${b.striker} out` : `${b.striker} hit a ${momentOf(b)}`}</li>)}</ul>
        <label className="fan-line"><b>Your fan line</b><input value={line} maxLength={70} onChange={(e) => { setLine(e.target.value); localStorage.setItem("krikbuzz-line", e.target.value); }} /></label>
      </section>
      <section className="card share">
        <h2>Private by default. You choose what to share.</h2>
        <div className="picks">
          {["Match score", "My numbers", "Fan line"].map((k) => <label key={k}><input type="checkbox" checked={on(k)} onChange={() => setOff(on(k) ? [...off, k] : off.filter((x) => x !== k))} />{k}</label>)}
        </div>
        <button className="cta" onClick={() => void share()}>Share my recap</button>
        <button type="button" className="ghost" onClick={save}>Save as picture</button>
        <p className="quiet" role="status">{said || "Nothing leaves this device until you share it."}</p>
      </section>
    </div>
  );
}
