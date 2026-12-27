# Krikbuzz Live architecture

## Request and delivery paths

```mermaid
flowchart TD
  Fan[Next.js fan client] -->|HTTPS /api/*| API[Express API]
  Fan <-->|WebSocket /ws| Hub[Match connections and replay]
  API -->|Auth, picks, votes, chat| DB[(Neon PostgreSQL)]
  API -->|Check for a due ball| Match[Demo simulator]
  Hub -->|Check while connected| Match
  Match -->|Lock match, store ball, settle picks| DB
  DB -->|Ordered replay and worker updates| Hub
  Match -->|Broadcast after commit| Hub
  Match -->|Ball facts| AI[Meta Model API]
  API -->|Classify question or moderate chat| AI
  AI -->|Structured output| Checks[Schema and application checks]
  Checks -->|Lookup or verdict| API
  Checks -->|Accepted commentary| DB
```

The production site serves three paths on the same domain. Next.js renders the UI, [the API adapter](web/pages/api/%5B...path%5D.ts) forwards HTTP requests to Express, and [the socket route](web/app/ws/route.ts) upgrades connections. The persistent Node entry point in [server/index.ts](web/server/index.ts) runs the same match engine with a continuous timer.

## Data model

[Database schema](web/server/db.ts) · [Match logic](web/server/match.ts) · [Cricket rules](web/lib/cricket.ts)

| Table | Key | Stored state |
| --- | --- | --- |
| users | id, unique email | Name, role and salted scrypt password hash |
| sessions | token_hash | User reference and seven-day expiry |
| matches | id | Title, last committed sequence and simulation state |
| balls | match_id, seq | Match run, innings, over, delivery JSON, commentary and source |
| predictions | user_id, match_id, run, innings, over | Selected bucket, actual runs and points |
| chat | id | Match, fan, text and time |
| chat_limits | user_id | Recent chat attempts for the shared rolling limit |
| votes | match_id, voter | Current team choice per device cookie |
| fan_events | match_id | Reaction totals and revision for worker synchronization |

The public match ID stays `demo`. Each new game increments `run`, while `seq` continues increasing. A wide or no-ball gets its own sequence without advancing the legal-ball count. The scorecard derives overs, batting figures and run rate from deliveries. The database retains six games of balls and preserves prediction points.

## What happens during a match

1. **Delivery.** The simulator targets one ball every 2.5 seconds. A transaction locks the match row and checks the prior sequence. The winner inserts the delivery, advances the cursor and settles any completed over. Other workers reload if they lose the race. Broadcast follows commit.
2. **Reconnect.** For example, a fan who saw ball 41 sends `/ws?matchId=demo&since=41`. The server registers the socket, buffers new deliveries, retrieves stored sequences above 41 in ascending order, then drains the buffer. If 43 arrived in both lists, the last-sent cursor suppresses the duplicate. The live marker ends replay. The HTTP balls endpoint supports the same cursor.
3. **Prediction.** The same row lock serializes a pick with the first delivery, including an illegal ball. A composite primary key prevents repeat entries. Settlement updates only unscored predictions. An exact bucket earns 10 points, an adjacent one earns 3, and the remaining bucket earns 0.
4. **Identity and chat.** Signup assigns the fan role. The API checks the bearer session and server-side role for simulation controls. Chat allows five attempts per fan per ten seconds. Local rules and the AI verdict run before storage. Blocked messages return 422. Accepted messages persist and reach other workers through the database.

## AI boundaries

[Provider integration](web/server/ai.ts) · [Question lookups](web/server/ask.ts) · [Chat rules](web/server/moderate.ts)

The score is available immediately with template commentary. A background request sends the recorded ball facts to Meta. Schema and grounding checks reject detected mismatches in names, numbers and events. Accepted text is stored against the ball sequence. Timeouts, failed checks or exhausted budgets leave the template in place. The checks cannot guarantee every word of generated prose is accurate.

Ask accepts a restricted lookup name and optional player or over. Application code computes results from recorded balls. Unsupported questions receive a refusal. If the provider is unavailable, Ask uses keyword matching and chat uses local rules. The README lists the setup and validation commands.

## Deployment trade-offs

- **Idle time.** Vercel workers check the database every 250 ms while viewers are connected. HTTP traffic also checks for a due ball. A completely idle deployment can pause. Continuous play with zero traffic requires the persistent Node process or an independently running simulator.
- **Scale.** PostgreSQL coordinates replay and concurrent writes without a separate message broker. At 100,000 fans, measure outbound bandwidth, socket queues, database polling and reconnect bursts. A next step would be one elected simulator, a Redis channel for committed events, multiple socket workers and PostgreSQL replay for gaps. Viewer counts and AI budgets currently apply per worker.
- **Evidence.** The public deployment test recorded all 400 expected updates across 50 clients and verified three-ball replay. Its conservative latency bound was 584 ms in that run. This measures one test window. It does not establish capacity at 100,000 fans.
