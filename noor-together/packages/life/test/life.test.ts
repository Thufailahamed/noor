import { describe, expect, it } from 'vitest';
import {
  addMinor, addRecurringPeriod, allocateByWeights, allocationsReconcile, buildShoppingDraft, classifyProduct,
  computeAllocation, convertWithSnapshot, estimateRecurring, estimateShoppingTotal, eventsToIcs, expandEvent, expandSchedule,
  filterEventsForViewer, formatMinor, lifeArtworkAssets, lifeModuleDefinitions, localDateString, makeRateSnapshot, mulRatio,
  packingTemplateSeeds, parseAmount, parseIcs, planningRoomObjects, planningTemplates, productDictionaryEntries, projectSavings,
  recipeCollections, reportInCurrency, scaleIngredientLine, scaleIngredients, seedRecipes, shoppingCategories, shoppingCategoryKeys,
  summarizeBudget, utcToZonedParts, visibilityFor, zonedTimeToUtc, artworkTargets, ourLifeTemplateCounts,
} from '../src/index';
import { applyPendingMutations, enqueueMutation, hasConflict, markMutationResult, nextPending } from '../src/offline';

describe('fixed-precision money', () => {
  it('parses and formats currencies without floating point', () => {
    expect(parseAmount('12.34', 'USD')).toBe(1234);
    expect(parseAmount('12.3', 'USD')).toBe(1230);
    expect(parseAmount('1,234.50', 'USD')).toBe(123450);
    expect(parseAmount('-0.50', 'USD')).toBe(-50);
    expect(parseAmount('1.234', 'KWD')).toBe(1234);
    expect(parseAmount('500', 'JPY')).toBe(500);
    expect(parseAmount('1234', 'USD', { minor: true })).toBe(1234);
    expect(() => parseAmount('1.234', 'USD')).toThrow(/decimal/);
    expect(() => parseAmount('abc', 'USD')).toThrow();
    expect(formatMinor(1234, 'USD')).toContain('12.34');
    expect(formatMinor(-50, 'USD')).toContain('-0.50');
    expect(formatMinor(1234, 'KWD')).toContain('1.234');
    expect(formatMinor(500, 'JPY')).toContain('500');
    expect(() => parseAmount('1.2', 'XXX' as string)).toThrow(/Unsupported/);
  });

  it('rounds deterministically half away from zero', () => {
    expect(mulRatio(5, 1, 2)).toBe(3);
    expect(mulRatio(-5, 1, 2)).toBe(-3);
    expect(mulRatio(15, 1, 10)).toBe(2);
    expect(mulRatio(25, 1, 10)).toBe(3);
    expect(addMinor(100, -40, 5)).toBe(65);
    expect(() => addMinor(Number.MAX_SAFE_INTEGER, 1)).toThrow();
  });

  it('allocates equal and weighted shares exactly', () => {
    expect(allocateByWeights(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocateByWeights(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
    expect(allocateByWeights(10, [0, 1])).toEqual([0, 10]);
    expect(computeAllocation(1000, { mode: 'equal', participantCount: 2 })).toEqual([500, 500]);
    expect(computeAllocation(1001, { mode: 'equal', participantCount: 2 })).toEqual([501, 500]);
    expect(computeAllocation(1000, { mode: 'percentage', participantCount: 2, percentages: [6000, 4000] })).toEqual([600, 400]);
    expect(computeAllocation(1000, { mode: 'custom', participantCount: 2, amounts: [700, 300] })).toEqual([700, 300]);
    expect(allocationsReconcile(1000, [700, 300])).toBe(true);
    expect(allocationsReconcile(1000, [700, 301])).toBe(false);
  });

  it('rejects invalid allocations', () => {
    expect(() => computeAllocation(1000, { mode: 'percentage', participantCount: 2, percentages: [5000, 4900] })).toThrow(/100%/);
    expect(() => computeAllocation(1000, { mode: 'custom', participantCount: 2, amounts: [500, 400] })).toThrow(/add up/);
    expect(() => computeAllocation(1000, { mode: 'custom', participantCount: 2, amounts: [-100, 1100] })).toThrow(/negative/);
    expect(() => computeAllocation(0, { mode: 'equal', participantCount: 0 })).toThrow();
    expect(() => computeAllocation(-1000, { mode: 'custom', participantCount: 2, amounts: [600, -1600] })).toThrow(/positive/);
  });

  it('summarizes budgets neutrally and consistently', () => {
    const summary = summarizeBudget([
      { category: 'groceries', plannedMinor: 50000, actualMinor: 42000, rolloverMinor: 5000 },
      { category: 'dining', plannedMinor: 10000, actualMinor: 12000 },
    ], { rollover: true });
    expect(summary.plannedMinor).toBe(60000);
    expect(summary.actualMinor).toBe(54000);
    expect(summary.rolloverAppliedMinor).toBe(5000);
    expect(summary.remainingMinor).toBe(11000);
    expect(summary.categories[0]!.remainingMinor).toBe(13000);
    expect(summary.categories[1]!.overBudget).toBe(true);
    expect(summary.categories[1]!.utilizationBasisPoints).toBe(12000);
  });

  it('estimates recurring costs and advances dates without drift', () => {
    expect(estimateRecurring(10000, 'monthly')).toEqual({ monthlyMinor: 10000, annualMinor: 120000 });
    expect(estimateRecurring(10000, 'weekly')).toEqual({ monthlyMinor: 43333, annualMinor: 520000 });
    expect(addRecurringPeriod('2026-01-31', 'monthly')).toBe('2026-02-28');
    expect(addRecurringPeriod('2028-01-31', 'monthly')).toBe('2028-02-29');
    expect(addRecurringPeriod('2026-12-15', 'quarterly')).toBe('2027-03-15');
    expect(addRecurringPeriod('2026-01-01', 'weekly', 2)).toBe('2026-01-15');
    expect(addRecurringPeriod('2026-01-01', 'custom_days', 1, 10)).toBe('2026-01-11');
  });

  it('projects savings with zero-return default and scenario labels', () => {
    const zero = projectSavings({ targetMinor: 120000, currentMinor: 20000, monthlyContributionMinor: 10000, fromDate: '2026-01-01' });
    expect(zero.assumption.monthlyReturnBasisPoints).toBe(0);
    expect(zero.monthsToTarget).toBe(10);
    expect(zero.estimatedCompletionDate).toBe('2026-11-01');
    expect(zero.formula.some((l) => l.includes('No investment return is assumed'))).toBe(true);
    const dated = projectSavings({ targetMinor: 120000, currentMinor: 20000, monthlyContributionMinor: 5000, targetDate: '2026-07-01', fromDate: '2026-01-01' });
    expect(dated.monthsUntilTargetDate).toBe(6);
    expect(dated.requiredMonthlyContributionMinor).toBe(16667);
    expect(dated.onTrackAtTargetDate).toBe(false);
    expect(dated.projectedAtTargetDateMinor).toBe(50000);
    const hypothetical = projectSavings({ targetMinor: 120000, currentMinor: 20000, monthlyContributionMinor: 10000, monthlyReturnBasisPoints: 100, fromDate: '2026-01-01' });
    expect(hypothetical.monthsToTarget).not.toBeNull();
    expect(hypothetical.assumption.label).toMatch(/hypothetical/i);
    expect(hypothetical.formula.some((l) => l.includes('not a guarantee'))).toBe(true);
    const stuck = projectSavings({ targetMinor: 100000, currentMinor: 0, monthlyContributionMinor: 0 });
    expect(stuck.monthsToTarget).toBeNull();
    expect(() => projectSavings({ targetMinor: 0, currentMinor: 0, monthlyContributionMinor: 0 })).toThrow();
  });

  it('converts only with an explicit historical snapshot and preserves provenance', () => {
    const snapshot = makeRateSnapshot({ baseCurrency: 'USD', quoteCurrency: 'AED', rate: '3.6725', source: 'user_entered', effectiveAt: 1700000000000, capturedAt: 1700000001000 });
    const converted = convertWithSnapshot(10000, 'USD', 'AED', snapshot);
    expect(converted.minor).toBe(36725);
    expect(converted.currency).toBe('AED');
    expect(converted.rateSnapshot.effectiveAt).toBe(1700000000000);
    // Different decimal precision: KWD (3) -> JPY (0)
    const kwdJpy = makeRateSnapshot({ baseCurrency: 'KWD', quoteCurrency: 'JPY', rate: '500.5' });
    // 1.234 KWD × 500.5 = 617.617 JPY → 618 whole yen (0-decimal currency).
    expect(convertWithSnapshot(1234, 'KWD', 'JPY', kwdJpy).minor).toBe(618);
    expect(() => convertWithSnapshot(100, 'USD', 'EUR', snapshot)).toThrow(/does not match/);
    const report = reportInCurrency([
      { amountMinor: 1000, currency: 'USD' }, { amountMinor: 36725, currency: 'AED' }, { amountMinor: 500, currency: 'EUR' },
    ], 'USD');
    // AED row has its own snapshot -> our helper expects snapshot on non-reporting rows.
    expect(report.converted[1]!.missingRate).toBe(true);
  });

  it('reports multi-currency totals with per-row snapshots and flags missing rates', () => {
    const rate = makeRateSnapshot({ baseCurrency: 'AED', quoteCurrency: 'USD', rate: '0.2723' });
    const report = reportInCurrency([
      { amountMinor: 10000, currency: 'USD' }, { amountMinor: 36725, currency: 'AED', rateSnapshot: rate }, { amountMinor: 500, currency: 'EUR' },
    ], 'USD');
    expect(report.missingRates).toBe(1);
    expect(report.converted[1]!.reportingMinor).toBe(10000);
    expect(report.totalMinor).toBe(20000);
  });
});

describe('couple calendar and privacy', () => {
  const base = {
    id: 'e1', calendarId: 'c1', ownerId: 'u1', title: 'Dentist', description: 'Sensitive note', startAt: Date.UTC(2026, 0, 5, 10), endAt: Date.UTC(2026, 0, 5, 11),
    timeZone: 'UTC', location: 'Clinic', category: 'appointment' as const, visibility: 'private' as const,
  };

  it('keeps private events hidden unless explicitly shared', () => {
    expect(visibilityFor(base, 'owner')).toBe('details');
    expect(visibilityFor(base, 'spouse')).toBe('hidden');
    expect(visibilityFor({ ...base, calendarSharing: 'availability' }, 'spouse')).toBe('busy');
    expect(visibilityFor({ ...base, calendarSharing: 'details' }, 'spouse')).toBe('details');
    expect(visibilityFor({ ...base, calendarSharing: 'categories', calendarSharedCategories: ['appointment'] }, 'spouse')).toBe('details');
    expect(visibilityFor({ ...base, calendarSharing: 'categories', calendarSharedCategories: ['family'] }, 'spouse')).toBe('hidden');
    const masked = filterEventsForViewer([{ ...base, calendarSharing: 'availability' }], 'u2', 'u1');
    expect(masked[0]!.masked).toBe(true);
    expect(masked[0]!.title).toBeNull();
    expect(masked[0]!.location).toBeNull();
    expect(masked[0]!.description).toBeNull();
    expect(masked[0]!.visibility).toBe('busy');
  });

  it('preserves local wall time across a DST change', () => {
    const start = zonedTimeToUtc(2026, 3, 7, 9, 0, 'America/New_York');
    expect(utcToZonedParts(start, 'America/New_York')).toMatchObject({ hour: 9, minute: 0 });
    const event = { startAt: start, endAt: start + 3_600_000, allDay: false, timeZone: 'America/New_York', recurrence: { frequency: 'daily' as const, count: 4 } };
    const occurrences = expandEvent(event, { from: start, to: start + 10 * 86_400_000 });
    expect(occurrences).toHaveLength(4);
    for (const occ of occurrences) {
      const p = utcToZonedParts(occ.occurrenceStart, 'America/New_York');
      expect(p.hour).toBe(9);
      expect(p.minute).toBe(0);
    }
    // Offset changed from -5h to -4h between Mar 7 and Mar 8.
    expect(occurrences[0]!.occurrenceStart).toBe(Date.UTC(2026, 2, 7, 14));
    expect(occurrences[1]!.occurrenceStart).toBe(Date.UTC(2026, 2, 8, 13));
    expect(localDateString(occurrences[1]!.occurrenceStart, 'America/New_York')).toBe('2026-03-08');
  });

  it('expands weekly, monthly and yearly recurrences within bounds', () => {
    const start = Date.UTC(2026, 0, 31, 9);
    const weekly = expandEvent({ startAt: start, endAt: start + 3_600_000, timeZone: 'UTC', recurrence: { frequency: 'weekly', weekdays: [1, 3], interval: 1, count: 4 } },
      { from: start, to: start + 30 * 86_400_000 });
    expect(weekly.map((o) => new Date(o.occurrenceStart).toISOString().slice(0, 10))).toEqual(['2026-02-02', '2026-02-04', '2026-02-09', '2026-02-11']);
    const monthly = expandEvent({ startAt: start, endAt: null, timeZone: 'UTC', recurrence: { frequency: 'monthly', count: 3 } },
      { from: start, to: start + 120 * 86_400_000 });
    expect(monthly.map((o) => new Date(o.occurrenceStart).toISOString().slice(0, 10))).toEqual(['2026-01-31', '2026-02-28', '2026-03-31']);
    const yearly = expandEvent({ startAt: start, endAt: null, timeZone: 'UTC', recurrence: { frequency: 'yearly', count: 2 } },
      { from: start, to: start + 400 * 86_400_000 });
    expect(yearly).toHaveLength(2);
    expect(() => expandEvent({ startAt: start, endAt: null, timeZone: 'UTC', recurrence: { frequency: 'daily' } }, { from: 0, to: 6 * 366 * 86_400_000 })).toThrow(/5 year/);
    const until = expandEvent({ startAt: start, endAt: null, timeZone: 'UTC', recurrence: { frequency: 'daily', interval: 1, until: start + 2 * 86_400_000 } },
      { from: start, to: start + 10 * 86_400_000 });
    expect(until).toHaveLength(3);
  });

  it('expands a schedule sorted and bounded', () => {
    const event = { ...base, visibility: 'shared' as const, recurrence: { frequency: 'daily' as const, count: 5 } };
    const items = expandSchedule([event], Date.UTC(2026, 0, 5), Date.UTC(2026, 0, 20), 3);
    expect(items).toHaveLength(3);
    expect(items[0]!.occurrenceStart).toBeLessThan(items[2]!.occurrenceStart);
  });

  it('round-trips ICS export and import with recurrence', () => {
    const event = { ...base, title: 'Date, night; with\\slash', recurrence: { frequency: 'weekly' as const, interval: 2, weekdays: [5], count: 6 }, visibility: 'shared' as const, calendarSharing: 'details' as const };
    const ics = eventsToIcs([event], 'Us');
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=FR;COUNT=6');
    const parsed = parseIcs(ics);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]!.title).toBe('Date, night; with\\slash');
    expect(parsed[0]!.startAt).toBe(event.startAt);
    expect(parsed[0]!.recurrence).toMatchObject({ frequency: 'weekly', interval: 2, weekdays: [5], count: 6 });
    const allDay = eventsToIcs([{ id: 'a', title: 'Eid', startAt: Date.UTC(2026, 2, 20), endAt: Date.UTC(2026, 2, 21), allDay: true, timeZone: 'UTC' }]);
    const parsedDay = parseIcs(allDay)[0]!;
    expect(parsedDay.allDay).toBe(true);
    expect(parsedDay.startAt).toBe(Date.UTC(2026, 2, 20));
  });
});

describe('shopping, meals and catalogs', () => {
  it('classifies products deterministically into all supported categories', () => {
    expect(classifyProduct('Red lentils')).toBe('pantry');
    expect(classifyProduct('bananas')).toBe('fruits');
    expect(classifyProduct('Chicken thighs')).toBe('meat_seafood');
    expect(classifyProduct('Whole milk')).toBe('dairy');
    expect(classifyProduct('Dish soap')).toBe('household');
    expect(classifyProduct('Baby wipes')).toBe('baby');
    expect(classifyProduct('Cat food')).toBe('pet');
    expect(classifyProduct('Mystery item')).toBe('other');
    const entries = productDictionaryEntries();
    expect(entries.length).toBeGreaterThan(150);
    expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length);
    expect(Object.keys(shoppingCategories)).toHaveLength(shoppingCategoryKeys.length);
  });

  it('merges grocery duplicates and respects manual categories', () => {
    const draft = buildShoppingDraft([
      { name: 'Tomatoes', quantity: 2, unit: 'kg' }, { name: 'tomatoes', quantity: 1, unit: 'kg' },
      { name: 'Tomatoes', quantity: 3, unit: null }, { name: 'Oats', quantity: 200, unit: 'g', category: 'other' },
    ]);
    const tomatoesKg = draft.find((i) => i.name.toLowerCase() === 'tomatoes' && i.unit === 'kg')!;
    expect(tomatoesKg.quantity).toBe(3);
    expect(draft.find((i) => i.category === 'other')!.name).toBe('Oats');
    expect(estimateShoppingTotal([{ estimatedPriceMinor: 199, quantity: 3 }, { estimatedPriceMinor: 250, quantity: null }, { estimatedPriceMinor: null, quantity: 1 }])).toBe(847);
  });

  it('scales recipes and ingredient lines', () => {
    const scaled = scaleIngredients([{ name: 'Rice', quantity: 200, unit: 'g' }, { name: 'Salt', quantity: null, unit: 'pinch' }], 4, 6);
    expect(scaled[0]!.quantity).toBe(300);
    expect(scaled[1]!.quantity).toBeNull();
    expect(scaleIngredientLine('1 1/2 cups rice', 2)).toBe('3 cups rice');
    expect(scaleIngredientLine('200 g lentils', 1.5)).toBe('300 g lentils');
    expect(() => scaleIngredients([], 0, 2)).toThrow();
  });

  it('ships complete original catalogs with provenance', () => {
    const assets = lifeArtworkAssets();
    for (const [category, target] of Object.entries(artworkTargets)) {
      expect(assets.filter((a) => a.category === category), category).toHaveLength(target);
    }
    expect(assets.every((a) => a.provenance.includes('Original NOOR') && a.license.length > 0)).toBe(true);
    expect(new Set(assets.map((a) => a.id)).size).toBe(assets.length);
    expect(recipeCollections).toHaveLength(10);
    expect(seedRecipes.length).toBeGreaterThanOrEqual(20);
    expect(new Set(seedRecipes.map((r) => r.key)).size).toBe(seedRecipes.length);
    expect(packingTemplateSeeds).toHaveLength(7);
    expect(planningRoomObjects).toHaveLength(20);
    expect(planningTemplates).toHaveLength(30);
    expect(lifeModuleDefinitions.length).toBeGreaterThanOrEqual(15);
    const counts = ourLifeTemplateCounts();
    expect(counts.artwork).toBe(counts.artworkTargetsTotal);
  });

  it('queues offline mutations idempotently and detects conflicts', () => {
    let queue = enqueueMutation([], { id: 'm1', entity: 'shopping_item', entityId: 'i1', op: 'update', payload: { checked: true }, baseVersion: 2, clientMutationId: 'c1', createdAt: 1 });
    queue = enqueueMutation(queue, { id: 'm1', entity: 'shopping_item', entityId: 'i1', op: 'update', payload: { checked: true }, baseVersion: 2, clientMutationId: 'c1', createdAt: 1 });
    expect(queue).toHaveLength(1);
    expect(nextPending(queue)!.id).toBe('m1');
    queue = markMutationResult(queue, 'm1', { ok: false, error: 'offline', retryable: true });
    expect(queue[0]!.attempts).toBe(1);
    expect(queue[0]!.state).toBe('pending');
    queue = markMutationResult(queue, 'm1', { ok: false, error: 'version_conflict', retryable: false });
    expect(queue[0]!.state).toBe('conflict');
    expect(hasConflict({ baseVersion: 2 }, 3)).toBe(true);
    expect(hasConflict({ baseVersion: 3 }, 3)).toBe(false);
    const merged = applyPendingMutations([{ id: 'i1', version: 2, checked: false }], [{ ...queue[0]!, state: 'pending', op: 'update', payload: { checked: true } }], (e, m) => ({ ...e, ...(m.payload as { checked: boolean }) }));
    expect(merged[0]!.checked).toBe(true);
  });
});
