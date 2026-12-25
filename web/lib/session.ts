// Who is signed in, and one way to call the API.
import { useSyncExternalStore } from "react";

export type User = { id: string; email: string; name: string; role: "fan" | "admin" };
type Session = { token: string; user: User };
const KEY = "krikbuzz-session";
let session: Session | undefined;
let loaded = false;
const listeners = new Set<() => void>();

export function getSession() {
  if (!loaded && typeof localStorage !== "undefined") {
    loaded = true;
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (typeof v?.token === "string" && v.user?.id) session = v;
    } catch {
      // Damaged or blocked storage means signed out.
    }
  }
  return session;
}

export function setSession(next: Session | undefined) {
  session = next;
  loaded = true;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    // Signed in for this visit only.
  }
  listeners.forEach((fn) => fn());
}

export function onSession(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
export const useSession = () => useSyncExternalStore(onSession, getSession, () => undefined);

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const token = getSession()?.token;
  let r: Response;
  try {
    r = await fetch(`/api${path}`, { method, headers: { ...(body !== undefined && { "content-type": "application/json" }), ...(token && { authorization: `Bearer ${token}` }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, "You're offline. Check your connection and try again.");
  }
  const data = r.status === 204 ? undefined : await r.json().catch(() => undefined);
  if (!r.ok) {
    if (r.status === 401 && token) setSession(undefined); // the sign-in ran out
    throw new ApiError(r.status, data?.error ?? "Something went wrong. Try again.");
  }
  return data as T;
}
