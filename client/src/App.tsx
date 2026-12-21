import { useState } from 'react';
import { MessageSquare, Radio, RefreshCw, Sparkles, Target } from 'lucide-react';
import { AdminControls } from './components/AdminControls';
import { AskPanel } from './components/AskPanel';
import { AuthModal } from './components/AuthModal';
import { BallFeed } from './components/BallFeed';
import { ChatPanel } from './components/ChatPanel';
import { Header } from './components/Header';
import { PredictionsPanel } from './components/PredictionsPanel';
import { Scoreboard } from './components/Scoreboard';
import { useMatchSocket } from './hooks/useMatchSocket';
import { usePushNotifications } from './hooks/usePush';

type PanelTab = 'predict' | 'chat' | 'ask';
type MobileTab = 'feed' | PanelTab;

export function App() {
  const matchId = 'demo';
  const live = useMatchSocket(matchId);
  const push = usePushNotifications(matchId);

  const [desktopTab, setDesktopTab] = useState<PanelTab>('predict');
  const [mobileTab, setMobileTab] = useState<MobileTab>('feed');
  const [authOpen, setAuthOpen] = useState(false);

  return (
    <div className="min-h-screen pb-20 lg:pb-8">
      <Header
        connectionState={live.connectionState}
        lastSeq={live.lastSeq}
        viewers={live.viewers}
        instanceId={live.instanceId}
        isOfflineSnapshot={live.isOfflineSnapshot}
        pushSupported={push.supported}
        pushSubscribed={push.subscribed}
        pushBusy={push.busy}
        pushMessage={push.message}
        onTogglePush={() => void push.toggle()}
        onOpenAuth={() => setAuthOpen(true)}
      />

      <main className="mx-auto max-w-7xl px-3 pt-4 sm:px-6">
        {live.loading ? (
          <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading live match">
            <div className="h-52 rounded-2xl border border-white/10 bg-white/5" />
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="h-96 rounded-2xl border border-white/10 bg-white/5 lg:col-span-7" />
              <div className="h-96 rounded-2xl border border-white/10 bg-white/5 lg:col-span-5" />
            </div>
          </div>
        ) : live.error && !live.scorecard ? (
          <div
            role="alert"
            className="mx-auto mt-12 max-w-md rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center"
          >
            <h1 className="font-display text-lg font-bold text-white">Couldn&apos;t load match</h1>
            <p className="mt-2 text-sm text-rose-200">{live.error}</p>
            <button
              type="button"
              onClick={() => void live.refreshMatch()}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : live.match && live.scorecard ? (
          <div className="space-y-4">
            {/* Hero Scoreboard */}
            <Scoreboard
              match={live.match}
              scorecard={live.scorecard}
              replayBanner={live.replayBanner}
              isOfflineSnapshot={live.isOfflineSnapshot}
              flash={live.flash}
            />

            {/* Admin-only simulation controls */}
            <AdminControls matchId={matchId} />

            {/* Desktop 2-column broadcast layout */}
            <div className="hidden gap-4 lg:grid lg:grid-cols-12">
              <div className="lg:col-span-7">
                <BallFeed balls={live.balls} summaries={live.summaries} />
              </div>

              <div className="space-y-3 lg:col-span-5">
                <div
                  role="tablist"
                  aria-label="Match centre panels"
                  className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-[#0d1422] p-1"
                >
                  {(
                    [
                      { id: 'predict', label: 'Predict', icon: Target },
                      { id: 'chat', label: 'Fan Chat', icon: MessageSquare },
                      { id: 'ask', label: 'Ask AI', icon: Sparkles },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = desktopTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        role="tab"
                        aria-selected={active}
                        type="button"
                        onClick={() => setDesktopTab(tab.id)}
                        className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                          active
                            ? 'bg-emerald-500 text-slate-950 shadow'
                            : 'text-slate-400 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {desktopTab === 'predict' && (
                  <PredictionsPanel
                    matchId={matchId}
                    scorecard={live.scorecard}
                    leaderboard={live.leaderboard}
                    lastScoredVersion={live.lastScoredVersion}
                    onRequireAuth={() => setAuthOpen(true)}
                    onLeaderboardRefresh={() => void live.refreshLeaderboard()}
                  />
                )}
                {desktopTab === 'chat' && (
                  <ChatPanel
                    matchId={matchId}
                    messages={live.chatMessages}
                    onMessageSent={live.appendChatOptimistic}
                    onRequireAuth={() => setAuthOpen(true)}
                  />
                )}
                {desktopTab === 'ask' && <AskPanel matchId={matchId} />}
              </div>
            </div>

            {/* Mobile single-column active tab */}
            <div className="lg:hidden">
              {mobileTab === 'feed' && <BallFeed balls={live.balls} summaries={live.summaries} />}
              {mobileTab === 'predict' && (
                <PredictionsPanel
                  matchId={matchId}
                  scorecard={live.scorecard}
                  leaderboard={live.leaderboard}
                  lastScoredVersion={live.lastScoredVersion}
                  onRequireAuth={() => setAuthOpen(true)}
                  onLeaderboardRefresh={() => void live.refreshLeaderboard()}
                />
              )}
              {mobileTab === 'chat' && (
                <ChatPanel
                  matchId={matchId}
                  messages={live.chatMessages}
                  onMessageSent={live.appendChatOptimistic}
                  onRequireAuth={() => setAuthOpen(true)}
                />
              )}
              {mobileTab === 'ask' && <AskPanel matchId={matchId} />}
            </div>
          </div>
        ) : null}
      </main>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#070b12]/95 backdrop-blur-xl lg:hidden"
      >
        <div className="grid grid-cols-4">
          {(
            [
              { id: 'feed', label: 'Live', icon: Radio },
              { id: 'predict', label: 'Predict', icon: Target },
              { id: 'chat', label: 'Chat', icon: MessageSquare },
              { id: 'ask', label: 'Ask AI', icon: Sparkles },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = mobileTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setMobileTab(item.id)}
                className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition ${
                  active ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
}
