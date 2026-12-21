import { addDays, arithmeticHijri, DEFAULT_PRAYER_SETTINGS, prayerTimes, SALAH, suggestedSettings, weekday, withOffset } from '@noor/lifestyle';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = new Map<string, string>();
vi.mock('expo-sqlite/kv-store', () => ({
  default: {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
    removeItem: (k: string) => void storage.delete(k),
  },
}));
let uuid = 0;
vi.mock('expo-crypto', () => ({ randomUUID: () => `id-${++uuid}` }));

import { waveAr, waveEn } from '../src/i18n-wave';
import { CATEGORIES, FEATURED_ORDER, isWaveId, waveById, WAVES } from '../src/wave/catalog';
import { DUA_LIMIT, DUA_TEMPLATES, duaWait } from '../src/wave/duas';
import { exportText } from '../src/wave/export';
import { resolveFlag, WAVE_FLAGS } from '../src/wave/flags';
import { dragTime, HOME_LONGITUDE, longitudeAt, PREVIEW_TURN_SECONDS } from '../src/wave/globe/contract';
import { shouldMove } from '../src/wave/globe/motion';
import { starField } from '../src/wave/globe/stars';
import { inRange, periodRange, wavesIn } from '../src/wave/period';
import { regionOf, REGIONS } from '../src/wave/regions';
import { canJoin, createScheduler, featuredWave, inQuietHours, planWaveReminders } from '../src/wave/schedule';
import { nextSeason, SEASONS, seasonById, seasonsByDate } from '../src/wave/seasons';
import { POLICIES } from '../src/wave/services/contracts';
import { failure, UNAVAILABLE, withRetry } from '../src/wave/services/remote';
import { beginSession, clock, endsAt, endSession, OPEN_LIMIT_MS, pauseSession, restoreSession, resumeSession, settleSession, viewSession } from '../src/wave/session';
import { circleFormSchema, HISTORY_LIMIT, mergeWave, useWave } from '../src/wave/store';
import { GLOBE_THEMES, usableTheme } from '../src/wave/themes';
import { IDENTITY, wave } from '../src/wave/tokens';
import { inOrder, type AsyncStorage } from '../src/wave/storage';

const MIN = 60_000;
const place = { latitude: 24.4672, longitude: 39.6111 };
const prayer = { ...DEFAULT_PRAYER_SETTINGS, ...suggestedSettings('SA') };
const zoneDay = (d: Date) => new Date(d.getTime() + 3 * 60 * MIN).toISOString().slice(0, 10);
const scheduler = (offset = 0, at: typeof place | null = place) => createScheduler({ place: at, prayer, convert: withOffset(arithmeticHijri, offset), dayOf: zoneDay });
const times = (day: string) => prayerTimes(place, day, prayer, { ramadan: arithmeticHijri(day).month === 9 })!;
const after = (d: Date, minutes: number) => new Date(d.getTime() + minutes * MIN);

describe('flags', () => {
  it('turns every feature off with the module', () => {
    for (const flag of Object.keys(WAVE_FLAGS) as (keyof typeof WAVE_FLAGS)[]) {
      expect(resolveFlag(flag, '0')).toBe('off');
      expect(resolveFlag(flag, undefined, { ...WAVE_FLAGS, wave: 'off' })).toBe('off');
    }
  });
  it('never claims that a feature without a backend works', () => {
    // Phase 4 built the presence backend; the client still offers participation only once the
    // server's /config says it is enabled (usePresenceAvailable), so this flag alone claims nothing.
    expect(resolveFlag('realtimePresence', undefined)).toBe('on');
    expect(resolveFlag('subscription', undefined)).toBe('off');
    expect(resolveFlag('rewardedAds', undefined)).toBe('off');
    expect(resolveFlag('duaRipples', undefined)).toBe('preview');
    expect(resolveFlag('lanternCircles', undefined)).toBe('preview');
  });
});

describe('catalogue', () => {
  it('has unique waves in known categories whose default length is offered', () => {
    expect(new Set(WAVES.map((w) => w.id)).size).toBe(WAVES.length);
    for (const w of WAVES) {
      expect(CATEGORIES).toContain(w.category);
      expect(w.durations).toContain(w.defaultDuration);
    }
    for (const id of FEATURED_ORDER) expect(waveById(id)).toBeDefined();
    expect(isWaveId('nothing')).toBe(false);
  });
  it('suggests no length for prayer', () => {
    for (const id of ['fajr-awakening', 'dhuhr', 'asr', 'maghrib', 'isha', 'tahajjud', 'taraweeh'] as const) expect(waveById(id)!.durations).toEqual([null]);
  });
  it('has the same strings in both languages', () => {
    expect(Object.keys(waveAr).sort()).toEqual(Object.keys(waveEn).sort());
    const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(waveEn) as (keyof typeof waveEn)[]) {
      expect(slots(waveAr[key]), key).toEqual(slots(waveEn[key]));
      expect(waveAr[key].trim(), key).not.toBe('');
    }
  });
});

describe('schedule', () => {
  const day = '2026-05-13'; // a Wednesday outside Ramadan

  it('opens prayer waves at the prayer engine’s own times, and never past the next prayer', () => {
    const t = times(day);
    const s = scheduler();
    SALAH.forEach((name, i) => {
      if (name === 'fajr') return;
      const id = name as 'dhuhr' | 'asr' | 'maghrib' | 'isha';
      const a = s.availability(waveById(id)!, after(t[name], 1));
      expect(a).toMatchObject({ state: 'open', start: t[name] });
      const next = SALAH[i + 1];
      if (next && a.state === 'open') expect(a.end.getTime()).toBeLessThanOrEqual(t[next].getTime());
    });
    expect(s.availability(waveById('fajr-awakening')!, after(t.fajr, 1))).toMatchObject({ state: 'open', start: t.fajr, end: t.sunrise });
    expect(s.availability(waveById('fajr-awakening')!, after(t.sunrise, 1)).state).toBe('upcoming');
  });

  it('opens Al-Kahf from Thursday’s Maghrib to Friday’s Maghrib', () => {
    const friday = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(day, i)).find((d) => weekday(d) === 5)!;
    const eve = times(addDays(friday, -1)).maghrib;
    const end = times(friday).maghrib;
    const kahf = waveById('friday-kahf')!;
    const s = scheduler();
    expect(s.availability(kahf, after(eve, -1)).state).toBe('upcoming');
    expect(s.availability(kahf, after(eve, 1))).toMatchObject({ state: 'open', start: eve, end });
    expect(s.availability(kahf, after(end, -1)).state).toBe('open');
    expect(s.availability(kahf, after(end, 1)).state).toBe('upcoming');
  });

  it('keeps Tahajjud in the last third, also after midnight', () => {
    const t = times(day);
    const fajr = times(addDays(day, 1)).fajr;
    const a = scheduler().availability(waveById('tahajjud')!, after(fajr, -10));
    expect(a).toMatchObject({ state: 'open', start: t.lastThird, end: fajr });
    expect(scheduler().availability(waveById('tahajjud')!, after(t.isha, 1)).state).toBe('upcoming');
  });

  it('follows the Hijri calendar and its moon sighting offset for seasons', () => {
    const now = new Date('2026-05-13T09:00:00Z');
    const start = (offset: number) => {
      const a = scheduler(offset).availability(waveById('arafah')!, now);
      if (a.state !== 'upcoming') throw new Error(a.state);
      return zoneDay(a.start);
    };
    expect(arithmeticHijri(start(0))).toMatchObject({ month: 12, day: 9 });
    expect(start(1)).toBe(addDays(start(0), -1));
    expect(start(-1)).toBe(addDays(start(0), 1));
  });

  it('ends Iftar’s wait at Maghrib of a fasting day and Suhoor at its Fajr', () => {
    const s = scheduler();
    const ramadan = s.monthOf(1448, 9).start;
    const t = times(ramadan);
    expect(s.availability(waveById('iftar')!, t.maghrib)).toMatchObject({ state: 'open' });
    expect(s.availability(waveById('suhoor')!, after(t.fajr, -5))).toMatchObject({ state: 'open', end: t.fajr });
    expect(featuredWave(s, t.maghrib).wave.id).toBe('iftar');
  });

  it('says when it cannot know, and still lets anyone sit privately', () => {
    const s = scheduler(0, null);
    const a = s.availability(waveById('maghrib')!, new Date());
    expect(a.state).toBe('needs-place');
    expect(canJoin(a)).toBe(true);
    expect(s.availability(waveById('silent-sanctuary')!, new Date()).state).toBe('always');
    expect(featuredWave(s, new Date()).wave.id).toBe('silent-sanctuary');
  });
});

describe('reminders', () => {
  const quietHours = { enabled: false, from: '22:00', to: '05:00' };
  const now = new Date('2026-05-13T09:00:00Z');
  it('plans only chosen waves, ahead of now, within a week, soonest first', () => {
    expect(planWaveReminders(scheduler(), { waves: {}, quietHours }, now)).toEqual([]);
    const plan = planWaveReminders(scheduler(), { waves: { maghrib: true, 'friday-kahf': true }, quietHours }, now);
    expect(plan.length).toBeGreaterThan(2);
    for (const p of plan) {
      expect(p.at.getTime()).toBeGreaterThan(now.getTime());
      expect(p.at.getTime()).toBeLessThanOrEqual(now.getTime() + 7 * 24 * 60 * MIN);
    }
    expect(plan.map((p) => p.at.getTime())).toEqual(plan.map((p) => p.at.getTime()).sort((a, b) => a - b));
    expect(plan.find((p) => p.waveId === 'maghrib')!.at).toEqual(after(times('2026-05-13').maghrib, -10));
  });
  it('holds reminders back in quiet hours, except the night waves someone chose', () => {
    const always = () => 23 * 60;
    const prefs = { waves: { maghrib: true, tahajjud: true } as const, quietHours: { ...quietHours, enabled: true } };
    expect(new Set(planWaveReminders(scheduler(), prefs, now, always).map((p) => p.waveId))).toEqual(new Set(['tahajjud']));
  });
  it('reads quiet hours that pass midnight', () => {
    expect(inQuietHours(23 * 60, '22:00', '05:00')).toBe(true);
    expect(inQuietHours(4 * 60 + 59, '22:00', '05:00')).toBe(true);
    expect(inQuietHours(5 * 60, '22:00', '05:00')).toBe(false);
    expect(inQuietHours(12 * 60, '10:00', '14:00')).toBe(true);
    expect(inQuietHours(12 * 60, '10:00', '10:00')).toBe(false);
  });
});

describe('session', () => {
  const t0 = 1_800_000_000_000;
  const timed = () => beginSession('s', 'global-quran', 10, t0);

  it('counts from timestamps, so time away is counted too', () => {
    expect(viewSession(timed(), t0 + 4 * MIN)).toMatchObject({ status: 'active', elapsedMs: 4 * MIN, remainingMs: 6 * MIN });
    expect(viewSession(timed(), t0 + 600 * MIN)).toMatchObject({ status: 'elapsed', elapsedMs: 10 * MIN, remainingMs: 0 });
  });
  it('leaves paused time out', () => {
    const paused = pauseSession(timed(), t0 + 3 * MIN);
    expect(viewSession(paused, t0 + 30 * MIN)).toMatchObject({ status: 'paused', elapsedMs: 3 * MIN });
    expect(endsAt(paused)).toBeNull();
    const resumed = resumeSession(paused, t0 + 30 * MIN);
    expect(viewSession(resumed, t0 + 32 * MIN).elapsedMs).toBe(5 * MIN);
    expect(endsAt(resumed)).toBe(t0 + 37 * MIN);
  });
  it('settles at the moment the time passed, however late', () => {
    expect(settleSession(timed(), t0 + 500 * MIN)).toMatchObject({ endedAt: t0 + 10 * MIN, endedBy: 'time' });
    const open = beginSession('o', 'maghrib', null, t0);
    expect(settleSession(open, t0 + OPEN_LIMIT_MS * 3)).toMatchObject({ endedAt: t0 + OPEN_LIMIT_MS, endedBy: 'expiry' });
  });
  it('does not pause a prayer gathering', () => {
    const s = beginSession('p', 'maghrib', null, t0);
    expect(pauseSession(s, t0 + MIN)).toBe(s);
  });
  it('survives a clock set backwards', () => {
    expect(viewSession(timed(), t0 - 60 * MIN)).toMatchObject({ status: 'active', elapsedMs: 0 });
    expect(endSession(timed(), t0 - 60 * MIN).endedAt).toBe(t0);
  });
  it('restores only sound sessions', () => {
    const s = timed();
    expect(restoreSession(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(restoreSession({ ...s, waveId: 'gone' })).toBeNull();
    expect(restoreSession({ ...s, startedAt: 'now' })).toBeNull();
    expect(restoreSession(undefined)).toBeNull();
  });
  it('writes the clock', () => {
    expect(clock(725_000)).toBe('12:05');
    expect(clock(3_725_000)).toBe('1:02:05');
    expect(clock(-5)).toBe('00:00');
  });
});

describe('store', () => {
  const t0 = 1_800_000_000_000;
  beforeEach(() => useWave.getState().clearAll());

  it('starts with nothing shared and nothing kept', () => {
    const { privacy, notifications, history } = useWave.getState();
    expect(privacy).toEqual({ anonymousParticipation: false, shareRegion: false, receiveDuas: false, saveHistory: false, region: null });
    expect(notifications.waves).toEqual({});
    expect(history).toEqual([]);
  });
  it('keeps no history unless it was asked for', () => {
    useWave.getState().start('global-quran', 5, t0);
    useWave.getState().end(t0 + 4 * MIN);
    expect(useWave.getState().history).toEqual([]);
    useWave.getState().setPrivacy({ saveHistory: true });
    useWave.getState().start('global-quran', 5, t0);
    useWave.getState().settle(t0 + 60 * MIN);
    useWave.getState().settle(t0 + 61 * MIN);
    useWave.getState().end(t0 + 62 * MIN);
    expect(useWave.getState().history).toHaveLength(1);
    expect(useWave.getState().history[0]).toMatchObject({ waveId: 'global-quran', startedAt: t0, openMs: 5 * MIN });
  });
  it('leaves out sessions opened by mistake', () => {
    useWave.getState().setPrivacy({ saveHistory: true });
    useWave.getState().start('silent-sanctuary', 5, t0);
    useWave.getState().end(t0 + 10_000);
    expect(useWave.getState().history).toEqual([]);
  });
  it('ends one session when another begins', () => {
    useWave.getState().setPrivacy({ saveHistory: true });
    useWave.getState().start('global-quran', null, t0);
    useWave.getState().start('silent-sanctuary', 5, t0 + 8 * MIN);
    expect(useWave.getState().history).toMatchObject([{ waveId: 'global-quran', openMs: 8 * MIN }]);
    expect(useWave.getState().session).toMatchObject({ waveId: 'silent-sanctuary', private: true });
  });
  it('keeps a running session in storage for the next start', async () => {
    const s = useWave.getState().start('global-quran', 30, t0);
    await Promise.resolve();
    const saved = JSON.parse(storage.get('noor-wave-v1')!) as { state: unknown };
    expect(mergeWave(saved.state).session).toEqual(s);
  });
  it('drops damaged parts without losing the rest', () => {
    const merged = mergeWave({
      rendering: { theme: 'gone' },
      privacy: { saveHistory: true },
      notifications: { waves: { maghrib: true, gone: true }, sessionEnd: false, quietHours: { enabled: true, from: '22:00', to: '25:99' } },
      session: { id: 1 },
      history: [{ id: 'a', waveId: 'global-quran', startedAt: 1, openMs: 2 }, { id: 'b' }],
    });
    expect(merged.rendering.theme).toBe('natural');
    expect(merged.privacy.saveHistory).toBe(true);
    expect(merged.notifications.quietHours.to).toBe('05:00');
    expect(merged.session).toBeNull();
    expect(merged.history).toHaveLength(1);
    expect(mergeWave(null).history).toEqual([]);
  });
  it('deletes everything it holds', () => {
    const s = useWave.getState();
    s.setPrivacy({ saveHistory: true });
    s.saveEntry({ kind: 'reflection', text: 'x' });
    s.createCircle({ name: 'Family', type: 'custom', intention: '' });
    s.setReminder('maghrib', true);
    s.clearAll();
    expect(useWave.getState()).toMatchObject({ journal: [], circles: [], history: [], session: null, notifications: { waves: {} }, privacy: { saveHistory: false } });
  });
  it('edits and deletes journal entries', () => {
    const id = useWave.getState().saveEntry({ kind: 'reflection', text: '  one ' }, 1)!;
    useWave.getState().saveEntry({ id, kind: 'reflection', text: 'two' }, 5);
    expect(useWave.getState().journal).toEqual([{ id, kind: 'reflection', text: 'two', createdAt: 1, updatedAt: 5 }]);
    expect(useWave.getState().saveEntry({ kind: 'reflection', text: '   ' })).toBeNull();
    useWave.getState().deleteEntry(id);
    expect(useWave.getState().journal).toEqual([]);
  });
  it('caps history', () => {
    const history = Array.from({ length: HISTORY_LIMIT + 5 }, (_, i) => ({ id: `${i}`, waveId: 'global-quran', startedAt: 1, openMs: 1 }));
    expect(mergeWave({ history }).history).toHaveLength(HISTORY_LIMIT);
  });
});

describe('circles', () => {
  const form = (name: string, intention = '') => circleFormSchema.safeParse({ name, type: 'custom', intention });
  it('accepts names in any script and refuses the rest', () => {
    expect(form('  عائلة   النور ').data?.name).toBe('عائلة النور');
    expect(form('a').success).toBe(false);
    expect(form('x'.repeat(41)).success).toBe(false);
    expect(form('<b>hi</b>').success).toBe(false);
    expect(form('Family', 'y'.repeat(121)).success).toBe(false);
  });
  it('stops at ten circles', () => {
    useWave.getState().clearAll();
    for (let i = 0; i < 10; i++) expect(useWave.getState().createCircle({ name: `Circle ${i}`, type: 'custom', intention: '' })).not.toBeNull();
    expect(useWave.getState().createCircle({ name: 'One more', type: 'custom', intention: '' })).toBeNull();
  });
});

describe('privacy', () => {
  it('knows places only as wide regions', () => {
    expect(regionOf('lk')).toBe('south-asia');
    expect(regionOf('SA')).toBe('middle-east');
    expect(regionOf('ZZ')).toBeNull();
    expect(regionOf(undefined)).toBeNull();
    expect(REGIONS).toHaveLength(14);
  });
  it('lets no service send a place, a time or writing', () => {
    // Phase 4: presence also sends how it may be counted and the chosen session length, needed for server-side expiry.
    const allowed = ['wave-id', 'region-bucket', 'participation-mode', 'session-length', 'dua-template', 'circle-content', 'circle-name'];
    for (const p of Object.values(POLICIES)) for (const field of p.sends) expect(allowed).toContain(field);
    expect(POLICIES.presence.auth).toBe('none');
    expect(POLICIES.duas.auth).toBe('none');
  });
  it('exports what is kept, in words a person can read', () => {
    useWave.getState().clearAll();
    useWave.getState().saveEntry({ kind: 'intention', text: 'Read more slowly' }, 0);
    const out = JSON.parse(exportText(useWave.getState(), new Date(0))) as { journal: { text: string }[] };
    expect(out.journal[0]!.text).toBe('Read more slowly');
  });
});

describe('services', () => {
  it('say unavailable instead of inventing anything', async () => {
    const calls = Object.values(UNAVAILABLE).flatMap((s) => Object.values(s as Record<string, () => Promise<unknown>>));
    expect(calls.length).toBeGreaterThan(10);
    for (const call of calls) expect(await call()).toEqual({ ok: false, reason: 'unavailable' });
  });
  it('retry passing failures only', async () => {
    let n = 0;
    expect(await withRetry(async () => (++n < 3 ? failure('offline') : { ok: true as const, data: 7 }), { baseMs: 1 })).toEqual({ ok: true, data: 7 });
    n = 0;
    await withRetry(async () => (n++, failure('unavailable')), { baseMs: 1 });
    expect(n).toBe(1);
    n = 0;
    expect(await withRetry(async () => { n++; throw new Error('x'); }, { baseMs: 1, attempts: 2 })).toEqual({ ok: false, reason: 'failed' });
    expect(n).toBe(2);
  });
  it('stop when cancelled, also while waiting', async () => {
    const abort = new AbortController();
    let n = 0;
    const result = withRetry(async () => (n++, failure('offline')), { signal: abort.signal, baseMs: 60_000 });
    await Promise.resolve();
    abort.abort();
    expect(await result).toEqual({ ok: false, reason: 'cancelled' });
    expect(n).toBe(1);
  });
});

describe('dua ripples', () => {
  it('label every text truthfully', () => {
    for (const d of DUA_TEMPLATES) {
      if (d.kind === 'sourced') expect(d.source).toBeTruthy();
      expect(waveEn).toHaveProperty(d.text);
    }
  });
  it('limit sending to a few an hour', () => {
    const now = 10 * DUA_LIMIT.perMs;
    expect(duaWait([now - 1, now - 2], now)).toBe(0);
    expect(duaWait([now - 30 * MIN, now - 20 * MIN, now - 10 * MIN], now)).toBe(30 * MIN);
    expect(duaWait([now - 61 * MIN, now - 20 * MIN, now - 10 * MIN], now)).toBe(0);
  });
});

describe('seasons', () => {
  const convert = arithmeticHijri;
  it('work out dates from the calendar', () => {
    const today = '2026-05-13';
    for (const page of SEASONS) {
      const e = nextSeason(page, convert, today);
      expect(e.to >= today).toBe(true);
      expect(convert(e.from)).toMatchObject({ month: e.hijri.month, day: e.hijri.day });
      for (const id of page.waves) expect(waveById(id)).toBeDefined();
    }
    const days = seasonsByDate(convert, today).map((s) => s.event.inDays);
    expect(days).toEqual([...days].sort((a, b) => a - b));
  });
  it('find the nearer Eid', () => {
    const eid = seasonById('eid')!;
    expect(nextSeason(eid, convert, '2026-05-13').hijri).toMatchObject({ month: 12, day: 10 });
    expect(nextSeason(eid, convert, '2026-12-20').hijri).toMatchObject({ month: 10, day: 1 });
  });
});

describe('looking back', () => {
  it('covers the right days', () => {
    expect(periodRange('week', '2026-05-13', arithmeticHijri)).toEqual({ from: '2026-05-07', to: '2026-05-13' });
    const past = periodRange('ramadan', '2026-05-13', arithmeticHijri);
    expect(past.to < '2026-05-13').toBe(true);
    expect(arithmeticHijri(past.from)).toMatchObject({ month: 9, day: 1 });
  });
  it('lists waves without ranking them', () => {
    const at = Date.parse('2026-05-10T10:00:00Z');
    const records = [{ id: '1', waveId: 'global-quran' as const, startedAt: at, openMs: 1 }, { id: '2', waveId: 'global-quran' as const, startedAt: at, openMs: 1 }];
    expect(wavesIn(inRange(records, (r) => r.startedAt, { from: '2026-05-07', to: '2026-05-13' }, zoneDay))).toEqual(['global-quran']);
    expect(inRange(records, (r) => r.startedAt, { from: '2026-05-11', to: '2026-05-13' }, zoneDay)).toEqual([]);
  });
});

/** WCAG contrast of two #RRGGBB colours. */
function contrast(a: string, b: string) {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe('look', () => {
  it('keeps small text at WCAG AA on every Wave surface', () => {
    for (const surface of [wave.space, wave.navy, wave.surface]) {
      for (const text of [wave.text, wave.secondary, wave.muted, wave.gold, wave.ivory, wave.danger]) expect(contrast(text, surface), `${text} on ${surface}`).toBeGreaterThanOrEqual(4.5);
      for (const id of Object.values(IDENTITY)) expect(contrast(id.accent, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(wave.control, surface)).toBeGreaterThanOrEqual(3);
    }
    expect(contrast(wave.ink, wave.gold)).toBeGreaterThanOrEqual(4.5);
  });
  it('keeps text readable on the sky of every wave and theme', () => {
    for (const [name, id] of Object.entries(IDENTITY)) for (const c of id.sky) expect(contrast(wave.text, c), name).toBeGreaterThanOrEqual(3.4);
    for (const theme of GLOBE_THEMES) if (theme.accessible) for (const c of theme.background) for (const text of [wave.text, wave.ivory, wave.secondary]) expect(contrast(text, c), `${theme.id} ${text}`).toBeGreaterThanOrEqual(4.5);
  });
  it('locks premium themes without selling them', () => {
    expect(usableTheme('emerald-nebula', false, true).id).toBe('natural');
    expect(usableTheme('emerald-nebula', true, false).id).toBe('natural');
    expect(usableTheme('emerald-nebula', true, true).id).toBe('emerald-nebula');
    expect(usableTheme('night-gold', false, false).id).toBe('night-gold');
  });
});

describe('globe preview', () => {
  it('starts over Makkah and turns once', () => {
    expect(longitudeAt(0)).toBeCloseTo(HOME_LONGITUDE);
    expect(longitudeAt(PREVIEW_TURN_SECONDS)).toBeCloseTo(HOME_LONGITUDE);
    expect(longitudeAt(PREVIEW_TURN_SECONDS / 2)).toBeCloseTo(HOME_LONGITUDE - 180);
  });
  it('wraps a drag in both directions', () => {
    expect(dragTime(0, -100, 300)).toBeCloseTo(PREVIEW_TURN_SECONDS - 8);
    expect(dragTime(PREVIEW_TURN_SECONDS - 1, 100, 300)).toBeCloseTo(7);
    expect(dragTime(5, 100, 0)).toBe(5);
  });
  it('moves only when nothing asks it to be still', () => {
    expect(shouldMove({ quality: 'auto', reduceMotion: 'system' }, false)).toBe(true);
    expect(shouldMove({ quality: 'auto', reduceMotion: 'system' }, true)).toBe(false);
    expect(shouldMove({ quality: 'low', reduceMotion: 'system' }, false)).toBe(false);
    expect(shouldMove({ quality: 'auto', reduceMotion: 'always' }, false)).toBe(false);
  });
  it('draws a bounded, repeatable sky', () => {
    expect(starField(400, 900, 1)).toEqual(starField(400, 900, 1));
    expect(starField(4000, 9000, 1).length).toBeLessThanOrEqual(90);
  });
});

describe('saving', () => {
  it('keeps the newest of several saves, even when the store finishes them out of order', async () => {
    const saved = new Map<string, string>();
    let delay = 12;
    const slowFirst: AsyncStorage = {
      getItem: async (key) => saved.get(key) ?? null,
      setItem: (key, value) => new Promise((done) => setTimeout(() => (saved.set(key, value), done()), (delay = Math.max(0, delay - 6)))),
      removeItem: async (key) => void saved.delete(key),
    };
    // Without the wrapper the older save wins, which is what lost a running session.
    await Promise.all([slowFirst.setItem('a', 'old'), slowFirst.setItem('a', 'new')]);
    expect(saved.get('a')).toBe('old');

    delay = 12;
    const storage = inOrder(slowFirst);
    void storage.setItem('b', 'old');
    void storage.setItem('b', 'middle');
    void storage.setItem('b', 'new');
    expect(await storage.getItem('b')).toBe('new');
    await storage.removeItem('b');
    expect(await storage.getItem('b')).toBeNull();
  });

  it('carries on after a save fails', async () => {
    const saved = new Map<string, string>();
    let broken = true;
    const storage = inOrder({
      getItem: async (key) => saved.get(key) ?? null,
      setItem: async (key, value) => {
        if (broken) throw new Error('disk');
        saved.set(key, value);
      },
      removeItem: async (key) => void saved.delete(key),
    });
    await storage.setItem('a', '1');
    broken = false;
    await storage.setItem('a', '2');
    expect(await storage.getItem('a')).toBe('2');
  });
});
