// The API and the live socket. Nothing here knows about Next.js, so tests can run it alone.
import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { waitUntil } from "@vercel/functions";
import express, { type NextFunction, type Request, type Response } from "express";
import { WebSocketServer } from "ws";
import { z } from "zod";
import type { Ai } from "./ai.ts";
import { answer, pickByWords } from "./ask.ts";
import { endSession, login, seedAdmin, signup, startSession, userOf, type User } from "./auth.ts";
import type { Db } from "./db.ts";
import { teams } from "../lib/match.ts";
import { BUCKETS, EMOJI, Match, PredictionClosed, PredictionTaken } from "./match.ts";
import { allowedName, rules } from "./moderate.ts";

export type Options = {
  db: Db;
  ai?: Ai;
  everyMs?: number;
  /** Bowl from the start, as the brief asks. Tests bowl by hand. */
  autoStart?: boolean;
  shared?: boolean;
  random?: () => number;
  admin?: { email: string; password: string };
  /** Next.js. It attaches its own live-reload connection to this server when the first page is requested. */
  pages?: (req: IncomingMessage, res: ServerResponse) => unknown;
};

class Fail extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** At most `max` calls per `ms` for each key. shortcut: per process; share it through Redis when there is more than one server. */
function limiter(max: number, ms: number) {
  const calls = new Map<string, number[]>();
  return (key: string) => {
    const now = Date.now();
    const recent = (calls.get(key) ?? []).filter((t) => now - t < ms);
    if (calls.size > 10_000) calls.clear();
    calls.set(key, recent);
    if (recent.length >= max) return false;
    recent.push(now);
    return true;
  };
}

const email = z.string().trim().toLowerCase().max(200).pipe(z.email("Enter a valid email address."));
const Signup = z.object({ email, password: z.string().min(8, "Use at least 8 characters for the password.").max(200), name: z.string().trim().min(1, "Enter your name.").max(40).refine(allowedName, "That name isn't allowed. Choose another.") });
const Login = z.object({ email, password: z.string().min(1).max(200) });
const Prediction = z.object({ innings: z.number().int().min(1).max(2), over: z.number().int().min(1).max(20), bucket: z.enum(BUCKETS) });
const Text = z.object({ text: z.string().trim().min(1, "Type a message first.").max(300, "Keep it under 300 characters.").refine((t) => !t.includes("\0"), "That message has a character that can't be sent.") });
const Question = z.object({ question: z.string().trim().min(1, "Type a question first.").max(300, "Keep it under 300 characters.") });

function read<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const r = schema.safeParse(body);
  if (!r.success) throw new Fail(400, r.error.issues[0].message);
  return r.data;
}

const Vote = z.object({ team: z.enum(Object.keys(teams) as [keyof typeof teams, ...(keyof typeof teams)[]], "Pick one of the two teams.") });
const Reaction = z.object({ emoji: z.enum(EMOJI, "Unknown reaction.") });
const Since = z.coerce.number().int().min(0).max(2 ** 31 - 1);

export async function createApp(o: Options): Promise<{ server: Server; demo: Match; close: () => Promise<void> }> {
  const { db, ai } = o;
  if (o.admin) await seedAdmin(db, o.admin.email, o.admin.password);
  const demo = new Match("demo", db, ai, o.everyMs ?? 2500, o.random);
  await demo.load();
  if (o.shared) demo.enableSync();
  const matches = new Map([[demo.id, demo]]);
  if (o.autoStart ?? true) demo.start();

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use((_req, res, next) => {
    res.set({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin", "X-Frame-Options": "SAMEORIGIN" });
    next();
  });
  const api = express.Router();
  api.use(express.json({ limit: "10kb" }));

  // Many fans can share one address (a college, a mobile network), so the tight limit is per account.
  const accounts = limiter(120, 60_000);
  const guesses = limiter(10, 60_000);
  const chats = limiter(5, 10_000);
  const asks = limiter(10, 60_000);
  const guests = limiter(30, 60_000);
  const reactions = limiter(60, 10_000);
  const ballots = limiter(120, 60_000);

  const matchOf = (req: Request) => {
    const m = matches.get(String(req.params.id));
    if (!m) throw new Fail(404, "There is no match with that id.");
    return m;
  };
  const signedIn = async (req: Request): Promise<User> => {
    const who = await userOf(db, req.get("authorization"));
    if (!who) throw new Fail(401, "Sign in first.");
    return who.user;
  };

  // shortcut: one vote per device, by a random id in a cookie. Clearing cookies allows another; accounts would stop that.
  const voterOf = (req: Request) => req.get("cookie")?.match(/(?:^|;\s*)krikbuzz_voter=([0-9a-f-]{36})(?:;|$)/)?.[1];

  api.get("/matches/:id/vote", async (req, res) => {
    const m = matchOf(req);
    res.json({ choice: await m.voteOf(voterOf(req)), votes: await m.votes() });
  });
  api.post("/matches/:id/vote", async (req, res) => {
    const m = matchOf(req);
    const { team } = read(Vote, req.body);
    if (!ballots(req.ip ?? "")) throw new Fail(429, "Too many votes from here. Wait a minute and try again.");
    const voter = voterOf(req) ?? randomUUID();
    await m.vote(voter, team);
    res.cookie("krikbuzz_voter", voter, { httpOnly: true, sameSite: "lax", secure: req.secure, maxAge: 365 * 24 * 3600 * 1000 });
    res.json({ choice: team, votes: await m.votes() });
  });
  api.post("/matches/:id/reactions", async (req, res) => {
    const m = matchOf(req);
    const { emoji } = read(Reaction, req.body);
    if (!reactions(req.ip ?? "")) throw new Fail(429, "Slow down a little.");
    await m.react(emoji);
    res.status(204).end();
  });

  api.get("/health", (_req, res) => void res.set("X-Server-Time", String(Date.now())).json({ status: "ok" }));

  api.post("/auth/signup", async (req, res) => {
    if (!accounts(req.ip ?? "")) throw new Fail(429, "Too many attempts. Wait a minute and try again.");
    const b = read(Signup, req.body);
    const user = await signup(db, b.email, b.password, b.name);
    if (!user) throw new Fail(409, "That email already has an account. Sign in instead.");
    res.status(201).json({ token: await startSession(db, user), user });
  });
  api.post("/auth/login", async (req, res) => {
    const b = read(Login, req.body);
    if (!accounts(req.ip ?? "") || !guesses(`${req.ip} ${b.email}`)) throw new Fail(429, "Too many attempts. Wait a minute and try again.");
    const user = await login(db, b.email, b.password);
    if (!user) throw new Fail(401, "Email or password is wrong.");
    res.json({ token: await startSession(db, user), user });
  });
  api.post("/auth/logout", async (req, res) => {
    const who = await userOf(db, req.get("authorization"));
    if (who) await endSession(db, who.token);
    res.status(204).end();
  });
  api.get("/me", async (req, res) => void res.json({ user: await signedIn(req) }));

  api.get("/matches", (_req, res) => void res.json({ matches: [...matches.values()].map((m) => m.overview()) }));
  api.get("/matches/:id", (req, res) => void res.json({ match: matchOf(req).overview() }));
  api.get("/matches/:id/balls", async (req, res) => {
    const m = matchOf(req);
    const since = Since.safeParse(req.query.since ?? 0);
    if (!since.success) throw new Fail(400, "since must be a whole number, 0 or more.");
    res.json({ balls: await m.since(since.data) });
  });

  api.post("/matches/:id/simulate", async (req, res) => {
    const user = await signedIn(req);
    if (user.role !== "admin") throw new Fail(403, "Only a match admin can do this.");
    const m = matchOf(req);
    const { action } = read(z.object({ action: z.enum(["start", "stop"]).default("start") }), req.body ?? {});
    if (o.shared) await m.setRunning(action === "start");
    else if (action === "start") m.start(); // safe to repeat: a running match keeps its one simulator
    else await m.stop();
    res.json({ status: m.running ? "running" : "stopped", match: m.overview() });
  });

  api.post("/matches/:id/predictions", async (req, res) => {
    const user = await signedIn(req);
    const b = read(Prediction, req.body);
    try {
      res.status(201).json({ prediction: await matchOf(req).predict(user.id, b.innings, b.over, BUCKETS.indexOf(b.bucket)) });
    } catch (e) {
      if (e instanceof PredictionClosed || e instanceof PredictionTaken) throw new Fail(409, e.message);
      throw e;
    }
  });
  api.get("/matches/:id/predictions", async (req, res) => {
    const user = await signedIn(req);
    res.json({ open: matchOf(req).openOver() ?? null, predictions: await matchOf(req).predictionsOf(user.id) });
  });
  api.get("/matches/:id/leaderboard", async (req, res) => void res.json({ leaderboard: await matchOf(req).leaderboard() }));

  api.get("/matches/:id/chat", async (req, res) => void res.json({ messages: await matchOf(req).chat() }));
  api.post("/matches/:id/chat", async (req, res) => {
    const user = await signedIn(req);
    const m = matchOf(req);
    const { text } = read(Text, req.body);
    if (!chats(user.id) || (o.shared && !(await m.reserveChat(user.id)))) throw new Fail(429, "You can send 5 messages every 10 seconds. Wait a moment.");
    const reason = rules(text) ?? ((await ai?.allows(text)) === false ? "That message isn't suitable for this chat, so it wasn't sent." : undefined);
    if (reason) throw new Fail(422, reason);
    res.status(201).json({ message: await m.say(user, text) });
    // After the fan's own message is on screen; waitUntil keeps a hosted function alive until the reply is stored.
    waitUntil(m.reply(text).catch((e) => console.warn("Chat reply failed", e instanceof Error ? e.message : e)));
  });

  api.post("/matches/:id/ask", async (req, res) => {
    const m = matchOf(req);
    const { question } = read(Question, req.body);
    const who = await userOf(db, req.get("authorization"));
    if (!(who ? asks(who.user.id) : guests(req.ip ?? ""))) throw new Fail(429, "That's a lot of questions. Wait a minute and ask again.");
    const words = pickByWords(question);
    const pick = (await ai?.pick(question)) ?? words;
    res.json({ answer: answer(m, pick) });
  });

  api.use(() => {
    throw new Fail(404, "There is nothing at this address.");
  });
  app.use("/api", api);
  app.use("/api", (e: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
    // Express marks a request it could not read (bad address, encoding or JSON) with a 4xx status of its own.
    const status = e.status && e.status >= 400 && e.status < 500 ? e.status : 500;
    if (status === 500) console.error(e);
    res.status(status).json({ error: e instanceof Fail ? e.message : status === 500 ? "Something went wrong on our side. Try again." : e.type === "entity.parse.failed" ? "Send valid JSON." : status === 413 ? "That is too large." : "That request could not be read." });
  });
  if (o.pages) app.use((req, res) => void o.pages!(req, res));

  const server = createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  server.on("upgrade", (req, socket, head) => {
    socket.on("error", () => socket.destroy()); // a phone that hangs up mid-handshake
    let url: URL;
    try {
      url = new URL(req.url ?? "/", "http://x");
    } catch {
      return void socket.destroy(); // for example "//"
    }
    // Only Next's live reload, in development, uses any other address; left open it would hang for ever.
    if (url.pathname !== "/ws") return o.pages && process.env.NODE_ENV !== "production" ? undefined : void socket.destroy();
    const m = matches.get(url.searchParams.get("matchId") ?? "");
    const since = Since.safeParse(url.searchParams.get("since") ?? m?.runStart ?? 0);
    if (!m || !since.success) return void socket.end(`HTTP/1.1 ${m ? "400 Bad Request" : "404 Not Found"}\r\nConnection: close\r\n\r\n`);
    wss.handleUpgrade(req, socket, head, (ws) => void m.join(ws, since.data));
  });
  const beat = setInterval(() => demo.heartbeat(), 25_000);

  return {
    server,
    demo,
    async close() {
      clearInterval(beat);
      await demo.stop();
      demo.dropAll();
      wss.close();
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
    },
  };
}
