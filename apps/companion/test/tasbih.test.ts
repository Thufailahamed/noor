import { describe, expect, it, vi } from 'vitest';
import { parseTasbihTarget, tasbihProgress } from '../src/tasbih';
import { useTasbihStore } from '../src/tasbih-store';

vi.mock('expo-sqlite/kv-store', () => {
  const data = new Map<string, string>();
  return {
    default: {
      getItemSync: (key: string) => data.get(key) ?? null,
      setItemSync: (key: string, value: string) => data.set(key, value),
      removeItemSync: (key: string) => data.delete(key),
    },
  };
});

describe('Tasbih', () => {
  it('shows the completed round until the next tap and lets undo cross the boundary', () => {
    const store = useTasbihStore.getState();
    store.select('free');
    store.reset();
    store.setTarget(2);
    expect(store.step(-1)).toBeNull();
    expect(tasbihProgress(store.step(1)!)).toEqual({ round: 1, count: 1, complete: false });
    expect(tasbihProgress(store.step(1)!)).toEqual({ round: 1, count: 2, complete: true });
    expect(tasbihProgress(store.step(1)!)).toEqual({ round: 2, count: 1, complete: false });
    expect(tasbihProgress(store.step(-1)!)).toEqual({ round: 1, count: 2, complete: true });
  });

  it('restores independent sessions, targets and feedback preferences after hydration', async () => {
    const store = useTasbihStore.getState();
    store.select('free');
    store.reset();
    store.setTarget(99);
    store.step(1);
    store.step(1);
    store.select('istighfar-100');
    expect(store.step(1)).toEqual({ total: 1, target: 100 });
    store.reset();
    store.setMaterial('amber');
    store.toggleSound();

    vi.resetModules();
    const { useTasbihStore: reopened } = await import('../src/tasbih-store');
    expect(reopened.getState()).toMatchObject({
      selected: 'istighfar-100',
      material: 'amber',
      sound: true,
      sessions: { free: { total: 2, target: 99 }, 'istighfar-100': { total: 0, target: 100 } },
    });
    reopened.getState().select('free');
    reopened.getState().setTarget(34);
    expect(reopened.getState().sessions.free).toEqual({ total: 2, target: 34 });
  });

  it('accepts localized whole numbers within the target range', () => {
    for (const input of ['33', ' ٣٣ ', '۳۳']) expect(parseTasbihTarget(input)).toBe(33);
    expect(parseTasbihTarget('999')).toBe(999);
    for (const input of ['', '0', '1000', '2.5', '1e2', '-4']) expect(parseTasbihTarget(input)).toBeNull();
  });
});
