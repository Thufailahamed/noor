/** Pure parts of the presence engine: privacy policy, counting, deltas, configuration and tokens. */
import { applyPresenceDelta, diffPresence, REGION_BUCKETS, type PresenceSnapshot } from '@noor/validation';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, mergeConfig } from '../src/wave/config';
import { emptyCounts, intensityOf, mergeCounts, protectRemainder, publish, roundCount, type Counts } from '../src/wave/policy';
import { countSessions, expiresAt, sessionMap, shardIndex, type StoredSession } from '../src/wave/shard';
import { countingKey, signToken, verifyToken } from '../src/wave/tokens';

const counts = (patch: Partial<Counts>): Counts => ({ ...emptyCounts(), ...patch });
const NOW = 1_800_000_000_000;

function session(patch: Partial<StoredSession>): StoredSession {
  return {
    id: `ws1_${crypto.randomUUID().replaceAll('-', '')}`,
    p: crypto.randomUUID(),
    k: `d:${crypto.randomUUID()}`,
    requestId: crypto.randomUUID(),
    wave: 'global-quran',
    mode: 'region',
    region: 'south-asia',
    startedAt: NOW - 60_000,
    plannedEndAt: NOW + 600_000,
    leaseUntil: NOW + 600_000,
    maxEndAt: NOW + 3_600_000,
    phase: 'foreground',
    lastSeen: NOW - 1_000,
    version: 1,
    state: 'active',
    endedAt: null,
    synthetic: false,
    ...patch,
  };
}

describe('privacy policy', () => {
  it('shows nothing at all below the worldwide threshold', () => {
    const p = publish(counts({ participants: 9, sessions: 9, waves: { 'global-quran': 9 }, regions: { 'south-asia': 9 }, cells: { 'south-asia|quran': 9 } }), DEFAULT_CONFIG);
    expect(p.global.participants).toBeNull();
    expect(p.global.anyone).toBe(true);
    expect(publish(emptyCounts(), DEFAULT_CONFIG).global.anyone).toBe(false);
    expect(p.waves).toEqual([]);
    expect(p.regions).toEqual([]);
  });

  it('never publishes a region below 20 distinct participants', () => {
    for (let n = 0; n < 40; n++) {
      const p = publish(counts({ participants: 500, sessions: 500, regions: { 'south-asia': n, 'middle-east': 480 } }), DEFAULT_CONFIG);
      const shown = p.regions.find((r) => r.region === 'south-asia');
      if (n < 20) expect(shown).toBeUndefined();
      if (shown) expect(n).toBeGreaterThanOrEqual(20);
    }
  });

  it('uses hysteresis: appears at 25, stays down to 20, leaves below 20', () => {
    const base = { participants: 1000, sessions: 1000 };
    const at = (n: number, shown: Set<string>) => publish(counts({ ...base, regions: { 'south-asia': n, 'middle-east': 1000 - n } }), DEFAULT_CONFIG, shown);
    const first = at(22, new Set());
    expect(first.regions.some((r) => r.region === 'south-asia')).toBe(false);
    const appear = at(25, first.shown);
    expect(appear.regions.some((r) => r.region === 'south-asia')).toBe(true);
    const stay = at(20, appear.shown);
    expect(stay.regions.some((r) => r.region === 'south-asia')).toBe(true);
    const leave = at(19, stay.shown);
    expect(leave.regions.some((r) => r.region === 'south-asia')).toBe(false);
  });

  it('hides a category when the rest of its region would be a tiny remainder', () => {
    // Region of 30: Quran 26 shown would reveal "4 people doing something else here".
    const p = publish(
      counts({ participants: 200, sessions: 200, regions: { 'south-asia': 30, 'middle-east': 170 }, cells: { 'south-asia|quran': 26, 'south-asia|fajr': 4 } }),
      DEFAULT_CONFIG,
    );
    const region = p.regions.find((r) => r.region === 'south-asia')!;
    expect(region.categories).toEqual([]);
    // With the rest large enough, the category is shown.
    const q = publish(
      counts({ participants: 200, sessions: 200, regions: { 'south-asia': 60, 'middle-east': 140 }, cells: { 'south-asia|quran': 30, 'south-asia|fajr': 30 } }),
      DEFAULT_CONFIG,
    );
    expect(q.regions.find((r) => r.region === 'south-asia')!.categories.map((c) => c.category)).toEqual(['fajr', 'quran']);
  });

  it('does not let regions be subtracted from the worldwide count to expose a few people', () => {
    // 3 people are global-only or in hidden regions: hiding the smallest region keeps that remainder large.
    const p = publish(counts({ participants: 103, sessions: 103, regions: { 'south-asia': 70, 'middle-east': 30 } }), DEFAULT_CONFIG);
    const sum = p.regions.reduce((n, r) => n + r.participants, 0);
    expect(p.regions.map((r) => r.region)).toEqual(['south-asia']);
    expect(103 - 70).toBeGreaterThanOrEqual(20);
    expect(sum).toBeLessThanOrEqual(103);
  });

  it('protectRemainder only ever removes parts', () => {
    const parts = new Map([
      ['a', 50],
      ['b', 22],
      ['c', 21],
    ]);
    const out = protectRemainder(100, parts, 20);
    for (const [k, v] of out) expect(parts.get(k)).toBe(v);
    const rest = 100 - [...out.values()].reduce((a, b) => a + b, 0);
    expect(rest === 0 || rest >= 20).toBe(true);
  });

  it('rounds down and never above the real number', () => {
    expect(roundCount(0)).toBe(0);
    expect(roundCount(24)).toBe(20);
    expect(roundCount(99)).toBe(95);
    expect(roundCount(1284)).toBe(1280);
    expect(roundCount(54_321)).toBe(54_300);
    expect(roundCount(2_345_678)).toBe(2_345_000);
    for (let n = 0; n < 5000; n += 7) expect(roundCount(n)).toBeLessThanOrEqual(n);
  });

  it('scales intensity logarithmically and within bounds', () => {
    expect(intensityOf(0)).toBe(0);
    expect(intensityOf(20)).toBeGreaterThanOrEqual(0.15);
    expect(intensityOf(100_000)).toBe(1);
    expect(intensityOf(10_000_000)).toBe(1);
    // Ten times the people is far from ten times the glow.
    expect(intensityOf(10_000) / intensityOf(1_000)).toBeLessThan(1.5);
  });

  it('uses approved centroids, not anything from participants', () => {
    const p = publish(counts({ participants: 100, sessions: 100, regions: { 'south-asia': 100 } }), DEFAULT_CONFIG);
    expect(p.regions[0]!.centroid).toEqual([23, 78]);
  });

  it('keeps suppressed regions out while still counting them worldwide', () => {
    const config = mergeConfig({ suppressedRegions: ['oceania'] });
    const p = publish(counts({ participants: 100, sessions: 100, regions: { oceania: 100 } }), config);
    expect(p.regions).toEqual([]);
    expect(p.global.participants).toBe(100);
  });

  it('shows foreground and screen free together or not at all', () => {
    const p = publish(counts({ participants: 50, sessions: 50, foreground: 47, screenFree: 3 }), DEFAULT_CONFIG);
    expect(p.global.foreground).toBeNull();
    expect(p.global.screenFree).toBeNull();
    expect(p.global.sessions).toBe(50);
  });
});

describe('counting', () => {
  it('counts one person once across devices, waves and regions', () => {
    const k = 'a:same-account';
    const sessions = [
      session({ k, p: 'phone', wave: 'global-quran', region: 'south-asia' }),
      session({ k, p: 'tablet', wave: 'fajr-awakening', region: 'south-asia' }),
      session({ k: 'd:other', wave: 'global-quran', mode: 'global', region: null }),
    ];
    const c = countSessions(sessions, NOW, DEFAULT_CONFIG.foregroundGraceMs, false);
    expect(c.participants).toBe(2);
    expect(c.sessions).toBe(3);
    expect(c.waves['global-quran']).toBe(2);
    expect(c.waves['fajr-awakening']).toBe(1);
    expect(c.regions['south-asia']).toBe(1);
    expect(c.cells['south-asia|quran']).toBe(1);
    expect(c.cells['south-asia|fajr']).toBe(1);
  });

  it('leaves out expired, ended, private-only and synthetic sessions', () => {
    const c = countSessions(
      [
        session({ plannedEndAt: NOW - 1 }),
        session({ state: 'ended', endedAt: NOW - 5 }),
        session({ state: 'replaced', endedAt: NOW - 5 }),
        session({ wave: 'private-dua' }),
        session({ synthetic: true }),
      ],
      NOW,
      DEFAULT_CONFIG.foregroundGraceMs,
      false,
    );
    expect(c).toEqual(emptyCounts());
  });

  it('turns a silent foreground session into a screen-free one after the grace period', () => {
    const c = countSessions([session({ lastSeen: NOW - DEFAULT_CONFIG.foregroundGraceMs - 1 }), session({})], NOW, DEFAULT_CONFIG.foregroundGraceMs, false);
    expect(c.foreground).toBe(1);
    expect(c.screenFree).toBe(1);
  });

  it('expires open sessions at their lease and timed ones at their planned end', () => {
    expect(expiresAt(session({ plannedEndAt: null, leaseUntil: NOW + 5 }))).toBe(NOW + 5);
    expect(expiresAt(session({ plannedEndAt: NOW + 9, leaseUntil: NOW + 1 }))).toBe(NOW + 9);
    expect(expiresAt(session({ plannedEndAt: null, leaseUntil: NOW + 99, maxEndAt: NOW + 7 }))).toBe(NOW + 7);
  });

  it('merges shard counts exactly', () => {
    const a = counts({ participants: 3, sessions: 4, waves: { 'global-quran': 3 }, regions: { 'south-asia': 2 }, cells: { 'south-asia|quran': 2 } });
    const b = counts({ participants: 2, sessions: 2, waves: { 'global-quran': 1, tahajjud: 1 }, regions: { 'south-asia': 1 } });
    const m = mergeCounts([a, b]);
    expect(m.participants).toBe(5);
    expect(m.waves).toEqual({ 'global-quran': 4, tahajjud: 1 });
    expect(m.regions).toEqual({ 'south-asia': 3 });
  });

  it('spreads counting keys evenly over shards', () => {
    const buckets = new Array(32).fill(0);
    for (let i = 0; i < 32_000; i++) buckets[shardIndex(`d:${crypto.randomUUID()}`, 32)]++;
    for (const n of buckets) expect(Math.abs(n - 1000)).toBeLessThan(200);
  });

  it('reads the shard map out of a session id', () => {
    expect(sessionMap('ws1_0123456789abcdef0123456789abcdef')).toBe(1);
    expect(sessionMap('ws12_0123456789abcdef0123456789abcdef')).toBe(12);
    expect(sessionMap('../etc')).toBeNull();
    expect(sessionMap('ws1_short')).toBeNull();
  });
});

describe('snapshots and deltas', () => {
  const snap = (version: number, patch: Partial<PresenceSnapshot> = {}): PresenceSnapshot => ({
    protocol: 1,
    version,
    asOf: NOW + version,
    status: 'ok',
    global: { anyone: true, participants: 100, sessions: 110, foreground: 60, screenFree: 50 },
    waves: [{ wave: 'global-quran', participants: 40 }],
    regions: [{ region: 'south-asia', centroid: [23, 78], resolution: 'region', participants: 40, categories: [], intensity: 0.3 }],
    ...patch,
  });

  it('round-trips a delta', () => {
    const a = snap(1);
    const b = snap(2, {
      global: { anyone: true, participants: 120, sessions: 130, foreground: 70, screenFree: 60 },
      regions: [{ region: 'middle-east', centroid: [27, 45], resolution: 'region', participants: 25, categories: [], intensity: 0.28 }],
    });
    const delta = diffPresence(a, b);
    expect(delta.waves).toBeUndefined();
    expect(delta.regions).toEqual({ upsert: [b.regions[0]], remove: ['south-asia'] });
    expect(applyPresenceDelta(a, delta)).toEqual(b);
  });

  it('refuses a delta that does not follow, or goes backwards', () => {
    const a = snap(5);
    expect(applyPresenceDelta(a, diffPresence(snap(4), snap(6)))).toBeNull();
    expect(applyPresenceDelta(a, { ...diffPresence(a, snap(6)), version: 5 })).toBeNull();
    expect(applyPresenceDelta(a, diffPresence(a, snap(6)))).not.toBeNull();
  });

  it('keeps regions in a stable order', () => {
    const a = snap(1, { regions: [] });
    const b = snap(2, {
      regions: ['oceania', 'south-asia', 'north-america'].map((region) => ({ region: region as 'oceania', centroid: [0, 0] as [number, number], resolution: 'region' as const, participants: 20, categories: [], intensity: 0.2 })),
    });
    const applied = applyPresenceDelta(a, diffPresence(a, b))!;
    const order = applied.regions.map((r) => REGION_BUCKETS.indexOf(r.region));
    expect([...order].sort((x, y) => x - y)).toEqual(order);
  });
});

describe('configuration', () => {
  it('never lets an override lower privacy thresholds below their floors', () => {
    const c = mergeConfig({ thresholds: { region: 2, category: 1, global: 0, wave: 0 } });
    expect(c.thresholds.region).toBe(20);
    expect(c.thresholds.category).toBe(20);
    expect(c.thresholds.global).toBeGreaterThanOrEqual(5);
  });
  it('ignores an invalid override whole', () => {
    expect(mergeConfig({ heartbeatMs: 10 })).toEqual(DEFAULT_CONFIG);
    expect(mergeConfig('nonsense')).toEqual(DEFAULT_CONFIG);
  });
  it('accepts a valid override', () => {
    expect(mergeConfig({ heartbeatMs: 60_000, thresholds: { region: 50 } }).thresholds.region).toBe(50);
  });
});

describe('participation tokens', () => {
  const secret = 'x'.repeat(40);
  it('verifies its own tokens and rejects tampering, other keys and expiry', async () => {
    const token = await signToken({ p: 'p1', k: 'd:p1', e: NOW + 60_000 }, secret);
    expect(await verifyToken(token, secret, NOW)).toMatchObject({ p: 'p1', k: 'd:p1' });
    expect(await verifyToken(token, 'y'.repeat(40), NOW)).toBeNull();
    expect(await verifyToken(token, secret, NOW + 60_001)).toBeNull();
    const [prefix, body, sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ p: 'p2', k: 'd:p2', e: NOW + 60_000 })).toString('base64url');
    expect(await verifyToken(`${prefix}.${forged}.${sig}`, secret, NOW)).toBeNull();
    expect(await verifyToken(`${prefix}.${body}`, secret, NOW)).toBeNull();
    expect(await verifyToken(undefined, secret, NOW)).toBeNull();
  });
  it('counts an account once and a guest as itself, without revealing the account', async () => {
    const a = await countingKey('install-1', 'user-1', secret);
    expect(await countingKey('install-2', 'user-1', secret)).toBe(a);
    expect(a).not.toContain('user-1');
    expect(await countingKey('install-1', null, secret)).toBe('d:install-1');
  });
});
