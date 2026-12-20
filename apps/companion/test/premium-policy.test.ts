import { describe, expect, it } from 'vitest';
import { PROMPT_POLICY, shouldAutoPrompt, yearlySaving, type PromptHistory } from '../src/premium-policy';

const D = 24 * 60 * 60 * 1000;
const seasoned = (over: Partial<PromptHistory> = {}): PromptHistory => ({
  sessions: 5,
  firstOpenAt: 0,
  lastAutoAt: 0,
  autoCount: 0,
  ...over,
});

describe('soft Premium prompt', () => {
  it('waits for enough launches and the first day', () => {
    expect(shouldAutoPrompt(seasoned({ sessions: PROMPT_POLICY.minSessions - 1 }), 10 * D)).toBe(false);
    expect(shouldAutoPrompt(seasoned({ firstOpenAt: null }), 10 * D)).toBe(false);
    expect(shouldAutoPrompt(seasoned({ firstOpenAt: 9.5 * D }), 10 * D)).toBe(false);
    expect(shouldAutoPrompt(seasoned(), 10 * D)).toBe(true);
  });

  it('spaces prompts apart and stops after the limit', () => {
    expect(shouldAutoPrompt(seasoned({ lastAutoAt: 8 * D, autoCount: 1 }), 10 * D)).toBe(false);
    expect(shouldAutoPrompt(seasoned({ lastAutoAt: 6 * D, autoCount: 1 }), 10 * D)).toBe(true);
    expect(shouldAutoPrompt(seasoned({ autoCount: PROMPT_POLICY.maxAuto }), 100 * D)).toBe(false);
  });
});

describe('yearly saving', () => {
  it('rounds the saving against twelve monthly payments', () => {
    expect(yearlySaving(4.99, 29.99)).toBe(50);
    expect(yearlySaving(5, 60)).toBeNull();
    expect(yearlySaving(0, 30)).toBeNull();
  });
});
