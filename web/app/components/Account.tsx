"use client";
import { useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { Input } from "@openuidev/react-ui/Input";
import { Modal } from "@openuidev/react-ui/Modal";
import { useLive } from "@/lib/live";
import { teams, type TeamCode } from "@/lib/match";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { api, setSession, useSession, type User } from "@/lib/session";
import { LANGS, useWords } from "@/lib/words";
import { Segments } from "./Pages";

export type Dialog = "account" | "settings" | undefined;
const TEAMS = Object.values(teams).map((t) => [t.code as TeamCode, t.name] as const);

function SignIn({ done }: { done: () => void }) {
  const w = useWords();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      setSession(await api<{ token: string; user: User }>("POST", `/auth/${mode}`, Object.fromEntries(f)));
      done();
    } catch (x) {
      setError((x as Error).message);
    }
    setBusy(false);
  };
  const field = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label className="grid gap-1">{label}<Input name={name} required {...props} size="large" /></label>
  );
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <Segments label="Sign in or create an account" value={mode} onChange={(m) => { setMode(m); setError(""); }} items={[["login", w.signIn], ["signup", w.create]]} />
      {mode === "signup" && field("name", "Name shown to other fans", { autoComplete: "nickname", maxLength: 40 })}
      {field("email", "Email", { type: "email", autoComplete: "email" })}
      {field("password", mode === "signup" ? "Password, at least 8 characters" : "Password", { type: "password", autoComplete: mode === "signup" ? "new-password" : "current-password", minLength: mode === "signup" ? 8 : 1 })}
      {error && <p role="alert" className="notice bad">{error}</p>}
      <Button type="submit" size="large" disabled={busy}>{mode === "signup" ? w.create : w.signIn}</Button>
    </form>
  );
}

function Choices() {
  const w = useWords();
  const p = usePrefs();
  return (
    <>
      <div><h3>{w.language}</h3><Segments label={w.language} value={p.lang} onChange={(lang) => setPrefs({ lang })} items={LANGS} /></div>
      <div><h3>{w.myTeam}</h3><Segments label={w.myTeam} value={p.team} onChange={(team) => setPrefs({ team })} items={TEAMS} /></div>
    </>
  );
}

function Admin() {
  const { running } = useLive();
  const [error, setError] = useState("");
  return (
    <div>
      <h3>Match admin</h3>
      <Button variant="secondary" onClick={() => api("POST", "/matches/demo/simulate", { action: running ? "stop" : "start" }).then(() => setError(""), (e) => setError(e.message))}>
        {running ? "Pause the match for everyone" : "Start the match"}
      </Button>
      {error && <p role="alert" className="notice bad">{error}</p>}
    </div>
  );
}

export function Dialogs({ open, setOpen }: { open: Dialog; setOpen: (d: Dialog) => void }) {
  const w = useWords();
  const p = usePrefs();
  const session = useSession();
  return (
    <>
      <Modal title={w.signIn} size="sm" open={open === "account"} onOpenChange={(o) => !o && setOpen(undefined)}><SignIn done={() => setOpen(undefined)} /></Modal>
      <Modal title={w.settings} size="sm" open={open === "settings"} onOpenChange={(o) => !o && setOpen(undefined)}>
        <div className="settings">
          <Choices />
          <div><h3>{w.motion}</h3><Segments label={w.motion} value={p.still ? "off" : "on"} onChange={(v) => setPrefs({ still: v === "off" })} items={[["on", w.on], ["off", w.off]]} /></div>
          {session?.user.role === "admin" && <Admin />}
          {session ? (
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 truncate">{session.user.name}</p>
              <Button variant="secondary" onClick={() => void api("POST", "/auth/logout").catch(() => {}).then(() => setSession(undefined))}>{w.signOut}</Button>
            </div>
          ) : <Button size="large" onClick={() => setOpen("account")}>{w.signIn}</Button>}
        </div>
      </Modal>
    </>
  );
}

/** The first visit: choose a language and a team, then watch. An account is only needed to predict and chat. */
export function Welcome({ signIn }: { signIn: () => void }) {
  const w = useWords();
  return (
    <section className="welcome glass" aria-label="Welcome">
      <h1>Krikbuzz Live</h1>
      <p>{TEAMS[0][1]} v {TEAMS[1][1]}. Every ball appears by itself, so there is nothing to refresh.</p>
      <Choices />
      <div className="grid gap-2">
        <Button size="large" onClick={() => setPrefs({ welcomed: true })}>{w.watch}</Button>
        <Button size="large" variant="tertiary" onClick={() => { setPrefs({ welcomed: true }); signIn(); }}>{w.signIn}</Button>
      </div>
      <p className="text-sm text-quiet">You only need an account to predict and chat. This is a simulated match with made-up teams and players.</p>
    </section>
  );
}
