import {
  DEMO_MATCH_ID,
  DEMO_MATCH_TITLE,
  DEMO_MATCH_VENUE,
  TEAM_AUSTRALIA,
  TEAM_INDIA,
} from '@krikbuzz/shared';
import { hashPassword } from '../auth.js';
import { config } from '../config.js';
import { PostgresRepository } from './postgres.js';
import { SqliteRepository } from './sqlite.js';
import type { MatchRepository } from './types.js';

export type { MatchRepository } from './types.js';

export async function createRepository(overrides?: {
  databaseUrl?: string;
  sqlitePath?: string;
}): Promise<MatchRepository> {
  const databaseUrl = overrides?.databaseUrl ?? config.databaseUrl;
  const repo: MatchRepository = databaseUrl
    ? new PostgresRepository(databaseUrl)
    : new SqliteRepository(overrides?.sqlitePath ?? config.sqlitePath);

  await repo.init();

  // Idempotent seed: always-live demo match + evaluation accounts
  await repo.upsertMatch({
    id: DEMO_MATCH_ID,
    title: DEMO_MATCH_TITLE,
    venue: DEMO_MATCH_VENUE,
    format: `T${config.demoOversPerInnings}`,
    totalOvers: config.demoOversPerInnings,
    teamA: TEAM_INDIA,
    teamB: TEAM_AUSTRALIA,
    battingFirst: 'A',
    tossNote: 'IND won toss & chose to bat',
  });

  const existingAdmin = await repo.findUserByEmail(config.seedAdmin.email);
  if (!existingAdmin) {
    await repo.createUser({
      email: config.seedAdmin.email,
      name: config.seedAdmin.name,
      passwordHash: await hashPassword(config.seedAdmin.password),
      role: 'admin',
    });
  }

  const existingFan = await repo.findUserByEmail(config.seedFan.email);
  if (!existingFan) {
    await repo.createUser({
      email: config.seedFan.email,
      name: config.seedFan.name,
      passwordHash: await hashPassword(config.seedFan.password),
      role: 'fan',
    });
  }

  return repo;
}
