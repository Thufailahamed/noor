import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  newTasbihSession, stepTasbih, TASBIH_MAX_TARGET, TASBIH_MIN_TARGET,
  type TasbihDhikrId, type TasbihMaterial, type TasbihSession,
} from './tasbih';

interface TasbihState {
  selected: TasbihDhikrId;
  material: TasbihMaterial;
  sound: boolean;
  sessions: Partial<Record<TasbihDhikrId, TasbihSession>>;
  select(id: TasbihDhikrId): void;
  setMaterial(material: TasbihMaterial): void;
  toggleSound(): void;
  step(direction: 1 | -1): TasbihSession | null;
  setTarget(target: number): void;
  reset(): void;
}

export const useTasbihStore = create<TasbihState>()(
  persist(
    (set, get) => {
      const session = () => get().sessions[get().selected] ?? newTasbihSession(get().selected);
      const save = (next: TasbihSession) =>
        set((state) => ({ sessions: { ...state.sessions, [state.selected]: next } }));

      return {
        selected: 'free',
        material: 'jade',
        sound: false,
        sessions: {},
        select: (selected) => set({ selected }),
        setMaterial: (material) => set({ material }),
        toggleSound: () => set((state) => ({ sound: !state.sound })),
        step: (direction) => {
          const current = session();
          const next = stepTasbih(current, direction);
          if (next === current) return null;
          save(next);
          return next;
        },
        setTarget: (target) => {
          if (Number.isInteger(target) && target >= TASBIH_MIN_TARGET && target <= TASBIH_MAX_TARGET) {
            save({ ...session(), target });
          }
        },
        reset: () => save({ ...session(), total: 0 }),
      };
    },
    {
      name: 'noor-tasbih-v1',
      storage: createJSONStorage(() => ({
        getItem: (key) => Storage.getItemSync(key),
        setItem: (key, value) => Storage.setItemSync(key, value),
        removeItem: (key) => { Storage.removeItemSync(key); },
      })),
    },
  ),
);
