import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ApiError } from '../api';
import { useAuth } from '../hooks/useAuth';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export function AuthModal({ open, onClose }: AuthModalProps) {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') await login(email, password);
      else await signup(name, email, password);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div className="card w-full max-w-sm p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 id="auth-modal-title" className="text-base font-bold text-[var(--ink)]">
            {mode === 'login' ? 'Sign in' : 'Create account'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-0.5 text-xs font-medium">
          {(['login', 'signup'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError(null);
              }}
              className="rounded-[6px] py-1.5 transition-colors"
              style={{
                backgroundColor: mode === m ? 'var(--bg-surface)' : 'transparent',
                color: mode === m ? 'var(--ink)' : 'var(--ink-muted)',
                fontWeight: mode === m ? 600 : 500,
              }}
            >
              {m === 'login' ? 'Sign in' : 'Sign up'}
            </button>
          ))}
        </div>

        <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-3">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your display name"
                className="input-field w-full px-3 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="input-field w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'signup' ? 6 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'signup' ? 'At least 6 characters' : 'Password'}
              className="input-field w-full px-3 py-2 text-sm"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-[8px] border px-3 py-2 text-xs"
              style={{ backgroundColor: 'var(--live-soft)', borderColor: 'var(--live)', color: 'var(--live)' }}
            >
              {error}
            </p>
          )}

          <button type="submit" disabled={busy} className="btn-primary w-full py-2 text-sm">
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create fan account'}
          </button>
        </form>

        <p className="mt-3 text-center text-[11px] text-[var(--ink-muted)]">
          Self-registered accounts receive the <span className="font-mono">fan</span> role.
        </p>
      </div>
    </div>
  );
}
