import { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Lock, Target } from 'lucide-react';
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
      await api.submitPrediction(matchId, {
        innings: openInnings,
        over: openOver,
        bucket,
      });
      setFeedback({
        kind: 'ok',
        text: `Locked in ${bucket} runs for Innings ${openInnings}, Over ${openOver}!`,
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
      {/* Next over prediction card */}
      <section aria-label="Over predictions" className="rounded-2xl border border-white/10 bg-[#0e1524] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-white">Predict Next Over</h2>
          </div>
          <span className="rounded-full bg-white/5 px-2 py-0.5 font-mono text-[10px] text-slate-300">
            10 pts exact · 3 pts close
          </span>
        </div>

        {openInnings && openOver ? (
          <div className="mt-3">
            <p className="text-xs text-slate-300">
              How many runs in <strong className="text-white">Innings {openInnings}, Over {openOver}</strong>?{' '}
              <span className="text-slate-500">(Locks on first ball)</span>
            </p>

            {existingForOpenOver ? (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Your pick for Over {openOver}:{' '}
                  <strong className="font-mono text-white">{existingForOpenOver.bucket} runs</strong>.
                  Waiting for the over to finish!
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
                    className="group rounded-xl border border-white/10 bg-white/5 px-2 py-3 text-center transition hover:border-emerald-400/60 hover:bg-emerald-500/15 disabled:opacity-50"
                  >
                    <div className="font-mono text-base font-bold text-white group-hover:text-emerald-300">
                      {bucket}
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">runs</div>
                  </button>
                ))}
              </div>
            )}

            {!user && (
              <p className="mt-2.5 text-[11px] text-slate-400">
                Tap a bucket to sign in and lock your pick.
              </p>
            )}
          </div>
        ) : (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs text-slate-400">
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            All overs in this game are locked. Next game starts automatically!
          </div>
        )}

        {feedback && (
          <p
            role="status"
            aria-live="polite"
            className={`mt-2.5 rounded-lg px-3 py-1.5 text-xs ${
              feedback.kind === 'ok'
                ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-200 border border-rose-500/30'
            }`}
          >
            {feedback.text}
          </p>
        )}

        {/* Recent user picks */}
        {myPredictions.length > 0 && (
          <div className="mt-4 border-t border-white/10 pt-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Your Picks (Game {scorecard.gameId})
            </h3>
            <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {[...myPredictions].reverse().map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-xs"
                >
                  <span className="font-mono text-slate-300">
                    I{p.innings}·Ov {p.over} → <strong className="text-white">{p.bucket}</strong>
                  </span>
                  {p.pointsAwarded === null ? (
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                      Pending
                    </span>
                  ) : (
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        p.pointsAwarded === 10
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : p.pointsAwarded === 3
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-white/10 text-slate-400'
                      }`}
                    >
                      {p.actualRuns} runs · +{p.pointsAwarded}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Live Leaderboard */}
      <section aria-label="Prediction leaderboard" className="rounded-2xl border border-white/10 bg-[#0e1524] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-white">Live Leaderboard</h2>
          </div>
          <span className="font-mono text-[10px] text-slate-400">{leaderboard.length} fans</span>
        </div>

        {leaderboard.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-slate-400">
            No predictions scored yet. Lock a pick for the next over to claim #1!
          </div>
        ) : (
          <ol className="divide-y divide-white/5 max-h-64 overflow-y-auto">
            {leaderboard.map((entry) => {
              const isMe = user?.id === entry.userId;
              return (
                <li
                  key={entry.userId}
                  className={`flex items-center justify-between px-4 py-2.5 text-xs ${
                    isMe ? 'bg-emerald-500/10' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                        entry.rank === 1
                          ? 'bg-amber-400 text-slate-950'
                          : entry.rank === 2
                            ? 'bg-slate-300 text-slate-950'
                            : entry.rank === 3
                              ? 'bg-amber-700 text-amber-50'
                              : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {entry.rank}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-100">
                        {entry.name} {isMe && <span className="text-emerald-400">(you)</span>}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono">
                        {entry.exactHits} exact · {entry.closeHits} close · {entry.totalPredictions} picks
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-bold text-emerald-300 tabular-nums shrink-0">
                    {entry.points} <span className="text-[10px] font-normal text-slate-400">pts</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
