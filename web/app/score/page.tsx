"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { Modal } from "@openuidev/react-ui/Modal";
import { ballLabel, chase, DISMISSALS, eligibleBowlers, isLegal, numbered, oversText, summarize, type Ball, type Extra } from "@/lib/cricket";
import { publish, resetLive, useLive, withBall, type Live } from "@/lib/local";
import { bowlerNames, home, target } from "@/lib/match";
import { OverStrip } from "../components/cricket";
import { Daylight } from "../providers";

type Dialog = "wicket" | "undo" | "correct" | "batter" | "bowler" | "end" | "reset" | "more";
const TITLES: Record<Dialog, string> = {
  wicket: "How was the batter out?",
  undo: "Undo the last ball?",
  correct: "Correct a ball in this over",
  batter: "Who bats next?",
  bowler: "Who is bowling?",
  end: "End this innings?",
  reset: "Go back to the sample match?",
  more: "More",
};

export default function Scorer() {
  const shared = useLive();
  // While offline, balls wait here and other screens keep the last sent score.
  // shortcut: this queue is lost on reload; the real scorer must store it on the phone.
  const [draft, setDraft] = useState<Live>();
  const m = draft ?? shared;
  const { balls, order, bowler, paused, ended } = m;
  const [dialog, setDialog] = useState<Dialog>();
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [note, setNote] = useState("Ready to score.");
  const [keys, setKeys] = useState(false);
  const lastTap = useRef(0);
  const save = (next: Live) => (online ? publish(next) : setDraft(next));

  const s = summarize(balls, order, target);
  const nextUp = order.slice(s.batters.length);
  const standing = chase(s, home.name, ended);
  const canBowl = eligibleBowlers(balls, bowlerNames);
  const finished = ended || s.done;
  const needBowler = !finished && !canBowl.includes(bowler);
  const locked = paused || finished || needBowler;

  const add = (runs: number, extra?: Extra, wicket?: Ball["wicket"]) => {
    // Duplicate-tap guard: two taps within 600ms count once.
    const now = Date.now();
    if (now - lastTap.current < 600) return;
    lastTap.current = now;
    const next = withBall(m, { runs, extra, wicket });
    const ball = next.balls[next.balls.length - 1];
    save(next);
    if (!online) setPending(pending + 1);
    setNote(`Saved: ${ballLabel(ball).join(" ")}`);
    const after = summarize(next.balls, order, target);
    // End of an over: ask for the next bowler straight away.
    setDialog(isLegal(ball) && after.legal % 6 === 0 && !after.done ? "bowler" : undefined);
  };

  // One list for the buttons and the keyboard, so they can't drift apart.
  const pad: [label: string, hint: string, act: () => void, cls: string][] = [
    ...[0, 1, 2, 3, 4, 5, 6].map((r): [string, string, () => void, string] => [String(r), String(r), () => add(r), r === 4 ? "four" : r === 6 ? "six" : r ? "run" : ""]),
    ["Wicket", "W", () => setDialog("wicket"), "out small"],
    ["Wide", "D", () => add(1, "wd"), "small"],
    ["No ball", "N", () => add(1, "nb"), "small"],
    ["Bye", "B", () => add(1, "b"), "small"],
    ["Leg bye", "L", () => add(1, "lb"), "small"],
  ];

  // Off until switched on, so stray typing can never score a ball.
  useEffect(() => {
    if (!keys) return;
    const press = (e: KeyboardEvent) => {
      if (dialog || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const hit = e.key.toUpperCase();
      if (hit === "U" && balls.length) return setDialog("undo");
      if (!locked) pad.find(([, hint]) => hint === hit)?.[2]();
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  });

  const undo = <Button variant="secondary" size="large" buttonType="destructive" disabled={!balls.length} onClick={() => setDialog("undo")}>Undo</Button>;
  const tools = (
    <>
          <Button variant="secondary" size="large" onClick={() => setDialog("correct")}>Correct</Button>
          <Button variant="secondary" size="large" disabled={!nextUp.length} onClick={() => setDialog("batter")}>Change batter</Button>
          <Button variant="secondary" size="large" onClick={() => setDialog("bowler")}>Change bowler</Button>
          <Button variant="secondary" size="large" onClick={() => { save({ ...m, paused: !paused }); setDialog(undefined); }}>{paused ? "Resume match" : "Pause match"}</Button>
          <Button variant="secondary" size="large" buttonType="destructive" onClick={() => { if (!ended) return setDialog("end"); save({ ...m, ended: false }); setDialog(undefined); }}>{ended ? "Reopen innings" : "End innings"}</Button>
          <Button variant="tertiary" size="large" disabled={!online} onClick={() => setDialog("reset")}>Reset sample</Button>
    </>
  );

  return (
    <Daylight>
    <main className="phone desk">
      <header className="at-head flex items-center justify-between">
        <p className={`state ${online ? "good" : "bad"}`} role="status">{online ? "Online" : `Offline, ${pending} waiting to send`}</p>
        <Button variant="tertiary" size="small" onClick={() => { if (draft) publish(draft); setDraft(undefined); if (!online && pending) setNote(`Sent ${pending} saved ball${pending > 1 ? "s" : ""}.`); setOnline(!online); setPending(0); }}>
          {online ? "Try offline mode" : "Reconnect"}
        </Button>
      </header>

      <section className="board at-board">
        <p>{home.name}, target {target}</p>
        <p className="condensed bigscore">{s.runs}/{s.wickets}</p>
        <p className="num">{oversText(s.legal)} overs. {!finished && `Need ${s.need} from ${s.ballsLeft}. `}</p>
        <p className={`tone tone-${standing.tone} mt-1`}>{standing.text}</p>
        <p className="num mt-2">
          {s.striker.name} {s.striker.runs} ({s.striker.balls}) on strike, {s.nonStriker.name} {s.nonStriker.runs} ({s.nonStriker.balls})
        </p>
        <p>Bowler: {bowler}</p>
        <div className="mt-2"><OverStrip balls={s.thisOver} /></div>
        {s.freeHit && <p className="mt-2 font-bold text-marigold">Free hit</p>}
      </section>

      <p role="status" className="at-note font-semibold">
        {finished ? "Innings complete." : paused ? "Match paused." : needBowler ? "Over complete. Choose the next bowler." : note}
      </p>

      <div className="at-pad grid grid-cols-4 gap-2">
        {pad.map(([label, hint, act, cls]) => (
          <button key={label} className={`key ${cls}`} disabled={locked} onClick={act} aria-keyshortcuts={keys ? hint : undefined}>
            {label}
            {keys && hint !== label && <kbd aria-hidden>{hint}</kbd>}
          </button>
        ))}
      </div>

      <div className="at-keys hidden lg:block">
        <Button variant={keys ? "primary" : "secondary"} aria-pressed={keys} onClick={() => setKeys(!keys)}>{keys ? "Keyboard scoring is on" : "Score with the keyboard"}</Button>
        {keys && <p className="mt-2 text-sm text-quiet">Press 0 to 6 for runs, or the letter on each key. U undoes the last ball.</p>}
      </div>

      <section className="panel at-log hidden lg:block">
        <h2>Ball by ball</h2>
        <ol className="mt-2">
          {numbered(balls).slice(-40).reverse().map(({ ball: b, no }) => (
            <li key={b.seq} className="num flex gap-3 border-t border-line py-1.5">
              <span className="w-10 text-quiet">{no}</span>
              <span className="flex-1 font-semibold">{ballLabel(b).join(" ")}</span>
              <span className="hidden text-quiet xl:inline">{b.bowler}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="at-tools mt-4 hidden grid-cols-2 gap-2 border-t border-line pt-4 lg:grid">
        {undo}
        {tools}
      </div>
      <div className="grid grid-cols-2 gap-2 lg:hidden">
        {undo}
        <Button variant="secondary" size="large" onClick={() => setDialog("more")}>More</Button>
      </div>

      <Modal title={dialog ? TITLES[dialog] : ""} open={!!dialog} onOpenChange={(open) => !open && setDialog(undefined)} size="sm">
        <div className="grid gap-2">
          {dialog === "more" && tools}
          {dialog === "wicket" && DISMISSALS.map((d) => (
            <Button key={d} variant="secondary" size="large" disabled={s.freeHit && d !== "Run out"} onClick={() => add(0, undefined, d)}>{d}</Button>
          ))}
          {dialog === "undo" && balls.length > 0 && (
            <>
              <p>This removes {ballLabel(balls[balls.length - 1]).join(" ")}.</p>
              <Button size="large" buttonType="destructive" onClick={() => { save({ ...m, balls: balls.slice(0, -1), bowler: balls[balls.length - 1].bowler }); setPending(Math.max(pending - 1, 0)); setNote("Last ball removed."); setDialog(undefined); }}>Undo ball</Button>
            </>
          )}
          {/* shortcut: overwrites the ball; the real engine must keep the original and a version. */}
          {dialog === "correct" && s.thisOver.map((b) => (
            <div key={b.seq} className="flex items-center gap-1">
              <span className="w-24 font-semibold">{ballLabel(b).join(" ")}</span>
              {!b.wicket && !b.extra && [0, 1, 2, 4, 6].map((r) => (
                <Button key={r} variant="secondary" size="small" aria-label={`Change to ${r} runs`} onClick={() => {
                  save({ ...m, balls: balls.map((x) => (x.seq === b.seq ? { ...x, runs: r } : x)) });
                  setNote("Ball corrected. Every number has been recalculated.");
                  setDialog(undefined);
                }}>{r}</Button>
              ))}
            </div>
          ))}
          {dialog === "batter" && nextUp.map((name) => (
            <Button key={name} variant="secondary" size="large" onClick={() => {
              const rest = [name, ...nextUp.filter((n) => n !== name)];
              save({ ...m, order: [...order.slice(0, s.batters.length), ...rest] });
              setNote(`${name} bats next.`);
              setDialog(undefined);
            }}>{name}</Button>
          ))}
          {dialog === "bowler" && canBowl.map((name) => (
            <Button key={name} variant={name === bowler ? "primary" : "secondary"} size="large" onClick={() => { save({ ...m, bowler: name }); setDialog(undefined); }}>{name}</Button>
          ))}
          {dialog === "reset" && (
            <>
              <p>This removes every ball you scored on this device.</p>
              <Button size="large" buttonType="destructive" onClick={() => { resetLive(); setNote("Sample match restored."); setDialog(undefined); }}>Reset sample</Button>
            </>
          )}
          {dialog === "end" && (
            <Button size="large" buttonType="destructive" onClick={() => { save({ ...m, ended: true }); setDialog(undefined); }}>End innings at {s.runs}/{s.wickets}</Button>
          )}
        </div>
      </Modal>
    </main>
    </Daylight>
  );
}
