/**
 * Islamic calendar events and fasting days. Limited to occasions with clear, widely agreed sources, each
 * cited. Occasions whose dates or observance are disputed are left out rather than presented as settled.
 */
import { addDays, weekday } from './days';
import { SACRED_MONTHS, type HijriConverter, type HijriDate } from './hijri';

export type EventKind = 'eid' | 'fast' | 'season' | 'night' | 'year';

export interface IslamicEvent {
  id: string;
  kind: EventKind;
  month: number;
  /** First day in the month. */
  day: number;
  /** Number of days it spans, default 1. */
  length?: number;
  en: { name: string; about: string };
  ar: { name: string; about: string };
  source: string;
}

export const EVENTS: IslamicEvent[] = [
  {
    id: 'new-year',
    kind: 'year',
    month: 1,
    day: 1,
    en: {
      name: 'Islamic New Year',
      about: 'The first day of Muharram, one of the four sacred months.',
    },
    ar: {
      name: 'رأس السنة الهجرية',
      about: 'أول يوم من شهر محرم، أحد الأشهر الحرم.',
    },
    source: 'Quran 9:36',
  },
  {
    id: 'tasua',
    kind: 'fast',
    month: 1,
    day: 9,
    en: {
      name: "Tasu'a",
      about: 'The Prophet ﷺ intended to fast the ninth of Muharram alongside Ashura.',
    },
    ar: { name: 'تاسوعاء', about: 'عزم النبي ﷺ على صيام التاسع مع عاشوراء.' },
    source: 'Sahih Muslim 1134',
  },
  {
    id: 'ashura',
    kind: 'fast',
    month: 1,
    day: 10,
    en: {
      name: 'Ashura',
      about: 'Fasting this day is hoped to expiate the sins of the year before.',
    },
    ar: {
      name: 'عاشوراء',
      about: 'صيامه يُحتسب على الله أن يكفّر السنة التي قبله.',
    },
    source: 'Sahih Muslim 1162',
  },
  {
    id: 'ramadan',
    kind: 'season',
    month: 9,
    day: 1,
    length: 30,
    en: {
      name: 'Ramadan',
      about: 'The month in which the Quran was sent down. Fasting is obligatory.',
    },
    ar: { name: 'رمضان', about: 'الشهر الذي أنزل فيه القرآن، وصيامه فرض.' },
    source: 'Quran 2:183–185',
  },
  {
    id: 'last-ten',
    kind: 'night',
    month: 9,
    day: 21,
    length: 10,
    en: {
      name: 'Last ten nights',
      about: 'Seek Laylat al-Qadr in the odd nights of the last ten.',
    },
    ar: {
      name: 'العشر الأواخر',
      about: 'تحرّوا ليلة القدر في الوتر من العشر الأواخر.',
    },
    source: 'Sahih al-Bukhari 2017; Quran 97',
  },
  {
    id: 'eid-al-fitr',
    kind: 'eid',
    month: 10,
    day: 1,
    en: {
      name: 'Eid al-Fitr',
      about: 'The festival marking the end of Ramadan. Fasting on this day is not permitted.',
    },
    ar: { name: 'عيد الفطر', about: 'عيد انتهاء رمضان، ولا يجوز صيامه.' },
    source: 'Sahih al-Bukhari 1990; Sahih Muslim 1137',
  },
  {
    id: 'shawwal-six',
    kind: 'fast',
    month: 10,
    day: 2,
    length: 28,
    en: {
      name: 'Six days of Shawwal',
      about: 'Fasting six days of Shawwal after Ramadan is like fasting the whole year.',
    },
    ar: {
      name: 'ست من شوال',
      about: 'من صام رمضان ثم أتبعه ستًا من شوال كان كصيام الدهر.',
    },
    source: 'Sahih Muslim 1164',
  },
  {
    id: 'dhul-hijjah-ten',
    kind: 'season',
    month: 12,
    day: 1,
    length: 10,
    en: {
      name: 'First ten days of Dhu al-Hijjah',
      about: 'No days in which good deeds are more beloved to Allah.',
    },
    ar: {
      name: 'العشر الأوائل من ذي الحجة',
      about: 'ما من أيام العمل الصالح فيها أحب إلى الله من هذه الأيام.',
    },
    source: 'Sahih al-Bukhari 969',
  },
  {
    id: 'arafah',
    kind: 'fast',
    month: 12,
    day: 9,
    en: {
      name: 'Day of Arafah',
      about: 'For those not on Hajj, fasting is hoped to expiate the year before and the year after.',
    },
    ar: {
      name: 'يوم عرفة',
      about: 'صيامه لغير الحاج يُحتسب أن يكفّر السنة التي قبله والتي بعده.',
    },
    source: 'Sahih Muslim 1162',
  },
  {
    id: 'eid-al-adha',
    kind: 'eid',
    month: 12,
    day: 10,
    en: {
      name: 'Eid al-Adha',
      about: 'The festival of sacrifice. Fasting on this day is not permitted.',
    },
    ar: { name: 'عيد الأضحى', about: 'عيد النحر، ولا يجوز صيامه.' },
    source: 'Sahih al-Bukhari 1990; Sahih Muslim 1137',
  },
  {
    id: 'tashreeq',
    kind: 'eid',
    month: 12,
    day: 11,
    length: 3,
    en: {
      name: 'Days of Tashreeq',
      about: 'Days of eating, drinking and remembering Allah. Not days for fasting.',
    },
    ar: { name: 'أيام التشريق', about: 'أيام أكل وشرب وذكر لله، فلا تُصام.' },
    source: 'Sahih Muslim 1141',
  },
];

export const eventCovers = (event: IslamicEvent, h: Pick<HijriDate, 'month' | 'day'>) =>
  h.month === event.month && h.day >= event.day && h.day < event.day + (event.length ?? 1);

export function eventsOn(h: HijriDate): IslamicEvent[] {
  return EVENTS.filter((e) => eventCovers(e, h));
}

export type FastingReason = 'monday' | 'thursday' | 'white-days' | 'tasua' | 'ashura' | 'arafah' | 'shawwal-six';

export interface FastingStatus {
  /** Set when fasting this day is not permitted: the two Eids and the days of Tashreeq. */
  forbidden: 'eid-al-fitr' | 'eid-al-adha' | 'tashreeq' | null;
  ramadan: boolean;
  /** Sunnah reasons to fast this day, if any. */
  recommended: FastingReason[];
}

export const FASTING_SOURCES: Record<FastingReason, string> = {
  monday: 'Sahih Muslim 1162',
  thursday: "Jami' at-Tirmidhi 747",
  'white-days': "Sunan an-Nasa'i 2420; Jami' at-Tirmidhi 761",
  tasua: 'Sahih Muslim 1134',
  ashura: 'Sahih Muslim 1162',
  arafah: 'Sahih Muslim 1162',
  'shawwal-six': 'Sahih Muslim 1164',
};

export function fastingStatus(day: string, h: HijriDate): FastingStatus {
  const forbidden =
    h.month === 10 && h.day === 1
      ? 'eid-al-fitr'
      : h.month === 12 && h.day === 10
        ? 'eid-al-adha'
        : h.month === 12 && h.day >= 11 && h.day <= 13
          ? 'tashreeq'
          : null;
  const ramadan = h.month === 9;
  const recommended: FastingReason[] = [];
  if (!forbidden && !ramadan) {
    const wd = weekday(day);
    if (wd === 1) recommended.push('monday');
    if (wd === 4) recommended.push('thursday');
    if (h.day >= 13 && h.day <= 15) recommended.push('white-days');
    if (h.month === 1 && h.day === 9) recommended.push('tasua');
    if (h.month === 1 && h.day === 10) recommended.push('ashura');
    if (h.month === 12 && h.day === 9) recommended.push('arafah');
    if (h.month === 10 && h.day >= 2) recommended.push('shawwal-six');
  }
  return { forbidden, ramadan, recommended };
}

export const isSacredMonth = (month: number) => SACRED_MONTHS.includes(month);

export interface UpcomingEvent {
  event: IslamicEvent;
  /** Gregorian day it begins (or today, if it is under way). */
  day: string;
  hijri: HijriDate;
  /** Days from `from` until it begins; 0 when under way. */
  inDays: number;
  ongoing: boolean;
}

/** The next occurrence of each event within `horizon` days, soonest first. */
export function upcomingEvents(convert: HijriConverter, from: string, horizon = 400): UpcomingEvent[] {
  const found = new Map<string, UpcomingEvent>();
  for (let i = 0; i <= horizon && found.size < EVENTS.length; i++) {
    const day = addDays(from, i);
    const hijri = convert(day);
    for (const event of EVENTS) {
      if (found.has(event.id) || !eventCovers(event, hijri)) continue;
      const ongoing = i === 0 && hijri.day > event.day;
      found.set(event.id, { event, day, hijri, inDays: i, ongoing });
    }
  }
  return [...found.values()].sort((a, b) => a.inDays - b.inDays);
}
