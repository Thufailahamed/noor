import {
  addDays,
  cellAt,
  computeField,
  DEFAULT_PRAYER_SETTINGS,
  GRID,
  prayerTimes,
  REFERENCE_PROFILE,
  weekday,
  worldCities,
  type DayTimes,
} from '@noor/lifestyle';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = new Map<string, string>();
vi.mock('expo-sqlite/kv-store', () => ({
  default: {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
    removeItem: (k: string) => void storage.delete(k),
  },
}));
vi.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));

import { prayerIntelAr, prayerIntelEn } from '../src/i18n-prayer-intel';
import { prayerDiagnostics } from '../src/wave/prayer/diagnostics';
import { adjustedNames, placeReport, solarZone, zoneFor } from '../src/wave/prayer/place';
import { composeScene, LAYER_COLOR, resolveLayer, type PrayerView } from '../src/wave/prayer/scene';
import { exploredAt, RANGE_MS, seasonDates, useExploredTime } from '../src/wave/prayer/time';
import { DEFAULT_GLOBAL_PRAYER, EXPLORER_LIMIT, mergeWave, useWave } from '../src/wave/store';
import { dedupeReminders, planWorshipReminders, type WorshipInput } from '../src/worship-reminders';
import { DEFAULT_REMINDERS } from '../src/store';

const MAKKAH = { latitude: 21.4225, longitude: 39.8262, tz: 'Asia/Riyadh' };
const LONDON = { latitude: 51.5074, longitude: -0.1278, tz: 'Europe/London' };
const TROMSO = { latitude: 69.6492, longitude: 18.9553, tz: 'Europe/Oslo' };

const view = (over: Partial<PrayerView> = {}): PrayerView => ({
  layer: 'all',
  intensity: 1,
  regions: true,
  boundaries: true,
  upcoming: true,
  approachMinutes: 20,
  reduced: false,
  tolerance: 0.15,
  ...over,
});

const distanceDeg = (a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) => {
  const r = Math.PI / 180;
  const h = Math.sin(((b.latitude - a.latitude) * r) / 2) ** 2 + Math.cos(a.latitude * r) * Math.cos(b.latitude * r) * Math.sin(((b.longitude - a.longitude) * r) / 2) ** 2;
  return (2 * Math.asin(Math.sqrt(h))) / r;
};

const toV = (p: { latitude: number; longitude: number }) => {
  const r = Math.PI / 180;
  return [Math.cos(p.latitude * r) * Math.cos(p.longitude * r), Math.cos(p.latitude * r) * Math.sin(p.longitude * r), Math.sin(p.latitude * r)] as const;
};
const alongGreatCircles = (path: readonly { latitude: number; longitude: number }[]) => {
  const out: { latitude: number; longitude: number }[] = [];
  for (let i = 1; i < path.length; i++) {
    const a = toV(path[i - 1]!);
    const b = toV(path[i]!);
    for (let k = 0; k <= 40; k++) {
      const f = k / 40;
      const v = [a[0] * (1 - f) + b[0] * f, a[1] * (1 - f) + b[1] * f, a[2] * (1 - f) + b[2] * f];
      const n = Math.hypot(v[0]!, v[1]!, v[2]!);
      out.push({ latitude: (Math.asin(v[2]! / n) * 180) / Math.PI, longitude: (Math.atan2(v[1]!, v[0]!) * 180) / Math.PI });
    }
  }
  return out;
};

describe('global prayer picture', () => {
  const day = '2026-03-20';
  const makkah = prayerTimes(MAKKAH, day, DEFAULT_PRAYER_SETTINGS)!;
  const field = computeField(GRID.medium, makkah.maghrib.getTime(), REFERENCE_PROFILE);
  const pixel = (scene: ReturnType<typeof composeScene>, p: { latitude: number; longitude: number }) => {
    const { index } = cellAt(field.spec, p.latitude, p.longitude);
    return Array.from(scene.field.pixels.slice(index * 4, index * 4 + 4));
  };

  it('draws a texture over the whole grid, premultiplied, with lines from calculated times', () => {
    const scene = composeScene(field, makkah.maghrib.getTime() + 2 * 60_000, view());
    expect(scene.field.width).toBe(GRID.medium.cols);
    expect(scene.field.height).toBe(GRID.medium.rows);
    expect(scene.field.pixels.length).toBe(GRID.medium.cols * GRID.medium.rows * 4);
    for (let i = 0; i < scene.field.pixels.length; i += 4) {
      const a = scene.field.pixels[i + 3]!;
      expect(Math.max(scene.field.pixels[i]!, scene.field.pixels[i + 1]!, scene.field.pixels[i + 2]!)).toBeLessThanOrEqual(a + 1);
    }
    expect(scene.overlays.length).toBeGreaterThan(4);
    for (const o of scene.overlays) {
      expect(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']).toContain(o.kind);
      for (const p of o.path) {
        expect(Math.abs(p.latitude)).toBeLessThanOrEqual(90);
        expect(Math.abs(p.longitude)).toBeLessThanOrEqual(180);
      }
    }
    expect(scene.cities.total).toBe(worldCities().length);
  });

  it('places the Maghrib line through Makkah at Makkah’s Maghrib', () => {
    const scene = composeScene(field, makkah.maghrib.getTime(), view({ layer: 'maghrib' }));
    // The renderer joins path points along great circles, so the drawn line is sampled the same way.
    const line = scene.overlays.filter((o) => o.kind === 'maghrib' && (o.width ?? 0) > 3).flatMap((o) => alongGreatCircles(o.path));
    const nearest = Math.min(...line.map((p) => distanceDeg(p, MAKKAH)));
    // One medium cell is 1.5°; the line passes within about a cell of the city.
    expect(nearest).toBeLessThan(2);
  });

  it('marks a place entered just after its time and approaching just before', () => {
    const after = composeScene(field, makkah.maghrib.getTime() + 5 * 60_000, view({ layer: 'maghrib' }));
    const before = composeScene(field, makkah.maghrib.getTime() - 12 * 60_000, view({ layer: 'maghrib' }));
    const far = composeScene(field, makkah.maghrib.getTime() - 90 * 60_000, view({ layer: 'maghrib' }));
    expect(pixel(after, MAKKAH)[3]).toBeGreaterThan(pixel(before, MAKKAH)[3]!);
    expect(pixel(before, MAKKAH)[3]).toBeGreaterThan(0);
    expect(pixel(far, MAKKAH)[3]).toBe(0);
    expect(after.cities.inside).toBeGreaterThan(0);
    expect(before.cities.approaching).toBeGreaterThan(0);
  });

  it('turns the approach band off with the setting, and draws nothing for the natural Earth', () => {
    const quiet = composeScene(field, makkah.maghrib.getTime() - 12 * 60_000, view({ layer: 'maghrib', upcoming: false }));
    expect(pixel(quiet, MAKKAH)[3]).toBe(0);
    const none = composeScene(field, makkah.maghrib.getTime(), view({ layer: 'none' }));
    expect(none.field.strength).toBe(0);
    expect(none.overlays).toHaveLength(0);
    expect(none.field.pixels.every((v) => v === 0)).toBe(true);
  });

  it('keeps lines still under reduced motion and thins them with the tolerance', () => {
    const reduced = composeScene(field, makkah.maghrib.getTime(), view({ reduced: true }));
    expect(reduced.overlays.every((o) => o.travelSeconds === undefined)).toBe(true);
    const fine = composeScene(field, makkah.maghrib.getTime(), view({ tolerance: 0.02 }));
    const coarse = composeScene(field, makkah.maghrib.getTime(), view({ tolerance: 0.6 }));
    const count = (s: typeof fine) => s.overlays.reduce((n, o) => n + o.path.length, 0);
    expect(count(coarse)).toBeLessThan(count(fine));
  });

  it('greys the polar night and shows violet where the last third has begun', () => {
    const december = computeField(GRID.medium, Date.UTC(2026, 11, 21, 0), REFERENCE_PROFILE);
    const scene = composeScene(december, Date.UTC(2026, 11, 21, 0), view());
    const north = cellAt(december.spec, 85, 0).index;
    expect([Math.round(255 * 0.26), Math.round(255 * 0.12)]).toContain(scene.field.pixels[north * 4 + 3]);
    // Ringed: cells down a column alternate in strength.
    const column = Array.from({ length: 6 }, (_, i) => scene.field.pixels[(north + i * december.spec.cols) * 4 + 3]);
    expect(new Set(column).size).toBe(2);
    // Some cell somewhere carries the last-third colour.
    const [r, g, b] = [0x9a, 0x7c, 0xff];
    let violet = 0;
    for (let i = 0; i < scene.field.pixels.length; i += 4) {
      const a = scene.field.pixels[i + 3]! / 255;
      if (a > 0.2 && Math.abs(scene.field.pixels[i]! - r * a) < 3 && Math.abs(scene.field.pixels[i + 1]! - g * a) < 3 && Math.abs(scene.field.pixels[i + 2]! - b * a) < 3) violet++;
    }
    expect(violet).toBeGreaterThan(50);
    expect(LAYER_COLOR.lastThird).toBe('#9A7CFF');
  });

  it('resolves the automatic layer to every prayer', () => {
    expect(resolveLayer('auto')).toBe('all');
    expect(resolveLayer('isha')).toBe('isha');
  });

  it('composes a fine picture quickly enough to stay off the frame budget', () => {
    const fine = computeField(GRID.fine, makkah.maghrib.getTime(), REFERENCE_PROFILE);
    const scratch = {};
    composeScene(fine, makkah.maghrib.getTime(), view(), scratch);
    const begin = performance.now();
    for (let i = 0; i < 3; i++) composeScene(fine, makkah.maghrib.getTime() + i * 60_000, view(), scratch);
    expect((performance.now() - begin) / 3).toBeLessThan(250);
  });
});

describe('explored time', () => {
  beforeEach(() => useExploredTime.getState().live());

  it('is live until set, then holds still or plays at its speed', () => {
    const real = Date.UTC(2026, 5, 1);
    expect(exploredAt(useExploredTime.getState(), real)).toBe(real);
    useExploredTime.setState({ anchor: { simulated: real + 3_600_000, real }, playing: false, speed: 3600 });
    expect(exploredAt(useExploredTime.getState(), real + 10_000)).toBe(real + 3_600_000);
    useExploredTime.setState({ playing: true });
    expect(exploredAt(useExploredTime.getState(), real + 1000)).toBe(real + 3_600_000 + 3_600_000);
    useExploredTime.getState().live();
    expect(useExploredTime.getState().anchor).toBeNull();
    expect(useExploredTime.getState().playing).toBe(false);
  });

  it('stays within its range of the real clock', () => {
    useExploredTime.getState().set(Date.now() + 5 * RANGE_MS);
    expect(exploredAt(useExploredTime.getState())).toBeLessThanOrEqual(Date.now() + RANGE_MS + 1000);
  });

  it('offers this year’s equinoxes and solstices', () => {
    const s = seasonDates(Date.UTC(2027, 0, 5));
    expect(s.map((x) => new Date(x.utc).toISOString().slice(0, 10))).toEqual(['2027-03-20', '2027-06-21', '2027-09-22', '2027-12-21']);
  });

  it('never reaches reminders, prayer screens or sessions', () => {
    for (const file of ['src/reminders.ts', 'src/worship-reminders.ts', 'src/life.ts', 'src/wave/reminders.ts', 'src/wave/schedule.ts', 'src/wave/session.ts', 'app/life/prayer.tsx']) {
      const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
      expect(text, file).not.toMatch(/prayer\/time|useExploredTime|exploredAt/);
    }
  });
});

describe('a place on the globe', () => {
  it('uses fixed solar zones where no listed city is near', () => {
    expect(solarZone(75)).toBe('Etc/GMT-5');
    expect(solarZone(-75)).toBe('Etc/GMT+5');
    expect(solarZone(3)).toBe('Etc/GMT');
    expect(solarZone(179)).toBe('Etc/GMT-12');
    expect(solarZone(-179)).toBe('Etc/GMT+12');
    const pacific = zoneFor(0, -150);
    expect(pacific.source).toBe('solar');
    expect(pacific.tz).toBe('Etc/GMT+10');
    const paris = zoneFor(48.9, 2.4);
    expect(paris.source).toBe('city');
    expect(paris.tz).toBe('Europe/Paris');
    expect(zoneFor(1, 2, 'Asia/Tokyo')).toEqual({ tz: 'Asia/Tokyo', source: 'place' });
  });

  it('reports times in order, the prayer now and the next', () => {
    const r = placeReport(MAKKAH, Date.UTC(2026, 2, 20, 12), DEFAULT_PRAYER_SETTINGS);
    expect(r.day).toBe('2026-03-20');
    const t = r.times!;
    expect([t.fajr, t.sunrise, t.dhuhr, t.asr, t.maghrib, t.isha].map((d) => d.getTime())).toEqual(
      [t.fajr, t.sunrise, t.dhuhr, t.asr, t.maghrib, t.isha].map((d) => d.getTime()).sort((a, b) => a - b),
    );
    // 15:00 in Makkah: Dhuhr has begun, Asr is next.
    expect(r.current?.name).toBe('dhuhr');
    expect(r.next?.name).toBe('asr');
    expect(r.note).toBeNull();
    expect(r.night?.phase).toBe('day');
  });

  it('says plainly when the sun does not rise or set', () => {
    expect(placeReport(TROMSO, Date.UTC(2026, 11, 21, 12), DEFAULT_PRAYER_SETTINGS).note).toBe('polar-night');
    expect(placeReport(TROMSO, Date.UTC(2026, 5, 21, 12), DEFAULT_PRAYER_SETTINGS).note).toBe('polar-day');
    const london = placeReport(LONDON, Date.UTC(2026, 5, 21, 12), DEFAULT_PRAYER_SETTINGS);
    expect(london.note).toBe('high-latitude');
    expect(adjustedNames(london.times).length).toBeGreaterThan(0);
  });

  it('never applies the person’s mosque timetable to another place', () => {
    const manual = { ...DEFAULT_PRAYER_SETTINGS, manual: { enabled: true, times: { fajr: '03:00' } } };
    const a = placeReport(MAKKAH, Date.UTC(2026, 2, 20, 12), manual);
    const b = placeReport(MAKKAH, Date.UTC(2026, 2, 20, 12), DEFAULT_PRAYER_SETTINGS);
    expect(a.times!.fajr.getTime()).toBe(b.times!.fajr.getTime());
  });

  it('agrees with the globe’s grid to within a few minutes', () => {
    const utc = Date.UTC(2026, 2, 20, 12);
    const field = computeField(GRID.fine, utc, REFERENCE_PROFILE);
    const lines = prayerDiagnostics(MAKKAH, utc, DEFAULT_PRAYER_SETTINGS, field);
    const diff = lines.find((l) => l.startsWith('grid − exact'))!;
    const values = [...diff.matchAll(/([+-]\d+\.\d)/g)].map((m) => Math.abs(Number(m[1])));
    expect(values).toHaveLength(6);
    for (const v of values) expect(v).toBeLessThan(3);
    expect(lines.some((l) => l.startsWith('sun decl'))).toBe(true);
  });
});

describe('worship reminders', () => {
  const now = new Date(Date.UTC(2026, 2, 17, 0, 0));
  const today = '2026-03-17';
  const timesOf = (day: string): DayTimes | null => prayerTimes(LONDON, day, DEFAULT_PRAYER_SETTINGS);
  const input = (over: Partial<WorshipInput> = {}): WorshipInput => ({
    today,
    timesOf,
    isRamadan: () => false,
    tz: LONDON.tz,
    adhkar: false,
    adhkarTimes: DEFAULT_REMINDERS.adhkarTimes,
    lastThird: { enabled: false, minutes: 0 },
    kahf: DEFAULT_REMINDERS.kahf,
    postSalah: DEFAULT_REMINDERS.postSalah,
    suhoorPrecaution: 0,
    ...over,
  });

  it('plans nothing unless asked', () => {
    expect(planWorshipReminders(input(), now)).toEqual([]);
  });

  it('reminds at the last third of the night, with its delay, even in quiet hours', () => {
    const out = planWorshipReminders(input({ lastThird: { enabled: true, minutes: 15 }, inQuiet: () => true }), now);
    expect(out).toHaveLength(4);
    for (const [i, r] of out.entries()) {
      expect(r.kind).toBe('last-third');
      expect(r.date.getTime()).toBe(timesOf(addDays(today, i))!.lastThird.getTime() + 15 * 60_000);
    }
  });

  it('places adhkar reminders inside their windows and holds them in quiet hours', () => {
    const out = planWorshipReminders(input({ adhkar: true, adhkarTimes: { ...DEFAULT_REMINDERS.adhkarTimes, evening: 'maghrib-isha' } }), now);
    expect(out.filter((r) => r.kind === 'adhkar-morning')).toHaveLength(4);
    for (const r of out) {
      const t = timesOf(addDays(today, Math.floor((r.date.getTime() - now.getTime()) / 86_400_000)))!;
      if (r.kind === 'adhkar-evening') {
        expect(r.date.getTime()).toBeGreaterThanOrEqual(t.maghrib.getTime());
        expect(r.date.getTime()).toBeLessThan(t.isha.getTime());
      }
    }
    expect(planWorshipReminders(input({ adhkar: true, inQuiet: () => true }), now)).toEqual([]);
  });

  it('reminds after each prayer time and before Fajr only in Ramadan', () => {
    const post = planWorshipReminders(input({ postSalah: { ...DEFAULT_REMINDERS.postSalah, enabled: true, delay: 10 } }), now);
    expect(post).toHaveLength(10);
    expect(post[0]!.date.getTime()).toBe(timesOf(today)!.fajr.getTime() + 10 * 60_000);
    expect(post[0]!.url).toBe('/life/adhkar/after-prayer');
    const ramadan = planWorshipReminders(input({ suhoorPrecaution: 20, isRamadan: (d) => d === '2026-03-18' }), now);
    expect(ramadan).toHaveLength(1);
    expect(ramadan[0]!.date.getTime()).toBe(timesOf('2026-03-18')!.fajr.getTime() - 20 * 60_000);
  });

  it('reminds of Al-Kahf on Friday by the place’s own Maghrib and morning', () => {
    const out = planWorshipReminders(input({ kahf: { ...DEFAULT_REMINDERS.kahf, enabled: true, when: 'both' } }), now);
    expect(out.length).toBeGreaterThanOrEqual(2);
    const friday = out.find((r) => r.kind === 'kahf' && weekday(new Date(r.date).toISOString().slice(0, 10)) === 5)!;
    expect(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: LONDON.tz }).format(friday.date)).toBe('09:00');
    const thursday = out.find((r) => r.kind === 'kahf' && weekday(new Date(r.date).toISOString().slice(0, 10)) === 4)!;
    expect(thursday.date.getTime()).toBe(timesOf('2026-03-19')!.maghrib.getTime() + 10 * 60_000);
  });

  it('keeps one reminder per minute and screen', () => {
    const d = new Date(Date.UTC(2026, 2, 18, 5, 0, 10));
    const list = [
      { date: d, url: '/surah/18' },
      { date: new Date(d.getTime() + 20_000), url: '/surah/18' },
      { date: d, url: '/life/prayer' },
      { date: new Date(d.getTime() + 60_000), url: '/surah/18' },
    ];
    expect(dedupeReminders(list)).toHaveLength(3);
  });

  it('follows a daylight-saving change in the place’s zone', () => {
    // London moves to summer time on 29 March 2026: the Friday reminder stays at 09:00 local time.
    const out = planWorshipReminders(input({ today: '2026-03-27', kahf: { ...DEFAULT_REMINDERS.kahf, enabled: true } }), new Date(Date.UTC(2026, 2, 27)));
    const fridays = out.filter((r) => r.kind === 'kahf').map((r) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: LONDON.tz }).format(r.date));
    expect(fridays).toEqual(['09:00', '09:00']);
  });
});

describe('global prayer settings', () => {
  it('validates saved preferences and falls back on anything unknown', () => {
    const merged = mergeWave({ globalPrayer: { ...DEFAULT_GLOBAL_PRAYER, layer: 'nonsense' } } as never);
    expect(merged.globalPrayer).toEqual(DEFAULT_GLOBAL_PRAYER);
    const ok = mergeWave({ globalPrayer: { ...DEFAULT_GLOBAL_PRAYER, layer: 'suhoor', approachMinutes: 30 } } as never);
    expect(ok.globalPrayer.layer).toBe('suhoor');
    expect(ok.globalPrayer.approachMinutes).toBe(30);
    expect(DEFAULT_GLOBAL_PRAYER.profile.method).toBe('MuslimWorldLeague');
  });

  it('keeps recent cities in order and limits favourites', () => {
    const s = useWave.getState();
    for (let i = 0; i < EXPLORER_LIMIT + 3; i++) s.visitCity(`c${i}`);
    s.visitCity('c5');
    expect(useWave.getState().explorer.recent[0]).toBe('c5');
    expect(useWave.getState().explorer.recent).toHaveLength(EXPLORER_LIMIT);
    for (let i = 0; i < EXPLORER_LIMIT + 3; i++) useWave.getState().toggleFavorite(`f${i}`);
    expect(useWave.getState().explorer.favorites).toHaveLength(EXPLORER_LIMIT);
    useWave.getState().toggleFavorite('f0');
    expect(useWave.getState().explorer.favorites).not.toContain('f0');
  });
});

describe('prayer intelligence strings', () => {
  it('has every string in English and Arabic with the same placeholders', () => {
    for (const key of Object.keys(prayerIntelEn) as (keyof typeof prayerIntelEn)[]) {
      const en = prayerIntelEn[key];
      const ar = prayerIntelAr[key];
      expect(en.trim(), key).not.toBe('');
      expect(ar, key).toMatch(/[\u0600-\u06FF\u0660-\u0669]/);
      const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect(holes(ar), key).toEqual(holes(en));
    }
  });

  it('never claims live adhan or counts people', () => {
    const all = Object.values(prayerIntelEn).join(' ').toLowerCase();
    expect(all).not.toMatch(/live adhan|people praying|worshippers now|\bmillions\b/);
  });
});
