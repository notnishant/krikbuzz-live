import { Redis } from 'ioredis';
import type { WsServerMessage } from '@krikbuzz/shared';

export type BusHandler = (matchId: string, message: WsServerMessage) => void;

export interface PubSubBus {
  readonly mode: 'memory' | 'redis';
  publish(matchId: string, message: WsServerMessage): Promise<void>;
  subscribe(handler: BusHandler): Promise<void>;
  getRedisClient(): Redis | null;
  close(): Promise<void>;
}

/**
 * In-process pub/sub bus for single-instance local dev and free-tier hosting.
 */
export class InMemoryBus implements PubSubBus {
  readonly mode = 'memory' as const;
  private handlers = new Set<BusHandler>();

  async publish(matchId: string, message: WsServerMessage): Promise<void> {
    for (const handler of this.handlers) {
      handler(matchId, message);
    }
  }

  async subscribe(handler: BusHandler): Promise<void> {
    this.handlers.add(handler);
  }

  getRedisClient(): Redis | null {
    return null;
  }

  async close(): Promise<void> {
    this.handlers.clear();
  }
}

/**
 * Redis pub/sub bus (G1) — allows 2+ WebSocket hub instances to fan out every
 * ball, commentary line, chat message, and leaderboard update across the cluster.
 */
export class RedisBus implements PubSubBus {
  readonly mode = 'redis' as const;
  private readonly pub: Redis;
  private readonly sub: Redis;
  private readonly handlers = new Set<BusHandler>();
  private readonly prefix = 'krikbuzz:match:';

  constructor(redisUrl: string) {
    const opts = {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
      lazyConnect: true,
    };
    this.pub = new Redis(redisUrl, opts);
    this.sub = new Redis(redisUrl, opts);

    this.pub.on('error', (err) => console.error('[redis:pub]', err.message));
    this.sub.on('error', (err) => console.error('[redis:sub]', err.message));
  }

  async connect(): Promise<void> {
    await Promise.all([this.pub.connect(), this.sub.connect()]);
    await this.sub.psubscribe(`${this.prefix}*`);
    this.sub.on('pmessage', (_pattern, channel, raw) => {
      const matchId = channel.slice(this.prefix.length);
      try {
        const message = JSON.parse(raw) as WsServerMessage;
        for (const handler of this.handlers) {
          handler(matchId, message);
        }
      } catch (err) {
        console.error('[redis:sub] bad payload', err);
      }
    });
  }

  async publish(matchId: string, message: WsServerMessage): Promise<void> {
    await this.pub.publish(`${this.prefix}${matchId}`, JSON.stringify(message));
  }

  async subscribe(handler: BusHandler): Promise<void> {
    this.handlers.add(handler);
  }

  getRedisClient(): Redis | null {
    return this.pub;
  }

  async close(): Promise<void> {
    this.handlers.clear();
    await Promise.allSettled([this.pub.quit(), this.sub.quit()]);
  }
}

export async function createPubSubBus(redisUrl: string): Promise<PubSubBus> {
  if (!redisUrl) return new InMemoryBus();
  try {
    const bus = new RedisBus(redisUrl);
    await bus.connect();
    console.log('[bus] Connected to Redis pub/sub');
    return bus;
  } catch (err) {
    console.warn('[bus] Redis unavailable, falling back to in-memory bus:', (err as Error).message);
    return new InMemoryBus();
  }
}
