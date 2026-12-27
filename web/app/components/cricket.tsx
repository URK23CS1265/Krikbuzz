import { useState } from "react";
import { ballLabel, byOver, isLegal, momentOf, share, type Ball } from "@/lib/cricket";
import { away, home, type TeamCode } from "@/lib/match";
import { useWords } from "@/lib/words";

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
  const w = useWords();
  const [at, setAt] = useState<number>();
  const overs = byOver(balls).map((o) => ({ runs: o.reduce((n, b) => n + b.runs, 0), out: o.filter((b) => b.wicket).length }));
  const top = Math.max(...overs.map((o) => o.runs), 6);
  const o = at === undefined ? undefined : overs[at];
  return (
    <div className="over-bars">
      <h2 className="num">{o ? `${w.over(at! + 1)}: ${o.out ? w.sum(o.runs, o.out) : w.runsOnly(o.runs)}` : w.eachOver}</h2>
      <div role="img" aria-label={w.eachOver} onPointerLeave={() => setAt(undefined)}>
        {Array.from({ length: 20 }, (_, i) => (
          <span key={i} className={i === at ? "on" : ""} onPointerEnter={() => setAt(i)}>
            {overs[i]?.out > 0 && <i />}
            <b style={{ height: overs[i] ? `${Math.max((overs[i].runs / top) * 72, 4)}%` : undefined }} className={overs[i] ? "" : "ahead"} />
          </span>
        ))}
      </div>
      <p><span>{w.over(1)}</span><span><i />{w.batterOut}</span><span>20</span></p>
    </div>
  );
}

/** "Fan support" is a count of accepted votes, never a chance of winning. */
export function SupportBar({ votes, closed }: { votes: Record<TeamCode, number>; closed?: boolean }) {
  const w = useWords();
  const pct = share(votes.VAI, votes.MEL);
  if (!pct) return <p className="font-semibold">{closed ? "No votes were cast." : "Voting open. No votes yet."}</p>;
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
      <p className="num mt-1 text-sm">{w.votes(votes.VAI + votes.MEL)}</p>
    </div>
  );
}
