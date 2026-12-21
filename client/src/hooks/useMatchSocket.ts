import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  Ball,
  ChatMessage,
  InningsSummary,
  LeaderboardEntry,
  Match,
  Scorecard,
  WsServerMessage,
} from '@krikbuzz/shared';
import { api, loadScorecardSnapshot, saveScorecardSnapshot } from '../api';

export type ConnectionState = 'connecting' | 'replaying' | 'live' | 'offline';

export interface FlashEvent {
  seq: number;
  kind: 'four' | 'six' | 'wicket';
  label: string;
}

export interface UseMatchSocketResult {
  match: Match | null;
  scorecard: Scorecard | null;
  balls: Ball[];
  chatMessages: ChatMessage[];
  leaderboard: LeaderboardEntry[];
  summaries: InningsSummary[];
  connectionState: ConnectionState;
  lastSeq: number;
  viewers: number;
  replayBanner: string | null;
  instanceId: string | null;
  loading: boolean;
  error: string | null;
  isOfflineSnapshot: boolean;
  flash: FlashEvent | null;
  lastScoredVersion: number;
  refreshLeaderboard: () => Promise<void>;
  refreshMatch: () => Promise<void>;
  appendChatOptimistic: (msg: ChatMessage) => void;
}

const MAX_FEED_BALLS = 120;

export function useMatchSocket(matchId: string): UseMatchSocketResult {
  const [match, setMatch] = useState<Match | null>(null);
  const [scorecard, setScorecard] = useState<Scorecard | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [summaries, setSummaries] = useState<InningsSummary[]>([]);
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [lastSeq, setLastSeq] = useState<number>(0);
  const [viewers, setViewers] = useState<number>(1);
  const [replayBanner, setReplayBanner] = useState<string | null>(null);
  const [instanceId, setInstanceId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isOfflineSnapshot, setIsOfflineSnapshot] = useState<boolean>(false);
  const [flash, setFlash] = useState<FlashEvent | null>(null);
  const [lastScoredVersion, setLastScoredVersion] = useState<number>(0);

  const lastSeqRef = useRef<number>(0);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const replayBannerTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const mountedRef = useRef<boolean>(true);

  const mergeBall = useCallback((incoming: Ball) => {
    setBalls((prev) => {
      if (prev.some((b) => b.seq === incoming.seq)) return prev;
      const next = [...prev, incoming].sort((a, b) => a.seq - b.seq);
      return next.length > MAX_FEED_BALLS ? next.slice(next.length - MAX_FEED_BALLS) : next;
    });
    if (incoming.seq > lastSeqRef.current) {
      lastSeqRef.current = incoming.seq;
      setLastSeq(incoming.seq);
    }
  }, []);

  const triggerFlash = useCallback((ball: Ball) => {
    let kind: FlashEvent['kind'] | null = null;
    let label = '';
    if (ball.isWicket) {
      kind = 'wicket';
      label = `WICKET! ${ball.dismissedBatter ?? ball.batter}`;
    } else if (ball.runsOffBat === 6) {
      kind = 'six';
      label = `SIX! ${ball.batter}`;
    } else if (ball.runsOffBat === 4) {
      kind = 'four';
      label = `FOUR! ${ball.batter}`;
    }
    if (!kind) return;
    setFlash({ seq: ball.seq, kind, label });
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlash(null), 1600);
  }, []);

  const appendChatOptimistic = useCallback((msg: ChatMessage) => {
    setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev.slice(-80), msg]));
  }, []);

  const refreshLeaderboard = useCallback(async () => {
    try {
      const res = await api.getLeaderboard(matchId);
      if (mountedRef.current) setLeaderboard(res.leaderboard);
    } catch {
      // ignore transient errors
    }
  }, [matchId]);

  const refreshMatch = useCallback(async () => {
    try {
      const [detail, lb, chat] = await Promise.all([
        api.getMatch(matchId),
        api.getLeaderboard(matchId),
        api.getChat(matchId),
      ]);
      if (!mountedRef.current) return;
      setMatch(detail.match);
      setScorecard(detail.scorecard);
      setSummaries(detail.summaries);
      setLeaderboard(lb.leaderboard);
      setChatMessages(chat.messages);
      setIsOfflineSnapshot(false);
      setError(null);
      saveScorecardSnapshot(matchId, {
        match: detail.match,
        scorecard: detail.scorecard,
        summaries: detail.summaries,
        savedAt: new Date().toISOString(),
      });

      const fetchSince = Math.max(0, detail.match.lastSeq - 40);
      const ballsRes = await api.getBallsSince(matchId, fetchSince, 100);
      if (!mountedRef.current) return;
      setBalls(ballsRes.balls);
      const highestSeq =
        ballsRes.balls.length > 0
          ? ballsRes.balls[ballsRes.balls.length - 1]!.seq
          : detail.match.lastSeq;
      lastSeqRef.current = Math.max(lastSeqRef.current, highestSeq);
      setLastSeq(lastSeqRef.current);
    } catch (err) {
      if (!mountedRef.current) return;
      const snap = loadScorecardSnapshot(matchId);
      if (snap) {
        setMatch(snap.match);
        setScorecard(snap.scorecard);
        setSummaries(snap.summaries);
        setIsOfflineSnapshot(true);
        setError(null);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to load match data');
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    mountedRef.current = true;
    setLoading(true);
    setError(null);
    setBalls([]);
    lastSeqRef.current = 0;
    setLastSeq(0);

    let closedByEffect = false;

    const connectWs = () => {
      if (closedByEffect || !mountedRef.current) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const since = lastSeqRef.current;
      const wsUrl = `${protocol}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
      setConnectionState(reconnectAttemptRef.current > 0 ? 'connecting' : 'connecting');

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        if (!mountedRef.current) return;
        let msg: WsServerMessage;
        try {
          msg = JSON.parse(String(event.data)) as WsServerMessage;
        } catch {
          return;
        }

        switch (msg.type) {
          case 'welcome':
            setInstanceId(msg.instanceId);
            reconnectAttemptRef.current = 0;
            if (msg.replayCount > 0) {
              setConnectionState('replaying');
              setReplayBanner(`Catching up ${msg.replayCount} missed ball${msg.replayCount === 1 ? '' : 's'}…`);
            }
            break;
          case 'ball':
            mergeBall(msg.ball);
            setScorecard(msg.scorecard);
            setIsOfflineSnapshot(false);
            setMatch((prev) => {
              const updated = prev
                ? { ...prev, status: msg.scorecard.status, lastSeq: msg.seq, gameId: msg.scorecard.gameId }
                : prev;
              if (updated) {
                saveScorecardSnapshot(matchId, {
                  match: updated,
                  scorecard: msg.scorecard,
                  summaries: [],
                  savedAt: new Date().toISOString(),
                });
              }
              return updated;
            });
            triggerFlash(msg.ball);
            break;
          case 'replay_done':
            setConnectionState('live');
            if (replayBannerTimerRef.current) window.clearTimeout(replayBannerTimerRef.current);
            replayBannerTimerRef.current = window.setTimeout(() => setReplayBanner(null), 2200);
            break;
          case 'commentary':
            setBalls((prev) =>
              prev.map((b) => (b.seq === msg.seq ? { ...b, commentary: msg.commentary } : b))
            );
            break;
          case 'chat':
            appendChatOptimistic(msg.message);
            break;
          case 'leaderboard':
            setLeaderboard(msg.leaderboard);
            break;
          case 'prediction_scored':
            setLastScoredVersion((v) => v + 1);
            void refreshLeaderboard();
            break;
          case 'innings_summary':
            setSummaries((prev) => {
              const filtered = prev.filter(
                (s) => !(s.gameId === msg.summary.gameId && s.innings === msg.summary.innings)
              );
              return [msg.summary, ...filtered].slice(0, 6);
            });
            break;
          case 'match_reset':
            setScorecard(msg.scorecard);
            setMatch((prev) =>
              prev ? { ...prev, gameId: msg.gameId, status: 'live', lastSeq: msg.lastSeq } : prev
            );
            break;
          case 'presence':
            setViewers(msg.viewers);
            break;
          case 'error':
            setError(msg.message);
            break;
          case 'pong':
            break;
        }
      };

      ws.onclose = () => {
        if (closedByEffect || !mountedRef.current) return;
        setConnectionState('offline');
        const attempt = reconnectAttemptRef.current;
        reconnectAttemptRef.current = Math.min(attempt + 1, 8);
        const baseDelay = Math.min(8000, 600 * Math.pow(1.6, attempt));
        const jitter = Math.floor(Math.random() * 400);
        reconnectTimerRef.current = window.setTimeout(connectWs, baseDelay + jitter);
      };

      ws.onerror = () => {
        // onclose handles reconnect
      };
    };

    const handleOnline = () => {
      if (wsRef.current?.readyState !== WebSocket.OPEN) {
        if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
        reconnectAttemptRef.current = 0;
        connectWs();
      }
      void refreshMatch();
    };
    const handleOffline = () => {
      setConnectionState('offline');
      setIsOfflineSnapshot(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    void refreshMatch().finally(() => {
      if (!closedByEffect) connectWs();
    });

    return () => {
      closedByEffect = true;
      mountedRef.current = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (replayBannerTimerRef.current) window.clearTimeout(replayBannerTimerRef.current);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      wsRef.current?.close();
    };
  }, [matchId, mergeBall, triggerFlash, appendChatOptimistic, refreshLeaderboard, refreshMatch]);

  return {
    match,
    scorecard,
    balls,
    chatMessages,
    leaderboard,
    summaries,
    connectionState,
    lastSeq,
    viewers,
    replayBanner,
    instanceId,
    loading,
    error,
    isOfflineSnapshot,
    flash,
    lastScoredVersion,
    refreshLeaderboard,
    refreshMatch,
    appendChatOptimistic,
  };
}
