"use client";
import { useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { Input } from "@openuidev/react-ui/Input";
import { loadMine, openOver, read, useLive } from "@/lib/live";
import { api, useSession } from "@/lib/session";
import { ENGLISH, useWords } from "@/lib/words";
import { Pages, Segments } from "./Pages";

type Props = { signIn: () => void };
const BUCKETS = ["0-5", "6-10", "11+"] as const;
type W = ReturnType<typeof useWords>;
export const bucketText = (w: W, b: string) => (b === "0-5" ? w.to(0, 5) : b === "6-10" ? w.to(6, 10) : w.more);

/** The next over: choose, then submit. The server takes one pick per over. */
export function usePick(signIn: () => void) {
  const me = useSession()?.user;
  const { balls, mine } = useLive();
  const [picked, setPicked] = useState<{ for: string; bucket: string }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const open = balls.length ? openOver(balls) : undefined;
  const pick = open && mine.find((p) => p.run === open.run && p.innings === open.innings && p.over === open.over);
  // A range chosen for one over must not stay selected for the next.
  const key = open ? `${open.run}-${open.innings}-${open.over}` : "";
  const choice = picked?.for === key ? picked.bucket : undefined;
  const setChoice = (bucket: string) => setPicked({ for: key, bucket });
  const submit = async () => {
    if (!me) return signIn();
    setBusy(true);
    setError("");
    await api("POST", "/matches/demo/predictions", { innings: open!.innings, over: open!.over, bucket: choice }).then(() => setPicked(undefined), (e) => setError(e.message));
    await loadMine();
    setBusy(false);
  };
  return { open, pick, choice: pick?.bucket ?? choice, setChoice, submit, busy, error };
}

export function Predict({ p }: { p: ReturnType<typeof usePick> }) {
  const w = useWords();
  const { balls, link } = useLive();
  return (
    <section className="card predict">
      <p className="label">Predict, next over</p>
      {p.open ? (
        <>
          <h2 className="question">{w.howMany(p.open.over)}</h2>
          <div className="buckets">
            {BUCKETS.map((b, i) => (
              <button key={b} type="button" aria-pressed={p.choice === b} disabled={!!p.pick || p.busy || link !== "live"} onClick={() => p.setChoice(b)}>
                <b>{bucketText(w, b)}</b>
                <span>{["Tight", "Typical", "Big over"][i]}</span>
              </button>
            ))}
          </div>
          <p className="hint">{p.pick ? `${w.locked}. ${w.points}` : w.rule}</p>
        </>
      ) : <p className="question">{balls.length ? w.noOpen : w.connecting}</p>}
      {p.error && <p role="alert" className="notice bad">{p.error}</p>}
    </section>
  );
}

/** Who is ahead, and how your own picks went. */
export function Standings() {
  const w = useWords();
  const me = useSession()?.user;
  const { mine, leaders } = useLive();
  const [part, setPart] = useState<"leaders" | "picks">("leaders");
  return (
    <div className="standings">
      <Segments label={w.predict} value={part} onChange={setPart} items={[["leaders", w.leaders], ["picks", w.picks]]} />
      {part === "leaders" ? (leaders.length === 0 ? <p>Nobody has scored points yet. Be the first.</p> : (
        <Pages key="l">
          <ul>{leaders.map((l) => <li key={l.id} data-row className="row"><span>{l.rank}. {l.id === me?.id ? w.you : l.name}</span><b className="num">{l.points}</b></li>)}</ul>
        </Pages>
      )) : mine.length === 0 ? <p>{w.noPicks}</p> : (
        <Pages key="p">
          <ul>
            {mine.map((p) => (
              <li key={`${p.run}-${p.innings}-${p.over}`} data-row className="row">
                <span>{w.over(p.over)}: {bucketText(w, p.bucket)}</span>
                {p.points === null ? <span>{w.waiting}</span> : <span className="num">{w.runsOnly(p.actual ?? 0)} <b className={`tone ${p.points === 10 ? "tone-good" : p.points === 3 ? "tone-warn" : "tone-none"}`}>+{p.points}</b></span>}
              </li>
            ))}
          </ul>
        </Pages>
      )}
    </div>
  );
}

const time = (at: string) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export function Chat({ signIn }: Props) {
  const w = useWords();
  const me = useSession()?.user;
  const { chat, link, balls } = useLive();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setBusy(true);
    setError("");
    await api("POST", "/matches/demo/chat", { text: draft }).then(() => setDraft(""), (x) => setError(x.message)); // a blocked message stays so it can be reworded
    setBusy(false);
  };
  return (
    <section className="panel fill">
      <h2>{w.chat}</h2>
      {chat.length === 0 && balls.length === 0 ? <p className="flex-1 text-quiet">{w.noChat}</p> : (
        <Pages end>
          <ol className="chat" aria-live="polite">
            {[
              ...read(balls).balls.slice(-30).map((b) => ({ at: b.at, ball: b, msg: undefined })),
              ...chat.map((msg) => ({ at: msg.at, ball: undefined, msg })),
            ].sort((a, b) => a.at.localeCompare(b.at)).map(({ ball: b, msg: m }) => b ? (
              <li key={`ball-${b.seq}`} data-row className="call">
                <i className={`num ${b.wicket ? "out" : b.runs === 4 || b.runs === 6 ? "big" : ""}`} aria-hidden>{b.wicket ? "W" : b.runs}</i>
                <p><b>Commentary{b.commentaryBy === "ai" && <small> AI</small>}</b> <time className="num">{b.over - 1}.{b.ball}</time></p>
                <span>{b.commentary ?? `${b.striker}, ${b.runs} off ${b.bowler}.`}</span>
              </li>
            ) : (
              <li key={m!.id} data-row className={m!.userId === me?.id ? "mine" : ""}>
                <p><b>{m!.userId === me?.id ? w.you : m!.name}</b> <time dateTime={m!.at}>{time(m!.at)}</time></p>
                <span>{m!.text}</span>
              </li>
            ))}
          </ol>
        </Pages>
      )}
      {error && <p role="alert" className="notice bad">{error}</p>}
      {me ? (
        <form className="say" onSubmit={send}>
          <Input value={draft} onChange={(e) => { setDraft(e.target.value); setError(""); }} maxLength={300} aria-label={w.say} placeholder={w.say} size="large" />
          <Button type="submit" size="large" disabled={busy || link !== "live"}>{w.send}</Button>
        </form>
      ) : <button type="button" className="composer" onClick={signIn}><span>{w.say}</span><b>{w.signIn}</b></button>}
    </section>
  );
}

export type Asked = { q: string; a?: string; failed?: boolean };

export function Ask({ asked, setAsked }: { asked: Asked[]; setAsked: React.Dispatch<React.SetStateAction<Asked[]>> }) {
  const w = useWords();
  const [draft, setDraft] = useState("");
  const waiting = asked.at(-1) && asked.at(-1)!.a === undefined;
  /** `sent` is the English form of a translated suggestion, which the server understands even without AI. */
  const ask = async (q: string, sent = q) => {
    if (!q.trim() || waiting) return;
    setDraft("");
    setAsked((all) => [...all, { q }].slice(-20));
    const done = await api<{ answer: string }>("POST", "/matches/demo/ask", { question: sent }).then((r) => ({ q, a: r.answer }), (e) => ({ q, a: e.message as string, failed: true }));
    setAsked((all) => [...all.slice(0, -1), done]);
  };
  return (
    <section className="panel fill">
      <h2>{w.askHint}</h2>
      <p className="text-sm text-quiet">{w.askNote}</p>
      {asked.length === 0 ? <div className="flex-1" /> : (
        <Pages end>
          <ol className="chat" aria-live="polite">
            {asked.map(({ q, a, failed }, i) => (
              <li key={i} data-row className="qa">
                <p><b>{q}</b></p>
                <span className={failed ? "notice bad" : ""}>{a ?? "Looking through the balls…"}</span>
              </li>
            ))}
          </ol>
        </Pages>
      )}
      <div className="suggested">{w.q.map((q, i) => <button key={q} disabled={waiting} onClick={() => void ask(q, ENGLISH.q[i])}>{q}</button>)}</div>
      <form className="say" onSubmit={(e) => { e.preventDefault(); void ask(draft); }}>
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={300} aria-label={w.askHint} placeholder={w.askHint} size="large" />
        <Button type="submit" size="large" disabled={waiting}>{w.askBtn}</Button>
      </form>
    </section>
  );
}
