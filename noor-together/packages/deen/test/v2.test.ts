import { describe, expect, it } from 'vitest';
import {
  DASHBOARD_SECTIONS, GARDEN_CATEGORY_KEYS, IMMERSION_ENVIRONMENT_KEYS, PERSONALIZATION_TOPIC_KEYS, RAMADAN_ENVIRONMENT_KEYS, TASBIH_STYLE_META,
  canCancelScheduledLetter, clampJourneyDay, daySegmentFor, dueScheduledLetters, journeyLengthFromDates, nextRepeatMode, normalizeTasbihStyle, personalizationSections,
  sleepTimerRemaining, weekRangeFor,
} from '../src/index';

describe('Phase 6.1 seasonal environments and stationery catalogues', () => {
  it('defines 10 Ramadan Journey environments and 12 Quran Immersion environments', () => {
    expect(RAMADAN_ENVIRONMENT_KEYS).toHaveLength(10);
    expect(new Set(RAMADAN_ENVIRONMENT_KEYS).size).toBe(10);
    expect(IMMERSION_ENVIRONMENT_KEYS).toHaveLength(12);
    expect(IMMERSION_ENVIRONMENT_KEYS).toContain('ramadan-lantern-courtyard');
    expect(IMMERSION_ENVIRONMENT_KEYS).toContain('cloud-night-sky');
  });

  it('defines all nine Dua Garden categories and eight Tasbih styles', () => {
    expect(GARDEN_CATEGORY_KEYS).toEqual(['family', 'marriage', 'health', 'career', 'education', 'children', 'home', 'travel', 'aspirations']);
    expect(TASBIH_STYLE_META.map((s) => s.key)).toEqual(['wood', 'pearl', 'emerald', 'midnight', 'rose_quartz', 'blossom', 'amber', 'minimal']);
    expect(normalizeTasbihStyle('roseQuartz')).toBe('rose_quartz');
    expect(normalizeTasbihStyle('unknown')).toBe('wood');
  });
});

describe('Ramadan Journey length, countdown segments and journal day clamping', () => {
  it('supports both 29-day and 30-day Ramadan months without assuming 30', () => {
    expect(journeyLengthFromDates({ length: 29 })).toBe(29);
    expect(journeyLengthFromDates({ length: 30 })).toBe(30);
    expect(clampJourneyDay(30, 29)).toBe(29);
    expect(clampJourneyDay(null, 29)).toBeNull();
    expect(clampJourneyDay(0, 30)).toBeNull();
    expect(clampJourneyDay(30, 30)).toBe(30);
  });

  it('adapts the daily experience segment to prayer times and never infers worship', () => {
    // Before Fajr
    expect(daySegmentFor({ hour: 4, fajr: 5, maghrib: 18, isha: 19.5 })).toBe('before_fajr');
    expect(daySegmentFor({ hour: 2, fajr: 5, maghrib: 18, isha: 19.5 })).toBe('night');
    expect(daySegmentFor({ hour: 9, fajr: 5, maghrib: 18, isha: 19.5 })).toBe('morning');
    expect(daySegmentFor({ hour: 14, fajr: 5, maghrib: 18, isha: 19.5 })).toBe('afternoon');
    expect(daySegmentFor({ hour: 18.5, fajr: 5, maghrib: 18, isha: 19.5 })).toBe('evening');
    expect(daySegmentFor({ hour: 21, fajr: 5, maghrib: 18, isha: 19.5 })).toBe('night');
    // Fallback without calculated prayer times.
    expect(daySegmentFor({ hour: 3 })).toBe('night');
    expect(daySegmentFor({ hour: 5 })).toBe('before_fajr');
    expect(daySegmentFor({ hour: 10 })).toBe('morning');
    expect(daySegmentFor({ hour: 15 })).toBe('afternoon');
    expect(daySegmentFor({ hour: 19 })).toBe('evening');
    expect(daySegmentFor({ hour: 23 })).toBe('night');
  });

  it('builds a correct week range independent of device time zone', () => {
    expect(weekRangeFor('2026-12-18')).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
    expect(weekRangeFor('not-a-date')).toEqual([]);
  });
});

describe('Deterministic personalization', () => {
  it('shows all sections in default order when disabled or no topics chosen', () => {
    expect(personalizationSections(false, ['duas'])).toEqual([...DASHBOARD_SECTIONS]);
    expect(personalizationSections(true, [])).toEqual([...DASHBOARD_SECTIONS]);
  });

  it('filters optional sections from explicit topics only and keeps a quran baseline', () => {
    expect(PERSONALIZATION_TOPIC_KEYS).toHaveLength(10);
    expect(personalizationSections(true, ['learning', 'duas'])).toEqual(['quran', 'duas', 'learning']);
    expect(personalizationSections(true, ['ramadan', 'calendar'])).toEqual(['quran', 'ramadan', 'calendar']);
    expect(personalizationSections(true, ['unknown-topic'])).toEqual([...DASHBOARD_SECTIONS]);
  });
});

describe('Dua Letters schedule and audio helpers', () => {
  it('only treats future scheduled letters as cancellable and due letters as deliverable', () => {
    const now = 1_000_000;
    expect(canCancelScheduledLetter({ status: 'scheduled', scheduledFor: now + 60_000 }, now)).toBe(true);
    expect(canCancelScheduledLetter({ status: 'scheduled', scheduledFor: now - 60_000 }, now)).toBe(false);
    expect(canCancelScheduledLetter({ status: 'sent', scheduledFor: now + 60_000 }, now)).toBe(false);
    const letters = [
      { id: 'a', status: 'scheduled', scheduledFor: now - 1 },
      { id: 'b', status: 'scheduled', scheduledFor: now + 1000 },
      { id: 'c', status: 'draft', scheduledFor: null },
      { id: 'd', status: 'sent', scheduledFor: now - 5000 },
    ];
    expect(dueScheduledLetters(letters, now).map((l) => l.id)).toEqual(['a']);
  });

  it('cycles repeat modes and computes sleep timer remaining time', () => {
    expect(nextRepeatMode('off')).toBe('surah');
    expect(nextRepeatMode('surah')).toBe('one');
    expect(nextRepeatMode('one')).toBe('off');
    expect(sleepTimerRemaining(null)).toBeNull();
    expect(sleepTimerRemaining(1_000_000 + 5_000, 1_000_000)).toBe(5);
    expect(sleepTimerRemaining(1_000_000 - 5_000, 1_000_000)).toBe(0);
  });
});
