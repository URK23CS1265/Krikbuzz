"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "@openuidev/react-ui/Button";
import { useWords } from "@/lib/words";

/**
 * A list that turns pages instead of scrolling. It shows as many rows (anything marked data-row) as fit on this screen.
 * `end` starts at the last rows, as chat does; otherwise it starts at the first.
 */
export function Pages({ children, end }: { children: React.ReactNode; end?: boolean }) {
  const w = useWords();
  const box = useRef<HTMLDivElement>(null);
  const [from, setFrom] = useState<number>(); // undefined follows the newest rows
  const [shown, setShown] = useState({ first: 0, last: -1, count: 0, back: 0 });

  // Runs after every render, because new balls and messages change the heights.
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => {
      const rows = [...el.querySelectorAll<HTMLElement>("[data-row]")];
      rows.forEach((r) => (r.hidden = false));
      const heights = rows.map((r) => r.getBoundingClientRect().height); // offsetHeight rounds, and 30 rows of rounding cuts one off
      const room = el.clientHeight - (el.scrollHeight - heights.reduce((a, b) => a + b, 0)) + 1;
      const all = heights.reduce((a, b) => a + b, 0) <= room;
      const count = (start: number, step: 1 | -1) => {
        let i = start;
        for (let used = 0; i >= 0 && i < rows.length && (i === start || used + heights[i] <= room); i += step) used += heights[i];
        return i - step;
      };
      let first = all ? 0 : from !== undefined ? Math.min(from, rows.length - 1) : end ? count(rows.length - 1, -1) : 0;
      let last = all ? rows.length - 1 : count(first, 1);
      if (last === rows.length - 1 && !all) first = Math.min(first, count(last, -1)); // no half-empty last page
      if (!rows.length) [first, last] = [0, -1];
      if (end && from !== undefined && last === rows.length - 1) setFrom(undefined); // back at the newest: follow it again
      rows.forEach((r, i) => (r.hidden = i < first || i > last));
      const next = { first, last, count: rows.length, back: first ? count(first - 1, -1) : 0 };
      setShown((s) => (s.first === next.first && s.last === next.last && s.count === next.count && s.back === next.back ? s : next));
    };
    fit();
    const size = new ResizeObserver(fit);
    size.observe(el.parentElement!);
    return () => size.disconnect();
  });

  const atStart = shown.first === 0;
  const atEnd = shown.last >= shown.count - 1;
  const up = <Button key="up" variant="secondary" disabled={atStart} onClick={() => setFrom(shown.back === 0 && !end ? undefined : shown.back)}>{end ? w.older : w.newer}</Button>;
  const down = <Button key="down" variant="secondary" disabled={atEnd} onClick={() => setFrom(shown.last + 1)}>{end ? w.newer : w.older}</Button>;
  return (
    <>
      <div ref={box} className={`pages ${end ? "end" : ""}`}>{children}</div>
      {/* Always takes its space, so the list doesn't jump when paging starts. */}
      <div className="pager" style={{ visibility: atStart && atEnd ? "hidden" : undefined }}>
        {up}
        <span className="num text-quiet" role="status">{shown.first + 1}–{shown.last + 1} / {shown.count}</span>
        {end && !atEnd ? <Button variant="secondary" onClick={() => setFrom(shown.last + 1 >= shown.count - 1 ? undefined : shown.last + 1)}>{w.newer}</Button> : down}
      </div>
    </>
  );
}

export function Segments<T extends string>({ label, items, value, onChange, className }: { label: string; items: (readonly [T, React.ReactNode])[]; value: T | undefined; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={`switch ${className ?? ""}`} role="group" aria-label={label}>
      {items.map(([id, text]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{text}</button>)}
    </div>
  );
}
