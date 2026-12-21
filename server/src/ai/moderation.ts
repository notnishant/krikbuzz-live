import { checkAbuseDeterministic } from '@krikbuzz/shared';
import { generateText } from './llm.js';

export interface ModerationResult {
  allowed: boolean;
  reason: string | null;
  layer: 'clean' | 'deterministic' | 'llm';
}

/**
 * Two-layer chat moderation:
 * Layer 1: Synchronous deterministic filter (instant, zero cost, catches profanity/slurs/leetspeak).
 * Layer 2: LLM classifier for subtle harassment, threats, or toxic banter.
 */
export async function moderateChatMessage(text: string): Promise<ModerationResult> {
  const det = checkAbuseDeterministic(text);
  if (det.flagged) {
    return { allowed: false, reason: det.reason, layer: 'deterministic' };
  }

  const llmRaw = await generateText({
    system: [
      'You are a strict chat moderator for a family-friendly live cricket fan chat.',
      'Friendly team rivalry ("IND will crush AUS!", "What a six!") is ALLOWED.',
      'Abuse, insults, slurs, harassment, threats, hate speech, sexual content, or spam scams are BLOCKED.',
      'Respond ONLY with JSON: {"flagged": boolean, "reason": string}.',
    ].join(' '),
    user: `Message: ${JSON.stringify(text)}`,
    maxTokens: 60,
    temperature: 0,
    jsonMode: true,
  });

  if (!llmRaw) {
    return { allowed: true, reason: null, layer: 'clean' };
  }

  try {
    const parsed = JSON.parse(llmRaw) as { flagged?: boolean; reason?: string };
    if (parsed.flagged === true) {
      return {
        allowed: false,
        reason: parsed.reason?.trim() || 'Message blocked by AI moderation for abusive or toxic content.',
        layer: 'llm',
      };
    }
  } catch {
    // Malformed LLM output fails open only after deterministic check passed
  }
  return { allowed: true, reason: null, layer: 'clean' };
}
