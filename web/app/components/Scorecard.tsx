"use client";
import { useState } from "react";
import { byOver, isLegal, oversText, runRate } from "@/lib/cricket";
import { read, useLive } from "@/lib/live";
import { useWords } from "@/lib/words";
import { OverBalls } from "./cricket";
import { Pages, Segments } from "./Pages";

export function Scorecard() {
  const w = useWords();
  const { balls } = useLive();
  const current = read(balls);
  const [picked, setPicked] = useState<"1" | "2">();
  const [part, setPart] = useState<"overs" | "batting" | "bowling">("overs");
  const which = picked === "2" && current.innings === 1 ? undefined : picked;
  const v = which ? read(balls, Number(which) as 1 | 2) : current;
  const s = v.summary;
  const extras = v.balls.filter((b) => b.extra).reduce((n, b) => n + b.runs, 0);
  let runs = 0;
  let wickets = 0;
  const overs = byOver(v.balls).map((over, i) => {
    const scored = over.reduce((n, b) => n + b.runs, 0);
    const out = over.filter((b) => b.wicket).length;
    return { n: i + 1, over, scored, out, total: `${(runs += scored)}/${(wickets += out)}`, now: !s.done && over.filter(isLegal).length < 6 };
  }).reverse();

  return (
    <>
      <div className="picks">
        <Segments label={w.scorecard} value={part} onChange={setPart} items={[["overs", w.balls], ["batting", w.batting], ["bowling", w.bowling]]} />
        {current.innings === 2 && <Segments label="Innings" value={String(v.innings) as "1" | "2"} onChange={setPicked} items={[["1", w.innings(1)], ["2", w.innings(2)]]} />}
      </div>
      <section className="panel" key={`${part}${v.innings}`}>
        {part === "overs" && (
          <>
            <h2>{v.batting.name} <span className="font-normal text-quiet">W means a batter is out</span></h2>
            {overs.length === 0 ? <p className="mt-3">The first ball hasn&apos;t been bowled yet.</p> : (
              <Pages>
                <ol className="overs-list" reversed>
                  {overs.map(({ n, over, scored, out, total, now }) => (
                    <li key={n} data-row>
                      <p className="over-name">{w.over(n)}{now && <span> being bowled now</span>}</p>
                      <OverBalls balls={over} />
                      <p className="over-sum">{out ? w.sum(scored, out) : w.runsOnly(scored)}</p>
                      <p className="over-total num"><span>Score</span> <b>{total}</b></p>
                    </li>
                  ))}
                </ol>
              </Pages>
            )}
          </>
        )}
        {part === "batting" && (
          <>
            <h2>{v.batting.name}</h2>
            <Pages>
              <table>
                <thead><tr><th>Batter</th><th className="!text-left"><span className="sr-only">Status</span></th><th>Runs</th><th>Balls</th><th>Fours</th><th>Sixes</th><th><span className="sm:hidden">Per 100</span><span className="hidden sm:inline">Runs per 100 balls</span></th></tr></thead>
                <tbody>
                  {s.batters.map((b) => (
                    <tr key={b.name} data-row className={b.out ? "" : "in"}>
                      <td className="font-semibold">{b.name}</td>
                      <td className="!text-left text-quiet">{b.out ? <>Out<span className="hidden sm:inline">, {b.out === "LBW" ? "leg before wicket" : b.out.toLowerCase()}</span></> : b === s.striker && !s.done ? "Facing" : "Not out"}</td>
                      <td className="font-semibold">{b.runs}</td><td>{b.balls}</td><td>{b.fours}</td><td>{b.sixes}</td>
                      <td>{b.balls ? Math.round((b.runs * 100) / b.balls) : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="num pt-2 text-sm text-quiet">Plus {extras} from wides, no balls and byes.</p>
            </Pages>
          </>
        )}
        {part === "bowling" && (
          <>
            <h2>{v.bowling.name}</h2>
            <Pages>
              <table>
                <thead><tr><th>Bowler</th><th>Overs</th><th>Runs given</th><th>Batters out</th><th>Runs per over</th></tr></thead>
                <tbody>
                  {s.bowlers.map((b) => (
                    <tr key={b.name} data-row className={b === s.bowler && !s.done ? "in" : ""}>
                      <td className="font-semibold">{b.name}</td><td>{oversText(b.legal)}</td><td>{b.runs}</td><td className="font-semibold">{b.wickets}</td>
                      <td>{b.legal ? runRate(b.runs, b.legal).toFixed(1) : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Pages>
          </>
        )}
      </section>
    </>
  );
}
