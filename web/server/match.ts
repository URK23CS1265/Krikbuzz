// One live match: bowls, stores, settles predictions, and keeps every connected fan in step.
import { randomBytes } from "node:crypto";
import type { WebSocket } from "ws";
import { isLegal, summarize } from "../lib/cricket.ts";
import { teams, type TeamCode } from "../lib/match.ts";
import type { Ai } from "./ai.ts";
import { answer, chatFacts, looksLikeQuestion, pickByWords } from "./ask.ts";
import { hashPassword } from "./auth.ts";
import type { Db } from "./db.ts";
import { ballFacts, nextBall, openOver, position, sides, templateLine, type LiveBall } from "../lib/simulator.ts";

const BOT_ID = "00000000-0000-4000-8000-00000000a111";
export const BUCKETS = ["0-5", "6-10", "11+"] as const;
export const bucketOf = (runs: number) => (runs <= 5 ? 0 : runs <= 10 ? 1 : 2);
const KEEP_RUNS = 6; // the demo loops for ever, so balls of older matches are removed. Points are kept.
const MAX_BEHIND = 1_000_000; // bytes waiting for one slow phone before it is cut off to reconnect and replay

type Client = { socket: WebSocket; alive: boolean };
type Row = { data: LiveBall; commentary: string | null; commentary_by: "ai" | "template" | null };
const toBall = (r: Row): LiveBall => ({ ...r.data, ...(r.commentary && { commentary: r.commentary, commentaryBy: r.commentary_by ?? "template" }) });

export const EMOJI = ["heart", "clap", "fire", "cheer"] as const;
export type Emoji = (typeof EMOJI)[number];

export class PredictionClosed extends Error {}
export class PredictionTaken extends Error {}

export class Match {
  id: string;
  private db: Db;
  private ai: Ai | undefined;
  private everyMs: number;
  private random: () => number;
  private clients = new Set<Client>();
  /** Balls of the match being played now. The database is the record; this is its working copy. */
  private balls: LiveBall[] = [];
  private lastSeq = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private bowling: Promise<unknown> = Promise.resolve();
  running = false;
  private starts = 0; // a pause and start during a slow ball must not leave two timers bowling
  // shortcut: reaction counts live in memory and restart with the server; store them if they must survive a deploy.
  private reactions: Record<Emoji, number> = { heart: 0, clap: 0, fire: 0, cheer: 0 };
  private telling: ReturnType<typeof setTimeout> | undefined;
  private counting: ReturnType<typeof setTimeout> | undefined;

  constructor(id: string, db: Db, ai: Ai | undefined, everyMs: number, random = Math.random) {
    this.id = id;
    this.db = db;
    this.ai = ai;
    this.everyMs = everyMs;
    this.random = random;
  }

  async load() {
    await this.db.query("insert into matches (id, title) values ($1, $2) on conflict (id) do nothing", [this.id, `${teams.VAI.name} v ${teams.MEL.name}`]);
    const [m] = await this.db.query<{ last_seq: number }>("select last_seq from matches where id = $1", [this.id]);
    const rows = await this.db.query<Row>("select data, commentary, commentary_by from balls where match_id = $1 and run = (select max(run) from balls where match_id = $1) order by seq", [this.id]);
    this.balls = rows.map(toBall);
    this.lastSeq = this.balls.at(-1)?.seq ?? m.last_seq;
  }

  // Vercel can send HTTP and sockets to different workers. Only one poll per
  // worker runs at a time. The row lock in bowlOne arbitrates competing ticks.
  private syncing?: Promise<void>;
  private shared = false;
  private chatCursor = -1;
  private revision = -1;

  enableSync() {
    this.shared = true;
    const follow = () => {
      if (this.watching) void this.sync().catch(() => console.warn("Retrying match sync"));
      this.timer = setTimeout(follow, 250);
      this.timer.unref();
    };
    follow();
  }

  async setRunning(running: boolean) {
    await this.db.query("update matches set simulating=$2 where id=$1", [this.id, running]);
    this.running = running;
  }

  sync() {
    return this.syncing ??= this.refresh().finally(() => { this.syncing = undefined; });
  }

  private async refresh() {
    const [state] = await this.db.query<{ last_seq: number; simulating: boolean; chat: number; revision: number; lines: { seq: number; text: string }[] | null }>(
      `select last_seq, simulating, coalesce((select revision from fan_events where match_id=$1),0) as revision, coalesce((select max(id) from chat where match_id=$1),0) as chat,
        (select json_agg(json_build_object('seq',seq,'text',commentary)) from balls
         where match_id=$1 and seq > matches.last_seq-5 and commentary_by='ai') as lines
       from matches where id=$1`, [this.id]);
    for (const line of state.lines ?? []) {
      const ball = this.balls.findLast(b => b.seq === line.seq);
      if (!ball || ball.commentaryBy === "ai") continue;
      ball.commentary = line.text;
      ball.commentaryBy = "ai";
      this.send({ type: "commentary", ballSeq: line.seq, text: line.text, by: "ai" });
    }
    if (this.running !== state.simulating) {
      this.running = state.simulating;
      this.send({ type: "status", running: this.running });
    }
    if (state.last_seq > this.lastSeq) {
      for (const ball of await this.since(this.lastSeq)) {
        if (this.balls.at(-1)?.run !== ball.run) this.balls = [];
        this.balls.push(ball);
        this.lastSeq = ball.seq;
        this.send(ball);
        if (isLegal(ball) && ball.ball === 6) {
          const over = this.balls.filter(b => b.innings === ball.innings && b.over === ball.over);
          const runs = over.reduce((n,b) => n + b.runs, 0);
          this.send({ type: "over", run: ball.run, innings: ball.innings, over: ball.over, runs, wickets: over.filter(b => b.wicket).length, bucket: BUCKETS[bucketOf(runs)] });
          this.send({ type: "leaderboard", leaders: await this.leaderboard() });
        }
      }
    }
    if (state.revision !== this.revision && state.revision > 0) {
      const [fan] = await this.db.query<{ reactions: Record<Emoji, number> }>("select reactions from fan_events where match_id=$1", [this.id]);
      this.reactions = fan.reactions;
      this.send(this.room());
      this.send({ type: "votes", votes: await this.votes() });
    }
    this.revision = state.revision;
    if (this.chatCursor >= 0 && state.chat > this.chatCursor && this.watching) {
      for (const message of await this.chat()) if (message.id > this.chatCursor) this.send({ type: "chat", message });
    }
    this.chatCursor = state.chat;
    const last = this.balls.at(-1);
    if (this.running && (!last || Date.now() - Date.parse(last.at) >= this.everyMs)) {
      await this.bowl().catch(e => {
        if (!String(e.message).startsWith("expected ball")) throw e;
      });
    }
  }

  // ---------- the feed ----------
  start() {
    if (this.running) return;
    this.running = true;
    const mine = ++this.starts;
    this.send({ type: "status", running: true });
    // shortcut: one server bowls. Running several needs a lock (pg_advisory_lock) and Redis to pass balls between them.
    const tick = () => {
      const due = Date.now() + this.everyMs;
      this.timer = setTimeout(() => void this.bowl().catch((e) => console.error("ball not stored:", e.message)).finally(() => this.running && mine === this.starts && tick()), Math.max(due - Date.now(), 0));
    };
    void this.bowl().catch((e) => console.error("ball not stored:", e.message));
    tick();
  }

  async stop() {
    this.running = false;
    clearTimeout(this.timer);
    await this.bowling.catch(() => {});
    if (!this.running) this.send({ type: "status", running: false });
  }

  /** Stores the next ball, then tells everyone. One at a time, so sequence numbers have no gaps. */
  bowl(): Promise<LiveBall> {
    const next = this.bowling.catch(() => {}).then(() => this.bowlOne()).catch(async (e) => {
      await this.catchUp();
      throw e;
    });
    this.bowling = next;
    return next;
  }

  /** After a failure the record may hold balls this server doesn't know: another copy ran during a deploy, or a reply was lost. */
  private async catchUp() {
    const from = this.lastSeq;
    await this.load();
    for (const b of await this.since(from)) this.send(b);
  }

  private async bowlOne() {
    const ball = nextBall(this.id, this.balls, this.lastSeq + 1, this.random);
    ball.commentary = templateLine(ball);
    ball.commentaryBy = "template";
    const newRun = ball.run !== this.balls.at(-1)?.run;
    const balls = newRun ? [ball] : [...this.balls, ball];
    const innings = balls.filter((b) => b.innings === ball.innings);
    const over = innings.filter((b) => b.over === ball.over);
    const overDone = isLegal(ball) && ball.ball === 6;
    const inningsDone = summarize(innings, teams[ball.batting].order, ball.target).done;
    const settles = overDone || inningsDone;
    const actual = over.reduce((n, b) => n + b.runs, 0);

    await this.db.tx(async (q) => {
      // Predictions take the same lock, so none can slip in once the first ball of an over (even a wide) is stored.
      const [m] = await q<{ last_seq: number }>("select last_seq from matches where id = $1 for update", [this.id]);
      if (m.last_seq !== ball.seq - 1) throw new Error(`expected ball ${m.last_seq + 1}, had ${ball.seq}`);
      const { commentary, commentaryBy, ...data } = ball;
      await q("insert into balls (match_id, seq, run, innings, over, data, commentary, commentary_by) values ($1, $2, $3, $4, $5, $6, $7, $8)", [this.id, ball.seq, ball.run, ball.innings, ball.over, JSON.stringify(data), commentary, commentaryBy]);
      await q("update matches set last_seq = $2 where id = $1", [this.id, ball.seq]);
      // An over cut short by the end of an innings counts the runs that were scored in it.
      if (settles) {
        await q("update predictions set actual = $5, points = case abs(bucket - $6) when 0 then 10 when 1 then 3 else 0 end where match_id = $1 and run = $2 and innings = $3 and over = $4 and points is null", [this.id, ball.run, ball.innings, ball.over, actual, bucketOf(actual)]);
      }
      if (newRun) {
        await q("delete from balls where match_id = $1 and run <= $2", [this.id, ball.run - KEEP_RUNS]);
      }
      // The innings ended early, so picks for overs that will never be bowled don't count.
      if (inningsDone) await q("delete from predictions where match_id = $1 and run = $2 and innings = $3 and points is null", [this.id, ball.run, ball.innings]);
    });

    this.lastSeq = ball.seq;
    this.balls = balls;
    this.send(ball);
    if (settles) {
      this.send({ type: "over", run: ball.run, innings: ball.innings, over: ball.over, runs: actual, wickets: over.filter((b) => b.wicket).length, bucket: BUCKETS[bucketOf(actual)] });
      this.send({ type: "leaderboard", leaders: await this.leaderboard() });
    }
    void this.comment(ball); // never awaited: the score does not wait for words
    return ball;
  }

  private async comment(ball: LiveBall) {
    if (!this.ai || (!this.shared && this.clients.size === 0)) return;
    const line = await this.ai.commentary(ballFacts(ball)).catch(() => undefined);
    if (!line) return;
    ball.commentary = line;
    ball.commentaryBy = "ai";
    await this.db.query("update balls set commentary = $3, commentary_by = 'ai' where match_id = $1 and seq = $2", [this.id, ball.seq, line]).catch(() => {});
    this.send({ type: "commentary", ballSeq: ball.seq, text: line, by: "ai" });
  }

  async since(seq: number) {
    return (await this.db.query<Row>("select data, commentary, commentary_by from balls where match_id = $1 and seq > $2 order by seq", [this.id, seq])).map(toBall);
  }

  /** Where the match being played now begins, for a fan who has never watched. */
  get runStart() {
    return (this.balls[0]?.seq ?? this.lastSeq + 1) - 1;
  }

  /**
   * Joins a fan without a gap or a repeat: new balls are held back while the missed ones are read and sent in order,
   * then the held ones follow, and from there everything is live.
   */
  async join(socket: WebSocket, since: number) {
    let held: LiveBall[] | undefined = [];
    let last = since;
    const client: Client & { push?: (m: object) => void } = { socket, alive: true };
    const push = (m: object) => socket.readyState === 1 && socket.send(JSON.stringify(m));
    const ballOnce = (b: LiveBall) => {
      if (b.seq <= last) return;
      last = b.seq;
      push(b);
    };
    client.push = (m) => ("type" in m && m.type === "ball" ? (held ? held.push(m as LiveBall) : ballOnce(m as LiveBall)) : push(m));
    this.clients.add(client);
    socket.on("pong", () => (client.alive = true));
    socket.on("message", () => {}); // the feed is one way
    socket.on("error", () => socket.terminate());
    socket.on("close", () => (this.clients.delete(client), this.tellRoom()));
    try {
      for (const b of await this.since(since)) ballOnce(b);
      held.forEach(ballOnce);
      held = undefined;
      push({ type: "live", lastSeq: this.lastSeq, everyMs: this.everyMs, running: this.running });
      push(this.room());
      this.tellRoom();
    } catch {
      socket.close(1011, "replay failed");
    }
  }

  private send(message: object) {
    for (const c of this.clients) {
      if (c.socket.bufferedAmount > MAX_BEHIND) c.socket.terminate();
      else (c as Client & { push: (m: object) => void }).push(message);
    }
  }

  /** Finds phones that vanished without saying goodbye. */
  heartbeat() {
    for (const c of this.clients) {
      if (!c.alive) c.socket.terminate();
      c.alive = false;
      if (c.socket.readyState === 1) c.socket.ping();
    }
  }

  get watching() {
    return this.clients.size;
  }

  dropAll() {
    clearTimeout(this.telling);
    clearTimeout(this.counting);
    for (const c of this.clients) c.socket.close(1012, "restarting");
  }

  // ---------- reading the match ----------
  now() {
    const last = this.balls.at(-1);
    const innings = last?.innings ?? 1;
    const of = (n: 1 | 2) => this.balls.filter((b) => b.innings === n);
    const target = innings === 2 ? last?.target : undefined;
    return {
      run: last?.run ?? 1,
      innings,
      target,
      first: { team: sides(1).batting, balls: of(1), summary: summarize(of(1), teams[sides(1).batting].order) },
      second: innings === 2 ? { team: sides(2).batting, balls: of(2), summary: summarize(of(2), teams[sides(2).batting].order, target) } : undefined,
    };
  }

  overview() {
    const n = this.now();
    const s = n.second ?? n.first;
    return {
      id: this.id,
      title: `${teams.VAI.name} v ${teams.MEL.name}`,
      status: this.running ? "live" : "paused",
      format: "T20",
      teams: Object.values(teams).map(({ code, name }) => ({ code, name })),
      innings: n.innings,
      batting: teams[s.team].name,
      score: { runs: s.summary.runs, wickets: s.summary.wickets, overs: `${Math.floor(s.summary.legal / 6)}.${s.summary.legal % 6}` },
      target: n.target ?? null,
      lastSeq: this.lastSeq,
      watching: this.watching,
    };
  }

  // ---------- predictions ----------
  /** The over a fan can predict now: the first one with no ball in it yet. */
  openOver() {
    return openOver(this.balls);
  }

  async predict(userId: string, innings: number, over: number, bucket: number) {
    const row = await this.db.tx(async (q) => {
      await q("select 1 from matches where id = $1 for update", [this.id]);
      const [last] = await q<{ run: number; innings: number; over: number }>("select run, innings, over from balls where match_id = $1 order by seq desc limit 1", [this.id]);
      // Read inside the lock: the over must still be ahead of the last stored ball.
      const p = position(this.balls);
      const run = p.run;
      const behind = last && last.run === run && (innings < last.innings || (innings === last.innings && over <= last.over));
      if (behind || innings < p.innings) throw new PredictionClosed(`Over ${over} has already started.`);
      const [made] = await q("insert into predictions (user_id, match_id, run, innings, over, bucket) values ($1, $2, $3, $4, $5, $6) on conflict do nothing returning over", [userId, this.id, run, innings, over, bucket]);
      if (!made) throw new PredictionTaken(`You have already predicted over ${over}.`);
      return { run, innings, over, bucket: BUCKETS[bucket], points: null };
    });
    return row;
  }

  async predictionsOf(userId: string) {
    const rows = await this.db.query<{ run: number; innings: number; over: number; bucket: number; points: number | null; actual: number | null }>("select run, innings, over, bucket, points, actual from predictions where match_id = $1 and user_id = $2 order by run desc, innings desc, over desc limit 40", [this.id, userId]);
    return rows.map((r) => ({ ...r, bucket: BUCKETS[r.bucket] }));
  }

  async leaderboard() {
    const rows = await this.db.query<{ id: string; name: string; points: number; exact: number; attempts: number }>(
      `select u.id, u.name, coalesce(sum(p.points), 0)::int as points, count(*) filter (where p.points = 10)::int as exact, count(p.points)::int as attempts
       from predictions p join users u on u.id = p.user_id where p.match_id = $1 group by u.id, u.name
       order by points desc, exact desc, attempts asc, u.name limit 100`, [this.id]);
    // Equal records share a rank.
    let rank = 0;
    return rows.map((r, i) => {
      const above = rows[i - 1];
      if (!above || above.points !== r.points || above.exact !== r.exact || above.attempts !== r.attempts) rank = i + 1;
      return { rank, ...r };
    });
  }

  // ---------- the room: who is watching, reactions, votes ----------
  room() {
    return { type: "room" as const, watching: this.clients.size, reactions: this.reactions };
  }

  /** Changes are gathered for a moment, so a busy room gets a few messages a second, not one for each tap. */
  private tellRoom() {
    this.telling ??= setTimeout(() => {
      this.telling = undefined;
      this.send(this.room());
    }, 400);
  }

  private async recordEvent(emoji?: Emoji) {
    await this.db.query(`insert into fan_events (match_id) values ($1) on conflict do nothing`, [this.id]);
    await this.db.query(`update fan_events set revision = revision+1, reactions = case
      when $2::text is null then reactions
      else jsonb_set(reactions, array[$2::text], to_jsonb((reactions->>$2::text)::int + 1)) end where match_id=$1`,
    [this.id, emoji ?? null]);
  }

  async react(emoji: Emoji) {
    if (this.shared) return this.recordEvent(emoji);
    this.reactions[emoji]++;
    this.tellRoom();
  }

  async vote(voter: string, team: TeamCode) {
    await this.db.query("insert into votes (match_id, voter, team) values ($1, $2, $3) on conflict (match_id, voter) do update set team = $3", [this.id, voter, team]);
    if (this.shared) return this.recordEvent();
    this.counting ??= setTimeout(async () => {
      this.counting = undefined;
      await this.votes().then((votes) => this.send({ type: "votes", votes }), (e) => console.error("votes not sent:", e.message));
    }, 400);
  }

  async votes() {
    const rows = await this.db.query<{ team: TeamCode; n: number }>("select team, count(*)::int as n from votes where match_id = $1 group by team", [this.id]);
    const totals = Object.fromEntries(Object.keys(teams).map((t) => [t, 0])) as Record<TeamCode, number>;
    for (const r of rows) totals[r.team] = r.n;
    return totals;
  }

  async voteOf(voter: string | undefined) {
    if (!voter) return null;
    const [row] = await this.db.query<{ team: TeamCode }>("select team from votes where match_id = $1 and voter = $2", [this.id, voter]);
    return row?.team ?? null;
  }

  // ---------- chat ----------
  // Serialize the rolling chat window across all HTTP workers.
  async reserveChat(id: string) {
    return this.db.tx(async q => {
      await q("insert into chat_limits (user_id) values ($1) on conflict do nothing", [id]);
      await q("select 1 from chat_limits where user_id=$1 for update", [id]);
      const rows = await q(`update chat_limits set attempts = array_append(
        array(select t from unnest(attempts) t where t > now() - interval '10 seconds'), now())
        where user_id=$1 and (select count(*) from unnest(attempts) t where t > now() - interval '10 seconds') < 5
        returning user_id`, [id]);
      return rows.length === 1;
    });
  }

  async say(user: { id: string; name: string }, text: string) {
    const [row] = await this.db.query<{ id: number; at: Date }>("insert into chat (match_id, user_id, text) values ($1, $2, $3) returning id, at", [this.id, user.id, text]);
    const message = { id: row.id, userId: user.id, name: user.name, text, at: new Date(row.at).toISOString() };
    if (!this.shared) this.send({ type: "chat", message });
    return message;
  }

  private botReady = false;

  /** Krikbuzz AI answers a fan in the chat. It is stored like any message, so every worker and screen shows it. */
  async reply(text: string) {
    let line = await this.ai?.reply(text, chatFacts(this));
    if (!line && looksLikeQuestion(text)) {
      const pick = pickByWords(text);
      if (pick.lookup !== "none") line = answer(this, pick);
    }
    if (!line) return;
    if (!this.botReady) {
      // A fixed id and an address nobody can sign up with, and a password nobody knows; fans can't take the name (see allowedName).
      await this.db.query("insert into users (id, email, name, pass) values ($1, 'krikbuzz-ai', 'Krikbuzz AI', $2) on conflict do nothing", [BOT_ID, await hashPassword(randomBytes(32).toString("hex"))]);
      this.botReady = true;
    }
    return this.say({ id: BOT_ID, name: "Krikbuzz AI" }, line);
  }

  async chat() {
    const rows = await this.db.query<{ id: number; userId: string; name: string; text: string; at: Date }>('select c.id, c.user_id as "userId", u.name, c.text, c.at from chat c join users u on u.id = c.user_id where c.match_id = $1 order by c.id desc limit 50', [this.id]);
    return rows.reverse().map((r) => ({ ...r, at: new Date(r.at).toISOString() }));
  }
}
