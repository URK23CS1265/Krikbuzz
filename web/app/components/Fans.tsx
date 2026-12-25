"use client";
import { useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { Input } from "@openuidev/react-ui/Input";
import { loadMine, openOver, useLive } from "@/lib/live";
import { api, useSession } from "@/lib/session";
import { ENGLISH, useWords } from "@/lib/words";
import { Pages, Segments } from "./Pages";

type Props = { signIn: () => void };
const BUCKETS = ["0-5", "6-10", "11+"] as const;
type W = ReturnType<typeof useWords>;
export const bucketText = (w: W, b: string) => (b === "0-5" ? w.to(0, 5) : b === "6-10" ? w.to(6, 10) : w.more);

export function Predict({ signIn }: Props) {
  const w = useWords();
  const me = useSession()?.user;
  const { balls, mine, leaders, moved, link } = useLive();
  const [part, setPart] = useState<"pick" | "leaders">("pick");
  const [error, setError] = useState("");
  const [sending, setSending] = useState<string>();
  const open = balls.length ? openOver(balls) : undefined;
  const pick = open && mine.find((p) => p.run === open.run && p.innings === open.innings && p.over === open.over);
  const you = leaders.find((l) => l.id === me?.id);

  const choose = async (bucket: string) => {
    if (!me) return signIn();
    setSending(bucket);
    setError("");
    await api("POST", "/matches/demo/predictions", { innings: open!.innings, over: open!.over, bucket }).catch((e) => setError(e.message));
    await loadMine();
    setSending(undefined);
  };

  return (
    <>
      <Segments className="lg:hidden" label={w.predict} value={part} onChange={setPart} items={[["pick", w.predict], ["leaders", w.leaders]]} />
      <div className="cards">
        <section className={`panel ${part === "pick" ? "" : "max-lg:hidden"}`}>
          {open ? (
            <>
              <h2 className="question">{w.howMany(open.over)}</h2>
              <div className="buckets">
                {BUCKETS.map((b) => (
                  <button key={b} aria-pressed={(pick?.bucket ?? sending) === b} disabled={!!pick || !!sending || link !== "live"} onClick={() => void choose(b)}>
                    <b>{bucketText(w, b)}</b>
                    <span>{pick?.bucket === b ? w.locked : w.runs}</span>
                  </button>
                ))}
              </div>
              <p className="hint mt-3 text-sm text-quiet">{pick ? w.points : w.rule}</p>
            </>
          ) : <p className="question">{balls.length ? w.noOpen : w.connecting}</p>}
          {error && <p role="alert" className="notice bad">{error}</p>}
          <h2 className="mt-4">{w.picks}</h2>
          {!me ? <Button className="mt-2 self-start" variant="secondary" onClick={signIn}>{w.signIn}</Button> : mine.length === 0 ? <p className="text-quiet">{w.noPicks}</p> : (
            <Pages>
              <ul>
                {mine.map((p) => (
                  <li key={`${p.run}-${p.innings}-${p.over}`} data-row className="row">
                    <span>{w.over(p.over)}: {bucketText(w, p.bucket)}</span>
                    {p.points === null ? <span className="text-quiet">{w.waiting}</span> : (
                      <span className="num"><span className="text-quiet">{w.runsOnly(p.actual ?? 0)}</span> <b className={`tone ${p.points === 10 ? "tone-good" : p.points === 3 ? "tone-warn" : "tone-none"}`}>+{p.points}</b></span>
                    )}
                  </li>
                ))}
              </ul>
            </Pages>
          )}
        </section>

        <section className={`panel ${part === "leaders" ? "" : "max-lg:hidden"}`}>
          <h2>{w.leaders}</h2>
          {you && <p className="num notice">{w.place(you.rank, leaders.length, you.points)}</p>}
          {leaders.length === 0 ? <p className="text-quiet">{w.noLeaders}</p> : (
            <Pages>
              <table>
                <thead><tr><th><span className="sr-only">Place</span></th><th className="!text-left">{w.fan}</th><th>{w.right}</th><th>{w.pts}</th></tr></thead>
                <tbody>
                  {leaders.map((l) => {
                    const up = moved[l.id] ?? 0;
                    return (
                      <tr key={l.id} data-row className={l.id === me?.id ? "in" : ""}>
                        <td>{l.rank}{up !== 0 && <span className={up > 0 ? "up" : "down"}><span className="sr-only">{up > 0 ? "up" : "down"} </span>{Math.abs(up)}</span>}</td>
                        <td className="name">{l.id === me?.id ? w.you : l.name}</td><td>{l.exact} / {l.attempts}</td><td className="font-semibold">{l.points}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Pages>
          )}
        </section>
      </div>
    </>
  );
}

const time = (at: string) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export function Chat({ signIn }: Props) {
  const w = useWords();
  const me = useSession()?.user;
  const { chat, link } = useLive();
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
      {chat.length === 0 ? <p className="flex-1 text-quiet">{w.noChat}</p> : (
        <Pages end>
          <ol className="chat" aria-live="polite">
            {chat.map((m, i) => {
              const follows = chat[i - 1]?.userId === m.userId && Date.parse(m.at) - Date.parse(chat[i - 1].at) < 120_000;
              return (
                <li key={m.id} data-row className={m.userId === me?.id ? "mine" : ""}>
                  {!follows && <p><b>{m.userId === me?.id ? w.you : m.name}</b> <time dateTime={m.at}>{time(m.at)}</time></p>}
                  <span>{m.text}</span>
                </li>
              );
            })}
          </ol>
        </Pages>
      )}
      {error && <p role="alert" className="notice bad">{error}</p>}
      {me ? (
        <form className="say" onSubmit={send}>
          <Input value={draft} onChange={(e) => { setDraft(e.target.value); setError(""); }} maxLength={300} aria-label={w.say} placeholder={w.say} size="large" />
          <Button type="submit" size="large" disabled={busy || link !== "live"}>{w.send}</Button>
        </form>
      ) : <Button size="large" onClick={signIn}>{w.signIn}</Button>}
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
