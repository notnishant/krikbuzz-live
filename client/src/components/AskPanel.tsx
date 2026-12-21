import React, { useCallback, useState } from 'react';
import { Mic, MicOff, Send } from 'lucide-react';
import { api, ApiError } from '../api';
import { useVoiceInput } from '../hooks/useVoiceInput';

interface AskPanelProps {
  matchId: string;
}

interface QaTurn {
  id: number;
  question: string;
  answer: string;
  refused: boolean;
  source: string;
}

const QUICK_PROMPTS = [
  'Who is the top scorer?',
  'Who took the most wickets?',
  'How many sixes so far?',
  'What is the run rate?',
  "What's the weather at the stadium?",
];

export function AskPanel({ matchId }: AskPanelProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<QaTurn[]>([]);
  const [error, setError] = useState<string | null>(null);

  const submitQuestion = useCallback(
    async (rawQ: string) => {
      const q = rawQ.trim();
      if (!q || loading) return;
      setLoading(true);
      setError(null);
      try {
        const res = await api.askMatch(matchId, q);
        setTurns((prev) => [
          ...prev,
          { id: Date.now(), question: q, answer: res.answer, refused: res.refused, source: res.source },
        ]);
        setQuestion('');
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Unable to answer right now');
      } finally {
        setLoading(false);
      }
    },
    [matchId, loading]
  );

  const handleVoiceTranscript = useCallback(
    (transcript: string) => {
      setQuestion(transcript);
      void submitQuestion(transcript);
    },
    [submitQuestion]
  );

  const voice = useVoiceInput(handleVoiceTranscript);

  return (
    <section aria-label="Ask the match" className="card flex h-[480px] flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
        <h2 className="font-broadcast text-[18px] font-extrabold uppercase italic tracking-wide text-[var(--ink)]">Ask the Match</h2>
        <span className="font-mono text-[10px] text-[var(--ink-muted)]">Grounded in stored balls</span>
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar border-b border-[var(--border)] px-3 py-2 bg-[var(--bg-subtle)]">
        {QUICK_PROMPTS.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => void submitQuestion(chip)}
            disabled={loading}
            className="btn-ghost shrink-0 px-2.5 py-1 text-[11px] font-medium bg-[var(--bg-surface)]"
          >
            {chip}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3" aria-live="polite">
        {turns.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-[var(--ink-muted)] px-4">
            <p className="font-semibold text-[var(--ink)]">Query live match statistics</p>
            <p className="mt-1 max-w-[260px] leading-relaxed">
              Every number is checked against the ball database. Out-of-scope questions are refused automatically.
            </p>
          </div>
        ) : (
          turns.map((t) => (
            <div key={t.id} className="space-y-1.5 animate-enter">
              <p className="text-xs font-semibold text-[var(--ink)]">{t.question}</p>
              <div
                className="rounded-[8px] border px-3 py-2 text-xs leading-relaxed"
                style={
                  t.refused
                    ? { backgroundColor: 'var(--warn-soft)', borderColor: 'var(--warn)', color: 'var(--ink)' }
                    : { backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border)', color: 'var(--ink-secondary)' }
                }
              >
                <p className="mb-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  {t.refused ? 'Out of scope · Refused' : `Verified (${t.source === 'llm' ? 'LLM' : 'Match DB'})`}
                </p>
                <p>{t.answer}</p>
              </div>
            </div>
          ))
        )}
        {loading && <p className="text-xs text-[var(--ink-muted)]">Checking match records…</p>}
      </div>

      {(error || voice.voiceError) && (
        <div
          role="alert"
          className="mx-3 mb-2 rounded-[8px] border px-3 py-1.5 text-xs"
          style={{ backgroundColor: 'var(--live-soft)', borderColor: 'var(--live)', color: 'var(--live)' }}
        >
          {error ?? voice.voiceError}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion(question);
        }}
        className="border-t border-[var(--border)] p-3"
      >
        <div className="flex items-center gap-2">
          {voice.supported && (
            <button
              type="button"
              onClick={voice.toggle}
              aria-label={voice.listening ? 'Stop voice input' : 'Ask using voice'}
              className="btn-ghost inline-flex h-9 w-9 shrink-0 items-center justify-center"
              style={voice.listening ? { backgroundColor: 'var(--live)', color: '#ffffff', borderColor: 'var(--live)' } : undefined}
            >
              {voice.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}
          <input
            type="text"
            value={question}
            maxLength={300}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={voice.listening ? 'Listening…' : 'Ask about top scorer, wickets, run rate…'}
            aria-label="Ask the match question"
            className="input-field flex-1 px-3 py-2 text-xs sm:text-sm"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            aria-label="Submit question"
            className="btn-primary inline-flex h-9 w-9 shrink-0 items-center justify-center"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </section>
  );
}
