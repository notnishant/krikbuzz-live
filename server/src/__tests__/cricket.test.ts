import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bucketForRuns,
  calcRunRate,
  computeMatchFacts,
  computeScorecard,
  DEMO_MATCH_ID,
  formatOvers,
  isOverLocked,
  scorePrediction,
  TEAM_AUSTRALIA,
  TEAM_INDIA,
  type Ball,
  type Match,
} from '@krikbuzz/shared';

function makeMatch(): Match {
  return {
    id: DEMO_MATCH_ID,
    title: 'IND vs AUS Test',
    venue: 'Wankhede',
    format: 'T10',
    status: 'live',
    totalOvers: 10,
    gameId: 1,
    lastSeq: 0,
    teamA: TEAM_INDIA,
    teamB: TEAM_AUSTRALIA,
    battingFirst: 'A',
    tossNote: 'IND chose to bat',
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function makeBall(overrides: Partial<Ball> & { seq: number }): Ball {
  return {
    id: `b-${overrides.seq}`,
    matchId: DEMO_MATCH_ID,
    gameId: 1,
    innings: 1,
    over: 1,
    ballInOver: 1,
    legalBallCount: 1,
    batter: 'Y. Jaiswal',
    nonStriker: 'R. Sharma (c)',
    bowler: 'M. Starc',
    runsOffBat: 0,
    runsExtras: 0,
    totalRuns: 0,
    extraType: null,
    isLegal: true,
    isWicket: false,
    wicketType: null,
    dismissedBatter: null,
    label: '0',
    scoreAfter: '0/0',
    oversAfter: '0.1',
    commentary: null,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

test('formatOvers and calcRunRate handle legal balls accurately', () => {
  assert.equal(formatOvers(0), '0.0');
  assert.equal(formatOvers(5), '0.5');
  assert.equal(formatOvers(6), '1.0');
  assert.equal(formatOvers(14), '2.2');
  assert.equal(calcRunRate(18, 12), 9);
  assert.equal(calcRunRate(0, 0), 0);
  assert.equal(calcRunRate(10, 6), 10);
});

test('bucketForRuns and scorePrediction follow 10/3/0 scoring rules', () => {
  assert.equal(bucketForRuns(0), '0-5');
  assert.equal(bucketForRuns(5), '0-5');
  assert.equal(bucketForRuns(6), '6-10');
  assert.equal(bucketForRuns(10), '6-10');
  assert.equal(bucketForRuns(11), '11+');
  assert.equal(bucketForRuns(24), '11+');

  assert.equal(scorePrediction('0-5', 4), 10);
  assert.equal(scorePrediction('6-10', 4), 3);
  assert.equal(scorePrediction('11+', 4), 0);
  assert.equal(scorePrediction('6-10', 8), 10);
  assert.equal(scorePrediction('0-5', 8), 3);
  assert.equal(scorePrediction('11+', 8), 3);
  assert.equal(scorePrediction('11+', 15), 10);
  assert.equal(scorePrediction('0-5', 15), 0);
});

test('scorecard excludes wides and no-balls from legal overs', () => {
  const match = makeMatch();
  const balls: Ball[] = [
    makeBall({ seq: 1, runsOffBat: 4, totalRuns: 4, label: '4', legalBallCount: 1, oversAfter: '0.1' }),
    makeBall({ seq: 2, runsExtras: 1, totalRuns: 1, extraType: 'wide', isLegal: false, label: 'WD', legalBallCount: 1, oversAfter: '0.1' }),
    makeBall({ seq: 3, runsOffBat: 6, runsExtras: 1, totalRuns: 7, extraType: 'noball', isLegal: false, label: 'NB+6', legalBallCount: 1, oversAfter: '0.1' }),
    makeBall({ seq: 4, isWicket: true, wicketType: 'bowled', dismissedBatter: 'Y. Jaiswal', label: 'W', legalBallCount: 2, oversAfter: '0.2' }),
  ];

  const sc = computeScorecard(match, balls);
  assert.equal(sc.runs, 12);
  assert.equal(sc.wickets, 1);
  assert.equal(sc.legalBalls, 2);
  assert.equal(sc.overs, '0.2');
  assert.equal(sc.runRate, 36);

  const facts = computeMatchFacts(match, balls);
  assert.equal(facts.topScorer?.name, 'Y. Jaiswal');
  assert.equal(facts.topScorer?.runs, 10);
  assert.equal(facts.topWicketTaker?.name, 'M. Starc');
  assert.equal(facts.topWicketTaker?.wickets, 1);
  assert.equal(facts.totalFours, 1);
  assert.equal(facts.totalSixes, 1);
  assert.equal(facts.totalExtras, 2);
});

test('isOverLocked locks on the very first ball even if it is a wide', () => {
  const balls: Ball[] = [
    makeBall({ seq: 1, innings: 1, over: 1, extraType: 'wide', isLegal: false, legalBallCount: 0, oversAfter: '0.0', label: 'WD' }),
  ];
  assert.equal(isOverLocked(balls, 'live', 10, 1, 1), true);
  assert.equal(isOverLocked(balls, 'live', 10, 1, 2), false);
  assert.equal(isOverLocked([], 'live', 10, 1, 1), false);
  assert.equal(isOverLocked([], 'completed', 10, 1, 1), true);
});
