import { Router } from 'express';
import { z } from 'zod';
import { isOverLocked, isValidBucket } from '@krikbuzz/shared';
import { requireAuth, type AuthedRequest } from '../auth.js';
import type { MatchRepository } from '../db/types.js';

const predictionSchema = z.object({
  innings: z.union([z.literal(1), z.literal(2), z.coerce.number().int().min(1).max(2)]),
  over: z.coerce.number().int().min(1).max(50),
  bucket: z.string().refine((v) => isValidBucket(v), 'Bucket must be 0-5, 6-10, or 11+'),
});

export function createPredictionsRouter(repo: MatchRepository): Router {
  const router = Router();

  router.post('/:id/predictions', requireAuth, async (req: AuthedRequest, res) => {
    const matchId = String(req.params.id);
    const match = await repo.getMatch(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }

    const parsed = predictionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid prediction' });
      return;
    }

    const innings = parsed.data.innings as 1 | 2;
    const over = parsed.data.over;
    const bucket = parsed.data.bucket as '0-5' | '6-10' | '11+';

    if (over > match.totalOvers) {
      res.status(400).json({ error: `Over must be between 1 and ${match.totalOvers}` });
      return;
    }

    const gameBalls = await repo.getGameBalls(matchId, match.gameId);
    if (isOverLocked(gameBalls, match.status, match.totalOvers, innings, over)) {
      res.status(409).json({
        error: `Predictions for innings ${innings}, over ${over} are locked because the over has already started or completed.`,
        code: 'OVER_LOCKED',
      });
      return;
    }

    try {
      const prediction = await repo.createPrediction({
        matchId,
        gameId: match.gameId,
        userId: req.user!.id,
        innings,
        over,
        bucket,
      });
      res.status(201).json({ prediction });
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === '23505') {
        res.status(409).json({
          error: `You already submitted a prediction for innings ${innings}, over ${over}.`,
          code: 'DUPLICATE_PREDICTION',
        });
        return;
      }
      console.error('[predictions:create]', err);
      res.status(500).json({ error: 'Failed to save prediction' });
    }
  });

  router.get('/:id/predictions/me', requireAuth, async (req: AuthedRequest, res) => {
    const matchId = String(req.params.id);
    const match = await repo.getMatch(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const predictions = await repo.getUserPredictions(matchId, match.gameId, req.user!.id);
    res.json({ predictions, gameId: match.gameId });
  });

  router.get('/:id/leaderboard', async (req, res) => {
    const matchId = String(req.params.id);
    const match = await repo.getMatch(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    const leaderboard = await repo.getLeaderboard(matchId);
    res.json({ leaderboard });
  });

  return router;
}
