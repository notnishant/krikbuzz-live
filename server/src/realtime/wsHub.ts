import type http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { computeScorecard, type WsServerMessage } from '@krikbuzz/shared';
import type { MatchRepository } from '../db/types.js';
import type { PubSubBus } from './bus.js';

interface ManagedClient {
  ws: WebSocket;
  matchId: string;
  state: 'replaying' | 'live';
  lastSentSeq: number;
  buffer: WsServerMessage[];
  isAlive: boolean;
}

const MAX_REPLAY_BUFFER = 500;
const HEARTBEAT_MS = 25_000;

/**
 * Native WebSocket hub mounted at /ws?matchId=<id>&since=<seq>.
 *
 * Guarantees for reconnecting fans:
 * 1. Client starts in `replaying` state; live pub/sub events are buffered.
 * 2. Missed balls (seq > since) are read from persistent storage in ascending order.
 * 3. Buffered live balls with seq > lastSentSeq are flushed (deduping overlap).
 * 4. Client transitions to `live` and receives single-serialized broadcasts.
 */
export class WsHub {
  private readonly wss: WebSocketServer;
  private readonly clientsByMatch = new Map<string, Set<ManagedClient>>();
  private readonly heartbeatTimer: NodeJS.Timeout;

  constructor(
    server: http.Server,
    private readonly repo: MatchRepository,
    private readonly bus: PubSubBus,
    private readonly instanceId: string
  ) {
    this.wss = new WebSocketServer({
      server,
      path: '/ws',
      maxPayload: 64 * 1024,
    });

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req);
    });

    void this.bus.subscribe((matchId, message) => {
      this.fanOutLocal(matchId, message);
    });

    this.heartbeatTimer = setInterval(() => {
      for (const clients of this.clientsByMatch.values()) {
        for (const client of clients) {
          if (!client.isAlive) {
            client.ws.terminate();
            this.removeClient(client);
            continue;
          }
          client.isAlive = false;
          if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.ping();
          }
        }
      }
    }, HEARTBEAT_MS);
  }

  getClientCount(matchId?: string): number {
    if (matchId) return this.clientsByMatch.get(matchId)?.size ?? 0;
    let total = 0;
    for (const set of this.clientsByMatch.values()) total += set.size;
    return total;
  }

  private addClient(client: ManagedClient): void {
    let set = this.clientsByMatch.get(client.matchId);
    if (!set) {
      set = new Set();
      this.clientsByMatch.set(client.matchId, set);
    }
    set.add(client);
  }

  private removeClient(client: ManagedClient): void {
    const set = this.clientsByMatch.get(client.matchId);
    if (!set) return;
    set.delete(client);
    if (set.size === 0) {
      this.clientsByMatch.delete(client.matchId);
    }
  }

  private sendRaw(ws: WebSocket, raw: string): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  }

  private sendJson(ws: WebSocket, msg: WsServerMessage): void {
    this.sendRaw(ws, JSON.stringify(msg));
  }

  private broadcastPresence(matchId: string): void {
    const viewers = this.getClientCount(matchId);
    this.fanOutLocal(matchId, { type: 'presence', matchId, viewers });
  }

  private async handleConnection(ws: WebSocket, req: http.IncomingMessage): Promise<void> {
    const url = new URL(req.url ?? '/ws', 'http://localhost');
    const matchId = (url.searchParams.get('matchId') ?? 'demo').trim();
    const rawSince = url.searchParams.get('since');
    const hasSinceParam = rawSince !== null && rawSince !== '';
    const parsedSince = hasSinceParam ? Number.parseInt(rawSince, 10) : NaN;
    const since = Number.isFinite(parsedSince) && parsedSince >= 0 ? parsedSince : null;

    const match = await this.repo.getMatch(matchId);
    if (!match) {
      this.sendJson(ws, { type: 'error', message: `Match "${matchId}" not found` });
      ws.close(1008, 'Match not found');
      return;
    }

    const client: ManagedClient = {
      ws,
      matchId,
      state: 'replaying',
      lastSentSeq: since ?? match.lastSeq,
      buffer: [],
      isAlive: true,
    };

    this.addClient(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (data) => {
      try {
        const parsed = JSON.parse(String(data)) as { type?: string };
        if (parsed.type === 'ping') {
          this.sendJson(ws, { type: 'pong', ts: Date.now() });
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    ws.on('close', () => {
      this.removeClient(client);
      this.broadcastPresence(matchId);
    });

    ws.on('error', () => {
      this.removeClient(client);
    });

    try {
      const missedBalls = since !== null ? await this.repo.getBallsSince(matchId, since, 1000) : [];
      const gameBalls = await this.repo.getGameBalls(matchId, match.gameId);
      const latestScorecard = computeScorecard(match, gameBalls);

      if (ws.readyState !== WebSocket.OPEN) {
        this.removeClient(client);
        return;
      }

      // 1. Welcome frame
      this.sendJson(ws, {
        type: 'welcome',
        matchId,
        lastSeq: match.lastSeq,
        instanceId: this.instanceId,
        replayCount: missedBalls.length,
        gameId: match.gameId,
      });

      // 2. Replay missed deliveries strictly in ascending seq order
      const serverTs = Date.now();
      for (const ball of missedBalls) {
        if (ball.seq > client.lastSentSeq) {
          this.sendJson(ws, {
            type: 'ball',
            seq: ball.seq,
            ball,
            scorecard: latestScorecard,
            serverTs,
          });
          client.lastSentSeq = ball.seq;
        }
      }

      // 3. Flush buffered live messages that arrived during DB replay (deduped by seq)
      const buffered = client.buffer.splice(0);
      for (const msg of buffered) {
        if (msg.type === 'ball') {
          if (msg.seq > client.lastSentSeq) {
            this.sendJson(ws, msg);
            client.lastSentSeq = msg.seq;
          }
        } else {
          this.sendJson(ws, msg);
        }
      }

      // 4. Transition to live fan-out
      client.state = 'live';
      this.sendJson(ws, {
        type: 'replay_done',
        matchId,
        lastSeq: client.lastSentSeq,
      });
      this.broadcastPresence(matchId);
    } catch (err) {
      console.error('[ws] replay failed', err);
      this.removeClient(client);
      if (ws.readyState === WebSocket.OPEN) {
        this.sendJson(ws, { type: 'error', message: 'Replay failed, please reconnect' });
        ws.close(1011, 'Replay failed');
      }
    }
  }

  /**
   * Serializes the payload ONCE and writes the same string buffer to every live socket.
   * Replaying clients buffer the event until their DB catch-up finishes.
   */
  private fanOutLocal(matchId: string, message: WsServerMessage): void {
    const clients = this.clientsByMatch.get(matchId);
    if (!clients || clients.size === 0) return;

    const raw = JSON.stringify(message);
    for (const client of clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (client.state === 'replaying') {
        if (client.buffer.length < MAX_REPLAY_BUFFER) {
          client.buffer.push(message);
        }
        continue;
      }

      if (message.type === 'ball') {
        if (message.seq <= client.lastSentSeq) continue;
        client.lastSentSeq = message.seq;
      }

      this.sendRaw(client.ws, raw);
    }
  }

  async close(): Promise<void> {
    clearInterval(this.heartbeatTimer);
    await new Promise<void>((resolve) => {
      for (const clients of this.clientsByMatch.values()) {
        for (const client of clients) {
          client.ws.close(1001, 'Server shutting down');
        }
      }
      this.clientsByMatch.clear();
      this.wss.close(() => resolve());
    });
  }
}
