/** Seasonal pages. Dates always come from the reader's own Hijri calendar, never from a fixed list. */
import { addDays, daysBetween, hijriMonth, type HijriConverter } from '@noor/lifestyle';
import type { Href } from 'expo-router';
import type { StringKey } from '../i18n';
import type { SeasonalEvent, SeasonId, WaveId, WaveIdentity } from './types';

export interface SeasonPage {
  id: SeasonId;
  identity: WaveIdentity;
  name: StringKey;
  about: StringKey;
  /** Days of Hijri months the page covers; more than one range for the two Eids. */
  days: readonly { month: number; from: number; to: number }[];
  waves: readonly WaveId[];
  /** Existing NOOR screens that belong to the season. */
  links: readonly { label: StringKey; href: Href }[];
  /** What the local countdown runs to, when there is one. */
  countdown: 'fajr' | 'maghrib' | null;
}

const RAMADAN = [{ month: 9, from: 1, to: 30 }] as const;

export const SEASONS: readonly SeasonPage[] = [
  { id: 'ramadan', identity: 'ramadan', name: 'waveRamadan', about: 'waveSeasonRamadanAbout', days: RAMADAN, waves: ['ramadan', 'suhoor', 'iftar', 'taraweeh', 'last-ten-nights'], links: [{ label: 'waveLinkTimetable', href: '/life/ramadan' }, { label: 'waveLinkProgramme', href: '/journey/ramadan' }, { label: 'waveLinkFasting', href: '/life/fasting' }], countdown: 'maghrib' },
  { id: 'suhoor', identity: 'ramadan', name: 'waveSuhoor', about: 'waveSuhoorAbout', days: RAMADAN, waves: ['suhoor', 'fajr-awakening'], links: [{ label: 'waveLinkTimetable', href: '/life/ramadan' }, { label: 'waveLinkFastingDuas', href: '/life/adhkar/fasting' }], countdown: 'fajr' },
  { id: 'iftar', identity: 'ramadan', name: 'waveIftar', about: 'waveIftarAbout', days: RAMADAN, waves: ['iftar'], links: [{ label: 'waveLinkFastingDuas', href: '/life/adhkar/fasting' }, { label: 'waveLinkTimetable', href: '/life/ramadan' }], countdown: 'maghrib' },
  { id: 'taraweeh', identity: 'tahajjud', name: 'waveTaraweeh', about: 'waveTaraweehAbout', days: RAMADAN, waves: ['taraweeh'], links: [{ label: 'waveLinkQuran', href: '/quran' }], countdown: null },
  { id: 'ramadan-quran', identity: 'quran', name: 'waveRamadanQuran', about: 'waveRamadanQuranAbout', days: RAMADAN, waves: ['ramadan', 'global-quran'], links: [{ label: 'waveLinkProgramme', href: '/journey/ramadan' }, { label: 'waveLinkKhatam', href: '/journey/khatam' }, { label: 'waveLinkQuran', href: '/quran' }], countdown: null },
  { id: 'last-ten', identity: 'tahajjud', name: 'waveLastTen', about: 'waveLastTenAbout', days: [{ month: 9, from: 21, to: 30 }], waves: ['last-ten-nights', 'tahajjud'], links: [{ label: 'waveLinkFastingDuas', href: '/life/adhkar/fasting' }, { label: 'waveLinkQuran', href: '/quran' }], countdown: null },
  { id: 'eid', identity: 'fajr', name: 'waveEid', about: 'waveEidAbout', days: [{ month: 10, from: 1, to: 1 }, { month: 12, from: 10, to: 10 }], waves: ['fajr-awakening'], links: [{ label: 'waveLinkCalendar', href: '/life/calendar' }, { label: 'waveLinkDuas', href: '/duas' }], countdown: null },
  { id: 'dhul-hijjah', identity: 'kahf', name: 'waveDhulHijjah', about: 'waveDhulHijjahAbout', days: [{ month: 12, from: 1, to: 10 }], waves: ['dhul-hijjah', 'arafah'], links: [{ label: 'waveLinkTasbih', href: '/life/tasbih' }, { label: 'waveLinkFasting', href: '/life/fasting' }], countdown: null },
  { id: 'arafah', identity: 'fajr', name: 'waveArafah', about: 'waveArafahAbout', days: [{ month: 12, from: 9, to: 9 }], waves: ['arafah'], links: [{ label: 'waveLinkDuas', href: '/duas' }, { label: 'waveLinkFasting', href: '/life/fasting' }], countdown: 'maghrib' },
];

export const seasonById = (id: string | undefined) => SEASONS.find((s) => s.id === id);

/** The season under way or the next one, under the reader's converter (which already carries the sighting offset). */
export function nextSeason(page: SeasonPage, convert: HijriConverter, today: string): SeasonalEvent {
  const { year } = convert(today);
  const found: SeasonalEvent[] = [];
  for (const y of [year, year + 1]) {
    for (const range of page.days) {
      const month = hijriMonth(convert, y, range.month);
      const from = addDays(month.start, range.from - 1);
      const to = addDays(month.start, Math.min(range.to, month.length) - 1);
      if (to < today) continue;
      found.push({ id: page.id, from, to, inDays: Math.max(0, daysBetween(today, from)), ongoing: from <= today, hijri: { year: y, month: range.month, day: range.from } });
    }
  }
  return found.sort((a, b) => (a.from < b.from ? -1 : 1))[0]!;
}

export function seasonsByDate(convert: HijriConverter, today: string) {
  return SEASONS.map((page) => ({ page, event: nextSeason(page, convert, today) })).sort((a, b) => a.event.inDays - b.event.inDays);
}
