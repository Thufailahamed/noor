import { dateInZone, localMidnightUtc, zonedTimeToUtc } from '@noor-together/shared-utils';
import { describe, expect, it } from 'vitest';
import { defaultRecommendationSettings, pickRecommended, recommendationWeights, scoreQuestion, sensitivityAllowed, type RecommendationContext, type ScorableQuestion } from '../src/lib/recommend';

const question = (id: string, category: string, sensitivity = 'general', depth = 2): ScorableQuestion => ({
  id, category, subcategory: 'general', emotional_depth: depth, sensitivity, stages: ['newlywed', 'established'],
});
const empty: RecommendationContext = { completedCategories: {}, savedCategories: {}, skippedCategories: {}, recentCategories: [] };

describe('weighted question recommendations', () => {
  it('never selects a question beyond the sensitivity preference', () => {
    expect(sensitivityAllowed('general', 'general')).toBe(true);
    expect(sensitivityAllowed('reflective', 'general')).toBe(false);
    expect(sensitivityAllowed('reflective', 'reflective')).toBe(true);
    expect(sensitivityAllowed('sensitive', 'reflective')).toBe(false);
    expect(sensitivityAllowed('religious', 'sensitive')).toBe(false);
    const settings = { ...defaultRecommendationSettings, sensitivityPreference: 'general' as const };
    expect(pickRecommended([question('s', 'love', 'sensitive'), question('g', 'fun', 'general')], settings, empty, new Set(), 1)?.id).toBe('g');
  });

  it('favours interests, stage and saved categories, and penalises skipped or avoided categories', () => {
    const settings = { ...defaultRecommendationSettings, interests: ['love'], stage: 'newlywed' as const };
    const love = question('love', 'love');
    const fun = question('fun', 'fun');
    expect(scoreQuestion(love, settings, empty, new Set(), 1)).toBeGreaterThan(scoreQuestion(fun, settings, empty, new Set(), 1));
    const skippedCtx = { ...empty, skippedCategories: { fun: 2 } };
    expect(scoreQuestion(love, settings, skippedCtx, new Set(), 1)).toBeGreaterThan(scoreQuestion(fun, settings, skippedCtx, new Set(), 1));
    const avoid = { ...settings, avoidCategories: ['love'] };
    expect(pickRecommended([love, fun], avoid, empty, new Set(), 1)?.id).toBe('fun');
    const saved = { ...empty, savedCategories: { fun: 3 } };
    expect(scoreQuestion(fun, { ...defaultRecommendationSettings }, saved, new Set(), 1)).toBeGreaterThan(scoreQuestion(question('memory', 'memories'), { ...defaultRecommendationSettings }, saved, new Set(), 1));
  });

  it('encourages diversity across recent categories and keeps gentle pacing light', () => {
    const recent: RecommendationContext = { ...empty, recentCategories: ['love', 'love', 'love'] };
    expect(scoreQuestion(question('love', 'love'), defaultRecommendationSettings, recent, new Set(), 1)).toBeLessThan(scoreQuestion(question('fun', 'fun'), defaultRecommendationSettings, recent, new Set(), 1));
    expect(recommendationWeights.diversityPenaltyPerRecent).toBeGreaterThan(0);
    const gentle = { ...defaultRecommendationSettings, pacing: 'gentle' as const };
    const curious = { ...defaultRecommendationSettings, pacing: 'curious' as const };
    expect(scoreQuestion(question('light', 'fun', 'general', 1), gentle, empty, new Set(), 1)).toBeGreaterThan(scoreQuestion(question('deep', 'fun', 'general', 5), gentle, empty, new Set(), 1));
    expect(scoreQuestion(question('deep', 'fun', 'general', 5), curious, empty, new Set(), 1)).toBeGreaterThan(scoreQuestion(question('light', 'fun', 'general', 1), curious, empty, new Set(), 1));
  });

  it('never recommends a question the couple has already seen', () => {
    expect(pickRecommended([question('seen', 'love')], defaultRecommendationSettings, empty, new Set(['seen']), 1)).toBeNull();
  });
});

describe('time-zone scheduling helpers', () => {
  it('converts local wall time to UTC across offsets and DST', () => {
    expect(zonedTimeToUtc('2027-01-15', '09:00:00', 'UTC')).toBe(Date.parse('2027-01-15T09:00:00Z'));
    expect(zonedTimeToUtc('2027-01-15', '09:00:00', 'Asia/Colombo')).toBe(Date.parse('2027-01-15T03:30:00Z'));
    expect(zonedTimeToUtc('2027-07-15', '09:00:00', 'America/New_York')).toBe(Date.parse('2027-07-15T13:00:00Z'));
    expect(zonedTimeToUtc('2027-01-15', '09:00:00', 'America/New_York')).toBe(Date.parse('2027-01-15T14:00:00Z'));
    // DST spring forward in New York (2027-03-14): local midnight is already EDT.
    expect(localMidnightUtc('2027-03-14', 'America/New_York')).toBe(Date.parse('2027-03-14T05:00:00Z'));
    expect(localMidnightUtc('2027-03-13', 'America/New_York')).toBe(Date.parse('2027-03-13T05:00:00Z'));
  });

  it('computes the same calendar day used by daily questions', () => {
    const instant = Date.parse('2027-01-15T02:00:00Z');
    expect(dateInZone(instant, 'UTC')).toBe('2027-01-15');
    expect(dateInZone(instant, 'Asia/Colombo')).toBe('2027-01-15');
    expect(dateInZone(instant, 'America/Los_Angeles')).toBe('2027-01-14');
  });
});
