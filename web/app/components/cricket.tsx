import { useEffect, useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { Modal } from "@openuidev/react-ui/Modal";
import { ballLabel, byOver, isLegal, momentOf, oversText, share, type Ball, type Summary } from "@/lib/cricket";
import { away, home } from "@/lib/match";

const tileKind = (b: Ball) => momentOf(b) ?? (!isLegal(b) ? "extra" : b.runs ? "run" : "");

export function OverStrip({ balls, fresh }: { balls: Ball[]; fresh?: number }) {
  const empty = Math.max(6 - balls.filter(isLegal).length, 0);
  return (
    <ol className="strip" aria-label="This over">
      {balls.map((b) => {
        const [short, word] = ballLabel(b);
        return (
          <li key={b.seq} className={`slot ${tileKind(b)} ${b.seq === fresh ? "new" : ""}`}>
            <span aria-hidden>{short}</span>
            <span className="sr-only">{`${b.runs} ${word}`}</span>
          </li>
        );
      })}
      {Array.from({ length: empty }, (_, i) => <li key={`e${i}`} className="slot empty" aria-hidden />)}
    </ol>
  );
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Ball text for people new to cricket: extras are written out instead of WD, NB, LB. */
function plainBall(b: Ball) {
  if (b.wicket) return "W";
  if (b.extra === "wd") return "Wide";
  if (b.extra === "nb") return "No ball";
  if (b.extra) return count(b.runs, b.extra === "b" ? "bye" : "leg bye");
  return String(b.runs);
}

const GUIDE: [tile: string, kind: string, meaning: string][] = [
  ["0", "", "No run"],
  ["1", "run", "Runs scored"],
  ["4", "four", "Hit to the rope"],
  ["6", "six", "Hit over the rope"],
  ["W", "out", "Batter is out"],
];

/** The balls of one over in plain words. */
export function OverBalls({ balls, fresh }: { balls: Ball[]; fresh?: number }) {
  return (
    <p className="over-balls">
      {balls.map((b) => {
        const text = plainBall(b);
        return <span key={b.seq} className={`slot ${tileKind(b)} ${text.length > 1 ? "words" : ""} ${b.seq === fresh ? "new" : ""}`}>{text}</span>;
      })}
    </p>
  );
}

/** One bar per over: taller means more runs, a red dot is a batter out. The Overs screen has the same in words. */
export function OverBars({ balls }: { balls: Ball[] }) {
  const [at, setAt] = useState<number>();
  const overs = byOver(balls).map((o) => ({ runs: o.reduce((n, b) => n + b.runs, 0), out: o.filter((b) => b.wicket).length }));
  const top = Math.max(...overs.map((o) => o.runs), 6);
  const o = at === undefined ? undefined : overs[at];
  return (
    <div className="over-bars">
      <h2 className="num">{o ? `Over ${at! + 1}: ${count(o.runs, "run")}${o.out ? `, ${o.out} out` : ""}` : "Runs in each over"}</h2>
      <div role="img" aria-label="Runs in each over. The Overs screen lists every over in words." onPointerLeave={() => setAt(undefined)}>
        {Array.from({ length: 20 }, (_, i) => (
          <span key={i} className={i === at ? "on" : ""} onPointerEnter={() => setAt(i)}>
            {overs[i]?.out > 0 && <i />}
            <b style={{ height: overs[i] ? `${Math.max((overs[i].runs / top) * 72, 4)}%` : undefined }} className={overs[i] ? "" : "ahead"} />
          </span>
        ))}
      </div>
      <p><span>Over 1</span><span><i />Batter out</span><span>20</span></p>
    </div>
  );
}

function Guide({ score }: { score?: [number, number] }) {
  return (
    <>
      <p className="max-w-[72ch]">
        One over is 6 balls, and the newest over is at the top. A wide or no ball gives the batting team a run and is bowled again.
        {score && <> A score of <b className="num">{score.join("/")}</b> means {count(score[0], "run")} with {count(score[1], "batter")} out.</>}
      </p>
      <ul className="guide" aria-label="What each ball means">
        {GUIDE.map(([tile, kind, meaning]) => <li key={tile}><span className={`slot ${kind}`} aria-hidden>{tile}</span><span className="sr-only">{tile}: </span>{meaning}</li>)}
      </ul>
    </>
  );
}

/** As many overs as fit on this screen, so the list turns pages instead of scrolling. */
function useRows(taken = 0) {
  const [rows, setRows] = useState(4);
  useEffect(() => {
    const fit = () => {
      const free = innerWidth >= 1280 ? (innerHeight - 400) / 65 : innerWidth >= 1024 ? (innerHeight - 400) / 98 : (innerHeight - 312 - taken) / 92;
      setRows(Math.min(Math.max(Math.floor(free), 2), 10));
    };
    fit();
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, [taken]);
  return rows;
}

/** The innings in plain words, newest over first. Also the text version of the stadium. `after` hides overs already seen. */
export function OverList({ balls, fresh, done, after = 0 }: { balls: Ball[]; fresh?: number; done: boolean; after?: number }) {
  const rows = useRows(after ? 80 : 0); // the catch-up summary sits above the list
  const [page, setPage] = useState(0);
  const [help, setHelp] = useState(false);
  let runs = 0;
  let wickets = 0;
  const overs = byOver(balls).map((over, i) => {
    const scored = over.reduce((n, b) => n + b.runs, 0);
    const out = over.filter((b) => b.wicket).length;
    runs += scored;
    wickets += out;
    return { n: i + 1, over, scored, out, total: `${runs}/${wickets}`, now: !done && over.filter(isLegal).length < 6 };
  }).slice(after).reverse();
  const pages = Math.max(Math.ceil(overs.length / rows), 1);
  const at = Math.min(page, pages - 1);
  const score: [number, number] | undefined = runs ? [runs, wickets] : undefined;

  return (
    <>
      {after === 0 && <div className="mt-1 hidden text-quiet lg:block"><Guide score={score} /></div>}
      {overs.length === 0 && <p className="mt-4">{after ? "Nothing yet. You're up to date." : "The first ball hasn't been bowled yet."}</p>}
      <ol className="overs-list" reversed>
        {overs.slice(at * rows, (at + 1) * rows).map(({ n, over, scored, out, total, now }) => (
          <li key={n}>
            <p className="over-name">Over {n}{now && <span> being bowled now</span>}</p>
            <OverBalls balls={over} fresh={fresh} />
            <p className="over-sum"><b>{count(scored, "run")}</b>{out > 0 && <span className="tone tone-bad">{count(out, "wicket")}</span>}</p>
            <p className="over-total num"><span>Score</span> <b>{total}</b></p>
          </li>
        ))}
      </ol>
      <div className="pager">
        {pages > 1 && (
          <>
            <Button variant="secondary" disabled={at === 0} onClick={() => setPage(at - 1)}>Newer</Button>
            <span className="num text-quiet" role="status">Page {at + 1} of {pages}</span>
            <Button variant="secondary" disabled={at === pages - 1} onClick={() => setPage(at + 1)}>Older</Button>
          </>
        )}
        <Button variant="tertiary" className="ml-auto lg:hidden" aria-label="How to read this" onClick={() => setHelp(true)}>Help</Button>
      </div>
      <Modal title="How to read this" open={help} onOpenChange={setHelp} size="sm"><Guide score={score} /></Modal>
    </>
  );
}

export function BattingCard({ s, balls }: { s: Summary; balls: Ball[] }) {
  const extras = balls.filter((b) => b.extra).reduce((n, b) => n + b.runs, 0);
  return (
    <>
      <table>
        <thead><tr><th>Batter</th><th className="!text-left">What happened</th><th>Runs</th><th>Balls faced</th></tr></thead>
        <tbody>
          {s.batters.map((b) => (
            <tr key={b.name} className={b.out ? "" : "in"}>
              <td className="font-semibold">{b.name}</td>
              <td className="!text-left">{b.out ? <>Out<span className="hidden lg:inline">, {b.out === "LBW" ? "leg before wicket" : b.out.toLowerCase()}</span></> : b === s.striker ? "Facing now" : "Batting"}</td>
              <td className="font-semibold">{b.runs}</td>
              <td>{b.balls}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="num mt-2 hidden text-sm text-quiet lg:block">Plus {count(extras, "extra run")} from wides, no balls and byes.</p>
    </>
  );
}

export function BowlingCard({ s }: { s: Summary }) {
  return (
    <table>
      <thead><tr><th>Bowler</th><th>Batters out</th><th>Runs given</th><th>Overs bowled</th></tr></thead>
      <tbody>
        {s.bowlers.map((b) => (
          <tr key={b.name} className={b === s.bowler ? "in" : ""}>
            <td className="font-semibold">{b.name}</td>
            <td className="font-semibold">{b.wickets}</td>
            <td>{b.runs}</td>
            <td>{oversText(b.legal)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** "Fan support" is a count of accepted votes, never a chance of winning. */
export function SupportBar({ homeVotes, awayVotes, showTotal = true }: { homeVotes: number; awayVotes: number; showTotal?: boolean }) {
  const pct = share(homeVotes, awayVotes);
  if (!pct) return <p className="font-semibold">Voting open. No votes yet.</p>;
  return (
    <div>
      <div className="num mb-1 flex justify-between font-bold">
        <span>{home.name} {pct[0]}%</span>
        <span>{away.name} {pct[1]}%</span>
      </div>
      <div className="bar" aria-hidden>
        <span style={{ width: `${pct[0]}%`, background: home.colour }} />
        <span style={{ width: `${pct[1]}%`, background: away.colour }} />
      </div>
      {showTotal && <p className="num mt-1 text-sm">{(homeVotes + awayVotes).toLocaleString("en-IN")} votes</p>}
    </div>
  );
}
