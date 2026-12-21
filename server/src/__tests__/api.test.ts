import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { WebSocket } from 'ws';
import { createApp } from '../app.js';
import { createRepository } from '../db/index.js';
import { InMemoryBus } from '../realtime/bus.js';
import { WsHub } from '../realtime/wsHub.js';
import { MatchService } from '../services/matchService.js';
import { PushService } from '../services/pushService.js';
import { config } from '../config.js';

async function startTestServer() {
  const repo = await createRepository({ databaseUrl: '', sqlitePath: ':memory:' });
  const bus = new InMemoryBus();
  const push = new PushService(repo);
  const matchService = new MatchService(repo, bus, push);
  let wsHub: WsHub | null = null;
  const app = createApp({ repo, bus, matchService, push, getWsHub: () => wsHub });
  const server = http.createServer(app);
  wsHub = new WsHub(server, repo, bus, 'test-1');

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

  return {
    baseUrl,
    wsUrl,
    close: async () => {
      await wsHub?.close();
      await bus.close();
      server.close();
      await repo.close();
    },
  };
}

test('full contract: health, auth/roles, WS replay, predictions lock/score, chat 429/422, ask', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Health
    const health = await fetch(`${ctx.baseUrl}/api/health`).then((r) => r.json());
    assert.equal(health.status, 'ok');

    // 2. Fan signup (even if client tries to sneak role: "admin")
    const fanRes = await fetch(`${ctx.baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'player1@example.com',
        password: 'password123',
        name: 'Player One',
        role: 'admin',
      }),
    });
    assert.equal(fanRes.status, 201);
    const fan = await fanRes.json();
    assert.equal(fan.user.role, 'fan');

    // 3. Fan cannot call admin simulate endpoint (403)
    const forbid = await fetch(`${ctx.baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan.token}` },
    });
    assert.equal(forbid.status, 403);

    // 4. Admin login + simulate
    const adminLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: config.seedAdmin.email,
        password: config.seedAdmin.password,
      }),
    }).then((r) => r.json());
    assert.equal(adminLogin.user.role, 'admin');

    // 5. Prediction BEFORE over 1 starts -> allowed
    const predOk = await fetch(`${ctx.baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${fan.token}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }),
    });
    assert.equal(predOk.status, 201);

    // Duplicate prediction for same over -> 409
    const predDup = await fetch(`${ctx.baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${fan.token}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '0-5' }),
    });
    assert.equal(predDup.status, 409);

    // Bowl 6 balls of over 1 totaling 9 runs (4+1+1+1+1+1) -> exact match for 6-10 -> 10 pts!
    const outcomes = ['4', '1', '1', '1', '1', '1'];
    for (const outcome of outcomes) {
      const sim = await fetch(`${ctx.baseUrl}/api/matches/demo/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminLogin.token}` },
        body: JSON.stringify({ outcome }),
      });
      assert.equal(sim.status, 200);
    }

    // Over 1 is now locked -> 409
    const predLocked = await fetch(`${ctx.baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${fan.token}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }),
    });
    assert.equal(predLocked.status, 409);

    // Leaderboard reflects 10 points
    const lb = await fetch(`${ctx.baseUrl}/api/matches/demo/leaderboard`).then((r) => r.json());
    assert.equal(lb.leaderboard[0].userId, fan.user.id);
    assert.equal(lb.leaderboard[0].points, 10);

    // 6. REST replay ?since=2 returns seq 3..6 strictly ascending
    const sinceRes = await fetch(`${ctx.baseUrl}/api/matches/demo/balls?since=2`).then((r) => r.json());
    assert.deepEqual(
      sinceRes.balls.map((b: { seq: number }) => b.seq),
      [3, 4, 5, 6]
    );

    // 7. WebSocket replay ?matchId=demo&since=3 sends seq 4, 5, 6 before replay_done
    const replayedSeqs: number[] = [];
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(`${ctx.wsUrl}?matchId=demo&since=3`);
      const timer = setTimeout(() => reject(new Error('WS replay timeout')), 3000);
      ws.on('message', (raw) => {
        const msg = JSON.parse(String(raw)) as { type: string; seq?: number };
        if (msg.type === 'ball' && typeof msg.seq === 'number') {
          replayedSeqs.push(msg.seq);
        }
        if (msg.type === 'replay_done') {
          clearTimeout(timer);
          ws.close();
          resolve();
        }
      });
      ws.on('error', reject);
    });
    assert.deepEqual(replayedSeqs, [4, 5, 6]);

    // 8. Chat moderation (HTTP 422) — runs behind the rate limiter so spammers can't burn LLM quota
    const badChat = await fetch(`${ctx.baseUrl}/api/matches/demo/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${fan.token}` },
      body: JSON.stringify({ text: 'you are an idiot' }),
    });
    assert.equal(badChat.status, 422);

    // Rate limit (5 messages per 10s per user): use a clean second fan account
    const fan2 = await fetch(`${ctx.baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'player2@example.com',
        password: 'password123',
        name: 'Player Two',
      }),
    }).then((r) => r.json());

    for (let i = 1; i <= 5; i += 1) {
      const ok = await fetch(`${ctx.baseUrl}/api/matches/demo/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${fan2.token}` },
        body: JSON.stringify({ text: `Great shot #${i}!` }),
      });
      assert.equal(ok.status, 201);
    }
    const limited = await fetch(`${ctx.baseUrl}/api/matches/demo/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${fan2.token}` },
      body: JSON.stringify({ text: 'Message 6 spam' }),
    });
    assert.equal(limited.status, 429);

    // 9. Grounded Ask the Match
    const askOk = await fetch(`${ctx.baseUrl}/api/matches/demo/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Who is the top scorer?' }),
    }).then((r) => r.json());
    assert.equal(askOk.grounded, true);
    assert.equal(askOk.refused, false);
    assert.match(askOk.answer, /9|4|1/);

    const askRefuse = await fetch(`${ctx.baseUrl}/api/matches/demo/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'What is the weather tomorrow in Mumbai?' }),
    }).then((r) => r.json());
    assert.equal(askRefuse.refused, true);
  } finally {
    await ctx.close();
  }
});
