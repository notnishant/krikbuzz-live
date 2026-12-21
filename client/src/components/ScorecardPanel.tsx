import { useState } from 'react';
import type { InningsScorecard, Scorecard } from '@krikbuzz/shared';

interface ScorecardPanelProps {
  scorecard: Scorecard;
  chartsOnly?: boolean;
}

export function MomentumCard({ scorecard }: { scorecard: Scorecard }) {
  const inn1 = scorecard.innings.find((i) => i.innings === 1);
  const inn2 = scorecard.innings.find((i) => i.innings === 2);
  const overs = Array.from({ length: scorecard.totalOvers }, (_, i) => i + 1);

  if (!inn1 || inn1.overSummaries.length === 0) {
    return (
      <section className="card p-4">
        <h2 className="text-sm font-semibold text-[var(--ink)]">Over Momentum</h2>
        <p className="mt-6 mb-4 text-center text-xs text-[var(--ink-muted)]">
          Over-by-over momentum appears after the first delivery.
        </p>
      </section>
    );
  }

  const maxRuns = Math.max(
    12,
    ...inn1.overSummaries.map((o) => o.runs),
    ...(inn2 ? inn2.overSummaries.map((o) => o.runs) : [0])
  );
  const byOver1 = new Map(inn1.overSummaries.map((o) => [o.over, o]));
  const byOver2 = new Map((inn2?.overSummaries ?? []).map((o) => [o.over, o]));

  return (
    <section className="card p-4" aria-label="Over momentum chart">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="font-broadcast text-[18px] font-extrabold uppercase italic tracking-wide text-[var(--ink)]">
          Over Momentum
        </h2>
        <div className="flex items-center gap-3 text-[11px] text-[var(--ink-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: 'var(--team-a)' }} />
            {inn1.battingTeam.shortName}
          </span>
          {inn2 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: 'var(--team-b)' }} />
              {inn2.battingTeam.shortName}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--live)' }} />
            Wkt
          </span>
        </div>
      </div>

      <div
        className="grid gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-3"
        style={{ gridTemplateColumns: `repeat(${overs.length}, minmax(0, 1fr))` }}
      >
        {overs.map((ovNum) => {
          const o1 = byOver1.get(ovNum);
          const o2 = byOver2.get(ovNum);
          const h1 = o1 ? Math.max(12, Math.round((o1.runs / maxRuns) * 100)) : 0;
          const h2 = o2 ? Math.max(12, Math.round((o2.runs / maxRuns) * 100)) : 0;

          return (
            <div
              key={ovNum}
              className="flex flex-col items-center"
              title={`Over ${ovNum}${o1 ? ` · ${inn1.battingTeam.shortName}: ${o1.runs}/${o1.wickets}` : ''}${
                o2 ? ` · ${inn2!.battingTeam.shortName}: ${o2.runs}/${o2.wickets}` : ''
              }`}
            >
              <div className="flex h-20 w-full flex-col items-center justify-end gap-0.5">
                {o1 && (
                  <>
                    <div className="flex items-center gap-0.5">
                      <span className="font-mono text-[10px] font-semibold leading-none text-[var(--ink-secondary)] tabular-nums">
                        {o1.runs}
                      </span>
                      {o1.wickets > 0 && (
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--live)' }} />
                      )}
                    </div>
                    <div
                      className="w-full max-w-[24px] rounded-t-[3px] transition-all duration-300"
                      style={{ height: `${h1}%`, backgroundColor: 'var(--team-a)' }}
                    />
                  </>
                )}
              </div>

              <div className="my-0.5 h-px w-full bg-[var(--border-strong)]" />

              <div className="flex h-16 w-full flex-col items-center justify-start gap-0.5 pb-1">
                {o2 ? (
                  <>
                    <div
                      className="w-full max-w-[24px] rounded-b-[3px] transition-all duration-300"
                      style={{ height: `${h2}%`, backgroundColor: 'var(--team-b)' }}
                    />
                    <div className="flex items-center gap-0.5">
                      <span className="font-mono text-[10px] font-semibold leading-none text-[var(--ink-secondary)] tabular-nums">
                        {o2.runs}
                      </span>
                      {o2.wickets > 0 && (
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--live)' }} />
                      )}
                    </div>
                  </>
                ) : (
                  <span className="mt-1 font-mono text-[10px] text-[var(--ink-muted)]">O{ovNum}</span>
                )}
              </div>
              {o2 && (
                <span className="font-mono text-[9px] text-[var(--ink-muted)] leading-none">
                  O{ovNum}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function TopStatsCard({ scorecard }: { scorecard: Scorecard }) {
  const inn1 = scorecard.innings.find((i) => i.innings === 1);
  const inn2 = scorecard.innings.find((i) => i.innings === 2);

  if (!inn1) return null;

  if (!inn2) {
    return (
      <section className="card p-4" aria-label="Innings summary stats">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-broadcast text-[18px] font-extrabold uppercase italic tracking-wide text-[var(--ink)]">Top Stats</h2>
          <span className="font-mono text-[11px] text-[var(--ink-muted)]">{inn1.battingTeam.shortName} Inn 1</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {[
            { label: 'Run Rate', value: inn1.runRate.toFixed(2) },
            { label: 'Projected', value: inn1.legalBalls >= 6 ? String(Math.round((inn1.runs / inn1.legalBalls) * scorecard.totalOvers * 6)) : '—' },
            { label: 'Boundaries', value: `${inn1.fours}×4 · ${inn1.sixes}×6` },
            { label: 'Extras', value: String(inn1.extras) },
          ].map((item) => (
            <div key={item.label} className="well px-3 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                {item.label}
              </p>
              <p className="mt-1 font-mono text-base font-bold text-[var(--ink)] tabular-nums">
                {item.value}
              </p>
            </div>
          ))}
        </div>
      </section>
    );
  }

  const totalRuns = Math.max(1, inn1.runs + inn2.runs);
  const shareA = Math.round((inn1.runs / totalRuns) * 100);
  const rows = [
    { label: 'Run Rate', a: inn1.runRate.toFixed(2), b: inn2.runRate.toFixed(2) },
    { label: 'Fours', a: String(inn1.fours), b: String(inn2.fours) },
    { label: 'Sixes', a: String(inn1.sixes), b: String(inn2.sixes) },
    { label: 'Extras', a: String(inn1.extras), b: String(inn2.extras) },
  ];

  return (
    <section className="card p-4" aria-label="Team comparison stats">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-broadcast text-[18px] font-extrabold uppercase italic tracking-wide text-[var(--ink)]">Top Stats</h2>
        <span className="font-mono text-[10px] text-[var(--ink-muted)]">
          {inn1.battingTeam.shortName} vs {inn2.battingTeam.shortName}
        </span>
      </div>

      <div className="mb-3">
        <p className="mb-1.5 text-center text-[11px] font-medium text-[var(--ink-secondary)]">
          Runs Share
        </p>
        <div className="flex h-7 w-full overflow-hidden rounded-[6px] font-mono text-[11px] font-bold text-white">
          <div
            className="flex items-center justify-start px-2.5 transition-all duration-300"
            style={{ width: `${Math.max(18, shareA)}%`, backgroundColor: 'var(--team-a)' }}
          >
            {shareA}%
          </div>
          <div
            className="flex items-center justify-end px-2.5 transition-all duration-300"
            style={{ width: `${Math.max(18, 100 - shareA)}%`, backgroundColor: 'var(--team-b)' }}
          >
            {100 - shareA}%
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between text-xs">
            <span className="min-w-[46px] rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-center font-mono font-bold text-[var(--ink)] tabular-nums">
              {r.a}
            </span>
            <span className="text-[12px] text-[var(--ink-secondary)]">{r.label}</span>
            <span className="min-w-[46px] rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-center font-mono font-bold text-[var(--ink)] tabular-nums">
              {r.b}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function CreaseCard({ scorecard }: { scorecard: Scorecard }) {
  return (
    <section className="card p-4" aria-label="Current batters and bowler">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-broadcast text-[18px] font-extrabold uppercase italic tracking-wide text-[var(--ink)]">At the Crease</h2>
        <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
          P&apos;ship {scorecard.currentPartnershipRuns} ({scorecard.currentPartnershipBalls})
        </span>
      </div>
      <div className="space-y-2 text-xs">
        {[scorecard.striker, scorecard.nonStriker].map((b, idx) =>
          b ? (
            <div key={b.name} className="flex items-center justify-between well px-3 py-2">
              <span className="font-semibold text-[var(--ink)]">
                {b.name}
                {b.onStrike && <span className="ml-1 text-[var(--accent)]">*</span>}
              </span>
              <span className="font-mono tabular-nums text-[var(--ink-secondary)]">
                <strong className="text-[var(--ink)]">{b.runs}</strong> ({b.balls}) · SR {b.strikeRate.toFixed(0)}
              </span>
            </div>
          ) : idx === 0 ? (
            <p key="none" className="text-xs text-[var(--ink-muted)]">Waiting for opening delivery…</p>
          ) : null
        )}
      </div>

      <div className="mt-3 pt-3 border-t border-[var(--border)]">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            Bowling
          </span>
          {scorecard.currentBowler ? (
            <span className="font-mono text-[var(--ink-secondary)] tabular-nums">
              <strong className="text-[var(--ink)]">{scorecard.currentBowler.name}</strong> ·{' '}
              {scorecard.currentBowler.wickets}/{scorecard.currentBowler.runs} ({scorecard.currentBowler.overs})
            </span>
          ) : (
            <span className="text-[var(--ink-muted)]">—</span>
          )}
        </div>
      </div>
    </section>
  );
}

function RunWormCard({ scorecard }: { scorecard: Scorecard }) {
  const inn1 = scorecard.innings.find((i) => i.innings === 1);
  const inn2 = scorecard.innings.find((i) => i.innings === 2);
  if (!inn1 || inn1.overSummaries.length === 0) return null;

  const toPts = (overs: InningsScorecard['overSummaries']) => {
    let sum = 0;
    return [
      { over: 0, runs: 0, wkt: false },
      ...overs.map((o) => {
        sum += o.runs;
        return { over: o.over, runs: sum, wkt: o.wickets > 0 };
      }),
    ];
  };

  const s1 = toPts(inn1.overSummaries);
  const s2 = inn2 ? toPts(inn2.overSummaries) : [];
  const maxOver = Math.max(scorecard.totalOvers, ...s1.map((p) => p.over), ...s2.map((p) => p.over));
  const maxRuns = Math.max(20, ...s1.map((p) => p.runs), ...s2.map((p) => p.runs));

  const W = 400;
  const H = 130;
  const px = (over: number) => 20 + (over / Math.max(1, maxOver)) * (W - 36);
  const py = (runs: number) => H - 20 - (runs / Math.max(1, maxRuns)) * (H - 34);
  const path = (pts: typeof s1) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${px(p.over).toFixed(1)},${py(p.runs).toFixed(1)}`).join(' ');

  return (
    <section className="card p-4" aria-label="Run worm chart">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-sm font-semibold text-[var(--ink)]">Cumulative Run Worm</h2>
        <div className="flex items-center gap-3 text-[11px] text-[var(--ink-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--team-a)' }} />
            {inn1.battingTeam.shortName}
          </span>
          {inn2 && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--team-b)' }} />
              {inn2.battingTeam.shortName}
            </span>
          )}
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-36">
        {[0.25, 0.5, 0.75, 1].map((t) => {
          const y = H - 20 - t * (H - 34);
          return (
            <line key={t} x1="20" y1={y} x2={W - 16} y2={y} stroke="var(--border)" strokeDasharray="3 3" />
          );
        })}
        <path d={path(s1)} fill="none" stroke="var(--team-a)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        {s1.filter((p) => p.wkt).map((p, i) => (
          <circle key={`a-${i}`} cx={px(p.over)} cy={py(p.runs)} r="3.2" fill="var(--live)" />
        ))}
        {s2.length > 1 && (
          <>
            <path d={path(s2)} fill="none" stroke="var(--team-b)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            {s2.filter((p) => p.wkt).map((p, i) => (
              <circle key={`b-${i}`} cx={px(p.over)} cy={py(p.runs)} r="3.2" fill="var(--live)" />
            ))}
          </>
        )}
        <text x="20" y={H - 5} fill="var(--ink-muted)" fontSize="9" fontFamily="monospace">O0</text>
        <text x={W - 34} y={H - 5} fill="var(--ink-muted)" fontSize="9" fontFamily="monospace">O{maxOver}</text>
      </svg>
    </section>
  );
}

export function ScorecardPanel({ scorecard, chartsOnly = false }: ScorecardPanelProps) {
  const [selectedInnings, setSelectedInnings] = useState<1 | 2>(scorecard.currentInnings);
  const active =
    scorecard.innings.find((i) => i.innings === selectedInnings) ??
    scorecard.innings[scorecard.innings.length - 1];

  if (chartsOnly) {
    return (
      <div className="space-y-4">
        <MomentumCard scorecard={scorecard} />
        <RunWormCard scorecard={scorecard} />
      </div>
    );
  }

  if (!active) return null;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <MomentumCard scorecard={scorecard} />
        <RunWormCard scorecard={scorecard} />
      </div>

      <section aria-label="Full scorecard tables" className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3">
          <h2 className="text-sm font-semibold text-[var(--ink)]">Scorecard</h2>
          <div className="inline-flex rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-0.5 text-xs">
            {scorecard.innings.map((inn) => {
              const sel = active.innings === inn.innings;
              return (
                <button
                  key={inn.innings}
                  type="button"
                  onClick={() => setSelectedInnings(inn.innings)}
                  className="rounded-[6px] px-3 py-1 font-mono font-semibold transition-colors"
                  style={{
                    backgroundColor: sel ? 'var(--bg-surface)' : 'transparent',
                    color: sel ? 'var(--ink)' : 'var(--ink-muted)',
                  }}
                >
                  {inn.battingTeam.shortName} {inn.runs}/{inn.wickets}
                </button>
              );
            })}
          </div>
        </div>

        <div className="divide-y divide-[var(--border)]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="px-4 py-2.5">Batter</th>
                  <th className="px-2.5 py-2.5 text-right">R</th>
                  <th className="px-2.5 py-2.5 text-right">B</th>
                  <th className="px-2.5 py-2.5 text-right">4s</th>
                  <th className="px-2.5 py-2.5 text-right">6s</th>
                  <th className="px-4 py-2.5 text-right">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {active.batters.map((b) => (
                  <tr key={b.name} className="hover:bg-[var(--bg-hover)]">
                    <td className="px-4 py-2.5">
                      <span className="font-semibold text-[var(--ink)]">{b.name}</span>
                      {!b.isOut && (
                        <span className="ml-1.5 text-[10px] font-medium text-[var(--good)]">not out</span>
                      )}
                      {b.dismissal && (
                        <p className="text-[11px] text-[var(--ink-muted)]">{b.dismissal}</p>
                      )}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono font-bold text-[var(--ink)] tabular-nums">{b.runs}</td>
                    <td className="px-2.5 py-2.5 text-right font-mono text-[var(--ink-muted)] tabular-nums">{b.balls}</td>
                    <td className="px-2.5 py-2.5 text-right font-mono text-[var(--ink-secondary)] tabular-nums">{b.fours}</td>
                    <td className="px-2.5 py-2.5 text-right font-mono text-[var(--ink-secondary)] tabular-nums">{b.sixes}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[var(--ink-secondary)] tabular-nums">{b.strikeRate.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between bg-[var(--bg-subtle)] px-4 py-2 text-xs">
            <span className="text-[var(--ink-secondary)]">Extras</span>
            <span className="font-mono font-bold text-[var(--ink)] tabular-nums">{active.extras}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                <tr>
                  <th className="px-4 py-2.5">Bowler</th>
                  <th className="px-2.5 py-2.5 text-right">O</th>
                  <th className="px-2.5 py-2.5 text-right">R</th>
                  <th className="px-2.5 py-2.5 text-right">W</th>
                  <th className="px-4 py-2.5 text-right">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {active.bowlers.map((bw) => (
                  <tr key={bw.name} className="hover:bg-[var(--bg-hover)]">
                    <td className="px-4 py-2.5 font-semibold text-[var(--ink)]">
                      {bw.name}
                      {(bw.wides > 0 || bw.noBalls > 0) && (
                        <span className="ml-2 font-mono text-[10px] font-normal text-[var(--ink-muted)]">
                          {bw.wides > 0 ? `${bw.wides}wd ` : ''}
                          {bw.noBalls > 0 ? `${bw.noBalls}nb` : ''}
                        </span>
                      )}
                    </td>
                    <td className="px-2.5 py-2.5 text-right font-mono text-[var(--ink-secondary)] tabular-nums">{bw.overs}</td>
                    <td className="px-2.5 py-2.5 text-right font-mono text-[var(--ink-secondary)] tabular-nums">{bw.runs}</td>
                    <td className="px-2.5 py-2.5 text-right font-mono font-bold text-[var(--live)] tabular-nums">{bw.wickets}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[var(--ink-secondary)] tabular-nums">{bw.economy.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {active.fallOfWickets.length > 0 && (
            <div className="px-4 py-3">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Fall of Wickets
              </p>
              <div className="flex flex-wrap gap-1.5">
                {active.fallOfWickets.map((fow) => (
                  <span
                    key={fow.wicketNumber}
                    className="rounded border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-secondary)]"
                  >
                    <strong className="text-[var(--live)]">{fow.wicketNumber}-{fow.teamRuns}</strong>{' '}
                    {fow.batter} ({fow.overs})
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
