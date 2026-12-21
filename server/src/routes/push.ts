import { Router } from 'express';
import { z } from 'zod';
import { extractBearerToken, verifyToken } from '../auth.js';
import type { MatchRepository } from '../db/types.js';
import type { PushService } from '../services/pushService.js';

const subscribeSchema = z.object({
  matchId: z.string().min(1).default('demo'),
  subscription: z.object({
    endpoint: z.string().url(),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    }),
  }),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().url(),
});

export function createPushRouter(repo: MatchRepository, push: PushService): Router {
  const router = Router();

  router.get('/vapid-public-key', (_req, res) => {
    res.json({ publicKey: push.getPublicKey(), enabled: push.isEnabled() });
  });

  router.post('/subscribe', async (req, res) => {
    const parsed = subscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid push subscription payload' });
      return;
    }
    const token = extractBearerToken(req);
    const userPayload = token ? verifyToken(token) : null;

    await repo.upsertPushSubscription({
      userId: userPayload?.sub ?? null,
      matchId: parsed.data.matchId,
      endpoint: parsed.data.subscription.endpoint,
      p256dh: parsed.data.subscription.keys.p256dh,
      auth: parsed.data.subscription.keys.auth,
    });
    res.status(201).json({ ok: true });
  });

  router.delete('/subscribe', async (req, res) => {
    const parsed = unsubscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid endpoint' });
      return;
    }
    await repo.deletePushSubscription(parsed.data.endpoint);
    res.json({ ok: true });
  });

  return router;
}
