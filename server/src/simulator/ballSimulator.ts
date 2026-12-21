import { DEMO_MATCH_ID } from '@krikbuzz/shared';
import { config } from '../config.js';
import type { MatchService } from '../services/matchService.js';

/**
 * Always-live ball simulator driving match `demo`.
 * Fires a delivery every ~2.6s (< 3s requirement), pauses briefly at innings
 * break and post-match result so fans can read the AI innings summary, then
 * loops forever with strictly monotonic `seq`.
 */
export class BallSimulator {
  private timer: NodeJS.Timeout | null = null;
  private stopped = false;

  constructor(private readonly matchService: MatchService) {}

  start(): void {
    if (!config.simulatorEnabled) {
      console.log('[simulator] Disabled via SIMULATOR_ENABLED=false');
      return;
    }
    this.stopped = false;
    console.log(
      `[simulator] Started for match "${DEMO_MATCH_ID}" (interval ${config.simulatorIntervalMs}ms)`
    );
    this.schedule(800);
  }

  private schedule(delayMs: number): void {
    if (this.stopped) return;
    this.timer = setTimeout(() => {
      void this.tick();
    }, delayMs);
  }

  private async tick(): Promise<void> {
    if (this.stopped) return;
    let nextDelay = config.simulatorIntervalMs;
    try {
      const { statusChanged } = await this.matchService.simulateNextBall(DEMO_MATCH_ID);
      if (statusChanged === 'innings_break') {
        nextDelay = config.inningsBreakDelayMs;
      } else if (statusChanged === 'completed') {
        nextDelay = config.matchResetDelayMs;
      }
    } catch (err) {
      console.error('[simulator] tick failed:', (err as Error).message);
      nextDelay = 3000;
    }
    this.schedule(nextDelay);
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
