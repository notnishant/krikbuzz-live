import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const isProd = process.env.NODE_ENV === 'production';

function resolveJwtSecret(): string {
  const fromEnv = process.env.JWT_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  if (isProd) {
    console.warn('[config] JWT_SECRET missing or short in production; generating ephemeral secret.');
  }
  return crypto.randomBytes(32).toString('hex');
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProd,
  instanceId: process.env.INSTANCE_ID?.trim() || `srv-${crypto.randomBytes(3).toString('hex')}`,
  jwtSecret: resolveJwtSecret(),
  jwtTtlSeconds: Number(process.env.JWT_TTL_SECONDS ?? 60 * 60 * 24 * 7),
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  databaseUrl: process.env.DATABASE_URL?.trim() || '',
  sqlitePath: process.env.SQLITE_PATH?.trim() || path.resolve(process.cwd(), '../.data/krikbuzz.db'),
  redisUrl: process.env.REDIS_URL?.trim() || '',
  simulatorEnabled: (process.env.SIMULATOR_ENABLED ?? 'true').toLowerCase() !== 'false',
  simulatorIntervalMs: Math.max(800, Number(process.env.SIMULATOR_INTERVAL_MS ?? 2600)),
  demoOversPerInnings: Math.max(2, Math.min(20, Number(process.env.DEMO_OVERS_PER_INNINGS ?? 10))),
  matchResetDelayMs: Math.max(500, Number(process.env.MATCH_RESET_DELAY_MS ?? 7500)),
  inningsBreakDelayMs: Math.max(500, Number(process.env.INNINGS_BREAK_DELAY_MS ?? 5500)),
  seedAdmin: {
    email: (process.env.ADMIN_EMAIL ?? 'admin@krikbuzz.live').toLowerCase(),
    password: process.env.ADMIN_PASSWORD ?? 'Admin@Krikbuzz2026',
    name: process.env.ADMIN_NAME ?? 'Match Admin',
  },
  seedFan: {
    email: (process.env.FAN_EMAIL ?? 'fan@krikbuzz.live').toLowerCase(),
    password: process.env.FAN_PASSWORD ?? 'Fan@Krikbuzz2026',
    name: process.env.FAN_NAME ?? 'Demo Fan',
  },
  ai: {
    geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
    geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.0-flash',
    groqApiKey: process.env.GROQ_API_KEY?.trim() || '',
    groqModel: process.env.GROQ_MODEL?.trim() || 'llama-3.1-8b-instant',
    openRouterApiKey: process.env.OPENROUTER_API_KEY?.trim() || '',
    openRouterModel: process.env.OPENROUTER_MODEL?.trim() || 'meta-llama/llama-3.1-8b-instruct:free',
    timeoutMs: Number(process.env.AI_TIMEOUT_MS ?? 3500),
  },
  push: {
    publicKey: process.env.VAPID_PUBLIC_KEY?.trim() || '',
    privateKey: process.env.VAPID_PRIVATE_KEY?.trim() || '',
    subject: process.env.VAPID_SUBJECT?.trim() || 'mailto:admin@krikbuzz.live',
  },
};
