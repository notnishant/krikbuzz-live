import { Bell, BellOff, LogOut, Moon, Sun, User as UserIcon } from 'lucide-react';
import type { ConnectionState } from '../hooks/useMatchSocket';
import type { Theme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';

interface HeaderProps {
  connectionState: ConnectionState;
  lastSeq: number;
  theme: Theme;
  onToggleTheme: () => void;
  pushSupported: boolean;
  pushSubscribed: boolean;
  onTogglePush: () => void;
  onOpenAuth: () => void;
}

/**
 * Compact mobile-only header (on desktop, navigation & user controls live in Sidebar.tsx).
 */
export function Header({
  connectionState,
  lastSeq,
  theme,
  onToggleTheme,
  pushSupported,
  pushSubscribed,
  onTogglePush,
  onOpenAuth,
}: HeaderProps) {
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-30 flex h-13 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg-surface)] px-3 lg:hidden">
      <div className="flex items-center gap-2 min-w-0">
        <span
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] font-broadcast text-[17px] font-extrabold italic leading-none text-[#0e140a]"
          style={{ backgroundColor: 'var(--lime)' }}
        >
          K
        </span>
        <span className="whitespace-nowrap font-broadcast text-[20px] font-extrabold uppercase italic tracking-wide text-[var(--ink)]">
          Krikbuzz
        </span>
        <span
          className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase"
          style={{
            backgroundColor: connectionState === 'live' ? 'var(--live-soft)' : 'var(--bg-subtle)',
            color: connectionState === 'live' ? 'var(--live)' : 'var(--ink-muted)',
          }}
          role="status"
          title={`seq #${lastSeq}`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${connectionState === 'live' ? 'animate-live-dot' : ''}`}
            style={{ backgroundColor: connectionState === 'live' ? 'var(--live)' : 'var(--ink-muted)' }}
          />
          {connectionState === 'live' ? 'LIVE' : 'SYNC'}
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          className="btn-ghost inline-flex h-8 w-8 items-center justify-center"
        >
          {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
        </button>

        {pushSupported && (
          <button
            type="button"
            onClick={onTogglePush}
            aria-label={pushSubscribed ? 'Mute wicket alerts' : 'Enable wicket alerts'}
            className="btn-ghost inline-flex h-8 w-8 items-center justify-center"
          >
            {pushSubscribed ? <Bell className="h-3.5 w-3.5 text-[var(--good)]" /> : <BellOff className="h-3.5 w-3.5" />}
          </button>
        )}

        {user ? (
          <div className="flex items-center gap-1">
            <span className="btn-ghost inline-flex h-8 items-center gap-1 px-2 text-xs font-medium text-[var(--ink)]">
              <UserIcon className="h-3 w-3" />
              <span className="max-w-[68px] truncate">{user.name}</span>
            </span>
            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              className="btn-ghost inline-flex h-8 w-8 items-center justify-center"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button type="button" onClick={onOpenAuth} className="btn-primary px-3 py-1.5 text-xs">
            Sign in
          </button>
        )}
      </div>
    </header>
  );
}
