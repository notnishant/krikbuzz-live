import {
  Activity,
  BarChart3,
  Bell,
  BellOff,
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
import { TeamCrest } from './TeamCrest';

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
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'commentary', label: 'Commentary', icon: Radio },
  { id: 'scorecard', label: 'Scorecard', icon: BarChart3 },
  { id: 'predictions', label: 'Predictions', icon: Target },
  { id: 'chat', label: 'Fan Chat', icon: MessageSquare },
  { id: 'ask', label: 'Ask Match', icon: Search },
];

/**
 * Dual-tone dark architectural sidebar (inspired by Nixtio #4 & SportX #5).
 * Stays sleek matte charcoal-forest even in Light Mode, anchoring the warm paper canvas!
 */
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
      className="sidebar-shell hidden lg:flex lg:w-[228px] lg:shrink-0 lg:flex-col lg:sticky lg:top-0 lg:h-screen border-r border-white/10"
    >
      {/* Broadcast Brand Wordmark */}
      <div className="flex items-center justify-between px-4 h-14 border-b border-white/10">
        <div className="flex items-center gap-2">
          <span
            className="inline-flex h-6 w-6 items-center justify-center rounded-[5px] font-broadcast text-[17px] font-extrabold italic leading-none text-[#0e140a]"
            style={{ backgroundColor: 'var(--lime)' }}
          >
            K
          </span>
          <span className="font-broadcast text-[21px] font-extrabold uppercase italic tracking-wide text-white leading-none">
            Krik<span style={{ color: 'var(--lime)' }}>buzz</span>
          </span>
        </div>
        <span
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider"
          style={{
            backgroundColor: connectionState === 'live' ? 'rgba(244,63,94,0.2)' : 'rgba(255,255,255,0.08)',
            color: connectionState === 'live' ? '#fda4af' : '#9ca3af',
          }}
          role="status"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${connectionState === 'live' ? 'bg-rose-500 animate-live-dot' : 'bg-zinc-500'}`}
          />
          {connectionState === 'live' ? 'LIVE' : 'SYNC'}
        </span>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <p className="px-2.5 mb-2 font-mono text-[9px] font-semibold uppercase tracking-widest text-zinc-500">
            Match Centre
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
                  className="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-[13px] font-semibold transition-colors"
                  style={{
                    backgroundColor: active ? '#c8f23a' : 'transparent',
                    color: active ? '#0e140a' : '#c6cdc8',
                  }}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Live Match Card with Crests */}
        <div>
          <p className="px-2.5 mb-2 font-mono text-[9px] font-semibold uppercase tracking-widest text-zinc-500">
            Now Playing
          </p>
          <div className="rounded-[8px] border border-white/10 bg-white/[0.04] p-3">
            <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-wider text-zinc-400">
              <span className="inline-flex items-center gap-1 font-bold text-[#c8f23a]">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-live-dot" />
                {match?.format ?? 'T10'} · G{scorecard?.gameId ?? 1}
              </span>
              <span>{viewers} live</span>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <TeamCrest code={match?.teamA.shortName ?? 'IND'} size={22} />
                <span className="font-broadcast text-[15px] font-bold uppercase tracking-wide text-white">
                  {match?.teamA.shortName ?? 'IND'}
                </span>
              </div>
              <span className="font-mono text-[10px] text-zinc-500">VS</span>
              <div className="flex items-center gap-1.5">
                <span className="font-broadcast text-[15px] font-bold uppercase tracking-wide text-white">
                  {match?.teamB.shortName ?? 'AUS'}
                </span>
                <TeamCrest code={match?.teamB.shortName ?? 'AUS'} size={22} />
              </div>
            </div>

            <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 font-mono text-[10px] tabular-nums">
              <span className="font-bold text-white">
                {scorecard ? `${scorecard.battingTeam.shortName} ${scorecard.runs}/${scorecard.wickets}` : '—'}
              </span>
              <span className="text-zinc-400">#{lastSeq}</span>
            </div>
          </div>
        </div>

        {/* Display & Alert Toggles */}
        <div>
          <p className="px-2.5 mb-2 font-mono text-[9px] font-semibold uppercase tracking-widest text-zinc-500">
            Controls
          </p>
          <div className="space-y-1">
            <button
              type="button"
              onClick={onToggleTheme}
              className="flex w-full items-center justify-between rounded-[7px] px-2.5 py-2 text-[12px] font-medium text-zinc-300 hover:bg-white/[0.06] hover:text-white"
            >
              <span className="inline-flex items-center gap-2.5">
                {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5 text-[#c8f23a]" />}
                Canvas Theme
              </span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-white">
                {theme}
              </span>
            </button>

            {pushSupported && (
              <button
                type="button"
                onClick={onTogglePush}
                className="flex w-full items-center justify-between rounded-[7px] px-2.5 py-2 text-[12px] font-medium text-zinc-300 hover:bg-white/[0.06] hover:text-white"
              >
                <span className="inline-flex items-center gap-2.5">
                  {pushSubscribed ? <Bell className="h-3.5 w-3.5 text-[#c8f23a]" /> : <BellOff className="h-3.5 w-3.5" />}
                  Wicket Alerts
                </span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-white">
                  {pushSubscribed ? 'ON' : 'OFF'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* User Footer */}
      <div className="border-t border-white/10 p-3">
        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-[7px] border border-white/10 bg-white/[0.05] px-2.5 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[#0e140a]"
                style={{ backgroundColor: user.role === 'admin' ? '#fbbf24' : '#c8f23a' }}
              >
                {user.role === 'admin' ? <ShieldCheck className="h-3.5 w-3.5" /> : <UserIcon className="h-3.5 w-3.5" />}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white">{user.name}</p>
                <p className="font-mono text-[9px] uppercase tracking-wider text-zinc-400">{user.role}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-rose-400"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button type="button" onClick={onOpenAuth} className="btn-primary w-full py-2 text-xs uppercase tracking-wide">
            Sign in / Join
          </button>
        )}
      </div>
    </aside>
  );
}
