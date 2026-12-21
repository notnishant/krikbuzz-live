import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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
  UserRole,
} from '@krikbuzz/shared';
import type {
  CreateChatInput,
  CreateInningsSummaryInput,
  CreatePredictionInput,
  MatchRepository,
  NewBallInput,
  PushSubscriptionRecord,
  StoredUser,
} from './types.js';

interface SqliteStatement {
  run(...params: unknown[]): { changes: number };
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Record<string, unknown>[];
}

interface SqliteDb {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

function nowIso(): string {
  return new Date().toISOString();
}

function mapUser(row: Record<string, unknown>): StoredUser {
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    passwordHash: String(row.password_hash),
    role: row.role as UserRole,
    createdAt: String(row.created_at),
  };
}

function mapMatch(row: Record<string, unknown>): Match {
  return {
    id: String(row.id),
    title: String(row.title),
    venue: String(row.venue),
    format: String(row.format),
    status: row.status as MatchStatus,
    totalOvers: Number(row.total_overs),
    gameId: Number(row.game_id),
    lastSeq: Number(row.last_seq),
    teamA: JSON.parse(String(row.team_a_json)) as TeamInfo,
    teamB: JSON.parse(String(row.team_b_json)) as TeamInfo,
    battingFirst: row.batting_first as 'A' | 'B',
    tossNote: String(row.toss_note ?? ''),
    startedAt: String(row.started_at),
    updatedAt: String(row.updated_at),
  };
}

function mapBall(row: Record<string, unknown>): Ball {
  return {
    id: String(row.id),
    matchId: String(row.match_id),
    gameId: Number(row.game_id),
    seq: Number(row.seq),
    innings: Number(row.innings) as 1 | 2,
    over: Number(row.over_num),
    ballInOver: Number(row.ball_in_over),
    legalBallCount: Number(row.legal_ball_count),
    batter: String(row.batter),
    nonStriker: String(row.non_striker),
    bowler: String(row.bowler),
    runsOffBat: Number(row.runs_off_bat),
    runsExtras: Number(row.runs_extras),
    totalRuns: Number(row.total_runs),
    extraType: row.extra_type ? (String(row.extra_type) as ExtraType) : null,
    isLegal: Boolean(row.is_legal),
    isWicket: Boolean(row.is_wicket),
    wicketType: row.wicket_type ? String(row.wicket_type) : null,
    dismissedBatter: row.dismissed_batter ? String(row.dismissed_batter) : null,
    label: String(row.label),
    scoreAfter: String(row.score_after),
    oversAfter: String(row.overs_after),
    commentary: row.commentary ? String(row.commentary) : null,
    createdAt: String(row.created_at),
  };
}

function mapPrediction(row: Record<string, unknown>): Prediction {
  return {
    id: String(row.id),
    matchId: String(row.match_id),
    gameId: Number(row.game_id),
    userId: String(row.user_id),
    userName: String(row.user_name ?? ''),
    innings: Number(row.innings) as 1 | 2,
    over: Number(row.over_num),
    bucket: row.bucket as PredictionBucket,
    actualRuns: row.actual_runs === null || row.actual_runs === undefined ? null : Number(row.actual_runs),
    actualBucket: row.actual_bucket ? (row.actual_bucket as PredictionBucket) : null,
    pointsAwarded:
      row.points_awarded === null || row.points_awarded === undefined ? null : Number(row.points_awarded),
    scoredAt: row.scored_at ? String(row.scored_at) : null,
    createdAt: String(row.created_at),
  };
}

/**
 * Zero-config persistent SQLite repository using Node's built-in `node:sqlite`.
 * Used locally and in automated tests when DATABASE_URL is unset.
 * Production (Render + Neon / Docker Compose) uses PostgresRepository.
 */
export class SqliteRepository implements MatchRepository {
  readonly driver = 'sqlite' as const;
  private db!: SqliteDb;

  constructor(private readonly filePath: string) {}

  async init(): Promise<void> {
    if (this.filePath !== ':memory:') {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    }
    const mod = (await import('node:sqlite' as string)) as {
      DatabaseSync: new (filename: string) => SqliteDb;
    };
    this.db = new mod.DatabaseSync(this.filePath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('fan', 'admin')) DEFAULT 'fan',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS matches (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        venue TEXT NOT NULL,
        format TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('live', 'innings_break', 'completed')) DEFAULT 'live',
        total_overs INTEGER NOT NULL DEFAULT 10,
        game_id INTEGER NOT NULL DEFAULT 1,
        last_seq INTEGER NOT NULL DEFAULT 0,
        team_a_json TEXT NOT NULL,
        team_b_json TEXT NOT NULL,
        batting_first TEXT NOT NULL CHECK (batting_first IN ('A', 'B')) DEFAULT 'A',
        toss_note TEXT NOT NULL DEFAULT '',
        started_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS balls (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        game_id INTEGER NOT NULL,
        seq INTEGER NOT NULL,
        innings INTEGER NOT NULL CHECK (innings IN (1, 2)),
        over_num INTEGER NOT NULL,
        ball_in_over INTEGER NOT NULL,
        legal_ball_count INTEGER NOT NULL,
        batter TEXT NOT NULL,
        non_striker TEXT NOT NULL,
        bowler TEXT NOT NULL,
        runs_off_bat INTEGER NOT NULL DEFAULT 0,
        runs_extras INTEGER NOT NULL DEFAULT 0,
        total_runs INTEGER NOT NULL DEFAULT 0,
        extra_type TEXT,
        is_legal INTEGER NOT NULL DEFAULT 1,
        is_wicket INTEGER NOT NULL DEFAULT 0,
        wicket_type TEXT,
        dismissed_batter TEXT,
        label TEXT NOT NULL,
        score_after TEXT NOT NULL,
        overs_after TEXT NOT NULL,
        commentary TEXT,
        created_at TEXT NOT NULL,
        UNIQUE (match_id, seq)
      );

      CREATE INDEX IF NOT EXISTS idx_balls_match_seq ON balls (match_id, seq);
      CREATE INDEX IF NOT EXISTS idx_balls_match_game_seq ON balls (match_id, game_id, seq);

      CREATE TABLE IF NOT EXISTS predictions (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        game_id INTEGER NOT NULL,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        innings INTEGER NOT NULL CHECK (innings IN (1, 2)),
        over_num INTEGER NOT NULL,
        bucket TEXT NOT NULL CHECK (bucket IN ('0-5', '6-10', '11+')),
        actual_runs INTEGER,
        actual_bucket TEXT,
        points_awarded INTEGER,
        scored_at TEXT,
        created_at TEXT NOT NULL,
        UNIQUE (match_id, game_id, user_id, innings, over_num)
      );

      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        text TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS innings_summaries (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        game_id INTEGER NOT NULL,
        innings INTEGER NOT NULL CHECK (innings IN (1, 2)),
        headline TEXT NOT NULL,
        highlights_json TEXT NOT NULL,
        team_code TEXT NOT NULL,
        score TEXT NOT NULL,
        overs TEXT NOT NULL,
        source TEXT NOT NULL CHECK (source IN ('llm', 'fallback')) DEFAULT 'llm',
        created_at TEXT NOT NULL,
        UNIQUE (match_id, game_id, innings)
      );

      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id TEXT PRIMARY KEY,
        user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        endpoint TEXT NOT NULL UNIQUE,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  async ping(): Promise<boolean> {
    try {
      this.db.prepare('SELECT 1 AS ok').get();
      return true;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    this.db.close();
  }

  async createUser(input: {
    email: string;
    name: string;
    passwordHash: string;
    role: UserRole;
  }): Promise<StoredUser> {
    const id = crypto.randomUUID();
    const ts = nowIso();
    try {
      this.db
        .prepare(
          `INSERT INTO users (id, email, name, password_hash, role, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(id, input.email.toLowerCase(), input.name.trim(), input.passwordHash, input.role, ts);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE')) {
        const dup = new Error('Email already registered') as Error & { code?: string };
        dup.code = '23505';
        throw dup;
      }
      throw err;
    }
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id)!;
    return mapUser(row);
  }

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const row = this.db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase());
    return row ? mapUser(row) : null;
  }

  async findUserById(id: string): Promise<StoredUser | null> {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    return row ? mapUser(row) : null;
  }

  async upsertMatch(match: {
    id: string;
    title: string;
    venue: string;
    format: string;
    totalOvers: number;
    teamA: TeamInfo;
    teamB: TeamInfo;
    battingFirst: 'A' | 'B';
    tossNote: string;
  }): Promise<Match> {
    const ts = nowIso();
    this.db
      .prepare(
        `INSERT INTO matches (
           id, title, venue, format, total_overs, team_a_json, team_b_json, batting_first, toss_note, started_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           venue = excluded.venue,
           format = excluded.format,
           total_overs = excluded.total_overs,
           team_a_json = excluded.team_a_json,
           team_b_json = excluded.team_b_json,
           toss_note = excluded.toss_note`
      )
      .run(
        match.id,
        match.title,
        match.venue,
        match.format,
        match.totalOvers,
        JSON.stringify(match.teamA),
        JSON.stringify(match.teamB),
        match.battingFirst,
        match.tossNote,
        ts,
        ts
      );
    const row = this.db.prepare('SELECT * FROM matches WHERE id = ?').get(match.id)!;
    return mapMatch(row);
  }

  async listMatches(): Promise<Match[]> {
    return this.db.prepare('SELECT * FROM matches ORDER BY id ASC').all().map(mapMatch);
  }

  async getMatch(id: string): Promise<Match | null> {
    const row = this.db.prepare('SELECT * FROM matches WHERE id = ?').get(id);
    return row ? mapMatch(row) : null;
  }

  async updateMatchStatus(matchId: string, status: MatchStatus): Promise<Match> {
    this.db
      .prepare('UPDATE matches SET status = ?, updated_at = ? WHERE id = ?')
      .run(status, nowIso(), matchId);
    const row = this.db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId)!;
    return mapMatch(row);
  }

  async startNewGame(matchId: string): Promise<Match> {
    this.db
      .prepare(
        `UPDATE matches
         SET game_id = game_id + 1,
             status = 'live',
             batting_first = CASE WHEN batting_first = 'A' THEN 'B' ELSE 'A' END,
             toss_note = CASE WHEN batting_first = 'A' THEN 'AUS won toss & chose to bat' ELSE 'IND won toss & chose to bat' END,
             updated_at = ?
         WHERE id = ?`
      )
      .run(nowIso(), matchId);
    const row = this.db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId)!;
    return mapMatch(row);
  }

  async appendBall(input: NewBallInput): Promise<{ ball: Ball; match: Match }> {
    const ts = nowIso();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const existing = this.db.prepare('SELECT * FROM matches WHERE id = ?').get(input.matchId);
      if (!existing) throw new Error(`Match not found: ${input.matchId}`);
      const nextSeq = Number(existing.last_seq) + 1;
      const nextStatus = input.nextStatus ?? String(existing.status);
      this.db
        .prepare('UPDATE matches SET last_seq = ?, status = ?, updated_at = ? WHERE id = ?')
        .run(nextSeq, nextStatus, ts, input.matchId);

      const ballId = crypto.randomUUID();
      this.db
        .prepare(
          `INSERT INTO balls (
             id, match_id, game_id, seq, innings, over_num, ball_in_over, legal_ball_count,
             batter, non_striker, bowler, runs_off_bat, runs_extras, total_runs,
             extra_type, is_legal, is_wicket, wicket_type, dismissed_batter,
             label, score_after, overs_after, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          ballId,
          input.matchId,
          input.gameId,
          nextSeq,
          input.innings,
          input.over,
          input.ballInOver,
          input.legalBallCount,
          input.batter,
          input.nonStriker,
          input.bowler,
          input.runsOffBat,
          input.runsExtras,
          input.totalRuns,
          input.extraType,
          input.isLegal ? 1 : 0,
          input.isWicket ? 1 : 0,
          input.wicketType,
          input.dismissedBatter,
          input.label,
          input.scoreAfter,
          input.oversAfter,
          ts
        );
      this.db.exec('COMMIT');

      const matchRow = this.db.prepare('SELECT * FROM matches WHERE id = ?').get(input.matchId)!;
      const ballRow = this.db.prepare('SELECT * FROM balls WHERE id = ?').get(ballId)!;
      return { ball: mapBall(ballRow), match: mapMatch(matchRow) };
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  async getBallsSince(matchId: string, sinceSeq: number, limit = 1000): Promise<Ball[]> {
    return this.db
      .prepare('SELECT * FROM balls WHERE match_id = ? AND seq > ? ORDER BY seq ASC LIMIT ?')
      .all(matchId, sinceSeq, limit)
      .map(mapBall);
  }

  async getGameBalls(matchId: string, gameId: number): Promise<Ball[]> {
    return this.db
      .prepare('SELECT * FROM balls WHERE match_id = ? AND game_id = ? ORDER BY seq ASC')
      .all(matchId, gameId)
      .map(mapBall);
  }

  async updateBallCommentary(matchId: string, seq: number, commentary: string): Promise<void> {
    this.db
      .prepare('UPDATE balls SET commentary = ? WHERE match_id = ? AND seq = ?')
      .run(commentary, matchId, seq);
  }

  async createPrediction(input: CreatePredictionInput): Promise<Prediction> {
    const id = crypto.randomUUID();
    try {
      this.db
        .prepare(
          `INSERT INTO predictions (id, match_id, game_id, user_id, innings, over_num, bucket, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          input.matchId,
          input.gameId,
          input.userId,
          input.innings,
          input.over,
          input.bucket,
          nowIso()
        );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE')) {
        const dup = new Error('Prediction already submitted for this over') as Error & { code?: string };
        dup.code = '23505';
        throw dup;
      }
      throw err;
    }
    const row = this.db
      .prepare(
        `SELECT p.*, u.name AS user_name FROM predictions p JOIN users u ON u.id = p.user_id WHERE p.id = ?`
      )
      .get(id)!;
    return mapPrediction(row);
  }

  async getUserPredictions(matchId: string, gameId: number, userId: string): Promise<Prediction[]> {
    return this.db
      .prepare(
        `SELECT p.*, u.name AS user_name FROM predictions p
         JOIN users u ON u.id = p.user_id
         WHERE p.match_id = ? AND p.game_id = ? AND p.user_id = ?
         ORDER BY p.innings ASC, p.over_num ASC`
      )
      .all(matchId, gameId, userId)
      .map(mapPrediction);
  }

  async scoreOverPredictions(
    matchId: string,
    gameId: number,
    innings: 1 | 2,
    over: number,
    actualRuns: number,
    actualBucket: PredictionBucket,
    scorer: (predicted: PredictionBucket, actualRuns: number) => number
  ): Promise<number> {
    const ts = nowIso();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const pending = this.db
        .prepare(
          `SELECT id, bucket FROM predictions
           WHERE match_id = ? AND game_id = ? AND innings = ? AND over_num = ? AND scored_at IS NULL`
        )
        .all(matchId, gameId, innings, over);
      const upd = this.db.prepare(
        `UPDATE predictions
         SET actual_runs = ?, actual_bucket = ?, points_awarded = ?, scored_at = ?
         WHERE id = ?`
      );
      for (const row of pending) {
        const pts = scorer(row.bucket as PredictionBucket, actualRuns);
        upd.run(actualRuns, actualBucket, pts, ts, String(row.id));
      }
      this.db.exec('COMMIT');
      return pending.length;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  async getLeaderboard(matchId: string, limit = 25): Promise<LeaderboardEntry[]> {
    const rows = this.db
      .prepare(
        `SELECT
           p.user_id,
           u.name,
           COALESCE(SUM(p.points_awarded), 0) AS points,
           SUM(CASE WHEN p.points_awarded = 10 THEN 1 ELSE 0 END) AS exact_hits,
           SUM(CASE WHEN p.points_awarded = 3 THEN 1 ELSE 0 END) AS close_hits,
           COUNT(*) AS total_predictions
         FROM predictions p
         JOIN users u ON u.id = p.user_id
         WHERE p.match_id = ?
         GROUP BY p.user_id, u.name
         ORDER BY points DESC, exact_hits DESC, close_hits DESC, total_predictions ASC, u.name ASC
         LIMIT ?`
      )
      .all(matchId, limit);
    return rows.map((row, idx) => ({
      rank: idx + 1,
      userId: String(row.user_id),
      name: String(row.name),
      points: Number(row.points),
      exactHits: Number(row.exact_hits),
      closeHits: Number(row.close_hits),
      totalPredictions: Number(row.total_predictions),
    }));
  }

  async createChatMessage(input: CreateChatInput): Promise<ChatMessage> {
    const id = crypto.randomUUID();
    const ts = nowIso();
    this.db
      .prepare('INSERT INTO chat_messages (id, match_id, user_id, text, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, input.matchId, input.userId, input.text, ts);
    const row = this.db
      .prepare(
        `SELECT c.*, u.name AS user_name, u.role AS user_role
         FROM chat_messages c JOIN users u ON u.id = c.user_id
         WHERE c.id = ?`
      )
      .get(id)!;
    return {
      id: String(row.id),
      matchId: String(row.match_id),
      userId: String(row.user_id),
      userName: String(row.user_name),
      userRole: row.user_role as UserRole,
      text: String(row.text),
      createdAt: String(row.created_at),
    };
  }

  async getRecentChat(matchId: string, limit = 60): Promise<ChatMessage[]> {
    const rows = this.db
      .prepare(
        `SELECT c.*, u.name AS user_name, u.role AS user_role
         FROM chat_messages c JOIN users u ON u.id = c.user_id
         WHERE c.match_id = ?
         ORDER BY c.created_at DESC
         LIMIT ?`
      )
      .all(matchId, limit);
    return rows.reverse().map((row) => ({
      id: String(row.id),
      matchId: String(row.match_id),
      userId: String(row.user_id),
      userName: String(row.user_name),
      userRole: row.user_role as UserRole,
      text: String(row.text),
      createdAt: String(row.created_at),
    }));
  }

  async saveInningsSummary(input: CreateInningsSummaryInput): Promise<InningsSummary> {
    const id = crypto.randomUUID();
    const ts = nowIso();
    this.db
      .prepare(
        `INSERT INTO innings_summaries (
           id, match_id, game_id, innings, headline, highlights_json, team_code, score, overs, source, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(match_id, game_id, innings) DO UPDATE SET
           headline = excluded.headline,
           highlights_json = excluded.highlights_json,
           score = excluded.score,
           overs = excluded.overs,
           source = excluded.source`
      )
      .run(
        id,
        input.matchId,
        input.gameId,
        input.innings,
        input.headline,
        JSON.stringify(input.highlights),
        input.teamCode,
        input.score,
        input.overs,
        input.source,
        ts
      );
    const row = this.db
      .prepare('SELECT * FROM innings_summaries WHERE match_id = ? AND game_id = ? AND innings = ?')
      .get(input.matchId, input.gameId, input.innings)!;
    return {
      id: String(row.id),
      matchId: String(row.match_id),
      gameId: Number(row.game_id),
      innings: Number(row.innings) as 1 | 2,
      headline: String(row.headline),
      highlights: JSON.parse(String(row.highlights_json)) as string[],
      teamCode: String(row.team_code),
      score: String(row.score),
      overs: String(row.overs),
      source: row.source as 'llm' | 'fallback',
      createdAt: String(row.created_at),
    };
  }

  async getInningsSummaries(matchId: string, gameId?: number): Promise<InningsSummary[]> {
    const rows =
      gameId !== undefined
        ? this.db
            .prepare(
              'SELECT * FROM innings_summaries WHERE match_id = ? AND game_id = ? ORDER BY innings ASC'
            )
            .all(matchId, gameId)
        : this.db
            .prepare(
              'SELECT * FROM innings_summaries WHERE match_id = ? ORDER BY game_id DESC, innings DESC LIMIT 6'
            )
            .all(matchId);
    return rows.map((row) => ({
      id: String(row.id),
      matchId: String(row.match_id),
      gameId: Number(row.game_id),
      innings: Number(row.innings) as 1 | 2,
      headline: String(row.headline),
      highlights: JSON.parse(String(row.highlights_json)) as string[],
      teamCode: String(row.team_code),
      score: String(row.score),
      overs: String(row.overs),
      source: row.source as 'llm' | 'fallback',
      createdAt: String(row.created_at),
    }));
  }

  async upsertPushSubscription(input: Omit<PushSubscriptionRecord, 'id' | 'createdAt'>): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO push_subscriptions (id, user_id, match_id, endpoint, p256dh, auth, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(endpoint) DO UPDATE SET
           user_id = excluded.user_id,
           match_id = excluded.match_id,
           p256dh = excluded.p256dh,
           auth = excluded.auth`
      )
      .run(crypto.randomUUID(), input.userId, input.matchId, input.endpoint, input.p256dh, input.auth, nowIso());
  }

  async deletePushSubscription(endpoint: string): Promise<void> {
    this.db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint);
  }

  async listPushSubscriptions(matchId: string): Promise<PushSubscriptionRecord[]> {
    return this.db
      .prepare('SELECT * FROM push_subscriptions WHERE match_id = ?')
      .all(matchId)
      .map((row) => ({
        id: String(row.id),
        userId: row.user_id ? String(row.user_id) : null,
        matchId: String(row.match_id),
        endpoint: String(row.endpoint),
        p256dh: String(row.p256dh),
        auth: String(row.auth),
        createdAt: String(row.created_at),
      }));
  }
}
