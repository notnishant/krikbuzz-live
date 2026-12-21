import assert from 'node:assert/strict';
import test from 'node:test';
import {
  checkAbuseDeterministic,
  computeMatchFacts,
  DEMO_MATCH_ID,
  TEAM_AUSTRALIA,
  TEAM_INDIA,
  type Match,
} from '@krikbuzz/shared';
import { answerDeterministically, verifyNumbersGrounded } from '../ai/ask.js';

const baseMatch: Match = {
  id: DEMO_MATCH_ID,
  title: 'IND vs AUS',
  venue: 'Wankhede',
  format: 'T10',
  status: 'live',
  totalOvers: 10,
  gameId: 1,
  lastSeq: 1,
  teamA: TEAM_INDIA,
  teamB: TEAM_AUSTRALIA,
  battingFirst: 'A',
  tossNote: '',
  startedAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

test('verifyNumbersGrounded rejects hallucinated numbers not in match facts', () => {
  const facts = computeMatchFacts(baseMatch, [
    {
      id: 'b1',
      matchId: DEMO_MATCH_ID,
      gameId: 1,
      seq: 1,
      innings: 1,
      over: 1,
      ballInOver: 1,
      legalBallCount: 1,
      batter: 'V. Kohli',
      nonStriker: 'R. Sharma (c)',
      bowler: 'M. Starc',
      runsOffBat: 4,
      runsExtras: 0,
      totalRuns: 4,
      extraType: null,
      isLegal: true,
      isWicket: false,
      wicketType: null,
      dismissedBatter: null,
      label: '4',
      scoreAfter: '4/0',
      oversAfter: '0.1',
      commentary: null,
      createdAt: new Date().toISOString(),
    },
  ]);

  assert.equal(verifyNumbersGrounded('V. Kohli has scored 4 runs off 1 ball.', facts.allowedNumbers).ok, true);
  const bad = verifyNumbersGrounded('V. Kohli scored 87 runs in 42 balls!', facts.allowedNumbers);
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.ungroundedNumbers, [87, 42]);
});

test('answerDeterministically refuses out-of-scope questions', () => {
  const facts = computeMatchFacts(baseMatch, []);
  const res = answerDeterministically("What's the weather in Mumbai today?", facts);
  assert.equal(res.refused, true);
  assert.equal(res.grounded, true);
});

test('deterministic moderation catches abuse & leetspeak while allowing cricket banter', () => {
  assert.equal(checkAbuseDeterministic('What a massive six by Kohli! IND will win!').flagged, false);
  assert.equal(checkAbuseDeterministic('You are a total idiot and f*ck you').flagged, true);
  assert.equal(checkAbuseDeterministic('sh1t bowler').flagged, true);
  assert.equal(checkAbuseDeterministic('kys loser').flagged, true);
});
