import { describe, it, expect } from 'vitest';
import { intent, reply } from '../src/companion/intents';
import { DEFAULT_COMPANION } from '../src/companion/model';
import { collect, personalize, trips } from '../src/companion/journey';
import { revision, verifiedRange, available } from '../src/companion/review';
import { buildJourney } from '../src/daily/journey';

describe('Lulu', () => {
  it('uses the lamb for new profiles', () =>
    expect(DEFAULT_COMPANION).toMatchObject({ name: 'Lulu', species: 'sheep', environment: 'garden' }));
  it.each([
    ['salam', 'greet'],
    ['I need help memorizing Quran', 'hifz'],
    ['متى الصلاة', 'prayer'],
    ['هل يجوز الصيام', 'scholar'],
    ['explain this verse', 'study'],
    ['where did I stop reading?', 'read'],
    ['set a reminder for prayer', 'reminder'],
    ['write code', 'unknown'],
  ])('routes %s locally', (text, topic) => expect(intent(text)).toBe(topic));
  it('rejects arbitrary tools, text and unconfirmed changes', () => {
    const safe = {
      topic: 'prayer',
      actions: ['prayer'],
      expression: 'gentle',
      animation: 'curious',
      display: 'Next',
      spoken: 'Next',
      references: [],
      requiresConfirmation: true,
    };
    expect(reply.parse(safe)).toEqual(safe);
    expect(reply.safeParse({ ...safe, requiresConfirmation: false }).success).toBe(false);
  });
  it('keeps prayer records, exemptions and counts when changing routine', () => {
    const items = buildJourney({
      day: '2026-12-18',
      times: null,
      habits: [],
      habitLog: {},
      salahLog: { '2026-12-18': { fajr: 'exempt' } },
      ayahsReadToday: 8,
      dailyTarget: 8,
      hifzDue: 0,
      ticked: [],
    });
    const custom = personalize(items, { ...DEFAULT_COMPANION, routine: 'custom', custom: ['readQuran'] });
    expect(custom).toHaveLength(6);
    expect(custom.filter((a) => a.done).map((a) => a.id)).toEqual(['fajr', 'readQuran']);
    expect(personalize(items, DEFAULT_COMPANION)).toEqual(items);
  });
  it('has deterministic, time-gated gifts with no duplicates', () => {
    for (const [id, , , , reward] of trips) {
      expect(collect({ id, end: 80 }, 70, [])).toBeNull();
      expect(collect({ id, end: 80 }, 80, [reward])).toEqual([reward]);
      expect(collect({ id, end: 80 }, 81, [])).toEqual([reward]);
    }
  });
  it('does not expose draft text, claims or invalid references', () => {
    const base = { id: 'test', categories: [], source: 'draft', count: 3, arabic: 'draft' };
    expect(verifiedRange(base)).toBeNull();
    expect(verifiedRange({ ...base, quran: [{ surah: 1, from: 1, to: 8 }] })).toBeNull();
    for (const c of ['after-prayer', 'quranic', 'morning', 'evening', 'sleep'] as const) {
      const cards = available(c);
      expect(cards.length).toBeGreaterThan(0);
      for (const card of cards) {
        expect(card.source).toMatch(/^Quran /);
        expect(card.virtue).toBeUndefined();
        expect(card.arabic).toBeUndefined();
      }
    }
    expect(
      revision.safeParse({ id: 'a', category: 'hadith', source: 'x', status: 'reviewed', version: 1 }).success,
    ).toBe(false);
  });
});

import { restoreCompanion } from '../src/companion/persistence';
describe('local migration', () => {
  it('preserves a previous name, setting and colour while adding new defaults', () => {
    const saved = { profile: { ...DEFAULT_COMPANION, name: 'Mimi', species: 'light' } };
    expect(restoreCompanion(saved)).toMatchObject({ ...saved, memory: { enabled: false }, inventory: [], trip: null });
    expect(restoreCompanion({}).profile).toMatchObject(DEFAULT_COMPANION);
  });
  it('discards malformed saved motion, inventory, voice and memory fields', () => {
    const state = restoreCompanion({
      profile: { name: 'S', speed: 20, quality: 'bad' },
      inventory: ['paid'],
      memory: { enabled: true },
      trip: { id: 'bogus', end: 1 },
    });
    expect(state).toMatchObject({
      profile: { name: 'S', quality: 'auto' },
      inventory: [],
      trip: null,
      memory: { enabled: false },
    });
    expect(state.profile.speed).toBeUndefined();
  });
});
import { welcome } from '../src/companion/dialogue';
describe('date context', () => {
  const day = {
    day: '2026-12-15',
    hour: 10,
    hijri: { month: 3, day: 1 },
    language: 'en',
    personality: 'gentle',
  } as const;
  it('uses the supplied Hijri calendar and local Friday', () => {
    expect(welcome({ ...day, hijri: { month: 10, day: 1 }, name: 'A' })).toBe('Eid Mubarak, A!');
    expect(welcome({ ...day, day: '2026-12-18' })).toContain('Friday');
    expect(welcome({ ...day, hijri: { month: 9, day: 1 } })).toContain('Ramadan');
  });
});
