import { localDay } from '@noor/quran-content';
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { EMPTY_AD_STATE, grantAdFree, rollDay, type AdState } from './policy';

interface AdStore extends AdState {
  /** Called once per app launch. */
  openSession(now: number): void;
  recordBreak(): void;
  recordFullscreen(now: number): void;
  recordAppOpen(now: number): void;
  rewardAdFree(now: number): void;
}

/** Ad pacing lives on the device only; nothing here leaves it. */
export const useAdState = create<AdStore>()(
  persist(
    (set) => ({
      ...EMPTY_AD_STATE,
      openSession: (now) => set((s) => ({ firstOpenAt: s.firstOpenAt ?? now, sessions: s.sessions + 1 })),
      recordBreak: () => set((s) => ({ breaks: s.breaks + 1 })),
      recordFullscreen: (now) =>
        set((s) => {
          const rolled = rollDay(s, localDay(new Date(now)));
          return { day: rolled.day, fullscreenToday: rolled.fullscreenToday + 1, lastFullscreenAt: now };
        }),
      recordAppOpen: (now) =>
        set((s) => {
          const rolled = rollDay(s, localDay(new Date(now)));
          return { day: rolled.day, fullscreenToday: rolled.fullscreenToday, appOpenToday: rolled.appOpenToday + 1, lastAppOpenAt: now };
        }),
      rewardAdFree: (now) => set((s) => ({ adFreeUntil: grantAdFree(s, now) })),
    }),
    {
      name: 'noor-ads',
      storage: createJSONStorage(() => Storage),
      partialize: (s) => ({
        firstOpenAt: s.firstOpenAt,
        sessions: s.sessions,
        adFreeUntil: s.adFreeUntil,
        day: s.day,
        fullscreenToday: s.fullscreenToday,
        lastFullscreenAt: s.lastFullscreenAt,
        appOpenToday: s.appOpenToday,
        lastAppOpenAt: s.lastAppOpenAt,
        breaks: s.breaks,
      }),
    },
  ),
);
