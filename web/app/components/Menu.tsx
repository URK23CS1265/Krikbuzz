"use client";
import { useSearchParams } from "next/navigation";

/** The view lives in the address, so the browser's back button and shared links work. */
export function goTo(id: string) {
  const next = new URLSearchParams(location.search);
  next.set("view", id);
  history.pushState(null, "", `?${next}`);
}

export const useView = () => useSearchParams().get("view") ?? "today";
