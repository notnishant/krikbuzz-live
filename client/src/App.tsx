import { useState } from 'react';
import {
  Activity,
  BarChart3,
  MessageSquare,
  Radio,
  RefreshCw,
  Search,
  Target,
} from 'lucide-react';
import { AdminControls } from './components/AdminControls';
import { AskPanel } from './components/AskPanel';
import { AuthModal } from './components/AuthModal';
import { BallFeed } from './components/BallFeed';
import { ChatPanel } from './components/ChatPanel';
import { CricketPitchMap } from './components/CricketPitchMap';
import { Header } from './components/Header';
import { PredictionsPanel } from './components/PredictionsPanel';
import { Scoreboard } from './components/Scoreboard';
import { CreaseCard, MomentumCard, ScorecardPanel, TopStatsCard } from './components/ScorecardPanel';
import { Sidebar, type MatchTab } from './components/Sidebar';
import { useMatchSocket } from './hooks/useMatchSocket';
import { usePushNotifications } from './hooks/usePush';
import { useTheme } from './hooks/useTheme';

export function App() {
  const matchId = 'demo';
  const live = useMatchSocket(matchId);
  const push = usePushNotifications(matchId);
  const { theme, toggleTheme } = useTheme();

  const [activeTab, setActiveTab] = useState<MatchTab>('overview');
  const [authOpen, setAuthOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-[var(--bg-app)] text-[var(--ink)]">
      {/* Persistent Desktop Left Sidebar (Detail Match #6 inspired) */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        match={live.match}
        scorecard={live.scorecard}
        connectionState={live.connectionState}
        viewers={live.viewers}
        lastSeq={live.lastSeq}
        theme={theme}
        onToggleTheme={toggleTheme}
        pushSupported={push.supported}
        pushSubscribed={push.subscribed}
        onTogglePush={() => void push.toggle()}
        onOpenAuth={() => setAuthOpen(true)}
      />

      {/* Right Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col pb-16 lg:pb-8">
        {/* Mobile Header */}
        <Header
          connectionState={live.connectionState}
          lastSeq={live.lastSeq}
          theme={theme}
          onToggleTheme={toggleTheme}
          pushSupported={push.supported}
          pushSubscribed={push.subscribed}
          onTogglePush={() => void push.toggle()}
          onOpenAuth={() => setAuthOpen(true)}
        />

        {/* Jet-Black Live Score Ticker Strip (SportX #5 inspired) */}
        {live.match && live.scorecard && (
          <div
            className="flex items-center gap-3 overflow-x-auto no-scrollbar px-4 py-2 text-[11px] font-mono border-b border-[var(--border)]"
            style={{ backgroundColor: 'var(--bg-ticker)', color: '#e5e7eb' }}
          >
            <span className="inline-flex shrink-0 items-center gap-1.5 font-bold uppercase tracking-wider" style={{ color: 'var(--lime)' }}>
              <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-live-dot" />
              Live
            </span>
            <span className="shrink-0 font-semibold text-white">{live.match.title}</span>
            <span className="h-3 w-px shrink-0 bg-white/20" aria-hidden="true" />
            <span className="shrink-0 tabular-nums">
              <strong style={{ color: 'var(--lime)' }}>{live.scorecard.battingTeam.shortName}</strong>{' '}
              <strong className="text-white">{live.scorecard.runs}/{live.scorecard.wickets}</strong>{' '}
              <span className="text-slate-400">({live.scorecard.overs})</span>
            </span>
            <span className="shrink-0 text-slate-400 tabular-nums">
              CRR <strong className="text-white">{live.scorecard.runRate.toFixed(2)}</strong>
            </span>
            {live.scorecard.target !== null && (
              <span className="shrink-0 text-amber-300 tabular-nums">
                TGT {live.scorecard.target}
              </span>
            )}
            <span className="ml-auto hidden shrink-0 items-center gap-1 sm:flex">
              {live.balls.slice(-6).map((b) => (
                <span
                  key={b.seq}
                  className="inline-flex h-5 min-w-5 items-center justify-center rounded px-1 text-[10px] font-bold"
                  style={{
                    backgroundColor: b.isWicket
                      ? '#dc2626'
                      : b.runsOffBat === 6
                        ? '#3d68f5'
                        : b.runsOffBat === 4
                          ? '#d97706'
                          : 'rgba(255,255,255,0.12)',
                    color: '#ffffff',
                  }}
                >
                  {b.label}
                </span>
              ))}
            </span>
          </div>
        )}

        {push.message && (
          <div
            role="status"
            aria-live="polite"
            className="border-b border-[var(--border)] px-4 py-1.5 text-center text-xs font-medium"
            style={{ backgroundColor: 'var(--good-soft)', color: 'var(--good)' }}
          >
            {push.message}
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl px-3 pt-4 sm:px-6 space-y-4">
          {live.loading ? (
            <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading live match">
              <div className="card h-48" />
              <div className="grid gap-4 lg:grid-cols-12">
                <div className="card h-72 lg:col-span-7" />
                <div className="card h-72 lg:col-span-5" />
              </div>
            </div>
          ) : live.error && !live.scorecard ? (
            <div role="alert" className="card mx-auto mt-10 max-w-md p-6 text-center">
              <h1 className="text-base font-bold text-[var(--ink)]">Unable to load match</h1>
              <p className="mt-1.5 text-xs text-[var(--live)]">{live.error}</p>
              <button
                type="button"
                onClick={() => void live.refreshMatch()}
                className="btn-primary mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          ) : live.match && live.scorecard ? (
            <>
              <Scoreboard
                match={live.match}
                scorecard={live.scorecard}
                activeTab={activeTab}
                onSelectTab={setActiveTab}
                replayBanner={live.replayBanner}
                isOfflineSnapshot={live.isOfflineSnapshot}
                flash={live.flash}
              />

              <AdminControls matchId={matchId} />

              {/* OVERVIEW TAB — Editorial Broadcast Bento + Live Cricket Field Map */}
              {activeTab === 'overview' && (
                <div className="grid gap-4 lg:grid-cols-12">
                  <div className="space-y-4 lg:col-span-7">
                    <MomentumCard scorecard={live.scorecard} />
                    <BallFeed balls={live.balls} summaries={live.summaries} compact />
                  </div>
                  <div className="space-y-4 lg:col-span-5">
                    <CricketPitchMap
                      balls={live.balls}
                      battingCode={live.scorecard.battingTeam.shortName}
                    />
                    <TopStatsCard scorecard={live.scorecard} />
                    <CreaseCard scorecard={live.scorecard} />
                    <PredictionsPanel
                      matchId={matchId}
                      scorecard={live.scorecard}
                      leaderboard={live.leaderboard}
                      lastScoredVersion={live.lastScoredVersion}
                      onRequireAuth={() => setAuthOpen(true)}
                      onLeaderboardRefresh={() => void live.refreshLeaderboard()}
                    />
                  </div>
                </div>
              )}

              {activeTab === 'commentary' && (
                <div className="grid gap-4 lg:grid-cols-12">
                  <div className="lg:col-span-8">
                    <BallFeed balls={live.balls} summaries={live.summaries} />
                  </div>
                  <div className="space-y-4 lg:col-span-4">
                    <CreaseCard scorecard={live.scorecard} />
                    <TopStatsCard scorecard={live.scorecard} />
                  </div>
                </div>
              )}

              {activeTab === 'scorecard' && <ScorecardPanel scorecard={live.scorecard} />}

              {activeTab === 'predictions' && (
                <div className="grid gap-4 lg:grid-cols-12">
                  <div className="lg:col-span-7">
                    <PredictionsPanel
                      matchId={matchId}
                      scorecard={live.scorecard}
                      leaderboard={live.leaderboard}
                      lastScoredVersion={live.lastScoredVersion}
                      onRequireAuth={() => setAuthOpen(true)}
                      onLeaderboardRefresh={() => void live.refreshLeaderboard()}
                    />
                  </div>
                  <div className="space-y-4 lg:col-span-5">
                    <MomentumCard scorecard={live.scorecard} />
                    <TopStatsCard scorecard={live.scorecard} />
                  </div>
                </div>
              )}

              {activeTab === 'chat' && (
                <div className="grid gap-4 lg:grid-cols-12">
                  <div className="lg:col-span-8">
                    <ChatPanel
                      matchId={matchId}
                      messages={live.chatMessages}
                      onMessageSent={live.appendChatOptimistic}
                      onRequireAuth={() => setAuthOpen(true)}
                    />
                  </div>
                  <div className="space-y-4 lg:col-span-4">
                    <CreaseCard scorecard={live.scorecard} />
                    <TopStatsCard scorecard={live.scorecard} />
                  </div>
                </div>
              )}

              {activeTab === 'ask' && (
                <div className="grid gap-4 lg:grid-cols-12">
                  <div className="lg:col-span-8">
                    <AskPanel matchId={matchId} />
                  </div>
                  <div className="space-y-4 lg:col-span-4">
                    <TopStatsCard scorecard={live.scorecard} />
                    <CreaseCard scorecard={live.scorecard} />
                  </div>
                </div>
              )}
            </>
          ) : null}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--border)] bg-[var(--bg-surface)] lg:hidden"
      >
        {(
          [
            { id: 'overview', label: 'Live', icon: Activity },
            { id: 'commentary', label: 'Balls', icon: Radio },
            { id: 'scorecard', label: 'Stats', icon: BarChart3 },
            { id: 'predictions', label: 'Predict', icon: Target },
            { id: 'chat', label: 'Chat', icon: MessageSquare },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => setActiveTab(item.id)}
              className="flex flex-col items-center gap-0.5 py-2 text-[10px] font-medium"
              style={{ color: active ? 'var(--accent)' : 'var(--ink-muted)' }}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
        {/* Ask AI accessible via horizontal underline tab inside Hero Banner on mobile */}
      </nav>
      <span className="sr-only"><Search /></span>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
}
