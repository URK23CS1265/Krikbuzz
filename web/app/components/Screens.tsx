"use client";
import { useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { byOver, momentOf, runRate, summarize, type Moment as Kind } from "@/lib/cricket";
import { castVote, read, useLive, type useMoment } from "@/lib/live";
import { teams, type TeamCode } from "@/lib/match";
import { creators, fixtures, LANGUAGES, LEAGUE, sides6, table } from "@/lib/sample";
import { useSession } from "@/lib/session";
import type { Dialog } from "./Account";
import { SupportBar } from "./cricket";
import { Predict } from "./Fans";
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
        : vote && <><SupportBar votes={vote.votes} />{!closed && <button type="button" className="text-btn" onClick={() => setChanging(true)}>Change my vote</button>}</>}
      {error && <p role="alert" className="notice bad">{error}</p>}
    </section>
  );
}

export function VoteScreen({ signIn, closed }: { signIn: () => void; closed?: boolean }) {
  const [part, setPart] = useState<"vote" | "predict">("vote");
  return (
    <>
      <Segments className="phone-only" label="Vote or predict" value={part} onChange={setPart} items={[["vote", "Fan vote"], ["predict", "Next over"]]} />
      <div className="vote-screen">
        <div className={part === "vote" ? "" : "wide-only"}><FanVote closed={closed} /></div>
        <div className={`predict ${part === "predict" ? "" : "wide-only"}`}><Predict signIn={signIn} /></div>
      </div>
    </>
  );
}

// ---------- creators ----------
export function Creators({ moment }: { moment: ReturnType<typeof useMoment> }) {
  const m = useLive();
  const v = read(m.balls);
  const [lang, setLang] = useState<"All" | (typeof LANGUAGES)[number]>("All");
  const [room, setRoom] = useState<string>();
  const [following, setFollowing] = useState<string[]>(() => JSON.parse((typeof localStorage !== "undefined" && localStorage.getItem("krikbuzz-follow")) || "[]"));
  const follow = (id: string) => {
    const next = following.includes(id) ? following.filter((f) => f !== id) : [...following, id];
    setFollowing(next);
    localStorage.setItem("krikbuzz-follow", JSON.stringify(next));
  };
  const open = creators.find((c) => c.id === room);
  if (open) return (
    <section className="card fill stage">
      <div className="row"><h2>{open.name}</h2><Button size="small" variant="secondary" onClick={() => setRoom(undefined)}>All creators</Button></div>
      <p className="quiet">Sample creator. Video streaming isn&apos;t set up yet, so this shows the room around the video.</p>
      <div className="video"><BigScreen live={m.link === "live" && m.running} moment={moment} /><p className="num">{v.batting.name} {v.summary.runs}/{v.summary.wickets}</p></div>
    </section>
  );
  return (
    <>
      <Segments label="Language" value={lang} onChange={setLang} items={(["All", ...LANGUAGES] as const).map((l) => [l, l] as const)} />
      <section className="card fill">
        <h2>Creators <small>Sample profiles</small></h2>
        <Pages key={lang}>
          <ul className="creators">
            {creators.filter((c) => lang === "All" || c.lang === lang).map((c) => (
              <li key={c.id} data-row>
                <span className="badge big" style={{ background: c.backs ? teams[c.backs].colour : "#5d6b73" }} aria-hidden>{c.name[0]}</span>
                <p><b>{c.name}</b><span className="quiet">{c.lang}{c.backs ? `, backs ${teams[c.backs].name}` : ""}. {c.about}</span></p>
                <div>
                  <Button size="small" onClick={() => setRoom(c.id)}>Open room</Button>
                  <Button size="small" variant="secondary" aria-pressed={following.includes(c.id)} onClick={() => follow(c.id)}>{following.includes(c.id) ? "Following" : "Follow"}</Button>
                </div>
              </li>
            ))}
          </ul>
        </Pages>
      </section>
    </>
  );
}

// ---------- the moment ----------
function Line({ points }: { points: number[] }) {
  const top = Math.max(...points, 1);
  const xy = points.map((p, i) => `${(i / Math.max(points.length - 1, 1)) * 300},${90 - (p / top) * 80}`);
  return (
    <svg className="chart" viewBox="0 0 300 100" preserveAspectRatio="none" role="img" aria-label={`Runs after each over, up to ${points.at(-1)}`}>
      <path d={`M0,100 L${xy.join(" L")} L300,100Z`} className="area" />
      <polyline points={xy.join(" ")} />
    </svg>
  );
}

export function Moment({ replay }: { replay: (kind: Kind) => void }) {
  const { balls } = useLive();
  const v = read(balls);
  const at = v.balls.findLastIndex((b) => momentOf(b));
  const ball = v.balls[at];
  if (!ball) return <section className="card fill"><h2>No big moment yet</h2><p className="quiet">The first four, six or wicket of this innings will show up here.</p></section>;
  const kind = momentOf(ball)!;
  const title = kind === "out" ? `${ball.striker} is out` : `${ball.striker} hits a ${kind}`;
  let total = 0;
  const worm = byOver(v.balls).map((o) => (total += o.reduce((n, b) => n + b.runs, 0)));
  const recent = v.balls.filter((b) => b.over > ball.over - 3 && ["four", "six"].includes(momentOf(b) ?? "")).length;
  const rate = (end: number) => {
    const s = summarize(v.balls.slice(0, end), v.batting.order, v.target);
    return s.need && s.ballsLeft ? runRate(s.need, s.ballsLeft).toFixed(1) : undefined;
  };
  const [before, after] = [rate(at), rate(at + 1)];
  return (
    <div className="moment">
      <section className={`moment-hero ${kind}`}>
        <span className="pill">Over {ball.over}, ball {ball.ball}</span>
        <h1>{title}</h1>
        <p>{ball.commentary}{ball.commentaryBy === "ai" && <small> (AI)</small>}</p>
      </section>
      <section className="card">
        <h2>Runs, over by over</h2>
        <Line points={worm} />
        <dl>
          <div><dt>Fours and sixes in the last 3 overs</dt><dd className="num">{recent}</dd></div>
          {before && after && <div><dt>Runs needed per over</dt><dd className="num">{before} to {after}</dd></div>}
          <div><dt>Score after this ball</dt><dd className="num">{ball.score.runs}/{ball.score.wickets}</dd></div>
        </dl>
      </section>
      <button className="cta" onClick={() => replay(kind)}>Replay this moment</button>
    </div>
  );
}

// ---------- me ----------
export function Me({ open }: { open: (d: Dialog) => void }) {
  const me = useSession()?.user;
  const [notify, setNotify] = useState(() => typeof localStorage !== "undefined" && localStorage.getItem("krikbuzz-notify") === "on");
  const [refused, setRefused] = useState(false);
  const toggle = async () => {
    const on = !notify && "Notification" in window && (await Notification.requestPermission()) === "granted";
    setRefused(!notify && !on);
    setNotify(on);
    localStorage.setItem("krikbuzz-notify", on ? "on" : "off");
  };
  return (
    <div className="me">
      <button className="card link" onClick={() => open(me ? "settings" : "account")}><b>{me ? "Signed in" : "Sign in"}</b><span>{me ? me.email : "Needed to predict and chat"}</span></button>
      <button className="card link" onClick={() => open("settings")}><b>Settings</b><span>Language, your team, animations</span></button>
      <button className="card link" onClick={() => goTo("recap")}><b>My match recap</b><span>Share what you did tonight</span></button>
      <button className="card link" aria-pressed={notify} onClick={() => void toggle()}><b>Match alerts: {notify ? "on" : "off"}</b><span>{refused ? "Your browser didn't allow alerts" : "Fours, sixes and wickets while the app is in the background"}</span></button>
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
  const facts: [string, number][] = [
    ["Votes cast", vote?.choice ? 1 : 0],
    ["Predictions right", mine.filter((p) => p.points === 10).length],
    ["Reactions", Number((typeof localStorage !== "undefined" && localStorage.getItem("krikbuzz-reacted")) || 0)],
    ["Recent messages", chat.filter((c) => c.userId === me?.id).length],
  ];
  const score = `${v.batting.name} ${v.summary.runs}/${v.summary.wickets}`;
  const text = `I was there. ${score} against ${v.bowling.name}. "${line}" (Krikbuzz, simulated match)`;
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
    write(score, 420, 80);
    write(`against ${v.bowling.name}`, 500, 44);
    facts.forEach(([name, n], i) => write(`${name}: ${n}`, 660 + i * 90, 52));
    write(`"${line}"`, 1100, 46);
    write("Krikbuzz, simulated match", 1270, 34);
    c.toBlob((b) => b && download(b, "krikbuzz-recap.png"));
  };
  return (
    <div className="recap">
      <section className="recap-card">
        <p className="quiet">My match recap</p>
        <h1>I was there.</h1>
        <p className="sc-score num">{v.summary.runs}/{v.summary.wickets}</p>
        <p>{v.batting.name} v {v.bowling.name}</p>
        <dl>{facts.map(([name, n]) => <div key={name}><dt>{name}</dt><dd className="num">{n}</dd></div>)}</dl>
      </section>
      <section className="card">
        <label><b>Your fan line</b><input value={line} maxLength={70} onChange={(e) => { setLine(e.target.value); localStorage.setItem("krikbuzz-line", e.target.value); }} /></label>
        <button className="cta" onClick={() => void share()}>Share my recap</button>
        <Button size="large" variant="secondary" onClick={save}>Save as picture</Button>
        <p className="quiet" role="status">{said || "Private until you share it."}</p>
      </section>
    </div>
  );
}
