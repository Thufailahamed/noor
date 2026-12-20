import type { AnalyticsEvent } from '@noor/validation';
import { randomUUID } from 'expo-crypto';
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface AnalyticsStore {
  /** Random, made on this device, not linked to the account. Reinstalling makes a new one. */
  installId: string;
  /** Usage statistics are on unless the reader turns them off in Settings. */
  enabled: boolean;
  queue: AnalyticsEvent[];
  /** When the app last went to the background, for session starts. */
  backgroundAt: number | null;
}

export const useAnalytics = create<AnalyticsStore>()(
  persist(
    (): AnalyticsStore => ({ installId: randomUUID(), enabled: true, queue: [], backgroundAt: null }),
    { name: 'noor-analytics', storage: createJSONStorage(() => Storage) },
  ),
);
