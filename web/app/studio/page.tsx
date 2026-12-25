"use client";
import { useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { Input } from "@openuidev/react-ui/Input";
import { RadioGroup } from "@openuidev/react-ui/RadioGroup";
import { RadioItem } from "@openuidev/react-ui/RadioItem";

const REVEAL = [
  ["over1", "After the first over", "Default. Early voters choose without seeing the split."],
  ["break", "At the innings break", "Stays hidden through the first innings."],
  ["manual", "When I press reveal", "You pick the moment."],
  ["live", "Live from the first vote", "Visible results can sway people who vote later."],
] as const;

export default function Studio() {
  const [channel, setChannel] = useState("Village Cricket TV");
  const [reveal, setReveal] = useState<string>("over1");
  const [revealed, setRevealed] = useState(false);
  const [play, setPlay] = useState({ kind: "", n: 0 });
  const [copied, setCopied] = useState(false);
  // The sample match is in its second innings, so only "manual" can still be hidden.
  const support = reveal !== "manual" || revealed;
  const query = new URLSearchParams({ channel, support: support ? "shown" : "hidden" });
  const src = `/overlay?${query}`;

  return (
    <main className="backdrop min-h-dvh mx-auto grid max-w-[1500px] gap-4 p-4 lg:grid-cols-[340px_1fr] lg:gap-6 lg:p-8">
      <section className="panel grid content-start gap-4">
        <h1>Creator controls</h1>
        <label className="grid gap-1 font-semibold">
          Channel name
          <Input value={channel} maxLength={30} onChange={(e) => setChannel(e.target.value)} />
        </label>
        <div>
          <h2 id="reveal">Show Fan support</h2>
          <RadioGroup aria-labelledby="reveal" value={reveal} onValueChange={(v) => { setReveal(v); setRevealed(false); }}>
            {REVEAL.map(([value, label, description]) => <RadioItem key={value} value={value} label={label} description={description} />)}
          </RadioGroup>
        </div>
      </section>

      <section className="grid content-start gap-3">
        <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/15" style={{ background: "repeating-conic-gradient(#9aa3b5 0 25%, #c3c9d6 0 50%) 0 0 / 32px 32px" }}>
          <iframe title="Overlay preview" key={play.n} src={play.kind ? `${src}&play=${play.kind}` : src} className="absolute inset-0 size-full border-0" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={reveal !== "manual"} onClick={() => setRevealed(!revealed)}>{support ? "Hide support" : "Reveal support"}</Button>
          {([["four", "Play FOUR"], ["six", "Play SIX"], ["out", "Play OUT"]] as const).map(([kind, label]) => (
            <Button key={kind} variant="secondary" onClick={() => setPlay({ kind, n: play.n + 1 })}>{label}</Button>
          ))}
          <Button variant="secondary" onClick={() => navigator.clipboard.writeText(location.origin + src).then(() => setCopied(true))}>
            {copied ? "Overlay link copied" : "Copy overlay link"}
          </Button>
        </div>
        <p className="text-quiet text-sm">In OBS, add a browser source with this link at 1920 × 1080. The checkered area is transparent. The sample match is in its second innings, so automatic settings have already revealed.</p>
      </section>
    </main>
  );
}
