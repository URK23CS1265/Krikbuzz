"use client";
import { useId, useMemo, useState } from "react";
import { ballLabel, momentOf, type Ball, type Moment } from "@/lib/cricket";
import { rope, ropeMarks, type Mark, type Point } from "@/lib/rope";

// Longer bar of light, more runs; colour repeats it.
const LIGHT = { four: "#3ddc7f", six: "#ffc93c", out: "#ff5a4a", run: "#dfe8fb", dot: "#6b7ba3", extra: "#a9b9de" };
const kindOf = (b: Ball) => momentOf(b) ?? (b.extra === "wd" || b.extra === "nb" ? "extra" : b.runs ? "run" : "dot");

const WIDE = { w: 1400, h: 700, cx: 700, cy: 456, rx: 520, ry: 200, tall: 104, bar: 8, lamps: [[118, 70], [1282, 70]] };
const TALL = { w: 760, h: 604, cx: 380, cy: 388, rx: 286, ry: 168, tall: 86, bar: 5, lamps: [[52, 62], [708, 62]] };

export function Stadium({ balls, fresh, moment, wide, className }: { balls: Ball[]; fresh?: number; moment?: Moment; wide?: boolean; className?: string }) {
  const id = useId().replace(/[^a-z0-9]/gi, "");
  const v = wide ? WIDE : TALL;
  const { rx, ry, tall } = v;
  const [near, setNear] = useState<Mark>();
  const at = useMemo(() => rope(rx, ry), [rx, ry]);
  const marks = useMemo(() => ropeMarks(balls), [balls]);
  const next = marks.find((m) => !m.ball);

  // Stands rise up and lean back, so sections at the sides stay readable.
  const lift = (p: Point, d: number) => {
    const [dx, dy] = [p.nx * 0.8, p.ny * 0.5 - 0.66];
    const n = Math.hypot(dx, dy);
    return { x: p.x + (dx / n) * d, y: p.y + (dy / n) * d };
  };
  const reach = (b: Ball) => (b.wicket ? 1 : 0.16 + b.runs * 0.14) * (tall - 20);

  const find = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * v.w - v.cx;
    const y = ((e.clientY - box.top) / box.height) * v.h - v.cy;
    let best: Mark | undefined;
    let gap = 60;
    for (const m of marks) {
      if (!m.ball) continue;
      const c = lift(at(m.f), tall / 2);
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < gap) [gap, best] = [d, m];
    }
    setNear(best);
  };
  const tip = near && lift(at(near.f), tall);

  const bar = (m: Mark) => {
    const b = m.ball!;
    const kind = kindOf(b);
    const [from, to] = [lift(at(m.f), 13), lift(at(m.f), 13 + reach(b))];
    return <line key={b.seq} pathLength={1} className={b.seq === fresh ? "grow" : ""} x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={LIGHT[kind]} strokeWidth={kind === "extra" ? v.bar * 0.5 : v.bar} strokeLinecap="round" />;
  };
  const bowled = marks.filter((m) => m.ball);
  const big = bowled.filter((m) => momentOf(m.ball));

  // Mown stripes run towards a point far behind the ground, which gives the turf its perspective.
  const stripe = (i: number) => {
    const [a, b] = [i * 86 - 43, i * 86 + 43];
    const far = 0.52;
    return `${a},${ry} ${b},${ry} ${b * far},${-ry} ${a * far},${-ry}`;
  };
  const pw = rx * 0.05;

  return (
    <div className={`stadium ${className ?? ""}`}>
      <svg viewBox={`${-v.cx} ${-v.cy} ${v.w} ${v.h}`} role="img" aria-label="The innings as a stadium: each over is a section of the stands and each ball a bar of light. Every ball is listed under Every ball." onPointerMove={find} onPointerLeave={() => setNear(undefined)}>
        <defs>
          <radialGradient id={`${id}t`} cx="50%" cy="42%" r="62%">
            <stop offset="0" stopColor="#3f9a5c" /><stop offset="0.55" stopColor="#22683f" /><stop offset="1" stopColor="#0d3323" />
          </radialGradient>
          <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.17" /><stop offset="1" stopColor="#fff" stopOpacity="0.03" />
          </linearGradient>
          <linearGradient id={`${id}p`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e9cf9c" /><stop offset="1" stopColor="#b98f56" />
          </linearGradient>
          <radialGradient id={`${id}l`}>
            <stop offset="0" stopColor="#fff" stopOpacity="0.95" /><stop offset="0.12" stopColor="#eaf2ff" stopOpacity="0.5" /><stop offset="1" stopColor="#bcd3ff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#dbe8ff" stopOpacity="0.2" /><stop offset="1" stopColor="#dbe8ff" stopOpacity="0" />
          </linearGradient>
          <filter id={`${id}g`} x="-10%" y="-20%" width="120%" height="140%"><feGaussianBlur stdDeviation={wide ? 9 : 7} /></filter>
          <clipPath id={`${id}c`}><ellipse rx={rx} ry={ry} /></clipPath>
        </defs>

        {/* Shadow under the bowl, then the stands: one glass section per over. */}
        <ellipse cy={ry * 0.16} rx={rx * 1.16} ry={ry * 1.14} fill="#04070e" opacity="0.65" filter={`url(#${id}g)`} />
        {v.lamps.map(([lx, ly], n) => <line key={n} x1={lx - v.cx} x2={(lx - v.cx) * 0.97} y1={ly - v.cy} y2={-ry * 0.2} stroke="#26324f" strokeWidth={wide ? 6 : 5} />)}
        {Array.from({ length: 20 }, (_, over) => {
          const edge = [0.04, 0.35, 0.65, 0.96].map((k) => at((over + k) / 20));
          const face = [...edge.map((p) => lift(p, 6)), ...edge.toReversed().map((p) => lift(p, tall))];
          const label = lift(at((over + 0.5) / 20), tall + (wide ? 15 : 17));
          const state = over < (next?.over ?? 20) ? "" : over === next?.over ? "now" : "ahead";
          return (
            <g key={over} className={`stand ${state}`}>
              <polygon points={face.map((p) => `${p.x},${p.y}`).join(" ")} fill={`url(#${id}s)`} />
              {(wide || (over + 1) % 5 === 0 || over === 0) && <text x={label.x} y={label.y} fontSize={wide ? 14 : 22} textAnchor="middle" dominantBaseline="central">{over + 1}</text>}
            </g>
          );
        })}

        <ellipse rx={rx} ry={ry} fill={`url(#${id}t)`} />
        <g clipPath={`url(#${id}c)`}>
          {Array.from({ length: 9 }, (_, i) => <polygon key={i} points={stripe((i - 4) * 2)} fill="#fff" opacity="0.045" />)}
          <ellipse rx={rx * 0.56} ry={ry * 0.56} fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="1.5" strokeDasharray="7 9" />
          <ellipse cy={ry * 1.1} rx={rx} ry={ry * 0.8} fill="#07150f" opacity="0.55" filter={`url(#${id}g)`} />
        </g>
        <polygon points={`${-pw},${ry * 0.14} ${pw},${ry * 0.14} ${pw * 0.68},${-ry * 0.44} ${-pw * 0.68},${-ry * 0.44}`} fill={`url(#${id}p)`} />
        {[[ry * 0.08, 1], [-ry * 0.38, 0.72]].map(([y, k]) => (
          <g key={y}>
            <line x1={-pw * k} x2={pw * k} y1={y} y2={y} stroke="#fff" strokeWidth="1.5" opacity="0.9" />
            {[-1, 0, 1].map((i) => <line key={i} x1={i * 4 * k} x2={i * 4 * k} y1={y} y2={y - 20 * k} stroke="#fff" strokeWidth="2" />)}
          </g>
        ))}
        <ellipse rx={rx} ry={ry} fill="none" stroke={moment ? LIGHT[moment] : "#fff"} strokeWidth={moment ? 7 : 2.5} strokeOpacity={moment ? 1 : 0.85} />
        {moment && <ellipse rx={rx} ry={ry} fill="none" stroke={LIGHT[moment]} strokeWidth="16" filter={`url(#${id}g)`} />}

        {/* Fours, sixes and wickets glow; everything else stays quiet. */}
        <g filter={`url(#${id}g)`} opacity="0.85">{big.map(bar)}</g>
        {marks.filter((m) => !m.ball).map((m) => {
          const p = lift(at(m.f), 13);
          return <circle key={m.f} cx={p.x} cy={p.y} r={v.bar * 0.26} fill="#fff" opacity="0.28" />;
        })}
        {bowled.map(bar)}
        {near && <g className="near">{bar(near)}</g>}
        {next && (() => {
          const p = lift(at(next.f), 13);
          return (
            <g className="next-ball" style={{ transform: `translate(${p.x}px, ${p.y}px)` }}>
              <circle r={v.bar * 2.6} fill="#ff5a4a" opacity="0.3" />
              <circle r={v.bar * 1.05} fill="#e5392b" stroke="#fff" strokeWidth="1.5" />
            </g>
          );
        })()}

        {v.lamps.map(([lx, ly], n) => {
          const [x, y] = [lx - v.cx, ly - v.cy];
          const side = n ? -1 : 1;
          return (
            <g key={n} className="lamp">
              <polygon points={`${x},${y} ${side * -rx * 0.1},${ry * 0.7} ${side * rx * 0.75},${-ry * 0.1}`} fill={`url(#${id}b)`} />
              <circle cx={x} cy={y} r={wide ? 130 : 92} fill={`url(#${id}l)`} />
              {Array.from({ length: 12 }, (_, i) => <circle key={i} cx={x + ((i % 4) - 1.5) * (wide ? 11 : 8)} cy={y + (Math.floor(i / 4) - 1) * (wide ? 11 : 8)} r={wide ? 3.6 : 2.7} fill="#fff" />)}
            </g>
          );
        })}
      </svg>
      {near?.ball && tip && (
        <p className="rope-tip glass" style={{ left: `${((tip.x + v.cx) / v.w) * 100}%`, top: `${((tip.y + v.cy) / v.h) * 100}%` }}>
          <b>{ballLabel(near.ball).join(" ")}</b> {near.no}, {near.ball.bowler}
        </p>
      )}
    </div>
  );
}

export function StadiumKey() {
  return (
    <ul className="rope-key" aria-label="Light colours in the stadium">
      {([["dot", "Dot"], ["run", "Runs"], ["four", "Four"], ["six", "Six"], ["out", "Wicket"], ["extra", "Wide or no ball"]] as const).map(([k, label]) => (
        <li key={k}><i style={{ background: LIGHT[k], width: k === "extra" ? 3 : 6 }} aria-hidden />{label}</li>
      ))}
    </ul>
  );
}
