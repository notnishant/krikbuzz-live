export type UserRole = 'fan' | 'admin';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
}

export type MatchStatus = 'live' | 'innings_break' | 'completed';

export type ExtraType = 'wide' | 'noball' | 'bye' | 'legbye' | null;

export type PredictionBucket = '0-5' | '6-10' | '11+';

export const PREDICTION_BUCKETS: readonly PredictionBucket[] = ['0-5', '6-10', '11+'] as const;

export interface TeamInfo {
  code: string;
  name: string;
  shortName: string;
  color: string;
  accentColor: string;
  players: string[];
  bowlers: string[];
}

export interface Match {
  id: string;
  title: string;
  venue: string;
  format: string;
  status: MatchStatus;
  totalOvers: number;
  gameId: number;
  lastSeq: number;
  teamA: TeamInfo;
  teamB: TeamInfo;
  battingFirst: 'A' | 'B';
  tossNote: string;
  startedAt: string;
  updatedAt: string;
}

export interface Ball {
  id: string;
  matchId: string;
  gameId: number;
  seq: number;
  innings: 1 | 2;
  over: number; // 1-indexed over number (1..totalOvers)
  ballInOver: number; // 1..6 legal ball slot
  legalBallCount: number; // cumulative legal balls in innings AFTER this delivery
  batter: string;
  nonStriker: string;
  bowler: string;
  runsOffBat: number;
  runsExtras: number;
  totalRuns: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  dismissedBatter: string | null;
  label: string; // e.g. "0", "1", "2", "4", "6", "W", "WD", "NB", "NB+4"
  scoreAfter: string; // e.g. "42/2"
  oversAfter: string; // e.g. "4.3"
  commentary: string | null;
  createdAt: string;
}

export interface BatterStats {
  name: string;
  teamCode: string;
  innings: 1 | 2;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissal: string | null;
  onStrike: boolean;
}

export interface BowlerStats {
  name: string;
  teamCode: string;
  innings: 1 | 2;
  legalBalls: number;
  overs: string;
  runs: number;
  wickets: number;
  wides: number;
  noBalls: number;
  economy: number;
}

export interface OverSummary {
  innings: 1 | 2;
  over: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  fours: number;
  sixes: number;
  extras: number;
  completed: boolean;
  bucket: PredictionBucket;
  balls: string[];
}

export interface FallOfWicket {
  wicketNumber: number;
  innings: 1 | 2;
  batter: string;
  teamRuns: number;
  overs: string;
  bowler: string;
  wicketType: string;
}

export interface InningsScorecard {
  innings: 1 | 2;
  battingTeam: TeamInfo;
  bowlingTeam: TeamInfo;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: number;
  fours: number;
  sixes: number;
  completed: boolean;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  overSummaries: OverSummary[];
  fallOfWickets: FallOfWicket[];
}

export interface Scorecard {
  matchId: string;
  gameId: number;
  lastSeq: number;
  status: MatchStatus;
  totalOvers: number;
  currentInnings: 1 | 2;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  target: number | null;
  runsNeeded: number | null;
  ballsRemaining: number | null;
  requiredRunRate: number | null;
  battingTeam: TeamInfo;
  bowlingTeam: TeamInfo;
  striker: BatterStats | null;
  nonStriker: BatterStats | null;
  currentBowler: BowlerStats | null;
  currentOverBalls: Ball[];
  currentPartnershipRuns: number;
  currentPartnershipBalls: number;
  nextOpenInnings: 1 | 2 | null;
  nextOpenOver: number | null;
  resultText: string | null;
  innings: InningsScorecard[];
}

export interface MatchSummary extends Match {
  scorecard: Scorecard;
}

export interface Prediction {
  id: string;
  matchId: string;
  gameId: number;
  userId: string;
  userName: string;
  innings: 1 | 2;
  over: number;
  bucket: PredictionBucket;
  actualRuns: number | null;
  actualBucket: PredictionBucket | null;
  pointsAwarded: number | null;
  scoredAt: string | null;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  points: number;
  exactHits: number;
  closeHits: number;
  totalPredictions: number;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  text: string;
  createdAt: string;
}

export interface InningsSummary {
  id: string;
  matchId: string;
  gameId: number;
  innings: 1 | 2;
  headline: string;
  highlights: string[];
  teamCode: string;
  score: string;
  overs: string;
  source: 'llm' | 'fallback';
  createdAt: string;
}

export interface MatchFacts {
  matchId: string;
  title: string;
  venue: string;
  status: MatchStatus;
  totalOvers: number;
  gameId: number;
  currentInnings: 1 | 2;
  battingTeam: string;
  bowlingTeam: string;
  score: string;
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
  target: number | null;
  runsNeeded: number | null;
  ballsRemaining: number | null;
  requiredRunRate: number | null;
  resultText: string | null;
  totalBallsRecorded: number;
  totalFours: number;
  totalSixes: number;
  totalExtras: number;
  topScorer: { name: string; team: string; runs: number; balls: number; fours: number; sixes: number; strikeRate: number } | null;
  topScorersTied: string[];
  topWicketTaker: { name: string; team: string; wickets: number; runs: number; overs: string; economy: number } | null;
  topWicketTakersTied: string[];
  currentStriker: { name: string; runs: number; balls: number } | null;
  currentNonStriker: { name: string; runs: number; balls: number } | null;
  currentBowler: { name: string; wickets: number; runs: number; overs: string } | null;
  currentPartnership: { runs: number; balls: number };
  batters: Array<{
    name: string;
    team: string;
    innings: 1 | 2;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    strikeRate: number;
    isOut: boolean;
    dismissal: string | null;
  }>;
  bowlers: Array<{
    name: string;
    team: string;
    innings: 1 | 2;
    overs: string;
    runs: number;
    wickets: number;
    economy: number;
  }>;
  inningsSummaries: Array<{
    innings: 1 | 2;
    team: string;
    runs: number;
    wickets: number;
    overs: string;
    runRate: number;
    fours: number;
    sixes: number;
    extras: number;
  }>;
  oversBreakdown: Array<{
    innings: 1 | 2;
    over: number;
    runs: number;
    wickets: number;
    bucket: PredictionBucket;
    balls: string[];
  }>;
  fallOfWickets: FallOfWicket[];
  lastSixBalls: Array<{
    seq: number;
    overs: string;
    label: string;
    batter: string;
    bowler: string;
    runs: number;
    isWicket: boolean;
  }>;
  allowedNumbers: number[];
}

export type WsServerMessage =
  | { type: 'welcome'; matchId: string; lastSeq: number; instanceId: string; replayCount: number; gameId: number }
  | { type: 'ball'; seq: number; ball: Ball; scorecard: Scorecard; serverTs: number }
  | { type: 'replay_done'; matchId: string; lastSeq: number }
  | { type: 'commentary'; matchId: string; seq: number; commentary: string }
  | { type: 'chat'; matchId: string; message: ChatMessage }
  | { type: 'leaderboard'; matchId: string; leaderboard: LeaderboardEntry[] }
  | { type: 'prediction_scored'; matchId: string; gameId: number; innings: 1 | 2; over: number; actualRuns: number; actualBucket: PredictionBucket }
  | { type: 'innings_summary'; matchId: string; summary: InningsSummary }
  | { type: 'match_reset'; matchId: string; gameId: number; lastSeq: number; scorecard: Scorecard }
  | { type: 'presence'; matchId: string; viewers: number }
  | { type: 'pong'; ts: number }
  | { type: 'error'; message: string };

export interface AskResponse {
  answer: string;
  grounded: boolean;
  refused: boolean;
  source: 'llm' | 'deterministic' | 'guardrail_fallback';
  factsUsed: string[];
}
