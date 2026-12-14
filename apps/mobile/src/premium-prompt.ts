import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { isAppOpenShowing } from './ads/app-open';
import { lastAdActivity } from './ads/service';
import { useAdState } from './ads/state';
import { billingPrivacy, billingSupported, billingTerms, suppressSubscriptionAds } from './billing';
import { shouldAutoPrompt } from './premium-policy';

/** Why the Premium sheet is open: a soft prompt, a tap on "Remove ads", the AI Study allowance, or a thank-you. */
export type PromptReason = 'auto' | 'ads' | 'ai' | 'welcome';

/**
 * The store can sell Premium in this build: RevenueCat keys plus the legal links the paywall must show. Development
 * builds may test with the RevenueCat Test Store before a privacy policy is published.
 */
export const storeReady = Boolean(
  billingSupported && (__DEV__ || (billingPrivacy?.startsWith('https://') && billingTerms?.startsWith('https://'))),
);

/** Premium is offered in this build. Development builds show the paywall with preview prices when the store is not set up. */
export const premiumOffered = storeReady || __DEV__;

interface PromptStore {
  reason: PromptReason | null;
  lastAutoAt: number;
  autoCount: number;
  open(reason: PromptReason): void;
  close(): void;
  recordAuto(now: number): void;
}

export const usePremiumPrompt = create<PromptStore>()(
  persist(
    (set) => ({
      reason: null,
      lastAutoAt: 0,
      autoCount: 0,
      open: (reason) => set({ reason }),
      close: () => set({ reason: null }),
      recordAuto: (now) => set((s) => ({ reason: 'auto', lastAutoAt: now, autoCount: s.autoCount + 1 })),
    }),
    {
      name: 'noor-premium-prompt',
      storage: createJSONStorage(() => Storage),
      partialize: (s) => ({ lastAutoAt: s.lastAutoAt, autoCount: s.autoCount }),
    },
  ),
);

/** Opens the sheet for an upgrade the person asked about, unless they already have Premium. */
export function offerPremium(reason: Exclude<PromptReason, 'auto' | 'welcome'>) {
  if (!premiumOffered || suppressSubscriptionAds()) return;
  usePremiumPrompt.getState().open(reason);
}

/** Shows the soft prompt when the pacing rules allow it and nothing else is on screen. */
export function maybeAutoPrompt(now = Date.now()) {
  const prompt = usePremiumPrompt.getState();
  if (!premiumOffered || prompt.reason || suppressSubscriptionAds()) return;
  if (isAppOpenShowing() || now - lastAdActivity() < 15_000) return;
  const { sessions, firstOpenAt } = useAdState.getState();
  if (!shouldAutoPrompt({ sessions, firstOpenAt, lastAutoAt: prompt.lastAutoAt, autoCount: prompt.autoCount }, now)) return;
  prompt.recordAuto(now);
}
