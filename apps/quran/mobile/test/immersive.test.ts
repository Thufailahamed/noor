import { alignedWordIndex, verifiedWordTimings } from '@noor/quran-content';
import { prepareStudioComposition, type StudioMedia, type StudioRights, type StudioSpec } from '../src/immersive/studio';
import { describe, expect, it } from 'vitest';
import { adjacentAyah, advanceQueue, fitJourney, needsTimings, passageEnd, validPassage } from '../src/immersive/session';

describe('Immersive passages', () => {
  it('navigates between chapters and stops at either end of the Quran', () => {
    expect(adjacentAyah(1, 1, -1)).toBeNull();
    expect(adjacentAyah(1, 7, 1)).toEqual({ surah: 2, ayah: 1 });
    expect(adjacentAyah(2, 1, -1)).toEqual({ surah: 1, ayah: 7 });
    expect(adjacentAyah(114, 6, 1)).toBeNull();
  });

  it('requires verified timing data for partial passages', () => {
    expect(validPassage({ surah: 1, from: 4, to: 2 })).toBe(false);
    expect(validPassage({ surah: 114, from: 7 })).toBe(false);
    expect(validPassage({ surah: 1.5, from: 1 })).toBe(false);
    expect(needsTimings({ surah: 1, from: 2 })).toBe(true);
    expect(needsTimings({ surah: 1, from: 1, to: 1 })).toBe(true);
    expect(needsTimings({ surah: 1, from: 1, to: 7 })).toBe(false);
    expect(passageEnd({ surah: 1, from: 1, to: 1 }, [[0, 1020]])).toBe(1020);
    expect(passageEnd({ surah: 1, from: 1, to: 7 }, [[0, 1020]])).toBeUndefined();
  });

  it('advances and repeats the queue only when configured', () => {
    const items = [{ surah: 1, from: 1 }, { surah: 2, from: 1 }];
    expect(advanceQueue({ items, index: 0, repeat: false })?.index).toBe(1);
    expect(advanceQueue({ items, index: 1, repeat: false })).toBeNull();
    expect(advanceQueue({ items, index: 1, repeat: true })?.index).toBe(0);
  });

  it('fits whole passages without truncating an ayah to hit the requested duration', () => {
    const items = [{ surah: 1, from: 1, to: 7 }, { surah: 2, from: 3, to: 8 }];
    expect(fitJourney(items, [90, 90], 160)).toEqual([items[0]]);
    expect(fitJourney(items, [90, 90], 180)).toEqual(items);
    expect(fitJourney(items, [90, 90], 10)).toEqual([items[0]]);
    expect(fitJourney(items, [Number.NaN, 90], 90)).toEqual([]);
  });
});

describe('Verified word highlighting', () => {
  it('preserves ayah-level fallback for bad timestamps or mismatched text', () => {
    expect(verifiedWordTimings([{ ayah: 1, from: 0, to: 100, segments: [[1, 25, 101]] }], [[0, 100]])).toBeUndefined();
    const timings = verifiedWordTimings([{ ayah: 1, from: 0, to: 100, segments: [[1, 0, 24], [2, 25, 49], [1, 50, 74]] }], [[0, 100]]);
    expect(timings?.['1']).toHaveLength(3);
    const exact = [{ text: 'first', position: 1 }, { text: 'second', position: 2 }];
    expect(alignedWordIndex('first second', exact, timings!['1']!, 30)).toBe(1);
    expect(alignedWordIndex('first second', exact, timings!['1']!, 55)).toBe(0);
    expect(alignedWordIndex('different second', exact, timings!['1']!, 30)).toBeNull();
    expect(alignedWordIndex('first second', exact, timings!['1']!, 80)).toBeNull();
  });
});

describe('Studio composition contract', () => {
  const spec: StudioSpec = { surah: 1, from: 2, to: 3, reciter: 7, themeId: 'black', aspectRatio: '9:16', quality: 720 };
  const media: StudioMedia = {
    reciter: 7, surah: 1, localAudioUri: 'file:///audio.mp3', recordingId: 'recording', durationMs: 8000,
    timings: Array.from({ length: 7 }, (_, index) => [index * 1000, (index + 1) * 1000]),
  };
  const rights: StudioRights = {
    recordingId: 'recording', themeId: 'black', verified: true, permitsSocialVideo: true, attribution: ['Reciter credit'],
  };
  const frames = [
    { fileUri: 'file:///two.png', startMs: 1000, endMs: 2000 },
    { fileUri: 'file:///three.png', startMs: 2000, endMs: 3000 },
  ];
  it('accepts explicitly licensed ranges at verified ayah boundaries', () => {
    expect(prepareStudioComposition(spec, media, rights, frames)).toMatchObject({ fromMs: 1000, toMs: 3000 });
  });
  it('rejects unlicensed recordings, unapproved translations and mid-ayah cuts', () => {
    expect(() => prepareStudioComposition(spec, media, { ...rights, verified: false }, frames)).toThrow('rights');
    expect(() => prepareStudioComposition({ ...spec, translation: 'unknown' }, media, rights, frames)).toThrow('rights');
    expect(() => prepareStudioComposition(spec, media, rights, [frames[0]!, { ...frames[1]!, endMs: 2500 }])).toThrow('complete ayah');
  });
});
