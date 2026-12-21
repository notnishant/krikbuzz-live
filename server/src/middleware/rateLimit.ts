import type { Redis } from 'ioredis';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

/**
 * Sliding-window rate limiter (default: 5 messages per 10 seconds).
 * Uses Redis sorted sets when Redis is attached (shared across WS/API replicas),
 * and an in-memory map of timestamps when running single-instance.
 */
export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly getRedis: () => Redis | null
  ) {}

  async check(key: string): Promise<RateLimitResult> {
    const now = Date.now();
    const redis = this.getRedis();

    if (redis && redis.status === 'ready') {
      const redisKey = `krikbuzz:rl:${key}`;
      const minScore = now - this.windowMs;
      const member = `${now}-${Math.random().toString(36).slice(2, 8)}`;
      const tx = redis.multi();
      tx.zremrangebyscore(redisKey, 0, minScore);
      tx.zcard(redisKey);
      const results = await tx.exec();
      const count = Number(results?.[1]?.[1] ?? 0);
      if (count >= this.limit) {
        const oldest = await redis.zrange(redisKey, 0, 0, 'WITHSCORES');
        const oldestTs = Number(oldest[1] ?? now);
        const retryAfterMs = Math.max(1000, this.windowMs - (now - oldestTs));
        return {
          allowed: false,
          remaining: 0,
          retryAfterSec: Math.ceil(retryAfterMs / 1000),
        };
      }
      await redis.zadd(redisKey, now, member);
      await redis.pexpire(redisKey, this.windowMs + 1000);
      return {
        allowed: true,
        remaining: Math.max(0, this.limit - count - 1),
        retryAfterSec: 0,
      };
    }

    const existing = this.buckets.get(key) ?? [];
    const active = existing.filter((ts) => now - ts < this.windowMs);
    if (active.length >= this.limit) {
      this.buckets.set(key, active);
      const oldestTs = active[0] ?? now;
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.max(1, Math.ceil((this.windowMs - (now - oldestTs)) / 1000)),
      };
    }
    active.push(now);
    this.buckets.set(key, active);
    return {
      allowed: true,
      remaining: Math.max(0, this.limit - active.length),
      retryAfterSec: 0,
    };
  }
}
