"use client";
import { useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { byOver, isLegal, oversText, runRate } from "@/lib/cricket";
import { read, useLive } from "@/lib/live";
import { useWords } from "@/lib/words";
import { OverBalls } from "./cricket";
import { Pages, Segments } from "./Pages";

export function Scorecard() {
  const w = useWords();
  const { balls } = useLive();
  const current = read(balls);
  const [picked, setPicked] = useState<1 | 2>();
  const [part, setPart] = useState<"overs" | "batting" | "bowling">("overs");
  const which = picked === 2 && current.innings === 1 ? undefined : picked;
  const v = which ? read(balls, which) : current;
  const s = v.summary;
  const extras = v.balls.filter((b) => b.extra).reduce((n, b) => n + b.runs, 0);
  let runs = 0;
  let wickets = 0;
  const overs = byOver(v.balls).map((over, i) => {
    const scored = over.reduce((n, b) => n + b.runs, 0);
    const out = over.filter((b) => b.wicket).length;
    return { n: i + 1, over, scored, out, total: `${(runs += scored)}/${(wickets += out)}`, now: !s.done && over.filter(isLegal).length < 6 };
  }).reverse();

  const other = v.innings === 1 ? 2 : 1;
  const title = (name: string, note?: string) => (
    <header className="title">
      <h2>{name}{note && <span className="max-lg:hidden"> {note}</span>}</h2>
      {current.innings === 2 && <Button variant="secondary" onClick={() => setPicked(other)}>{w.innings(other)}</Button>}
    </header>
  );
  return (
    <>
        <Segments label={w.scorecard} value={part} onChange={setPart} items={[["overs", w.balls], ["batting", w.batting], ["bowling", w.bowling]]} />
        
      <section className="panel" key={`${part}${v.innings}`}>
        {part === "overs" && (
          <>
            {title(v.batting.name, w.wMeans)}
            {overs.length === 0 ? <p className="mt-3">{w.noBalls}</p> : (
              <Pages>
                <ol className="overs-list" reversed>
                  {overs.map(({ n, over, scored, out, total, now }) => (
                    <li key={n} data-row>
                      <p className="over-name">{w.over(n)}{now && <span> {w.now}</span>}</p>
                      <OverBalls balls={over} />
                      <p className="over-sum">{out ? w.sum(scored, out) : w.runsOnly(scored)}</p>
                      <p className="over-total num"><span>{w.score}</span> <b>{total}</b></p>
                    </li>
                  ))}
                </ol>
              </Pages>
            )}
          </>
        )}
        {part === "batting" && (
          <>
            {title(v.batting.name)}
            <Pages>
              <table>
                <thead><tr><th>{w.batter}</th><th className="!text-left"><span className="sr-only">Status</span></th><th>{w.tRuns}</th><th>{w.tBalls}</th><th>{w.fours}</th><th>{w.sixes}</th><th>{w.per100}</th></tr></thead>
                <tbody>
                  {s.batters.map((b) => (
                    <tr key={b.name} data-row className={b.out ? "" : "in"}>
                      <td className="font-semibold">{b.name}</td>
                      <td className="!text-left text-quiet">{b.out ? <>{w.out}<span className="hidden sm:inline">, {b.out === "LBW" ? "leg before wicket" : b.out.toLowerCase()}</span></> : b === s.striker && !s.done ? w.facing : w.notOut}</td>
                      <td className="font-semibold">{b.runs}</td><td>{b.balls}</td><td>{b.fours}</td><td>{b.sixes}</td>
                      <td>{b.balls ? Math.round((b.runs * 100) / b.balls) : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="num pt-2 text-sm text-quiet">{w.extras(extras)}</p>
            </Pages>
          </>
        )}
        {part === "bowling" && (
          <>
            {title(v.bowling.name)}
            <Pages>
              <table>
                <thead><tr><th>{w.bowler}</th><th>{w.balls}</th><th>{w.given}</th><th>{w.outs}</th><th>{w.perOver}</th></tr></thead>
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
