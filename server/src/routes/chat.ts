import { Router } from 'express';
import { z } from 'zod';
import { moderateChatMessage } from '../ai/moderation.js';
import { requireAuth, type AuthedRequest } from '../auth.js';
import type { MatchRepository } from '../db/types.js';
import type { SlidingWindowRateLimiter } from '../middleware/rateLimit.js';
import type { PubSubBus } from '../realtime/bus.js';

const chatSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(280, 'Message must be 280 characters or fewer'),
});

export function createChatRouter(
  repo: MatchRepository,
  bus: PubSubBus,
  rateLimiter: SlidingWindowRateLimiter
): Router {
  const router = Router();

  router.get('/:id/chat', async (req, res) => {
    const matchId = String(req.params.id);
    const match = await repo.getMatch(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const messages = await repo.getRecentChat(matchId, 60);
    res.json({ messages });
  });

  router.post('/:id/chat', requireAuth, async (req: AuthedRequest, res) => {
    const matchId = String(req.params.id);
    const match = await repo.getMatch(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }

    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid message' });
      return;
    }

    // M5: Rate limit — 5 messages per 10 seconds per user per match
    const rl = await rateLimiter.check(`${matchId}:${req.user!.id}`);
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      res.status(429).json({
        error: `Rate limit exceeded (max 5 messages per 10 seconds). Try again in ${rl.retryAfterSec}s.`,
        code: 'RATE_LIMITED',
        retryAfterSec: rl.retryAfterSec,
      });
      return;
    }

    // M5: Two-layer AI moderation (deterministic + LLM) — returns HTTP 422 on abuse
    const mod = await moderateChatMessage(parsed.data.text);
    if (!mod.allowed) {
      res.status(422).json({
        error: mod.reason ?? 'Message blocked by AI moderation.',
        code: 'MODERATION_BLOCKED',
        layer: mod.layer,
      });
      return;
    }

    const message = await repo.createChatMessage({
      matchId,
      userId: req.user!.id,
      text: parsed.data.text,
    });

    await bus.publish(matchId, { type: 'chat', matchId, message });
    res.status(201).json({ message });
  });

  return router;
}
