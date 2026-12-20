/** Circles as screens read them: those on this device and, once a server exists, those shared with others. */
import { useMemo } from 'react';
import type { StringKey } from '../i18n';
import { useT } from '../store';
import { useRemote } from './hooks';
import { remote } from './services';
import { draftToCircle, useWave } from './store';
import type { CircleType, LanternCircle } from './types';

export const CIRCLE_TYPE_LABEL: Record<CircleType, StringKey> = {
  'family-fajr': 'waveCircleTypeFajr',
  'friends-quran': 'waveCircleTypeQuran',
  couples: 'waveCircleTypeCouples',
  tahajjud: 'waveCircleTypeTahajjud',
  'ramadan-family': 'waveCircleTypeRamadan',
  custom: 'waveCircleTypeCustom',
};
export const CIRCLE_TYPE_LIST = Object.keys(CIRCLE_TYPE_LABEL) as CircleType[];

export function useCircles() {
  const t = useT();
  const me = t('waveCircleYou');
  const drafts = useWave((s) => s.circles);
  const live = useRemote(['circles'], (o) => remote.circles.list(o));
  const circles = useMemo<LanternCircle[]>(() => [...(live.state === 'ready' ? live.data : []), ...drafts.map((d) => draftToCircle(d, me))], [live, drafts, me]);
  return { circles, live };
}

export const useCircle = (id: string | undefined) => useCircles().circles.find((c) => c.id === id);
