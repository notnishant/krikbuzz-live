import { Sparkles, Trophy } from 'lucide-react';
import type { Ball, InningsSummary } from '@krikbuzz/shared';

interface BallFeedProps {
  balls: Ball[];
  summaries: InningsSummary[];
}

function outcomeBadge(ball: Ball): string {
  if (ball.isWicket) return 'bg-rose-500 text-white';
  if (ball.runsOffBat === 6) return 'bg-sky-500 text-slate-950';
  if (ball.runsOffBat === 4) return 'bg-amber-400 text-slate-950';
  if (ball.extraType) return 'bg-violet-500/30 text-violet-200 ring-1 ring-violet-400/40';
  if (ball.totalRuns === 0) return 'bg-slate-800 text-slate-300';
  return 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/30';
}

export function BallFeed({ balls, summaries }: BallFeedProps) {
  const newestFirst = [...balls].reverse();

  return (
    <div className="space-y-4">
      {/* G2: AI Innings Summary Cards */}
      {summaries.length > 0 && (
        <section aria-label="AI innings summaries" className="space-y-2.5">
          {summaries.slice(0, 2).map((sum) => (
            <article
              key={`${sum.gameId}-${sum.innings}`}
              className="rounded-2xl border border-amber-400/30 bg-gradient-to-br from-amber-500/12 via-[#121926] to-[#0d1524] p-4 animate-slide-in"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                  <Trophy className="h-4 w-4" aria-hidden="true" />
                  Innings {sum.innings} AI Summary · {sum.teamCode} {sum.score} ({sum.overs})
                </div>
                <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                  {sum.source === 'llm' ? 'AI Generated' : 'Grounded Stats'}
                </span>
              </div>
              <p className="mt-2 text-sm font-semibold text-white">{sum.headline}</p>
              <ul className="mt-2 space-y-1.5 text-xs text-slate-200">
                {sum.highlights.map((h, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" aria-hidden="true" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </section>
      )}

      {/* Ball-by-ball stream */}
      <section aria-label="Ball by ball commentary" className="rounded-2xl border border-white/10 bg-[#0d1422]/90 overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <h2 className="font-display text-sm font-semibold tracking-wide text-white">
            Ball-by-Ball Feed
          </h2>
          <span className="font-mono text-[11px] text-slate-400">
            {newestFirst.length} recent deliveries
          </span>
        </div>

        {newestFirst.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <p className="text-sm font-medium text-slate-300">Waiting for the next delivery…</p>
            <p className="mt-1 text-xs text-slate-500">
              Balls stream live every ~2.6 seconds with AI commentary.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-white/5 max-h-[540px] overflow-y-auto">
            {newestFirst.map((ball, idx) => (
              <li
                key={ball.seq}
                className={`px-4 py-3 transition hover:bg-white/[0.025] ${idx === 0 ? 'animate-slide-in bg-emerald-500/[0.03]' : ''}`}
              >
                <div className="flex items-start gap-3">
                  {/* Over + Outcome badge */}
                  <div className="flex w-12 shrink-0 flex-col items-center gap-1 pt-0.5">
                    <span className="font-mono text-[11px] font-semibold text-slate-400 tabular-nums">
                      {ball.oversAfter}
                    </span>
                    <span
                      className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-2 font-mono text-xs font-bold ${outcomeBadge(ball)}`}
                    >
                      {ball.label}
                    </span>
                  </div>

                  {/* Description & AI Commentary */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-100 sm:text-sm">
                        {ball.bowler} <span className="font-normal text-slate-400">to</span> {ball.batter}
                      </p>
                      <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-400 tabular-nums">
                        <span>{ball.scoreAfter}</span>
                        <span className="rounded bg-white/5 px-1.5 py-0.5 text-slate-500">#{ball.seq}</span>
                      </div>
                    </div>

                    {ball.commentary ? (
                      <p className="mt-1 flex items-start gap-1.5 text-xs leading-relaxed text-slate-300">
                        <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400" aria-hidden="true" />
                        <span>{ball.commentary}</span>
                      </p>
                    ) : (
                      <p className="mt-1 flex items-center gap-1.5 text-[11px] italic text-slate-500">
                        <span className="inline-block h-1.5 w-1.5 rounded-full bg-slate-600 animate-pulse" aria-hidden="true" />
                        Generating commentary…
                      </p>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
