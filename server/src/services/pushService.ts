import webPush from 'web-push';
import type { Ball, Match } from '@krikbuzz/shared';
import { config } from '../config.js';
import type { MatchRepository } from '../db/types.js';

/**
 * Bonus: Web Push notification service for wicket alerts.
 * Generates an ephemeral VAPID pair if env keys aren't set, OR uses configured keys
 * for persistence across restarts (recommended in production).
 */
export class PushService {
  private readonly publicKey: string;
  private readonly enabled: boolean;

  constructor(private readonly repo: MatchRepository) {
    if (config.push.publicKey && config.push.privateKey) {
      webPush.setVapidDetails(config.push.subject, config.push.publicKey, config.push.privateKey);
      this.publicKey = config.push.publicKey;
      this.enabled = true;
    } else {
      const keys = webPush.generateVAPIDKeys();
      webPush.setVapidDetails(config.push.subject, keys.publicKey, keys.privateKey);
      this.publicKey = keys.publicKey;
      this.enabled = true;
      console.log('[push] Generated ephemeral VAPID keys (set VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY to persist across restarts).');
    }
  }

  getPublicKey(): string {
    return this.publicKey;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  async notifyWicket(match: Match, ball: Ball): Promise<void> {
    if (!this.enabled || !ball.isWicket) return;
    const subs = await this.repo.listPushSubscriptions(match.id);
    if (subs.length === 0) return;

    const payload = JSON.stringify({
      title: `WICKET! ${match.title}`,
      body: `${ball.dismissedBatter ?? ball.batter} (${ball.wicketType ?? 'out'}) b ${ball.bowler} — ${ball.scoreAfter} (${ball.oversAfter})`,
      tag: `wicket-${match.id}-${ball.seq}`,
      url: `/?matchId=${encodeURIComponent(match.id)}`,
      seq: ball.seq,
    });

    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await webPush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload,
            { TTL: 120 }
          );
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) {
            await this.repo.deletePushSubscription(sub.endpoint);
          }
        }
      })
    );
  }
}
