import { restoreCompanion } from './persistence';
/** Companion, habits and prayer record. On this device only; not synced. */
import { localDay } from '@noor/quran-content';
import { randomUUID } from 'expo-crypto';
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { fromLibrary, setCount, type Habit, type HabitLog } from '../habits/engine';
import type { LibraryHabit } from '../habits/library';
import { setStatus, type PrayerStatus, type SalahLog, type TrackedPrayer } from '../salah/tracker';
import { collect, trips, type Trip, type TripId } from './journey';
import { DEFAULT_COMPANION, type CompanionProfile } from './model';

export type KnowledgeLevel = 'new' | 'basics' | 'confident';

interface CompanionState {
  profile: CompanionProfile;
  trip: Trip | null;
  inventory: string[];
  depart(id: TripId): void;
  returnHome(): void;
  memory: { enabled: boolean; name: string; minutes: number };
  remember(patch: Partial<CompanionState['memory']>): void;
  clearMemory(): void;
  reviews: Record<string, { due: number; interval: number }>;
  review(id: string, correct: boolean): void;
  knowledge: KnowledgeLevel | null;
  goals: string[];
  habits: Habit[];
  habitLog: HabitLog;
  salahLog: SalahLog;
  /** Link activities ticked, by day. */
  ticks: Record<string, string[]>;
  /** Days on which the reader did anything, for cosmetic unlocks. */
  activeDays: string[];
  setProfile(patch: Partial<CompanionProfile>): void;
  setAbout(patch: { knowledge?: KnowledgeLevel | null; goals?: string[] }): void;
  addLibraryHabit(item: LibraryHabit, title: string): void;
  addCustomHabit(title: string): void;
  editHabit(id: string, patch: Partial<Pick<Habit, 'title' | 'schedule' | 'target' | 'reminder' | 'archived'>>): void;
  togglePause(id: string): void;
  deleteHabit(id: string): void;
  logHabit(id: string, day: string, count: number): void;
  logSalah(day: string, prayer: TrackedPrayer, status: PrayerStatus | null): void;
  toggleTick(day: string, key: string): void;
}

const active = (days: string[]) => {
  const today = localDay(new Date());
  return days.includes(today) ? days : [...days, today];
};

export const useCompanion = create<CompanionState>()(
  persist(
    (set) => ({
      profile: DEFAULT_COMPANION,
      trip: null,
      inventory: [],
      reviews: {},
      review: (id, correct) =>
        set((s) => {
          const interval = correct ? Math.min(30, (s.reviews[id]?.interval ?? 0.5) * 2) : 0;
          return { reviews: { ...s.reviews, [id]: { interval, due: Date.now() + (interval || 1 / 1440) * 86400000 } } };
        }),
      memory: { enabled: false, name: '', minutes: 5 },
      remember: (patch) => set((s) => ({ memory: { ...s.memory, ...patch } })),
      clearMemory: () => set({ memory: { enabled: false, name: '', minutes: 5 } }),
      depart: (id) =>
        set((s) => {
          const t = trips.find((x) => x[0] === id);
          return s.trip || !t ? s : { trip: { id, end: Date.now() + t[3] * 60000 } };
        }),
      returnHome: () =>
        set((s) => {
          const inventory = collect(s.trip, Date.now(), s.inventory);
          return inventory ? { inventory, trip: null } : s;
        }),
      knowledge: null,
      goals: [],
      habits: [],
      habitLog: {},
      salahLog: {},
      ticks: {},
      activeDays: [],
      setProfile: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),
      setAbout: (patch) => set(patch),
      addLibraryHabit: (item, title) =>
        set((s) =>
          s.habits.some((h) => h.libraryId === item.id && !h.archived)
            ? s
            : { habits: [...s.habits, fromLibrary(item, title, randomUUID(), localDay(new Date()))] },
        ),
      addCustomHabit: (title) =>
        set((s) => ({
          habits: [
            ...s.habits,
            {
              id: randomUUID(),
              title: title.trim().slice(0, 80),
              category: 'sunnah',
              schedule: { kind: 'daily' },
              target: 1,
              reminder: null,
              createdDay: localDay(new Date()),
              pauses: [],
              archived: false,
            },
          ],
        })),
      editHabit: (id, patch) => set((s) => ({ habits: s.habits.map((h) => (h.id === id ? { ...h, ...patch } : h)) })),
      togglePause: (id) =>
        set((s) => ({
          habits: s.habits.map((h) => {
            if (h.id !== id) return h;
            const today = localDay(new Date());
            const open = h.pauses.find((p) => !p.to);
            return {
              ...h,
              pauses: open
                ? h.pauses.map((p) => (p === open ? { ...p, to: today } : p))
                : [...h.pauses, { from: today }],
            };
          }),
        })),
      deleteHabit: (id) => set((s) => ({ habits: s.habits.filter((h) => h.id !== id) })),
      logHabit: (id, day, count) =>
        set((s) => {
          const habit = s.habits.find((h) => h.id === id);
          return habit ? { habitLog: setCount(s.habitLog, habit, day, count), activeDays: active(s.activeDays) } : s;
        }),
      logSalah: (day, prayer, status) =>
        set((s) => ({ salahLog: setStatus(s.salahLog, day, prayer, status), activeDays: active(s.activeDays) })),
      toggleTick: (day, key) =>
        set((s) => {
          const list = s.ticks[day] ?? [];
          return {
            ticks: { ...s.ticks, [day]: list.includes(key) ? list.filter((k) => k !== key) : [...list, key] },
            activeDays: active(s.activeDays),
          };
        }),
    }),
    {
      name: 'noor-companion-v1',
      storage: createJSONStorage(() => Storage),
      merge: (saved, current) => {
        const p = (saved ?? {}) as Partial<CompanionState>;
        return { ...current, ...p, ...restoreCompanion(p) };
      },
    },
  ),
);
