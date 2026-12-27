"use client";
import { useSearchParams } from "next/navigation";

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
