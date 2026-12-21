import type {
  AskResponse,
  Ball,
  ChatMessage,
  InningsSummary,
  LeaderboardEntry,
  Match,
  MatchSummary,
  Prediction,
  PredictionBucket,
  Scorecard,
  User,
} from '@krikbuzz/shared';

const TOKEN_KEY = 'krikbuzz:token';
const SNAPSHOT_PREFIX = 'krikbuzz:snapshot:';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    public readonly retryAfterSec?: number
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export interface OfflineSnapshot {
  match: Match;
  scorecard: Scorecard;
  summaries: InningsSummary[];
  savedAt: string;
}

export function saveScorecardSnapshot(matchId: string, snapshot: OfflineSnapshot): void {
  try {
    localStorage.setItem(`${SNAPSHOT_PREFIX}${matchId}`, JSON.stringify(snapshot));
  } catch {
    // ignore quota errors
  }
}

export function loadScorecardSnapshot(matchId: string): OfflineSnapshot | null {
  try {
    const raw = localStorage.getItem(`${SNAPSHOT_PREFIX}${matchId}`);
    return raw ? (JSON.parse(raw) as OfflineSnapshot) : null;
  } catch {
    return null;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, { ...init, headers });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : `Request failed (${res.status})`,
      res.status,
      typeof data.code === 'string' ? data.code : undefined,
      typeof data.retryAfterSec === 'number' ? data.retryAfterSec : undefined
    );
  }
  return data as T;
}

export const api = {
  signup: (payload: { email: string; password: string; name: string }) =>
    request<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  me: () => request<{ user: User }>('/api/auth/me'),
  listMatches: () => request<{ matches: MatchSummary[] }>('/api/matches'),
  getMatch: (matchId: string) =>
    request<{ match: Match; scorecard: Scorecard; summaries: InningsSummary[] }>(
      `/api/matches/${encodeURIComponent(matchId)}`
    ),
  getBallsSince: (matchId: string, since: number, limit = 500) =>
    request<{ balls: Ball[]; lastSeq: number }>(
      `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}&limit=${limit}`
    ),
  getSummaries: (matchId: string) =>
    request<{ summaries: InningsSummary[] }>(`/api/matches/${encodeURIComponent(matchId)}/summaries`),
  submitPrediction: (matchId: string, payload: { innings: 1 | 2; over: number; bucket: PredictionBucket }) =>
    request<{ prediction: Prediction }>(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMyPredictions: (matchId: string) =>
    request<{ predictions: Prediction[]; gameId: number }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions/me`
    ),
  getLeaderboard: (matchId: string) =>
    request<{ leaderboard: LeaderboardEntry[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/leaderboard`
    ),
  getChat: (matchId: string) =>
    request<{ messages: ChatMessage[] }>(`/api/matches/${encodeURIComponent(matchId)}/chat`),
  sendChat: (matchId: string, text: string) =>
    request<{ message: ChatMessage }>(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  askMatch: (matchId: string, question: string) =>
    request<AskResponse>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),
  simulateBall: (matchId: string, outcome?: string) =>
    request<{ ball: Ball; scorecard: Scorecard }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulate`,
      {
        method: 'POST',
        body: JSON.stringify(outcome ? { outcome } : {}),
      }
    ),
  resetMatch: (matchId: string) =>
    request<{ match: Match; scorecard: Scorecard }>(
      `/api/matches/${encodeURIComponent(matchId)}/reset`,
      { method: 'POST' }
    ),
  getVapidPublicKey: () =>
    request<{ publicKey: string; enabled: boolean }>('/api/push/vapid-public-key'),
  subscribePush: (matchId: string, subscription: PushSubscriptionJSON) =>
    request<{ ok: boolean }>('/api/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({ matchId, subscription }),
    }),
  unsubscribePush: (endpoint: string) =>
    request<{ ok: boolean }>('/api/push/subscribe', {
      method: 'DELETE',
      body: JSON.stringify({ endpoint }),
    }),
};
