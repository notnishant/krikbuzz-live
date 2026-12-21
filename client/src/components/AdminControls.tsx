import { useState } from 'react';
import { RotateCcw, Zap } from 'lucide-react';
import { api, ApiError } from '../api';
import { useAuth } from '../hooks/useAuth';

interface AdminControlsProps {
  matchId: string;
}

const OUTCOMES: Array<{ code?: string; label: string }> = [
  { label: 'Random' },
  { code: '4', label: 'Four' },
  { code: '6', label: 'Six' },
  { code: 'W', label: 'Wicket' },
  { code: 'WD', label: 'Wide' },
  { code: '0', label: 'Dot' },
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
      setNote(`Recorded ${res.ball.label} (#${res.ball.seq}) → ${res.ball.scoreAfter}`);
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
      setNote(`Started Game #${res.match.gameId} (seq #${res.match.lastSeq})`);
    } catch (err) {
      setNote(err instanceof ApiError ? err.message : 'Reset failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Admin simulator controls" className="card px-4 py-3 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--warn)]">
          Admin Console
        </span>
        {OUTCOMES.map((o) => (
          <button
            key={o.label}
            type="button"
            disabled={busy}
            onClick={() => void fire(o.code)}
            className={`${!o.code ? 'btn-primary' : 'btn-ghost'} inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium`}
          >
            {!o.code && <Zap className="h-3 w-3" />}
            {o.label}
          </button>
        ))}
        <button
          type="button"
          disabled={busy}
          onClick={() => void resetGame()}
          className="btn-ghost inline-flex items-center gap-1 px-2.5 py-1 text-xs"
        >
          <RotateCcw className="h-3 w-3" />
          New Game
        </button>
      </div>
      {note && <span className="font-mono text-[11px] text-[var(--ink-muted)]">{note}</span>}
    </section>
  );
}
