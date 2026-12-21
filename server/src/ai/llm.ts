import { config } from '../config.js';

export type LlmProviderName = 'gemini' | 'groq' | 'openrouter' | 'none';

export interface LlmRequest {
  system: string;
  user: string;
  maxTokens?: number;
  temperature?: number;
  jsonMode?: boolean;
}

export function getActiveLlmProvider(): LlmProviderName {
  if (config.ai.geminiApiKey) return 'gemini';
  if (config.ai.groqApiKey) return 'groq';
  if (config.ai.openRouterApiKey) return 'openrouter';
  return 'none';
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Provider-agnostic LLM caller supporting Gemini, Groq, and OpenRouter free tiers.
 * Returns null when no key is configured, rate-limited, or timed out — callers
 * ALWAYS supply a deterministic grounded fallback so live UX never stalls.
 */
export async function generateText(req: LlmRequest): Promise<string | null> {
  const provider = getActiveLlmProvider();
  if (provider === 'none') return null;

  try {
    if (provider === 'gemini') {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${config.ai.geminiModel}:generateContent?key=${config.ai.geminiApiKey}`;
      const res = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: req.system }] },
            contents: [{ role: 'user', parts: [{ text: req.user }] }],
            generationConfig: {
              temperature: req.temperature ?? 0.2,
              maxOutputTokens: req.maxTokens ?? 180,
              ...(req.jsonMode ? { responseMimeType: 'application/json' } : {}),
            },
          }),
        },
        config.ai.timeoutMs
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
    }

    const isGroq = provider === 'groq';
    const endpoint = isGroq
      ? 'https://api.groq.com/openai/v1/chat/completions'
      : 'https://openrouter.ai/api/v1/chat/completions';
    const apiKey = isGroq ? config.ai.groqApiKey : config.ai.openRouterApiKey;
    const model = isGroq ? config.ai.groqModel : config.ai.openRouterModel;

    const res = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: req.system },
            { role: 'user', content: req.user },
          ],
          temperature: req.temperature ?? 0.2,
          max_tokens: req.maxTokens ?? 180,
          ...(req.jsonMode ? { response_format: { type: 'json_object' } } : {}),
        }),
      },
      config.ai.timeoutMs
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}
