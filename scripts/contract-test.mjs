/**
 * Contract verification script against any running Krikbuzz Live URL.
 * Usage: BASE_URL=http://localhost:4000 ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/contract-test.mjs
 */
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const BASE = (process.env.BASE_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const WS_BASE = BASE.replace(/^http/, 'ws');
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@krikbuzz.live';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'Admin@Krikbuzz2026';

async function jsonFetch(path, init = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

async function run() {
  console.log(`Running contract tests against ${BASE}`);

  const health = await jsonFetch('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.status, 'ok');
  console.log('✓ GET /api/health');

  const email = `contract-${Date.now()}@example.com`;
  const signup = await jsonFetch('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email, password: 'Password123!', name: 'Contract Fan' }),
  });
  assert.equal(signup.status, 201);
  assert.ok(signup.body.token);
  assert.equal(signup.body.user.role, 'fan');
  const fanToken = signup.body.token;
  console.log('✓ POST /api/auth/signup');

  const login = await jsonFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.role, 'admin');
  const adminToken = login.body.token;
  console.log('✓ POST /api/auth/login (admin)');

  const forbid = await jsonFetch('/api/matches/demo/simulate', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fanToken}` },
  });
  assert.equal(forbid.status, 403);
  console.log('✓ POST /api/matches/demo/simulate blocked for fan (403)');

  const matches = await jsonFetch('/api/matches');
  assert.equal(matches.status, 200);
  assert.ok(matches.body.matches.some((m) => m.id === 'demo'));
  console.log('✓ GET /api/matches');

  const sim = await jsonFetch('/api/matches/demo/simulate', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ outcome: '4' }),
  });
  assert.equal(sim.status, 200);
  const startSeq = Math.max(0, sim.body.ball.seq - 2);
  console.log(`✓ POST /api/matches/demo/simulate (admin) → seq #${sim.body.ball.seq}`);

  const replayRest = await jsonFetch(`/api/matches/demo/balls?since=${startSeq}`);
  assert.equal(replayRest.status, 200);
  assert.ok(replayRest.body.balls.length >= 1);
  for (let i = 1; i < replayRest.body.balls.length; i += 1) {
    assert.ok(replayRest.body.balls[i].seq > replayRest.body.balls[i - 1].seq);
  }
  console.log(`✓ GET /api/matches/demo/balls?since=${startSeq} (${replayRest.body.balls.length} balls)`);

  // WebSocket replay
  const wsSeqs = [];
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_BASE}/ws?matchId=demo&since=${startSeq}`);
    const t = setTimeout(() => reject(new Error('WS timeout')), 6000);
    ws.on('message', (raw) => {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'ball') wsSeqs.push(msg.seq);
      if (msg.type === 'replay_done') {
        clearTimeout(t);
        ws.close();
        resolve();
      }
    });
    ws.on('error', reject);
  });
  assert.ok(wsSeqs.length >= 1);
  for (let i = 1; i < wsSeqs.length; i += 1) assert.ok(wsSeqs[i] > wsSeqs[i - 1]);
  console.log(`✓ WS /ws?matchId=demo&since=${startSeq} replayed ${wsSeqs.length} balls in order`);

  const mod = await jsonFetch('/api/matches/demo/chat', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({ text: 'shut up idiot' }),
  });
  assert.equal(mod.status, 422);
  console.log('✓ POST /api/matches/demo/chat abuse blocked (422)');

  const ask = await jsonFetch('/api/matches/demo/ask', {
    method: 'POST',
    body: JSON.stringify({ question: 'Who is the top scorer?' }),
  });
  assert.equal(ask.status, 200);
  assert.ok(ask.body.answer);
  console.log(`✓ POST /api/matches/demo/ask → "${ask.body.answer}"`);

  const lb = await jsonFetch('/api/matches/demo/leaderboard');
  assert.equal(lb.status, 200);
  assert.ok(Array.isArray(lb.body.leaderboard));
  console.log('✓ GET /api/matches/demo/leaderboard');

  console.log('\nAll contract checks PASSED.');
}

run().catch((err) => {
  console.error('Contract test FAILED:', err);
  process.exit(1);
});
