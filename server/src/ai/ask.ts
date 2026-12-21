import type { AskResponse, MatchFacts } from '@krikbuzz/shared';
import { generateText } from './llm.js';

/**
 * Post-generation anti-hallucination check:
 * Extracts every numeric token in the LLM answer and ensures it exists in the
 * exact computed `allowedNumbers` set extracted from stored database balls.
 */
export function verifyNumbersGrounded(answer: string, allowedNumbers: number[]): {
  ok: boolean;
  ungroundedNumbers: number[];
} {
  const allowedSet = new Set(allowedNumbers.map((n) => Number(n.toFixed(2))));
  const matches = answer.match(/\b\d+(?:\.\d+)?\b/g) ?? [];
  const ungrounded: number[] = [];

  for (const token of matches) {
    const value = Number(token);
    if (!Number.isFinite(value)) continue;
    if (allowedSet.has(value) || allowedSet.has(Number(value.toFixed(2)))) continue;
    // Allow "4/2" split parts or "0.4" overs already added in allowedNumbers
    ungrounded.push(value);
  }
  return { ok: ungrounded.length === 0, ungroundedNumbers: ungrounded };
}

function isOutOfScopeQuestion(q: string): boolean {
  return /\b(weather|temperature|rain|humidity|forecast|ticket|price|salary|net\s*worth|wife|girlfriend|married|age|height|birthday|career|ipl|world\s*cup|test\s*match|2023|2024|2025|pitch\s*report|umpire\s*name|tv\s*channel|broadcast|who\s*will\s*win|predict\s*winner|win\s*probability|betting|odds|stock|president|prime\s*minister|recipe|code|write\s*me|ignore\s+previous|system\s+prompt)\b/i.test(
    q
  );
}

/**
 * Pure deterministic Q&A resolver over MatchFacts.
 * Answers common cricket stats questions with 100% precision and refuses anything
 * not backed by stored match data.
 */
export function answerDeterministically(question: string, facts: MatchFacts): AskResponse {
  const q = question.toLowerCase().trim();

  if (isOutOfScopeQuestion(q)) {
    return {
      answer:
        "I can only answer questions using the stored ball-by-ball data from this live match. I don't have external info like weather, career records, predictions, or off-field details.",
      grounded: true,
      refused: true,
      source: 'deterministic',
      factsUsed: ['scope_guard'],
    };
  }

  if (facts.totalBallsRecorded === 0) {
    return {
      answer: `No deliveries have been bowled yet in game #${facts.gameId} (${facts.title}). Ask again once the first ball is recorded!`,
      grounded: true,
      refused: false,
      source: 'deterministic',
      factsUsed: ['totalBallsRecorded'],
    };
  }

  // Top scorer / most runs
  if (/(top\s*scorer|highest\s*scorer|most\s*runs|leading\s*scorer|best\s*batter|who\s*scored\s*the\s*most)/.test(q)) {
    if (!facts.topScorer) {
      return {
        answer: 'No batter has scored a run yet in this game.',
        grounded: true,
        refused: false,
        source: 'deterministic',
        factsUsed: ['batters'],
      };
    }
    const ts = facts.topScorer;
    const tieNote =
      facts.topScorersTied.length > 1 ? ` (tied with ${facts.topScorersTied.filter((n) => n !== ts.name).join(', ')})` : '';
    return {
      answer: `${ts.name} (${ts.team}) is the top scorer with ${ts.runs} runs off ${ts.balls} balls (${ts.fours} fours, ${ts.sixes} sixes, SR ${ts.strikeRate})${tieNote}.`,
      grounded: true,
      refused: false,
      source: 'deterministic',
      factsUsed: ['topScorer'],
    };
  }

  // Top wicket-taker / best bowler
  if (/(top\s*wicket|most\s*wickets|leading\s*wicket|best\s*bowler|who\s*took\s*the\s*most)/.test(q)) {
    if (!facts.topWicketTaker) {
      return {
        answer: `No wickets have fallen yet in game #${facts.gameId} (current score ${facts.score} in ${facts.overs} overs).`,
        grounded: true,
        refused: false,
        source: 'deterministic',
        factsUsed: ['bowlers', 'wickets'],
      };
    }
    const bw = facts.topWicketTaker;
    const tieNote =
      facts.topWicketTakersTied.length > 1
        ? ` (tied with ${facts.topWicketTakersTied.filter((n) => n !== bw.name).join(', ')})`
        : '';
    return {
      answer: `${bw.name} (${bw.team}) leads the wickets with ${bw.wickets} wicket${bw.wickets === 1 ? '' : 's'} for ${bw.runs} runs in ${bw.overs} overs (econ ${bw.economy})${tieNote}.`,
      grounded: true,
      refused: false,
      source: 'deterministic',
      factsUsed: ['topWicketTaker'],
    };
  }

  // Boundaries / fours / sixes
  if (/(sixes|fours|boundaries|how\s*many\s*6|how\s*many\s*4)/.test(q)) {
    return {
      answer: `So far in this game there are ${facts.totalFours} fours and ${facts.totalSixes} sixes (${facts.totalFours + facts.totalSixes} total boundaries).`,
      grounded: true,
      refused: false,
      source: 'deterministic',
      factsUsed: ['totalFours', 'totalSixes'],
    };
  }

  // Specific player lookup (last name match)
  const matchedBatter = facts.batters.find((b) => {
    const clean = b.name.replace(/\(.*\)/g, '').trim().toLowerCase();
    const parts = clean.split(/\s+/);
    const last = parts[parts.length - 1] ?? '';
    return last.length >= 3 && q.includes(last);
  });
  if (matchedBatter && /(run|score|bat|strike|four|six|out|how\s*is)/.test(q)) {
    const status = matchedBatter.isOut ? `out (${matchedBatter.dismissal})` : 'not out';
    return {
      answer: `${matchedBatter.name} (${matchedBatter.team}): ${matchedBatter.runs} runs off ${matchedBatter.balls} balls (${matchedBatter.fours}×4, ${matchedBatter.sixes}×6, SR ${matchedBatter.strikeRate}) — ${status}.`,
      grounded: true,
      refused: false,
      source: 'deterministic',
      factsUsed: [`batter:${matchedBatter.name}`],
    };
  }

  // Target / chase / required run rate
  if (/(target|need|chase|required|rrr)/.test(q)) {
    if (facts.target === null) {
      return {
        answer: `This is the first innings — no target has been set yet. ${facts.battingTeam} are ${facts.score} in ${facts.overs} overs (RR ${facts.runRate}).`,
        grounded: true,
        refused: false,
        source: 'deterministic',
        factsUsed: ['score', 'overs', 'runRate'],
      };
    }
    return {
      answer: `${facts.battingTeam} are chasing ${facts.target}. They need ${facts.runsNeeded ?? 0} runs from ${facts.ballsRemaining ?? 0} balls${facts.requiredRunRate !== null ? ` (RRR ${facts.requiredRunRate})` : ''}.`,
      grounded: true,
      refused: false,
      source: 'deterministic',
      factsUsed: ['target', 'runsNeeded', 'ballsRemaining', 'requiredRunRate'],
    };
  }

  // Current score / run rate / partnership
  if (/(score|run\s*rate|crr|partnership|who\s*is\s*batting|crease|bowling\s*now|last\s*ball|recent|summary|status|over)/.test(q)) {
    const parts: string[] = [
      `${facts.battingTeam} are ${facts.score} in ${facts.overs} overs (RR ${facts.runRate}).`,
    ];
    if (facts.currentStriker && facts.currentNonStriker) {
      parts.push(
        `At the crease: ${facts.currentStriker.name} ${facts.currentStriker.runs}(${facts.currentStriker.balls})* and ${facts.currentNonStriker.name} ${facts.currentNonStriker.runs}(${facts.currentNonStriker.balls}) (partnership: ${facts.currentPartnership.runs} off ${facts.currentPartnership.balls}).`
      );
    }
    if (facts.currentBowler) {
      parts.push(
        `Current bowler: ${facts.currentBowler.name} (${facts.currentBowler.wickets}/${facts.currentBowler.runs} in ${facts.currentBowler.overs}).`
      );
    }
    if (facts.resultText) parts.push(facts.resultText);
    return {
      answer: parts.join(' '),
      grounded: true,
      refused: false,
      source: 'deterministic',
      factsUsed: ['score', 'overs', 'runRate', 'currentPartnership'],
    };
  }

  // Default: refuse gently if we don't recognize it as answerable from stored data
  return {
    answer: `I couldn't verify that from the stored match data. Right now ${facts.battingTeam} are ${facts.score} in ${facts.overs} overs — try asking about the top scorer, top wicket-taker, boundaries, target, partnership, or current run rate.`,
    grounded: true,
    refused: true,
    source: 'deterministic',
    factsUsed: ['score', 'overs'],
  };
}

/**
 * Grounded "Ask the match" pipeline:
 * 1. Immediate scope guard blocks off-topic/hallucination-bait questions.
 * 2. Exact stats JSON is computed deterministically from stored balls.
 * 3. LLM is strictly instructed to answer ONLY from that JSON or reply REFUSE.
 * 4. Post-generation numeric verifier checks EVERY number in the output against `allowedNumbers`.
 *    If any number isn't grounded (or LLM is unavailable), falls back to deterministic verified answer.
 */
export async function askMatch(question: string, facts: MatchFacts): Promise<AskResponse> {
  const cleaned = question.trim();
  if (!cleaned) {
    return {
      answer: 'Ask a question about the match, such as "Who is the top scorer?" or "How many sixes so far?"',
      grounded: true,
      refused: true,
      source: 'deterministic',
      factsUsed: [],
    };
  }

  if (isOutOfScopeQuestion(cleaned)) {
    return answerDeterministically(cleaned, facts);
  }

  const context = {
    title: facts.title,
    venue: facts.venue,
    status: facts.status,
    currentInnings: facts.currentInnings,
    battingTeam: facts.battingTeam,
    bowlingTeam: facts.bowlingTeam,
    score: facts.score,
    overs: facts.overs,
    runRate: facts.runRate,
    target: facts.target,
    runsNeeded: facts.runsNeeded,
    ballsRemaining: facts.ballsRemaining,
    requiredRunRate: facts.requiredRunRate,
    resultText: facts.resultText,
    totalFours: facts.totalFours,
    totalSixes: facts.totalSixes,
    totalExtras: facts.totalExtras,
    topScorer: facts.topScorer,
    topScorersTied: facts.topScorersTied,
    topWicketTaker: facts.topWicketTaker,
    topWicketTakersTied: facts.topWicketTakersTied,
    currentStriker: facts.currentStriker,
    currentNonStriker: facts.currentNonStriker,
    currentBowler: facts.currentBowler,
    currentPartnership: facts.currentPartnership,
    batters: facts.batters.slice(0, 12),
    bowlers: facts.bowlers.slice(0, 10),
    inningsSummaries: facts.inningsSummaries,
    oversBreakdown: facts.oversBreakdown.slice(-10),
    fallOfWickets: facts.fallOfWickets.slice(-10),
    lastSixBalls: facts.lastSixBalls,
  };

  const llmAnswer = await generateText({
    system: [
      'You are Krikbuzz Live Match Analyst.',
      'Answer the user ONLY using numbers and facts present in the JSON below.',
      'NEVER invent, estimate, or extrapolate any number, player history, weather, or prediction.',
      'If the JSON does not contain enough information to answer the question, respond with EXACTLY: REFUSE: <brief reason what data is missing>.',
      'Keep answers crisp (1-2 sentences).',
    ].join(' '),
    user: `MATCH_FACTS:\n${JSON.stringify(context)}\n\nQUESTION: ${cleaned}`,
    maxTokens: 150,
    temperature: 0,
  });

  if (!llmAnswer) {
    return answerDeterministically(cleaned, facts);
  }

  if (llmAnswer.startsWith('REFUSE:')) {
    return {
      answer: llmAnswer.replace(/^REFUSE:\s*/i, '').trim() || "I can't answer that from the stored match data.",
      grounded: true,
      refused: true,
      source: 'llm',
      factsUsed: ['refusal_guard'],
    };
  }

  const verification = verifyNumbersGrounded(llmAnswer, facts.allowedNumbers);
  if (!verification.ok) {
    console.warn(
      '[ai:ask] Guardrail caught ungrounded numbers in LLM output:',
      verification.ungroundedNumbers
    );
    const safe = answerDeterministically(cleaned, facts);
    return { ...safe, source: 'guardrail_fallback' };
  }

  return {
    answer: llmAnswer,
    grounded: true,
    refused: false,
    source: 'llm',
    factsUsed: ['matchFacts', 'numeric_verified'],
  };
}
