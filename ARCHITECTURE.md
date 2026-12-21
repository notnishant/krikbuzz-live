# Krikbuzz Live — Architecture & Design Trade-offs

## System Diagram

```mermaid
flowchart TB
  subgraph Clients["Mobile-First React PWA Clients"]
    UI["Scoreboard · Feed · Predict · Chat · Ask AI (Voice)"]
    SW["Service Worker (Offline Cache + Web Push)"]
  end

  subgraph Edge["Single-Origin Entry (Render / Nginx)"]
    LB["HTTP + WS Upgrade (/api/* and /ws)"]
  end

  subgraph Cluster["Stateless App Nodes"]
    N1["Node Instance ws-1 (API + WS Hub + Ball Simulator)"]
    N2["Node Instance ws-2 (API + WS Hub — G1 Docker)"]
  end

  subgraph Data["State & AI Services"]
    PG[("PostgreSQL (Neon / Docker)\nSQLite fallback locally")]
    RD[("Redis Pub/Sub & Rate Limits\n(Upstash / Docker)")]
    AI["LLM Adapter\n(Gemini / Groq / OpenRouter + Fallback)"]
  end

  UI <-->|HTTPS + WSS| LB
  SW -.->|Offline snapshot| UI
  LB <--> N1
  LB <--> N2
  N1 <--> PG
  N2 <--> PG
  N1 <-->|krikbuzz:match:*| RD
  N2 <-->|krikbuzz:match:*| RD
  N1 -.->|Async non-blocking| AI
  N1 -.->|Wicket Web Push| SW
```

---

## Data Model

All state lives in 7 normalized relational tables (`server/src/db/schema.sql`):

- **`users`**: `id`, `email` (UNIQUE), `name`, `password_hash` (`salt:scrypt`), `role` (`fan` | `admin`).
- **`matches`**: `id` (`demo`), `total_overs` (10), `game_id` (increments per loop), **`last_seq`** (strictly monotonic per match, never resets), team rosters JSON, `status` (`live` | `innings_break` | `completed`).
- **`balls`**: `match_id`, `game_id`, **`seq` (UNIQUE per match)**, `innings`, `over_num`, `ball_in_over`, `legal_ball_count`, `batter`, `non_striker`, `bowler`, runs/extras/wicket fields, `label`, `score_after`, `overs_after`, `commentary` (populated asynchronously).
- **`predictions`**: `match_id`, `game_id`, `user_id`, `innings`, `over_num`, `bucket` (`0-5` | `6-10` | `11+`), `actual_runs`, `actual_bucket`, `points_awarded`, `UNIQUE(match_id, game_id, user_id, innings, over_num)`.
- **`chat_messages`**: `id`, `match_id`, `user_id`, `text`, `created_at`.
- **`innings_summaries`**: `UNIQUE(match_id, game_id, innings)`, `headline`, `highlights_json` (3 highlights), `source` (`llm` | `fallback`).
- **`push_subscriptions`**: Web Push VAPID endpoints per match for wicket notifications.

### Why `game_id` + monotonic `seq`?

The `demo` match loops forever. Resetting `seq` to `1` would break reconnecting clients holding `since=240`. Instead:
- **`seq` never resets** (`1, 2, 3, ..., 245, 246, ...`) — replay always works across match loops.
- **`game_id` increments** each time a new match begins, scoping the active scorecard and prediction locks cleanly while cumulative leaderboard points remain intact.

---

## Walkthrough Deep Dive 1: How a Reconnecting Fan Gets Every Missed Ball

1. **Atomic sequence assignment:** Every delivery executes inside a DB transaction (`UPDATE matches SET last_seq = last_seq + 1 ... RETURNING last_seq` + `INSERT INTO balls`). Row-level locking prevents duplicate or out-of-order `seq` numbers under concurrent simulator/admin triggers.
2. **Client cursor:** The browser tracks `lastSeqRef.current` for the highest ball `seq` rendered. On reconnect, it opens `/ws?matchId=demo&since=<lastSeq>`.
3. **Buffer → Replay → Flush → Live (`server/src/realtime/wsHub.ts`):**
   - Immediately registers the socket in `state = 'replaying'` with an in-memory `buffer`.
   - Any live pub/sub ball arriving during the DB read is appended to `buffer` instead of skipping ahead.
   - Queries `SELECT * FROM balls WHERE match_id = $1 AND seq > $2 ORDER BY seq ASC`.
   - Streams missed balls in ascending order, updating `client.lastSentSeq`.
   - Flushes buffered live messages whose `seq > client.lastSentSeq` (deduping any overlap with the DB snapshot).
   - Transitions socket to `state = 'live'` and sends `{ type: "replay_done" }`.

**Result:** Zero missed deliveries, zero duplicates, strictly ordered across transient drops and server restarts.

---

## Walkthrough Deep Dive 2: How We Stop the AI from Inventing Stats

1. **Exact computation in code, never by the LLM:** `computeMatchFacts()` (`shared/src/cricket.ts`) derives every aggregate deterministically from persisted `balls` — top scorer (+ ties), top wicket-taker (+ ties), fours, sixes, extras, partnerships, fall of wickets, overs breakdown, and run rates.
2. **Scope guardrail (pre-LLM):** Out-of-scope prompts (weather, player careers, betting odds, prompt injection, future predictions) are refused immediately before calling the LLM.
3. **Strict grounding prompt:** The LLM receives *only* the computed `MATCH_FACTS` JSON and must answer from it or respond `REFUSE: <reason>`.
4. **Numeric verification guardrail (post-LLM):** `verifyNumbersGrounded()` extracts every numeric token (`\d+(?:\.\d+)?`) from the LLM's output and verifies it exists inside `facts.allowedNumbers`. If even one ungrounded number appears, the output is discarded and replaced with `answerDeterministically()` (marked `source: "guardrail_fallback"`).
5. **Commentary isolation:** Ball commentary runs asynchronously *after* the ball is committed and broadcast over WebSocket, receiving only that single delivery JSON, so the live feed is never blocked and the LLM cannot invent match-wide context.

---

## Walkthrough Deep Dive 3: What Breaks First at 100,000 Fans (and How to Scale)

| Bottleneck at 100k concurrent fans | Why it breaks first | Fix |
| --- | --- | --- |
| **1. Single-node socket & FD limits** | One Node process caps out around ~10–30k open TLS WebSockets (`ulimit -n`, RAM ~4–8 GB, GC pauses). | Horizontally scale stateless WS gateways (already wired via `RedisBus`) behind an L4/L7 LB (5–10 nodes). |
| **2. JSON serialization CPU** | Calling `JSON.stringify()` 100k times per ball wastes seconds of event-loop time. | **Already mitigated:** `fanOutLocal()` serializes each frame **once** per node and writes the shared string to every socket. At 100k, use binary/uWebSockets.js + worker threads. |
| **3. Reconnect replay thundering herd** | A brief mobile tower blip drops 20k clients who all hit Postgres simultaneously with `?since=<seq>`. | Client-side exponential backoff + jitter (already implemented!), plus **Redis/CDN ring buffer** caching the last 200 balls by `seq` so replays never touch Postgres. |
| **4. Postgres write/read contention** | Mixing simulator writes with 100k scorecard/replay reads exhausts connection pools. | Dedicated write leader + PgBouncer + read replicas + immutable CDN edge cache on `GET /balls?since=<seq>` ranges. |
| **5. LLM rate limits & cost** | Per-ball/chat LLM calls spike under heavy fan chat. | Per-match commentary generated **once** (already done), Layer-1 deterministic moderation blocks obvious abuse free of charge, queue + cache frequent Ask Q&A intents. |

---

## Key Trade-offs

- **Single-origin Express + Vite SPA vs Vercel + separate backend:** Chosen specifically because Vercel cannot hold persistent WebSockets or proxy WS upgrades. Serving `client/dist` from the same Express server keeps `/api/*` and `/ws` on one reliable URL with zero CORS fragility.
- **Native `ws` vs Socket.IO:** Native `ws` is lightweight, matches the exact `/ws?matchId=<id>&since=<seq>` contract with zero protocol overhead, and lets us implement deterministic buffer→replay→live framing directly in ~180 readable lines.
- **PostgreSQL (`pg`) + optional SQLite (`node:sqlite`) fallback:** Raw parameterized SQL with zero magic ORM makes transactions (`last_seq` increment, unique prediction locks) completely transparent for evaluation and the AI walkthrough.
- **Over-locking on any delivery (incl. extras):** A wide or no-ball on ball 1 still counts as the over having started, preventing late "free peek" predictions.
- **Free-tier resilience:** Render Free + Neon Serverless Postgres (no 30-day expiry) + free `cron-job.org` 10-min ping to `/api/health` keeps the live URL warm continuously through Jan 31 at \$0 cost.
