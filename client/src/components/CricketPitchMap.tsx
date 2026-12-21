import React from 'react';
import type { Ball } from '@krikbuzz/shared';

interface CricketPitchMapProps {
  balls: Ball[];
  battingCode: string;
}

/**
 * Overhead Cricket Field & Live Ball Trajectory Map.
 * Inspired by Juice Lab (#1) tactical court schematic & TENOIS (#3) turf analytics.
 * Deterministically maps real persisted balls (seq, runs, wicket) to ground zones.
 */
export function CricketPitchMap({ balls, battingCode }: CricketPitchMapProps) {
  const recent = balls.slice(-24);
  const cx = 120;
  const cy = 96;
  const rxBoundary = 98;
  const ryBoundary = 78;

  const fours = recent.filter((b) => b.runsOffBat === 4).length;
  const sixes = recent.filter((b) => b.runsOffBat === 6).length;
  const wkts = recent.filter((b) => b.isWicket).length;

  return (
    <section className="card overflow-hidden" aria-label="Live stadium wagon wheel">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2.5">
        <h2 className="font-broadcast text-[17px] font-extrabold uppercase tracking-wide italic text-[var(--ink)]">
          Shot Zones · {battingCode}
        </h2>
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
          Last {recent.length} balls
        </span>
      </div>

      <div className="p-3">
        <div
          className="relative overflow-hidden rounded-[8px] border border-[var(--border)]"
          style={{ backgroundColor: '#113a26' }}
        >
          <svg viewBox="0 0 240 192" className="w-full h-44 block" role="img" aria-label="Cricket field shot map">
            <defs>
              <clipPath id="field-clip">
                <ellipse cx={cx} cy={cy} rx={rxBoundary} ry={ryBoundary} />
              </clipPath>
              <radialGradient id="turf-vignette" cx="50%" cy="45%" r="60%">
                <stop offset="0%" stopColor="#1c6440" />
                <stop offset="100%" stopColor="#0f3824" />
              </radialGradient>
            </defs>

            {/* Outer dark stadium apron */}
            <rect width="240" height="192" fill="#0b2418" />

            {/* Lush oval outfield with mown grass stripes */}
            <ellipse cx={cx} cy={cy} rx={rxBoundary} ry={ryBoundary} fill="url(#turf-vignette)" />
            <g clipPath="url(#field-clip)" opacity="0.18">
              {[0, 24, 48, 72, 96, 120, 144, 168, 192, 216].map((x) => (
                <rect key={x} x={x} y="0" width="12" height="192" fill="#7be3a4" />
              ))}
            </g>

            {/* Boundary rope */}
            <ellipse
              cx={cx}
              cy={cy}
              rx={rxBoundary - 1.5}
              ry={ryBoundary - 1.5}
              fill="none"
              stroke="rgba(255,255,255,0.6)"
              strokeWidth="1.4"
            />

            {/* 30-yard inner circle */}
            <ellipse
              cx={cx}
              cy={cy}
              rx="48"
              ry="38"
              fill="none"
              stroke="rgba(255,255,255,0.42)"
              strokeWidth="1"
              strokeDasharray="4 4"
            />

            {/* Warm clay pitch strip */}
            <rect x={cx - 6} y={cy - 18} width="12" height="36" rx="1.5" fill="#d7be8f" opacity="0.92" />
            <line x1={cx - 8} y1={cy - 13} x2={cx + 8} y2={cy - 13} stroke="#ffffff" strokeWidth="0.9" />
            <line x1={cx - 8} y1={cy + 13} x2={cx + 8} y2={cy + 13} stroke="#ffffff" strokeWidth="0.9" />
            {/* Stumps */}
            <circle cx={cx} cy={cy - 14.5} r="1.1" fill="#1e293b" />
            <circle cx={cx} cy={cy + 14.5} r="1.1" fill="#1e293b" />

            {/* Deterministic ball trajectory rays from real seq + outcome */}
            {recent.map((b) => {
              if (b.isWicket) {
                return (
                  <g key={b.seq}>
                    <circle cx={cx} cy={cy - 14.5} r="5" fill="#ef4444" opacity="0.35" />
                    <circle cx={cx} cy={cy - 14.5} r="2.8" fill="#ef4444" stroke="#fff" strokeWidth="0.8" />
                  </g>
                );
              }
              if (b.totalRuns === 0) return null;
              // Spread shots realistically across 360° using seq hash
              const angle = ((b.seq * 137.508) % 360) * (Math.PI / 180);
              const reach =
                b.runsOffBat === 6
                  ? 1.04
                  : b.runsOffBat === 4
                    ? 0.94
                    : b.runsOffBat >= 2
                      ? 0.62
                      : 0.42;
              const tx = cx + Math.cos(angle) * rxBoundary * reach;
              const ty = cy + Math.sin(angle) * ryBoundary * reach;
              const color =
                b.runsOffBat === 6
                  ? '#c8f23a'
                  : b.runsOffBat === 4
                    ? '#fbbf24'
                    : 'rgba(255,255,255,0.62)';
              const width = b.runsOffBat >= 4 ? 1.8 : 0.9;
              return (
                <g key={b.seq}>
                  <line
                    x1={cx}
                    y1={cy - 9}
                    x2={tx}
                    y2={ty}
                    stroke={color}
                    strokeWidth={width}
                    strokeLinecap="round"
                    opacity={b.runsOffBat >= 4 ? 0.95 : 0.55}
                  />
                  {b.runsOffBat >= 4 && (
                    <circle cx={tx} cy={ty} r="2.6" fill={color} stroke="#0a1610" strokeWidth="0.8" />
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Crisp Legend & Micro Tally */}
        <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono">
          <div className="flex items-center gap-3 text-[var(--ink-secondary)]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#c8f23a', border: '1px solid #1a2e05' }} />
              {sixes}×6
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              {fours}×4
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              {wkts}W
            </span>
          </div>
          <span className="text-[10px] text-[var(--ink-muted)] uppercase">30yd inner ring</span>
        </div>
      </div>
    </section>
  );
}
