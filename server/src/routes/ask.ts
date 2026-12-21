import { Router } from 'express';
import { z } from 'zod';
import { computeMatchFacts } from '@krikbuzz/shared';
import { askMatch } from '../ai/ask.js';
import type { MatchRepository } from '../db/types.js';

const askSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Please ask a question')
    .max(300, 'Question is too long (max 300 characters)'),
});

export function createAskRouter(repo: MatchRepository): Router {
  const router = Router();

  router.post('/:id/ask', async (req, res) => {
    const matchId = String(req.params.id);
    const match = await repo.getMatch(matchId);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }

    const parsed = askSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid question' });
      return;
    }

    const gameBalls = await repo.getGameBalls(matchId, match.gameId);
    const facts = computeMatchFacts(match, gameBalls);
    const result = await askMatch(parsed.data.question, facts);

    res.json(result);
  });

  return router;
}
