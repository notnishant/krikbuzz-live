import { MapPin, Radio, WifiOff } from 'lucide-react';
import type { Ball, Match, Scorecard } from '@krikbuzz/shared';
import type { FlashEvent } from '../hooks/useMatchSocket';
import type { MatchTab } from './Sidebar';
import { TeamCrest } from './TeamCrest';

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

function heroBallChip(ball: Ball): React.CSSProperties {
  if (ball.isWicket) return { backgroundColor: '#e11d48', color: '#ffffff' };
  if (ball.runsOffBat === 6) return { backgroundColor: '#c8f23a', color: '#0e140a' };
  if (ball.runsOffBat === 4) return { backgroundColor: '#f59e0b', color: '#0e140a' };
  if (ball.extraType) return { backgroundColor: 'rgba(255,255,255,0.2)', color: '#ffffff' };
  if (ball.totalRuns === 0) return { backgroundColor: 'rgba(255,255,255,0.1)', color: '#cbd5e1' };
  return { backgroundColor: '#ffffff', color: '#0e140a' };
}

/**
 * Editorial Broadcast Stadium Hero Banner (inspired by Fragstat #2, TENOIS #3, SportX #5).
 * Features real twilight cricket turf photography under an atmospheric scrim + Barlow Condensed scores.
 */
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
      ? 'INNINGS BREAK'
      : scorecard.status === 'completed'
        ? 'FULL TIME'
        : `LIVE · INN ${scorecard.currentInnings}`;

  return (
    <section aria-label="Match scoreboard" className="card overflow-hidden">
      {/* Alerts / Replay / Offline */}
      {replayBanner && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-2 px-4 py-1.5 text-xs font-semibold"
          style={{ backgroundColor: '#fef3c7', color: '#92400e' }}
        >
          <Radio className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
          {replayBanner}
        </div>
      )}
      {isOfflineSnapshot && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 px-4 py-1.5 text-xs font-semibold"
          style={{ backgroundColor: '#ffe4e6', color: '#9f1239' }}
        >
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          Offline snapshot — showing last saved scorecard
        </div>
      )}

      {/* Atmospheric Stadium Photo Hero */}
      <div
        className="relative overflow-hidden text-white"
        style={{
          backgroundColor: '#0c1610',
          backgroundImage:
            'linear-gradient(180deg, rgba(6,11,8,0.62) 0%, rgba(8,18,12,0.56) 48%, rgba(7,12,9,0.88) 100%), url(/stadium-hero.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center 58%',
        }}
      >
        {/* Top Meta Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5 text-[11px] sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <span className="rounded bg-[#c8f23a] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#0e140a]">
              {match.format} · G{scorecard.gameId}
            </span>
            <span className="inline-flex items-center gap-1 truncate text-zinc-200 font-medium">
              <MapPin className="h-3 w-3 shrink-0 text-[#c8f23a]" aria-hidden="true" />
              {match.venue}
            </span>
          </div>

          {flash ? (
            <span
              role="alert"
              className="animate-enter rounded px-2.5 py-0.5 font-broadcast text-[14px] font-extrabold uppercase italic tracking-wider"
              style={{
                backgroundColor:
                  flash.kind === 'wicket' ? '#e11d48' : flash.kind === 'six' ? '#c8f23a' : '#f59e0b',
                color: flash.kind === 'wicket' ? '#ffffff' : '#0e140a',
              }}
            >
              {flash.label}
            </span>
          ) : (
            <span className="font-mono text-[11px] text-zinc-300 tabular-nums">
              CRR <strong className="text-white">{scorecard.runRate.toFixed(2)}</strong>
              {scorecard.requiredRunRate !== null && (
                <>
                  {' · '}RRR <strong className="text-[#c8f23a]">{scorecard.requiredRunRate.toFixed(2)}</strong>
                </>
              )}
            </span>
          )}
        </div>

        {/* Main Broadcast Scoreline */}
        <div className="px-4 py-5 sm:px-6 sm:py-7" aria-live="polite" aria-atomic="true">
          <div className="grid grid-cols-3 items-center gap-2 sm:gap-6">
            {/* Team 1 */}
            <div className="flex flex-col items-center sm:flex-row sm:justify-end gap-2 sm:gap-4 text-center sm:text-right">
              <div>
                <p className="font-broadcast text-[22px] sm:text-[30px] font-extrabold uppercase italic leading-none tracking-wide text-white">
                  {firstTeam.name}
                </p>
                <p className="mt-1 font-mono text-[11px] text-zinc-300 tabular-nums">
                  {inn1 ? `${inn1.overs} ov` : 'To Bat'}
                </p>
              </div>
              <TeamCrest code={firstTeam.shortName} size={46} />
            </div>

            {/* Center Oversized Condensed Scoreline */}
            <div className="flex flex-col items-center text-center">
              {inn2 ? (
                <div className="flex items-baseline gap-2 sm:gap-3 font-broadcast font-extrabold italic leading-none tracking-tight tabular-nums text-white">
                  <span className="text-[36px] sm:text-[54px]">
                    {inn1?.runs ?? 0}/{inn1?.wickets ?? 0}
                  </span>
                  <span className="text-[20px] sm:text-[26px] text-zinc-400 not-italic font-normal">–</span>
                  <span className="text-[36px] sm:text-[54px] text-[#c8f23a]">
                    {inn2.runs}/{inn2.wickets}
                  </span>
                </div>
              ) : (
                <div className="font-broadcast text-[46px] sm:text-[66px] font-extrabold italic leading-none tracking-tight tabular-nums text-white">
                  {scorecard.runs}
                  <span className="text-[#c8f23a]">/</span>
                  {scorecard.wickets}
                </div>
              )}

              <span className="mt-2 inline-flex items-center gap-1.5 rounded bg-black/45 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-white border border-white/15">
                {scorecard.status === 'live' && (
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-live-dot" />
                )}
                {statusText}
              </span>

              <p className="mt-1.5 text-[11px] text-zinc-200 max-w-[240px] leading-snug">
                {scorecard.resultText
                  ? scorecard.resultText
                  : scorecard.target !== null && scorecard.runsNeeded !== null
                    ? `Need ${scorecard.runsNeeded} off ${scorecard.ballsRemaining} balls`
                    : match.tossNote}
              </p>
            </div>

            {/* Team 2 */}
            <div className="flex flex-col-reverse items-center sm:flex-row sm:justify-start gap-2 sm:gap-4 text-center sm:text-left">
              <TeamCrest code={secondTeam.shortName} size={46} />
              <div>
                <p className="font-broadcast text-[22px] sm:text-[30px] font-extrabold uppercase italic leading-none tracking-wide text-white">
                  {secondTeam.name}
                </p>
                <p className="mt-1 font-mono text-[11px] text-zinc-300 tabular-nums">
                  {inn2 ? `${inn2.overs} ov` : scorecard.target ? `Target ${scorecard.target}` : 'Bowling'}
                </p>
              </div>
            </div>
          </div>

          {/* Lower Third: Current Over Chips + 10-Over Progress Segments */}
          <div className="mt-5 grid gap-3 border-t border-white/15 pt-3.5 sm:grid-cols-12 sm:items-center">
            <div className="sm:col-span-5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <span className="mr-1 shrink-0 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                This Over
              </span>
              {scorecard.currentOverBalls.length === 0 ? (
                <span className="font-mono text-[11px] text-zinc-400">New over</span>
              ) : (
                scorecard.currentOverBalls.map((b) => (
                  <span
                    key={b.seq}
                    className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-[4px] px-1.5 font-mono text-[10px] font-extrabold"
                    style={heroBallChip(b)}
                    title={`Over ${b.oversAfter} · seq #${b.seq}`}
                  >
                    {b.label}
                  </span>
                ))
              )}
            </div>

            <div className="sm:col-span-7 flex items-center gap-2.5">
              <span className="shrink-0 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-300 tabular-nums">
                {scorecard.overs}/{scorecard.totalOvers} OV
              </span>
              <div
                className="grid flex-1 gap-1"
                style={{ gridTemplateColumns: `repeat(${scorecard.totalOvers}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: scorecard.totalOvers }, (_, idx) => {
                  const start = idx * 6;
                  const fill = Math.max(0, Math.min(100, Math.round(((scorecard.legalBalls - start) / 6) * 100)));
                  return (
                    <div key={idx} className="h-1.5 overflow-hidden rounded-[2px] bg-white/15">
                      <div
                        className="h-full transition-all duration-300"
                        style={{ width: `${fill}%`, backgroundColor: '#c8f23a' }}
                      />
                    </div>
                  );
                })}
              </div>
              {scorecard.striker && (
                <span className="hidden shrink-0 font-mono text-[11px] text-zinc-200 md:inline tabular-nums">
                  {scorecard.striker.name} <strong className="text-[#c8f23a]">{scorecard.striker.runs}*</strong>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Crisp Editorial Underline Tab Strip on Card Surface */}
      <div
        role="tablist"
        aria-label="Match sections"
        className="flex items-center gap-1 overflow-x-auto no-scrollbar border-t border-[var(--border)] bg-[var(--bg-surface)] px-3 sm:px-6"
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
              className="relative shrink-0 px-3 py-3 font-broadcast text-[16px] font-bold uppercase tracking-wider transition-colors"
              style={{ color: active ? 'var(--ink)' : 'var(--ink-muted)' }}
            >
              {tab.label}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2 bottom-0 h-[3px]"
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
