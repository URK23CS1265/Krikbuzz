import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Db } from "./db.ts";

export type User = { id: string; email: string; name: string; role: "fan" | "admin" };
const derive = promisify(scrypt) as (pass: string, salt: string, size: number) => Promise<Buffer>;
const DAYS = 7;

export async function hashPassword(pass: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await derive(pass, salt, 64)).toString("hex")}`;
}

async function matches(pass: string, stored: string) {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(await derive(pass, salt, 64), Buffer.from(hash, "hex"));
}

// Only the hash is stored, so a leaked database cannot be used to sign in.
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function startSession(db: Db, user: User) {
  const token = randomBytes(32).toString("base64url");
  await db.query("delete from sessions where expires_at < now()");
  await db.query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))", [hashToken(token), user.id, DAYS]);
  return token;
}

export const endSession = (db: Db, token: string) => db.query("delete from sessions where token_hash = $1", [hashToken(token)]);

export async function userOf(db: Db, header?: string): Promise<{ user: User; token: string } | undefined> {
  const token = header?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return undefined;
  const [user] = await db.query<User>("select u.id, u.email, u.name, u.role from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()", [hashToken(token)]);
  return user && { user, token };
}

/** New accounts are always fans. The first admin comes from the server's own settings. */
export async function signup(db: Db, email: string, password: string, name: string): Promise<User | undefined> {
  const [user] = await db.query<User>("insert into users (email, name, pass) values ($1, $2, $3) on conflict (email) do nothing returning id, email, name, role", [email, name, await hashPassword(password)]);
  return user;
}

const nobody = hashPassword("nobody");
export async function login(db: Db, email: string, password: string): Promise<User | undefined> {
  const [row] = await db.query<User & { pass: string }>("select id, email, name, role, pass from users where email = $1", [email]);
  // Same work either way, so response time does not reveal which emails exist.
  const ok = await matches(password, row?.pass ?? (await nobody));
  return ok && row ? { id: row.id, email: row.email, name: row.name, role: row.role } : undefined;
}

export async function seedAdmin(db: Db, email: string, password: string) {
  await db.query("insert into users (email, name, role, pass) values ($1, 'Match admin', 'admin', $2) on conflict (email) do update set role = 'admin', pass = excluded.pass", [email.toLowerCase(), await hashPassword(password)]);
}
