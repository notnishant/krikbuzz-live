import { Fragment } from 'react';
import { bucketForRuns, type Ball, type InningsSummary } from '@krikbuzz/shared';

interface BallFeedProps {
  balls: Ball[];
  summaries: InningsSummary[];
  compact?: boolean;
}

function ballTagStyle(ball: Ball): React.CSSProperties {
  if (ball.isWicket) return { backgroundColor: 'var(--live)', color: '#ffffff' };
  if (ball.runsOffBat === 6) return { backgroundColor: 'var(--accent)', color: '#ffffff' };
  if (ball.runsOffBat === 4) return { backgroundColor: 'var(--team-b)', color: '#ffffff' };
  if (ball.extraType) return { backgroundColor: 'var(--accent-soft)', color: 'var(--accent-ink)' };
  if (ball.totalRuns === 0) return { backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-muted)' };
  return { backgroundColor: 'var(--good-soft)', color: 'var(--good)' };
}

export function BallFeed({ balls, summaries, compact = false }: BallFeedProps) {
  const displayBalls = compact ? [...balls].reverse().slice(0, 14) : [...balls].reverse();

  const overTotals = new Map<string, { runs: number; wickets: number }>();
  for (const b of balls) {
    const key = `${b.gameId}-${b.innings}-${b.over}`;
    const entry = overTotals.get(key) ?? { runs: 0, wickets: 0 };
    entry.runs += b.totalRuns;
    if (b.isWicket) entry.wickets += 1;
    overTotals.set(key, entry);
  }

  return (
    <div className="space-y-3">
      {/* G2: Editorial Innings Summary Card */}
      {summaries.length > 0 && (
        <section aria-label="Innings summaries" className="space-y-2.5">
          {summaries.slice(0, compact ? 1 : 2).map((sum) => (
            <article key={`${sum.gameId}-${sum.innings}`} className="card p-4 animate-enter">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Innings {sum.innings} Summary · {sum.teamCode} {sum.score} ({sum.overs})
                </h3>
                <span className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold bg-[var(--bg-subtle)] text-[var(--ink-muted)] border border-[var(--border)]">
                  {sum.source === 'llm' ? 'AI Summary' : 'Match Stats'}
                </span>
              </div>
              <p className="mt-2.5 text-sm font-semibold text-[var(--ink)]">{sum.headline}</p>
              <ul className="mt-2 space-y-1 text-xs text-[var(--ink-secondary)]">
                {sum.highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </section>
      )}

      {/* Center-Spine / Editorial Ball-by-Ball Timeline (Detail Match #6 inspired) */}
      <section aria-label="Ball by ball commentary" className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2.5">
          <h2 className="font-broadcast text-[18px] font-extrabold uppercase italic tracking-wide text-[var(--ink)]">
            {compact ? 'Recent Commentary' : 'Ball-by-Ball Commentary'}
          </h2>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {displayBalls.length} balls
          </span>
        </div>

        {displayBalls.length === 0 ? (
          <div className="px-4 py-12 text-center text-xs text-[var(--ink-muted)]">
            Waiting for the first delivery…
          </div>
        ) : (
          <ul className={`divide-y divide-[var(--border)] ${compact ? '' : 'max-h-[600px] overflow-y-auto'}`}>
            {displayBalls.map((ball, idx) => {
              const isOverEnd = ball.isLegal && ball.legalBallCount % 6 === 0;
              const ovStats = isOverEnd
                ? overTotals.get(`${ball.gameId}-${ball.innings}-${ball.over}`)
                : null;
              const bucket = ovStats ? bucketForRuns(ovStats.runs) : null;

              return (
                <Fragment key={ball.seq}>
                  {isOverEnd && ovStats && (
                    <li
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-[11px] font-mono"
                      style={{ backgroundColor: 'var(--bg-subtle)' }}
                    >
                      <span className="font-semibold text-[var(--ink)]">
                        End of Over {ball.over} · {ovStats.runs} runs
                        {ovStats.wickets > 0 ? `, ${ovStats.wickets} wkt` : ''}
                        {bucket ? ` · Bucket ${bucket}` : ''}
                      </span>
                      <span className="text-[var(--ink-muted)] tabular-nums">
                        {ball.scoreAfter} ({ball.oversAfter})
                      </span>
                    </li>
                  )}

                  <li
                    className={`flex items-start gap-3 px-4 py-3 transition-colors hover:bg-[var(--bg-hover)] ${
                      idx === 0 ? 'animate-enter' : ''
                    }`}
                  >
                    {/* Over pill + outcome square */}
                    <div className="flex w-11 shrink-0 flex-col items-center gap-1 pt-0.5">
                      <span className="font-mono text-[11px] font-medium text-[var(--ink-muted)] tabular-nums">
                        {ball.oversAfter}
                      </span>
                      <span
                        className="inline-flex h-6 min-w-6 items-center justify-center rounded-[6px] px-1.5 font-mono text-[11px] font-bold"
                        style={ballTagStyle(ball)}
                      >
                        {ball.label}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[13px] font-semibold text-[var(--ink)] truncate">
                          {ball.bowler}{' '}
                          <span className="font-normal text-[var(--ink-muted)]">to</span>{' '}
                          {ball.batter}
                        </p>
                        <span className="shrink-0 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                          {ball.scoreAfter} · #{ball.seq}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                        {ball.commentary ?? 'Updating commentary…'}
                      </p>
                    </div>
                  </li>
                </Fragment>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
