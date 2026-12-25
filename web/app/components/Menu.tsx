"use client";
import { useSearchParams } from "next/navigation";

const ICONS: Record<string, React.ReactNode> = {
  live: <><ellipse cx="12" cy="13" rx="9.5" ry="6" /><path d="M12 10.5v5" /></>,
  scorecard: <><rect x="3.5" y="4" width="17" height="16" rx="2.5" /><path d="M3.5 9.5h17M9 9.5V20" /></>,
  predict: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="0.8" /></>,
  chat: <path d="M4 5.5h16v11H11l-4.5 3.5v-3.5H4z" />,
  ask: <><path d="M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.1-1.5 2.3" /><circle cx="12" cy="18" r="0.7" /></>,
};

export type Item = { id: string; label: string };

export function goTo(id: string) {
  const next = new URLSearchParams(location.search);
  if (id === "live") next.delete("view");
  else next.set("view", id);
  history.pushState(null, "", `?${next}`);
}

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
      {items.map(({ id, label }) => {
        const inside = <><svg viewBox="0 0 24 24" aria-hidden>{ICONS[id]}</svg><span>{label}</span></>;
        return (
          <a key={id} href={link(id)} aria-current={view === id ? "page" : undefined} onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            if (view !== id) goTo(id);
          }}>{inside}</a>
        );
      })}
    </nav>
  );
}
