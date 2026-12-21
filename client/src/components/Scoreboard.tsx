import { MapPin, Radio, WifiOff } from 'lucide-react';
import type { Ball, Match, Scorecard } from '@krikbuzz/shared';
import type { FlashEvent } from '../hooks/useMatchSocket';
import type { MatchTab } from './Sidebar';

interface ScoreboardProps {
  match: Match;
  scorecard: Scorecard;
  activeTab: MatchTab;
  onSelectTab: (tab: MatchTab) => void;
  replayBanner: string | null;
  isOfflineSnapshot: boolean;
  flash: FlashEvent | null;
}

const MATCH_TABS: Array<{ id: MatchTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'commentary', label: 'Commentary' },
  { id: 'scorecard', label: 'Scorecard' },
  { id: 'predictions', label: 'Predictions' },
  { id: 'chat', label: 'Fan Chat' },
  { id: 'ask', label: 'Ask Match' },
];

function ballChipStyle(ball: Ball): React.CSSProperties {
  if (ball.isWicket) return { backgroundColor: 'var(--live)', color: '#ffffff', borderColor: 'var(--live)' };
  if (ball.runsOffBat === 6) return { backgroundColor: 'var(--accent)', color: '#ffffff', borderColor: 'var(--accent)' };
  if (ball.runsOffBat === 4) return { backgroundColor: 'var(--team-b)', color: '#ffffff', borderColor: 'var(--team-b)' };
  if (ball.extraType) return { backgroundColor: 'var(--bg-subtle)', color: 'var(--accent-ink)', borderColor: 'var(--border-strong)' };
  if (ball.totalRuns === 0) return { backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-muted)', borderColor: 'var(--border)' };
  return { backgroundColor: 'var(--good-soft)', color: 'var(--good)', borderColor: 'var(--good)' };
}

export function Scoreboard({
  match,
  scorecard,
  activeTab,
  onSelectTab,
  replayBanner,
  isOfflineSnapshot,
  flash,
}: ScoreboardProps) {
  const inn1 = scorecard.innings.find((i) => i.innings === 1);
  const inn2 = scorecard.innings.find((i) => i.innings === 2);

  const firstTeam = inn1?.battingTeam ?? match.teamA;
  const secondTeam = inn1?.bowlingTeam ?? match.teamB;

  const statusText =
    scorecard.status === 'innings_break'
      ? 'Innings Break'
      : scorecard.status === 'completed'
        ? 'Full Time'
        : `Live · Inn ${scorecard.currentInnings}`;

  return (
    <section aria-label="Match scoreboard" className="card overflow-hidden">
      {/* Alerts / Replay / Offline */}
      {replayBanner && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-2 border-b border-[var(--border)] px-4 py-1.5 text-xs font-medium"
          style={{ backgroundColor: 'var(--warn-soft)', color: 'var(--warn)' }}
        >
          <Radio className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
          {replayBanner}
        </div>
      )}
      {isOfflineSnapshot && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 border-b border-[var(--border)] px-4 py-1.5 text-xs font-medium"
          style={{ backgroundColor: 'var(--live-soft)', color: 'var(--live)' }}
        >
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          Offline snapshot — showing last saved scorecard
        </div>
      )}

      {/* Top Meta Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-2.5 text-[11px] text-[var(--ink-muted)] sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-mono font-semibold text-[var(--ink-secondary)]">
            {match.format} · Game {scorecard.gameId}
          </span>
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
            {match.venue}
          </span>
        </div>
        {flash ? (
          <span
            role="alert"
            className="animate-enter rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white"
            style={{
              backgroundColor:
                flash.kind === 'wicket'
                  ? 'var(--live)'
                  : flash.kind === 'six'
                    ? 'var(--accent)'
                    : 'var(--team-b)',
            }}
          >
            {flash.label}
          </span>
        ) : (
          <span className="font-mono text-[11px] text-[var(--ink-muted)]">
            CRR <strong className="text-[var(--ink)]">{scorecard.runRate.toFixed(2)}</strong>
            {scorecard.requiredRunRate !== null && (
              <>
                {' · '}RRR <strong className="text-[var(--warn)]">{scorecard.requiredRunRate.toFixed(2)}</strong>
              </>
            )}
          </span>
        )}
      </div>

      {/* Symmetrical Match Hero Banner (Detail Match #6 inspired) */}
      <div className="px-4 py-5 sm:px-6 sm:py-6" aria-live="polite" aria-atomic="true">
        <div className="grid grid-cols-3 items-center gap-2 sm:gap-6">
          {/* Left Team (Team batting 1st) */}
          <div className="flex flex-col items-center sm:flex-row sm:justify-end gap-2 sm:gap-3.5 text-center sm:text-right">
            <div>
              <p className="text-sm font-bold text-[var(--ink)] sm:text-base">{firstTeam.name}</p>
              <p className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                {inn1 ? `(${inn1.overs} ov)` : 'Batting'}
              </p>
            </div>
            <span
              className="inline-flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white"
              style={{ backgroundColor: 'var(--team-a)' }}
            >
              {firstTeam.shortName}
            </span>
          </div>

          {/* Center Scoreline */}
          <div className="flex flex-col items-center text-center">
            {inn2 ? (
              <div className="flex items-baseline gap-2 sm:gap-3 font-mono font-bold tracking-tight tabular-nums text-[var(--ink)]">
                <span className="text-xl sm:text-3xl">{inn1?.runs ?? 0}/{inn1?.wickets ?? 0}</span>
                <span className="text-sm text-[var(--ink-muted)] font-normal">–</span>
                <span className="text-xl sm:text-3xl">{inn2.runs}/{inn2.wickets}</span>
              </div>
            ) : (
              <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-[var(--ink)] sm:text-4xl">
                {scorecard.runs}/{scorecard.wickets}
              </div>
            )}

            <span
              className="mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider"
              style={{
                backgroundColor: scorecard.status === 'live' ? 'var(--live-soft)' : 'var(--bg-subtle)',
                color: scorecard.status === 'live' ? 'var(--live)' : 'var(--ink-secondary)',
              }}
            >
              {scorecard.status === 'live' && (
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--live)] animate-live-dot" />
              )}
              {statusText}
            </span>

            <p className="mt-1.5 text-[11px] text-[var(--ink-muted)] max-w-[220px] leading-snug">
              {scorecard.resultText
                ? scorecard.resultText
                : scorecard.target !== null && scorecard.runsNeeded !== null
                  ? `Need ${scorecard.runsNeeded} off ${scorecard.ballsRemaining} balls`
                  : match.tossNote}
            </p>
          </div>

          {/* Right Team (Team batting 2nd) */}
          <div className="flex flex-col-reverse items-center sm:flex-row sm:justify-start gap-2 sm:gap-3.5 text-center sm:text-left">
            <span
              className="inline-flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white"
              style={{ backgroundColor: 'var(--team-b)' }}
            >
              {secondTeam.shortName}
            </span>
            <div>
              <p className="text-sm font-bold text-[var(--ink)] sm:text-base">{secondTeam.name}</p>
              <p className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                {inn2 ? `(${inn2.overs} ov)` : scorecard.target ? `Target ${scorecard.target}` : 'Bowling'}
              </p>
            </div>
          </div>
        </div>

        {/* This Over + Discrete 10-Over Segment Progress (Fragstat #2 inspired) */}
        <div className="mt-5 grid gap-3 border-t border-[var(--border)] pt-4 sm:grid-cols-12 sm:items-center">
          <div className="sm:col-span-5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="mr-1 shrink-0 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              This Over
            </span>
            {scorecard.currentOverBalls.length === 0 ? (
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">New over</span>
            ) : (
              scorecard.currentOverBalls.map((b) => (
                <span
                  key={b.seq}
                  className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-[6px] border px-1.5 font-mono text-[10px] font-bold"
                  style={ballChipStyle(b)}
                  title={`Over ${b.oversAfter} · seq #${b.seq}`}
                >
                  {b.label}
                </span>
              ))
            )}
          </div>

          <div className="sm:col-span-7 flex items-center gap-2">
            <span className="shrink-0 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {scorecard.overs}/{scorecard.totalOvers} ov
            </span>
            <div
              className="grid flex-1 gap-1"
              style={{ gridTemplateColumns: `repeat(${scorecard.totalOvers}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: scorecard.totalOvers }, (_, idx) => {
                const start = idx * 6;
                const fill = Math.max(0, Math.min(100, Math.round(((scorecard.legalBalls - start) / 6) * 100)));
                return (
                  <div
                    key={idx}
                    className="h-1.5 overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${fill}%`,
                        backgroundColor: scorecard.currentInnings === 1 ? 'var(--team-a)' : 'var(--team-b)',
                      }}
                    />
                  </div>
                );
              })}
            </div>
            {scorecard.striker && (
              <span className="hidden shrink-0 font-mono text-[11px] text-[var(--ink-secondary)] md:inline tabular-nums">
                {scorecard.striker.name} <strong className="text-[var(--ink)]">{scorecard.striker.runs}*</strong>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Crisp Underline Match Tabs (Detail Match #6 inspired) */}
      <div
        role="tablist"
        aria-label="Match sections"
        className="flex items-center gap-1 overflow-x-auto no-scrollbar border-t border-[var(--border)] px-3 sm:px-6"
      >
        {MATCH_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectTab(tab.id)}
              className="relative shrink-0 px-3 py-3 text-[13px] font-medium transition-colors"
              style={{
                color: active ? 'var(--ink)' : 'var(--ink-muted)',
                fontWeight: active ? 600 : 500,
              }}
            >
              {tab.label}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3 bottom-0 h-[2px] rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
