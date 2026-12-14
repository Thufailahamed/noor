import { describe, expect, it } from 'vitest';
import {
  ADHKAR,
  hasMoved,
  hijriDayAt,
  ADHKAR_CATEGORIES,
  CITIES,
  DEFAULT_PRAYER_SETTINGS,
  EVENTS,
  KAABA,
  addDays,
  arithmeticGregorian,
  arithmeticHijri,
  dayInZone,
  dayToJdn,
  daysBetween,
  distanceKm,
  eventsOn,
  fastingStatus,
  formatHijri,
  gregorianFor,
  hijriMonth,
  intlHijri,
  jdnToDay,
  prayerTimes,
  prayerWindow,
  qiblaBearing,
  ramadanDates,
  ramadanPhase,
  ramadanTimetable,
  ramadanYear,
  searchCities,
  suggestedSettings,
  summariseFasts,
  upcomingEvents,
  withOffset,
  type PrayerSettings,
} from '../src';

const at = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
};

/** Within two minutes: published timetables round differently. */
function near(actual: Date, expected: string, timeZone: string) {
  const diff = Math.abs(minutes(at(actual, timeZone)) - minutes(expected));
  expect(Math.min(diff, 1440 - diff), `${at(actual, timeZone)} vs ${expected}`).toBeLessThanOrEqual(2);
}

const settings = (patch: Partial<PrayerSettings>): PrayerSettings => ({
  ...DEFAULT_PRAYER_SETTINGS,
  ...patch,
});

// Reference values: api.aladhan.com, fetched 2026-12-09.
describe('prayer times', () => {
  it('matches Umm al-Qura in Makkah during Ramadan, with Isha 120 minutes after Maghrib', () => {
    const t = prayerTimes({ latitude: 21.4225, longitude: 39.8262 }, '2026-03-15', settings({ method: 'UmmAlQura' }), { ramadan: true })!;
    near(t.fajr, '05:14', 'Asia/Riyadh');
    near(t.sunrise, '06:30', 'Asia/Riyadh');
    near(t.dhuhr, '12:30', 'Asia/Riyadh');
    near(t.asr, '15:53', 'Asia/Riyadh');
    near(t.maghrib, '18:30', 'Asia/Riyadh');
    near(t.isha, '20:30', 'Asia/Riyadh');
    const outside = prayerTimes({ latitude: 21.4225, longitude: 39.8262 }, '2026-03-15', settings({ method: 'UmmAlQura' }))!;
    expect((t.isha.getTime() - outside.isha.getTime()) / 60_000).toBe(30);
  });

  it('matches ISNA with Hanafi Asr in New York', () => {
    const t = prayerTimes({ latitude: 40.7128, longitude: -74.006 }, '2026-12-01', settings({ method: 'NorthAmerica', madhab: 'hanafi' }))!;
    near(t.fajr, '05:40', 'America/New_York');
    near(t.sunrise, '07:01', 'America/New_York');
    near(t.dhuhr, '11:45', 'America/New_York');
    near(t.asr, '14:49', 'America/New_York');
    near(t.maghrib, '16:29', 'America/New_York');
    near(t.isha, '17:50', 'America/New_York');
  });

  it('matches the Muslim World League in London at midsummer with the twilight angle rule', () => {
    const t = prayerTimes({ latitude: 51.5074, longitude: -0.1278 }, '2026-06-21', settings({ highLatitude: 'angle' }))!;
    near(t.fajr, '02:31', 'Europe/London');
    near(t.dhuhr, '13:02', 'Europe/London');
    near(t.asr, '17:25', 'Europe/London');
    near(t.maghrib, '21:22', 'Europe/London');
    near(t.isha, '23:27', 'Europe/London');
  });

  it('applies minute adjustments and keeps the order of the day', () => {
    const base = prayerTimes({ latitude: 30.0444, longitude: 31.2357 }, '2026-12-09', settings({ method: 'Egyptian' }))!;
    const moved = prayerTimes(
      { latitude: 30.0444, longitude: 31.2357 },
      '2026-12-09',
      settings({
        method: 'Egyptian',
        adjustments: {
          ...DEFAULT_PRAYER_SETTINGS.adjustments,
          maghrib: 3,
          fajr: -2,
        },
      }),
    )!;
    expect((moved.maghrib.getTime() - base.maghrib.getTime()) / 60_000).toBe(3);
    expect((moved.fajr.getTime() - base.fajr.getTime()) / 60_000).toBe(-2);
    const order = [base.fajr, base.sunrise, base.dhuhr, base.asr, base.maghrib, base.isha, base.middleOfNight, base.lastThird];
    for (let i = 1; i < order.length; i++) expect(order[i]!.getTime()).toBeGreaterThan(order[i - 1]!.getTime());
  });

  it('still answers inside the Arctic circle', () => {
    expect(prayerTimes({ latitude: 69.6492, longitude: 18.9553 }, '2026-06-21', DEFAULT_PRAYER_SETTINGS)).not.toBeNull();
    expect(prayerTimes({ latitude: 69.6492, longitude: 18.9553 }, '2026-12-21', DEFAULT_PRAYER_SETTINGS)).not.toBeNull();
  });

  it('rejects impossible coordinates', () => {
    expect(prayerTimes({ latitude: 95, longitude: 0 }, '2026-12-09', DEFAULT_PRAYER_SETTINGS)).toBeNull();
    expect(prayerTimes({ latitude: Number.NaN, longitude: 0 }, '2026-12-09', DEFAULT_PRAYER_SETTINGS)).toBeNull();
  });

  it('finds the current and next prayer across midnight', () => {
    const coords = { latitude: 21.4225, longitude: 39.8262 };
    const s = settings({ method: 'UmmAlQura' });
    const dayFor = (d: Date) => dayInZone(d, 'Asia/Riyadh');
    const late = prayerWindow(coords, new Date('2026-12-09T21:30:00Z'), s, dayFor)!; // 00:30 in Makkah, 10 Dec
    expect(late.current?.name).toBe('isha');
    expect(late.current?.day).toBe('2026-12-09');
    expect(late.next.name).toBe('fajr');
    expect(late.next.day).toBe('2026-12-10');
    const noon = prayerWindow(coords, new Date('2026-12-09T09:30:00Z'), s, dayFor)!; // 12:30 in Makkah
    expect(noon.current?.name).toBe('dhuhr');
    expect(noon.next.name).toBe('asr');
  });
});

describe('qibla', () => {
  it('points the known way from major cities', () => {
    expect(qiblaBearing({ latitude: 51.5074, longitude: -0.1278 })).toBeCloseTo(118.99, 0);
    expect(qiblaBearing({ latitude: 40.7128, longitude: -74.006 })).toBeCloseTo(58.48, 0);
    expect(qiblaBearing({ latitude: -6.2088, longitude: 106.8456 })).toBeCloseTo(295.15, 0);
  });

  it('measures distance to the Kaaba', () => {
    expect(distanceKm({ latitude: 51.5074, longitude: -0.1278 }, KAABA)).toBeGreaterThan(4700);
    expect(distanceKm({ latitude: 51.5074, longitude: -0.1278 }, KAABA)).toBeLessThan(4850);
    expect(distanceKm(KAABA, KAABA)).toBe(0);
  });

  it('suggests a method by country', () => {
    expect(suggestedSettings('SA')).toEqual({
      method: 'UmmAlQura',
      madhab: 'shafi',
    });
    expect(suggestedSettings('pk')).toEqual({
      method: 'Karachi',
      madhab: 'hanafi',
    });
    expect(suggestedSettings(null)).toEqual({
      method: 'MuslimWorldLeague',
      madhab: 'shafi',
    });
  });
});

describe('days', () => {
  it('converts Julian day numbers both ways', () => {
    expect(dayToJdn('2000-01-01')).toBe(2451545);
    for (const day of ['1900-03-01', '2024-02-29', '2026-12-09', '2100-12-31']) expect(jdnToDay(dayToJdn(day))).toBe(day);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-02-27', '2026-03-01')).toBe(2);
  });

  it('reads the day in another zone', () => {
    expect(dayInZone(new Date('2026-12-09T22:00:00Z'), 'Asia/Riyadh')).toBe('2026-12-10');
    expect(dayInZone(new Date('2026-12-09T22:00:00Z'), 'America/New_York')).toBe('2026-12-09');
  });
});

describe('hijri', () => {
  it('round-trips the arithmetic calendar', () => {
    expect(arithmeticGregorian({ year: 1, month: 1, day: 1 })).toBe('0622-07-19'); // proleptic Gregorian of 16 July 622 Julian
    for (let jdn = dayToJdn('1990-01-01'); jdn < dayToJdn('2060-01-01'); jdn += 1) {
      const day = jdnToDay(jdn);
      expect(arithmeticGregorian(arithmeticHijri(day))).toBe(day);
    }
  });

  it('agrees with Umm al-Qura from the platform', () => {
    const uq = intlHijri();
    expect(uq).not.toBeNull();
    // api.aladhan.com gToH, fetched 2026-12-09.
    expect(uq!('2026-12-09')).toEqual({ year: 1448, month: 6, day: 29 });
    expect(uq!('2026-02-18')).toEqual({ year: 1447, month: 9, day: 1 });
    expect(Math.abs(daysBetween(arithmeticGregorian({ year: 1447, month: 9, day: 1 }), '2026-02-18'))).toBeLessThanOrEqual(2);
  });

  it('finds month starts and lengths under any converter, including an offset', () => {
    for (const convert of [arithmeticHijri, intlHijri()!, withOffset(intlHijri()!, 1), withOffset(arithmeticHijri, -2)]) {
      for (let month = 1; month <= 12; month++) {
        const m = hijriMonth(convert, 1448, month);
        expect([29, 30]).toContain(m.length);
        expect(convert(m.start)).toEqual({ year: 1448, month, day: 1 });
        expect(convert(m.days.at(-1)!.day)).toEqual({
          year: 1448,
          month,
          day: m.length,
        });
        expect(convert(addDays(m.start, m.length)).day).toBe(1);
      }
    }
    const later = withOffset(intlHijri()!, 1);
    expect(
      daysBetween(gregorianFor(later, { year: 1448, month: 9, day: 1 })!, gregorianFor(intlHijri()!, { year: 1448, month: 9, day: 1 })!),
    ).toBe(1);
  });

  it('formats in both languages', () => {
    expect(formatHijri({ year: 1448, month: 9, day: 1 }, 'en')).toBe('1 Ramadan 1448 AH');
    expect(formatHijri({ year: 1448, month: 9, day: 1 }, 'ar')).toContain('رمضان');
  });
});

describe('events and fasting days', () => {
  const uq = intlHijri()!;

  it('marks the Eids and Tashreeq as days not to fast', () => {
    expect(fastingStatus('2026-03-20', { year: 1447, month: 10, day: 1 }).forbidden).toBe('eid-al-fitr');
    expect(fastingStatus('2026-05-27', { year: 1447, month: 12, day: 10 }).forbidden).toBe('eid-al-adha');
    expect(fastingStatus('2026-05-29', { year: 1447, month: 12, day: 12 }).forbidden).toBe('tashreeq');
    // 13 Dhu al-Hijjah is a white day of the month but also a day of Tashreeq: no recommendation.
    expect(fastingStatus('2026-05-30', { year: 1447, month: 12, day: 13 }).recommended).toEqual([]);
  });

  it('lists sunnah fasting reasons', () => {
    // 2026-12-14 is a Monday.
    expect(fastingStatus('2026-12-14', { year: 1448, month: 7, day: 5 }).recommended).toEqual(['monday']);
    expect(fastingStatus('2026-12-17', { year: 1448, month: 7, day: 13 }).recommended).toEqual(['thursday', 'white-days']);
    expect(fastingStatus('2027-05-15', { year: 1448, month: 12, day: 9 }).recommended).toContain('arafah');
    expect(fastingStatus('2026-02-20', { year: 1447, month: 9, day: 3 })).toEqual({ forbidden: null, ramadan: true, recommended: [] });
  });

  it('finds events on a date and the next occurrences', () => {
    expect(eventsOn({ year: 1448, month: 9, day: 25 }).map((e) => e.id)).toEqual(['ramadan', 'last-ten']);
    const upcoming = upcomingEvents(uq, '2026-12-09');
    expect(upcoming.map((u) => u.event.id).sort()).toEqual(EVENTS.map((e) => e.id).sort());
    expect(upcoming[0]!.inDays).toBeGreaterThanOrEqual(0);
    for (let i = 1; i < upcoming.length; i++) expect(upcoming[i]!.inDays).toBeGreaterThanOrEqual(upcoming[i - 1]!.inDays);
    const ramadan = upcoming.find((u) => u.event.id === 'ramadan')!;
    expect(uq(ramadan.day)).toEqual({ year: 1448, month: 9, day: 1 });
  });

  it('marks an event under way as ongoing', () => {
    const during = upcomingEvents(uq, '2026-02-25').find((u) => u.event.id === 'ramadan')!;
    expect(during.ongoing).toBe(true);
    expect(during.inDays).toBe(0);
  });
});

describe('ramadan', () => {
  const uq = intlHijri()!;

  it('picks the Ramadan under way or the next one', () => {
    expect(ramadanYear(uq, '2026-12-09')).toBe(1448);
    expect(ramadanYear(uq, '2026-03-01')).toBe(1447);
    expect(ramadanYear(uq, '2026-04-01')).toBe(1448);
  });

  it('builds the timetable with imsak before Fajr and iftar at Maghrib', () => {
    const dates = ramadanDates(uq, 1447);
    expect(dates.start).toBe('2026-02-18');
    expect([29, 30]).toContain(dates.length);
    expect(ramadanPhase(dates, '2026-02-10')).toEqual({
      phase: 'before',
      inDays: 8,
    });
    expect(ramadanPhase(dates, '2026-02-18')).toEqual({
      phase: 'during',
      dayNumber: 1,
    });
    expect(ramadanPhase(dates, '2026-04-01')).toEqual({ phase: 'after' });
    const rows = ramadanTimetable({ latitude: 21.4225, longitude: 39.8262 }, settings({ method: 'UmmAlQura' }), dates, 10);
    expect(rows).toHaveLength(dates.length);
    for (const row of rows) {
      expect((row.fajr.getTime() - row.imsak.getTime()) / 60_000).toBe(10);
      expect((row.isha.getTime() - row.maghrib.getTime()) / 60_000).toBe(120);
    }
    expect(rows[0]!.ramadanDay).toBe(1);
  });
});

describe('fasting log', () => {
  it('counts fasts and the make-up days owed', () => {
    const summary = summariseFasts(
      {
        '2026-02-18': { kind: 'ramadan', status: 'fasted' },
        '2026-02-19': { kind: 'ramadan', status: 'missed' },
        '2026-02-20': { kind: 'ramadan', status: 'missed' },
        '2026-04-02': { kind: 'qada', status: 'fasted' },
        '2026-12-07': { kind: 'voluntary', status: 'fasted' },
        // A voluntary fast cannot be "missed"; it counts as fasted.
        '2026-12-08': { kind: 'voluntary', status: 'missed' },
        '2027-01-01': { kind: 'voluntary', status: 'fasted' },
        'not-a-day': { kind: 'voluntary', status: 'fasted' },
      },
      '2026-12-09',
      3,
    );
    expect(summary).toEqual({
      fastedThisYear: 4,
      ramadanFasted: 1,
      ramadanMissed: 2,
      qadaDone: 1,
      voluntary: 2,
      qadaOwed: 4,
      last30Days: 2,
    });
  });
});

describe('content', () => {
  it('gives every dhikr a source, a count and a category that exists', () => {
    const ids = new Set<string>();
    const categories = new Set(ADHKAR_CATEGORIES.map((c) => c.id));
    for (const d of ADHKAR) {
      expect(ids.has(d.id), d.id).toBe(false);
      ids.add(d.id);
      expect(d.source.length).toBeGreaterThan(5);
      expect(d.count).toBeGreaterThanOrEqual(1);
      expect(d.categories.length).toBeGreaterThan(0);
      for (const c of d.categories) expect(categories.has(c)).toBe(true);
      // Quranic items are references only; the app shows the bundled verified text.
      expect(Boolean(d.quran) !== Boolean(d.arabic), d.id).toBe(true);
    }
    for (const c of categories)
      expect(
        ADHKAR.some((d) => d.categories.includes(c)),
        c,
      ).toBe(true);
  });

  it('searches cities by name and country, ignoring accents', () => {
    expect(searchCities('sao')[0]!.name).toBe('São Paulo');
    expect(searchCities('lon')[0]!.name).toBe('London');
    expect(searchCities('pakistan').every((c) => c.cc === 'PK')).toBe(true);
    for (const city of CITIES) expect(Math.abs(city.lat) <= 90 && Math.abs(city.lng) <= 180).toBe(true);
  });
});

describe('following the location', () => {
  const mecca = { latitude: 21.4225, longitude: 39.8262 };
  const medina = { latitude: 24.4672, longitude: 39.6111 };

  it('measures distance', () => {
    expect(distanceKm(mecca, medina)).toBeGreaterThan(330);
    expect(distanceKm(mecca, medina)).toBeLessThan(345);
    expect(distanceKm(mecca, mecca)).toBe(0);
  });

  it('ignores GPS noise but notices a move or a new time zone', () => {
    const nearby = { latitude: mecca.latitude + 0.005, longitude: mecca.longitude };
    expect(hasMoved(null, mecca)).toBe(true);
    expect(hasMoved(mecca, nearby)).toBe(false);
    expect(hasMoved(mecca, medina)).toBe(true);
    expect(hasMoved({ ...mecca, tz: 'Asia/Riyadh' }, { ...nearby, tz: 'Asia/Dubai' })).toBe(true);
  });

  it('moves the Hijri day on at Maghrib', () => {
    const maghrib = new Date('2026-03-10T15:30:00Z');
    expect(hijriDayAt('2026-03-10', new Date('2026-03-10T15:29:00Z'), maghrib)).toBe('2026-03-10');
    expect(hijriDayAt('2026-03-10', new Date('2026-03-10T15:30:00Z'), maghrib)).toBe('2026-03-11');
    expect(hijriDayAt('2026-03-31', new Date('2026-03-31T20:00:00Z'), new Date('2026-03-31T16:00:00Z'))).toBe('2026-04-01');
    expect(hijriDayAt('2026-03-10', new Date(), null)).toBe('2026-03-10');
  });
});

describe('prayer times near the date line', () => {
  // Fiji (UTC+12), Samoa (UTC+13), Kiribati Line Islands (UTC+14) and Hawaii (UTC-10).
  const places = [
    { name: 'Suva', latitude: -18.1416, longitude: 178.4419, tz: 'Pacific/Fiji' },
    { name: 'Apia', latitude: -13.8333, longitude: -171.7667, tz: 'Pacific/Apia' },
    { name: 'Kiritimati', latitude: 1.87, longitude: -157.43, tz: 'Pacific/Kiritimati' },
    { name: 'Honolulu', latitude: 21.3069, longitude: -157.8583, tz: 'Pacific/Honolulu' },
    { name: 'Taveuni', latitude: -16.85, longitude: 179.97, tz: 'Pacific/Fiji' },
  ];

  it('gives every time on the requested day in the place’s own clock', () => {
    for (const place of places) {
      for (const day of ['2026-03-20', '2026-06-21', '2026-12-09']) {
        const t = prayerTimes(place, day, DEFAULT_PRAYER_SETTINGS)!;
        for (const name of ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib'] as const) {
          expect([place.name, day, name, dayInZone(t[name], place.tz)]).toEqual([place.name, day, name, day]);
        }
      }
    }
  });
});
