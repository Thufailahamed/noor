import { router } from 'expo-router';
import { HIJRI_SOURCE } from '../life';
import { useStore, useT } from '../store';
import type { IconName } from '../ui';
import { useFill, useNumber } from './hooks';
import type { SeasonId } from './types';
import { Notice, WaveButton } from './ui';

export const SEASON_ICON: Record<SeasonId, IconName> = {
  ramadan: 'moon-outline',
  suhoor: 'partly-sunny-outline',
  iftar: 'restaurant-outline',
  taraweeh: 'business-outline',
  'ramadan-quran': 'book-outline',
  'last-ten': 'star-outline',
  eid: 'sunny-outline',
  'dhul-hijjah': 'calendar-outline',
  arafah: 'sunny-outline',
};

/** Where the dates come from, and the setting that moves them. */
export function MoonNote() {
  const t = useT();
  const say = useFill();
  const number = useNumber();
  const offset = useStore((s) => s.hijriOffset);
  const sign = offset > 0 ? '+' : '−';
  return (
    <Notice icon="moon-outline" action={<WaveButton kind="secondary" label={t('waveSeasonMoonSettings')} onPress={() => router.push('/life/settings')} />}>
      {say('waveSeasonMoon', {
        calendar: t(HIJRI_SOURCE === 'umm-al-qura' ? 'waveSeasonUmmAlQura' : 'waveSeasonArithmetic'),
        offset: offset === 0 ? t('waveSeasonOffsetNone') : say('waveSeasonOffsetDays', { count: `${sign}${number(Math.abs(offset))}` }),
      })}
    </Notice>
  );
}
