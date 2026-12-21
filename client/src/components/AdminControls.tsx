import { useState } from 'react';
import { RotateCcw, ShieldCheck, Zap } from 'lucide-react';
import { api, ApiError } from '../api';
import { useAuth } from '../hooks/useAuth';

interface AdminControlsProps {
  matchId: string;
}

const OUTCOMES: Array<{ code?: string; label: string; style: string }> = [
  { label: 'Random', style: 'bg-emerald-500 text-slate-950 hover:bg-emerald-400' },
  { code: '4', label: 'FOUR', style: 'bg-amber-400/20 text-amber-200 border border-amber-400/40 hover:bg-amber-400/30' },
  { code: '6', label: 'SIX', style: 'bg-sky-500/20 text-sky-200 border border-sky-400/40 hover:bg-sky-500/30' },
  { code: 'W', label: 'WICKET', style: 'bg-rose-500/25 text-rose-200 border border-rose-400/40 hover:bg-rose-500/35' },
  { code: 'WD', label: 'WIDE', style: 'bg-violet-500/20 text-violet-200 border border-violet-400/40 hover:bg-violet-500/30' },
  { code: '0', label: 'DOT', style: 'bg-white/10 text-slate-200 hover:bg-white/15' },
];

export function AdminControls({ matchId }: AdminControlsProps) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  if (user?.role !== 'admin') return null;

  const fire = async (outcome?: string) => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await api.simulateBall(matchId, outcome);
      setNote(`Bowled ${res.ball.label} (#${res.ball.seq}) → ${res.ball.scoreAfter}`);
    } catch (err) {
      setNote(err instanceof ApiError ? err.message : 'Simulate failed');
    } finally {
      setBusy(false);
    }
  };

  const resetGame = async () => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await api.resetMatch(matchId);
      setNote(`Started Game #${res.match.gameId} (seq stays monotonic at #${res.match.lastSeq})`);
    } catch (err) {
      setNote(err instanceof ApiError ? err.message : 'Reset failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Admin simulator controls"
      className="rounded-2xl border border-amber-400/30 bg-amber-500/[0.06] p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Admin Umpire Console
        </div>
        <button
          type="button"
          onClick={() => void resetGame()}
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/10 disabled:opacity-50"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          New Game
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {OUTCOMES.map((o) => (
          <button
            key={o.label}
            type="button"
            disabled={busy}
            onClick={() => void fire(o.code)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-bold transition disabled:opacity-50 ${o.style}`}
          >
            {!o.code && <Zap className="h-3 w-3" aria-hidden="true" />}
            {o.label}
          </button>
        ))}
      </div>
      {note && <p className="mt-2 font-mono text-[11px] text-amber-200">{note}</p>}
    </section>
  );
}
