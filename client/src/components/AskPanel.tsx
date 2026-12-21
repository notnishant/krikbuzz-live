import React, { useCallback, useState } from 'react';
import { Mic, MicOff, Send, ShieldAlert, Sparkles } from 'lucide-react';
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
          {
            id: Date.now(),
            question: q,
            answer: res.answer,
            refused: res.refused,
            source: res.source,
          },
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitQuestion(question);
  };

  return (
    <section
      aria-label="Ask the match AI analyst"
      className="flex h-[500px] flex-col rounded-2xl border border-white/10 bg-[#0e1524] overflow-hidden"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-white">Ask the Match</h2>
        </div>
        <span className="font-mono text-[10px] text-emerald-300">Grounded · No Hallucinations</span>
      </div>

      {/* Quick prompt chips */}
      <div className="flex gap-1.5 overflow-x-auto border-b border-white/5 px-3 py-2">
        {QUICK_PROMPTS.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => void submitQuestion(chip)}
            disabled={loading}
            className="shrink-0 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-emerald-400/50 hover:bg-emerald-500/10 hover:text-emerald-200 disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Conversation */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3" aria-live="polite">
        {turns.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-400 px-3">
            <Sparkles className="mb-2 h-7 w-7 text-emerald-500/60" aria-hidden="true" />
            <p className="font-medium text-slate-200">Ask anything about live stats</p>
            <p className="mt-1 text-slate-500">
              Answers are verified strictly against stored balls — and refuse questions the data cannot answer.
            </p>
          </div>
        ) : (
          turns.map((t) => (
            <div key={t.id} className="space-y-1.5 animate-slide-in">
              <div className="ml-8 rounded-xl bg-white/10 px-3 py-2 text-xs text-white">
                {t.question}
              </div>
              <div
                className={`mr-6 rounded-xl border px-3 py-2.5 text-xs leading-relaxed ${
                  t.refused
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-100'
                    : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-50'
                }`}
              >
                <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider opacity-80">
                  {t.refused ? (
                    <>
                      <ShieldAlert className="h-3 w-3 text-amber-300" aria-hidden="true" />
                      Refused · Out of Data Scope
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                      Verified from Match DB ({t.source === 'llm' ? 'AI' : 'Stats Engine'})
                    </>
                  )}
                </div>
                <p>{t.answer}</p>
              </div>
            </div>
          ))
        )}
        {loading && (
          <div className="text-xs italic text-slate-400 animate-pulse">Checking stored match data…</div>
        )}
      </div>

      {(error || voice.voiceError) && (
        <div role="alert" className="mx-3 mb-2 rounded-lg border border-rose-500/30 bg-rose-500/15 px-3 py-1.5 text-xs text-rose-200">
          {error ?? voice.voiceError}
        </div>
      )}

      {/* Input bar + Bonus Voice mic */}
      <form onSubmit={handleSubmit} className="border-t border-white/10 p-3">
        <div className="flex items-center gap-2">
          {voice.supported && (
            <button
              type="button"
              onClick={voice.toggle}
              aria-label={voice.listening ? 'Stop voice input' : 'Ask using voice'}
              title={voice.listening ? 'Listening… click to stop' : 'Voice Ask the Match'}
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
                voice.listening
                  ? 'border-rose-400 bg-rose-500 text-white animate-pulse'
                  : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              {voice.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}
          <input
            type="text"
            value={question}
            maxLength={300}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={voice.listening ? 'Listening… speak your question' : 'Ask about top scorer, wickets, run rate…'}
            aria-label="Ask the match question"
            className="flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-400/60 focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            aria-label="Submit question"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </section>
  );
}
