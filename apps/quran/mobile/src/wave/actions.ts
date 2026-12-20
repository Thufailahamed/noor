/** Beginning a wave and opening what belongs to it. */
import { router } from 'expo-router';
import { useCallback } from 'react';
import { openReader } from '../reader';
import { useQuran } from '../quran';
import { askPermission, type PermissionState } from '../reminders';
import { useStore, type HistoryEntry, type Ref } from '../store';
import type { WaveDefinition, WaveId } from './types';
import { useWave } from './store';

/** Where reading goes on: the saved place, or for one surah the last place read in it. Never moves the saved place. */
export function resumePoint(position: Ref | null, history: readonly Pick<HistoryEntry, 'surah' | 'ayah'>[], surah?: number): Ref {
  if (surah === undefined) return position ?? { surah: 1, ayah: 1 };
  if (position?.surah === surah) return { surah, ayah: position.ayah };
  return { surah, ayah: history.find((h) => h.surah === surah)?.ayah ?? 1 };
}

export function useOpenContent() {
  const pages = useQuran().data?.pages;
  return useCallback(
    (wave: WaveDefinition) => {
      const c = wave.content;
      const { position, history } = useStore.getState();
      switch (c.kind) {
        case 'surah':
          return openReader(resumePoint(position, history, c.surah), pages);
        case 'reader':
          return openReader(resumePoint(position, history), pages);
        case 'listen':
          return router.push('/immersive');
        case 'mushaf':
          return openReader(resumePoint(position, history), pages, 'mushaf');
        case 'adhkar':
          return router.push({ pathname: '/life/adhkar/[category]', params: { category: c.category } });
        case 'duas':
          return router.push('/duas');
        case 'tasbih':
          return router.push('/life/tasbih');
        case 'prayer':
          return router.push('/life/prayer');
        case 'none':
          return undefined;
      }
    },
    [pages],
  );
}

/** Turns a wave's reminder on or off. Notification permission is asked for only here, when it is needed. */
export async function setWaveReminder(id: WaveId, on: boolean): Promise<PermissionState | null> {
  if (!on) {
    useWave.getState().setReminder(id, false);
    return null;
  }
  const permission = await askPermission();
  if (permission === 'granted') useWave.getState().setReminder(id, true);
  return permission;
}
