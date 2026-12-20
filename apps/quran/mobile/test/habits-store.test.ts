import { localDay } from '@noor/quran-content';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HABIT_LIBRARY } from '../src/habits/library';
import { countOn, isDue } from '../src/habits/engine';

const data = new Map<string, string>();

vi.mock('expo-sqlite/kv-store', () => ({
  default: {
    getItem: (key: string) => Promise.resolve(data.get(key) ?? null),
    setItem: (key: string, value: string) => {
      data.set(key, value);
      return Promise.resolve();
    },
    removeItem: (key: string) => {
      data.delete(key);
      return Promise.resolve();
    },
    getItemSync: (key: string) => data.get(key) ?? null,
    setItemSync: (key: string, value: string) => data.set(key, value),
    removeItemSync: (key: string) => data.delete(key),
  },
}));

let nextId = 0;
vi.mock('expo-crypto', () => ({ randomUUID: () => `id-${++nextId}` }));

import { useStore } from '../src/store';

const item = HABIT_LIBRARY.find((h) => h.id === 'quran-2')!;

describe('habit store', () => {
  beforeEach(() => {
    useStore.setState({ habits: [], habitLog: {} });
  });

  it('adds a library habit once while active, and again after archiving', () => {
    const store = useStore.getState();
    store.addLibraryHabit(item, item.en);
    store.addLibraryHabit(item, item.en);
    let habits = useStore.getState().habits;
    expect(habits).toHaveLength(1);
    expect(habits[0]).toMatchObject({ id: 'id-1', libraryId: 'quran-2', title: item.en, category: 'quran', target: 1, reminder: null, archived: false });
    useStore.getState().editHabit('id-1', { archived: true });
    useStore.getState().addLibraryHabit(item, item.en);
    habits = useStore.getState().habits;
    expect(habits).toHaveLength(2);
    expect(habits[1]!.id).toBe('id-2');
  });

  it('adds trimmed custom habits and ignores empty ones', () => {
    useStore.getState().addCustomHabit('   ');
    expect(useStore.getState().habits).toHaveLength(0);
    useStore.getState().addCustomHabit(`  ${'x'.repeat(100)}  `);
    const h = useStore.getState().habits[0]!;
    expect(h.title).toHaveLength(80);
    expect(h.schedule).toEqual({ kind: 'daily' });
    expect(h.category).toBe('sunnah');
  });

  it('edits, pauses, resumes, logs and deletes habits', () => {
    useStore.getState().addLibraryHabit(item, item.en);
    const id = useStore.getState().habits[0]!.id;
    useStore.getState().editHabit(id, { target: 3, reminder: '07:30', schedule: { kind: 'weekdays', days: [1, 4] } });
    expect(useStore.getState().habits[0]).toMatchObject({ target: 3, reminder: '07:30', schedule: { kind: 'weekdays', days: [1, 4] } });

    const today = localDay(new Date());
    useStore.getState().toggleHabitPause(id);
    expect(isDue(useStore.getState().habits[0]!, today)).toBe(false);
    useStore.getState().toggleHabitPause(id);
    expect(useStore.getState().habits[0]!.pauses[0]!.to).toBe(today);

    useStore.getState().logHabit(id, today, 2);
    expect(countOn(useStore.getState().habitLog, id, today)).toBe(2);
    useStore.getState().logHabit('missing', today, 1);
    expect(useStore.getState().habitLog[today]?.['missing']).toBeUndefined();

    useStore.getState().deleteHabit(id);
    expect(useStore.getState().habits).toHaveLength(0);
    expect(useStore.getState().habitLog[today]).toBeUndefined();
  });

  it('keeps habits and their log after the store is reopened', async () => {
    useStore.getState().addLibraryHabit(item, item.en);
    const id = useStore.getState().habits[0]!.id;
    const today = localDay(new Date());
    useStore.getState().logHabit(id, today, 1);
    await Promise.resolve();
    const saved = data.get('noor-guest-v1');
    expect(saved).toContain('habits');
    expect(saved).toContain('habitLog');

    vi.resetModules();
    const { useStore: reopened } = await import('../src/store');
    await reopened.persist.rehydrate();
    expect(reopened.getState().habits.map((h) => h.id)).toEqual([id]);
    expect(countOn(reopened.getState().habitLog, id, today)).toBe(1);
  });
});
