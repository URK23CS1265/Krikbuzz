import { ballLabel, byOver, isLegal, momentOf, numbered, oversText, runRate, share, type Ball, type Summary } from "@/lib/cricket";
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

/** PC only: every ball of the innings, one column per over. */
export function InningsWall({ balls, fresh, overs = 20 }: { balls: Ball[]; fresh?: number; overs?: number }) {
  const done = byOver(balls);
  const no = new Map(numbered(balls).map((x) => [x.ball.seq, x.no]));
  return (
    <ol className="wall">
      {Array.from({ length: overs }, (_, i) => {
        const over = done[i] ?? [];
        const runs = over.reduce((n, b) => n + b.runs, 0);
        const wickets = over.filter((b) => b.wicket).length;
        const left = Math.max(6 - over.filter(isLegal).length, 0);
        return (
          <li key={i} className={over.length ? "" : "ahead"}>
            <span className="sr-only">{over.length ? `Over ${i + 1}: ${runs} runs, ${wickets} ${wickets === 1 ? "wicket" : "wickets"}` : `Over ${i + 1}: not bowled`}</span>
            <span aria-hidden className="over-no">{i + 1}</span>
            {over.map((b) => (
              <span key={b.seq} aria-hidden title={`${no.get(b.seq)} ${ballLabel(b)[1]}, bowled by ${b.bowler}`} className={`slot ${tileKind(b)} ${b.seq === fresh ? "new" : ""}`}>{ballLabel(b)[0]}</span>
            ))}
            {Array.from({ length: left }, (_, k) => <span key={k} aria-hidden className="slot empty" />)}
            <span aria-hidden className="over-runs">{over.length ? runs : ""}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function BattingCard({ s, balls, order }: { s: Summary; balls: Ball[]; order: string[] }) {
  const extras = balls.filter((b) => b.extra).reduce((n, b) => n + b.runs, 0);
  const waiting = order.slice(s.batters.length);
  return (
    <>
      <h2>Batting</h2>
      <table className="mt-2">
        <thead><tr><th>Batter</th><th className="!text-left">How out</th><th>Runs</th><th>Balls</th><th>Per 100 balls</th></tr></thead>
        <tbody>
          {s.batters.map((b) => (
            <tr key={b.name} className={b.out ? "" : "in"}>
              <td className="font-semibold">{b.name}</td>
              <td className="!text-left">{b.out ?? (b === s.striker ? "On strike" : "Not out")}</td>
              <td className="font-bold">{b.runs}</td>
              <td>{b.balls}</td>
              <td>{b.balls ? Math.round((b.runs * 100) / b.balls) : "0"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="num mt-2 text-sm text-quiet">Extras {extras}.{waiting.length > 0 && ` Still to bat: ${waiting.join(", ")}.`}</p>
    </>
  );
}

export function BowlingCard({ s }: { s: Summary }) {
  return (
    <>
      <h2>Bowling</h2>
      <table className="mt-2">
        <thead><tr><th>Bowler</th><th>Overs</th><th>Runs</th><th>Wickets</th><th>Runs per over</th></tr></thead>
        <tbody>
          {s.bowlers.map((b) => (
            <tr key={b.name} className={b === s.bowler ? "in" : ""}>
              <td className="font-semibold">{b.name}</td>
              <td>{oversText(b.legal)}</td>
              <td>{b.runs}</td>
              <td className="font-bold">{b.wickets}</td>
              <td>{runRate(b.runs, b.legal).toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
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
