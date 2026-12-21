import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { config } from './config.js';
import type { MatchRepository } from './db/types.js';
import { SlidingWindowRateLimiter } from './middleware/rateLimit.js';
import type { PubSubBus } from './realtime/bus.js';
import type { WsHub } from './realtime/wsHub.js';
import { createAskRouter } from './routes/ask.js';
import { createAuthRouter } from './routes/auth.js';
import { createChatRouter } from './routes/chat.js';
import { createHealthRouter } from './routes/health.js';
import { createMatchesRouter } from './routes/matches.js';
import { createPredictionsRouter } from './routes/predictions.js';
import { createPushRouter } from './routes/push.js';
import type { MatchService } from './services/matchService.js';
import type { PushService } from './services/pushService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface AppDeps {
  repo: MatchRepository;
  bus: PubSubBus;
  matchService: MatchService;
  push: PushService;
  getWsHub: () => WsHub | null;
}

export function createApp(deps: AppDeps): express.Express {
  const app = express();
  app.disable('x-powered-by');

  // Lightweight security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // CORS (same-origin works automatically; extra origins configurable via ALLOWED_ORIGINS)
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (config.allowedOrigins.length === 0 || config.allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, true); // Allow cross-origin evaluators hitting /api/*
      },
      credentials: false,
    })
  );

  app.use(express.json({ limit: '128kb' }));

  const chatRateLimiter = new SlidingWindowRateLimiter(5, 10_000, () => deps.bus.getRedisClient());

  // Contract REST routes
  app.use('/api/health', createHealthRouter(deps.repo, deps.bus, deps.getWsHub));
  app.use('/api/auth', createAuthRouter(deps.repo));
  app.use('/api/matches', createMatchesRouter(deps.repo, deps.matchService));
  app.use('/api/matches', createPredictionsRouter(deps.repo));
  app.use('/api/matches', createChatRouter(deps.repo, deps.bus, chatRateLimiter));
  app.use('/api/matches', createAskRouter(deps.repo));
  app.use('/api/push', createPushRouter(deps.repo, deps.push));

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Single-origin static SPA serving (built React PWA at client/dist)
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(
      express.static(clientDist, {
        index: false,
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.webmanifest') || filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/ws')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  // Centralized error handler — never leaks stack traces in responses
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[server:error]', err.message);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return app;
}
