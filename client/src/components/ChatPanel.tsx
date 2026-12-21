import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Send, ShieldCheck } from 'lucide-react';
import type { ChatMessage } from '@krikbuzz/shared';
import { api, ApiError } from '../api';
import { useAuth } from '../hooks/useAuth';

interface ChatPanelProps {
  matchId: string;
  messages: ChatMessage[];
  onMessageSent: (msg: ChatMessage) => void;
  onRequireAuth: () => void;
}

const AVATAR_HEX = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#db2777', '#0891b2'];

function pickColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return AVATAR_HEX[Math.abs(h) % AVATAR_HEX.length]!;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase() || '?';
}

export function ChatPanel({ matchId, messages, onMessageSent, onRequireAuth }: ChatPanelProps) {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
      setError(err instanceof ApiError ? err.message : 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  return (
    <section aria-label="Live fan chat" className="card flex h-[480px] flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
        <h2 className="font-broadcast text-[18px] font-extrabold uppercase italic tracking-wide text-[var(--ink)]">Fan Chat</h2>
        <span className="font-mono text-[10px] text-[var(--ink-muted)]">Moderated · 5 msgs / 10s</span>
      </div>

      <div
        className="flex-1 space-y-3 overflow-y-auto px-4 py-3"
        role="log"
        aria-live="polite"
        aria-relevant="additions"
      >
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-[var(--ink-muted)]">
            No messages yet. Start the match thread!
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="flex items-start gap-2.5 animate-enter">
              <span
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold text-white"
                style={{ backgroundColor: pickColor(m.userId) }}
                aria-hidden="true"
              >
                {initials(m.userName)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1 text-xs font-semibold text-[var(--ink)]">
                    {m.userName}
                    {m.userRole === 'admin' && (
                      <ShieldCheck className="h-3 w-3 text-[var(--warn)]" aria-label="Admin" />
                    )}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                    {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="mt-0.5 break-words text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {m.text}
                </p>
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div
          role="alert"
          className="mx-3 mb-2 flex items-start gap-2 rounded-[8px] border px-3 py-2 text-xs"
          style={{ backgroundColor: 'var(--live-soft)', borderColor: 'var(--live)', color: 'var(--live)' }}
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="border-t border-[var(--border)] p-3">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={text}
            maxLength={280}
            onChange={(e) => setText(e.target.value)}
            placeholder={user ? 'Write a message…' : 'Sign in to join chat…'}
            aria-label="Chat message"
            className="input-field flex-1 px-3 py-2 text-xs sm:text-sm"
          />
          <button
            type="submit"
            disabled={sending || (Boolean(user) && !text.trim())}
            aria-label="Send message"
            className="btn-primary inline-flex h-9 w-9 shrink-0 items-center justify-center"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </section>
  );
}
