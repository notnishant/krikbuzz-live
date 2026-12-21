import type {
  Ball,
  ChatMessage,
  ExtraType,
  InningsSummary,
  LeaderboardEntry,
  Match,
  MatchStatus,
  Prediction,
  PredictionBucket,
  TeamInfo,
  User,
  UserRole,
} from '@krikbuzz/shared';

export interface StoredUser extends User {
  passwordHash: string;
}

export interface NewBallInput {
  matchId: string;
  gameId: number;
  innings: 1 | 2;
  over: number;
  ballInOver: number;
  legalBallCount: number;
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
  label: string;
  scoreAfter: string;
  oversAfter: string;
  nextStatus?: MatchStatus;
}

export interface CreatePredictionInput {
  matchId: string;
  gameId: number;
  userId: string;
  innings: 1 | 2;
  over: number;
  bucket: PredictionBucket;
}

export interface CreateChatInput {
  matchId: string;
  userId: string;
  text: string;
}

export interface CreateInningsSummaryInput {
  matchId: string;
  gameId: number;
  innings: 1 | 2;
  headline: string;
  highlights: string[];
  teamCode: string;
  score: string;
  overs: string;
  source: 'llm' | 'fallback';
}

export interface PushSubscriptionRecord {
  id: string;
  userId: string | null;
  matchId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  createdAt: string;
}

export interface MatchRepository {
  readonly driver: 'postgres' | 'sqlite';
  init(): Promise<void>;
  ping(): Promise<boolean>;
  close(): Promise<void>;

  // Users
  createUser(input: { email: string; name: string; passwordHash: string; role: UserRole }): Promise<StoredUser>;
  findUserByEmail(email: string): Promise<StoredUser | null>;
  findUserById(id: string): Promise<StoredUser | null>;

  // Matches
  upsertMatch(match: {
    id: string;
    title: string;
    venue: string;
    format: string;
    totalOvers: number;
    teamA: TeamInfo;
    teamB: TeamInfo;
    battingFirst: 'A' | 'B';
    tossNote: string;
  }): Promise<Match>;
  listMatches(): Promise<Match[]>;
  getMatch(id: string): Promise<Match | null>;
  updateMatchStatus(matchId: string, status: MatchStatus): Promise<Match>;
  startNewGame(matchId: string): Promise<Match>;

  // Balls (strictly monotonic seq per match assigned inside a DB transaction)
  appendBall(input: NewBallInput): Promise<{ ball: Ball; match: Match }>;
  getBallsSince(matchId: string, sinceSeq: number, limit?: number): Promise<Ball[]>;
  getGameBalls(matchId: string, gameId: number): Promise<Ball[]>;
  updateBallCommentary(matchId: string, seq: number, commentary: string): Promise<void>;

  // Predictions & Leaderboard
  createPrediction(input: CreatePredictionInput): Promise<Prediction>;
  getUserPredictions(matchId: string, gameId: number, userId: string): Promise<Prediction[]>;
  scoreOverPredictions(
    matchId: string,
    gameId: number,
    innings: 1 | 2,
    over: number,
    actualRuns: number,
    actualBucket: PredictionBucket,
    scorer: (predicted: PredictionBucket, actualRuns: number) => number
  ): Promise<number>;
  getLeaderboard(matchId: string, limit?: number): Promise<LeaderboardEntry[]>;

  // Chat
  createChatMessage(input: CreateChatInput): Promise<ChatMessage>;
  getRecentChat(matchId: string, limit?: number): Promise<ChatMessage[]>;

  // Innings Summaries (G2)
  saveInningsSummary(input: CreateInningsSummaryInput): Promise<InningsSummary>;
  getInningsSummaries(matchId: string, gameId?: number): Promise<InningsSummary[]>;

  // Push Subscriptions (Bonus)
  upsertPushSubscription(input: Omit<PushSubscriptionRecord, 'id' | 'createdAt'>): Promise<void>;
  deletePushSubscription(endpoint: string): Promise<void>;
  listPushSubscriptions(matchId: string): Promise<PushSubscriptionRecord[]>;
}
