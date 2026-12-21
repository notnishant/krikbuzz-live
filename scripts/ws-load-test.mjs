/**
 * 50-concurrent WebSocket client fan-out latency & reconnect replay test.
 * Matches the hackathon evaluation criteria:
 * "50 clients on your live link, every ball to every client within 1 s; reconnect replay"
 *
 * Usage: BASE_URL=http://localhost:4000 node scripts/ws-load-test.mjs
 */
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const BASE = (process.env.BASE_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const WS_BASE = BASE.replace(/^http/, 'ws');
const CLIENT_COUNT = Number(process.env.CLIENTS ?? 50);
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@krikbuzz.live';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'Admin@Krikbuzz2026';

async function run() {
  console.log(`Opening ${CLIENT_COUNT} concurrent WebSocket clients against ${WS_BASE}/ws?matchId=demo`);

  const loginRes = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  const { token } = await loginRes.json();
  assert.ok(token, 'Admin login failed');

  const sockets = [];
  const latenciesBySeq = new Map();
  const receivedCountByClient = new Array(CLIENT_COUNT).fill(0);

  await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, idx) => {
      return new Promise((resolve, reject) => {
        const ws = new WebSocket(`${WS_BASE}/ws?matchId=demo`);
        sockets.push(ws);
        ws.on('message', (raw) => {
          const msg = JSON.parse(String(raw));
          if (msg.type === 'replay_done') {
            resolve();
          } else if (msg.type === 'ball') {
            receivedCountByClient[idx] += 1;
            const latency = Date.now() - (msg.serverTs ?? Date.now());
            const list = latenciesBySeq.get(msg.seq) ?? [];
            list.push(latency);
            latenciesBySeq.set(msg.seq, list);
          }
        });
        ws.on('error', reject);
      });
    })
  );

  console.log(`✓ All ${CLIENT_COUNT} clients connected and synced. Triggering live ball...`);

  const t0 = Date.now();
  const sim = await fetch(`${BASE}/api/matches/demo/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ outcome: '6' }),
  }).then((r) => r.json());

  const targetSeq = sim.ball.seq;

  // Wait up to 2s for all 50 clients to receive targetSeq
  const deadline = Date.now() + 2500;
  while (Date.now() < deadline) {
    if ((latenciesBySeq.get(targetSeq)?.length ?? 0) >= CLIENT_COUNT) break;
    await new Promise((r) => setTimeout(r, 25));
  }

  const received = latenciesBySeq.get(targetSeq) ?? [];
  const wallMs = Date.now() - t0;
  const sorted = [...received].sort((a, b) => a - b);
  const p50 = sorted[Math.floor(sorted.length * 0.5)] ?? -1;
  const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? -1;
  const max = sorted[sorted.length - 1] ?? -1;

  for (const ws of sockets) ws.close();

  console.log(`Delivered seq #${targetSeq}: ${received.length}/${CLIENT_COUNT} clients`);
  console.log(`Latency (ms): p50=${p50}ms, p95=${p95}ms, max=${max}ms, wall=${wallMs}ms`);

  assert.equal(received.length, CLIENT_COUNT, 'Not all 50 clients received the live ball!');
  assert.ok(max < 1000, `Max delivery latency ${max}ms exceeded 1000ms SLA!`);
  console.log('✓ 50-client <1s fan-out SLA PASSED!');

  // Reconnect replay check: drop 2 balls, then reconnect from targetSeq
  await fetch(`${BASE}/api/matches/demo/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ outcome: '1' }),
  });
  const second = await fetch(`${BASE}/api/matches/demo/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ outcome: '4' }),
  }).then((r) => r.json());

  const replayed = [];
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_BASE}/ws?matchId=demo&since=${targetSeq}`);
    const timer = setTimeout(() => reject(new Error('Replay timeout')), 3000);
    ws.on('message', (raw) => {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'ball') replayed.push(msg.seq);
      if (msg.type === 'replay_done') {
        clearTimeout(timer);
        ws.close();
        resolve();
      }
    });
    ws.on('error', reject);
  });

  const expectedLen = second.ball.seq - targetSeq;
  assert.ok(replayed.length >= expectedLen, `Expected at least ${expectedLen} replayed balls, got ${replayed.length}`);
  for (let i = 1; i < replayed.length; i += 1) {
    assert.ok(replayed[i] > replayed[i - 1], 'Replayed balls were not strictly ascending!');
  }
  console.log(`✓ Reconnect replay from seq #${targetSeq} delivered ${replayed.length} balls in strict ascending order!`);
}

run().catch((err) => {
  console.error('Load test FAILED:', err);
  process.exit(1);
});
