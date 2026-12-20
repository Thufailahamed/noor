import { describe, expect, it } from 'vitest';
import {
  aggregateIngredients, applyPantryDeduction, applyRecommendationFeedback, automationActions, automationTemplates, automationTemplateCategories,
  automationTriggers, anniversaryPreparationPlan, approvedReflections, autopilotTemplates, buildAnnualPlanningBook, buildCashFlowForecast,
  buildDailyTimeline, buildEveningReview, buildGroceryList, buildMealPrepPlan, buildMorningBriefing, buildProjectFromTemplate,
  buildTemplateApplication, buildWeeklyReviewFlow, calculateAnnualHouseholdExpenses, calculateDebtRepaymentSchedule, calculateEmergencyFund,
  calculateHouseholdAffordability, calculateMonthlyContributionRequired, calculateRenovationBudget, calculateSavingsTarget, calculateSubscriptionCosts,
  calculateTripBudget, celebrationTemplates, compareFinancialScenarios, computeProjectProgress, conditionFieldsByEvent, convertQuantity,
  createDomainEvent, defaultBriefingPreferences, defaultExecutionPolicy, defaultRecommendationPreference, DEFAULT_SCHEDULING_PREFERENCES as defaultSchedulingPreferences,
  describeAutomationRule, detectDependencyCycles, evaluateAutomationRule, evaluateConditions, filterDismissedInsights, filterRecipeCandidates,
  findMutualTimes, freeIntervalsForUser, generateRecommendations, intelligentArtCategoryTargets, intelligentLifeArtworkAssets,
  intelligentLifeCatalogCounts, intelligentLifePalette, isDomainEvent, movingHomeTemplate, parseQuickCapture, planningRoomV2Objects,
  planningTemplateByKey, planningTemplateCatalog, planningTemplateCategories, planningTemplateCounts, projectCategories, projectTemplates,
  rankSearchResults, recipeContainsAllergen, recommendWeeklyMeals, replaceSuggestedMeal, roundQuantity, runFinancialCalculator,
  scaleIngredientsForServings, scoreRecipe, seasonalContextFor, simulateAutomationRule, simulateFinancialScenario, suggestIngredientReuse,
  suggestSchedule, topologicalOrder, validateAutomationRule, weeklyReviewFlowSections, buildFinancialInsights, reorderTimelineItem, type AutomationRuleDefinition, type RecipeCandidate,
} from '../src';

const TZ = 'Asia/Dubai';
const MONDAY = '2026-06-01';
const NOW = Date.UTC(2026, 5, 1, 4, 0, 0); // 08:00 Dubai

function rule(overrides: Partial<AutomationRuleDefinition> = {}): AutomationRuleDefinition {
  return {
    id: 'rule-1', ownerId: 'u1', scope: 'shared', name: 'Meal to groceries',
    trigger: { type: 'meal_plan_updated', config: {} }, conditions: null,
    actions: [{ type: 'add_shopping_item', config: { name: 'Fresh herbs' } }],
    executionPolicy: { ...defaultExecutionPolicy }, timeZone: TZ, enabled: true, confirmationRequired: false, version: 1,
    createdAt: 0, updatedAt: 0, ...overrides,
  };
}

describe('Phase 8.1 domain events and automation engine', () => {
  it('creates versioned domain events and validates envelopes', () => {
    const e = createDomainEvent({ type: 'meal.plan.updated', coupleId: 'c1', actorId: 'u1', aggregateId: 'm1', payload: { meal: 'dinner', title: 'Lentil soup' }, occurredAt: 10 });
    expect(e.v).toBe(1);
    expect(e.type).toBe('meal.plan.updated');
    expect(isDomainEvent(e)).toBe(true);
    expect(isDomainEvent({ ...e, type: 'not.real' })).toBe(false);
    expect(createDomainEvent({ type: 'task.created', coupleId: 'c1', aggregateId: 't1', scope: 'personal' }).visibility).toBe('private');
  });

  it('has a bounded trigger and action registry with no unsafe automations', () => {
    expect(automationTriggers.length).toBe(18);
    expect(automationTriggers.map((t) => t.eventType)).toContain('trip.confirmed');
    expect(automationTriggers.map((t) => t.eventType)).not.toContain('message.received');
    expect(automationActions.map((a) => a.type)).toEqual(expect.arrayContaining(['create_task', 'create_draft_event', 'add_shopping_item', 'create_draft_recurring_expense', 'open_planning_workflow']));
    expect(automationActions.map((a) => a.type)).not.toContain('delete_record');
    expect(automationActions.find((a) => a.type === 'create_draft_event')!.requiresConfirmation).toBe(true);
    expect(automationActions.find((a) => a.type === 'create_draft_recurring_expense')!.requiresConfirmation).toBe(true);
  });

  it('provides at least 50 original templates across all 12 categories', () => {
    expect(automationTemplates.length).toBeGreaterThanOrEqual(50);
    const byCategory = Object.fromEntries(automationTemplateCategories.map((c) => [c, automationTemplates.filter((t) => t.category === c).length]));
    for (const c of automationTemplateCategories) expect(byCategory[c], c).toBeGreaterThanOrEqual(4);
    expect(new Set(automationTemplates.map((t) => t.key)).size).toBe(automationTemplates.length);
    expect(automationTemplates.every((t) => t.original && t.title && t.description && t.artKey)).toBe(true);
    // Distinct templates differ by trigger/actions, not only by name.
    expect(new Set(automationTemplates.map((t) => JSON.stringify([t.trigger, t.conditions, t.actions]))).size).toBe(automationTemplates.length);
  });

  it('validates rule complexity, fields, actions, time zone and policies', () => {
    const ok = validateAutomationRule(rule());
    expect(ok.valid).toBe(true);
    expect(ok.requiredPermissions).toEqual(expect.arrayContaining(['read:shared', 'write:shopping_list']));
    expect(ok.requiresConfirmation).toBe(false);

    const badTrigger = validateAutomationRule(rule({ trigger: { type: 'spy_on_spouse', config: {} } }));
    expect(badTrigger.valid).toBe(false);
    expect(badTrigger.errors.join(' ')).toMatch(/Unknown trigger/);

    const badField = validateAutomationRule(rule({ conditions: { op: 'and', items: [{ field: 'spousePrivateMessages', operator: 'contains', value: 'x' }] } }));
    expect(badField.valid).toBe(false);
    expect(badField.errors.join(' ')).toMatch(/not available/);

    const manyConditions = { op: 'and' as const, items: Array.from({ length: 21 }, () => ({ field: 'dayOfWeek', operator: 'eq' as const, value: 1 })) };
    expect(validateAutomationRule(rule({ conditions: manyConditions })).valid).toBe(false);

    const deep = { op: 'and' as const, items: [{ op: 'and' as const, items: [{ op: 'and' as const, items: [{ op: 'and' as const, items: [{ field: 'dayOfWeek', operator: 'eq' as const, value: 1 }] }] }] }] };
    expect(validateAutomationRule(rule({ conditions: deep })).errors.join(' ')).toMatch(/nested deeper/);

    expect(validateAutomationRule(rule({ timeZone: 'Mars/Olympus' })).valid).toBe(false);
    expect(validateAutomationRule(rule({ actions: [{ type: 'create_task', config: { title: 'x', assignTo: 'auto_assign_partner' } }] })).valid).toBe(false);
    expect(validateAutomationRule(rule({ executionPolicy: { ...defaultExecutionPolicy, maxWorkflowDepth: 10 } })).valid).toBe(false);
    expect(validateAutomationRule(rule({ executionPolicy: { ...defaultExecutionPolicy, maxActionsPerRun: 99 } })).valid).toBe(false);
    const sensitive = validateAutomationRule(rule({ actions: [{ type: 'create_draft_event', config: { title: 'Draft' } }] }));
    expect(sensitive.requiresConfirmation).toBe(true);
    expect(describeAutomationRule(rule())).toMatch(/^WHEN When the meal plan is updated.*THEN Add a shopping item/);
  });

  it('evaluates AND/OR conditions and produces explanations', () => {
    const ctx = { fields: { category: 'dairy', amountMinor: 5000, dayOfWeek: 5 }, enabled: true, runsToday: 0, workflowDepth: 0, chainRuleIds: [], now: NOW };
    expect(evaluateConditions({ op: 'and', items: [{ field: 'amountMinor', operator: 'gte', value: 2500 }, { field: 'category', operator: 'in', value: ['dairy', 'bakery'] }] }, ctx).passed).toBe(true);
    expect(evaluateConditions({ op: 'or', items: [{ field: 'amountMinor', operator: 'lt', value: 100 }, { field: 'dayOfWeek', operator: 'eq', value: 5 }] }, ctx).passed).toBe(true);
    expect(evaluateConditions({ op: 'and', items: [{ field: 'amountMinor', operator: 'gt', value: 9000 }] }, ctx).passed).toBe(false);
    expect(evaluateConditions({ op: 'and', items: [{ field: 'budgetId', operator: 'exists', value: true }] }, ctx).passed).toBe(false);
    expect(evaluateConditions({ op: 'and', items: [{ field: 'budgetId', operator: 'exists', value: false }] }, ctx).passed).toBe(true);
    expect(conditionFieldsByEvent['expense.shared.recorded']!.map((f) => f.field)).toContain('amountMinor');
  });

  it('executes matched rules with permissions, limits and loop prevention', () => {
    const r = rule();
    const event = createDomainEvent({ type: 'meal.plan.updated', coupleId: 'c1', actorId: 'u1', aggregateId: 'm1', payload: { meal: 'dinner', title: 'Soup' } });
    const baseCtx = { fields: { meal: 'dinner' }, enabled: true, runsToday: 0, workflowDepth: 0, chainRuleIds: [], now: NOW, ownerActive: true };
    const eval1 = evaluateAutomationRule(r, event, baseCtx);
    expect(eval1.matched).toBe(true);
    expect(eval1.actions).toHaveLength(1);
    expect(evaluateAutomationRule({ ...r, enabled: false }, event, baseCtx).skippedReason).toBe('disabled');
    expect(evaluateAutomationRule(r, event, { ...baseCtx, runsToday: 20 }).skippedReason).toBe('daily_limit');
    expect(evaluateAutomationRule(r, event, { ...baseCtx, chainRuleIds: ['rule-1'] }).skippedReason).toBe('loop_detected');
    expect(evaluateAutomationRule(r, event, { ...baseCtx, workflowDepth: 3 }).skippedReason).toBe('depth_limit');
    expect(evaluateAutomationRule(r, event, { ...baseCtx, grantedPermissions: ['read:shared'] }).skippedReason).toBe('revoked_permission');
    expect(evaluateAutomationRule(r, event, { ...baseCtx, ownerActive: false }).skippedReason).toBe('revoked_permission');
    // Private spouse record cannot trigger shared rule.
    const privateEvent = createDomainEvent({ type: 'meal.plan.updated', coupleId: 'c1', actorId: 'u2', ownerId: 'u2', scope: 'personal', visibility: 'private', aggregateId: 'm2' });
    expect(evaluateAutomationRule(r, privateEvent, baseCtx).skippedReason).toBe('revoked_permission');
    // Trigger config filters.
    const dinnerOnly = rule({ trigger: { type: 'meal_plan_updated', config: { mealSlot: 'dinner' } } });
    expect(evaluateAutomationRule(dinnerOnly, event, baseCtx).matched).toBe(true);
    expect(evaluateAutomationRule(dinnerOnly, createDomainEvent({ type: 'meal.plan.updated', coupleId: 'c1', aggregateId: 'm3', payload: { meal: 'breakfast' } }), { ...baseCtx, fields: { meal: 'breakfast' } }).skippedReason).toBe('trigger_mismatch');
    // Simulation never performs real actions.
    const sim = simulateAutomationRule(r, event);
    expect(sim.simulated).toBe(true);
    expect(sim.wouldMatch).toBe(true);
    expect(sim.affectedRecords).toContain('shopping_list');
    expect(sim.humanReadable).not.toContain('WRONG');
    expect(sim.humanReadable).toContain('Preview: would run now');
    expect(sim.humanReadable.length).toBeGreaterThan(20);
  });
});

describe('Phase 8.1 scheduling engine and shared availability', () => {
  const prefs = { ...defaultSchedulingPreferences, timeZone: TZ, workingHours: { '1': [{ start: '09:00', end: '12:00' }, { start: '13:00', end: '17:00' }] }, quietHours: [] };

  it('schedules flexible tasks around fixed appointments and never moves fixed events', () => {
    const busy = [{ start: Date.UTC(2026, 5, 1, 5, 30), end: Date.UTC(2026, 5, 1, 6, 30), title: 'Dentist', calendarEventId: 'evt-1' }]; // 09:30–10:30 Dubai
    const tasks = [
      { id: 'a', title: 'Deep work', durationMinutes: 60, priority: 1 },
      { id: 'b', title: 'Paperwork', durationMinutes: 45, priority: 2, bufferAfterMinutes: 10 },
      { id: 'c', title: 'Dependency task', durationMinutes: 30, priority: 1, dependsOn: ['a'] },
    ];
    const result = suggestSchedule({ date: MONDAY, now: NOW, preferences: prefs, busy, tasks });
    const fixed = result.blocks.find((b) => b.kind === 'fixed')!;
    expect(fixed.start).toBe(busy[0]!.start);
    expect(fixed.end).toBe(busy[0]!.end);
    expect(result.blocks.every((b) => b.fixed || b.start >= Date.UTC(2026, 5, 1, 5, 0))).toBe(true);
    const a = result.blocks.find((b) => b.taskId === 'a')!;
    const c = result.blocks.find((b) => b.taskId === 'c')!;
    expect(a.end).toBeLessThanOrEqual(c.start);
    expect(result.unscheduled).toHaveLength(0);
    expect(result.requiresConfirmation).toBe(true);
    // Fixed block untouched and flexible never overlaps fixed appointment.
    for (const b of result.blocks.filter((x) => x.kind === 'flexible')) {
      expect(b.start >= busy[0]!.end || b.end <= busy[0]!.start).toBe(true);
    }
  });

  it('respects minimum notice, shortest-window deadline, breaks and reports unscheduled tasks', () => {
    const tightPrefs = { ...prefs, workingHours: { '1': [{ start: '09:00', end: '10:00' }] }, breakMinutes: 10 };
    const lateNow = Date.UTC(2026, 5, 1, 4, 30); // 08:30 Dubai
    const result = suggestSchedule({
      date: MONDAY, now: lateNow, preferences: tightPrefs, busy: [],
      tasks: [
        { id: 'short', title: 'Short', durationMinutes: 30, priority: 1 },
        { id: 'too-long', title: 'Too long', durationMinutes: 90, priority: 2 },
        { id: 'deadline', title: 'Deadline impossible', durationMinutes: 20, priority: 1, latestEnd: Date.UTC(2026, 5, 1, 4, 50) },
      ],
    });
    expect(result.blocks.filter((b) => b.kind === 'flexible')).toHaveLength(1);
    expect(result.unscheduled.map((u) => u.taskId)).toEqual(expect.arrayContaining(['too-long', 'deadline']));
    expect(result.unscheduled.find((u) => u.taskId === 'deadline')!.reason).toBe('deadline_unreachable');
    const noWorkHours = suggestSchedule({ date: MONDAY, now: NOW, preferences: { ...prefs, workingHours: undefined }, busy: [], tasks: [{ id: 'x', title: 'X', durationMinutes: 30 }] });
    expect(noWorkHours.assumptions.join(' ')).toContain('preferred planning hours');
  });

  it('handles DST transitions and time zones for local windows', () => {
    // Europe/London spring forward on 2026-03-29; 09:00 local is 08:00 UTC after transition.
    const london = {
      ...defaultSchedulingPreferences, timeZone: 'Europe/London', quietHours: [],
      workingHours: { '0': [{ start: '09:00', end: '11:00' }] },
    };
    const result = suggestSchedule({ date: '2026-03-29', now: Date.UTC(2026, 2, 28, 0, 0), preferences: london, busy: [], tasks: [{ id: 't', title: 'Task', durationMinutes: 60 }] });
    const block = result.blocks.find((b) => b.taskId === 't')!;
    expect(block.start).toBe(Date.UTC(2026, 2, 29, 8, 0)); // 09:00 BST
    expect(block.end).toBe(Date.UTC(2026, 2, 29, 9, 0));
  });

  it('finds mutually convenient times using only free/busy availability and respects minimum notice and filters', () => {
    const from = Date.UTC(2026, 5, 1, 3, 0); const to = Date.UTC(2026, 5, 3, 17, 0);
    const myFree = freeIntervalsForUser({ from, to, timeZone: TZ, busy: [{ start: Date.UTC(2026, 5, 1, 14, 0), end: Date.UTC(2026, 5, 1, 16, 0) }], workingHours: { '1': [{ start: '17:00', end: '21:00' }], '2': [{ start: '17:00', end: '21:00' }] }, quietHours: [] });
    const partnerFree = freeIntervalsForUser({ from, to, timeZone: TZ, busy: [{ start: Date.UTC(2026, 5, 2, 15, 0), end: Date.UTC(2026, 5, 2, 17, 0) }], workingHours: { '1': [{ start: '17:00', end: '21:00' }], '2': [{ start: '17:00', end: '21:00' }] }, quietHours: [] });
    const slots = findMutualTimes({ from, to, durationMinutes: 60, now: NOW, minimumNoticeMinutes: 60, timeOfDay: 'evening', myFree, partnerFree, requesterTimeZone: TZ, partnerTimeZone: 'Europe/London', maxSuggestions: 4 });
    expect(slots.slots.length).toBeGreaterThan(0);
    for (const slot of slots.slots) {
      expect(slot.end - slot.start).toBe(3_600_000);
      expect(slot.start).toBeGreaterThanOrEqual(NOW + 3_600_000);
      expect(slot.partnerLocalLabel).toBeTruthy();
      const local = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date(slot.start));
      expect(Number(local)).toBeGreaterThanOrEqual(17);
    }
    expect(slots.privacyNote).toContain('never revealed');
    const noOverlap = findMutualTimes({ from, to, durationMinutes: 60, now: NOW, myFree: [{ start: 1000, end: 2000 }], partnerFree: [{ start: 5000, end: 6000 }], requesterTimeZone: TZ });
    expect(noOverlap.slots).toHaveLength(0);
    expect(() => findMutualTimes({ from, to, durationMinutes: 5, now: NOW, myFree: [], partnerFree: [], requesterTimeZone: TZ })).toThrow();
  });
});

describe('Phase 8.1 planner, briefing, review and quick capture', () => {
  it('builds a chronological timeline distinguishing fixed appointments from flexible tasks and protects fixed items', () => {
    const timeline = buildDailyTimeline({
      date: MONDAY, timeZone: TZ, now: NOW,
      events: [{ id: 'e1', title: 'Work meeting', startAt: Date.UTC(2026, 5, 1, 6, 0), endAt: Date.UTC(2026, 5, 1, 7, 0), visibility: 'private', category: 'work' }, { id: 'e2', title: null, masked: true, startAt: Date.UTC(2026, 5, 1, 8, 0), endAt: Date.UTC(2026, 5, 1, 9, 0), visibility: 'busy' }],
      tasks: [{ id: 't1', title: 'Pay bill', status: 'open', dueDate: MONDAY, dueAt: Date.UTC(2026, 5, 1, 9, 0), priority: 'high' }, { id: 't2', title: 'Old task', status: 'open', dueDate: '2026-05-30' }],
      meals: [{ id: 'm1', meal: 'dinner', title: 'Lentil soup', servings: 2 }],
      suggestions: [{ id: 's1', title: 'Suggested walk', startAt: Date.UTC(2026, 5, 1, 10, 0), durationMinutes: 30 }],
    });
    expect(timeline.items.find((i) => i.kind === 'event')!.fixed).toBe(true);
    expect(timeline.items.find((i) => i.masked)!.title).toBe('Busy');
    expect(timeline.items.find((i) => i.sourceId === 't1')!.movable).toBe(true);
    expect(timeline.items.find((i) => i.sourceId === 't2')!.status).toBe('overdue');
    expect(timeline.items.some((i) => i.kind === 'suggestion' && i.optional)).toBe(true);
    // Only flexible items can be reordered; fixed items return not allowed.
    expect(reorderTimelineItem(timeline.items, 'e1', 'later').ok).toBe(false);
    expect(reorderTimelineItem(timeline.items, 's1', 'earlier').ok).toBe(true);
  });

  it('builds deterministic Morning Briefing with privacy-safe notifications and configurable sections', () => {
    const input = {
      userId: 'u1', now: Date.UTC(2026, 5, 1, 3, 30), timeZone: TZ, preferences: { ...defaultBriefingPreferences, timeZone: TZ },
      schedule: [{ id: 'e1', title: 'Private appointment', startAt: 1, visibility: 'private' }],
      reminders: [{ id: 'r1', title: 'Pay electricity', dueAt: 1, category: 'bill' }],
      householdTasks: [{ id: 't1', title: 'Water plants' }], meal: { meal: 'lunch', title: 'Rice and vegetables' },
      sharedActivities: [{ id: 'd1', title: 'Date night', startAt: 1 }], deadlines: [], goals: [{ id: 'g1', title: 'Save for Umrah', progress: 40 }],
    };
    const a = buildMorningBriefing(input); const b = buildMorningBriefing(input);
    expect(a.greeting).toBe('Good morning');
    expect(a.reflection?.text).toBe(b.reflection?.text);
    expect(a.sections.find((s) => s.key === 'schedule')!.count).toBe(1);
    expect(a.notification.privacySafe).toBe(true);
    expect(a.notification.body).not.toContain('Private appointment');
    expect(a.notification.body).not.toContain('Pay electricity');
    expect(a.notification.body).not.toMatch(/[0-9]+\.[0-9]{2}/);
    const minimal = buildMorningBriefing({ ...input, preferences: { ...input.preferences, sections: ['schedule'], includeReflection: false } });
    expect(minimal.reminders).toHaveLength(0);
    expect(minimal.reflection).toBeNull();
    expect(approvedReflections.length).toBeGreaterThanOrEqual(5);
    for (const r of approvedReflections) expect(r.attribution).toContain('Original');
  });

  it('builds a gentle Evening Review without scores or shame', () => {
    const review = buildEveningReview({
      date: MONDAY, timeZone: TZ, now: NOW,
      completed: [{ id: 't1', title: 'Cooked dinner', kind: 'task' }],
      unfinished: [{ id: 't2', title: 'Paperwork', kind: 'task', sourceId: 't2' }],
      tomorrow: [{ id: 'e1', title: 'Dentist', startAt: Date.UTC(2026, 5, 2, 6, 0), kind: 'event', fixed: true }],
      householdNeeds: [{ id: 'h1', title: 'Buy milk' }],
    });
    expect(review.tone.scores).toBe(false);
    expect(review.unfinished[0]!.canReschedule).toBe(true);
    expect(review.summary).toContain('moved to another day');
    expect(review.summary.toLowerCase()).not.toMatch(/fail|score|behind|disappoint/);
    expect(review.tomorrowPriorities[0]!.reason).toBe('Scheduled appointment');
    expect(review.reflectionPrompt).toBeTruthy();
  });

  it('builds weekly review flows and annual planning books', () => {
    const flow = buildWeeklyReviewFlow({ periodStart: '2026-06-01', periodEnd: '2026-06-07', sectionOrder: ['shopping', 'events'], counts: { events: 3, shopping: 5 } });
    expect(flow.autoAssignsTasks).toBe(false);
    expect(flow.autoChangesAppointments).toBe(false);
    expect(flow.sections[0]!.key).toBe('shopping');
    expect(flow.sections).toHaveLength(weeklyReviewFlowSections.length);
    expect(flow.sections[0]!.count).toBe(5);
    const book = buildAnnualPlanningBook({ year: 2027, selected: { goals: [{ title: 'Learn Arabic' }], majorExpenses: [{ title: 'Home repair' }] }, include: ['goals', 'travel'] });
    expect(book.sections.find((s) => s.key === 'goals')!.included).toBe(true);
    expect(book.sections.find((s) => s.key === 'travel')!.included).toBe(true);
    expect(book.privacy).toContain('never included automatically');
    expect(book.year).toBe(2027);
  });

  it('parses supported local quick-capture commands deterministically without external AI', () => {
    const ctx = { now: Date.UTC(2026, 5, 1, 4, 0), timeZone: TZ, defaultCurrency: 'AED' }; // Monday 08:00 Dubai
    const milk = parseQuickCapture('Add milk and eggs to groceries', ctx);
    expect(milk.kind).toBe('shopping_items');
    expect(milk.items!.map((i) => i.name)).toEqual(['Milk', 'Eggs']);
    expect(milk.items![0]!.category).toBe('dairy');
    expect(milk.requiresConfirmation).toBe(false);

    const reminder = parseQuickCapture('Remind me to pay electricity on Friday', ctx);
    expect(reminder.kind).toBe('reminder');
    expect(reminder.fields.title).toBe('Pay electricity');
    expect(reminder.when!.date).toBe('2026-06-05');
    expect(reminder.when!.time).toBe('09:00');

    const dinner = parseQuickCapture('Add dinner together on Saturday at 7 PM', ctx);
    expect(dinner.kind).toBe('calendar_event');
    expect(dinner.title).toBe('Dinner together');
    expect(dinner.fields.category).toBe('date');
    expect(dinner.fields.visibility).toBe('shared');
    expect(dinner.when!.date).toBe('2026-06-06');
    expect(dinner.when!.time).toBe('19:00');
    expect(new Date(dinner.fields.startAt as number).toISOString()).toBe('2026-06-06T15:00:00.000Z'); // 19:00 Dubai

    const expense = parseQuickCapture('Record 150 AED for groceries', ctx);
    expect(expense.kind).toBe('expense');
    expect(expense.fields.amountMinor).toBe(15000);
    expect(expense.fields.currency).toBe('AED');
    expect(expense.fields.category).toBe('groceries');
    expect(expense.fields.visibility).toBe('private');

    const task = parseQuickCapture('Create a task to service the car next month', ctx);
    expect(task.kind).toBe('task');
    expect(task.fields.dueDate).toBe('2026-07-01');

    const note = parseQuickCapture('Note: book the boiler service', ctx);
    expect(note.kind).toBe('note');
    expect(note.fields.visibility).toBe('private');

    const meal = parseQuickCapture('Plan chicken rice for dinner on Sunday', ctx);
    expect(meal.kind).toBe('meal_plan');
    expect(meal.fields.meal).toBe('dinner');
    expect(meal.fields.day).toBe('2026-06-07');

    const goal = parseQuickCapture('Create a goal to build an emergency fund', ctx);
    expect(goal.kind).toBe('goal');

    const savings = parseQuickCapture('Save 5000 AED for Umrah', ctx);
    expect(savings.kind).toBe('savings_goal');
    expect(savings.fields.targetMinor).toBe(500000);

    const project = parseQuickCapture('Add buy tiles to project Home renovation', ctx);
    expect(project.kind).toBe('project_item');
    expect(project.fields.projectName).toBe('Home renovation');

    const ambiguous = parseQuickCapture('buy milk', ctx);
    expect(ambiguous.kind).toBe('shopping_items');
    expect(ambiguous.requiresConfirmation).toBe(true);
    expect(ambiguous.alternatives.length).toBeGreaterThan(0);

    const fallback = parseQuickCapture('The blue folder is in the top drawer', ctx);
    expect(fallback.kind).toBe('note');
    expect(fallback.ambiguous).toBe(true);
    expect(fallback.requiresConfirmation).toBe(true);

    // Deterministic.
    expect(parseQuickCapture('Add milk and eggs to groceries', ctx)).toEqual(milk);
  });
});

describe('Phase 8.1 grocery quantity engine', () => {
  it('converts compatible units only and uses density only when allowed and reliable', () => {
    const kg = convertQuantity(2, 'kg', 'g');
    expect(kg.ok).toBe(true);
    expect(kg.quantity).toBe(2000);
    const cups = convertQuantity(1, 'cup', 'ml');
    expect(cups.ok).toBe(true);
    expect(cups.quantity).toBe(240);
    const tbsp = convertQuantity(1, 'tbsp', 'tsp');
    expect(tbsp.quantity).toBe(3);
    const incompatible = convertQuantity(500, 'g', 'ml', 'flour');
    expect(incompatible.ok).toBe(false);
    expect(incompatible.reason).toBe('incompatible_dimensions');
    const density = convertQuantity(500, 'g', 'ml', 'flour', { allowDensity: true });
    expect(density.ok).toBe(true);
    expect(density.quantity).toBeCloseTo(943.4, 1);
    const unknownDensity = convertQuantity(500, 'g', 'ml', 'mystery powder', { allowDensity: true });
    expect(unknownDensity.ok).toBe(false);
    expect(unknownDensity.reason).toBe('no_reliable_density');
    const countToMass = convertQuantity(2, 'piece', 'g');
    expect(countToMass.ok).toBe(false);
    const custom = convertQuantity(2, 'custom:scoop', 'custom:scoop');
    expect(custom.ok).toBe(true);
    expect(convertQuantity(2, 'custom:scoop', 'g').ok).toBe(false);
  });

  it('rounds deterministically and scales servings', () => {
    expect(roundQuantity(0.75, 'g')).toBe(1);
    expect(roundQuantity(1.234, 'kg')).toBe(1.23);
    expect(roundQuantity(1.1, 'cup')).toBe(1);
    expect(roundQuantity(1.13, 'cup')).toBe(1.25);
    expect(roundQuantity(2.4, 'piece')).toBe(2.5);
    const scaled = scaleIngredientsForServings([{ name: 'Rice', quantity: 200, unit: 'g' }, { name: 'Salt', quantity: 1, unit: 'tsp' }], 2, 5);
    expect(scaled[0]!.quantity).toBe(500);
    expect(scaled[1]!.quantity).toBe(2.5);
    expect(() => scaleIngredientsForServings([], 0, 2)).toThrow();
    expect(() => scaleIngredientsForServings([], 2, 500)).toThrow();
  });

  it('aggregates compatible ingredients, flags duplicate ingredients and keeps incompatible units separate', () => {
    const lines = [
      { name: 'Onion', quantity: 2, unit: 'piece', recipeId: 'r1' },
      { name: 'onions', quantity: 500, unit: 'g', recipeId: 'r2' },
      { name: 'Olive oil', quantity: 2, unit: 'tbsp', recipeId: 'r1' },
      { name: 'olive oil', quantity: 30, unit: 'ml', recipeId: 'r2' },
      { name: 'Rice', quantity: 1, unit: 'kg', recipeId: 'r1' },
      { name: 'rice', quantity: 500, unit: 'g', recipeId: 'r2' },
      { name: 'Milk', quantity: 500, unit: 'ml', recipeId: 'r1' },
      { name: 'Milk', quantity: 1, unit: 'l', recipeId: 'r2' },
      { name: 'Flour', quantity: 1, unit: 'cup', recipeId: 'r1' },
      { name: 'Flour', quantity: 200, unit: 'g', recipeId: 'r2' },
    ];
    const result = aggregateIngredients(lines);
    const onion = result.items.find((i) => i.normalizedName === 'onion')!;
    // 2 pieces vs 500 g are incompatible: one stays primary, the other is reported separately.
    expect(result.incompatible.some((x) => x.name === 'Onion')).toBe(true);
    expect(onion.quantity).not.toBeNull();
    const oil = result.items.find((i) => i.normalizedName === 'olive oil')!;
    expect(oil.quantity).toBe(60);
    expect(oil.unit).toBe('ml');
    expect(oil.conversions.length).toBe(1);
    const rice = result.items.find((i) => i.normalizedName === 'rice')!;
    expect(rice.quantity).toBe(1.5);
    expect(rice.unit).toBe('kg');
    const milk = result.items.find((i) => i.normalizedName === 'milk')!;
    expect(milk.quantity).toBe(1.5);
    expect(milk.unit).toBe('l');
    const flour = result.items.find((i) => i.normalizedName === 'flour')!;
    expect(flour.quantity).toBe(240); // primary cup -> friendly ml; 200g separate (not merged without density)
    expect(result.incompatible.some((x) => x.name === 'Flour')).toBe(true);
  });

  it('deducts pantry only with explicit confirmation and generates deduplicated lists', () => {
    const result = applyPantryDeduction([
      { name: 'Milk', normalizedName: 'milk', quantity: 1, unit: 'l', displayQuantity: '1 L', category: 'dairy', notes: [], sources: [], conversions: [], estimatedPriceMinor: null, estimatedLineMinor: null },
      { name: 'Rice', normalizedName: 'rice', quantity: 1, unit: 'kg', displayQuantity: '1 kg', category: 'pantry', notes: [], sources: [], conversions: [], estimatedPriceMinor: null, estimatedLineMinor: null },
    ], [{ id: 'p-milk', name: 'Milk', quantity: 500, unit: 'ml' }, { id: 'p-rice', name: 'Rice', quantity: 2, unit: 'kg' }], ['p-milk']);
    expect(result.needsConfirmation.map((n) => n.pantryId)).toContain('p-rice');
    expect(result.deductions).toHaveLength(1);
    expect(result.deductions[0]!.deductedQuantity).toBe(0.5);
    const milk = result.adjustedItems.find((i) => i.name === 'Milk')!;
    expect(milk.quantity).toBe(0.5);
    expect(milk.shortfall).toContain('Pantry covers');
    // Rice not confirmed: untouched.
    expect(result.adjustedItems.find((i) => i.name === 'Rice')!.quantity).toBe(1);
    const withMin = applyPantryDeduction([{ name: 'Milk', normalizedName: 'milk', quantity: 1, unit: 'l', displayQuantity: '1 L', category: 'dairy', notes: [], sources: [], conversions: [], estimatedPriceMinor: null, estimatedLineMinor: null }], [{ id: 'p-milk', name: 'Milk', quantity: 500, unit: 'ml', minimumQuantity: 1000 }], ['p-milk']);
    expect(withMin.lowStockSuggestions.some((s) => s.pantryId === 'p-milk')).toBe(true);
    // Full pantry coverage omits item.
    const covered = applyPantryDeduction([{ name: 'Rice', normalizedName: 'rice', quantity: 1, unit: 'kg', displayQuantity: '1 kg', category: 'pantry', notes: [], sources: [], conversions: [], estimatedPriceMinor: null, estimatedLineMinor: null }], [{ id: 'p', name: 'Rice', quantity: 2000, unit: 'g' }], ['p']);
    expect(covered.adjustedItems).toHaveLength(0);
    expect(covered.deductions).toHaveLength(1);

    const gen = buildGroceryList({
      ingredients: [{ name: 'Rice', quantity: 500, unit: 'g' }, { name: 'rice', quantity: 1, unit: 'kg' }, { name: 'Milk', quantity: 1, unit: 'l' }],
      existing: [{ name: 'Milk' }], pantry: [{ id: 'p1', name: 'Rice', quantity: 500, unit: 'g' }], confirmedPantryIds: ['p1'],
    });
    expect(gen.duplicatesSkipped.map((d) => d.name)).toEqual(['Milk']);
    expect(gen.items).toHaveLength(1);
    expect(gen.items[0]!.name.toLowerCase()).toBe('rice');
    expect(gen.items[0]!.quantity).toBe(1); // 1.5 kg - 0.5 kg
    expect(gen.notices.join(' ')).toContain('not a guarantee');
  });
});

describe('Phase 8.1 meal recommendation engine', () => {
  const recipes: RecipeCandidate[] = [
    { id: 'r1', title: 'Lentil soup', cuisine: 'Middle Eastern', mealSlots: ['dinner', 'lunch'], dietaryTags: ['vegetarian', 'vegan'], allergens: [], ingredients: [{ name: 'Lentils' }, { name: 'Onion' }, { name: 'Carrot' }], prepMinutes: 10, cookMinutes: 25, servings: 4, estimatedCostPerServingMinor: 120, favorite: true },
    { id: 'r2', title: 'Chicken rice', cuisine: 'South Asian', mealSlots: ['dinner', 'lunch'], dietaryTags: [], allergens: [], ingredients: [{ name: 'Rice' }, { name: 'Chicken' }, { name: 'Onion' }], prepMinutes: 15, cookMinutes: 35, servings: 4, estimatedCostPerServingMinor: 200 },
    { id: 'r3', title: 'Peanut noodles', cuisine: 'East Asian', mealSlots: ['dinner'], dietaryTags: ['vegetarian'], allergens: ['peanuts'], ingredients: [{ name: 'Noodles' }, { name: 'Peanut butter' }], prepMinutes: 10, cookMinutes: 10, servings: 2, estimatedCostPerServingMinor: 150 },
    { id: 'r4', title: 'Yoghurt oats', cuisine: 'International', mealSlots: ['breakfast', 'suhoor'], dietaryTags: ['vegetarian', 'make ahead'], allergens: ['dairy'], ingredients: [{ name: 'Oats' }, { name: 'Yoghurt' }], prepMinutes: 5, cookMinutes: 0, servings: 2, estimatedCostPerServingMinor: 90 },
    { id: 'r5', title: 'Date milkshake', cuisine: 'Middle Eastern', mealSlots: ['suhoor', 'snack'], dietaryTags: ['hydrating', 'slow energy'], allergens: ['dairy'], ingredients: [{ name: 'Dates' }, { name: 'Milk' }], prepMinutes: 5, cookMinutes: 0, servings: 2, estimatedCostPerServingMinor: 80 },
    { id: 'r6', title: 'Grilled fish', cuisine: 'Mediterranean', mealSlots: ['dinner'], dietaryTags: [], allergens: ['fish'], ingredients: [{ name: 'Fish' }, { name: 'Lemon' }], prepMinutes: 10, cookMinutes: 20, servings: 2, estimatedCostPerServingMinor: 300 },
  ];
  const prefs = { cuisines: ['Middle Eastern'], dietary: ['vegetarian'], allergies: ['peanuts'], maxPrepMinutes: 60, maxCostPerServingMinor: 250, servings: 2, pantryNames: ['onion', 'rice', 'lentils'], favoriteIds: ['r1'], recentlyPreparedIds: ['r2'], varietyWindowDays: 7 };

  it('filters allergens, time, budget and strict dietary preferences', () => {
    expect(recipeContainsAllergen(recipes[2]!, ['peanuts'])).toBe('peanuts');
    const { eligible, filtered } = filterRecipeCandidates(recipes, { ...prefs, strictDietary: true }, 'dinner');
    const ids = eligible.map((r) => r.id);
    expect(ids).not.toContain('r3'); // allergen
    expect(ids).not.toContain('r6'); // budget
    expect(ids).not.toContain('r2'); // strict vegetarian doesn't match
    expect(ids).toContain('r1');
    expect(filtered.find((f) => f.recipeId === 'r3')!.reason).toContain('allergen');
    expect(filtered.find((f) => f.recipeId === 'r6')!.reason).toBe('over_budget');
  });

  it('generates deterministic weekly suggestions with reasons, variety and no medical claims', () => {
    const week = recommendWeeklyMeals({ weekStart: MONDAY, recipes, preferences: { ...prefs, strictDietary: false }, seed: 7 });
    const weekAgain = recommendWeeklyMeals({ weekStart: MONDAY, recipes, preferences: { ...prefs, strictDietary: false }, seed: 7 });
    expect(week.suggestions).toEqual(weekAgain.suggestions);
    expect(week.suggestions.length).toBe(21);
    expect(week.suggestions.some((s) => s.recipeId === 'r3')).toBe(false); // peanut allergy excluded everywhere
    expect(week.suggestions.every((s) => s.reasons.length > 0)).toBe(true);
    expect(week.disclaimer).toContain('not medical or nutritional advice');
    expect(week.disclaimer).toContain('allergen-free');
    expect(week.disclaimer).toContain('halal-certified');
    const lentil = week.suggestions.find((s) => s.recipeId === 'r1' && s.reasons.some((r) => r.includes('pantry')));
    expect(lentil).toBeTruthy();
    // Replacing a single meal picks another recipe and preserves the day/slot.
    const slot = week.suggestions.find((s) => s.meal === 'lunch')!;
    const replaced = replaceSuggestedMeal({ weekStart: MONDAY, day: slot.day, slot: slot.meal, replaceRecipeId: slot.recipeId, currentSuggestions: week.suggestions, recipes, preferences: { ...prefs, strictDietary: false } });
    expect(replaced).not.toBeNull();
    expect(replaced!.recipeId).not.toBe(slot.recipeId);
    // Ramadan mode uses suhoor/iftar slots and boosts hydrating / make-ahead tags.
    const ramadan = recommendWeeklyMeals({ weekStart: MONDAY, days: 2, recipes, preferences: { ...prefs, allergies: [], strictDietary: false, ramadanMode: true } });
    expect(ramadan.suggestions.map((s) => s.meal)).toEqual(['suhoor', 'iftar', 'suhoor', 'iftar']);
    expect(ramadan.suggestions.some((s) => s.recipeId === 'r4' || s.recipeId === 'r5')).toBe(true);
    // Reuse suggestions.
    const reuse = suggestIngredientReuse({ leftoverIngredients: ['rice', 'onion'], recipes, preferences: { ...prefs, allergies: [], strictDietary: false } });
    expect(reuse[0]!.matchedIngredients.length).toBeGreaterThan(0);
    const prep = buildMealPrepPlan({ suggestions: week.suggestions.slice(0, 3), recipes });
    expect(prep.notice).toContain('food safety');
  });
});

describe('Phase 8.1 financial forecasting, insights and calculators', () => {
  const startDate = '2026-06-01';

  it('builds a fixed-precision cash flow separating recorded, confirmed, planned and estimated flows', () => {
    const forecast = buildCashFlowForecast({
      startDate, horizonDays: 30, openingBalanceMinor: 1_000_00,
      recordedTransactions: [{ id: 'tx1', label: 'Groceries', amountMinor: -200_00, occurredOn: '2026-06-02' }],
      expectedIncomes: [{ id: 'inc1', label: 'Salary', amountMinor: 5_000_00, date: '2026-06-05', certainty: 'estimated' }, { id: 'inc2', label: 'Recorded salary marked', amountMinor: 5_000_00, date: '2026-06-06', certainty: 'recorded' }],
      recurringBills: [{ id: 'b1', label: 'Rent', amountMinor: 2_000_00, frequency: 'monthly', nextDueDate: '2026-06-01', certainty: 'confirmed', category: 'housing' }],
      plannedExpenses: [{ id: 'p1', label: 'Car repair', amountMinor: -300_00, date: '2026-06-10', certainty: 'planned' }],
      plannedSavingsContributions: [{ id: 's1', label: 'Savings', amountMinor: 500_00, frequency: 'monthly', nextDueDate: '2026-06-15', certainty: 'planned' }],
    });
    expect(forecast.points).toHaveLength(30);
    expect(forecast.endDate).toBe('2026-06-30');
    // Estimated income is never treated as confirmed.
    expect(forecast.occurrences.find((o) => o.sourceId === 'inc1')!.certainty).toBe('estimated');
    expect(forecast.occurrences.find((o) => o.sourceId === 'inc2')!.certainty).toBe('planned');
    expect(forecast.totals.recordedNetMinor).toBe(-200_00);
    expect(forecast.totals.confirmedNetMinor).toBe(-2_000_00);
    expect(forecast.totals.plannedNetMinor).toBe(-800_00 + 5_000_00);
    expect(forecast.totals.estimatedNetMinor).toBe(5_000_00);
    expect(forecast.endingBalances.recordedMinor).toBe(800_00);
    expect(forecast.endingBalances.committedMinor).toBe(-1_200_00);
    expect(forecast.endingBalances.plannedMinor).toBe(3_000_00);
    expect(forecast.endingBalances.projectedMinor).toBe(8_000_00);
    expect(forecast.lowestProjectedBalanceMinor).toBe(-1_200_00);
    expect(forecast.firstNegativeDate).toBe('2026-06-01');
    expect(forecast.disclaimer).toContain('not guaranteed');
    expect(forecast.assumptions.join(' ')).toContain('never assumed to have been received');
    // Recurring bill expands correctly across months.
    const twoMonths = buildCashFlowForecast({ startDate, horizonDays: 60, openingBalanceMinor: 0, recordedTransactions: [], expectedIncomes: [], recurringBills: [{ id: 'b', label: 'Rent', amountMinor: 1000, frequency: 'monthly', nextDueDate: '2026-06-15', certainty: 'confirmed' }], plannedExpenses: [], plannedSavingsContributions: [] });
    expect(twoMonths.occurrences.filter((o) => o.sourceId === 'b').map((o) => o.date)).toEqual(['2026-06-15', '2026-07-15']);
    expect(twoMonths.firstNegativeDate).toBe('2026-06-15');
    expect(() => buildCashFlowForecast({ startDate, horizonDays: 0, openingBalanceMinor: 0, recordedTransactions: [], expectedIncomes: [], recurringBills: [], plannedExpenses: [], plannedSavingsContributions: [] })).toThrow();
  });

  it('simulates scenarios with zero-return default, hypothetical returns and comparisons', () => {
    const baseInput = { initialSavingsMinor: 10_000_00, monthlyIncomeMinor: 8_000_00, monthlyExpensesMinor: 6_000_00, monthlyContributionsMinor: 500_00, horizonMonths: 12, goals: [{ name: 'Emergency fund', targetMinor: 30_000_00, targetMonth: 12 }], oneTimeEvents: [{ monthIndex: 3, label: 'Trip', amountMinor: -2_000_00 }] };
    const zero = simulateFinancialScenario(baseInput, startDate);
    expect(zero.assumptions.annualReturnBasisPoints).toBe(0);
    expect(zero.months).toHaveLength(12);
    expect(zero.months[0]!.balanceMinor).toBe(10_000_00 + 500_00);
    expect(zero.months[0]!.netCashFlowMinor).toBe(8_000_00 - 6_000_00 - 500_00);
    // Savings balance grows by 12 * 500 contributions and the -2000 trip one-time event.
    expect(zero.summary.endingBalanceMinor).toBe(10_000_00 + 6_000_00 - 2_000_00);
    expect(zero.summary.hypotheticalGrowthMinor).toBe(0);
    expect(zero.goalEstimates[0]!.estimatedMonth).toBeNull(); // 14000 < 30000
    expect(zero.goalEstimates[0]!.shortfallAtTargetMonthMinor).toBe(16_000_00);
    const withReturn = simulateFinancialScenario({ ...baseInput, annualReturnBasisPoints: 1200 }, startDate);
    expect(withReturn.summary.endingBalanceMinor).toBeGreaterThan(zero.summary.endingBalanceMinor);
    expect(withReturn.summary.hypotheticalGrowthMinor).toBeGreaterThan(0);
    expect(withReturn.assumptions.note).toContain('not guaranteed');
    const cmp = compareFinancialScenarios('Base', zero, [{ name: 'Save more', result: simulateFinancialScenario({ ...baseInput, monthlyContributionsMinor: 1000_00 }, startDate) }]);
    expect(cmp.scenarios[0]!.summary.endingBalanceMinor).toBeGreaterThan(zero.summary.endingBalanceMinor);
    expect(cmp.scenarios[0]!.differenceFromBaseEndingBalanceMinor).toBe(6_000_00);
    expect(() => simulateFinancialScenario({ ...baseInput, horizonMonths: 0 }, startDate)).toThrow();
    expect(() => simulateFinancialScenario({ ...baseInput, annualReturnBasisPoints: 9999 }, startDate)).toThrow();
  });

  it('produces transparent rule-based insights with calculations and dismissal filters', () => {
    const insights = buildFinancialInsights({
      asOfDate: '2026-06-01', currency: 'AED',
      budgets: [{ id: 'b1', name: 'Monthly', periodStart: '2026-06-01', periodEnd: '2026-06-30', categories: [{ category: 'groceries', plannedMinor: 100_000, actualMinor: 120_000 }, { category: 'dining', plannedMinor: 50_000, actualMinor: 20_000 }] }],
      bills: [
        { id: 'bill1', title: 'Electricity', amountMinor: 30_000, nextDueDate: '2026-06-03', kind: 'bill' },
        { id: 'sub1', title: 'Streaming', amountMinor: 5_000, nextDueDate: '2026-06-04', kind: 'subscription' },
        { id: 'sub2', title: 'Music', amountMinor: 2_500, nextDueDate: '2026-06-05', kind: 'subscription' },
      ],
      savingsGoals: [{ id: 'g1', name: 'Umrah', targetMinor: 500_000, currentMinor: 100_000, targetDate: '2026-09-01', plannedMonthlyMinor: 50_000 }],
      monthlySpending: [{ month: '2026-04', totalMinor: 100_000 }, { month: '2026-05', totalMinor: 130_000 }],
      plannedExpenses: [{ id: 'p1', title: 'Bulk shop', amountMinor: 20_000, dueDate: '2026-06-10', budgetId: 'b1', category: 'groceries' }],
    });
    const keys = insights.map((i) => i.category);
    expect(keys).toEqual(expect.arrayContaining(['bill', 'subscription', 'budget', 'savings', 'spending_trend']));
    const bill = insights.find((i) => i.category === 'bill')!;
    expect(bill.calculation).toContain('2026-06-01');
    expect(bill.explanation).toContain('Electricity');
    const budget = insights.find((i) => i.category === 'budget')!;
    expect(budget.calculation).toContain('120000');
    expect(budget.explanation).toContain('above plan');
    expect(budget.explanation.toLowerCase()).not.toMatch(/irresponsible|bad|fail/);
    const savings = insights.find((i) => i.category === 'savings')!;
    expect(savings.calculation).toContain('current 100000');
    expect(savings.explanation).toContain('estimate');
    expect(insights.every((i) => i.dismissible && i.calculation.length > 5)).toBe(true);
    expect(insights.every((i) => !/financial health score|investment advice|guaranteed/i.test(i.title))).toBe(true);
    const filtered = filterDismissedInsights(insights, { dismissedKeys: [bill.key], disabledCategories: ['spending_trend'] });
    expect(filtered.some((i) => i.key === bill.key)).toBe(false);
    expect(filtered.some((i) => i.category === 'spending_trend')).toBe(false);
  });

  it('runs all educational calculators with readable formulas and no lending behaviour', () => {
    const saving = calculateSavingsTarget({ targetMinor: 1_000_000, currentMinor: 100_000, monthlyContributionMinor: 50_000 });
    expect(saving.result.monthsToTarget).toBe(18);
    expect(saving.formula.length).toBeGreaterThan(0);
    expect(saving.notice).toContain('not financial');
    const contribution = calculateMonthlyContributionRequired({ targetMinor: 1_200_000, currentMinor: 0, months: 12 });
    expect(contribution.result.monthlyContributionMinor).toBe(100_000);
    expect(contribution.result.totalContributionsMinor).toBe(1_200_000);
    const affordability = calculateHouseholdAffordability({ monthlyNetIncomeMinor: 1_000_000, monthlyEssentialExpensesMinor: 600_000, proposedNewPaymentMinor: 300_000 });
    expect(affordability.result.affordable).toBe(true);
    expect(affordability.result.remainingAfterProposedMinor).toBe(100_000);
    expect(calculateHouseholdAffordability({ monthlyNetIncomeMinor: 1_000_000, monthlyEssentialExpensesMinor: 600_000, proposedNewPaymentMinor: 500_000 }).result.affordable).toBe(false);
    const fund = calculateEmergencyFund({ monthlyEssentialExpensesMinor: 200_000, months: 6, currentSavingsMinor: 300_000 });
    expect(fund.result.targetMinor).toBe(1_200_000);
    expect(fund.result.fundedBasisPoints).toBe(2500);
    const trip = calculateTripBudget({ travelers: 2, nights: 4, transportMinorPerPerson: 50_000, accommodationMinorPerNight: 40_000, foodMinorPerPersonPerDay: 10_000, activitiesMinorPerPerson: 20_000, bufferBasisPoints: 1000 });
    expect(trip.result.subtotalMinor).toBe(100_000 + 160_000 + 100_000 + 40_000);
    expect(trip.result.bufferMinor).toBe(40_000);
    expect(trip.result.totalMinor).toBe(440_000);
    const reno = calculateRenovationBudget({ rooms: [{ room: 'Kitchen', materialsMinor: 500_000, labourMinor: 300_000, contingencyBasisPoints: 1000 }], permitFeesMinor: 20_000 });
    expect(reno.result.totalMinor).toBe(500_000 + 300_000 + 80_000 + 20_000);
    const subs = calculateSubscriptionCosts([{ title: 'Streaming', amountMinor: 5_000, frequency: 'monthly' }, { title: 'Cloud', amountMinor: 12_000, frequency: 'annual' }]);
    expect(subs.result.monthlyMinor).toBe(5_000 + 1_000);
    expect(subs.result.annualMinor).toBe(60_000 + 12_000);
    const annual = calculateAnnualHouseholdExpenses({ monthlyExpenses: [{ category: 'rent', amountMinor: 100_000 }, { category: 'food', amountMinor: 50_000 }], annualOneOffs: [{ category: 'insurance', amountMinor: 60_000 }] });
    expect(annual.result.annualMinor).toBe(1_800_000 + 60_000);
    const debt = calculateDebtRepaymentSchedule({ principalMinor: 1_000_000, annualInterestBasisPoints: 0, monthlyPaymentMinor: 100_000 });
    expect(debt.result.months).toBe(10);
    expect(debt.result.totalHypotheticalInterestMinor).toBe(0);
    expect(debt.result.neverRepaid).toBe(false);
    const debtInterest = calculateDebtRepaymentSchedule({ principalMinor: 100_000, annualInterestBasisPoints: 1200, monthlyPaymentMinor: 10_000 });
    expect(debtInterest.result.totalHypotheticalInterestMinor).toBeGreaterThan(0);
    expect(debtInterest.result.neverRepaid).toBe(false);
    const tooSmall = calculateDebtRepaymentSchedule({ principalMinor: 100_000, annualInterestBasisPoints: 2400, monthlyPaymentMinor: 100 });
    expect(tooSmall.result.neverRepaid).toBe(true);
    // Fixed precision: 0% interest schedule sums exactly.
    const sumPayments = debt.result.schedule.reduce((a, m) => a + m.paymentMinor, 0);
    expect(sumPayments).toBe(1_000_000);
    expect(runFinancialCalculator('emergency_fund', { monthlyEssentialExpensesMinor: 100_000, months: 3 }).result).toBeTruthy();
  });
});

describe('Phase 8.1 projects, templates, recommendations and catalogs', () => {
  it('detects dependency cycles, orders tasks and computes neutral progress', () => {
    expect(detectDependencyCycles([{ id: 'a', dependsOn: ['b'] }, { id: 'b', dependsOn: ['c'] }, { id: 'c', dependsOn: ['a'] }])).toEqual(['a', 'b', 'c']);
    expect(detectDependencyCycles([{ id: 'a' }, { id: 'b', dependsOn: ['a'] }])).toEqual([]);
    const order = topologicalOrder([{ id: 'b', dependsOn: ['a'] }, { id: 'a' }, { id: 'c', dependsOn: ['b'] }]);
    expect(order.ok).toBe(true);
    expect(order.order).toEqual(['a', 'b', 'c']);
    expect(topologicalOrder([{ id: 'a', dependsOn: ['b'] }, { id: 'b', dependsOn: ['a'] }]).ok).toBe(false);
    const progress = computeProjectProgress({ tasks: [{ status: 'done' }, { status: 'open' }, { status: 'open' }, { status: 'open' }], milestones: [{ done: true }, { done: false }] });
    expect(progress.taskPercent).toBe(25);
    expect(progress.milestonePercent).toBe(50);
    expect(progress.progressBasisPoints).toBe(3500);
    expect(progress.completedTasks).toBe(1);
    expect(computeProjectProgress({ tasks: [], milestones: [] }).progressBasisPoints).toBe(0);
  });

  it('ships original project, celebration, moving and renovation catalogs', () => {
    expect(movingHomeTemplate.stages).toHaveLength(12);
    expect(movingHomeTemplate.stages).toContain('Address update checklist');
    expect(movingHomeTemplate.tasks.length).toBeGreaterThanOrEqual(15);
    expect(projectTemplates.length).toBeGreaterThanOrEqual(8);
    expect(projectCategories).toHaveLength(11);
    expect(projectTemplates.find((t) => t.key === 'hajj-preparation')!.religiousGuidanceReviewRequired).toBe(true);
    expect(projectTemplates.find((t) => t.key === 'hajj-preparation')!.notices!.join(' ')).toContain('qualified scholars');
    expect(celebrationTemplates.length).toBeGreaterThanOrEqual(8);
    expect(celebrationTemplates.every((c) => c.original)).toBe(true);
    const plan = buildProjectFromTemplate(movingHomeTemplate, { startDate: '2026-06-01', targetDate: '2026-08-01' });
    expect(plan.tasks.length).toBe(movingHomeTemplate.tasks.length);
    expect(plan.milestones.length).toBe(5);
    expect(plan.tasks[0]!.dueDate).toBe('2026-06-01');
    expect(plan.tasks[plan.tasks.length - 1]!.dueDate! > '2026-07-01').toBe(true);
    const anniv = anniversaryPreparationPlan(10, { shared: false, surprise: true });
    expect(anniv.privacyNote).toContain('never included in shared dashboards');
    expect(anniv.suggestions.length).toBeGreaterThan(0);
  });

  it('has 30 structured planning templates across 15 categories and applies without enabling automation', () => {
    expect(planningTemplateCatalog.length).toBe(30);
    expect(planningTemplateCategories).toHaveLength(15);
    const counts = planningTemplateCounts();
    for (const c of planningTemplateCategories) expect(counts[c], c).toBeGreaterThanOrEqual(2);
    expect(new Set(planningTemplateCatalog.map((t) => t.key)).size).toBe(planningTemplateCatalog.length);
    const tpl = planningTemplateByKey['moving-home-template']!;
    expect(tpl.modules.automationRuleKeys.length).toBeGreaterThan(0);
    const app = buildTemplateApplication(tpl, { startDate: '2026-06-01', targetDate: '2026-07-11', selectedModules: ['tasks', 'milestones', 'automation', 'budget'] });
    expect(app.tasks.length).toBeGreaterThan(5);
    expect(app.milestones.length).toBeGreaterThan(1);
    expect(app.automationRules.every((r) => r.enabled === false && r.requiresReview)).toBe(true);
    expect(app.checklists).toHaveLength(0); // not selected
    const withEnabled = buildTemplateApplication(tpl, { startDate: '2026-06-01', enableAutomationRuleKeys: ['household-weekly-reset'] });
    expect(withEnabled.automationRules.find((r) => r.templateKey === 'household-weekly-reset')!.enabled).toBe(true);
    expect(withEnabled.automationRules.filter((r) => r.templateKey !== 'household-weekly-reset').every((r) => !r.enabled)).toBe(true);
    expect(app.undoPlan.supported).toBe(true);
    expect(() => buildTemplateApplication(tpl, { startDate: '2026-06-01', targetDate: '2026-05-01' })).toThrow();
    expect(tpl.notices.join(' ')).toMatch(/never overwrites/);
    const ramadanTpl = planningTemplateByKey['ramadan-preparation-template']!;
    expect(ramadanTpl.modules.automationRuleKeys.every((k) => mentionAutomation(k))).toBe(true);
  });

  it('generates deterministic personalized recommendations with feedback controls', () => {
    const signals = { activeProjectTitles: ['Move home'], mealPlanEmpty: true, upcomingEventCount: 2, shoppingListActive: true, birthdayOrAnniversarySoon: 'Anniversary in 10 days', hasSharedBudget: true, hasSavingsGoals: true, activeSeason: 'ramadan' as const, pendingInboxCount: 2 };
    const recs = generateRecommendations({ now: NOW, signals, preferences: { ...defaultRecommendationPreference }, limit: 10 });
    expect(recs.items.length).toBeGreaterThan(4);
    expect(recs.items.every((r) => r.score > 0 && r.whyShown.length > 0 && r.route.startsWith('/'))).toBe(true);
    expect(recs.items[0]!.category).toBe('celebrations');
    expect(recs.privacy).toContain('never read private conversations');
    const noSeason = generateRecommendations({ now: NOW, signals, preferences: { ...defaultRecommendationPreference, seasonalEnabled: false } });
    expect(noSeason.items.some((r) => r.key === 'season-ramadan')).toBe(false);
    let prefs = applyRecommendationFeedback(defaultRecommendationPreference, { targetType: 'category', targetId: 'household', signal: 'disable_category' });
    expect(prefs.disabledCategories).toContain('household');
    prefs = applyRecommendationFeedback(prefs, { targetType: 'item', targetId: 'meal-plan-week', signal: 'hide' });
    const filtered = generateRecommendations({ now: NOW, signals, preferences: prefs });
    expect(filtered.items.some((r) => r.category === 'household')).toBe(false);
    expect(filtered.items.some((r) => r.key === 'meal-plan-week')).toBe(false);
    prefs = applyRecommendationFeedback(prefs, { targetType: 'item', targetId: 'anything', signal: 'reset' });
    expect(prefs.disabledCategories).toHaveLength(0);
    expect(seasonalContextFor(6, 1)).toBeNull();
    expect(seasonalContextFor(3, 10, { todayIso: '2027-03-10', ramadanDates: [{ start: '2027-03-01', end: '2027-03-30' }] })).toBe('ramadan');
  });

  it('ships the Phase 8.1 palette, artwork, planning room objects and unified search ranking', () => {
    expect(intelligentLifePalette.deepTeal).toBe('#286B68');
    expect(intelligentLifePalette.warmPeach).toBe('#E9B39A');
    const assets = intelligentLifeArtworkAssets();
    expect(assets.length).toBe(Object.values(intelligentArtCategoryTargets).reduce((a, b) => a + b, 0));
    expect(assets.every((a) => a.provenance.includes('Original NOOR') && a.license.length > 0)).toBe(true);
    expect(new Set(assets.map((a) => a.id)).size).toBe(assets.length);
    expect(planningRoomV2Objects.length).toBeGreaterThanOrEqual(25);
    expect(planningRoomV2Objects.every((o) => o.privateSafe)).toBe(true);
    expect(planningRoomV2Objects.map((o) => o.key)).toEqual(expect.arrayContaining(['alarm-clock', 'wall-calendar', 'refrigerator', 'pantry-cabinet', 'planning-desk', 'savings-jar', 'travel-globe', 'gift-box', 'toolbox', 'dining-table', 'noticeboard']));
    expect(autopilotTemplates.length).toBeGreaterThanOrEqual(10);
    expect(autopilotTemplates.every((t) => t.items.length > 0)).toBe(true);
    expect(intelligentLifeCatalogCounts().intelligentArtwork).toBe(assets.length);
    const hits = rankSearchResults([
      { type: 'task', id: '1', title: 'Pay electricity bill', route: '/future/tasks', visibility: 'shared', updatedAt: NOW },
      { type: 'calendar_event', id: '2', title: 'Electricity meter check', route: '/future/calendar', visibility: 'shared' },
      { type: 'project', id: '3', title: 'Garden project', route: '/future/projects', subtitle: 'electricity notes' },
      { type: 'document', id: '4', title: 'Electricity contract', route: '/future/documents' },
      { type: 'task', id: '5', title: 'Buy groceries', route: '/future/tasks' },
    ], 'electricity');
    expect(hits.map((h) => h.id)).toContain('1');
    expect(hits.map((h) => h.id)).not.toContain('5');
    expect(hits[0]!.title.toLowerCase()).toContain('electricity');
    expect(hits.map((h) => h.title)).toContain('Pay electricity bill');
    expect(rankSearchResults([], '')).toHaveLength(0);
  });
});

function expectedLength(): number {
  return 30;
}

function mentionAutomation(key: string): boolean {
  return automationTemplates.some((t) => t.key === key);
}

void automationTemplateCategories; void planningTemplateCounts; void scoreRecipe;
