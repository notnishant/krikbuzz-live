import type { Ball, Match, Scorecard } from '@krikbuzz/shared';
import type { FlashEvent } from '../hooks/useMatchSocket';
import { Flame, Radio, WifiOff } from 'lucide-react';

interface ScoreboardProps {
  match: Match;
  scorecard: Scorecard;
  replayBanner: string | null;
  isOfflineSnapshot: boolean;
  flash: FlashEvent | null;
}

function ballPillStyle(ball: Ball): string {
  if (ball.isWicket) return 'bg-rose-500 text-white border-rose-400/60 shadow-sm shadow-rose-900/60';
  if (ball.runsOffBat === 6) return 'bg-sky-500 text-slate-950 border-sky-300/60 shadow-sm shadow-sky-900/60';
  if (ball.runsOffBat === 4) return 'bg-amber-400 text-slate-950 border-amber-200/60';
  if (ball.extraType) return 'bg-violet-500/25 text-violet-200 border-violet-400/40';
  if (ball.totalRuns === 0) return 'bg-white/5 text-slate-400 border-white/10';
  return 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30';
}

export function Scoreboard({
  match,
  scorecard,
  replayBanner,
  isOfflineSnapshot,
  flash,
}: ScoreboardProps) {
  const inn1 = scorecard.innings.find((i) => i.innings === 1);
  const flashClass =
    flash?.kind === 'wicket'
      ? 'animate-flash-wicket border-rose-500/60'
      : flash?.kind === 'six' || flash?.kind === 'four'
        ? 'animate-flash-boundary border-sky-400/60'
        : 'border-white/10';

  return (
    <section
      aria-label="Live scoreboard"
      className={`relative overflow-hidden rounded-2xl border bg-gradient-to-br from-[#0f192b] via-[#0d1524] to-[#0a1f1c] p-4 shadow-2xl shadow-black/40 transition-colors sm:p-5 ${flashClass}`}
    >
      {/* Subtle floodlight bar */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent"
        aria-hidden="true"
      />

      {/* Flash event banner */}
      {flash && (
        <div
          className={`mb-3 flex items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-bold tracking-wider uppercase animate-slide-in ${
            flash.kind === 'wicket'
              ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
              : flash.kind === 'six'
                ? 'bg-sky-500/25 text-sky-100 border border-sky-400/40'
                : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
          }`}
          role="alert"
        >
          <Flame className="h-3.5 w-3.5" aria-hidden="true" />
          {flash.label}
        </div>
      )}

      {/* Replay or offline banners */}
      {replayBanner && (
        <div
          className="mb-3 flex items-center justify-center gap-2 rounded-lg border border-amber-400/30 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200"
          role="status"
          aria-live="polite"
        >
          <Radio className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
          {replayBanner}
        </div>
      )}
      {isOfflineSnapshot && (
        <div
          className="mb-3 flex items-center justify-center gap-2 rounded-lg border border-rose-400/30 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200"
          role="status"
        >
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          Offline mode — showing last saved scorecard snapshot. Will auto-sync on reconnect.
        </div>
      )}

      {/* Match title & toss meta */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex items-center gap-2 min-w-0">
          <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-200">
            {match.format} · G{scorecard.gameId}
          </span>
          <span className="truncate font-medium text-slate-200">{match.venue}</span>
        </div>
        <span className="font-mono text-[11px] uppercase tracking-wide text-emerald-300">
          {scorecard.status === 'innings_break'
            ? 'Innings Break'
            : scorecard.status === 'completed'
              ? 'Match Complete'
              : `Innings ${scorecard.currentInnings} · Live`}
        </span>
      </div>

      {/* Main score readout */}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div aria-live="polite" aria-atomic="true">
          <div className="flex items-center gap-2.5">
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white shadow"
              style={{ backgroundColor: scorecard.battingTeam.color }}
            >
              {scorecard.battingTeam.shortName}
            </span>
            <h1 className="font-display text-lg font-semibold text-slate-100 sm:text-xl">
              {scorecard.battingTeam.name}
            </h1>
            {scorecard.currentInnings === 2 && inn1 && (
              <span className="text-xs text-slate-400 font-mono">
                vs {inn1.battingTeam.shortName} {inn1.runs}/{inn1.wickets}
              </span>
            )}
          </div>
          <div className="mt-1 flex items-baseline gap-3">
            <span className="font-display text-5xl font-bold tracking-tight text-white tabular-nums sm:text-6xl">
              {scorecard.runs}/{scorecard.wickets}
            </span>
            <span className="font-mono text-lg font-medium text-slate-300 tabular-nums sm:text-xl">
              ({scorecard.overs} / {scorecard.totalOvers})
            </span>
          </div>
        </div>

        {/* Rates */}
        <div className="flex flex-wrap gap-2 sm:gap-3">
          <div className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-right">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">CRR</div>
            <div className="font-mono text-lg font-bold text-emerald-300 tabular-nums">
              {scorecard.runRate.toFixed(2)}
            </div>
          </div>
          {scorecard.requiredRunRate !== null && (
            <div className="rounded-xl border border-amber-400/20 bg-amber-500/10 px-3 py-2 text-right">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300/80">RRR</div>
              <div className="font-mono text-lg font-bold text-amber-300 tabular-nums">
                {scorecard.requiredRunRate.toFixed(2)}
              </div>
            </div>
          )}
          {scorecard.target !== null && (
            <div className="rounded-xl border border-sky-400/20 bg-sky-500/10 px-3 py-2 text-right">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300/80">Target</div>
              <div className="font-mono text-lg font-bold text-sky-200 tabular-nums">
                {scorecard.target}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Chase / Result banner */}
      {scorecard.resultText ? (
        <div className="mt-3 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 sm:text-sm">
          {scorecard.resultText}
        </div>
      ) : scorecard.target !== null && scorecard.runsNeeded !== null && scorecard.ballsRemaining !== null ? (
        <p className="mt-2.5 text-xs font-medium text-sky-200 sm:text-sm">
          {scorecard.battingTeam.name} need{' '}
          <span className="font-mono font-bold text-white">{scorecard.runsNeeded}</span> runs from{' '}
          <span className="font-mono font-bold text-white">{scorecard.ballsRemaining}</span> balls
        </p>
      ) : (
        <p className="mt-2.5 text-xs text-slate-400">{match.tossNote}</p>
      )}

      {/* Crease strips: Batters + Bowler */}
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-black/25 p-3">
          <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <span>At the Crease</span>
            <span className="font-mono">
              P&apos;ship {scorecard.currentPartnershipRuns} ({scorecard.currentPartnershipBalls})
            </span>
          </div>
          <div className="space-y-1.5 text-xs sm:text-sm">
            {[scorecard.striker, scorecard.nonStriker].map((b, idx) =>
              b ? (
                <div key={b.name} className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-slate-100">
                    {b.name}
                    {b.onStrike && <span className="ml-1 text-emerald-400" aria-label="on strike">*</span>}
                  </span>
                  <span className="font-mono text-xs text-slate-300 tabular-nums shrink-0">
                    <strong className="text-white">{b.runs}</strong> ({b.balls}) · SR {b.strikeRate.toFixed(0)}
                  </span>
                </div>
              ) : idx === 0 ? (
                <div key="empty-bat" className="text-xs text-slate-500">
                  Waiting for opening delivery…
                </div>
              ) : null
            )}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/25 p-3 flex flex-col justify-between">
          <div>
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Current Bowler
            </div>
            {scorecard.currentBowler ? (
              <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                <span className="truncate font-medium text-slate-100">{scorecard.currentBowler.name}</span>
                <span className="font-mono text-xs text-slate-300 tabular-nums shrink-0">
                  <strong className="text-white">
                    {scorecard.currentBowler.wickets}/{scorecard.currentBowler.runs}
                  </strong>{' '}
                  ({scorecard.currentBowler.overs}) · E {scorecard.currentBowler.economy.toFixed(1)}
                </span>
              </div>
            ) : (
              <div className="text-xs text-slate-500">Bowler taking the mark…</div>
            )}
          </div>

          {/* Current over dots */}
          <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 shrink-0 mr-1">
              This over
            </span>
            {scorecard.currentOverBalls.length === 0 ? (
              <span className="text-[11px] text-slate-500 font-mono">New over</span>
            ) : (
              scorecard.currentOverBalls.map((b) => (
                <span
                  key={b.seq}
                  className={`inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full border px-1.5 font-mono text-[10px] font-bold ${ballPillStyle(b)}`}
                  title={`Over ${b.oversAfter} · seq #${b.seq}`}
                >
                  {b.label}
                </span>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
