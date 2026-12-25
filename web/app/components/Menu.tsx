"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

const ICONS: Record<string, React.ReactNode> = {
  live: <><ellipse cx="12" cy="13" rx="9.5" ry="6" /><path d="M12 10.5v5" /></>,
  overs: <>{[6, 12, 18].flatMap((x) => [8.5, 15.5].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="2" />))}</>,
  players: <><circle cx="9" cy="7" r="3.2" /><path d="M3.5 20c0-4 2.4-6.5 5.5-6.5s5.5 2.5 5.5 6.5M19.5 3.5l-3 9M17 12.5l-1 4" /></>,
  missed: <><path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 4v4.5h4.5" /><path d="M12 8v4.5l3 1.8" /></>,
  float: <><rect x="3" y="4.5" width="18" height="13" rx="2.5" /><rect x="11.5" y="11" width="9.5" height="8.5" rx="2" fill="currentColor" /></>,
  vote: <><path d="M4 12.5 10 18 20 6.5" /></>,
  play: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="0.8" /></>,
};

export type Item = { id: string; label: string; href?: string };

/** The view lives in the address, so the browser's back button and shared links work. */
export function useView() {
  const q = useSearchParams();
  const link = (id: string) => {
    const next = new URLSearchParams(q);
    if (id === "live") next.delete("view");
    else next.set("view", id);
    return `?${next}`;
  };
  return { view: q.get("view") ?? "live", link };
}

export function Menu({ items }: { items: Item[] }) {
  const { view, link } = useView();
  return (
    <nav className="menu" aria-label="Match menu">
      {items.map(({ id, label, href }) => {
        const inside = <><svg viewBox="0 0 24 24" aria-hidden>{ICONS[id]}</svg><span>{label}</span></>;
        if (href) return <Link key={id} href={href}>{inside}</Link>;
        return (
          <a key={id} href={link(id)} aria-current={view === id ? "page" : undefined} onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            if (view !== id) history.pushState(null, "", link(id));
          }}>{inside}</a>
        );
      })}
    </nav>
  );
}
