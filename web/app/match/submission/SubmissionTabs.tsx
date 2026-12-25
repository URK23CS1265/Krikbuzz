"use client";
import { useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { Input } from "@openuidev/react-ui/Input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@openuidev/react-ui/Tabs";
import { summarize } from "@/lib/cricket";
import { useLive } from "@/lib/live";
import { target } from "@/lib/match";

const BUCKETS = ["0–5 runs", "6–10 runs", "11 or more"];
const LEADERS = [["Meena", 46, "4 of 9"], ["You", 33, "3 of 9"], ["Farook", 30, "3 of 8"]] as const;

export function SubmissionTabs() {
  const [picked, setPicked] = useState<{ over: number; bucket: string }>();
  const [chat, setChat] = useState(["What a yorker from Gopi!", "12 balls, 42 to get. Game on."]);
  const [draft, setDraft] = useState("");
  const [answer, setAnswer] = useState<string>();
  const m = useLive();
  const now = summarize(m.balls, m.order, target);
  const nextOver = Math.ceil(now.legal / 6) + 1;
  const closed = now.done || m.ended || nextOver > 20;
  const pick = picked?.over === nextOver ? picked.bucket : undefined;
  const top = [...now.batters].sort((a, b) => b.runs - a.runs)[0];

  return (
    <Tabs defaultValue="predict">
      <TabsList>
        <TabsTrigger value="predict" text="Predict" />
        <TabsTrigger value="leaders" text="Leaders" />
        <TabsTrigger value="chat" text="Chat" />
        <TabsTrigger value="ask" text="Ask" />
      </TabsList>

      <TabsContent value="predict">
        <h2>{closed ? "No more overs to predict" : `Runs in over ${nextOver}?`}</h2>
        <p className="text-quiet text-sm">Locks at the first ball. One pick per over.</p>
        <div className="mt-2 grid gap-2">
          {BUCKETS.map((b) => (
            <Button key={b} size="large" disabled={closed} variant={pick === b ? "primary" : "secondary"} aria-pressed={pick === b} onClick={() => setPicked({ over: nextOver, bucket: b })}>{b}</Button>
          ))}
        </div>
        <p className="mt-2 text-sm" role="status">{pick ? `Saved: ${pick}. You can change it until the first ball.` : "Correct scores 10, one band away scores 3."}</p>
      </TabsContent>

      <TabsContent value="leaders">
        <table>
          <thead><tr><th>Fan</th><th>Points</th><th>Exact picks</th></tr></thead>
          <tbody>{LEADERS.map(([n, p, a]) => <tr key={n} className={n === "You" ? "font-bold" : ""}><td>{n}</td><td>{p}</td><td>{a}</td></tr>)}</tbody>
        </table>
      </TabsContent>

      <TabsContent value="chat">
        <ul className="grid gap-1">{chat.slice(-6).map((m, i) => <li key={i} className="border-b border-line py-1 break-words">{m}</li>)}</ul>
        <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) setChat([...chat, draft.trim()]); setDraft(""); }}>
          <Input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={200} aria-label="Message" placeholder="Say something about the match" className="flex-1" />
          <Button type="submit">Send</Button>
        </form>
        <p className="mt-1 text-sm text-quiet">5 messages every 10 seconds. Messages are checked before they appear.</p>
      </TabsContent>

      <TabsContent value="ask">
        <p className="text-sm text-quiet">Answers come only from the stored balls of this match.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setAnswer(`${top.name} has top-scored for the chase with ${top.runs} from ${top.balls} balls.`)}>Who has top-scored?</Button>
          <Button variant="secondary" onClick={() => setAnswer("I can't answer that. The match record doesn't include weather.")}>Will it rain?</Button>
        </div>
        <p className="mt-3 font-semibold" role="status">{answer}</p>
      </TabsContent>
    </Tabs>
  );
}
