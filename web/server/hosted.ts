import { createAI } from "./ai.ts";
import { createApp } from "./app.ts";
import { openDb } from "./db.ts";

async function init() {
  if (!process.env.DATABASE_URL) throw new Error("Postgres is required for hosted matches");
  const db = await openDb(process.env.DATABASE_URL);
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  const app = await createApp({
    db, ai: createAI(), autoStart: false, shared: true,
    admin: ADMIN_EMAIL && ADMIN_PASSWORD ? { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } : undefined,
  });
  return app;
}

let pending: ReturnType<typeof init> | undefined;
export function hosted() {
  return pending ??= init().catch(e => {
    pending = undefined;
    throw e;
  });
}
