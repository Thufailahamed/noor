import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WIDGET_PRIVACY, WIDGET_DEFINITIONS, WIDGET_KINDS, WIDGET_THEMES, contrast, definitionFor, displayStrokes, elapsed, entitledTheme,
  mergePrivacy, nextOccurrence, petPose, privacyStateFor, resolveTheme, routeFromWidgetLink, simplify, spouseLabel, validateRegistry,
  widgetActionSchema, widgetConfigurationInputSchema, widgetLink,
} from '../src';

describe('registry', () => {
  it('has one valid definition per kind', () => {
    expect(validateRegistry()).toEqual([]);
    expect(new Set(WIDGET_DEFINITIONS.map((d) => d.kind))).toEqual(new Set(WIDGET_KINDS));
  });
  it('labels only the native slices as native', () => {
    const native = WIDGET_DEFINITIONS.filter((d) => d.status === 'native').map((d) => d.kind).sort();
    expect(native).toEqual(['love-canvas', 'love-notes', 'our-pet', 'our-tasks', 'prayer-times', 'thinking-of-you', 'together-since']);
  });
  it('never paywalls religious information', () => {
    for (const k of ['prayer-times', 'daily-dua', 'ramadan-together', 'quran-together'] as const) expect(definitionFor(k)!.premiumDesigns).toBeNull();
  });
  it('catches invalid definitions', () => {
    const bad = { ...definitionFor('love-notes')!, privacy: [], sizes: { ios: ['accessoryRectangular' as const], android: [] }, interactiveMinOs: undefined };
    expect(validateRegistry([bad]).length).toBe(2);
  });
});

describe('configuration contract', () => {
  it('accepts a valid config and rejects unknown keys', () => {
    expect(widgetConfigurationInputSchema.safeParse({ kind: 'our-pet', name: 'Pet', size: 'systemSmall', platform: 'ios', themeKey: 'azure-blue' }).success).toBe(true);
    expect(widgetConfigurationInputSchema.safeParse({ kind: 'our-pet', name: 'Pet', size: 'systemSmall', platform: 'ios', themeKey: 'azure-blue', options: { token: 'x' } }).success).toBe(false);
  });
  it('requires an idempotency key on actions', () => {
    const base = { kind: 'task.complete', configurationId: crypto.randomUUID(), ref: 't1', createdAt: Date.now() };
    expect(widgetActionSchema.safeParse(base).success).toBe(false);
    expect(widgetActionSchema.safeParse({ ...base, idempotencyKey: 'abcdefgh12345678' }).success).toBe(true);
  });
});

describe('themes', () => {
  it('keeps text readable in light and dark for every collection', () => {
    for (const theme of WIDGET_THEMES) {
      expect(contrast(theme.text, theme.background), `${theme.key} light`).toBeGreaterThanOrEqual(7);
      expect(contrast(theme.dark.text, theme.dark.background), `${theme.key} dark`).toBeGreaterThanOrEqual(7);
      expect(contrast(theme.muted, theme.background), `${theme.key} muted`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme.dark.muted, theme.dark.background), `${theme.key} dark muted`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme.primary, theme.background), `${theme.key} primary`).toBeGreaterThanOrEqual(3);
      expect(contrast(theme.dark.primary, theme.dark.background), `${theme.key} dark primary`).toBeGreaterThanOrEqual(3);
    }
  });
  it('preserves the two personal themes exactly', () => {
    expect(resolveTheme('azure-blue')).toMatchObject({ primary: '#4263EB', soft: '#E8EEFF', background: '#F7F9FE', text: '#18243D' });
    expect(resolveTheme('blossom-pink')).toMatchObject({ primary: '#D45D8C', soft: '#FCE8F0', background: '#FFF8FB', text: '#392330' });
  });
  it('falls back to a free design without the entitlement', () => {
    expect(entitledTheme('rose-garden', [])).toBe('azure-blue');
    expect(entitledTheme('rose-garden', ['widgets.premium'])).toBe('rose-garden');
    expect(entitledTheme('emerald-deen', [])).toBe('emerald-deen');
  });
});

describe('privacy', () => {
  it('defaults everything personal to hidden', () => {
    expect(Object.values(DEFAULT_WIDGET_PRIVACY).every((v) => v === false)).toBe(true);
    expect(mergePrivacy({ showLoveNotes: true, bogus: true } as never).showLoveNotes).toBe(true);
  });
  it('neutralizes sensitive widgets until enabled, and on lock screen', () => {
    const notes = definitionFor('love-notes')!;
    expect(privacyStateFor(notes, 'systemMedium', DEFAULT_WIDGET_PRIVACY)).toBe('neutral');
    const on = { ...DEFAULT_WIDGET_PRIVACY, showLoveNotes: true };
    expect(privacyStateFor(notes, 'systemMedium', on)).toBe('visible');
    expect(privacyStateFor(notes, 'accessoryRectangular', on)).toBe('neutral');
    expect(privacyStateFor(notes, 'accessoryRectangular', { ...on, lockScreenSensitive: true })).toBe('visible');
    expect(privacyStateFor(definitionFor('prayer-times')!, 'accessoryInline', DEFAULT_WIDGET_PRIVACY)).toBe('visible');
  });
  it('omits spouse names unless allowed', () => {
    expect(spouseLabel('Aisha', DEFAULT_WIDGET_PRIVACY)).toBeNull();
    expect(spouseLabel('Aisha', { ...DEFAULT_WIDGET_PRIVACY, showSpouseName: true })).toBe('Aisha');
  });
});

describe('together since', () => {
  it('counts calendar years, months and days', () => {
    expect(elapsed('2020-06-15', '2026-12-19')).toEqual({ years: 6, months: 6, days: 4, totalDays: 2378 });
    expect(elapsed('2026-12-19', '2026-12-19')).toMatchObject({ years: 0, months: 0, days: 0, totalDays: 0 });
    expect(elapsed('2026-12-20', '2026-12-19')).toBeNull();
  });
  it('handles month ends and leap days', () => {
    // Month-end start clamps (Jan 31 + 1 month = Feb 29), the same rule as Feb 29 anniversaries.
    expect(elapsed('2024-01-31', '2024-02-29')).toMatchObject({ years: 0, months: 1, days: 0 });
    expect(elapsed('2024-01-31', '2024-02-28')).toMatchObject({ years: 0, months: 0, days: 28 });
    expect(elapsed('2024-01-31', '2024-03-01')).toMatchObject({ years: 0, months: 1, days: 1 });
    expect(elapsed('2024-02-29', '2025-02-28')).toMatchObject({ years: 1, months: 0, days: 0 });
    expect(elapsed('2024-02-29', '2028-02-29')).toMatchObject({ years: 4, months: 0, days: 0 });
    expect(elapsed('2023-02-30', '2024-01-01')).toBeNull();
  });
  it('finds the next anniversary', () => {
    expect(nextOccurrence('2020-06-15', '2026-12-19')).toEqual({ on: '2027-06-15', daysUntil: 178, years: 7 });
    expect(nextOccurrence('2020-12-19', '2026-12-19')).toEqual({ on: '2026-12-19', daysUntil: 0, years: 6 });
    expect(nextOccurrence('2024-02-29', '2026-01-01')).toEqual({ on: '2026-02-28', daysUntil: 58, years: 2 });
  });
});

describe('pet pose', () => {
  const now = Date.UTC(2026, 11, 19, 12);
  it('sleeps at night and reflects recent care', () => {
    expect(petPose({ nature: 'Playful', actions: {} }, now, 23)).toBe('sleeping');
    expect(petPose({ nature: 'Playful', actions: { feed: now - 60_000 } }, now, 12)).toBe('eating');
    expect(petPose({ nature: 'Playful', actions: { feed: now - 60_000, play: now - 1000 } }, now, 12)).toBe('playing');
    expect(petPose({ nature: 'Sleepy', actions: { feed: now - 5 * 3_600_000 } }, now, 12)).toBe('resting');
  });
});

describe('drawing display copy', () => {
  it('simplifies straight lines', () => {
    expect(simplify([[0, 0], [1, 1], [2, 2], [3, 3]], 0.1)).toEqual([[0, 0], [3, 3]]);
  });
  it('normalizes, caps points and drops eraser strokes', () => {
    const wiggle = Array.from({ length: 1000 }, (_, i) => ({ x: i % 320, y: (i * 37) % 420 }));
    const out = displayStrokes([{ color: '#ff0000', width: 4, points: wiggle }, { color: 'red;', width: 4, points: [{ x: 1, y: 1 }], erase: true }], 320, 420);
    expect(out.strokes).toHaveLength(1);
    expect(out.strokes[0]!.p.length).toBeLessThanOrEqual(96);
    expect(out.strokes[0]!.c).toBe('#FF0000');
    expect(Math.max(...out.strokes[0]!.p)).toBeLessThanOrEqual(1000);
    expect(out.aspect).toBeCloseTo(0.762, 3);
  });
});

describe('deep links', () => {
  it('round-trips valid links', () => {
    const link = widgetLink('/connect/drawing', { id: 'abc-123', cfg: 'cfg1' });
    expect(routeFromWidgetLink(link)).toEqual({ route: '/connect/drawing?id=abc-123', configurationId: 'cfg1' });
  });
  it('rejects crafted links', () => {
    expect(routeFromWidgetLink('noortogether://w/admin/users')).toBeNull();
    expect(routeFromWidgetLink('noortogether://w/connect/drawing?id=../../x')).toBeNull();
    expect(routeFromWidgetLink('https://evil.example/w/home/pets')).toBeNull();
    expect(() => widgetLink('/settings/delete')).toThrow();
  });
});
