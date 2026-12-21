import {
  bucketForRuns,
  buildBallLabel,
  computeScorecard,
  formatOvers,
  getTeamsForInnings,
  scorePrediction,
  WICKET_TYPES,
  type Ball,
  type ExtraType,
  type Match,
  type MatchStatus,
  type Scorecard,
} from '@krikbuzz/shared';
import { generateBallCommentary } from '../ai/commentary.js';
import { generateInningsSummary } from '../ai/summary.js';
import type { MatchRepository } from '../db/types.js';
import type { PubSubBus } from '../realtime/bus.js';
import type { PushService } from './pushService.js';

export type ForcedOutcome = '0' | '1' | '2' | '3' | '4' | '6' | 'W' | 'WD' | 'NB' | 'BYE';

interface DeliveryOutcome {
  runsOffBat: number;
  runsExtras: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
}

function chooseRandomOutcome(over: number, totalOvers: number, wickets: number): DeliveryOutcome {
  const isPowerplay = over <= 2;
  const isDeath = over >= totalOvers - 1;
  const r = Math.random();

  // Slightly higher boundary probability in powerplay/death, realistic wicket pace (~5-6%)
  const wicketProb = wickets >= 8 ? 0.035 : isDeath ? 0.08 : 0.055;
  if (r < wicketProb) {
    return {
      runsOffBat: 0,
      runsExtras: 0,
      extraType: null,
      isLegal: true,
      isWicket: true,
      wicketType: WICKET_TYPES[Math.floor(Math.random() * WICKET_TYPES.length)]!,
    };
  }
  if (r < wicketProb + 0.04) {
    return { runsOffBat: 0, runsExtras: 1, extraType: 'wide', isLegal: false, isWicket: false, wicketType: null };
  }
  if (r < wicketProb + 0.06) {
    const nbRuns = Math.random() < 0.25 ? 4 : Math.random() < 0.5 ? 1 : 0;
    return { runsOffBat: nbRuns, runsExtras: 1, extraType: 'noball', isLegal: false, isWicket: false, wicketType: null };
  }
  if (r < wicketProb + 0.08) {
    return {
      runsOffBat: 0,
      runsExtras: Math.random() < 0.7 ? 1 : 2,
      extraType: Math.random() < 0.5 ? 'legbye' : 'bye',
      isLegal: true,
      isWicket: false,
      wicketType: null,
    };
  }

  const d = Math.random();
  const sixThresh = isDeath ? 0.16 : isPowerplay ? 0.12 : 0.09;
  const fourThresh = sixThresh + (isPowerplay || isDeath ? 0.2 : 0.15);
  const dotThresh = fourThresh + (isPowerplay ? 0.24 : 0.22);
  const twoThresh = dotThresh + 0.14;
  const threeThresh = twoThresh + 0.02;

  let runsOffBat = 1;
  if (d < sixThresh) runsOffBat = 6;
  else if (d < fourThresh) runsOffBat = 4;
  else if (d < dotThresh) runsOffBat = 0;
  else if (d < twoThresh) runsOffBat = 2;
  else if (d < threeThresh) runsOffBat = 3;

  return { runsOffBat, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
}

function outcomeFromForced(forced: ForcedOutcome): DeliveryOutcome {
  switch (forced) {
    case '0':
      return { runsOffBat: 0, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
    case '1':
      return { runsOffBat: 1, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
    case '2':
      return { runsOffBat: 2, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
    case '3':
      return { runsOffBat: 3, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
    case '4':
      return { runsOffBat: 4, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
    case '6':
      return { runsOffBat: 6, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
    case 'W':
      return {
        runsOffBat: 0,
        runsExtras: 0,
        extraType: null,
        isLegal: true,
        isWicket: true,
        wicketType: WICKET_TYPES[Math.floor(Math.random() * 3)]!,
      };
    case 'WD':
      return { runsOffBat: 0, runsExtras: 1, extraType: 'wide', isLegal: false, isWicket: false, wicketType: null };
    case 'NB':
      return { runsOffBat: 0, runsExtras: 1, extraType: 'noball', isLegal: false, isWicket: false, wicketType: null };
    case 'BYE':
      return { runsOffBat: 0, runsExtras: 1, extraType: 'bye', isLegal: true, isWicket: false, wicketType: null };
  }
}

export class MatchService {
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(
    private readonly repo: MatchRepository,
    private readonly bus: PubSubBus,
    private readonly push: PushService
  ) {}

  /**
   * Serializes state-advancing mutations per match so concurrent simulator ticks
   * and admin manual triggers never collide on batting order or over state.
   */
  private runExclusive<T>(matchId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.queues.get(matchId) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    this.queues.set(
      matchId,
      next.finally(() => {
        if (this.queues.get(matchId) === next) {
          this.queues.delete(matchId);
        }
      })
    );
    return next;
  }

  async getScorecard(matchId: string): Promise<{ match: Match; scorecard: Scorecard } | null> {
    const match = await this.repo.getMatch(matchId);
    if (!match) return null;
    const gameBalls = await this.repo.getGameBalls(matchId, match.gameId);
    return { match, scorecard: computeScorecard(match, gameBalls) };
  }

  async beginNextGame(matchId: string): Promise<{ match: Match; scorecard: Scorecard }> {
    return this.runExclusive(matchId, async () => {
      const match = await this.repo.startNewGame(matchId);
      const scorecard = computeScorecard(match, []);
      await this.bus.publish(matchId, {
        type: 'match_reset',
        matchId,
        gameId: match.gameId,
        lastSeq: match.lastSeq,
        scorecard,
      });
      return { match, scorecard };
    });
  }

  async resumeSecondInnings(matchId: string): Promise<Match> {
    return this.runExclusive(matchId, async () => {
      return this.repo.updateMatchStatus(matchId, 'live');
    });
  }

  async simulateNextBall(
    matchId: string,
    forced?: ForcedOutcome,
    options?: { allowAutoAdvance?: boolean }
  ): Promise<{ ball: Ball; scorecard: Scorecard; statusChanged: MatchStatus | null }> {
    return this.runExclusive(matchId, async () => {
      let match = await this.repo.getMatch(matchId);
      if (!match) {
        throw new Error(`Match not found: ${matchId}`);
      }

      if (match.status === 'completed') {
        if (options?.allowAutoAdvance === false) {
          throw new Error('Match completed');
        }
        match = await this.repo.startNewGame(matchId);
        const resetSc = computeScorecard(match, []);
        await this.bus.publish(matchId, {
          type: 'match_reset',
          matchId,
          gameId: match.gameId,
          lastSeq: match.lastSeq,
          scorecard: resetSc,
        });
      } else if (match.status === 'innings_break') {
        match = await this.repo.updateMatchStatus(matchId, 'live');
      }

      const gameBalls = await this.repo.getGameBalls(matchId, match.gameId);
      const inn1Balls = gameBalls.filter((b) => b.innings === 1);
      const inn2Balls = gameBalls.filter((b) => b.innings === 2);
      const maxLegalBalls = match.totalOvers * 6;
      const inn1Legal = inn1Balls.filter((b) => b.isLegal).length;
      const inn1Wickets = inn1Balls.filter((b) => b.isWicket).length;
      const inn1Done = inn1Legal >= maxLegalBalls || inn1Wickets >= 10;

      const innings: 1 | 2 = inn1Done ? 2 : 1;
      const innBalls = innings === 1 ? inn1Balls : inn2Balls;
      const { battingTeam, bowlingTeam } = getTeamsForInnings(
        match.teamA,
        match.teamB,
        match.battingFirst,
        innings
      );

      const legalBefore = innBalls.filter((b) => b.isLegal).length;
      const runsBefore = innBalls.reduce((s, b) => s + b.totalRuns, 0);
      const wicketsBefore = innBalls.filter((b) => b.isWicket).length;
      const over = Math.floor(legalBefore / 6) + 1;
      const ballInOver = (legalBefore % 6) + 1;

      // Determine striker, non-striker, and bowler cleanly from prior balls
      const dismissed = new Set(
        innBalls.filter((b) => b.isWicket).map((b) => b.dismissedBatter ?? b.batter)
      );
      const arrived = new Set<string>();
      for (const b of innBalls) {
        arrived.add(b.batter);
        arrived.add(b.nonStriker);
      }

      const pickNextBatter = (): string => {
        for (const p of battingTeam.players) {
          if (!dismissed.has(p) && !arrived.has(p)) {
            arrived.add(p);
            return p;
          }
        }
        return battingTeam.players[Math.min(battingTeam.players.length - 1, dismissed.size)]!;
      };

      let batter: string;
      let nonStriker: string;
      if (innBalls.length === 0) {
        batter = battingTeam.players[0]!;
        nonStriker = battingTeam.players[1]!;
      } else {
        const last = innBalls[innBalls.length - 1]!;
        const runsForSwap =
          last.extraType === 'bye' || last.extraType === 'legbye' ? last.runsExtras : last.runsOffBat;
        let nextS = last.batter;
        let nextNS = last.nonStriker;
        if (last.isWicket) {
          const outName = last.dismissedBatter ?? last.batter;
          const incoming = pickNextBatter();
          if (outName === nextS) nextS = incoming;
          else nextNS = incoming;
        }
        if (runsForSwap % 2 === 1) {
          [nextS, nextNS] = [nextNS, nextS];
        }
        if (last.isLegal && last.legalBallCount % 6 === 0) {
          [nextS, nextNS] = [nextNS, nextS];
        }
        batter = nextS;
        nonStriker = nextNS;
      }

      const bowler = bowlingTeam.bowlers[(over - 1) % bowlingTeam.bowlers.length]!;
      const outcome = forced
        ? outcomeFromForced(forced)
        : chooseRandomOutcome(over, match.totalOvers, wicketsBefore);

      const totalRuns = outcome.runsOffBat + outcome.runsExtras;
      const legalAfter = legalBefore + (outcome.isLegal ? 1 : 0);
      const runsAfter = runsBefore + totalRuns;
      const wicketsAfter = wicketsBefore + (outcome.isWicket ? 1 : 0);
      const label = buildBallLabel(outcome.runsOffBat, outcome.extraType, outcome.runsExtras, outcome.isWicket);
      const scoreAfter = `${runsAfter}/${wicketsAfter}`;
      const oversAfter = formatOvers(legalAfter);

      const inn1Runs = inn1Balls.reduce((s, b) => s + b.totalRuns, 0);
      const target = innings === 2 ? inn1Runs + 1 : null;
      const chased = target !== null && runsAfter >= target;
      const inningsFinished = wicketsAfter >= 10 || legalAfter >= maxLegalBalls || chased;

      let nextStatus: MatchStatus = 'live';
      let statusChanged: MatchStatus | null = null;
      if (inningsFinished) {
        nextStatus = innings === 1 ? 'innings_break' : 'completed';
        statusChanged = nextStatus;
      }

      // Persist atomically with strictly increasing seq
      const { ball, match: updatedMatch } = await this.repo.appendBall({
        matchId,
        gameId: match.gameId,
        innings,
        over,
        ballInOver,
        legalBallCount: legalAfter,
        batter,
        nonStriker,
        bowler,
        runsOffBat: outcome.runsOffBat,
        runsExtras: outcome.runsExtras,
        totalRuns,
        extraType: outcome.extraType,
        isLegal: outcome.isLegal,
        isWicket: outcome.isWicket,
        wicketType: outcome.wicketType,
        dismissedBatter: outcome.isWicket ? batter : null,
        label,
        scoreAfter,
        oversAfter,
        nextStatus,
      });

      const updatedGameBalls = [...gameBalls, ball];
      const scorecard = computeScorecard(updatedMatch, updatedGameBalls);

      // CRITICAL PATH: Fan out ball immediately (<50ms) BEFORE any AI call runs
      await this.bus.publish(matchId, {
        type: 'ball',
        seq: ball.seq,
        ball,
        scorecard,
        serverTs: Date.now(),
      });

      // Score predictions immediately when an over finishes (or innings ends early)
      const overFinished = (ball.isLegal && legalAfter % 6 === 0) || inningsFinished;
      if (overFinished) {
        const overRuns = updatedGameBalls
          .filter((b) => b.innings === innings && b.over === over)
          .reduce((s, b) => s + b.totalRuns, 0);
        const actualBucket = bucketForRuns(overRuns);
        const scoredCount = await this.repo.scoreOverPredictions(
          matchId,
          match.gameId,
          innings,
          over,
          overRuns,
          actualBucket,
          scorePrediction
        );
        await this.bus.publish(matchId, {
          type: 'prediction_scored',
          matchId,
          gameId: match.gameId,
          innings,
          over,
          actualRuns: overRuns,
          actualBucket,
        });
        if (scoredCount > 0) {
          const leaderboard = await this.repo.getLeaderboard(matchId);
          await this.bus.publish(matchId, { type: 'leaderboard', matchId, leaderboard });
        }
      }

      // NON-BLOCKING: Async AI ball commentary
      void this.attachCommentaryAsync(matchId, ball);

      // NON-BLOCKING: Bonus Web Push alert for wickets
      if (ball.isWicket) {
        void this.push.notifyWicket(updatedMatch, ball).catch((err) => {
          console.error('[push] notify error', err);
        });
      }

      // NON-BLOCKING: G2 AI Innings summary with 3 highlights when an innings concludes
      if (inningsFinished) {
        const innScorecard = scorecard.innings.find((i) => i.innings === innings);
        if (innScorecard) {
          void this.generateSummaryAsync(matchId, match.gameId, innScorecard);
        }
      }

      return { ball, scorecard, statusChanged };
    });
  }

  private async attachCommentaryAsync(matchId: string, ball: Ball): Promise<void> {
    try {
      const commentary = await generateBallCommentary(ball);
      await this.repo.updateBallCommentary(matchId, ball.seq, commentary);
      await this.bus.publish(matchId, {
        type: 'commentary',
        matchId,
        seq: ball.seq,
        commentary,
      });
    } catch (err) {
      console.error('[ai:commentary]', err);
    }
  }

  private async generateSummaryAsync(
    matchId: string,
    gameId: number,
    inn: Scorecard['innings'][number]
  ): Promise<void> {
    try {
      const generated = await generateInningsSummary(inn);
      const saved = await this.repo.saveInningsSummary({
        matchId,
        gameId,
        innings: inn.innings,
        headline: generated.headline,
        highlights: generated.highlights,
        teamCode: inn.battingTeam.code,
        score: `${inn.runs}/${inn.wickets}`,
        overs: inn.overs,
        source: generated.source,
      });
      await this.bus.publish(matchId, {
        type: 'innings_summary',
        matchId,
        summary: saved,
      });
    } catch (err) {
      console.error('[ai:summary]', err);
    }
  }
}
