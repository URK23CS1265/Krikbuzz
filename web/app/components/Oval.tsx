"use client";
import { useId, useMemo, useState } from "react";
import { ballLabel, momentOf, type Ball, type Moment } from "@/lib/cricket";
import { rope, ropeMarks, type Mark } from "@/lib/rope";

const BAND = 64;
// Longer mark, more runs; colour repeats it. Lighter than the tiles because these sit on the dark band.
const PAINT = { four: "#2fbf63", six: "#f2b705", out: "#f0483a", run: "#dbe6fb", dot: "#7285b3", extra: "#a9b9de" };
const kindOf = (b: Ball) => momentOf(b) ?? (b.extra === "wd" || b.extra === "nb" ? "extra" : b.runs ? "run" : "dot");
const reach = (b: Ball) => (b.wicket ? 52 : 9 + b.runs * 7.2);

/** The boundary rope as the innings. The wall of every ball further down the page is its table version. */
export function Rope({ balls, fresh, moment, w, h, everyOver, className }: { balls: Ball[]; fresh?: number; moment?: Moment; w: number; h: number; everyOver?: boolean; className?: string }) {
  const id = useId();
  const [near, setNear] = useState<Mark>();
  const [rx, ry] = [w / 2 - 2 - BAND, h / 2 - 2 - BAND];
  const at = useMemo(() => rope(rx, ry), [rx, ry]);
  const marks = useMemo(() => ropeMarks(balls), [balls]);
  const next = marks.find((m) => !m.ball);
  const spot = next && at(next.f);

  const find = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * w - w / 2;
    const y = ((e.clientY - box.top) / box.height) * h - h / 2;
    let best: Mark | undefined;
    let gap = 60;
    for (const m of marks) {
      if (!m.ball) continue;
      const p = at(m.f);
      const d = Math.hypot(p.x + p.nx * 24 - x, p.y + p.ny * 24 - y);
      if (d < gap) [gap, best] = [d, m];
    }
    setNear(best);
  };
  const tip = near && at(near.f);

  return (
    <div className={`rope ${className ?? ""}`}>
      <svg viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} role="img" aria-label="The innings drawn around the boundary. Every ball is listed under Every ball." onPointerMove={find} onPointerLeave={() => setNear(undefined)}>
        <defs>
          <pattern id={id} width="96" height="96" patternUnits="userSpaceOnUse" patternTransform="rotate(18)">
            <rect width="96" height="96" fill="#17633f" />
            <rect width="48" height="96" fill="#1b6d47" />
          </pattern>
        </defs>
        <ellipse rx={w / 2 - 2} ry={h / 2 - 2} fill="#101a30" />
        <ellipse rx={rx} ry={ry} fill={`url(#${id})`} />
        <ellipse rx={rx * 0.72} ry={ry * 0.72} fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="2" strokeDasharray="10 12" />
        <ellipse rx={rx} ry={ry} fill="none" stroke={moment ? PAINT[moment] : "#fff"} strokeWidth={moment ? 12 : 4} />
        {marks.map((m, i) => {
          const p = at(m.f);
          if (!m.ball) return <circle key={`n${i}`} cx={p.x + p.nx * 12} cy={p.y + p.ny * 12} r="3" fill="#3a4b78" />;
          const kind = kindOf(m.ball);
          const to = 7 + reach(m.ball);
          return (
            <line key={m.ball.seq} pathLength={1} className={m.ball.seq === fresh ? "grow" : ""}
              x1={p.x + p.nx * 7} y1={p.y + p.ny * 7} x2={p.x + p.nx * to} y2={p.y + p.ny * to}
              stroke={PAINT[kind]} strokeWidth={kind === "extra" ? 5 : m === near ? 15 : 11} />
          );
        })}
        {Array.from({ length: 20 }, (_, i) => i + 1).filter((n) => everyOver || n % 5 === 0).map((n) => {
          const p = at((n - 0.5) / 20);
          return <text key={n} x={p.x - p.nx * 20} y={p.y - p.ny * 20} fill="#fff" fillOpacity="0.8" fontSize={everyOver ? 17 : 24} fontWeight="600" textAnchor="middle" dominantBaseline="central">{n}</text>;
        })}
        {spot && (
          <g className="next-ball" style={{ transform: `translate(${spot.x}px, ${spot.y}px)` }}>
            <circle r="13" fill="#c81e1e" stroke="#fff" strokeWidth="3" />
            <path d="M-5 -9 Q0 0 -5 9" fill="none" stroke="#fff" strokeWidth="2" />
          </g>
        )}
      </svg>
      {near?.ball && tip && (
        <p className="rope-tip" style={{ left: `${50 + (tip.x / w) * 100}%`, top: `${50 + (tip.y / h) * 100}%` }}>
          <b>{ballLabel(near.ball).join(" ")}</b> {near.no}, {near.ball.bowler}
        </p>
      )}
    </div>
  );
}

export function RopeKey() {
  return (
    <ul className="rope-key" aria-label="Rope colours">
      {([["dot", "Dot"], ["run", "Runs"], ["four", "Four"], ["six", "Six"], ["out", "Wicket"], ["extra", "Wide or no ball"]] as const).map(([k, label]) => (
        <li key={k}><i style={{ background: PAINT[k], width: k === "extra" ? 4 : 8 }} aria-hidden />{label}</li>
      ))}
    </ul>
  );
}
