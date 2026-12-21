# Krikbuzz Live — Real-Time AI Cricket Match Centre

A mobile-first, real-time cricket match centre where every delivery fans out over WebSockets in under a second, reconnecting fans replay every missed ball in strict sequence order, fans predict over buckets on a live leaderboard, chat stays safe under rate limiting + AI moderation, and grounded AI powers commentary, Q&A, and innings summaries.

Built for **India AI Open — Round 2 (Full Stack Developer)**.

---

## Live Architecture (Single-Origin & 100% Free Through Jan 31)

- **Compute (Render Free Web Service):** Serves the React PWA (`client/dist`), REST API (`/api/*`), native WebSocket hub (`/ws`), and always-live `demo` ball simulator from **one URL** (avoiding Vercel's lack of persistent WebSockets and WS proxy upgrades).
- **Database (Neon Serverless Postgres):** Free forever, never expires after 30 days (unlike Render's free Postgres). Local dev and CI automatically fall back to Node's built-in persistent SQLite (`node:sqlite`) when `DATABASE_URL` is unset.
- **Redis Pub/Sub (Upstash Redis optional + Docker Compose):** Scales the WebSocket hub horizontally across 2 instances (`ws-1` + `ws-2`) with shared chat rate limits.
- **Keep-Alive:** Point [cron-job.org](https://cron-job.org) (free) at `GET https://<your-live-url>/api/health` every 10 minutes. `/api/health` executes a lightweight `SELECT 1`, keeping both Render and Neon warm 24/7.

---

## Quick Start (Local Development)

```bash
# 1. Install dependencies
npm install

# 2. Copy environment variables (optional locally — SQLite + grounded fallback work out of the box)
cp .env.example .env

# 3. Build shared types & run server + client in watch mode
npm run dev
```

- **Web client:** `http://localhost:5173` (Vite proxies `/api` and `/ws` to `:4000`)
- **API & WebSocket:** `http://localhost:4000/api/health`, `ws://localhost:4000/ws?matchId=demo&since=0`

### Multi-Instance G1 Mode (2 WS Nodes + Postgres + Redis + Nginx)

```bash
docker compose up --build
```
Access the load-balanced cluster at `http://localhost:8080`. Only `ws-1` runs the ball simulator; `ws-2` receives every event via Redis pub/sub (`krikbuzz:match:demo`) and fans out to its attached sockets.

---

## Test Accounts (Evaluation)

Configure via environment variables (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `FAN_EMAIL`, `FAN_PASSWORD`). Default local/seed credentials (override in production `.env`):

| Role | Email | Password | Permissions |
| --- | --- | --- | --- |
| `admin` | `admin@krikbuzz.live` | `Admin@Krikbuzz2026` (override in prod) | Full access + `POST /api/matches/:id/simulate` + Admin Umpire Console |
| `fan` | `fan@krikbuzz.live` | `Fan@Krikbuzz2026` (override in prod) | Predictions, leaderboard, chat, Ask the Match, push alerts |

> **Security:** Self-registered accounts via `POST /api/auth/signup` always receive `role: "fan"`, ignoring any client-supplied `role`.

---

## Required API & WebSocket Contract

| Endpoint | Auth | Notes |
| --- | --- | --- |
| `GET /api/health` | Public | Returns `{ status: "ok", db, bus, aiProvider, instanceId, wsClients, uptimeSec }` |
| `POST /api/auth/signup` | Public | `{ email, password, name }` → `201 { token, user }` (always `fan`) |
| `POST /api/auth/login` | Public | `{ email, password }` → `200 { token, user }` |
| `GET /api/matches` | Public | Lists matches (including always-live `demo`) with live scorecard |
| `GET /api/matches/:id/balls?since=<seq>` | Public | `{ balls: [...] }` strictly after `seq`, sorted ascending |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Streams `{ type: "ball", seq, ball, scorecard, serverTs }` with atomic replay-before-live |
| `POST /api/matches/:id/predictions` | Bearer | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`); locks on first ball of over (incl. extras), 1 per user/over |
| `GET /api/matches/:id/leaderboard` | Public | Live ranked leaderboard (10 pts exact, 3 pts adjacent bucket) |
| `POST /api/matches/:id/chat` | Bearer | Rate limit 5 msgs / 10s (`429`); 2-layer AI moderation (`422` on abuse) |
| `POST /api/matches/:id/ask` | Public | `{ question }` → grounded `{ answer, grounded, refused, source }` |
| `POST /api/matches/:id/simulate` | Admin | Optional `{ outcome: "0"|"1"|"2"|"3"|"4"|"6"|"W"|"WD"|"NB"|"BYE" }`; `403` for fans |

---

## Feature Status

| Requirement | Status | Implementation |
| --- | --- | --- |
| **M1** Auth & server-enforced roles | Done | Scrypt + timingSafeEqual + HS256 JWT; `requireAuth` / `requireAdmin` |
| **M2** Live feed & exact scorecard | Done | Atomic monotonic `seq`, pure `computeScorecard()` shared by server & tests |
| **M3** Realtime <1s + reconnect replay | Done | Atomic buffer→DB replay→flush→live in `wsHub.ts`; single-serialize fan-out |
| **M4** Over predictions & leaderboard | Done | DB unique lock, first-ball (incl. wide/noball) locking, 10/3/0 scoring |
| **M5** Fan chat + rate limit + AI mod | Done | Sliding-window 5/10s (Redis-aware), deterministic + LLM moderator (`422`) |
| **M6** Grounded AI commentary & Q&A | Done | Async non-blocking commentary; numeric verifier guardrail on Ask the Match |
| **M7** Mobile-first UX & a11y | Done | Stadium dark UI, bottom tabs, loading/empty/error states, ARIA live regions |
| **G1** 2-instance WS via Redis pub/sub | Done | `RedisBus` (`ioredis`) + `docker-compose.yml` (`ws-1`, `ws-2`, `nginx`) |
| **G2** AI innings summary (3 highlights) | Done | Auto-generated on innings break / completion, persisted & broadcast |
| **Bonus 1** Push notifications for wickets | Done | Web Push (VAPID) + `sw-push.js` + header bell toggle |
| **Bonus 2** Offline PWA scorecard | Done | `vite-plugin-pwa` Workbox cache + `localStorage` snapshot fallback |
| **Bonus 3** Voice "Ask the match" | Done | Web Speech API mic button inside Ask AI panel |

---

## Testing & Verification

```bash
# Unit & integration tests (scorecard, guardrails, full API+WS flow)
npm test

# Type-check all workspaces
npm run typecheck

# Contract test against local or live URL
BASE_URL=http://localhost:4000 npm run test:contract

# 50-concurrent-client WebSocket fan-out (<1s SLA) & reconnect replay test
BASE_URL=http://localhost:4000 npm run test:load
```

---

## Environment Variables

See [`.env.example`](./.env.example). No secrets are committed to this repository.

---

## AI Usage Log

This project was architected and built solo with AI coding assistance (Gemini / Antigravity) for scaffolding, TypeScript boilerplate, test authoring, and documentation review. Every module was reviewed, understood, and tested locally (unit tests, full contract suite, and 50-client WebSocket latency benchmark) before deployment.
