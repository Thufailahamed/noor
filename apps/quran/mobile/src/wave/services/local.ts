/** Services answered on the device, over the engines NOOR already has. */
import { SALAH } from '@noor/lifestyle';
import { premiumActive } from '../../billing';
import { hijriConverter, placeDay } from '../../life';
import { rescheduleReminders } from '../../reminders';
import { useStore } from '../../store';
import { waveById, WAVES } from '../catalog';
import { flagState } from '../flags';
import { createScheduler, type Scheduler } from '../schedule';
import { seasonsByDate } from '../seasons';
import { useWave } from '../store';
import { GLOBE_THEMES, usableTheme } from '../themes';
import type { LocalServices } from './contracts';

/** A scheduler for the place and settings saved now. Screens use `useScheduler`, which keeps one between renders. */
export function currentScheduler(): Scheduler {
  const { place, prayer, hijriOffset } = useStore.getState();
  return createScheduler({ place, prayer, convert: hijriConverter(hijriOffset), dayOf: (d) => placeDay(place, d) });
}

export const local: LocalServices = {
  catalog: { list: () => WAVES, get: waveById },
  session: {
    current: () => useWave.getState().session,
    start: (id, minutes) => useWave.getState().start(id, minutes),
    pause: () => useWave.getState().pause(),
    resume: () => useWave.getState().resume(),
    end: () => useWave.getState().end(),
  },
  prayer: {
    availability: (id, now) => currentScheduler().availability(waveById(id)!, now),
    window: (now) => {
      const scheduler = currentScheduler();
      for (const prayer of SALAH) {
        const [o] = scheduler.occurrences({ kind: 'salah', prayer, minutes: 24 * 60 }, now, 1);
        if (o && o.start <= now) return { prayer, ...o };
      }
      return null;
    },
  },
  seasons: {
    upcoming: (now) => {
      const { place, hijriOffset } = useStore.getState();
      return seasonsByDate(hijriConverter(hijriOffset), placeDay(place, now)).map((s) => s.event);
    },
  },
  history: { list: () => useWave.getState().history, clear: () => useWave.getState().clearHistory() },
  themes: {
    list: () => GLOBE_THEMES,
    canUse: (theme) => usableTheme(theme.id, premiumActive(), flagState('premiumThemes') === 'on').id === theme.id,
  },
  entitlements: { current: () => ({ premium: premiumActive(), source: premiumActive() ? 'existing-subscription' : 'none' }) },
  privacy: { current: () => useWave.getState().privacy, update: (patch) => useWave.getState().setPrivacy(patch) },
  notifications: { refresh: () => rescheduleReminders() },
};
