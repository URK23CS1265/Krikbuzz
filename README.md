# Krikbuzz Live

[Open the live demo](https://krikbuzz-wheat-psi.vercel.app) · [API health](https://krikbuzz-wheat-psi.vercel.app/api/health)

Open the live match to see the score, current over, batters and bowler. Switch between Commentary, Scorecard, Chat and Ask the match. Predict the next over and follow the leaderboard beside the score on desktop or use Predict on mobile. Today, Creators and Me hold the extras.

In browsers with speech recognition, the microphone in Ask fills an editable draft. Check the names and press Ask to send. The browser may process audio through its speech service. Use localhost or HTTPS and allow microphone access. Typed questions work independently of speech recognition.

The match is simulated with made-up teams and players, and starts again when it ends.

## Reviewer guide

[Architecture diagram, data model and trade-offs](ARCHITECTURE.md) · [Environment template](web/.env.example)

**Test logins.** Viewing the score and asking questions are open to guests. To try chat and predictions, select **Sign in → Create account** and register a fresh fan with a unique email and a password of at least eight characters. Use the same credentials to log back in. There is no shared production password. For local admin testing, set your own `ADMIN_EMAIL` and `ADMIN_PASSWORD` before starting the server. Automated tests create their own isolated accounts.

### Feature status

| Feature | Status |
| --- | --- |
| Fan signup, login and server-side roles | Implemented. Admin setup requires environment variables. |
| Live scoring, WebSocket delivery and replay | Verified with 50 clients on Vercel. Zero-traffic simulation requires a persistent process. |
| Predictions, leaderboard and moderated chat | Implemented with PostgreSQL persistence. |
| Commentary and Ask | Meta enabled with fallback templates and keyword lookups. AI coverage varies with provider responses and limits. |
| Voice input | Browser dependent. Tested with simulated dictation. |
| Redis fan-out, AI innings summary, offline PWA and server push | Not implemented. |

### AI usage log

| Use | Contribution | Verification |
| --- | --- | --- |
| Development with OpenAI Codex | Assisted with the match-centre redesign, voice input, provider integration, shared worker logic, testing, deployment and documentation. | Type checking, production builds, browser checks and 27 automated tests. |
| Runtime Meta Muse Ember | Drafts commentary, selects match lookups and classifies chat. | Tested real provider responses, stored AI commentary, a live score question and blocked chat. |
| Optional Claude integration | Alternative provider selected through server configuration. | The public deployment uses Meta. |

## Run it

You need Node 24 or newer. Nothing else: without a database address it uses an embedded PostgreSQL in `web/.data`.

```powershell
npm --prefix web install
```
```powershell
npm --prefix web run build
```
```powershell
npm --prefix web start
```

Open http://localhost:3100. `/screens` lists the creator tools, which are still prototypes. `npm --prefix web run dev` runs it with live reload.

To be a match admin or to turn on AI, copy `web/.env.example` to `web/.env` and fill it in. The file is ignored by Git.
For Meta, set `META_API_KEY` and optionally `META_MODEL` (default `muse-ember-1.1`). Meta takes priority when both providers are configured. Only match facts, submitted questions and chat text are sent to the configured provider.

For Claude: `ant auth login` and `ANTHROPIC_PROFILE=default`, or set `ANTHROPIC_API_KEY` (ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart).

## Test it

`npm --prefix web test` starts a real server on a free port with an in-memory PostgreSQL and checks (set `TEST_DATABASE_URL` to an empty database to use that instead):

- accounts, and that nobody can make themselves an admin
- ball numbers without gaps or repeats after a dropped connection, a new match and a server restart
- 50 fans connected at once receiving the same balls, each within a second
- predictions closing on the first ball (even a wide), one per over, scored once
- one vote per device that can be changed, and reaction counts reaching the room
- the chat limit, blocked abuse, and "Bumrah killed him" allowed
- Ask answering from the match and refusing the rest
- slow AI never delaying a ball, and AI lines with invented facts being thrown away

`npm --prefix web run typecheck` checks the types.

## How it works

In local or persistent hosting, one Node process serves the website, the API and the live connection (`web/server/`).

1. The simulator bowls a ball every 2.5 seconds. The ball is stored first, then sent to everyone, so what fans see is always on record.
2. Each ball has a number, `seq`, that only goes up. A phone that drops out reconnects with the last number it saw and receives everything after it, in order, before live balls continue.
3. Predictions and balls lock the same database row, so a prediction can't slip in after an over starts.
4. Meta or Claude is optional. It writes one commentary line per ball, reads questions and checks chat. Each line is checked against the ball before it is shown. A fixed template appears first and stays if the provider is slow, wrong or off.
5. For Ask, the model only chooses which lookup answers the question. Code works out the answer from the stored balls.

| Address | Who | What |
|---|---|---|
| `GET /api/health` | anyone | `{"status":"ok"}` |
| `POST /api/auth/signup` `{email, password, name}` | anyone | `{token, user}`, always a fan |
| `POST /api/auth/login` `{email, password}` | anyone | `{token, user}`; send `Authorization: Bearer <token>` |
| `GET /api/matches` | anyone | matches with score and status |
| `GET /api/matches/:id/balls?since=<seq>` | anyone | `{balls: [...]}` |
| `WS /ws?matchId=<id>&since=<seq>` | anyone | balls (`type: "ball"`, with `seq`), then commentary, chat, over and leaderboard messages without `seq` |
| `POST /api/matches/:id/predictions` `{innings, over, bucket}` | signed in | `bucket` is `"0-5"`, `"6-10"` or `"11+"`; overs count from 1. 409 when closed or already picked |
| `GET /api/matches/:id/leaderboard` | anyone | `{leaderboard: [...]}` |
| `POST /api/matches/:id/chat` `{text}` | signed in | 429 after 5 in 10 seconds, 422 when blocked |
| `POST /api/matches/:id/ask` `{question}` | anyone | `{answer}` |
| `GET /api/matches/:id/vote` | anyone | `{choice, votes}` |
| `POST /api/matches/:id/vote` `{team}` | anyone | one vote per device (cookie); posting again moves it |
| `POST /api/matches/:id/reactions` `{emoji}` | anyone | `heart`, `clap`, `fire` or `cheer`; 60 in 10 seconds per address |
| `POST /api/matches/:id/simulate` | admin | starts the match; `{"action":"stop"}` pauses it |

Also: `GET /api/me`, `POST /api/auth/logout`, and `GET` for one match, your predictions and recent chat. Errors are `{"error": "..."}`. The demo match id is `demo`.

## Walkthrough checks

- **Replay.** Disconnect a browser, wait for several balls, then reconnect. In `web/server/match.ts`, `join` registers the socket first, buffers incoming balls during the database read and sends both lists in order. It skips any sequence already sent. Replay is limited to retained matches.
- **Grounding.** Ask for the top scorer, then ask about a future winner. The server uses stored balls to compute the answer. Commentary starts with a template and only changes when an AI line passes the checks in `web/server/ai.ts`. These checks reject known mismatches but cannot prove every generated statement correct.
- **AI readiness.** Check the startup log for Meta or Claude and watch for the AI label on commentary. By default the server budgets 500 commentary requests per UTC day per process and two concurrent requests. At 2.5 seconds per ball, a full day could require 34,560 requests. Review provider capacity and cost before changing `AI_COMMENTARY_PER_DAY`. Without credentials the demo uses templates, rule-based questions and local moderation.
- **100,000 fans.** Start by measuring outbound bandwidth, socket backpressure, event loop delay and replay load during reconnects. On the standalone Node server, a single process handles every socket. To scale, elect one simulator, publish committed deliveries to multiple WebSocket workers, share rate limits and keep ordered database replay for gaps. Repeat the 50-client test against the deployed URL to include network latency.

## Vercel deployment

The linked project builds `web` from `main` with Node 24. Production uses Neon PostgreSQL. Set `DATABASE_URL` and `META_API_KEY` in Vercel. The website, API and socket share a domain. The API uses an Express adapter in `pages/api` and the WebSocket endpoint uses the Vercel upgrade handler in `app/ws`.

The Vercel simulator runs while fans are connected. HTTP requests also check for a due delivery. If all functions go idle, the simulator resumes when traffic returns. For uninterrupted simulation even with zero traffic, use the persistent Node server below. Vercel workers poll the shared cursor every 250 ms while connected. Row locking prevents two workers from storing the same sequence. The browser reconnects with its last sequence when Vercel closes a socket. Chat limits are shared in PostgreSQL. Viewer counts and AI budgets are local to a worker.

To check a live deployment from the repo root after installing dependencies, run:

```sh
node web/server/check-live.mjs https://krikbuzz-wheat-psi.vercel.app
```

This opens 50 sockets, checks eight consecutive deliveries on every client, then reconnects for three missed balls. It uses the server timestamp in the health response to account for local clock skew.

## Persistent Node deployment

It needs a host that keeps a Node process running and allows WebSockets, plus PostgreSQL. Run one copy only (see limits).

- Folder `web`, build `npm ci --include=dev && npm run build`, start `npm start`, health check `/api/health`
- Settings: `NODE_ENV=production`, `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `META_API_KEY` or `ANTHROPIC_API_KEY` for AI. The host sets `PORT`.

## Known limits

- For the persistent Node deployment, run one server process. A second copy would need a shared lock for the simulator, and Redis to pass balls and rate limits between them.
- The demo keeps the balls of the last six matches. Points are kept for good.
- The innings rules are simplified: no runs off the bat on a no-ball, and no extra runs on a wide.
- The Scorer, Creator dashboard and most of the Overlay are prototypes and are not connected to this server. Votes on the overlay and the /vote page are real.
- The schedule, points table and creator profiles are sample data. Creator rooms have no video.
- Match alerts work only while the app is open in the background; there is no push server.
- Standalone reaction counts restart with the server. The Vercel deployment shares them in PostgreSQL.
- The newer screens are in English only.
- The Tamil and Tanglish text needs a check by a Tamil speaker.

Design notes are in [DESIGN.md](DESIGN.md).
