import http from 'node:http';
import { createApp } from './app.js';
import { config } from './config.js';
import { createRepository } from './db/index.js';
import { createPubSubBus } from './realtime/bus.js';
import { WsHub } from './realtime/wsHub.js';
import { MatchService } from './services/matchService.js';
import { PushService } from './services/pushService.js';
import { BallSimulator } from './simulator/ballSimulator.js';
import { getActiveLlmProvider } from './ai/llm.js';

async function main(): Promise<void> {
  const repo = await createRepository();
  const bus = await createPubSubBus(config.redisUrl);
  const push = new PushService(repo);
  const matchService = new MatchService(repo, bus, push);

  let wsHub: WsHub | null = null;
  const app = createApp({
    repo,
    bus,
    matchService,
    push,
    getWsHub: () => wsHub,
  });

  const server = http.createServer(app);
  wsHub = new WsHub(server, repo, bus, config.instanceId);

  const simulator = new BallSimulator(matchService);

  server.listen(config.port, '0.0.0.0', () => {
    console.log(
      `[krikbuzz] Listening on http://0.0.0.0:${config.port} (instance=${config.instanceId}, db=${repo.driver}, bus=${bus.mode}, ai=${getActiveLlmProvider()})`
    );
    simulator.start();
  });

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`[krikbuzz] Received ${signal}, shutting down...`);
    simulator.stop();
    await wsHub?.close();
    await bus.close();
    server.close();
    await repo.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[krikbuzz] Fatal startup error:', err);
  process.exit(1);
});
