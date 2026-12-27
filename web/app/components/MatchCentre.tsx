import { ballLabel, momentOf, oversText, runRate } from "@/lib/cricket";
import { useMoment, type State, type View } from "@/lib/live";
import { useWords } from "@/lib/words";
import { Ask, Chat, Predict, Standings, usePick, type Asked } from "./Fans";
import { Takeover } from "./Game";
import { goTo } from "./Menu";
import { OverStrip } from "./cricket";
import { Scorecard } from "./Scorecard";

type Props = {
  m: State;
  v: View;
  view: string;
  signIn: () => void;
  asked: Asked[];
  setAsked: React.Dispatch<React.SetStateAction<Asked[]>>;
  wickets: () => void;
  missed: React.ReactNode;
  reactions: React.ReactNode;
  moment: React.ReactNode;
};

function Broadcast({ m, v }: Pick<Props, "m" | "v">) {
  const w = useWords();
  const s = v.summary;
  const event = useMoment();
  const status = m.link !== "live" ? w[m.link] : m.running ? w.live : w.paused;
  const ready = v.balls.length > 0;
  const headline = !ready ? w.connecting : s.done ? (v.innings === 1 ? w.target(s.runs + 1) : v.standing.text)
    : s.need === undefined ? w.first : w.need(s.need, s.ballsLeft);
  return (
    <section className="broadcast">
      <div className="ground">
        {event && <Takeover key={event.id} kind={event.kind}>
          <p>{v.balls.at(-1)?.striker} · {s.runs}/{s.wickets}</p>
        </Takeover>}
        <div className="fixture"><strong role="status">{status}</strong> T20 · Vaigai Ground · Demo</div>
        <h1>{v.batting.name} <span>vs {v.bowling.name}</span></h1>
        <div className="total-line num" aria-live="polite" aria-atomic="true">
          <b>{ready ? s.runs + "/" + s.wickets : "–"}</b>
          <span>{oversText(s.legal)} overs</span>
        </div>
        <p>{headline}</p>
        <div className="metrics num">
          <span>CRR <b>{s.legal ? runRate(s.runs, s.legal).toFixed(2) : "–"}</b></span>
          {v.target && <span>Target <b>{v.target}</b></span>}
          {!!s.need && s.ballsLeft > 0 && <span>RRR <b>{runRate(s.need, s.ballsLeft).toFixed(2)}</b></span>}
        </div>
      </div>
      <div className="current-over"><b>{w.thisOver}</b><OverStrip balls={s.thisOver} fresh={m.event ? v.balls.at(-1)?.seq : undefined} /></div>
      {ready && !s.done && <div className="crease num">
        {[s.striker, s.nonStriker].map((b,i) => <span key={b.name}>{b.name}{!i && "*"} <b>{b.runs} ({b.balls})</b></span>)}
        {s.bowler && <span>{s.bowler.name} <b>{s.bowler.wickets}/{s.bowler.runs}</b></span>}
      </div>}
    </section>
  );
}

export function MatchCentre({ m, v, view, signIn, asked, setAsked, wickets, missed, reactions, moment }: Props) {
  const p = usePick(signIn);
  const w = useWords();
  const tabs = [["live", "Commentary"], ["scorecard", w.scorecard], ["chat", w.chat], ["ask", "Ask the match"]];
  return (
    <div className="centre">
      <div className="coverage">
        <Broadcast m={m} v={v} />
        {missed}
        <section className="coverage-body">
          <nav aria-label="Match views" className="match-tabs">
            {tabs.map(([id,label]) => <button key={id} aria-current={view === id ? "page" : undefined} onClick={() => goTo(id)}>{label}</button>)}
          </nav>
          {view === "live" ? <>
            <div className="feed-tools">
              <span>{m.watching} watching</span>
              <button onClick={wickets}>Wickets</button>
              <button onClick={() => goTo("moment")}>Highlights</button>
            </div>
            {!v.balls.length && <p role="status">{w.connecting}</p>}
            <ol className="deliveries" aria-label="Ball by ball">
              {v.balls.slice().reverse().map(b => (
                <li key={b.seq}>
                  <time className="num">{b.over - 1}.{b.ball}</time>
                  <b className={"slot " + (momentOf(b) ?? "")}>{ballLabel(b)[0]}</b>
                  <div><b>{b.bowler} to {b.striker}</b>
                    <p>{b.commentary ?? ballLabel(b)[1]} {b.commentaryBy === "ai" && <small>AI</small>}</p>
                  </div>
                </li>
              ))}
            </ol>
          </> : <div className="detail">
            {view === "chat" ? <>{reactions}<Chat signIn={signIn} /></>
              : view === "ask" ? <Ask asked={asked} setAsked={setAsked} />
              : view === "scorecard" ? <Scorecard /> : moment}
          </div>}
        </section>
      </div>
      <aside className="competition">
        <div className="forecast">
          <Predict p={p} />
          <button className="cta navy" disabled={!p.open || !!p.pick || !p.choice || p.busy || m.link !== "live"} onClick={() => void p.submit()}>
            {p.pick ? "Prediction locked" : p.busy ? "Submitting…" : "Submit prediction"}
          </button>
        </div>
        <section className="rankings"><h2>Leaderboard</h2><Standings /></section>
      </aside>
    </div>
  );
}
