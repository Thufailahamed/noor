/**
 * When NOOR may ask, unprompted, whether someone wants Premium. Asking too often is the fastest way to lose a
 * reader, so the soft prompt waits until NOOR has been used for a while, then appears at most every few days and
 * stops for good after a handful of times. Prompts the person asks for (tapping "Remove ads", running out of AI
 * Study explanations) are not limited by this.
 */
export const PROMPT_POLICY = {
  /** Launches before the first soft prompt. */
  minSessions: 3,
  /** Time since the first launch before the first soft prompt. */
  graceMs: 24 * 60 * 60 * 1000,
  /** Time between soft prompts. */
  gapMs: 4 * 24 * 60 * 60 * 1000,
  /** Soft prompts ever shown on this device. */
  maxAuto: 6,
} as const;

export interface PromptHistory {
  sessions: number;
  firstOpenAt: number | null;
  lastAutoAt: number;
  autoCount: number;
}

export function shouldAutoPrompt(h: PromptHistory, now: number): boolean {
  return (
    h.sessions >= PROMPT_POLICY.minSessions &&
    h.firstOpenAt !== null &&
    now - h.firstOpenAt >= PROMPT_POLICY.graceMs &&
    now - h.lastAutoAt >= PROMPT_POLICY.gapMs &&
    h.autoCount < PROMPT_POLICY.maxAuto
  );
}

/** Whole-percent saving of a yearly price against twelve monthly payments, or null when there is none. */
export function yearlySaving(monthly: number, yearly: number): number | null {
  if (!(monthly > 0) || !(yearly > 0)) return null;
  const saving = Math.round((1 - yearly / (monthly * 12)) * 100);
  return saving > 0 ? saving : null;
}
