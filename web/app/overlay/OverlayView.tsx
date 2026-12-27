"use client";
import { useSearchParams } from "next/navigation";
import { chase, oversText, summarize, type Moment } from "@/lib/cricket";
import { useFresh, useLive, useMoment } from "@/lib/local";
import { useLive as useServer } from "@/lib/live";
import { away, home, target } from "@/lib/match";
import { OverStrip, SupportBar } from "../components/cricket";
import { Lane, Scene } from "../components/Game";

// Plain CSS on purpose: an OBS browser source needs a transparent page and fixed geometry.
// Every size is in 1920-wide design pixels, so the preview scales with its frame.
const u = (n: number) => `calc(${n} * 100vw / 1920)`;

/** Real votes, from the live server. */
function Support() {
  const { vote } = useServer();
  return vote ? <SupportBar votes={vote.votes} /> : null;
}

export function OverlayView() {
  const q = useSearchParams();
  const preview = q.get("play");
  const moment = useMoment(preview === "four" || preview === "six" || preview === "out" ? (preview satisfies Moment) : undefined);
  const support = q.get("support") === "shown";
  const channel = q.get("channel") || "Your channel";
  const m = useLive();
  const fresh = useFresh();
  const s = summarize(m.balls, m.order, target);
  const over = s.done || m.ended;
  const standing = chase(s, home.name, m.ended);

  return (
    <div className="ov">
      <style>{`
        html, body { background: transparent !important; overflow: hidden; }
        .ov { position: fixed; inset: 0; color: #fff; font-size: ${u(30)}; line-height: 1.25; }
        .ov .box { background: linear-gradient(180deg, #1b2740f2, #0a101df5); border: 1px solid #ffffff2e; box-shadow: 0 ${u(18)} ${u(50)} #00000073, inset 0 1px 0 #ffffff3d; position: absolute; }
        .ov { --text: #f4f7fd; --quiet: #a9b5cf; color: #f4f7fd; }
        .ov .slot { width: ${u(56)}; height: ${u(56)}; font-size: ${u(28)}; border-radius: ${u(8)}; }
        .ov .slot.extra { width: ${u(46)}; font-size: ${u(22)}; }
        .ov .slot.empty { border-color: #8b96b3; }
        .ov .strip { gap: ${u(8)}; flex-wrap: nowrap; }
        .ov .bar { height: ${u(16)}; }
        .ov .text-sm { font-size: ${u(24)}; }
      `}</style>

      {/* The game scene uses the empty lower left for under three seconds, then clears the picture again. */}
      {moment && (
        <div style={{ position: "absolute", left: u(48), bottom: u(320), width: u(1100), height: u(400) }}>
          <Scene moment={moment} w={220} h={80} clear className="size-full" />
        </div>
      )}
      {moment?.kind === "out" && s.lastOut && (
        <p className="box font-bold" style={{ right: u(48), bottom: u(330), padding: `${u(14)} ${u(28)}`, background: "var(--wicket)", fontSize: u(40) }}>
          Out: {s.lastOut.name} {s.lastOut.runs} ({s.lastOut.balls})
        </p>
      )}

      {/* Voting steps aside while a FOUR, SIX or OUT plays. */}
      {support && !moment && (
        <div className="box" style={{ right: u(48), bottom: u(330), width: u(640), padding: u(24), borderRadius: u(22) }}>
          <p className="font-bold">Fan support</p>
          <Support />
        </div>
      )}

      <Lane live={!m.paused && !over} moment={moment} style={{ position: "absolute", left: u(64), width: u(1792), bottom: u(223), height: u(88), margin: 0 }} />
      <div className="box flex items-stretch" style={{ left: u(48), right: u(48), bottom: u(40), boxShadow: moment ? `0 0 0 ${u(8)} var(--${{ four: "good", six: "marigold", out: "wicket" }[moment.kind]})` : undefined, height: u(184), borderRadius: u(26), overflow: "hidden" }}>
        <div className="flex flex-col justify-center" style={{ background: `linear-gradient(110deg, ${home.colour}, ${home.colour}55)`, width: u(420), padding: u(28) }}>
          <p style={{ fontSize: u(44), fontWeight: 650, lineHeight: 1.05 }}>{home.name}</p>
          <p style={{ fontSize: u(24) }}>{channel}</p>
        </div>
        <div className="condensed flex flex-col justify-center" style={{ width: u(330), paddingLeft: u(28) }}>
          <p className="font-bold" style={{ fontSize: u(92), lineHeight: 1 }}><span key={fresh.id} className={fresh.id ? "bump" : ""}>{s.runs}/{s.wickets}</span></p>
          <p>{oversText(s.legal)} overs</p>
        </div>
        <div className="num flex flex-col justify-center" style={{ width: u(330) }}>
          <p className="font-bold">{s.striker.name}* {s.striker.runs} ({s.striker.balls})</p>
          <p>{s.nonStriker.name} {s.nonStriker.runs} ({s.nonStriker.balls})</p>
          {s.bowler && <p style={{ opacity: 0.8 }}>{s.bowler.name} {s.bowler.wickets}/{s.bowler.runs}</p>}
        </div>
        <div className="flex flex-1 flex-col justify-center" style={{ gap: u(14) }}>
          <p className="num font-bold" style={{ fontSize: u(36) }}>
            {!over && (m.paused ? "Match paused " : `Need ${s.need} from ${s.ballsLeft} `)}
            <span className={`tone tone-${standing.tone}`} style={{ fontSize: over ? undefined : u(28) }}>{standing.text}</span>
          </p>
          <OverStrip balls={s.thisOver} fresh={fresh.seq} />
        </div>
        <div className="flex flex-col justify-center" style={{ background: `linear-gradient(250deg, ${away.colour}, ${away.colour}55)`, width: u(250), padding: u(24) }}>
          <p style={{ fontSize: u(34), fontWeight: 650, lineHeight: 1.05 }}>{away.name}</p>
          <p className="num" style={{ fontSize: u(24) }}>Target {target}</p>
        </div>
      </div>
    </div>
  );
}
