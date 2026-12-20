import { describe, expect, it } from 'vitest';
import {
  ALL_DUAS, DEFAULT_PRAYER_SETTINGS, DUA_CATALOG, buildReadingPlan, canPublish, computeDayTimes, hijriConverter, hijriInfo, lastTenNights, nextEids, nextPrayer, planProgress,
  qiblaFor, ramadanContext, ramadanDates, type PrayerSettings,
} from '../src/index';

const settings = (over: Partial<PrayerSettings> = {}): PrayerSettings => ({
  method: 'MuslimWorldLeague', madhab: 'shafi', highLatitude: 'auto',
  adjustments: { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 }, ...over,
});

describe('Salah calculations', () => {
  it('matches a third-party reference fixture for Makkah (Umm al-Qura, Ramadan) within 3 minutes', () => {
    // Reference: Aladhan API /v1/timings 2026-03-01, Makkah 21.4225,39.8262, method=4 (Umm al-Qura), Asia/Riyadh.
    const r = computeDayTimes({ latitude: 21.4225, longitude: 39.8262, tz: 'Asia/Riyadh' }, '2026-03-01', settings({ method: 'UmmAlQura' }), { ramadan: true, hour12: true });
    expect(r).not.toBeNull();
    const minutes = (s: string) => { const m = /(\d+):(\d+) (AM|PM)/.exec(s)!; let h = Number(m[1]) % 12; if (m[3] === 'PM') h += 12; return h * 60 + Number(m[2]); };
    const ref = { fajr: [5, 25], sunrise: [6, 41], dhuhr: [12, 33], asr: [15, 54], maghrib: [18, 25], isha: [20, 25] } as const;
    for (const [name, [h, m]] of Object.entries(ref)) {
      expect(Math.abs(minutes(r!.times.formatted[name as 'fajr']) - (h * 60 + m))).toBeLessThanOrEqual(3);
    }
  });

  it('matches an ISNA Hanafi reference fixture in New York with daylight-saving time', () => {
    // Reference: Aladhan API 2026-07-15, New York 40.7128,-74.0060, method=2 (ISNA), school=1 (Hanafi).
    const r = computeDayTimes({ latitude: 40.7128, longitude: -74.006, tz: 'America/New_York' }, '2026-07-15', settings({ method: 'NorthAmerica', madhab: 'hanafi' }), { hour12: true });
    expect(r).not.toBeNull();
    const minutes = (s: string) => { const m = /(\d+):(\d+) (AM|PM)/.exec(s)!; let h = Number(m[1]) % 12; if (m[3] === 'PM') h += 12; return h * 60 + Number(m[2]); };
    const ref = { fajr: [4, 3], sunrise: [5, 38], dhuhr: [13, 2], asr: [18, 12], maghrib: [20, 26], isha: [22, 1] } as const;
    for (const [name, [h, m]] of Object.entries(ref)) {
      expect(Math.abs(minutes(r!.times.formatted[name as 'fajr']) - (h * 60 + m))).toBeLessThanOrEqual(3);
    }
  });

  it('makes Asr later under the Hanafi preference and respects manual adjustments', () => {
    const coords = { latitude: 40.7128, longitude: -74.006, tz: 'America/New_York' };
    const shafi = computeDayTimes(coords, '2026-07-15', settings({ method: 'NorthAmerica', madhab: 'shafi' }))!;
    const hanafi = computeDayTimes(coords, '2026-07-15', settings({ method: 'NorthAmerica', madhab: 'hanafi' }))!;
    expect(Date.parse(hanafi.times.times.asr)).toBeGreaterThan(Date.parse(shafi.times.times.asr));
    const adjusted = computeDayTimes(coords, '2026-07-15', settings({ method: 'NorthAmerica', adjustments: { fajr: 5, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: -3 } }))!;
    expect(Date.parse(adjusted.times.times.fajr) - Date.parse(shafi.times.times.fajr)).toBe(5 * 60_000);
    expect(Date.parse(adjusted.times.times.isha) - Date.parse(shafi.times.times.isha)).toBe(-3 * 60_000);
  });

  it('resolves high-latitude times instead of returning null and gives a next prayer', () => {
    const coords = { latitude: 69.6492, longitude: 18.9553, tz: 'Europe/Oslo' };
    for (const rule of ['auto', 'middle', 'seventh', 'angle'] as const) {
      const r = computeDayTimes(coords, '2026-06-21', settings({ highLatitude: rule }));
      expect(r).not.toBeNull();
      expect(Date.parse(r!.times.times.fajr)).toBeLessThan(Date.parse(r!.times.times.maghrib));
    }
    const now = new Date('2026-03-01T12:35:00Z');
    const next = nextPrayer({ latitude: 21.4225, longitude: 39.8262, tz: 'Asia/Riyadh' }, now, settings({ method: 'UmmAlQura' }));
    expect(next).not.toBeNull();
    expect(next!.name).toBe('asr');
    expect(next!.countdownSeconds).toBeGreaterThan(0);
  });

  it('keeps calculation defaults explicit and never infers a madhab from location', () => {
    expect(DEFAULT_PRAYER_SETTINGS).toMatchObject({ method: 'MuslimWorldLeague', madhab: 'shafi', highLatitude: 'auto' });
    const coords = { latitude: 21.4225, longitude: 39.8262, tz: 'Asia/Riyadh' };
    const makkahShafi = computeDayTimes(coords, '2026-03-01', settings({ method: 'UmmAlQura' }))!;
    const makkahHanafi = computeDayTimes(coords, '2026-03-01', settings({ method: 'UmmAlQura', madhab: 'hanafi' }))!;
    // Even in Makkah, madhab only changes when the person explicitly chooses it.
    expect(makkahHanafi.madhab).toBe('hanafi');
    expect(Date.parse(makkahHanafi.times.times.asr)).toBeGreaterThan(Date.parse(makkahShafi.times.times.asr));
    expect(Date.parse(makkahHanafi.times.times.fajr)).toBe(Date.parse(makkahShafi.times.times.fajr));
  });
});

describe('Qibla and Hijri calendar', () => {
  it('matches widely published qibla directions from several cities', () => {
    const fixtures = [
      { name: 'London', coords: { latitude: 51.5074, longitude: -0.1278 }, expected: 119, tolerance: 1.5 },
      { name: 'New York', coords: { latitude: 40.7128, longitude: -74.006 }, expected: 58.5, tolerance: 1.5 },
      { name: 'Jakarta', coords: { latitude: -6.2088, longitude: 106.8456 }, expected: 295.2, tolerance: 1.5 },
      { name: 'Cairo', coords: { latitude: 30.0444, longitude: 31.2357 }, expected: 136.1, tolerance: 1.5 },
    ];
    for (const f of fixtures) {
      const q = qiblaFor(f.coords);
      expect(Math.abs(q.bearingRounded - f.expected)).toBeLessThanOrEqual(f.tolerance);
      expect(q.distanceKm).toBeGreaterThan(0);
      expect(q.limitations).toContain('magnetometer');
    }
  });

  it('calculates Umm al-Qura and arithmetic dates with a bounded local offset', () => {
    const makkah = hijriInfo('2026-03-01', 'umm_al_qura', 0);
    expect(makkah.hijri).toEqual({ year: 1447, month: 9, day: 12 });
    expect(makkah.formatted).toBe('12 Ramadan 1447 AH');
    const arithmetic = hijriInfo('2026-02-18', 'arithmetic', 0);
    expect(arithmetic.hijri).toEqual({ year: 1447, month: 9, day: 1 });
    const shifted = hijriConverter('arithmetic', 1).convert('2026-02-18');
    expect(shifted).toEqual({ year: 1447, month: 9, day: 2 });
    expect(hijriConverter('arithmetic', 99).convert('2026-02-18')).toEqual(hijriConverter('arithmetic', 3).convert('2026-02-18'));
  });

  it('derives Ramadan and Eid dates from the converter, never hardcoded Gregorian dates', () => {
    const ctx = ramadanContext('2026-02-20', 'umm_al_qura', 0);
    expect(ctx.phase).toBe('during');
    expect(ctx.dayNumber).toBe(3);
    expect(ctx.dates.year).toBe(1447);
    const dates = ramadanDates(hijriConverter('umm_al_qura', 0).convert, 1447);
    expect(dates.start).toBe('2026-02-18');
    expect([29, 30]).toContain(dates.length);
    const nights = lastTenNights(dates, '2026-03-10');
    expect(nights[0]!.night).toBe(21);
    expect(nights.some((n) => n.odd)).toBe(true);
    const eids = nextEids('2026-02-20', 'umm_al_qura', 0);
    expect(eids[0]).toMatchObject({ kind: 'eid_al_fitr', name: 'Eid al-Fitr' });
    expect(eids[0]!.notice).toContain('moon sighting');
  });
});

describe('Quran plans, review workflow and privacy', () => {
  it('recomputes flexible reading plans when dates change', () => {
    const week = buildReadingPlan({ kind: 'surah', surah: 2, startDay: '2026-01-01', endDay: '2026-01-07' })!;
    expect(week.totalAyahs).toBe(286);
    expect(week.dailyTargetAyahs).toBe(41);
    expect(week.totalDays).toBe(7);
    const fortnight = buildReadingPlan({ kind: 'surah', surah: 2, startDay: '2026-01-01', endDay: '2026-01-14' })!;
    expect(fortnight.dailyTargetAyahs).toBe(21);
    expect(planProgress(fortnight, 41).percent).toBe(14);
    const juz = buildReadingPlan({ kind: 'juz', juz: 30, startDay: '2026-01-01', endDay: '2026-01-10' })!;
    expect(juz.totalAyahs).toBe(564);
    const khatam = buildReadingPlan({ kind: 'khatam', startDay: '2026-01-01', endDay: '2026-03-31' })!;
    expect(khatam.totalAyahs).toBe(6236);
    expect(khatam.rangeLabel).toContain('not an individual khatm');
    expect(buildReadingPlan({ kind: 'surah', surah: 999, startDay: '2026-01-01', endDay: '2026-01-07' })).toBeNull();
  });

  it('gates publication by content type, source and approval level', () => {
    const base = { sourceId: 'tanzil', hasCitationOrBody: true, workflowStatus: 'published' as const };
    expect(canPublish({ ...base, contentType: 'quran_text', approvalKind: 'source_integrity' }).ok).toBe(true);
    expect(canPublish({ ...base, contentType: 'quran_text', approvalKind: 'editorial' }).ok).toBe(false);
    expect(canPublish({ ...base, contentType: 'marriage_lesson', approvalKind: 'scholarly' }).ok).toBe(true);
    expect(canPublish({ ...base, contentType: 'marriage_lesson', approvalKind: 'source_verification' })).toEqual({ ok: false, reason: 'requires_scholarly' });
    expect(canPublish({ ...base, contentType: 'pilgrimage_guide', approvalKind: 'editorial' }).ok).toBe(false);
    expect(canPublish({ ...base, contentType: 'zakat_education', approvalKind: 'scholarly' }).ok).toBe(true);
    expect(canPublish({ ...base, contentType: 'dua', approvalKind: 'source_verification' }).ok).toBe(true);
    expect(canPublish({ ...base, sourceId: null, contentType: 'dua', approvalKind: 'scholarly' }).ok).toBe(false);
    expect(canPublish({ ...base, contentType: 'reflection', approvalKind: 'editorial', correctionRequired: true }).ok).toBe(false);
    expect(canPublish({ ...base, contentType: 'reflection', approvalKind: 'editorial', workflowStatus: 'approved' }).ok).toBe(false);
  });

  it('keeps dua and dhikr catalogues sourced and transparent about scholarly review', () => {
    expect(DUA_CATALOG.length).toBeGreaterThan(100);
    expect(DUA_CATALOG.every((d) => d.source.length > 3)).toBe(true);
    expect(DUA_CATALOG.filter((d) => d.kind === 'quranic').every((d) => d.arabic === null && (d.quran?.length ?? 0) > 0)).toBe(true);
    expect(DUA_CATALOG.filter((d) => d.kind === 'transmitted').every((d) => Boolean(d.arabic))).toBe(true);
    expect(DUA_CATALOG.filter((d) => d.spouseRelevant).length).toBeGreaterThan(30);
    expect(ALL_DUAS.length).toBe(DUA_CATALOG.length);
  });
});
