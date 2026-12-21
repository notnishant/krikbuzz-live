import type { Ball } from '@krikbuzz/shared';
import { generateText } from './llm.js';

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length]!;
}

/**
 * Deterministic ball-only commentary fallback.
 * Uses strictly the fields on the Ball record — zero invented stats or context.
 */
export function buildFallbackCommentary(ball: Ball): string {
  const ctx = `${ball.bowler} to ${ball.batter}`;
  if (ball.isWicket) {
    const how = ball.wicketType ?? 'out';
    const who = ball.dismissedBatter ?? ball.batter;
    return pick(
      [
        `WICKET! ${ctx} — ${who} departs (${how})! Score now ${ball.scoreAfter} (${ball.oversAfter}).`,
        `OUT! Big breakthrough for ${ball.bowler}! ${who} is ${how}, ${ball.scoreAfter} after ${ball.oversAfter}.`,
        `TIMBER / STRIKE! ${who} goes (${how}) off ${ball.bowler}. Team at ${ball.scoreAfter}.`,
      ],
      ball.seq
    );
  }
  if (ball.extraType === 'wide') {
    return `Wide ball from ${ball.bowler} — ${ball.runsExtras} extra added (${ball.scoreAfter}).`;
  }
  if (ball.extraType === 'noball') {
    return ball.runsOffBat > 0
      ? `No-ball! ${ball.batter} punishes ${ball.bowler} for ${ball.runsOffBat} off the free delivery (${ball.scoreAfter}).`
      : `No-ball called against ${ball.bowler} — extra run added, ${ball.scoreAfter}.`;
  }
  if (ball.extraType === 'bye' || ball.extraType === 'legbye') {
    return `${ball.runsExtras} ${ball.extraType === 'bye' ? 'bye' : 'leg bye'} taken, moving the total to ${ball.scoreAfter}.`;
  }
  if (ball.runsOffBat === 6) {
    return pick(
      [
        `SIX! ${ball.batter} sends ${ball.bowler} flying into the stands! ${ball.scoreAfter} (${ball.oversAfter}).`,
        `MASSIVE! Clean strike from ${ball.batter} off ${ball.bowler} for 6. Score ${ball.scoreAfter}.`,
      ],
      ball.seq
    );
  }
  if (ball.runsOffBat === 4) {
    return pick(
      [
        `FOUR! ${ball.batter} finds the fence off ${ball.bowler}! ${ball.scoreAfter} (${ball.oversAfter}).`,
        `CRACKING SHOT! ${ball.batter} races it to the rope for 4 off ${ball.bowler}. ${ball.scoreAfter}.`,
      ],
      ball.seq
    );
  }
  if (ball.runsOffBat === 0) {
    return pick(
      [
        `Dot ball. Tight line from ${ball.bowler} to ${ball.batter}, score stays ${ball.scoreAfter}.`,
        `No run — ${ball.bowler} keeps ${ball.batter} quiet at ${ball.oversAfter}.`,
      ],
      ball.seq
    );
  }
  return `${ball.runsOffBat} run${ball.runsOffBat === 1 ? '' : 's'} — ${ctx}, rotating the board to ${ball.scoreAfter}.`;
}

/**
 * Generates ONE crisp line of cricket commentary from the ball payload ONLY.
 * Called asynchronously after the ball is persisted and broadcast so it NEVER blocks live updates.
 */
export async function generateBallCommentary(ball: Ball): Promise<string> {
  const factPayload = {
    over: ball.oversAfter,
    batter: ball.batter,
    bowler: ball.bowler,
    runsOffBat: ball.runsOffBat,
    runsExtras: ball.runsExtras,
    totalRuns: ball.totalRuns,
    extraType: ball.extraType,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    dismissedBatter: ball.dismissedBatter,
    scoreAfter: ball.scoreAfter,
  };

  const text = await generateText({
    system: [
      'You are a concise, energetic cricket TV commentator.',
      'Write EXACTLY ONE short sentence (max 18 words).',
      'Use ONLY the ball JSON facts provided. Never invent shot angles, speeds, crowd stats, or career numbers.',
      'Do not wrap in quotes or add markdown.',
    ].join(' '),
    user: JSON.stringify(factPayload),
    maxTokens: 60,
    temperature: 0.4,
  });

  if (!text) return buildFallbackCommentary(ball);
  const singleLine = text.replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').trim();
  if (!singleLine || singleLine.length > 220) return buildFallbackCommentary(ball);
  return singleLine;
}
