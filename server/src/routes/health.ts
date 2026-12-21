import { Router } from 'express';
import { getActiveLlmProvider } from '../ai/llm.js';
import { config } from '../config.js';
import type { MatchRepository } from '../db/types.js';
import type { PubSubBus } from '../realtime/bus.js';
import type { WsHub } from '../realtime/wsHub.js';

export function createHealthRouter(
  repo: MatchRepository,
  bus: PubSubBus,
  getWsHub: () => WsHub | null
): Router {
  const router = Router();
  router.get('/', async (_req, res) => {
    const dbOk = await repo.ping();
    res.status(dbOk ? 200 : 503).json({
      status: dbOk ? 'ok' : 'degraded',
      db: repo.driver,
      dbOk,
      bus: bus.mode,
      aiProvider: getActiveLlmProvider(),
      instanceId: config.instanceId,
      wsClients: getWsHub()?.getClientCount() ?? 0,
      uptimeSec: Math.floor(process.uptime()),
    });
  });
  return router;
}
