/** Wave's share of the app's reminders. Pure planning: src/reminders.ts schedules them with everything else. */
import { fill } from '../i18n-life';
import type { StringKey } from '../i18n';
import { hijriConverter, placeDay } from '../life';
import { useStore } from '../store';
import { waveById } from './catalog';
import { waveEnabled } from './flags';
import { createScheduler, planWaveReminders } from './schedule';
import { useWave } from './store';

export interface WaveReminder {
  date: Date;
  title: string;
  body: string;
  url: string;
  channel: 'reading';
}

export const anyWaveReminder = (): boolean => waveEnabled('worshipWaves') && Object.keys(useWave.getState().notifications.waves).length > 0;

/** What Wave reminders depend on, for the scheduler's change check. */
export const waveReminderSignature = (): unknown => (waveEnabled('worshipWaves') ? useWave.getState().notifications : null);

export function waveReminders(now: Date, t: (key: StringKey) => string): WaveReminder[] {
  if (!anyWaveReminder()) return [];
  const { place, prayer, hijriOffset } = useStore.getState();
  const scheduler = createScheduler({ place, prayer, convert: hijriConverter(hijriOffset), dayOf: (d) => placeDay(place, d) });
  return planWaveReminders(scheduler, useWave.getState().notifications, now).map(({ waveId, at }) => {
    const wave = waveById(waveId)!;
    const name = t(wave.name);
    return {
      date: at,
      title: wave.remindBefore ? fill(t('waveNotifSoon'), { name, count: wave.remindBefore }) : fill(t('waveNotifNow'), { name }),
      body: t(wave.summary),
      url: `/wave/waves/${waveId}`,
      channel: 'reading',
    };
  });
}
