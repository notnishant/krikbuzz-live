import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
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

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

function mapUser(row: Record<string, unknown>): StoredUser {
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    passwordHash: String(row.password_hash),
    role: row.role as UserRole,
    createdAt: new Date(row.created_at as string | Date).toISOString(),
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
    teamA: row.team_a_json as TeamInfo,
    teamB: row.team_b_json as TeamInfo,
    battingFirst: row.batting_first as 'A' | 'B',
    tossNote: String(row.toss_note ?? ''),
    startedAt: new Date(row.started_at as string | Date).toISOString(),
    updatedAt: new Date(row.updated_at as string | Date).toISOString(),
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
    extraType: (row.extra_type as ExtraType) ?? null,
    isLegal: Boolean(row.is_legal),
    isWicket: Boolean(row.is_wicket),
    wicketType: row.wicket_type ? String(row.wicket_type) : null,
    dismissedBatter: row.dismissed_batter ? String(row.dismissed_batter) : null,
    label: String(row.label),
    scoreAfter: String(row.score_after),
    oversAfter: String(row.overs_after),
    commentary: row.commentary ? String(row.commentary) : null,
    createdAt: new Date(row.created_at as string | Date).toISOString(),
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
    scoredAt: row.scored_at ? new Date(row.scored_at as string | Date).toISOString() : null,
    createdAt: new Date(row.created_at as string | Date).toISOString(),
  };
}

export class PostgresRepository implements MatchRepository {
  readonly driver = 'postgres' as const;
  private pool: pg.Pool;

  constructor(databaseUrl: string) {
    const isLocal =
      databaseUrl.includes('localhost') ||
      databaseUrl.includes('127.0.0.1') ||
      databaseUrl.includes('@postgres:');
    this.pool = new Pool({
      connectionString: databaseUrl,
      max: 15,
      idleTimeoutMillis: 30_000,
      ssl: isLocal ? false : { rejectUnauthorized: false },
    });
  }

  async init(): Promise<void> {
    const schemaPath = path.join(__dirname, 'schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');
    await this.pool.query(sql);
  }

  async ping(): Promise<boolean> {
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async createUser(input: {
    email: string;
    name: string;
    passwordHash: string;
    role: UserRole;
  }): Promise<StoredUser> {
    const id = crypto.randomUUID();
    const res = await this.pool.query(
      `INSERT INTO users (id, email, name, password_hash, role)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [id, input.email.toLowerCase(), input.name.trim(), input.passwordHash, input.role]
    );
    return mapUser(res.rows[0]!);
  }

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const res = await this.pool.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);
    return res.rows[0] ? mapUser(res.rows[0]) : null;
  }

  async findUserById(id: string): Promise<StoredUser | null> {
    const res = await this.pool.query('SELECT * FROM users WHERE id = $1', [id]);
    return res.rows[0] ? mapUser(res.rows[0]) : null;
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
    const res = await this.pool.query(
      `INSERT INTO matches (id, title, venue, format, total_overs, team_a_json, team_b_json, batting_first, toss_note)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9)
       ON CONFLICT (id) DO UPDATE SET
         title = EXCLUDED.title,
         venue = EXCLUDED.venue,
         format = EXCLUDED.format,
         total_overs = EXCLUDED.total_overs,
         team_a_json = EXCLUDED.team_a_json,
         team_b_json = EXCLUDED.team_b_json,
         toss_note = EXCLUDED.toss_note
       RETURNING *`,
      [
        match.id,
        match.title,
        match.venue,
        match.format,
        match.totalOvers,
        JSON.stringify(match.teamA),
        JSON.stringify(match.teamB),
        match.battingFirst,
        match.tossNote,
      ]
    );
    return mapMatch(res.rows[0]!);
  }

  async listMatches(): Promise<Match[]> {
    const res = await this.pool.query('SELECT * FROM matches ORDER BY id ASC');
    return res.rows.map(mapMatch);
  }

  async getMatch(id: string): Promise<Match | null> {
    const res = await this.pool.query('SELECT * FROM matches WHERE id = $1', [id]);
    return res.rows[0] ? mapMatch(res.rows[0]) : null;
  }

  async updateMatchStatus(matchId: string, status: MatchStatus): Promise<Match> {
    const res = await this.pool.query(
      `UPDATE matches SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [matchId, status]
    );
    return mapMatch(res.rows[0]!);
  }

  async startNewGame(matchId: string): Promise<Match> {
    const res = await this.pool.query(
      `UPDATE matches
       SET game_id = game_id + 1,
           status = 'live',
           batting_first = CASE WHEN batting_first = 'A' THEN 'B' ELSE 'A' END,
           toss_note = CASE WHEN batting_first = 'A' THEN 'AUS won toss & chose to bat' ELSE 'IND won toss & chose to bat' END,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [matchId]
    );
    return mapMatch(res.rows[0]!);
  }

  async appendBall(input: NewBallInput): Promise<{ ball: Ball; match: Match }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // Row-level lock guarantees strictly increasing, gapless seq per match
      const matchRes = await client.query(
        `UPDATE matches
         SET last_seq = last_seq + 1,
             status = COALESCE($2, status),
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [input.matchId, input.nextStatus ?? null]
      );
      if (!matchRes.rows[0]) {
        throw new Error(`Match not found: ${input.matchId}`);
      }
      const match = mapMatch(matchRes.rows[0]);
      const seq = match.lastSeq;
      const ballId = crypto.randomUUID();

      const ballRes = await client.query(
        `INSERT INTO balls (
           id, match_id, game_id, seq, innings, over_num, ball_in_over, legal_ball_count,
           batter, non_striker, bowler, runs_off_bat, runs_extras, total_runs,
           extra_type, is_legal, is_wicket, wicket_type, dismissed_batter,
           label, score_after, overs_after
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8,
           $9, $10, $11, $12, $13, $14,
           $15, $16, $17, $18, $19,
           $20, $21, $22
         )
         RETURNING *`,
        [
          ballId,
          input.matchId,
          input.gameId,
          seq,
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
          input.isLegal,
          input.isWicket,
          input.wicketType,
          input.dismissedBatter,
          input.label,
          input.scoreAfter,
          input.oversAfter,
        ]
      );
      await client.query('COMMIT');
      return { ball: mapBall(ballRes.rows[0]!), match };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async getBallsSince(matchId: string, sinceSeq: number, limit = 1000): Promise<Ball[]> {
    const res = await this.pool.query(
      `SELECT * FROM balls
       WHERE match_id = $1 AND seq > $2
       ORDER BY seq ASC
       LIMIT $3`,
      [matchId, sinceSeq, limit]
    );
    return res.rows.map(mapBall);
  }

  async getGameBalls(matchId: string, gameId: number): Promise<Ball[]> {
    const res = await this.pool.query(
      `SELECT * FROM balls
       WHERE match_id = $1 AND game_id = $2
       ORDER BY seq ASC`,
      [matchId, gameId]
    );
    return res.rows.map(mapBall);
  }

  async updateBallCommentary(matchId: string, seq: number, commentary: string): Promise<void> {
    await this.pool.query(
      `UPDATE balls SET commentary = $3 WHERE match_id = $1 AND seq = $2`,
      [matchId, seq, commentary]
    );
  }

  async createPrediction(input: CreatePredictionInput): Promise<Prediction> {
    const id = crypto.randomUUID();
    const res = await this.pool.query(
      `WITH ins AS (
         INSERT INTO predictions (id, match_id, game_id, user_id, innings, over_num, bucket)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *
       )
       SELECT ins.*, u.name AS user_name
       FROM ins JOIN users u ON u.id = ins.user_id`,
      [id, input.matchId, input.gameId, input.userId, input.innings, input.over, input.bucket]
    );
    return mapPrediction(res.rows[0]!);
  }

  async getUserPredictions(matchId: string, gameId: number, userId: string): Promise<Prediction[]> {
    const res = await this.pool.query(
      `SELECT p.*, u.name AS user_name
       FROM predictions p
       JOIN users u ON u.id = p.user_id
       WHERE p.match_id = $1 AND p.game_id = $2 AND p.user_id = $3
       ORDER BY p.innings ASC, p.over_num ASC`,
      [matchId, gameId, userId]
    );
    return res.rows.map(mapPrediction);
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
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const pending = await client.query(
        `SELECT id, bucket FROM predictions
         WHERE match_id = $1 AND game_id = $2 AND innings = $3 AND over_num = $4 AND scored_at IS NULL
         FOR UPDATE`,
        [matchId, gameId, innings, over]
      );
      for (const row of pending.rows) {
        const pts = scorer(row.bucket as PredictionBucket, actualRuns);
        await client.query(
          `UPDATE predictions
           SET actual_runs = $2, actual_bucket = $3, points_awarded = $4, scored_at = NOW()
           WHERE id = $1`,
          [row.id, actualRuns, actualBucket, pts]
        );
      }
      await client.query('COMMIT');
      return pending.rows.length;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async getLeaderboard(matchId: string, limit = 25): Promise<LeaderboardEntry[]> {
    const res = await this.pool.query(
      `SELECT
         p.user_id,
         u.name,
         COALESCE(SUM(p.points_awarded), 0)::int AS points,
         COUNT(*) FILTER (WHERE p.points_awarded = 10)::int AS exact_hits,
         COUNT(*) FILTER (WHERE p.points_awarded = 3)::int AS close_hits,
         COUNT(*)::int AS total_predictions
       FROM predictions p
       JOIN users u ON u.id = p.user_id
       WHERE p.match_id = $1
       GROUP BY p.user_id, u.name
       ORDER BY points DESC, exact_hits DESC, close_hits DESC, total_predictions ASC, u.name ASC
       LIMIT $2`,
      [matchId, limit]
    );
    return res.rows.map((row, idx) => ({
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
    const res = await this.pool.query(
      `WITH ins AS (
         INSERT INTO chat_messages (id, match_id, user_id, text)
         VALUES ($1, $2, $3, $4)
         RETURNING *
       )
       SELECT ins.*, u.name AS user_name, u.role AS user_role
       FROM ins JOIN users u ON u.id = ins.user_id`,
      [id, input.matchId, input.userId, input.text]
    );
    const row = res.rows[0]!;
    return {
      id: String(row.id),
      matchId: String(row.match_id),
      userId: String(row.user_id),
      userName: String(row.user_name),
      userRole: row.user_role as UserRole,
      text: String(row.text),
      createdAt: new Date(row.created_at as string | Date).toISOString(),
    };
  }

  async getRecentChat(matchId: string, limit = 60): Promise<ChatMessage[]> {
    const res = await this.pool.query(
      `SELECT c.*, u.name AS user_name, u.role AS user_role
       FROM chat_messages c
       JOIN users u ON u.id = c.user_id
       WHERE c.match_id = $1
       ORDER BY c.created_at DESC
       LIMIT $2`,
      [matchId, limit]
    );
    return res.rows.reverse().map((row) => ({
      id: String(row.id),
      matchId: String(row.match_id),
      userId: String(row.user_id),
      userName: String(row.user_name),
      userRole: row.user_role as UserRole,
      text: String(row.text),
      createdAt: new Date(row.created_at as string | Date).toISOString(),
    }));
  }

  async saveInningsSummary(input: CreateInningsSummaryInput): Promise<InningsSummary> {
    const id = crypto.randomUUID();
    const res = await this.pool.query(
      `INSERT INTO innings_summaries (
         id, match_id, game_id, innings, headline, highlights_json, team_code, score, overs, source
       ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10)
       ON CONFLICT (match_id, game_id, innings) DO UPDATE SET
         headline = EXCLUDED.headline,
         highlights_json = EXCLUDED.highlights_json,
         score = EXCLUDED.score,
         overs = EXCLUDED.overs,
         source = EXCLUDED.source
       RETURNING *`,
      [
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
      ]
    );
    const row = res.rows[0]!;
    return {
      id: String(row.id),
      matchId: String(row.match_id),
      gameId: Number(row.game_id),
      innings: Number(row.innings) as 1 | 2,
      headline: String(row.headline),
      highlights: row.highlights_json as string[],
      teamCode: String(row.team_code),
      score: String(row.score),
      overs: String(row.overs),
      source: row.source as 'llm' | 'fallback',
      createdAt: new Date(row.created_at as string | Date).toISOString(),
    };
  }

  async getInningsSummaries(matchId: string, gameId?: number): Promise<InningsSummary[]> {
    const res =
      gameId !== undefined
        ? await this.pool.query(
            `SELECT * FROM innings_summaries WHERE match_id = $1 AND game_id = $2 ORDER BY innings ASC`,
            [matchId, gameId]
          )
        : await this.pool.query(
            `SELECT * FROM innings_summaries WHERE match_id = $1 ORDER BY game_id DESC, innings DESC LIMIT 6`,
            [matchId]
          );
    return res.rows.map((row) => ({
      id: String(row.id),
      matchId: String(row.match_id),
      gameId: Number(row.game_id),
      innings: Number(row.innings) as 1 | 2,
      headline: String(row.headline),
      highlights: row.highlights_json as string[],
      teamCode: String(row.team_code),
      score: String(row.score),
      overs: String(row.overs),
      source: row.source as 'llm' | 'fallback',
      createdAt: new Date(row.created_at as string | Date).toISOString(),
    }));
  }

  async upsertPushSubscription(input: Omit<PushSubscriptionRecord, 'id' | 'createdAt'>): Promise<void> {
    await this.pool.query(
      `INSERT INTO push_subscriptions (id, user_id, match_id, endpoint, p256dh, auth)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (endpoint) DO UPDATE SET
         user_id = EXCLUDED.user_id,
         match_id = EXCLUDED.match_id,
         p256dh = EXCLUDED.p256dh,
         auth = EXCLUDED.auth`,
      [crypto.randomUUID(), input.userId, input.matchId, input.endpoint, input.p256dh, input.auth]
    );
  }

  async deletePushSubscription(endpoint: string): Promise<void> {
    await this.pool.query(`DELETE FROM push_subscriptions WHERE endpoint = $1`, [endpoint]);
  }

  async listPushSubscriptions(matchId: string): Promise<PushSubscriptionRecord[]> {
    const res = await this.pool.query(`SELECT * FROM push_subscriptions WHERE match_id = $1`, [matchId]);
    return res.rows.map((row) => ({
      id: String(row.id),
      userId: row.user_id ? String(row.user_id) : null,
      matchId: String(row.match_id),
      endpoint: String(row.endpoint),
      p256dh: String(row.p256dh),
      auth: String(row.auth),
      createdAt: new Date(row.created_at as string | Date).toISOString(),
    }));
  }
}
