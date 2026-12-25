// What this fan chose, kept on this device.
import { useSyncExternalStore } from "react";
import type { TeamCode } from "./match.ts";

export type Lang = "en" | "ta" | "tg";
export type Prefs = { lang: Lang; team?: TeamCode; still: boolean; welcomed: boolean };
const KEY = "krikbuzz-prefs";
const fallback: Prefs = { lang: "en", still: false, welcomed: false };
/** Used while the page loads, so returning fans never see the welcome flash past. */
const loading: Prefs = { ...fallback, welcomed: true };
let prefs: Prefs | undefined;
const listeners = new Set<() => void>();

export function getPrefs(): Prefs {
  if (prefs) return prefs;
  prefs = fallback;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (v && ["en", "ta", "tg"].includes(v.lang)) prefs = { lang: v.lang, team: v.team === "VAI" || v.team === "MEL" ? v.team : undefined, still: v.still === true, welcomed: v.welcomed === true };
  } catch {
    // Damaged or blocked storage: start with the usual settings.
  }
  return prefs;
}
export function setPrefs(part: Partial<Prefs>) {
  prefs = { ...getPrefs(), ...part };
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Kept for this visit only.
  }
  listeners.forEach((fn) => fn());
}
const watch = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
export const usePrefs = () => useSyncExternalStore(watch, getPrefs, () => loading);
