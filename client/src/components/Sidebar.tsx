import {
  Activity,
  BarChart3,
  Bell,
  BellOff,
  ListOrdered,
  LogOut,
  MessageSquare,
  Moon,
  Radio,
  Search,
  ShieldCheck,
  Sun,
  Target,
  User as UserIcon,
} from 'lucide-react';
import type { Match, Scorecard } from '@krikbuzz/shared';
import type { ConnectionState } from '../hooks/useMatchSocket';
import type { Theme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';

export type MatchTab = 'overview' | 'commentary' | 'scorecard' | 'predictions' | 'chat' | 'ask';

interface SidebarProps {
  activeTab: MatchTab;
  onSelectTab: (tab: MatchTab) => void;
  match: Match | null;
  scorecard: Scorecard | null;
  connectionState: ConnectionState;
  viewers: number;
  lastSeq: number;
  theme: Theme;
  onToggleTheme: () => void;
  pushSupported: boolean;
  pushSubscribed: boolean;
  onTogglePush: () => void;
  onOpenAuth: () => void;
}

const NAV_ITEMS: Array<{ id: MatchTab; label: string; icon: typeof Activity }> = [
  { id: 'overview', label: 'Match Overview', icon: Activity },
  { id: 'commentary', label: 'Commentary', icon: Radio },
  { id: 'scorecard', label: 'Scorecard', icon: BarChart3 },
  { id: 'predictions', label: 'Predictions', icon: Target },
  { id: 'chat', label: 'Fan Chat', icon: MessageSquare },
  { id: 'ask', label: 'Ask Match', icon: Search },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  match,
  scorecard,
  connectionState,
  viewers,
  lastSeq,
  theme,
  onToggleTheme,
  pushSupported,
  pushSubscribed,
  onTogglePush,
  onOpenAuth,
}: SidebarProps) {
  const { user, logout } = useAuth();

  return (
    <aside
      aria-label="Primary navigation"
      className="hidden lg:flex lg:w-[232px] lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen border-r border-[var(--border)] bg-[var(--bg-sidebar)]"
    >
      {/* Brand mark */}
      <div className="flex items-center justify-between px-4 h-14 border-b border-[var(--border)]">
        <div className="flex items-center gap-2.5">
          <span
            className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] text-xs font-extrabold text-white"
            style={{ backgroundColor: 'var(--accent)' }}
          >
            K
          </span>
          <span className="text-[15px] font-bold tracking-tight text-[var(--ink)]">
            Krikbuzz
          </span>
        </div>
        <span
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider"
          style={{
            backgroundColor: connectionState === 'live' ? 'var(--live-soft)' : 'var(--bg-subtle)',
            color: connectionState === 'live' ? 'var(--live)' : 'var(--ink-muted)',
          }}
          role="status"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${connectionState === 'live' ? 'animate-live-dot' : ''}`}
            style={{
              backgroundColor: connectionState === 'live' ? 'var(--live)' : 'var(--ink-muted)',
            }}
          />
          {connectionState === 'live' ? 'LIVE' : connectionState === 'replaying' ? 'SYNC' : 'OFF'}
        </span>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <p className="px-2.5 mb-2 text-[10px] font-semibold uppercase tracking-widest text-[var(--ink-muted)]">
            Navigation
          </p>
          <nav className="space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] font-medium transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent-ink)' : 'var(--ink-secondary)',
                  }}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Live Matches List (Detail Match #6 inspired) */}
        <div>
          <p className="px-2.5 mb-2 text-[10px] font-semibold uppercase tracking-widest text-[var(--ink-muted)]">
            Live Matches
          </p>
          <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] p-2.5">
            <div className="flex items-center justify-between text-[10px] font-mono text-[var(--ink-muted)]">
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--live)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--live)] animate-live-dot" />
                {match?.format ?? 'T10'} · G{scorecard?.gameId ?? 1}
              </span>
              <span>{viewers} online</span>
            </div>
            <p className="mt-1.5 text-xs font-semibold text-[var(--ink)]">
              {match ? `${match.teamA.shortName} vs ${match.teamB.shortName}` : 'IND vs AUS'}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
              {scorecard
                ? `${scorecard.battingTeam.shortName} ${scorecard.runs}/${scorecard.wickets} (${scorecard.overs})`
                : 'Loading…'}
            </p>
            <p className="mt-1 font-mono text-[10px] text-[var(--ink-muted)]">
              seq #{lastSeq}
            </p>
          </div>
        </div>

        {/* Quick Controls */}
        <div>
          <p className="px-2.5 mb-2 text-[10px] font-semibold uppercase tracking-widest text-[var(--ink-muted)]">
            Preferences
          </p>
          <div className="space-y-1">
            <button
              type="button"
              onClick={onToggleTheme}
              className="flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 text-[13px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink)]"
            >
              <span className="inline-flex items-center gap-2.5">
                {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
              </span>
              <span className="font-mono text-[10px] text-[var(--ink-muted)] uppercase">
                {theme}
              </span>
            </button>
            {pushSupported && (
              <button
                type="button"
                onClick={onTogglePush}
                className="flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 text-[13px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink)]"
              >
                <span className="inline-flex items-center gap-2.5">
                  {pushSubscribed ? <Bell className="h-4 w-4 text-[var(--good)]" /> : <BellOff className="h-4 w-4" />}
                  Wicket Alerts
                </span>
                <span className="font-mono text-[10px] text-[var(--ink-muted)] uppercase">
                  {pushSubscribed ? 'ON' : 'OFF'}
                </span>
              </button>
            )}
            <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] text-[var(--ink-muted)]">
              <span className="inline-flex items-center gap-2">
                <ListOrdered className="h-3.5 w-3.5" />
                Replay Ready
              </span>
              <span className="font-mono text-[10px]">WS</span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer User Card */}
      <div className="border-t border-[var(--border)] p-3">
        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                style={{ backgroundColor: user.role === 'admin' ? '#b45309' : 'var(--accent)' }}
              >
                {user.role === 'admin' ? <ShieldCheck className="h-3.5 w-3.5" /> : <UserIcon className="h-3.5 w-3.5" />}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--ink)]">{user.name}</p>
                <p className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">{user.role}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              className="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--live)]"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="btn-primary w-full py-2 text-xs"
          >
            Sign in / Join
          </button>
        )}
      </div>
    </aside>
  );
}
