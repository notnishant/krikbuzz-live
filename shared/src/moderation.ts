/**
 * Fast, deterministic Layer-1 abuse/profanity filter.
 * Runs synchronously before the optional Layer-2 LLM moderator so obvious
 * abuse is blocked instantaneously even without an LLM key or during API outages.
 */
const BLOCKED_TERMS = [
  /\bf+u+c+k+\w*/i,
  /\bs+h+i+t+\w*/i,
  /\bb+i+t+c+h+\w*/i,
  /\ba+s+s+h+o+l+e+\w*/i,
  /\bb+a+s+t+a+r+d+\w*/i,
  /\bc+u+n+t+\w*/i,
  /\bd+i+c+k+h+e+a+d+\w*/i,
  /\bm+o+t+h+e+r+f+u+c+k+\w*/i,
  /\bs+l+u+t+\w*/i,
  /\bw+h+o+r+e+\w*/i,
  /\bn+i+g+g+(?:e+r|a)+\w*/i,
  /\bf+a+g+g+o+t+\w*/i,
  /\bretard\w*/i,
  /\bidiot\b/i,
  /\bmoron\b/i,
  /\bstupid\s+(?:fan|idiot|loser|people|indian|aussie)/i,
  /\bkill\s+yourself\b/i,
  /\bkys\b/i,
  /\bgo\s+die\b/i,
  /\bi\s+will\s+kill\s+you\b/i,
  /\bchutiya\w*/i,
  /\bmadarchod\w*/i,
  /\bbhenchod\w*/i,
  /\bharami\w*/i,
  /\bgaandu\w*/i,
  /\brent\s*boy\b/i,
];

function normalizeForModeration(input: string): string {
  return input
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's')
    .replace(/[*_.!,-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function checkAbuseDeterministic(text: string): { flagged: boolean; reason: string | null } {
  const normalized = normalizeForModeration(text);
  const compact = normalized.replace(/\s+/g, '');

  for (const pattern of BLOCKED_TERMS) {
    if (pattern.test(text) || pattern.test(normalized) || pattern.test(compact)) {
      return {
        flagged: true,
        reason: 'Message violates community guidelines (abusive or harassing language detected).',
      };
    }
  }
  return { flagged: false, reason: null };
}
