import type { InningsScorecard } from '@krikbuzz/shared';
import { generateText } from './llm.js';

export interface GeneratedSummary {
  headline: string;
  highlights: string[];
  source: 'llm' | 'fallback';
}

function buildFallbackSummary(inn: InningsScorecard): GeneratedSummary {
  const topBatter = [...inn.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const topBowler = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0];
  const bestOver = [...inn.overSummaries].sort((a, b) => b.runs - a.runs)[0];

  const highlights: string[] = [];
  if (topBatter) {
    highlights.push(
      `${topBatter.name} top-scored with ${topBatter.runs} off ${topBatter.balls} balls (${topBatter.fours}×4, ${topBatter.sixes}×6).`
    );
  }
  if (topBowler && topBowler.wickets > 0) {
    highlights.push(
      `${topBowler.name} led the attack with ${topBowler.wickets}/${topBowler.runs} in ${topBowler.overs} overs (econ ${topBowler.economy}).`
    );
  } else {
    highlights.push(
      `${inn.battingTeam.name} struck ${inn.fours} fours and ${inn.sixes} sixes at a run rate of ${inn.runRate}.`
    );
  }
  if (bestOver) {
    highlights.push(
      `Biggest over: Over ${bestOver.over} yielded ${bestOver.runs} runs (${bestOver.balls.join(' ')}).`
    );
  } else {
    highlights.push(`Total extras conceded: ${inn.extras}.`);
  }

  return {
    headline: `${inn.battingTeam.name} finished on ${inn.runs}/${inn.wickets} (${inn.overs} ov, RR ${inn.runRate})`,
    highlights: highlights.slice(0, 3),
    source: 'fallback',
  };
}

/**
 * G2: Generates an AI innings summary with exactly 3 grounded highlights when an innings concludes.
 */
export async function generateInningsSummary(inn: InningsScorecard): Promise<GeneratedSummary> {
  const topBatters = [...inn.batters]
    .sort((a, b) => b.runs - a.runs)
    .slice(0, 3)
    .map((b) => ({ name: b.name, runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes }));
  const topBowlers = [...inn.bowlers]
    .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)
    .slice(0, 3)
    .map((bw) => ({ name: bw.name, wickets: bw.wickets, runs: bw.runs, overs: bw.overs, economy: bw.economy }));
  const biggestOver = [...inn.overSummaries].sort((a, b) => b.runs - a.runs)[0] ?? null;

  const payload = {
    innings: inn.innings,
    battingTeam: inn.battingTeam.name,
    bowlingTeam: inn.bowlingTeam.name,
    runs: inn.runs,
    wickets: inn.wickets,
    overs: inn.overs,
    runRate: inn.runRate,
    fours: inn.fours,
    sixes: inn.sixes,
    extras: inn.extras,
    topBatters,
    topBowlers,
    biggestOver: biggestOver ? { over: biggestOver.over, runs: biggestOver.runs, wickets: biggestOver.wickets } : null,
  };

  const raw = await generateText({
    system: [
      'Summarize this cricket innings using ONLY the numbers in the JSON.',
      'Never invent any statistic.',
      'Return JSON: {"headline": string, "highlights": [string, string, string]} with EXACTLY 3 crisp highlights.',
    ].join(' '),
    user: JSON.stringify(payload),
    maxTokens: 220,
    temperature: 0.2,
    jsonMode: true,
  });

  if (!raw) return buildFallbackSummary(inn);

  try {
    const parsed = JSON.parse(raw) as { headline?: string; highlights?: unknown };
    if (
      typeof parsed.headline === 'string' &&
      Array.isArray(parsed.highlights) &&
      parsed.highlights.length === 3 &&
      parsed.highlights.every((h) => typeof h === 'string' && h.trim().length > 0)
    ) {
      return {
        headline: parsed.headline.trim(),
        highlights: parsed.highlights.map((h) => String(h).trim()),
        source: 'llm',
      };
    }
  } catch {
    // Fall back to deterministic summary
  }
  return buildFallbackSummary(inn);
}
