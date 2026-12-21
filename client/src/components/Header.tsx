import { Bell, BellOff, LogOut, ShieldCheck, User as UserIcon, Wifi, WifiOff, RefreshCw } from 'lucide-react';
import type { ConnectionState } from '../hooks/useMatchSocket';
import { useAuth } from '../hooks/useAuth';

interface HeaderProps {
  connectionState: ConnectionState;
  lastSeq: number;
  viewers: number;
  instanceId: string | null;
  isOfflineSnapshot: boolean;
  pushSupported: boolean;
  pushSubscribed: boolean;
  pushBusy: boolean;
  pushMessage: string | null;
  onTogglePush: () => void;
  onOpenAuth: () => void;
}

export function Header({
  connectionState,
  lastSeq,
  viewers,
  instanceId,
  isOfflineSnapshot,
  pushSupported,
  pushSubscribed,
  pushBusy,
  pushMessage,
  onTogglePush,
  onOpenAuth,
}: HeaderProps) {
  const { user, logout } = useAuth();

  const statusMeta = {
    live: { label: 'LIVE', dot: 'bg-emerald-400 animate-live-ring', text: 'text-emerald-300', icon: Wifi },
    replaying: { label: 'SYNCING', dot: 'bg-amber-400 animate-pulse', text: 'text-amber-300', icon: RefreshCw },
    connecting: { label: 'CONNECTING', dot: 'bg-sky-400 animate-pulse', text: 'text-sky-300', icon: RefreshCw },
    offline: { label: 'OFFLINE', dot: 'bg-rose-500', text: 'text-rose-300', icon: WifiOff },
  }[connectionState];

  const StatusIcon = statusMeta.icon;

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070b12]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 shadow-lg shadow-emerald-950/50">
            <span className="font-display text-base sm:text-lg font-bold leading-none text-white">K</span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="whitespace-nowrap font-display text-sm font-bold tracking-tight text-white sm:text-lg">
                Krikbuzz <span className="text-emerald-400">Live</span>
              </span>
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border border-white/10 bg-white/5 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider sm:gap-1.5 sm:px-2 sm:text-[10px] ${statusMeta.text}`}
                role="status"
                aria-live="polite"
                title={instanceId ? `WS node: ${instanceId} · seq #${lastSeq}` : `seq #${lastSeq}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
                {statusMeta.label}
                <StatusIcon className="hidden h-3 w-3 sm:inline" aria-hidden="true" />
              </span>
            </div>
            <p className="hidden truncate text-[11px] text-slate-400 sm:block font-mono">
              {isOfflineSnapshot
                ? 'Showing cached offline scorecard'
                : `${viewers} watching · seq #${lastSeq}${instanceId ? ` · ${instanceId}` : ''}`}
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {pushSupported && (
            <button
              type="button"
              onClick={onTogglePush}
              disabled={pushBusy}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                pushSubscribed
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
              aria-label={pushSubscribed ? 'Mute wicket push alerts' : 'Enable wicket push alerts'}
              title={pushSubscribed ? 'Wicket push alerts active' : 'Get push notifications for wickets'}
            >
              {pushSubscribed ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
              <span className="hidden md:inline">{pushSubscribed ? 'Wicket Alerts On' : 'Alerts'}</span>
            </button>
          )}

          {user ? (
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-xs sm:px-2.5">
                {user.role === 'admin' ? (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                ) : (
                  <UserIcon className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                )}
                <span className="max-w-[70px] truncate font-medium text-slate-100 sm:max-w-[140px]">
                  {user.name}
                </span>
                {user.role === 'admin' && (
                  <span className="hidden rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold uppercase text-amber-300 sm:inline">
                    Admin
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={logout}
                className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 transition hover:bg-rose-500/15 hover:text-rose-300"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
            >
              Sign in
            </button>
          )}
        </div>
      </div>

      {pushMessage && (
        <div
          className="border-t border-emerald-500/20 bg-emerald-500/10 px-4 py-1 text-center text-xs text-emerald-200"
          role="status"
          aria-live="polite"
        >
          {pushMessage}
        </div>
      )}
    </header>
  );
}
