import { Router } from 'express';
import { z } from 'zod';
import { computeScorecard } from '@krikbuzz/shared';
import { requireAdmin } from '../auth.js';
import type { MatchRepository } from '../db/types.js';
import type { ForcedOutcome, MatchService } from '../services/matchService.js';

const simulateSchema = z
  .object({
    outcome: z.enum(['0', '1', '2', '3', '4', '6', 'W', 'WD', 'NB', 'BYE']).optional(),
  })
  .optional();

export function createMatchesRouter(repo: MatchRepository, matchService: MatchService): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const matches = await repo.listMatches();
    const summaries = await Promise.all(
      matches.map(async (match) => {
        const gameBalls = await repo.getGameBalls(match.id, match.gameId);
        return { ...match, scorecard: computeScorecard(match, gameBalls) };
      })
    );
    res.json({ matches: summaries });
  });

  router.get('/:id', async (req, res) => {
    const matchId = String(req.params.id);
    const data = await matchService.getScorecard(matchId);
    if (!data) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const summaries = await repo.getInningsSummaries(matchId, data.match.gameId);
    res.json({ match: data.match, scorecard: data.scorecard, summaries });
  });

  router.get('/:id/balls', async (req, res) => {
    const matchId = String(req.params.id);
    const match = await repo.getMatch(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const rawSince = req.query.since;
    const parsedSince = typeof rawSince === 'string' ? Number.parseInt(rawSince, 10) : 0;
    const since = Number.isFinite(parsedSince) && parsedSince >= 0 ? parsedSince : 0;
    const rawLimit = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 500;
    const limit = Number.isFinite(rawLimit) ? Math.min(2000, Math.max(1, rawLimit)) : 500;

    const balls = await repo.getBallsSince(matchId, since, limit);
    res.json({ balls, matchId, since, lastSeq: match.lastSeq });
  });

  router.get('/:id/scorecard', async (req, res) => {
    const matchId = String(req.params.id);
    const data = await matchService.getScorecard(matchId);
    if (!data) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    res.json({ scorecard: data.scorecard });
  });

  router.get('/:id/summaries', async (req, res) => {
    const matchId = String(req.params.id);
    const match = await repo.getMatch(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const summaries = await repo.getInningsSummaries(matchId);
    res.json({ summaries });
  });

  // Contract: POST /api/matches/:id/simulate — ADMIN ONLY
  router.post('/:id/simulate', requireAdmin, async (req, res) => {
    const matchId = String(req.params.id);
    const parsed = simulateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid simulate outcome' });
      return;
    }
    try {
      const result = await matchService.simulateNextBall(
        matchId,
        parsed.data?.outcome as ForcedOutcome | undefined
      );
      res.json(result);
    } catch (err) {
      const msg = (err as Error).message;
      res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
    }
  });

  // Optional admin helper to force a clean new game (seq still stays strictly increasing!)
  router.post('/:id/reset', requireAdmin, async (req, res) => {
    const matchId = String(req.params.id);
    const match = await repo.getMatch(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const result = await matchService.beginNextGame(matchId);
    res.json(result);
  });

  return router;
}
