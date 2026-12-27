// PostgreSQL when DATABASE_URL is set; otherwise the same Postgres embedded in this process (no install needed).
import pg from "pg";
import { PGlite } from "@electric-sql/pglite";

export type Query = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;
export type Db = { query: Query; tx: <T>(fn: (q: Query) => Promise<T>) => Promise<T>; close: () => Promise<void> };

const SCHEMA = [
  `create table if not exists users (
    id uuid primary key default gen_random_uuid(), email text not null unique, name text not null,
    role text not null default 'fan' check (role in ('fan', 'admin')), pass text not null, created_at timestamptz not null default now())`,
  `create table if not exists sessions (
    token_hash text primary key, user_id uuid not null references users(id) on delete cascade, expires_at timestamptz not null)`,
  `create table if not exists matches (
    id text primary key, title text not null, last_seq int not null default 0, simulating boolean not null default true)`,
  `create table if not exists balls (
    match_id text not null references matches(id), seq int not null, run int not null, innings int not null, over int not null,
    data jsonb not null, commentary text, commentary_by text, primary key (match_id, seq))`,
  `create index if not exists balls_over on balls (match_id, run, innings, over)`,
  `create table if not exists predictions (
    user_id uuid not null references users(id) on delete cascade, match_id text not null references matches(id),
    run int not null, innings int not null, over int not null, bucket int not null check (bucket between 0 and 2),
    points int, actual int, primary key (user_id, match_id, run, innings, over))`,
  `create table if not exists fan_events (
    match_id text primary key references matches(id), revision int not null default 0,
    reactions jsonb not null default '{"heart":0,"clap":0,"fire":0,"cheer":0}')`,
  `create table if not exists votes (
    match_id text not null references matches(id), voter text not null, team text not null, primary key (match_id, voter))`,
  `create table if not exists chat_limits (
    user_id uuid primary key references users(id) on delete cascade,
    attempts timestamptz[] not null default '{}')`,
  `create table if not exists chat (
    id serial primary key, match_id text not null references matches(id), user_id uuid not null references users(id) on delete cascade,
    text text not null, at timestamptz not null default now())`,
];

export async function openDb(url = process.env.DATABASE_URL, folder?: string): Promise<Db> {
  let db: Db;
  if (url) {
    const pool = new pg.Pool({ connectionString: url, max: 10 });
    pool.on("error", (e) => console.error("database connection lost:", e.message));
    db = {
      query: async (sql, params) => (await pool.query(sql, params)).rows,
      close: () => pool.end(),
      async tx(fn) {
        const c = await pool.connect();
        let dead: Error | undefined;
        try {
          await c.query("begin");
          const out = await fn(async (sql, params) => (await c.query(sql, params)).rows);
          await c.query("commit");
          return out;
        } catch (e) {
          await c.query("rollback").catch((x) => (dead = x));
          throw e;
        } finally {
          c.release(dead); // a broken connection is thrown away, not reused
        }
      },
    };
  } else {
    const lite = await PGlite.create(folder);
    db = {
      query: async <T>(sql: string, params?: unknown[]) => (await lite.query<T>(sql, params)).rows,
      close: () => lite.close(),
      tx: <T>(fn: (q: Query) => Promise<T>) => lite.transaction((t) => fn(async <R>(sql: string, params?: unknown[]) => (await t.query<R>(sql, params)).rows)) as Promise<T>,
    };
  }
  for (const sql of SCHEMA) await db.query(sql);
  return db;
}
