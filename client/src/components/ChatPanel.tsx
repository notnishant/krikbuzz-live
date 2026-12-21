import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, MessageSquare, Send, ShieldCheck } from 'lucide-react';
import type { ChatMessage } from '@krikbuzz/shared';
import { api, ApiError } from '../api';
import { useAuth } from '../hooks/useAuth';

interface ChatPanelProps {
  matchId: string;
  messages: ChatMessage[];
  onMessageSent: (msg: ChatMessage) => void;
  onRequireAuth: () => void;
}

export function ChatPanel({ matchId, messages, onMessageSent, onRequireAuth }: ChatPanelProps) {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<{ kind: 'mod' | 'rate' | 'err'; text: string } | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await api.sendChat(matchId, trimmed);
      onMessageSent(res.message);
      setText('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 422) {
          setError({ kind: 'mod', text: err.message });
        } else if (err.status === 429) {
          setError({ kind: 'rate', text: err.message });
        } else {
          setError({ kind: 'err', text: err.message });
        }
      } else {
        setError({ kind: 'err', text: 'Failed to send message' });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-label="Live fan chat"
      className="flex h-[500px] flex-col rounded-2xl border border-white/10 bg-[#0e1524] overflow-hidden"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-sky-400" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-white">Fan Chat</h2>
        </div>
        <span className="font-mono text-[10px] text-slate-400">AI-moderated · 5 msgs / 10s</span>
      </div>

      {/* Scrollable chat feed */}
      <div
        className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-400">
            <p className="font-medium text-slate-300">No messages yet</p>
            <p className="mt-1 text-slate-500">Cheer your team and keep banter respectful!</p>
          </div>
        ) : (
          messages.map((m) => {
            const isMine = user?.id === m.userId;
            return (
              <div
                key={m.id}
                className={`rounded-xl px-3 py-2 text-xs ${
                  isMine
                    ? 'ml-6 border border-emerald-500/25 bg-emerald-500/10'
                    : 'mr-6 border border-white/5 bg-white/[0.04]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 font-semibold text-slate-200">
                    {m.userName}
                    {m.userRole === 'admin' && (
                      <ShieldCheck className="h-3 w-3 text-amber-400" aria-label="Admin" />
                    )}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="mt-1 break-words leading-relaxed text-slate-100">{m.text}</p>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Error banner for 422 Moderation or 429 Rate Limit */}
      {error && (
        <div
          role="alert"
          className={`mx-3 mb-2 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
            error.kind === 'mod'
              ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
              : 'border-amber-500/40 bg-amber-500/15 text-amber-200'
          }`}
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error.text}</span>
        </div>
      )}

      {/* Composer */}
      <form onSubmit={(e) => void handleSubmit(e)} className="border-t border-white/10 p-3">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={text}
            maxLength={280}
            onChange={(e) => setText(e.target.value)}
            placeholder={user ? 'Say something about the match…' : 'Sign in to join fan chat…'}
            aria-label="Chat message"
            className="flex-1 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-400/60 focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            disabled={sending || (Boolean(user) && !text.trim())}
            aria-label="Send message"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </section>
  );
}
