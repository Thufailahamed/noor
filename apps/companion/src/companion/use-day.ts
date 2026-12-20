import { personalize } from './journey';
/** Today's journey from the saved data, shared by Home, Journey and Companion. */
import { countdown } from '@noor/lifestyle';
import { placeDay, useNow, usePrayerDay, usePrayerWindow } from '../life';
import { useStore } from '../store';
import { buildJourney } from '../daily/journey';
import { useCompanion } from './store';

export function useDay() {
  const now = useNow(30_000);
  const place = useStore((s) => s.place);
  const day = placeDay(place, now);
  const times = usePrayerDay(day);
  const window = usePrayerWindow(now);
  const dailyTarget = useStore((s) => s.dailyTarget);
  const ayahsReadToday = useStore((s) => s.dailyActivity[day]?.ayahsRead ?? 0);
  const hifzDue = useStore((s) => Object.values(s.hifz).filter((h) => h.due <= day).length);
  const { profile, habits, habitLog, salahLog, ticks } = useCompanion();
  const activities = personalize(
    buildJourney({
      day,
      times,
      habits,
      habitLog,
      salahLog,
      ayahsReadToday,
      dailyTarget,
      hifzDue,
      ticked: ticks[day] ?? [],
    }),
    profile,
  );
  const next = window?.next ?? null;
  const left = next ? countdown(now, next.time) : null;
  return {
    now,
    day,
    times,
    next,
    minutesToNext: left ? left.hours * 60 + left.minutes : null,
    activities,
    done: activities.filter((a) => a.done).length,
    ayahsReadToday,
    dailyTarget,
  };
}
