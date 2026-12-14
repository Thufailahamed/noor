import { describe, expect, it } from 'vitest';
import { planBookmarks } from '../src/sync';

describe('planBookmarks', () => {
  it('keeps both sides on a first sync and removes nothing', () => {
    expect(planBookmarks(['1:1', '2:255'], ['2:255', '18:10'], [])).toEqual({
      upload: ['1:1'],
      deleteRemote: [],
      addLocal: ['18:10'],
      removeLocal: [],
      merged: ['1:1', '2:255', '18:10'],
    });
  });

  it('sends a removal made on this device to the account', () => {
    const plan = planBookmarks(['1:1'], ['1:1', '2:255'], ['1:1', '2:255']);
    expect(plan.deleteRemote).toEqual(['2:255']);
    expect(plan.addLocal).toEqual([]);
    expect(plan.merged).toEqual(['1:1']);
  });

  it('applies a removal made on another device', () => {
    const plan = planBookmarks(['1:1', '2:255'], ['1:1'], ['1:1', '2:255']);
    expect(plan.removeLocal).toEqual(['2:255']);
    expect(plan.upload).toEqual([]);
    expect(plan.merged).toEqual(['1:1']);
  });

  it('does nothing when both sides removed the same bookmark', () => {
    expect(planBookmarks([], [], ['1:1'])).toEqual({ upload: [], deleteRemote: [], addLocal: [], removeLocal: [], merged: [] });
  });

  it('is stable once applied', () => {
    const first = planBookmarks(['1:1'], ['2:2'], []);
    const again = planBookmarks(first.merged, first.merged, first.merged);
    expect([again.upload, again.deleteRemote, again.addLocal, again.removeLocal]).toEqual([[], [], [], []]);
  });
});
