// npm run dev / npm start: the site, the API and the live socket on one port.
import { mkdirSync } from "node:fs";
import { createServer } from "node:http";
import next from "next";
import { createAI } from "./ai.ts";
import { createApp } from "./app.ts";
import { openDb } from "./db.ts";

try {
  process.loadEnvFile(".env");
} catch {
  // No .env file: settings come from the host.
}
const dev = process.argv.includes("--dev");
if (!dev) Object.assign(process.env, { NODE_ENV: "production" });
const port = Number(process.env.PORT ?? 3100);

if (!process.env.DATABASE_URL) {
  if (!dev && process.env.RENDER) throw new Error("Set DATABASE_URL: this host does not keep files between deploys.");
  mkdirSync(".data", { recursive: true });
}
const db = await openDb(process.env.DATABASE_URL, ".data/pg");
const ai = createAI();

const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (ADMIN_PASSWORD && ADMIN_PASSWORD.length < 8) throw new Error("ADMIN_PASSWORD needs at least 8 characters.");
// Next.js closes any socket whose address matches a page or route, and app/ws/route.ts (for Vercel) matches /ws.
// So it listens on this stand-in, and only its own live-reload sockets are passed on to it.
const nextSockets = createServer();
const site = next({ dev, port, httpServer: nextSockets });
await site.prepare();

const { server, close } = await createApp({
  db,
  ai,
  // Never slower than one ball every 3 seconds; an empty or mistyped setting must not bowl nonstop.
  everyMs: Math.max(Math.min(Number(process.env.BALL_EVERY_MS) || 2500, 2900), 500),
  admin: ADMIN_EMAIL && ADMIN_PASSWORD ? { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } : undefined,
  pages: site.getRequestHandler(),
});
if (dev) server.on("upgrade", (req, socket, head) => {
  if (!/^\/ws(\?|$)/.test(req.url ?? "")) nextSockets.emit("upgrade", req, socket, head);
});
server.listen(port, () => console.log(`Krikbuzz on http://localhost:${port} (database: ${process.env.DATABASE_URL ? "PostgreSQL" : "embedded"}, AI: ${ai ? (process.env.META_API_KEY ? "Meta" : "Claude") : "off, using templates"}, admin: ${ADMIN_EMAIL ? "set" : "not set"})`));

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    await close();
    await db.close();
    process.exit(0);
  });
}
