import type {
  Ball,
  BatterStats,
  BowlerStats,
  ExtraType,
  FallOfWicket,
  InningsScorecard,
  Match,
  MatchFacts,
  MatchStatus,
  OverSummary,
  PredictionBucket,
  Scorecard,
} from './types.js';
import { getTeamsForInnings } from './matchData.js';

export function formatOvers(legalBalls: number): string {
  const safe = Math.max(0, Math.floor(legalBalls));
  const completed = Math.floor(safe / 6);
  const rem = safe % 6;
  return `${completed}.${rem}`;
}

export function calcRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function calcStrikeRate(runs: number, balls: number): number {
  if (balls <= 0) return 0;
  return Number(((runs * 100) / balls).toFixed(1));
}

export function calcEconomy(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function bucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function isValidBucket(value: unknown): value is PredictionBucket {
  return value === '0-5' || value === '6-10' || value === '11+';
}

export function scorePrediction(predicted: PredictionBucket, actualRuns: number): number {
  const actual = bucketForRuns(actualRuns);
  if (predicted === actual) return 10;
  const order: PredictionBucket[] = ['0-5', '6-10', '11+'];
  const diff = Math.abs(order.indexOf(predicted) - order.indexOf(actual));
  return diff === 1 ? 3 : 0;
}

export function buildBallLabel(
  runsOffBat: number,
  extraType: ExtraType,
  runsExtras: number,
  isWicket: boolean
): string {
  if (isWicket) {
    if (extraType === 'noball') return 'NB+W';
    if (extraType === 'wide') return 'WD+W';
    if (runsOffBat > 0) return `${runsOffBat}+W`;
    return 'W';
  }
  if (extraType === 'wide') {
    return runsExtras > 1 ? `WD+${runsExtras - 1}` : 'WD';
  }
  if (extraType === 'noball') {
    return runsOffBat > 0 ? `NB+${runsOffBat}` : 'NB';
  }
  if (extraType === 'bye') return `${runsExtras}B`;
  if (extraType === 'legbye') return `${runsExtras}LB`;
  return String(runsOffBat);
}

/**
 * Returns true if predictions for (targetInnings, targetOver) are locked.
 * An over locks the instant ANY delivery (legal OR wide/no-ball) is bowled in it,
 * or once the innings has moved on / match has ended.
 */
export function isOverLocked(
  ballsInCurrentGame: Ball[],
  matchStatus: MatchStatus,
  totalOvers: number,
  targetInnings: 1 | 2,
  targetOver: number
): boolean {
  if (targetOver < 1 || targetOver > totalOvers) return true;
  if (matchStatus === 'completed') return true;
  if (targetInnings === 1 && matchStatus === 'innings_break') return true;

  for (const ball of ballsInCurrentGame) {
    if (ball.innings > targetInnings) return true;
    if (ball.innings === targetInnings && ball.over >= targetOver) return true;
  }
  return false;
}

/**
 * Determines the next open (unlocked) innings and over for predictions.
 */
export function getNextOpenOver(
  ballsInCurrentGame: Ball[],
  matchStatus: MatchStatus,
  totalOvers: number
): { innings: 1 | 2 | null; over: number | null } {
  if (matchStatus === 'completed') return { innings: null, over: null };

  const hasInn2Ball = ballsInCurrentGame.some((b) => b.innings === 2);
  const currentInnings: 1 | 2 = matchStatus === 'innings_break' || hasInn2Ball ? 2 : 1;
  const innBalls = ballsInCurrentGame.filter((b) => b.innings === currentInnings);
  const maxStartedOver = innBalls.reduce((max, b) => Math.max(max, b.over), 0);
  const candidateOver = maxStartedOver + 1;

  if (candidateOver <= totalOvers) {
    return { innings: currentInnings, over: candidateOver };
  }
  if (currentInnings === 1) {
    return { innings: 2, over: 1 };
  }
  return { innings: null, over: null };
}

function buildInningsScorecard(
  match: Match,
  inningsNum: 1 | 2,
  innBalls: Ball[],
  allBalls: Ball[]
): InningsScorecard {
  const { battingTeam, bowlingTeam } = getTeamsForInnings(
    match.teamA,
    match.teamB,
    match.battingFirst,
    inningsNum
  );

  const battersMap = new Map<string, BatterStats>();
  const bowlersMap = new Map<string, BowlerStats>();
  const oversMap = new Map<number, OverSummary>();
  const fallOfWickets: FallOfWicket[] = [];

  const getBatter = (name: string): BatterStats => {
    let b = battersMap.get(name);
    if (!b) {
      b = {
        name,
        teamCode: battingTeam.code,
        innings: inningsNum,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
        dismissal: null,
        onStrike: false,
      };
      battersMap.set(name, b);
    }
    return b;
  };

  const getBowler = (name: string): BowlerStats => {
    let bw = bowlersMap.get(name);
    if (!bw) {
      bw = {
        name,
        teamCode: bowlingTeam.code,
        innings: inningsNum,
        legalBalls: 0,
        overs: '0.0',
        runs: 0,
        wickets: 0,
        wides: 0,
        noBalls: 0,
        economy: 0,
      };
      bowlersMap.set(name, bw);
    }
    return bw;
  };

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extras = 0;
  let fours = 0;
  let sixes = 0;

  const sorted = [...innBalls].sort((a, b) => a.seq - b.seq);
  for (const ball of sorted) {
    runs += ball.totalRuns;
    extras += ball.runsExtras;
    if (ball.isLegal) legalBalls += 1;

    const batter = getBatter(ball.batter);
    getBatter(ball.nonStriker);
    const bowler = getBowler(ball.bowler);

    // Wides do not count as balls faced by batter; no-balls do
    if (ball.extraType !== 'wide') {
      batter.balls += 1;
    }
    if (ball.extraType === null || ball.extraType === 'noball') {
      batter.runs += ball.runsOffBat;
      if (ball.runsOffBat === 4) {
        batter.fours += 1;
        fours += 1;
      } else if (ball.runsOffBat === 6) {
        batter.sixes += 1;
        sixes += 1;
      }
    }

    // Byes/legbyes are not charged to the bowler
    if (ball.extraType !== 'bye' && ball.extraType !== 'legbye') {
      bowler.runs += ball.totalRuns;
    }
    if (ball.extraType === 'wide') bowler.wides += 1;
    if (ball.extraType === 'noball') bowler.noBalls += 1;
    if (ball.isLegal) bowler.legalBalls += 1;

    if (ball.isWicket) {
      wickets += 1;
      const outName = ball.dismissedBatter ?? ball.batter;
      const outBatter = getBatter(outName);
      outBatter.isOut = true;
      const wType = ball.wicketType ?? 'out';
      outBatter.dismissal = wType === 'run out' ? 'run out' : `${wType} b ${ball.bowler}`;
      if (wType !== 'run out') {
        bowler.wickets += 1;
      }
      fallOfWickets.push({
        wicketNumber: wickets,
        innings: inningsNum,
        batter: outName,
        teamRuns: runs,
        overs: formatOvers(legalBalls),
        bowler: ball.bowler,
        wicketType: wType,
      });
    }

    let overSum = oversMap.get(ball.over);
    if (!overSum) {
      overSum = {
        innings: inningsNum,
        over: ball.over,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        fours: 0,
        sixes: 0,
        extras: 0,
        completed: false,
        bucket: '0-5',
        balls: [],
      };
      oversMap.set(ball.over, overSum);
    }
    overSum.runs += ball.totalRuns;
    overSum.extras += ball.runsExtras;
    if (ball.isWicket) overSum.wickets += 1;
    if (ball.isLegal) overSum.legalBalls += 1;
    if (ball.runsOffBat === 4) overSum.fours += 1;
    if (ball.runsOffBat === 6) overSum.sixes += 1;
    overSum.balls.push(ball.label);
    overSum.completed = overSum.legalBalls >= 6;
    overSum.bucket = bucketForRuns(overSum.runs);
  }

  // Finalize batter & bowler rates
  const batters = [...battersMap.values()].map((b) => ({
    ...b,
    strikeRate: calcStrikeRate(b.runs, b.balls),
  }));
  const bowlers = [...bowlersMap.values()].map((bw) => ({
    ...bw,
    overs: formatOvers(bw.legalBalls),
    economy: calcEconomy(bw.runs, bw.legalBalls),
  }));

  const maxLegalBalls = match.totalOvers * 6;
  const inn1Runs =
    inningsNum === 2
      ? allBalls.filter((b) => b.innings === 1).reduce((s, b) => s + b.totalRuns, 0)
      : 0;
  const target = inningsNum === 2 ? inn1Runs + 1 : null;
  const chasedDown = target !== null && runs >= target;
  const allOut = wickets >= 10;
  const oversComplete = legalBalls >= maxLegalBalls;
  const completed = allOut || oversComplete || chasedDown || (inningsNum === 1 && match.status !== 'live' ? true : inningsNum === 1 && allBalls.some((b) => b.innings === 2));

  const overSummaries = [...oversMap.values()].sort((a, b) => a.over - b.over);

  return {
    innings: inningsNum,
    battingTeam,
    bowlingTeam,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calcRunRate(runs, legalBalls),
    extras,
    fours,
    sixes,
    completed,
    batters,
    bowlers,
    overSummaries,
    fallOfWickets,
  };
}

/**
 * Computes the complete, exact scorecard from persisted balls of the current gameId.
 * Pure function: easy to test and share between server and offline PWA client.
 */
export function computeScorecard(match: Match, gameBalls: Ball[]): Scorecard {
  const sorted = [...gameBalls].sort((a, b) => a.seq - b.seq);
  const inn1Balls = sorted.filter((b) => b.innings === 1);
  const inn2Balls = sorted.filter((b) => b.innings === 2);

  const inn1 = buildInningsScorecard(match, 1, inn1Balls, sorted);
  const hasInn2 = inn2Balls.length > 0 || match.status === 'innings_break';
  const inn2 = hasInn2 ? buildInningsScorecard(match, 2, inn2Balls, sorted) : null;

  const active = inn2 ?? inn1;
  const target = inn2 ? inn1.runs + 1 : null;
  const maxLegalBalls = match.totalOvers * 6;
  const ballsRemaining = Math.max(0, maxLegalBalls - active.legalBalls);
  const runsNeeded = target !== null ? Math.max(0, target - active.runs) : null;
  const requiredRunRate =
    runsNeeded !== null && runsNeeded > 0 && ballsRemaining > 0
      ? calcRunRate(runsNeeded, ballsRemaining)
      : null;

  // Determine current striker, non-striker, and bowler
  const activeBalls = inn2 ? inn2Balls : inn1Balls;
  const notOutBatters = active.batters.filter((b) => !b.isOut);
  let striker: BatterStats | null = null;
  let nonStriker: BatterStats | null = null;
  let currentBowler: BowlerStats | null = null;

  if (activeBalls.length > 0) {
    const lastBall = activeBalls[activeBalls.length - 1]!;
    currentBowler = active.bowlers.find((bw) => bw.name === lastBall.bowler) ?? null;

    // Infer next striker from last ball rotation (or newly arriving batter if wicket fell)
    const runsForSwap =
      lastBall.extraType === 'bye' || lastBall.extraType === 'legbye'
        ? lastBall.runsExtras
        : lastBall.runsOffBat;
    let nextStrikerName = lastBall.batter;
    let nextNonStrikerName = lastBall.nonStriker;
    if (runsForSwap % 2 === 1) {
      [nextStrikerName, nextNonStrikerName] = [nextNonStrikerName, nextStrikerName];
    }
    if (lastBall.isLegal && lastBall.legalBallCount % 6 === 0) {
      [nextStrikerName, nextNonStrikerName] = [nextNonStrikerName, nextStrikerName];
    }
    striker = notOutBatters.find((b) => b.name === nextStrikerName) ?? notOutBatters[0] ?? null;
    nonStriker =
      notOutBatters.find((b) => b.name !== striker?.name && b.name === nextNonStrikerName) ??
      notOutBatters.find((b) => b.name !== striker?.name) ??
      null;
    if (striker) striker = { ...striker, onStrike: true };
    if (nonStriker) nonStriker = { ...nonStriker, onStrike: false };
  }

  // Current over balls
  const latestOver = activeBalls.length > 0 ? activeBalls[activeBalls.length - 1]!.over : 0;
  const lastOverComplete =
    latestOver > 0 &&
    activeBalls.filter((b) => b.over === latestOver && b.isLegal).length >= 6;
  const currentOverBalls =
    latestOver > 0 && !lastOverComplete
      ? activeBalls.filter((b) => b.over === latestOver)
      : lastOverComplete && match.status === 'live'
        ? []
        : activeBalls.filter((b) => b.over === latestOver);

  // Current partnership runs/balls since last wicket
  let currentPartnershipRuns = 0;
  let currentPartnershipBalls = 0;
  for (let i = activeBalls.length - 1; i >= 0; i -= 1) {
    const b = activeBalls[i]!;
    if (b.isWicket) break;
    currentPartnershipRuns += b.totalRuns;
    if (b.extraType !== 'wide') currentPartnershipBalls += 1;
  }

  // Match result text if completed
  let resultText: string | null = null;
  if (inn2 && (inn2.runs >= inn1.runs + 1 || inn2.wickets >= 10 || inn2.legalBalls >= maxLegalBalls || match.status === 'completed')) {
    if (inn2.runs > inn1.runs) {
      const wktsLeft = Math.max(0, 10 - inn2.wickets);
      resultText = `${inn2.battingTeam.name} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}`;
    } else if (inn1.runs > inn2.runs) {
      const margin = inn1.runs - inn2.runs;
      resultText = `${inn1.battingTeam.name} won by ${margin} run${margin === 1 ? '' : 's'}`;
    } else {
      resultText = 'Match Tied!';
    }
  } else if (match.status === 'innings_break') {
    resultText = `${inn1.battingTeam.name} posted ${inn1.runs}/${inn1.wickets}. Target ${inn1.runs + 1}`;
  }

  const nextOpen = getNextOpenOver(sorted, match.status, match.totalOvers);
  const lastSeq = sorted.length > 0 ? sorted[sorted.length - 1]!.seq : match.lastSeq;

  return {
    matchId: match.id,
    gameId: match.gameId,
    lastSeq,
    status: match.status,
    totalOvers: match.totalOvers,
    currentInnings: active.innings,
    runs: active.runs,
    wickets: active.wickets,
    legalBalls: active.legalBalls,
    overs: active.overs,
    runRate: active.runRate,
    target,
    runsNeeded,
    ballsRemaining,
    requiredRunRate,
    battingTeam: active.battingTeam,
    bowlingTeam: active.bowlingTeam,
    striker,
    nonStriker,
    currentBowler,
    currentOverBalls,
    currentPartnershipRuns,
    currentPartnershipBalls,
    nextOpenInnings: nextOpen.innings,
    nextOpenOver: nextOpen.over,
    resultText,
    innings: inn2 ? [inn1, inn2] : [inn1],
  };
}

/**
 * Extracts deterministic, verifiable facts from stored balls.
 * Used as the ONLY source of truth for AI "Ask the match" and hallucination checks.
 */
export function computeMatchFacts(match: Match, gameBalls: Ball[]): MatchFacts {
  const sc = computeScorecard(match, gameBalls);
  const allBatters = sc.innings.flatMap((inn) => inn.batters);
  const allBowlers = sc.innings.flatMap((inn) => inn.bowlers);

  const sortedBatters = [...allBatters].sort((a, b) => b.runs - a.runs || a.balls - b.balls);
  const maxRuns = sortedBatters[0]?.runs ?? 0;
  const topBat = sortedBatters.length > 0 && maxRuns > 0 ? sortedBatters[0]! : null;
  const topScorersTied = topBat
    ? sortedBatters.filter((b) => b.runs === maxRuns).map((b) => b.name)
    : [];

  const sortedBowlers = [...allBowlers].sort(
    (a, b) => b.wickets - a.wickets || a.economy - b.economy || a.runs - b.runs
  );
  const maxWkts = sortedBowlers[0]?.wickets ?? 0;
  const topBowl = sortedBowlers.length > 0 && maxWkts > 0 ? sortedBowlers[0]! : null;
  const topWicketTakersTied = topBowl
    ? sortedBowlers.filter((bw) => bw.wickets === maxWkts).map((bw) => bw.name)
    : [];

  const totalFours = sc.innings.reduce((s, i) => s + i.fours, 0);
  const totalSixes = sc.innings.reduce((s, i) => s + i.sixes, 0);
  const totalExtras = sc.innings.reduce((s, i) => s + i.extras, 0);
  const oversBreakdown = sc.innings.flatMap((i) =>
    i.overSummaries.map((o) => ({
      innings: o.innings,
      over: o.over,
      runs: o.runs,
      wickets: o.wickets,
      bucket: o.bucket,
      balls: o.balls,
    }))
  );
  const fallOfWickets = sc.innings.flatMap((i) => i.fallOfWickets);
  const sortedBalls = [...gameBalls].sort((a, b) => a.seq - b.seq);
  const lastSixBalls = sortedBalls.slice(-6).map((b) => ({
    seq: b.seq,
    overs: b.oversAfter,
    label: b.label,
    batter: b.batter,
    bowler: b.bowler,
    runs: b.totalRuns,
    isWicket: b.isWicket,
  }));

  // Collect every exact number allowed in an AI answer for post-generation guardrail checks
  const nums = new Set<number>([0, 1, 2, 3, 4, 6, 10, match.totalOvers, match.gameId, sc.currentInnings]);
  const addNum = (n: number | null | undefined) => {
    if (n !== null && n !== undefined && Number.isFinite(n)) {
      nums.add(n);
      nums.add(Math.floor(n));
      nums.add(Math.round(n));
    }
  };
  addNum(sc.runs);
  addNum(sc.wickets);
  addNum(sc.legalBalls);
  addNum(sc.runRate);
  addNum(sc.target);
  addNum(sc.runsNeeded);
  addNum(sc.ballsRemaining);
  addNum(sc.requiredRunRate);
  addNum(sc.currentPartnershipRuns);
  addNum(sc.currentPartnershipBalls);
  addNum(totalFours);
  addNum(totalSixes);
  addNum(totalExtras);
  addNum(totalFours + totalSixes);
  addNum(gameBalls.length);
  for (const part of sc.overs.split('.')) addNum(Number(part));
  addNum(Number(sc.overs));
  for (const inn of sc.innings) {
    addNum(inn.runs);
    addNum(inn.wickets);
    addNum(inn.runRate);
    addNum(inn.fours);
    addNum(inn.sixes);
    addNum(inn.extras);
    addNum(Number(inn.overs));
    for (const part of inn.overs.split('.')) addNum(Number(part));
  }
  for (const b of allBatters) {
    addNum(b.runs);
    addNum(b.balls);
    addNum(b.fours);
    addNum(b.sixes);
    addNum(b.strikeRate);
  }
  for (const bw of allBowlers) {
    addNum(bw.wickets);
    addNum(bw.runs);
    addNum(bw.economy);
    addNum(Number(bw.overs));
    for (const part of bw.overs.split('.')) addNum(Number(part));
  }
  for (const o of oversBreakdown) {
    addNum(o.over);
    addNum(o.runs);
    addNum(o.wickets);
  }
  for (const f of fallOfWickets) {
    addNum(f.wicketNumber);
    addNum(f.teamRuns);
    addNum(Number(f.overs));
  }
  for (const b of lastSixBalls) {
    addNum(b.runs);
    addNum(b.seq);
    addNum(Number(b.overs));
  }

  return {
    matchId: match.id,
    title: match.title,
    venue: match.venue,
    status: match.status,
    totalOvers: match.totalOvers,
    gameId: match.gameId,
    currentInnings: sc.currentInnings,
    battingTeam: sc.battingTeam.name,
    bowlingTeam: sc.bowlingTeam.name,
    score: `${sc.runs}/${sc.wickets}`,
    runs: sc.runs,
    wickets: sc.wickets,
    overs: sc.overs,
    runRate: sc.runRate,
    target: sc.target,
    runsNeeded: sc.runsNeeded,
    ballsRemaining: sc.ballsRemaining,
    requiredRunRate: sc.requiredRunRate,
    resultText: sc.resultText,
    totalBallsRecorded: sortedBalls.length,
    totalFours,
    totalSixes,
    totalExtras,
    topScorer: topBat
      ? {
          name: topBat.name,
          team: topBat.teamCode,
          runs: topBat.runs,
          balls: topBat.balls,
          fours: topBat.fours,
          sixes: topBat.sixes,
          strikeRate: topBat.strikeRate,
        }
      : null,
    topScorersTied,
    topWicketTaker: topBowl
      ? {
          name: topBowl.name,
          team: topBowl.teamCode,
          wickets: topBowl.wickets,
          runs: topBowl.runs,
          overs: topBowl.overs,
          economy: topBowl.economy,
        }
      : null,
    topWicketTakersTied,
    currentStriker: sc.striker ? { name: sc.striker.name, runs: sc.striker.runs, balls: sc.striker.balls } : null,
    currentNonStriker: sc.nonStriker
      ? { name: sc.nonStriker.name, runs: sc.nonStriker.runs, balls: sc.nonStriker.balls }
      : null,
    currentBowler: sc.currentBowler
      ? {
          name: sc.currentBowler.name,
          wickets: sc.currentBowler.wickets,
          runs: sc.currentBowler.runs,
          overs: sc.currentBowler.overs,
        }
      : null,
    currentPartnership: {
      runs: sc.currentPartnershipRuns,
      balls: sc.currentPartnershipBalls,
    },
    batters: sortedBatters.map((b) => ({
      name: b.name,
      team: b.teamCode,
      innings: b.innings,
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
      strikeRate: b.strikeRate,
      isOut: b.isOut,
      dismissal: b.dismissal,
    })),
    bowlers: sortedBowlers.map((bw) => ({
      name: bw.name,
      team: bw.teamCode,
      innings: bw.innings,
      overs: bw.overs,
      runs: bw.runs,
      wickets: bw.wickets,
      economy: bw.economy,
    })),
    inningsSummaries: sc.innings.map((inn) => ({
      innings: inn.innings,
      team: inn.battingTeam.name,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: inn.overs,
      runRate: inn.runRate,
      fours: inn.fours,
      sixes: inn.sixes,
      extras: inn.extras,
    })),
    oversBreakdown,
    fallOfWickets,
    lastSixBalls,
    allowedNumbers: [...nums].sort((a, b) => a - b),
  };
}
