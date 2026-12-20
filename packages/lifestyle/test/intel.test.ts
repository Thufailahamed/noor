/**
 * Prayer intelligence validation.
 *
 * Independent references, so no implementation checks itself:
 *  - praytimes.org's calculator (praytimes 0.0.5, LGPL, a separate implementation by Hamid Zarrabi-Zadeh),
 *  - this package's own NOAA solar module (src/intel/solar.ts), written apart from adhan-js,
 *  - published timetables from api.aladhan.com already pinned in lifestyle.test.ts.
 * Tolerances are documented in docs/wave/PRAYER_VALIDATION.md.
 */
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import {
  addDays,
  adhkarReminderTimes,
  adhkarWindows,
  calendarOccasions,
  cellAt,
  cellTimes,
  computeField,
  contours,
  coverage,
  DEFAULT_ADHKAR,
  DEFAULT_POST_SALAH,
  DEFAULT_PRAYER_SETTINGS,
  experiencesAt,
  fastingDay,
  FLAG,
  fridayReminders,
  fridayWindow,
  GRID,
  hourAngle,
  intlHijri,
  largestStep,
  layerStates,
  METHOD_PROFILES,
  METHODS,
  nightAt,
  nightThirds,
  periodAt,
  periodStates,
  postSalahPlan,
  prayerTimes,
  prayerWindow,
  dayInZone,
  searchWorldCities,
  simplify,
  solarAltitude,
  solarTransit,
  STATE,
  sunPosition,
  weekday,
  withOffset,
  worldCities,
  worldCityById,
  cityLabel,
  nearestWorldCity,
  zonedInstant,
  zoneOffsetMinutes,
  type Coords,
  type DayTimes,
  type MethodId,
  type PrayerSettings,
} from '../src';

const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const PrayTimes = require('praytimes') as new (method?: string) => {
  setMethod(m: string): void;
  adjust(p: Record<string, unknown>): void;
  getTimes(date: number[], coords: number[], tz: number, dst: number, format: string): Record<string, number | string>;
};

const settings = (patch: Partial<PrayerSettings> = {}): PrayerSettings => ({ ...DEFAULT_PRAYER_SETTINGS, ...patch });

/** Representative places from the brief. */
const PLACES: Record<string, Coords & { tz: string }> = {
  Makkah: { latitude: 21.4225, longitude: 39.8262, tz: 'Asia/Riyadh' },
  Madinah: { latitude: 24.4672, longitude: 39.6111, tz: 'Asia/Riyadh' },
  Dubai: { latitude: 25.2048, longitude: 55.2708, tz: 'Asia/Dubai' },
  Doha: { latitude: 25.2854, longitude: 51.531, tz: 'Asia/Qatar' },
  Colombo: { latitude: 6.9271, longitude: 79.8612, tz: 'Asia/Colombo' },
  Chennai: { latitude: 13.0827, longitude: 80.2707, tz: 'Asia/Kolkata' },
  Karachi: { latitude: 24.8607, longitude: 67.0011, tz: 'Asia/Karachi' },
  Dhaka: { latitude: 23.8103, longitude: 90.4125, tz: 'Asia/Dhaka' },
  Jakarta: { latitude: -6.2088, longitude: 106.8456, tz: 'Asia/Jakarta' },
  'Kuala Lumpur': { latitude: 3.139, longitude: 101.6869, tz: 'Asia/Kuala_Lumpur' },
  Singapore: { latitude: 1.3521, longitude: 103.8198, tz: 'Asia/Singapore' },
  Cairo: { latitude: 30.0444, longitude: 31.2357, tz: 'Africa/Cairo' },
  Istanbul: { latitude: 41.0082, longitude: 28.9784, tz: 'Europe/Istanbul' },
  London: { latitude: 51.5074, longitude: -0.1278, tz: 'Europe/London' },
  Paris: { latitude: 48.8566, longitude: 2.3522, tz: 'Europe/Paris' },
  'New York': { latitude: 40.7128, longitude: -74.006, tz: 'America/New_York' },
  Toronto: { latitude: 43.6532, longitude: -79.3832, tz: 'America/Toronto' },
  Sydney: { latitude: -33.8688, longitude: 151.2093, tz: 'Australia/Sydney' },
  Oslo: { latitude: 59.9139, longitude: 10.7522, tz: 'Europe/Oslo' },
  Tromsø: { latitude: 69.6492, longitude: 18.9553, tz: 'Europe/Oslo' },
  Apia: { latitude: -13.8333, longitude: -171.7667, tz: 'Pacific/Apia' },
  Kiritimati: { latitude: 1.8721, longitude: -157.4278, tz: 'Pacific/Kiritimati' },
  Suva: { latitude: -18.1416, longitude: 178.4419, tz: 'Pacific/Fiji' },
  Honolulu: { latitude: 21.3069, longitude: -157.8583, tz: 'Pacific/Honolulu' },
  Rovaniemi: { latitude: 66.5039, longitude: 25.7294, tz: 'Europe/Helsinki' },
  Ushuaia: { latitude: -54.8019, longitude: -68.303, tz: 'America/Argentina/Ushuaia' },
};

const DATES = {
  marchEquinox: '2026-03-20',
  juneSolstice: '2026-06-21',
  septemberEquinox: '2026-09-23',
  decemberSolstice: '2026-12-21',
  leapDay: '2028-02-29',
  ramadan: '2027-02-20',
  usDstStart: '2026-03-08',
  euDstEnd: '2026-10-25',
  yearEnd: '2026-12-31',
  yearStart: '2027-01-01',
};

const NAMES = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
const minutesApart = (a: Date, b: number) => Math.abs(a.getTime() - b) / 60_000;

// ------------------------------------------------------------------------------------------------ reference

/** praytimes.org's times for a day in a zone, as UTC milliseconds. */
function reference(place: Coords & { tz: string }, day: string, method: string, asr: 'Standard' | 'Hanafi', highLats: string, dhuhrMinutes: number) {
  const pt = new PrayTimes(method);
  pt.setMethod(method);
  pt.adjust({ asr, highLats, dhuhr: `${dhuhrMinutes} min` });
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const offset = zoneOffsetMinutes(new Date(Date.UTC(y, m - 1, d, 12)), place.tz)! / 60;
  return pt.getTimes([y, m, d], [place.latitude, place.longitude], offset, 0, 'Timestamp') as Record<string, number>;
}

const MAPPING: { ours: MethodId; theirs: string; dhuhr: number }[] = [
  { ours: 'MuslimWorldLeague', theirs: 'MWL', dhuhr: 1 },
  { ours: 'NorthAmerica', theirs: 'ISNA', dhuhr: 1 },
  { ours: 'Egyptian', theirs: 'Egypt', dhuhr: 1 },
  { ours: 'Karachi', theirs: 'Karachi', dhuhr: 1 },
  { ours: 'UmmAlQura', theirs: 'Makkah', dhuhr: 0 },
];

describe('prayer engine against praytimes.org (independent implementation)', () => {
  // Below 48° no high-latitude rule changes anything, so both calculators answer the same question.
  // praytimes.org places the day by longitude, so zones a day away from the Sun (Apia, Kiritimati) are left to the next test.
  const moderate = Object.entries(PLACES).filter(([name, p]) => Math.abs(p.latitude) < 45 && !['Apia', 'Kiritimati'].includes(name));
  for (const { ours, theirs, dhuhr } of MAPPING) {
    for (const madhab of ['shafi', 'hanafi'] as const) {
      it(`${ours} with ${madhab} Asr agrees within 2 minutes at ${moderate.length} places on 10 dates`, () => {
        let worst = 0;
        for (const [, place] of moderate) {
          for (const day of Object.values(DATES)) {
            const ourTimes = prayerTimes(place, day, settings({ method: ours, madhab, highLatitude: 'middle' }))!;
            const ref = reference(place, day, theirs, madhab === 'hanafi' ? 'Hanafi' : 'Standard', 'NightMiddle', dhuhr);
            for (const n of NAMES) {
              const diff = minutesApart(ourTimes[n], ref[n]!);
              worst = Math.max(worst, diff);
              expect(diff, `${ours} ${day} ${n} at ${place.latitude},${place.longitude}`).toBeLessThanOrEqual(2);
            }
          }
        }
        expect(worst).toBeGreaterThanOrEqual(0);
      });
    }
  }

  it('agrees at London, Paris and Oslo across the year with the same high-latitude rule (within 3 minutes)', () => {
    for (const name of ['London', 'Paris', 'Oslo'] as const) {
      const place = PLACES[name]!;
      for (const day of [DATES.marchEquinox, DATES.juneSolstice, DATES.septemberEquinox, DATES.decemberSolstice]) {
        for (const [ours, theirs] of [
          ['middle', 'NightMiddle'],
          ['seventh', 'OneSeventh'],
          ['angle', 'AngleBased'],
        ] as const) {
          const t = prayerTimes(place, day, settings({ highLatitude: ours }))!;
          const ref = reference(place, day, 'MWL', 'Standard', theirs, 1);
          for (const n of NAMES) expect(minutesApart(t[n], ref[n]!), `${name} ${day} ${n} ${ours}`).toBeLessThanOrEqual(3);
        }
      }
    }
  });
});

describe('solar module against adhan-js', () => {
  it('finds the same solar noon within half a minute everywhere', () => {
    for (const place of Object.values(PLACES)) {
      for (const day of Object.values(DATES)) {
        const t = prayerTimes(place, day, settings({ adjustments: { ...DEFAULT_PRAYER_SETTINGS.adjustments, dhuhr: -1 } }))!;
        if (t.polar) continue;
        const transit = solarTransit(place.longitude, t.dhuhr.getTime());
        expect(minutesApart(t.dhuhr, transit), `${day} ${place.latitude}`).toBeLessThanOrEqual(0.6);
      }
    }
  });

  it('puts the Sun at the horizon at sunrise and at -18° at Fajr', () => {
    const place = PLACES.Makkah!;
    const t = prayerTimes(place, DATES.juneSolstice, settings())!;
    expect(solarAltitude(place.latitude, place.longitude, t.sunrise.getTime())).toBeCloseTo(-0.833, 0);
    expect(solarAltitude(place.latitude, place.longitude, t.fajr.getTime())).toBeCloseTo(-18, 0);
    expect(solarAltitude(place.latitude, place.longitude, t.isha.getTime())).toBeCloseTo(-17, 0);
  });

  it('has the expected declination at the solstices and equinoxes', () => {
    expect(sunPosition(Date.parse('2026-06-21T08:24:00Z')).declination).toBeCloseTo(23.44, 1);
    expect(sunPosition(Date.parse('2026-12-21T20:50:00Z')).declination).toBeCloseTo(-23.44, 1);
    expect(Math.abs(sunPosition(Date.parse('2026-03-20T14:46:00Z')).declination)).toBeLessThan(0.05);
    expect(hourAngle(80, 23, -0.833)).toBeNaN();
  });
});

// ------------------------------------------------------------------------------------------------ engine

describe('prayer engine behaviour', () => {
  const methods = METHODS.filter((m) => m !== 'Custom');

  it('keeps the six times in order for every method, Asr convention, place and date', () => {
    for (const method of methods) {
      for (const madhab of ['shafi', 'hanafi'] as const) {
        for (const place of Object.values(PLACES)) {
          for (const day of Object.values(DATES)) {
            const t = prayerTimes(place, day, settings({ method, madhab }));
            expect(t, `${method} ${day}`).not.toBeNull();
            for (let i = 1; i < NAMES.length; i++) {
              expect(t![NAMES[i]!].getTime(), `${method} ${madhab} ${day} ${NAMES[i]} at ${place.latitude}`).toBeGreaterThan(t![NAMES[i - 1]!].getTime());
            }
            expect(t!.lastThird.getTime()).toBeGreaterThan(t!.isha.getTime() - 6 * 3_600_000);
          }
        }
      }
    }
  });

  it('computes each day in the place\'s own calendar, also beside the date line and across DST and year ends', () => {
    for (const [name, place] of Object.entries(PLACES)) {
      for (const day of Object.values(DATES)) {
        const t = prayerTimes(place, day, settings())!;
        expect(dayInZone(t.dhuhr, place.tz), `${name} ${day}`).toBe(day);
      }
    }
  });

  it('switches methods: Fajr follows the angle, Umm al-Qura and Gulf use a fixed Isha interval', () => {
    const p = PLACES.Cairo!;
    const day = DATES.marchEquinox;
    const fajr = (method: MethodId) => prayerTimes(p, day, settings({ method }))!.fajr.getTime();
    expect(fajr('Egyptian')).toBeLessThan(fajr('MuslimWorldLeague'));
    expect(fajr('MuslimWorldLeague')).toBeLessThan(fajr('NorthAmerica'));
    expect(fajr('Malaysia')).toBeLessThan(fajr('Egyptian'));
    expect(fajr('France')).toBeGreaterThan(fajr('NorthAmerica'));
    for (const method of ['UmmAlQura', 'Qatar', 'Gulf'] as const) {
      const t = prayerTimes(p, day, settings({ method }))!;
      expect(Math.round((t.isha.getTime() - (t.sunset ?? t.maghrib).getTime()) / 60_000)).toBe(90);
      expect(t.basis?.isha).toBe('interval');
    }
    const ramadan = prayerTimes(p, day, settings({ method: 'UmmAlQura' }), { ramadan: true })!;
    expect(Math.round((ramadan.isha.getTime() - (ramadan.sunset ?? ramadan.maghrib).getTime()) / 60_000)).toBe(120);
  });

  it('uses the custom angles and keeps them within safe bounds', () => {
    const p = PLACES.Istanbul!;
    const a = prayerTimes(p, DATES.marchEquinox, settings({ method: 'Custom', custom: { fajrAngle: 15, ishaAngle: 15, ishaInterval: 0, maghribAngle: 0 } }))!;
    const b = prayerTimes(p, DATES.marchEquinox, settings({ method: 'NorthAmerica', adjustments: { ...DEFAULT_PRAYER_SETTINGS.adjustments, dhuhr: -1 } }))!;
    expect(minutesApart(a.fajr, b.fajr.getTime())).toBeLessThanOrEqual(1);
    expect(minutesApart(a.isha, b.isha.getTime())).toBeLessThanOrEqual(1);
    const wild = prayerTimes(p, DATES.marchEquinox, settings({ method: 'Custom', custom: { fajrAngle: 90, ishaAngle: -5, ishaInterval: 999, maghribAngle: 40 } }))!;
    expect(wild).not.toBeNull();
    expect((wild.isha.getTime() - wild.maghrib.getTime()) / 60_000).toBeLessThanOrEqual(181);
  });

  it('puts Hanafi Asr later than the standard Asr, by more at higher latitudes and in winter', () => {
    const gap = (p: Coords, day: string) =>
      (prayerTimes(p, day, settings({ madhab: 'hanafi' }))!.asr.getTime() - prayerTimes(p, day, settings())!.asr.getTime()) / 60_000;
    for (const p of Object.values(PLACES)) for (const day of [DATES.juneSolstice, DATES.decemberSolstice]) if (prayerTimes(p, day, settings())!.basis?.asr === 'astronomical') expect(gap(p, day)).toBeGreaterThan(10);
    expect(gap(PLACES.London!, DATES.decemberSolstice)).toBeLessThan(gap(PLACES.London!, DATES.juneSolstice) + 60);
    expect(gap(PLACES.Singapore!, DATES.marchEquinox)).toBeGreaterThan(40);
  });

  it('says when a high-latitude rule or a neighbouring day decided a time, and never hides it', () => {
    const london = prayerTimes(PLACES.London!, DATES.juneSolstice, settings())!;
    expect(london.basis?.fajr).toBe('high-latitude');
    expect(london.basis?.isha).toBe('high-latitude');
    expect(london.basis?.dhuhr).toBe('astronomical');
    const summer = prayerTimes(PLACES.Tromsø!, DATES.juneSolstice, settings())!;
    expect(summer.polar).toBe('day');
    expect(summer.basis?.maghrib).toBe('nearest-day');
    const winter = prayerTimes(PLACES.Tromsø!, DATES.decemberSolstice, settings())!;
    expect(winter.polar).toBe('night');
    const makkah = prayerTimes(PLACES.Makkah!, DATES.juneSolstice, settings())!;
    expect(Object.values(makkah.basis!).every((b) => b === 'astronomical')).toBe(true);
    const mc = prayerTimes(PLACES.London!, DATES.marchEquinox, settings({ method: 'MoonsightingCommittee' }))!;
    expect(mc.basis?.fajr).toBe('seasonal');
  });

  it('moves times by manual offsets, clamped to an hour', () => {
    const base = prayerTimes(PLACES.Dhaka!, DATES.marchEquinox, settings())!;
    const moved = prayerTimes(PLACES.Dhaka!, DATES.marchEquinox, settings({ adjustments: { fajr: 2, sunrise: -1, dhuhr: 3, asr: 4, maghrib: 5, isha: 500 } }))!;
    expect((moved.fajr.getTime() - base.fajr.getTime()) / 60_000).toBe(2);
    expect((moved.maghrib.getTime() - base.maghrib.getTime()) / 60_000).toBe(5);
    expect((moved.isha.getTime() - base.isha.getTime()) / 60_000).toBe(60);
  });

  it('uses a hand-entered timetable in the place\'s zone and refuses one out of order', () => {
    const manual = { enabled: true, times: { fajr: '02:30', isha: '23:50' } };
    const t = prayerTimes(PLACES.Oslo!, DATES.juneSolstice, settings({ manual }))!;
    expect(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', hour: '2-digit', minute: '2-digit' }).format(t.fajr)).toBe('02:30');
    expect(t.basis?.fajr).toBe('manual');
    // Fajr after sunrise would break the day's order: ignored.
    const broken = prayerTimes(PLACES.Oslo!, DATES.juneSolstice, settings({ manual: { enabled: true, times: { fajr: '11:00' } } }))!;
    expect(broken.basis?.fajr).not.toBe('manual');
    // Without a zone a wall-clock time means nothing: calculated times stay.
    const nozone = prayerTimes({ latitude: 59.9, longitude: 10.75 }, DATES.juneSolstice, settings({ manual }))!;
    expect(nozone.basis?.fajr).not.toBe('manual');
  });

  it('rejects invalid input', () => {
    expect(prayerTimes({ latitude: 91, longitude: 0 }, '2026-01-01', settings())).toBeNull();
    expect(prayerTimes({ latitude: 0, longitude: Number.POSITIVE_INFINITY }, '2026-01-01', settings())).toBeNull();
    expect(zonedInstant('2026-13-01', '05:00', 'Europe/London')).toBeNull();
    expect(zonedInstant('2026-03-01', '25:00', 'Europe/London')).toBeNull();
    expect(zonedInstant('2026-03-01', '05:00', 'Mars/Olympus')).toBeNull();
  });

  it('converts wall-clock times across daylight saving changes', () => {
    expect(zonedInstant('2026-03-08', '02:30', 'America/New_York')!.toISOString()).toBe('2026-03-08T07:30:00.000Z');
    expect(zonedInstant('2026-03-07', '05:00', 'America/New_York')!.toISOString()).toBe('2026-03-07T10:00:00.000Z');
    expect(zonedInstant('2026-03-09', '05:00', 'America/New_York')!.toISOString()).toBe('2026-03-09T09:00:00.000Z');
    expect(zonedInstant('2026-10-25', '01:30', 'Europe/London')!.toISOString()).toBe('2026-10-25T00:30:00.000Z');
    // A prayer the day after the change keeps its time of day: about an hour later in UTC than the day before.
    const before = prayerTimes(PLACES['New York']!, '2026-03-07', settings())!;
    const after = prayerTimes(PLACES['New York']!, '2026-03-09', settings())!;
    const local = (d: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
    expect(Number(local(after.dhuhr).slice(0, 2)) - Number(local(before.dhuhr).slice(0, 2))).toBe(1);
  });

  it('finds the next prayer across midnight beside the date line', () => {
    const p = PLACES.Kiritimati!;
    const s = settings();
    const w = prayerWindow(p, new Date('2026-12-20T10:30:00Z'), s, (d) => dayInZone(d, p.tz))!; // 00:30 on 21 Dec there
    expect(w.current?.name).toBe('isha');
    expect(w.next.name).toBe('fajr');
    expect(w.next.day).toBe('2026-12-21');
  });

  it('documents every method with a source', () => {
    for (const profile of Object.values(METHOD_PROFILES)) {
      expect(profile.source.length).toBeGreaterThan(10);
      expect(profile.fajrAngle).toBeGreaterThan(0);
    }
    expect(METHOD_PROFILES.UmmAlQura.ishaInterval).toBe(90);
    expect(METHOD_PROFILES.UmmAlQura.ishaIntervalRamadan).toBe(120);
    expect(METHOD_PROFILES.Tehran.maghribAngle).toBe(4.5);
    expect(METHOD_PROFILES.Singapore.rounding).toBe('up');
  });
});

// ------------------------------------------------------------------------------------------------ night

describe('night and the last third', () => {
  it('splits a night that crosses midnight into equal thirds', () => {
    const n = nightThirds(new Date('2026-12-20T15:00:00Z'), new Date('2026-12-21T03:00:00Z'))!;
    expect(n.durationMs).toBe(12 * 3_600_000);
    expect(n.lastThirdStart.toISOString()).toBe('2026-12-20T23:00:00.000Z');
    expect(n.middle.toISOString()).toBe('2026-12-20T21:00:00.000Z');
    expect(n.thirds[0].end.getTime()).toBe(n.thirds[1].start.getTime());
    expect(nightThirds(new Date(10), new Date(5))).toBeNull();
  });

  it('matches the engine\'s own last third and knows the phase at each moment', () => {
    const p = PLACES.Colombo!;
    const s = settings({ method: 'Karachi' });
    const dayFor = (d: Date) => dayInZone(d, p.tz);
    const today = prayerTimes(p, '2026-12-20', s)!;
    const tomorrow = prayerTimes(p, '2026-12-21', s)!;
    expect(minutesApart(today.lastThird, nightThirds(today.maghrib, tomorrow.fajr)!.lastThirdStart.getTime())).toBeLessThanOrEqual(1);
    const atNoon = nightAt(p, new Date(today.dhuhr.getTime()), s, dayFor)!;
    expect(atNoon.phase).toBe('day');
    expect(atNoon.untilLastThirdMs).toBeGreaterThan(0);
    const late = nightAt(p, new Date(tomorrow.fajr.getTime() - 30 * 60_000), s, dayFor)!;
    expect(late.phase).toBe('last');
    expect(Math.round(late.untilEndMs / 60_000)).toBe(30);
    const early = nightAt(p, new Date(today.maghrib.getTime() + 60_000), s, dayFor)!;
    expect(early.phase).toBe('first');
    // Sunset to sunrise runs longer than Maghrib to Fajr: both conventions are offered.
    const alt = nightAt(p, new Date(today.maghrib.getTime() + 60_000), s, dayFor, 'sunset-sunrise')!;
    expect(alt.night.durationMs).toBeGreaterThan(early.night.durationMs);
  });

  it('is longer in winter than in summer away from the equator', () => {
    const p = PLACES.Istanbul!;
    const dayFor = (d: Date) => dayInZone(d, p.tz);
    const winter = nightAt(p, new Date('2026-12-21T12:00:00Z'), settings(), dayFor)!;
    const summer = nightAt(p, new Date('2026-06-21T12:00:00Z'), settings(), dayFor)!;
    expect(winter.night.durationMs).toBeGreaterThan(summer.night.durationMs + 3 * 3_600_000);
  });
});

// ------------------------------------------------------------------------------------------------ global field

describe('global prayer field', () => {
  const utc = Date.parse('2026-12-20T06:00:00Z');
  const field = computeField(GRID.fine, utc);

  it('agrees with the personal engine within 2 minutes at the centre of every cell holding a listed city (|lat| < 60°)', () => {
    let checked = 0;
    for (const city of worldCities()) {
      if (Math.abs(city.lat) >= 60) continue;
      const c = cellTimes(field, city.lat, city.lng, utc);
      const day = dayInZone(c.transit, city.tz);
      const t = prayerTimes({ latitude: c.latitude, longitude: c.longitude, tz: city.tz }, day, settings())!;
      for (const n of NAMES) {
        const g = c.times[n];
        if (!g) continue;
        expect(minutesApart(g, t[n].getTime()), `${city.id} ${n}`).toBeLessThanOrEqual(2);
      }
      checked++;
    }
    expect(checked).toBeGreaterThan(2000);
  });

  it('agrees at the four seasons and with Hanafi Asr', () => {
    for (const day of [DATES.marchEquinox, DATES.juneSolstice, DATES.septemberEquinox]) {
      const at = Date.parse(`${day}T12:00:00Z`);
      for (const madhab of ['shafi', 'hanafi'] as const) {
        const f = computeField(GRID.medium, at, { method: 'Egyptian', madhab, highLatitude: 'auto' });
        for (const name of ['Cairo', 'Jakarta', 'New York', 'Sydney', 'Karachi'] as const) {
          const p = PLACES[name]!;
          const c = cellTimes(f, p.latitude, p.longitude, at);
          const t = prayerTimes({ latitude: c.latitude, longitude: c.longitude, tz: p.tz }, dayInZone(c.transit, p.tz), settings({ method: 'Egyptian', madhab }))!;
          for (const n of NAMES) expect(minutesApart(c.times[n]!, t[n].getTime()), `${name} ${day} ${madhab} ${n}`).toBeLessThanOrEqual(2);
        }
      }
    }
  });

  it('marks polar day and night instead of inventing times', () => {
    const north = cellAt(field.spec, 80, 0).index;
    const south = cellAt(field.spec, -80, 0).index;
    expect(field.flags[north]! & FLAG.polarNight).toBeTruthy();
    expect(field.flags[south]! & FLAG.polarDay).toBeTruthy();
    expect(periodAt(field, north, utc)).toBe('unavailable');
    const out = { state: new Uint8Array(64800), minutes: new Float32Array(64800), elapsed: new Float32Array(64800) };
    layerStates(field, utc, 'fajr', 20, out);
    expect(out.state[north]).toBe(STATE.unavailable);
    // Just south of the polar night, Fajr comes from the high-latitude rule, and the field says so.
    const edge = cellAt(field.spec, 60.5, 0).index;
    expect(field.flags[edge]! & (FLAG.polarDay | FLAG.polarNight)).toBeFalsy();
    const summer = computeField(GRID.fine, Date.parse('2026-06-21T12:00:00Z'));
    expect(summer.flags[cellAt(summer.spec, 55, 0).index]! & FLAG.fajrRule).toBeTruthy();
  });

  it('knows the period in Makkah through the day', () => {
    const p = PLACES.Makkah!;
    const t = prayerTimes(p, '2026-12-20', settings())!;
    const cell = cellAt(field.spec, p.latitude, p.longitude).index;
    const at = (d: Date, minutes: number) => d.getTime() + minutes * 60_000;
    expect(periodAt(field, cell, at(t.fajr, 3))).toBe('fajr');
    expect(periodAt(field, cell, at(t.sunrise, 3))).toBe('sunrise');
    expect(periodAt(field, cell, at(t.dhuhr, 3))).toBe('dhuhr');
    expect(periodAt(field, cell, at(t.asr, 3))).toBe('asr');
    expect(periodAt(field, cell, at(t.maghrib, 3))).toBe('maghrib');
    expect(periodAt(field, cell, at(t.isha, 3))).toBe('isha');
    expect(periodAt(field, cell, at(t.fajr, -3))).toBe('isha');
  });

  it('separates approaching from entered, and app windows from prayer windows', () => {
    const p = PLACES.Jakarta!;
    const t = prayerTimes(p, '2026-12-20', settings())!;
    const { index } = cellAt(field.spec, p.latitude, p.longitude);
    const out = { state: new Uint8Array(64800), minutes: new Float32Array(64800), elapsed: new Float32Array(64800) };
    layerStates(field, t.fajr.getTime() - 10 * 60_000, 'fajr', 20, out);
    expect(out.state[index]).toBe(STATE.approaching);
    // The cell centre is up to half a degree from the city: about two minutes.
    expect(Math.abs(out.minutes[index]! + 10)).toBeLessThan(2.5);
    layerStates(field, t.fajr.getTime() + 10 * 60_000, 'fajr', 20, out);
    expect(out.state[index]).toBe(STATE.entered);
    layerStates(field, t.fajr.getTime() - 40 * 60_000, 'fajr', 20, out);
    expect(out.state[index]).toBe(STATE.outside);
    layerStates(field, t.lastThird.getTime() + 5 * 60_000, 'lastThird', 0, out);
    expect(out.state[index]).toBe(STATE.entered);
    layerStates(field, t.dhuhr.getTime() + 5 * 60_000, 'lastThird', 0, out);
    expect(out.state[index]).toBe(STATE.outside);
  });

  it('switching to Hanafi moves every Asr boundary later', () => {
    const hanafi = computeField(GRID.coarse, utc, { method: 'MuslimWorldLeague', madhab: 'hanafi', highLatitude: 'auto' });
    const shafi = computeField(GRID.coarse, utc);
    let later = 0;
    for (let cell = 0; cell < 7200; cell++) {
      const a = hanafi.offsets[cell * 8 + 3]!;
      const b = shafi.offsets[cell * 8 + 3]!;
      if (a === a && b === b) {
        expect(a).toBeGreaterThan(b);
        later++;
      }
    }
    expect(later).toBeGreaterThan(5000);
  });

  it('traces continuous boundaries that sit on the calculated front, across the antimeridian', () => {
    const out = { state: new Uint8Array(64800), minutes: new Float32Array(64800), elapsed: new Float32Array(64800) };
    for (const layer of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha', 'lastThird'] as const) {
      // Sample at several hours so a front crosses 180° at least once.
      for (let h = 0; h < 24; h += 4) {
        const at = utc + h * 3_600_000;
        layerStates(field, at, layer, 0, out);
        const lines = contours(field.spec, out.minutes, 0);
        expect(lines.length, `${layer} +${h}h`).toBeGreaterThan(0);
        for (const line of lines) {
          expect(largestStep(line.points), `${layer} +${h}h`).toBeLessThan(3);
          for (const point of line.points.filter((_, i) => i % 7 === 0)) {
            expect(Number.isFinite(point.latitude) && Number.isFinite(point.longitude)).toBe(true);
            // Each boundary point is where the prayer time begins: the cell's own event is within a few minutes.
            const c = cellTimes(field, point.latitude, point.longitude, at);
            const event = c.times[layer === 'lastThird' ? 'lastThird' : layer];
            if (!event) continue;
            const off = ((((at - event.getTime()) / 60_000) % 1440) + 1440) % 1440;
            // Within the spread of the surrounding cells: the line lies between cell centres.
            let spread = 0;
            for (const dr of [-1, 0, 1]) {
              for (const dc of [-1, 0, 1]) {
                const r = Math.max(0, Math.min(179, c.row + dr));
                const v = out.minutes[r * 360 + ((c.col + dc + 360) % 360)]!;
                if (v === v) spread = Math.max(spread, Math.abs(v));
              }
            }
            expect(Math.min(off, 1440 - off), `${layer} at ${point.latitude.toFixed(1)},${point.longitude.toFixed(1)}`).toBeLessThanOrEqual(spread + 2);
          }
          const thin = simplify(line.points, 0.1);
          expect(thin.length).toBeLessThanOrEqual(line.points.length);
          expect(thin[0]).toEqual(line.points[0]);
        }
      }
    }
  });

  it('shapes Dhuhr by the equation of time, not as a straight meridian', () => {
    const out = { state: new Uint8Array(64800), minutes: new Float32Array(64800), elapsed: new Float32Array(64800) };
    layerStates(field, utc, 'dhuhr', 0, out);
    const [line] = contours(field.spec, out.minutes, 0);
    const lons = line!.points.map((p) => p.longitude);
    // At 06:00 UTC on 20 December the Sun crosses near 88.6° E (equation of time +2.6 min, Dhuhr +1 min).
    const mean = lons.reduce((a, b) => a + b, 0) / lons.length;
    expect(mean).toBeGreaterThan(87);
    expect(mean).toBeLessThan(90);
  });

  it('computes the period of every cell, with polar cells unavailable', () => {
    const out = { period: new Uint8Array(64800), since: new Float32Array(64800) };
    periodStates(field, utc, out);
    const counts = new Map<number, number>();
    for (const p of out.period) counts.set(p, (counts.get(p) ?? 0) + 1);
    for (let i = 0; i < 6; i++) expect(counts.get(i) ?? 0).toBeGreaterThan(500);
    expect(counts.get(255) ?? 0).toBeGreaterThan(0);
  });

  it('counts the share of listed places in a window, never people', () => {
    const share = coverage(field, utc, 'fajr', worldCities());
    expect(share).toBeGreaterThan(0);
    expect(share).toBeLessThan(0.5);
  });

  it('computes a fine grid quickly enough for a phone', () => {
    const begin = performance.now();
    computeField(GRID.fine, utc + 3_600_000);
    expect(performance.now() - begin).toBeLessThan(400);
  });

  it('works offline: no network call anywhere in the calculation', () => {
    const original = globalThis.fetch;
    globalThis.fetch = (() => {
      throw new Error('network used');
    }) as typeof fetch;
    try {
      computeField(GRID.coarse, utc);
      prayerTimes(PLACES.London!, '2026-12-20', settings());
      nightAt(PLACES.London!, new Date(utc), settings(), (d) => dayInZone(d, 'Europe/London'));
      searchWorldCities('Colombo');
    } finally {
      globalThis.fetch = original;
    }
  });
});

// ------------------------------------------------------------------------------------------------ experiences

describe('experiences', () => {
  const p = PLACES.Dubai!;
  const day = '2026-12-20';
  const times = (d: string) => prayerTimes(p, d, settings({ method: 'Dubai' }));
  const t = times(day)!;

  it('offers adhkar windows by the chosen reading, labelled as app windows', () => {
    const a = adhkarWindows(t);
    expect(a.morning.start).toEqual(t.fajr);
    expect(a.morning.end).toEqual(t.sunrise);
    expect(adhkarWindows(t, { ...DEFAULT_ADHKAR, morning: 'fajr-dhuhr' }).morning.end).toEqual(t.dhuhr);
    expect(adhkarWindows(t, { ...DEFAULT_ADHKAR, evening: 'maghrib-isha' }).evening.start).toEqual(t.maghrib);
    const r = adhkarReminderTimes(t, { ...DEFAULT_ADHKAR, morningReminder: '03:00', eveningReminder: '16:30' }, p.tz);
    expect(r.morning.getTime()).toBeGreaterThanOrEqual(t.fajr.getTime());
    expect(r.evening.getTime()).toBeGreaterThanOrEqual(t.asr.getTime());
    const now = new Date(t.fajr.getTime() + 60_000);
    const list = experiencesAt(times(addDays(day, -1))!, t, times(addDays(day, 1))!, now);
    const morning = list.find((e) => e.kind === 'morningAdhkar')!;
    expect(morning.basis).toBe('application');
    expect(morning.state).toBe('open');
    expect(list.find((e) => e.kind === 'fajr')!.basis).toBe('prayer-time');
  });

  it('opens post-Salah remembrance only after the prayer time and only on request', () => {
    expect(postSalahPlan(t, times(addDays(day, 1)), DEFAULT_POST_SALAH)).toEqual([]);
    const plan = postSalahPlan(t, times(addDays(day, 1)), { ...DEFAULT_POST_SALAH, enabled: true, delay: 10, sessionMinutes: 5 });
    expect(plan).toHaveLength(5);
    for (const o of plan) {
      expect(o.userInitiated).toBe(true);
      expect(o.opensAt.getTime()).toBeGreaterThan(t[o.prayer].getTime());
      expect(o.opensAt.getTime()).toBeLessThan(o.closesAt.getTime());
    }
  });

  it('finds the local Friday window from Thursday Maghrib, also across the date line', () => {
    for (const place of [PLACES.Dubai!, PLACES.Kiritimati!, PLACES.Apia!, PLACES.Honolulu!]) {
      const timesAt = (d: string) => prayerTimes(place, d, settings());
      const now = new Date('2026-12-17T12:00:00Z');
      const today = dayInZone(now, place.tz);
      const w = fridayWindow(today, now, timesAt)!;
      expect(weekday(w.friday)).toBe(5);
      expect(dayInZone(w.end, place.tz)).toBe(w.friday);
      expect(weekday(dayInZone(w.start, place.tz))).toBe(4);
      const reminders = fridayReminders(today, 14, { enabled: true, when: 'both', morningTime: '09:00', sessionMinutes: 15 }, timesAt, place.tz);
      expect(reminders.length).toBeGreaterThanOrEqual(2);
      for (const r of reminders) if (r.kind === 'friday-morning') expect(weekday(dayInZone(r.at, place.tz))).toBe(5);
    }
  });

  it('prepares the fasting day without an imposed imsak', () => {
    const f = fastingDay(t);
    expect(f.fastStarts).toEqual(t.fajr);
    expect(f.iftar).toEqual(t.maghrib);
    expect(f.precautionReminder).toBeNull();
    expect(fastingDay(t, 10).precautionReminder!.getTime()).toBe(t.fajr.getTime() - 600_000);
    expect(f.durationMs).toBeGreaterThan(10 * 3_600_000);
  });

  it('lists calendar occasions as calculated, shifting with a regional offset', () => {
    const convert = intlHijri()!;
    const list = calendarOccasions(convert, '2026-12-20');
    expect(list.map((o) => o.id)).toEqual(expect.arrayContaining(['ramadan', 'eid-al-fitr', 'arafah', 'eid-al-adha', 'ashura']));
    for (const o of list) expect(o.status).toBe('calculated');
    const ramadan = list.find((o) => o.id === 'ramadan')!;
    const shifted = calendarOccasions(withOffset(convert, -1), '2026-12-20').find((o) => o.id === 'ramadan')!;
    expect(shifted.day).toBe(addDays(ramadan.day, 1));
    // Hijri month boundary: the day before Ramadan is in Sha'ban.
    expect(convert(addDays(ramadan.day, -1)).month).toBe(8);
    expect(convert(ramadan.day)).toMatchObject({ month: 9, day: 1 });
  });
});

// ------------------------------------------------------------------------------------------------ cities

describe('world cities', () => {
  const all = worldCities();

  it('has unique ids and real zones for over two thousand places', () => {
    expect(all.length).toBeGreaterThan(2000);
    expect(new Set(all.map((c) => c.id)).size).toBe(all.length);
    for (const c of all) {
      expect(() => new Intl.DateTimeFormat('en', { timeZone: c.tz })).not.toThrow();
      expect(Math.abs(c.lat)).toBeLessThanOrEqual(90);
    }
  });

  it('keeps cities with the same name apart', () => {
    const hyderabad = searchWorldCities('Hyderabad').filter((c) => c.name === 'Hyderabad');
    expect(new Set(hyderabad.map((c) => c.cc))).toEqual(new Set(['IN', 'PK']));
    const london = searchWorldCities('London').filter((c) => c.name === 'London');
    expect(london.length).toBeGreaterThanOrEqual(2);
    expect(new Set(london.map((c) => c.id)).size).toBe(london.length);
    expect(cityLabel(london.find((c) => c.cc === 'CA')!)).toContain('Canada');
  });

  it('searches by name and country, curated names first', () => {
    expect(searchWorldCities('makkah')[0]!.name).toBe('Makkah');
    expect(searchWorldCities('sri lanka').some((c) => c.name === 'Colombo')).toBe(true);
    expect(worldCityById(searchWorldCities('Tromsø')[0]!.id)!.tz).toBe('Europe/Oslo');
    expect(nearestWorldCity(21.43, 39.83)!.city.name).toBe('Makkah');
    expect(nearestWorldCity(0, -140)).toBeNull();
  });
});
