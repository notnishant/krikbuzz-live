import { useCallback, useEffect, useState } from 'react';
import { Check, Lock } from 'lucide-react';
import {
  PREDICTION_BUCKETS,
  type LeaderboardEntry,
  type Prediction,
  type PredictionBucket,
  type Scorecard,
} from '@krikbuzz/shared';
import { api, ApiError } from '../api';
import { useAuth } from '../hooks/useAuth';

interface PredictionsPanelProps {
  matchId: string;
  scorecard: Scorecard;
  leaderboard: LeaderboardEntry[];
  lastScoredVersion: number;
  onRequireAuth: () => void;
  onLeaderboardRefresh: () => void;
}

const BUCKET_DESC: Record<PredictionBucket, string> = {
  '0-5': 'Tight over',
  '6-10': 'Steady over',
  '11+': 'Big over',
};

export function PredictionsPanel({
  matchId,
  scorecard,
  leaderboard,
  lastScoredVersion,
  onRequireAuth,
  onLeaderboardRefresh,
}: PredictionsPanelProps) {
  const { user } = useAuth();
  const [myPredictions, setMyPredictions] = useState<Prediction[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadMine = useCallback(async () => {
    if (!user) {
      setMyPredictions([]);
      return;
    }
    try {
      const res = await api.getMyPredictions(matchId);
      setMyPredictions(res.predictions);
    } catch {
      // ignore transient error
    }
  }, [matchId, user]);

  useEffect(() => {
    void loadMine();
  }, [loadMine, scorecard.gameId, lastScoredVersion]);

  const openInnings = scorecard.nextOpenInnings;
  const openOver = scorecard.nextOpenOver;
  const existingForOpenOver =
    openInnings && openOver
      ? myPredictions.find((p) => p.innings === openInnings && p.over === openOver)
      : undefined;

  const submitPick = async (bucket: PredictionBucket) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!openInnings || !openOver || submitting) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await api.submitPrediction(matchId, { innings: openInnings, over: openOver, bucket });
      setFeedback({
        kind: 'ok',
        text: `Saved ${bucket} runs for Innings ${openInnings}, Over ${openOver}.`,
      });
      await loadMine();
      onLeaderboardRefresh();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Could not save prediction',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <section aria-label="Over predictions" className="card p-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
          <h2 className="font-broadcast text-[18px] font-extrabold uppercase italic tracking-wide text-[var(--ink)]">Next-Over Prediction</h2>
          <span className="font-mono text-[10px] text-[var(--ink-muted)]">10 exact · 3 close</span>
        </div>

        {openInnings && openOver ? (
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--ink-secondary)]">
                Innings <strong className="text-[var(--ink)]">{openInnings}</strong>, Over{' '}
                <strong className="text-[var(--ink)]">{openOver}</strong>
              </span>
              <span className="font-mono text-[10px] text-[var(--warn)]">Locks on ball 1</span>
            </div>

            {existingForOpenOver ? (
              <div
                className="mt-3 flex items-center gap-2 rounded-[8px] border px-3 py-2.5 text-xs"
                style={{
                  backgroundColor: 'var(--good-soft)',
                  borderColor: 'var(--good)',
                  color: 'var(--good)',
                }}
              >
                <Check className="h-4 w-4 shrink-0" />
                <span>
                  Locked <strong>{existingForOpenOver.bucket}</strong> runs for Over {openOver}. Scored automatically when the over ends.
                </span>
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-3 gap-2">
                {PREDICTION_BUCKETS.map((bucket) => (
                  <button
                    key={bucket}
                    type="button"
                    disabled={submitting}
                    onClick={() => void submitPick(bucket)}
                    className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-3 text-center transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] disabled:opacity-50"
                  >
                    <div className="font-mono text-base font-bold text-[var(--ink)]">{bucket}</div>
                    <div className="mt-0.5 text-[10px] text-[var(--ink-muted)]">{BUCKET_DESC[bucket]}</div>
                  </button>
                ))}
              </div>
            )}

            {!user && (
              <p className="mt-2.5 text-[11px] text-[var(--ink-muted)]">
                Select a bucket to sign in and submit your pick.
              </p>
            )}
          </div>
        ) : (
          <div className="mt-3 flex items-center gap-2 well px-3 py-2.5 text-xs text-[var(--ink-muted)]">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            All overs in this game are locked. Next game begins automatically.
          </div>
        )}

        {feedback && (
          <p
            role="status"
            aria-live="polite"
            className="mt-2.5 rounded-[8px] border px-3 py-2 text-xs"
            style={
              feedback.kind === 'ok'
                ? { backgroundColor: 'var(--good-soft)', borderColor: 'var(--good)', color: 'var(--good)' }
                : { backgroundColor: 'var(--live-soft)', borderColor: 'var(--live)', color: 'var(--live)' }
            }
          >
            {feedback.text}
          </p>
        )}

        {myPredictions.length > 0 && (
          <div className="mt-4 pt-3 border-t border-[var(--border)]">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              Your Picks (Game {scorecard.gameId})
            </p>
            <ul className="space-y-1 max-h-40 overflow-y-auto">
              {[...myPredictions].reverse().map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between rounded-[6px] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs"
                >
                  <span className="font-mono text-[var(--ink-secondary)]">
                    I{p.innings}·O{p.over} → <strong className="text-[var(--ink)]">{p.bucket}</strong>
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-[var(--ink-muted)]">
                    {p.pointsAwarded === null ? 'Pending' : `${p.actualRuns}r · +${p.pointsAwarded}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section aria-label="Leaderboard" className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <h2 className="font-broadcast text-[18px] font-extrabold uppercase italic tracking-wide text-[var(--ink)]">Leaderboard</h2>
          <span className="font-mono text-[11px] text-[var(--ink-muted)]">{leaderboard.length} players</span>
        </div>

        {leaderboard.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-[var(--ink-muted)]">
            No scored predictions yet. Pick the next over to appear here.
          </p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="px-4 py-2 w-10">#</th>
                <th className="px-2 py-2">Fan</th>
                <th className="px-2 py-2 text-right">Hits</th>
                <th className="px-4 py-2 text-right">Pts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {leaderboard.map((entry) => {
                const isMe = user?.id === entry.userId;
                return (
                  <tr
                    key={entry.userId}
                    style={{ backgroundColor: isMe ? 'var(--accent-soft)' : 'transparent' }}
                  >
                    <td className="px-4 py-2.5 font-mono font-bold text-[var(--ink-muted)]">{entry.rank}</td>
                    <td className="px-2 py-2.5 font-semibold text-[var(--ink)]">
                      {entry.name} {isMe && <span className="text-[10px] font-normal text-[var(--accent-ink)]">(you)</span>}
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono text-[var(--ink-muted)]">
                      {entry.exactHits}/{entry.closeHits}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-[var(--ink)] tabular-nums">
                      {entry.points}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
