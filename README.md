# Krikbuzz Live

A live cricket score that updates itself. Five tabs: Today (score, schedule, points table), Live room (chat, reactions, history, Ask, the big moment), Vote, Creators and Me (account, recap, alerts). Fans can predict the runs in each over, climb a leaderboard, chat, and ask questions about the match.
The match is simulated with made-up teams and players, and starts again when it ends.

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

One Node process serves the website, the API and the live connection (`web/server/`).

1. The simulator bowls a ball every 2.5 seconds. The ball is stored first, then sent to everyone, so what fans see is always on record.
2. Each ball has a number, `seq`, that only goes up. A phone that drops out reconnects with the last number it saw and receives everything after it, in order, before live balls continue.
3. Predictions and balls lock the same database row, so a prediction can't slip in after an over starts.
4. Claude is optional. It writes one commentary line per ball, reads questions and checks chat. Each line is checked against the ball before it is shown. A fixed template appears first and stays if Claude is slow, wrong or off.
5. For Ask, Claude only chooses which lookup answers the question. Code works out the answer from the stored balls.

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

## Put it online

It needs a host that keeps a Node process running and allows WebSockets, plus PostgreSQL. Run one copy only (see limits).

- Folder `web`, build `npm ci --include=dev && npm run build`, start `npm start`, health check `/api/health`
- Settings: `NODE_ENV=production`, `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ANTHROPIC_API_KEY` if you want AI. The host sets `PORT`.

## Known limits

- One server process. A second copy would need a shared lock for the simulator, and Redis to pass balls and rate limits between them.
- The demo keeps the balls of the last six matches. Points are kept for good.
- The innings rules are simplified: no runs off the bat on a no-ball, and no extra runs on a wide.
- The Scorer, Creator dashboard and most of the Overlay are prototypes and are not connected to this server. Votes on the overlay and the /vote page are real.
- The schedule, points table and creator profiles are sample data. Creator rooms have no video.
- Match alerts work only while the app is open in the background; there is no push server.
- Reaction counts restart when the server restarts.
- The newer screens are in English only.
- The Tamil and Tanglish text needs a check by a Tamil speaker.

Design notes are in [DESIGN.md](DESIGN.md).
