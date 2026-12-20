import { describe, expect, it } from 'vitest';
import { call, invite, newSpace, newUser, pair, testEnv } from './helpers';

const DAY = 86_400_000;
const WEEKDAYS = ['0', '1', '2', '3', '4', '5', '6'];

async function grantAdmin(userId: string, role: string) {
  await testEnv.DB.prepare('INSERT INTO admin_users (user_id,role_key,created_at) VALUES (?,?,1)').bind(userId, role).run();
}

function isoDate(ms: number): string { return new Date(ms).toISOString().slice(0, 10); }
function futureDate(days = 3): { date: string; start: number; end: number } {
  // Use a date 3+ days ahead (UTC) so Find Time Together's minimum-notice logic has room.
  const base = Date.now() + days * DAY;
  const date = isoDate(base);
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return { date, start: Date.UTC(y, m - 1, d, 9, 0), end: Date.UTC(y, m - 1, d, 17, 0) };
}

describe('Phase 8.1 — daily planning, Find Time Together and briefings', () => {
  it('generates and accepts a daily schedule around fixed events, finds mutual times without leaking private titles, and confirms a shared activity', async () => {
    const { a, b } = await pair();
    const target = futureDate(4);
    const prefsBody = { timeZone: 'UTC', workingHours: Object.fromEntries(WEEKDAYS.map((d) => [d, [{ start: '09:00', end: '17:00' }]])), quietHours: [], breakMinutes: 5, minimumNoticeMinutes: 0 };
    expect((await call('PUT', '/life/planner/preferences', { token: a.token, body: prefsBody })).status).toBe(200);
    expect((await call('PUT', '/life/planner/preferences', { token: b.token, body: prefsBody })).status).toBe(200);
    expect((await call('PUT', '/life/availability/preferences', { token: a.token, body: { activityType: 'date_night', shareAvailability: true, workingHours: prefsBody.workingHours, quietHours: [] } })).status).toBe(200);
    expect((await call('PUT', '/life/availability/preferences', { token: b.token, body: { activityType: 'date_night', shareAvailability: true, workingHours: prefsBody.workingHours, quietHours: [] } })).status).toBe(200);

    // a has a fixed shared event 10:00–11:00; b has a private appointment 12:00–13:00. b's title must never leak.
    const fixedStart = target.start + 60 * 60_000; // 10:00
    const sharedEvent = await call('POST', '/life/events', { token: a.token, body: { title: 'Shared planning meeting', startAt: fixedStart, endAt: fixedStart + 3600_000, visibility: 'shared', category: 'shared' } });
    expect(sharedEvent.status).toBe(201);
    const privateB = await call('POST', '/life/events', { token: b.token, body: { title: 'B PRIVATE MEDICAL APPOINTMENT', startAt: target.start + 3 * 3600_000, endAt: target.start + 4 * 3600_000, visibility: 'private', category: 'appointment' } });
    expect(privateB.status).toBe(201);

    const found = await call('POST', '/life/availability/find-time', { token: a.token, body: { from: target.start, to: target.end, durationMinutes: 60, activityType: 'date_night', maxSuggestions: 5 } });
    expect(found.status).toBe(201);
    expect(found.body.slots.length).toBeGreaterThan(0);
    expect(JSON.stringify(found.body)).not.toContain('PRIVATE MEDICAL');
    for (const slot of found.body.slots as Array<{ start: number; end: number }>) {
      expect(slot.end - slot.start).toBe(3600_000);
      expect(slot.start < fixedStart + 3600_000 && slot.end > fixedStart).toBe(false);
      expect(slot.start < target.start + 4 * 3600_000 && slot.end > target.start + 3 * 3600_000).toBe(false);
    }
    const suggestionId = found.body.suggestionId as string;
    const proposed = found.body.slots[0].start as number;
    const propose = await call('POST', `/life/availability/suggestions/${suggestionId}/respond`, { token: a.token, body: { action: 'propose', slotStart: proposed } });
    expect(propose.status).toBe(200);
    expect(propose.body.proposedStart).toBe(proposed);
    const confirmTooEarly = await call('POST', `/life/availability/suggestions/${suggestionId}/confirm`, { token: a.token, body: {} });
    expect(confirmTooEarly.status).toBe(409);
    const accept = await call('POST', `/life/availability/suggestions/${suggestionId}/respond`, { token: b.token, body: { action: 'accept' } });
    expect(accept.status).toBe(200);
    expect(accept.body.status).toBe('accepted');
    const confirmed = await call('POST', `/life/availability/suggestions/${suggestionId}/confirm`, { token: a.token, body: {} });
    expect(confirmed.status).toBe(201);
    expect(confirmed.body.startsAt).toBe(proposed);
    const bEvents = await call('GET', `/life/events?from=${target.start - 3600_000}&to=${target.end + 3600_000}`, { token: b.token });
    expect(bEvents.body.items.some((e: { id: string; title: string | null }) => e.id === confirmed.body.eventId && e.title?.includes('Together time'))).toBe(true);

    // Daily planner: fixed shared event and a flexible task due that day.
    const task = await call('POST', '/life/tasks', { token: a.token, body: { title: 'Prepare documents', dueDate: target.date, priority: 'high' } });
    expect(task.status).toBe(201);
    const generated = await call('POST', '/life/planner/daily/generate', { token: a.token, body: { date: target.date } });
    expect(generated.status).toBe(200);
    const suggestion = generated.body.suggestion;
    expect(generated.body.requiresConfirmation).toBe(true);
    const fixedBlock = suggestion.blocks.find((x: { kind: string; start: number }) => x.kind === 'fixed' && x.start === fixedStart);
    expect(fixedBlock).toBeTruthy();
    const flexBlock = suggestion.blocks.find((x: { kind: string; taskId: string | null }) => x.kind === 'flexible' && x.taskId === task.body.task.id);
    expect(flexBlock).toBeTruthy();
    expect(flexBlock.start < fixedStart + 3600_000 && flexBlock.end > fixedStart).toBe(false);
    // Generating a suggestion does not move or add calendar events.
    const beforeAcceptEvents = await call('GET', `/life/events?from=${target.start - 3600_000}&to=${target.end + 3600_000}`, { token: a.token });
    expect(beforeAcceptEvents.body.items.filter((e: { title: string | null }) => e.title === 'Prepare documents').length).toBe(0);
    const accepted = await call('POST', '/life/planner/daily/accept', { token: a.token, body: { date: target.date } });
    expect(accepted.status).toBe(200);
    expect(accepted.body.acceptedBlocks).toBeGreaterThan(0);
    const daily = await call('GET', `/life/planner/daily?date=${target.date}`, { token: a.token });
    expect(daily.status).toBe(200);
    expect(daily.body.timeline.items.some((i: { kind: string; sourceId: string }) => i.kind === 'time_block')).toBe(true);
    expect(daily.body.timeline.items.find((i: { kind: string }) => i.kind === 'event').fixed).toBe(true);
    // Reordering a fixed event is rejected.
    const reorder = await call('POST', '/life/planner/reorder', { token: a.token, body: { date: target.date, sourceId: sharedEvent.body.event.id, direction: 'later' } });
    expect(reorder.status).toBe(409);
    expect(reorder.body.error.code).toBe('fixed_items_cannot_be_moved');

    // Manual block create/reschedule requires explicit confirmation for fixed blocks.
    const block = await call('POST', '/life/planner/time-blocks', { token: a.token, body: { planDate: target.date, title: 'Focus work', startAt: target.start + 5 * 3600_000, endAt: target.start + 6 * 3600_000, flexible: false } });
    expect(block.status).toBe(201);
    const moveFixed = await call('PATCH', `/life/planner/time-blocks/${block.body.id}`, { token: a.token, body: { startAt: target.start + 6 * 3600_000, endAt: target.start + 7 * 3600_000 } });
    expect(moveFixed.status).toBe(409);
    const moveConfirmed = await call('PATCH', `/life/planner/time-blocks/${block.body.id}`, { token: a.token, body: { startAt: target.start + 6 * 3600_000, endAt: target.start + 7 * 3600_000, confirmFixedMove: true } });
    expect(moveConfirmed.status).toBe(200);
  });

  it('builds a privacy-safe Morning Briefing, gentle Evening Review, and deterministic Quick Capture actions', async () => {
    const { a, b } = await pair();
    const today = isoDate(Date.now());
    const now = Date.now();
    await call('POST', '/life/events', { token: a.token, body: { title: 'A PRIVATE WORK MEETING', startAt: now + 3600_000, endAt: now + 2 * 3600_000, visibility: 'private', category: 'work' } });
    await call('POST', '/life/events', { token: a.token, body: { title: 'Shared tea', startAt: now + 3 * 3600_000, endAt: now + 4 * 3600_000, visibility: 'shared', category: 'date' } });
    const reminder = await call('POST', '/life/reminders', { token: a.token, body: { title: 'Pay PRIVATE electricity bill', category: 'bill', dueAt: now + 7200_000 } });
    expect(reminder.status).toBe(201);
    const briefing = await call('GET', '/life/briefing/morning', { token: a.token });
    expect(briefing.status).toBe(200);
    expect(briefing.body.greeting).toMatch(/^Good (morning|afternoon|evening)/);
    expect(briefing.body.notification.body).not.toContain('PRIVATE');
    expect(briefing.body.notification.body).not.toContain('Shared tea');
    expect(briefing.body.notification.privacySafe).toBe(true);
    expect(briefing.body.schedule.some((e: { title: string }) => e.title === 'Shared tea')).toBe(true);
    const prefs = await call('PUT', '/life/briefing/preferences', { token: a.token, body: { kind: 'morning', deliveryTime: '06:45', sections: ['schedule', 'meal'], includeReflection: false, notify: true } });
    expect(prefs.status).toBe(200);
    expect(prefs.body.deliveryTime).toBe('06:45');
    const minimal = await call('GET', '/life/briefing/morning', { token: a.token });
    expect(minimal.body.reminders).toHaveLength(0);
    expect(minimal.body.reflection).toBeNull();

    // Quick Capture local parser + execution.
    const parsed = await call('POST', '/life/quick-capture/parse', { token: a.token, body: { text: 'Add milk and eggs to groceries' } });
    expect(parsed.status).toBe(200);
    expect(parsed.body.parsed.kind).toBe('shopping_items');
    expect(parsed.body.parsed.items.map((i: { name: string }) => i.name)).toEqual(['Milk', 'Eggs']);
    const executed = await call('POST', '/life/quick-capture/execute', { token: a.token, body: { entryId: parsed.body.entryId } });
    expect(executed.status).toBe(201);
    expect(executed.body.result.items).toHaveLength(2);
    const lists = await call('GET', '/life/shopping/lists', { token: b.token });
    expect(lists.status).toBe(200);
    const listId = lists.body.items.find((l: { kind: string }) => l.kind === 'shared').id;
    const listDetail = await call('GET', `/life/shopping/lists/${listId}`, { token: b.token });
    expect(listDetail.body.items.map((i: { name: string }) => i.name)).toEqual(expect.arrayContaining(['Milk', 'Eggs']));
    // Replaying a parsed entry returns duplicate without adding again.
    const replay = await call('POST', '/life/quick-capture/execute', { token: a.token, body: { entryId: parsed.body.entryId } });
    expect(replay.body.duplicate).toBe(true);

    const expenseParse = await call('POST', '/life/quick-capture/parse', { token: a.token, body: { text: 'Record 150 AED for groceries' } });
    expect(expenseParse.body.parsed.fields.amountMinor).toBe(15000);
    const expense = await call('POST', '/life/quick-capture/execute', { token: a.token, body: { entryId: expenseParse.body.entryId } });
    expect(expense.status).toBe(201);
    expect(expense.body.result.visibility).toBe('private');
    const bTx = await call('GET', '/life/finances/transactions?q=groceries', { token: b.token });
    expect(bTx.body.items.some((t: { description: string; visibility: string }) => t.description === 'groceries' && t.visibility === 'private')).toBe(false);

    const ambiguousParse = await call('POST', '/life/quick-capture/parse', { token: a.token, body: { text: 'The blue folder is in the top drawer' } });
    expect(ambiguousParse.body.requiresConfirmation).toBe(true);
    const unconfirmed = await call('POST', '/life/quick-capture/execute', { token: a.token, body: { entryId: ambiguousParse.body.entryId } });
    expect(unconfirmed.status).toBe(409);
    expect(unconfirmed.body.error.code).toBe('confirmation_required');
    const confirmed = await call('POST', '/life/quick-capture/execute', { token: a.token, body: { entryId: ambiguousParse.body.entryId, confirmed: true } });
    expect(confirmed.status).toBe(201);
    expect(confirmed.body.result.visibility).toBe('private');
    const otherNotes = await call('GET', '/life/quick-capture/notes', { token: b.token });
    expect(otherNotes.body.items.some((n: { title: string }) => n.title.includes('blue folder'))).toBe(false);

    const taskCapture = await call('POST', '/life/quick-capture/execute', { token: a.token, body: { text: 'Create a task to service the car next month' } });
    expect(taskCapture.status).toBe(201);
    expect(taskCapture.body.result.dueDate).toBeTruthy();
    const dinnerCapture = await call('POST', '/life/quick-capture/execute', { token: a.token, body: { text: 'Add dinner together on Saturday at 7 PM' } });
    expect(dinnerCapture.status).toBe(201);
    expect(dinnerCapture.body.result.visibility).toBe('shared');
    const bInbox = await call('GET', '/life/activity', { token: b.token });
    expect(bInbox.body.items.some((i: { kind: string }) => i.kind === 'calendar_invitation')).toBe(true);

    // Evening review: unfinished task can be gently rescheduled; no scores.
    const review = await call('GET', '/life/briefing/evening', { token: a.token });
    expect(review.status).toBe(200);
    expect(review.body.tone.scores).toBe(false);
    const unfinished = review.body.unfinished[0];
    if (unfinished) {
      const tomorrow = isoDate(Date.now() + DAY);
      const moved = await call('POST', '/life/briefing/evening/reschedule', { token: a.token, body: { taskId: unfinished.id, toDate: tomorrow } });
      expect(moved.status).toBe(200);
      expect(moved.body.dueDate).toBe(tomorrow);
    }
    expect((await call('POST', '/life/briefing/evening/reflect', { token: a.token, body: { date: today, reflection: 'A calm evening.' } })).status).toBe(200);
  });
});

describe('Phase 8.1 — automation, autopilot and responsibility coordination', () => {
  it('creates a rule, triggers meal→grocery automation synchronously, generates/confirms a grocery preview without duplicates, and supports history/undo/simulation', async () => {
    const { a, b } = await pair();
    const createdRule = await call('POST', '/life/automation/rules', { token: a.token, body: {
      name: 'Dinner to fresh herbs', description: 'When dinner is planned add fresh herbs', scope: 'shared', enabled: true, timeZone: 'UTC',
      trigger: { type: 'meal_plan_updated', config: { mealSlot: 'dinner' } },
      conditions: { op: 'and', items: [{ field: 'meal', operator: 'eq', value: 'dinner' }] },
      actions: [{ type: 'add_shopping_item', config: { name: 'Fresh herbs', quantity: 1, unit: 'bunch' } }],
      executionPolicy: { maxRunsPerDay: 10, maxActionsPerRun: 2, maxWorkflowDepth: 2, retryLimit: 1, requiresConfirmation: 'sensitive' },
    } });
    expect(createdRule.status).toBe(201);
    expect(createdRule.body.enabled).toBe(true);
    expect(createdRule.body.pendingApprovals).toEqual([]);
    const ruleId = createdRule.body.id as string;
    // Simulate performs no real actions.
    const sim = await call('POST', `/life/automation/rules/${ruleId}/simulate`, { token: a.token, body: {} });
    expect(sim.status).toBe(200);
    expect(sim.body.simulation.wouldMatch).toBe(true);
    expect(sim.body.simulation.simulated).toBe(true);

    const day = isoDate(Date.now());
    const meal = await call('POST', '/life/meals/plan', { token: a.token, body: { day, meal: 'dinner', title: 'Olive herb eggs', recipeId: 'recipe:olive-herb-eggs', servings: 2, visibility: 'shared' } });
    expect(meal.status).toBe(201);
    // Automatic shopping item added by the rule.
    const lists = await call('GET', '/life/shopping/lists', { token: a.token });
    const listId = lists.body.items.find((l: { kind: string }) => l.kind === 'shared').id;
    let detail = await call('GET', `/life/shopping/lists/${listId}`, { token: b.token });
    expect(detail.body.items.some((i: { name: string }) => i.name === 'Fresh herbs')).toBe(true);
    const history = await call('GET', `/life/automation/executions?ruleId=${ruleId}`, { token: a.token });
    expect(history.status).toBe(200);
    expect(history.body.items.some((x: { status: string; actionsExecuted: number }) => x.status === 'completed' && x.actionsExecuted === 1)).toBe(true);
    // Undo removes the automation-created shopping item.
    const execution = history.body.items.find((x: { status: string }) => x.status === 'completed');
    const undone = await call('POST', `/life/automation/executions/${execution.id}/undo`, { token: a.token, body: {} });
    expect(undone.status).toBe(200);
    expect(undone.body.undone).toBeGreaterThan(0);
    detail = await call('GET', `/life/shopping/lists/${listId}`, { token: a.token });
    expect(detail.body.items.some((i: { name: string }) => i.name === 'Fresh herbs')).toBe(false);

    // Re-trigger by adding another meal (duplicate prevention inside list would skip if item present; after undo it's added again).
    await call('POST', '/life/meals/plan', { token: a.token, body: { day, meal: 'dinner', title: 'Lentil soup', recipeId: 'recipe:olive-herb-eggs', servings: 4, visibility: 'shared' } });

    // Vertical slice 2: grocery preview → confirm → no duplicate items on replay.
    const preview = await call('POST', '/life/grocery/generate', { token: a.token, body: { from: day, to: day, listId } });
    expect(preview.status).toBe(201);
    expect(preview.body.requiresConfirmation).toBe(true);
    expect(preview.body.items.length).toBeGreaterThan(0);
    expect(preview.body.items.find((i: { name: string }) => i.name.toLowerCase() === 'eggs')?.quantity).toBeGreaterThan(0);
    expect(JSON.stringify(preview.body.notices)).toContain('not a guarantee');
    const confirmed = await call('POST', `/life/grocery/generate/${preview.body.recordId}/confirm`, { token: a.token, body: {} });
    expect(confirmed.status).toBe(201);
    expect(confirmed.body.added).toBeGreaterThan(0);
    const replay = await call('POST', `/life/grocery/generate/${preview.body.recordId}/confirm`, { token: a.token, body: {} });
    expect(replay.body.duplicate).toBe(true);
    expect(replay.body.added).toBe(0);
    detail = await call('GET', `/life/shopping/lists/${listId}`, { token: a.token });
    const names = detail.body.items.map((i: { name: string }) => i.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);

    // Template install starts paused; templates library counts.
    const tpls = await call('GET', '/life/automation/templates', { token: a.token });
    expect(tpls.status).toBe(200);
    expect(tpls.body.total).toBeGreaterThanOrEqual(50);
    expect(tpls.body.categories).toHaveLength(12);
    const install = await call('POST', '/life/automation/templates/shopping-weekly-list/install', { token: a.token, body: { scope: 'personal' } });
    expect(install.status).toBe(201);
    expect(install.body.enabled).toBe(false);
    // Pause / resume owner checks.
    const resume = await call('POST', `/life/automation/rules/${ruleId}/pause`, { token: a.token, body: {} });
    expect(resume.status).toBe(200);
    const notOwner = await call('POST', `/life/automation/rules/${ruleId}/resume`, { token: b.token, body: {} });
    expect(notOwner.status).toBe(403);
    const resumed = await call('POST', `/life/automation/rules/${ruleId}/resume`, { token: a.token, body: {} });
    expect(resumed.status).toBe(200);
    expect(resumed.body.enabled).toBe(true);
  });

  it('requires spouse approval for sensitive shared actions, confirms pending actions, tracks versions and prevents private-record triggers/revoke execution', async () => {
    const { a, b } = await pair();
    const sensitiveRule = await call('POST', '/life/automation/rules', { token: a.token, body: {
      name: 'Task to draft event', scope: 'shared', enabled: true, timeZone: 'UTC',
      trigger: { type: 'task_created', config: {} }, actions: [{ type: 'create_draft_event', config: { title: 'Draft follow-up', startsInDays: 1 }, }],
      executionPolicy: { requiresConfirmation: 'sensitive', maxActionsPerRun: 2, maxRunsPerDay: 5, maxWorkflowDepth: 2, retryLimit: 1 },
    } });
    expect(sensitiveRule.status).toBe(201);
    expect(sensitiveRule.body.pendingApprovals).toEqual(['write:calendar_draft']);
    const pendingPerms = sensitiveRule.body.permissions.filter((p: { status: string }) => p.status === 'pending');
    expect(pendingPerms.length).toBeGreaterThan(0);
    const ruleId = sensitiveRule.body.id as string;
    // Owner cannot self-approve sensitive shared permissions.
    expect((await call('POST', `/life/automation/rules/${ruleId}/permissions/approve`, { token: a.token, body: {} })).status).toBe(403);
    // Before approval, creating a task does not execute the rule.
    const task1 = await call('POST', '/life/tasks', { token: a.token, body: { title: 'Task before approval' } });
    expect(task1.status).toBe(201);
    let execs = await call('GET', `/life/automation/executions?ruleId=${ruleId}`, { token: a.token });
    expect(execs.body.items.some((e: { status: string }) => e.status === 'completed' || e.status === 'pending_confirmation')).toBe(false);
    // Spouse approves.
    const approve = await call('POST', `/life/automation/rules/${ruleId}/permissions/approve`, { token: b.token, body: {} });
    expect(approve.status).toBe(200);
    expect(approve.body.approved.length).toBeGreaterThan(0);
    // Next task triggers a pending confirmation (sensitive action).
    await call('POST', '/life/tasks', { token: a.token, body: { title: 'Task after approval' } });
    execs = await call('GET', `/life/automation/executions?ruleId=${ruleId}`, { token: a.token });
    const pending = execs.body.items.find((e: { status: string }) => e.status === 'pending_confirmation');
    expect(pending).toBeTruthy();
    const wrongConfirmer = await call('POST', `/life/automation/executions/${pending.id}/confirm`, { token: b.token, body: {} });
    expect(wrongConfirmer.status).toBe(403);
    const confirm = await call('POST', `/life/automation/executions/${pending.id}/confirm`, { token: a.token, body: {} });
    expect(confirm.status).toBe(200);
    expect(confirm.body.executed).toBe(1);
    const events = await call('GET', `/life/events?from=${Date.now() - DAY}&to=${Date.now() + 5 * DAY}`, { token: a.token });
    expect(events.body.items.some((e: { title: string | null }) => e.title === 'Draft follow-up')).toBe(true);
    // Rule version change cancels pending confirmations.
    await call('POST', '/life/tasks', { token: a.token, body: { title: 'Task for stale pending' } });
    execs = await call('GET', `/life/automation/executions?ruleId=${ruleId}`, { token: a.token });
    const pending2 = execs.body.items.find((e: { status: string }) => e.status === 'pending_confirmation');
    expect(pending2).toBeTruthy();
    const updated = await call('PATCH', `/life/automation/rules/${ruleId}`, { token: a.token, body: { name: 'Task to draft event v2', baseVersion: 1 } });
    expect(updated.status).toBe(200);
    expect(updated.body.version).toBe(2);
    const staleConfirm = await call('POST', `/life/automation/executions/${pending2.id}/confirm`, { token: a.token, body: {} });
    expect(staleConfirm.status).toBe(409);

    // Private transactions never trigger shared expense rules.
    const expenseRule = await call('POST', '/life/automation/rules', { token: a.token, body: {
      name: 'Shared groceries note', scope: 'shared', enabled: true, timeZone: 'UTC',
      trigger: { type: 'shared_expense_recorded', config: { category: 'groceries' } },
      actions: [{ type: 'add_to_activity_inbox', config: { title: 'Grocery purchase recorded', route: '/future/finances' } }],
    } });
    expect(expenseRule.status).toBe(201);
    const privateTx = await call('POST', '/life/finances/transactions', { token: a.token, body: { amountMinor: 1200, currency: 'USD', description: 'Private groceries', category: 'groceries', visibility: 'private' } });
    expect(privateTx.status).toBe(201);
    await call('POST', '/life/automation/process', { token: a.token, body: {} });
    let inbox = await call('GET', '/life/inbox?category=planning_suggestions', { token: a.token });
    expect(inbox.body.items.some((i: { title: string }) => i.title.includes('Grocery purchase recorded'))).toBe(false);
    const sharedTx = await call('POST', '/life/finances/transactions', { token: a.token, body: { amountMinor: 2400, currency: 'USD', description: 'Shared groceries', category: 'groceries', visibility: 'shared' } });
    expect(sharedTx.status).toBe(201);
    inbox = await call('GET', '/life/inbox?category=planning_suggestions', { token: a.token });
    expect(inbox.body.items.some((i: { title: string }) => i.title.includes('Grocery purchase recorded'))).toBe(true);
    // Loop/depth simulation safety still holds in API preview.
    // Updating the rule reset its sensitive shared permission to pending, so simulation reports it would not execute.
    const blockedSimulation = await call('POST', `/life/automation/rules/${ruleId}/simulate`, { token: a.token, body: { samplePayload: { title: 'Sample' } } });
    expect(blockedSimulation.body.simulation.wouldMatch).toBe(false);
    expect(blockedSimulation.body.simulation.reason).toContain('permission');
    expect((await call('POST', `/life/automation/rules/${ruleId}/permissions/approve`, { token: b.token, body: {} })).status).toBe(200);
    const simulation = await call('POST', `/life/automation/rules/${ruleId}/simulate`, { token: a.token, body: { samplePayload: { title: 'Sample' } } });
    expect(simulation.body.simulation.wouldMatch).toBe(true);
  });

  it('runs Household Autopilot idempotently, supports vacation pause, unassigned pools, voluntary offers and explicit availability', async () => {
    const { a, b } = await pair();
    const auto = await call('POST', '/life/autopilot', { token: a.token, body: { templateKey: 'autopilot-cleaning-weekly' } });
    expect(auto.status).toBe(201);
    expect(auto.body.items.length).toBeGreaterThan(0);
    expect(auto.body.rulesPausedNotice).toBeTruthy();
    const id = auto.body.id as string;
    const today = isoDate(Date.now());
    const run1 = await call('POST', `/life/autopilot/${id}/run`, { token: a.token, body: { date: today } });
    expect(run1.status).toBe(201);
    expect(run1.body.taskId).toBeTruthy();
    const run2 = await call('POST', `/life/autopilot/${id}/run`, { token: a.token, body: { date: today } });
    expect(run2.body.duplicate).toBe(true);
    const tasks = await call('GET', '/life/tasks?view=all&q=Weekly home reset', { token: b.token });
    expect(tasks.body.items.length).toBeGreaterThanOrEqual(1);
    // Vacation pause blocks manual run.
    const vac = await call('PATCH', `/life/autopilot/${id}`, { token: b.token, body: { status: 'vacation', pausedUntil: isoDate(Date.now() + 3 * DAY) } });
    expect(vac.status).toBe(200);
    expect((await call('POST', `/life/autopilot/${id}/run`, { token: a.token, body: {} })).status).toBe(409);
    const resumed = await call('PATCH', `/life/autopilot/${id}`, { token: a.token, body: { status: 'active' } });
    expect(resumed.status).toBe(200);
    const history = await call('GET', `/life/autopilot/${id}/history`, { token: a.token });
    expect(history.body.items.length).toBeGreaterThanOrEqual(1);

    // Responsibility pool and voluntary offer.
    const unassigned = await call('POST', '/life/responsibilities', { token: a.token, body: { title: 'Clean balcony', category: 'cleaning', cadence: 'weekly', nextDueDate: isoDate(Date.now() + DAY) } });
    expect(unassigned.status).toBe(201);
    expect(unassigned.body.assignedTo).toBeNull();
    const pool = await call('GET', '/life/responsibility-pool', { token: b.token });
    expect(pool.body.pool.some((r: { id: string }) => r.id === unassigned.body.id)).toBe(true);
    const claim = await call('POST', `/life/responsibility-pool/${unassigned.body.id}/claim`, { token: b.token, body: {} });
    expect(claim.status).toBe(201);
    const second = await call('POST', '/life/responsibilities', { token: a.token, body: { title: 'Water plants', category: 'gardening', cadence: 'weekly', nextDueDate: isoDate(Date.now() + DAY) } });
    const offer = await call('POST', `/life/responsibilities/${second.body.id}/offer`, { token: a.token, body: { toUserId: b.id, note: 'If you have time' } });
    expect(offer.status).toBe(201);
    const bClaims = await call('GET', '/life/responsibility-claims', { token: b.token });
    expect(bClaims.body.items.some((c: { id: string; status: string }) => c.id === offer.body.claimId && c.status === 'offered')).toBe(true);
    const decline = await call('POST', `/life/responsibility-claims/${offer.body.claimId}/respond`, { token: b.token, body: { response: 'declined' } });
    expect(decline.status).toBe(200);
    // Explicit availability blocks and suggestions.
    const avail = await call('POST', '/life/responsibility-availability', { token: b.token, body: { startsAt: Date.now() + DAY - 3600_000, endsAt: Date.now() + 2 * DAY, note: 'Travelling' } });
    expect(avail.status).toBe(201);
    const suggestions = await call('GET', '/life/responsibility-suggestions', { token: a.token });
    expect(suggestions.status).toBe(200);
    expect(suggestions.body.noScores).toBe(true);
    expect(JSON.stringify(suggestions.body)).not.toContain('contributionScore');
  });
});

describe('Phase 8.1 — meal intelligence, financial planning, projects, celebrations and unified experience', () => {
  it('recommends meals deterministically, accepts suggestions, replaces a meal, handles leftovers and prep planning', async () => {
    const { a, b } = await pair();
    await call('PUT', '/life/meal-preferences', { token: a.token, body: { cuisines: ['Mediterranean'], dietary: ['vegetarian'], allergies: ['Peanut'], maxPrepMinutes: 90, servings: 2 } });
    const prefs = await call('GET', '/life/meal-preferences', { token: a.token });
    expect(prefs.body.cuisines).toEqual(['Mediterranean']);
    const weekStart = isoDate(Date.now());
    const recs = await call('POST', '/life/meals/recommendations', { token: a.token, body: { weekStart, days: 2, seed: 4 } });
    expect(recs.status).toBe(201);
    expect(recs.body.suggestions.length).toBe(6);
    expect(recs.body.disclaimer).toContain('not medical or nutritional advice');
    expect(recs.body.disclaimer).toContain('allergen-free');
    const selected = recs.body.suggestions.slice(0, 2);
    const accepted = await call('POST', '/life/meals/recommendations/accept', { token: a.token, body: { runId: recs.body.runId, suggestions: selected.map((s: { day: string; meal: string; recipeId: string }) => ({ day: s.day, meal: s.meal, recipeId: s.recipeId })) } });
    expect(accepted.status).toBe(201);
    expect(accepted.body.createdMeals).toHaveLength(2);
    const replace = await call('POST', '/life/meals/recommendations/replace', { token: a.token, body: { day: weekStart, slot: 'dinner', replaceRecipeId: null, currentSuggestions: recs.body.suggestions } });
    expect(replace.status).toBe(200);
    expect(replace.body.suggestion.recipeId).toBeTruthy();
    const leftovers = await call('POST', '/life/leftovers', { token: a.token, body: { title: 'Lentil soup', quantity: 2, unit: 'bowl', storageLocation: 'fridge' } });
    expect(leftovers.status).toBe(201);
    const prep = await call('POST', '/life/meals/prep-plan', { token: a.token, body: { weekStart, days: 2 } });
    expect(prep.status).toBe(200);
    expect(prep.body.notice).toContain('food safety');
    const reuse = await call('POST', '/life/meals/reuse-suggestions', { token: a.token, body: { ingredients: ['lentils', 'eggs'] } });
    expect(reuse.status).toBe(200);
    const conv = await call('POST', '/life/ingredients/convert', { token: a.token, body: { quantity: 500, fromUnit: 'g', toUnit: 'ml', ingredientName: 'flour' } });
    expect(conv.body.ok).toBe(false);
    const convYes = await call('POST', '/life/ingredients/convert', { token: a.token, body: { quantity: 500, fromUnit: 'g', toUnit: 'ml', ingredientName: 'flour', allowDensity: true } });
    expect(convYes.body.ok).toBe(true);
    const parsedLines = await call('POST', '/life/ingredients/parse-lines', { token: a.token, body: { lines: ['2 cups rice', '1 kg rice', '2 eggs'] } });
    expect(parsedLines.status).toBe(200);
    expect(parsedLines.body.aggregated.length).toBeGreaterThan(0);
    void b;
  });

  it('computes financial dashboard, forecast distinctions, insights, scenarios, calculators and savings visual with privacy', async () => {
    const { a, b } = await pair();
    const today = isoDate(Date.now());
    const start = isoDate(Date.now() + DAY);
    const budget = await call('POST', '/life/budgets', { token: a.token, body: { name: 'Household', periodStart: `${today.slice(0, 8)}01`, periodEnd: `${today.slice(0, 8)}28`, visibility: 'shared', currency: 'USD', categories: [{ category: 'groceries', plannedMinor: 100000 }] } });
    expect(budget.status).toBe(201);
    await call('POST', '/life/finances/transactions', { token: a.token, body: { amountMinor: 120000, currency: 'USD', description: 'Shared big shop', category: 'groceries', visibility: 'shared', occurredOn: today } });
    await call('POST', '/life/finances/transactions', { token: a.token, body: { amountMinor: 500000, currency: 'USD', description: 'Shared salary', category: 'income', kind: 'income', visibility: 'shared', occurredOn: today } });
    await call('POST', '/life/finances/transactions', { token: b.token, body: { amountMinor: 999900, currency: 'USD', description: 'B PRIVATE SPEND', category: 'shopping', visibility: 'private', occurredOn: today } });
    const bill = await call('POST', '/life/recurring', { token: a.token, body: { title: 'Shared internet', amountMinor: 20000, currency: 'USD', frequency: 'monthly', nextDueDate: start, visibility: 'shared' } });
    expect(bill.status).toBe(201);
    const dash = await call('GET', '/life/finances/dashboard?period=month', { token: a.token });
    expect(dash.status).toBe(200);
    expect(JSON.stringify(dash.body)).not.toContain('B PRIVATE SPEND');
    expect(dash.body.summary.expenseMinor).toBeGreaterThanOrEqual(120000);
    expect(dash.body.budgets.some((x: { categories: Array<{ category: string; overBudget: boolean }> }) => x.categories.some((c) => c.category === 'groceries' && c.overBudget))).toBe(true);

    const forecast = await call('POST', '/life/finances/forecast', { token: a.token, body: { startDate: today, horizon: '30d', openingBalanceMinor: 500000, currency: 'USD', expectedIncomes: [{ label: 'Expected salary', amountMinor: 500000, date: isoDate(Date.now() + 5 * DAY) }], plannedExpenses: [{ label: 'Car service', amountMinor: 30000, date: isoDate(Date.now() + 10 * DAY) }] } });
    expect(forecast.status).toBe(201);
    expect(forecast.body.forecast.points).toHaveLength(30);
    expect(forecast.body.forecast.occurrences.some((o: { certainty: string; sourceType: string }) => o.sourceType === 'income' && o.certainty === 'estimated')).toBe(true);
    expect(forecast.body.forecast.occurrences.some((o: { certainty: string; sourceType: string }) => o.sourceType === 'bill' && o.certainty === 'confirmed')).toBe(true);
    expect(forecast.body.distinction.estimated).toContain('never assumed received');
    expect(JSON.stringify(forecast.body)).not.toContain('B PRIVATE SPEND');
    expect(forecast.body.forecast.disclaimer).toContain('not guaranteed');

    const insights = await call('GET', `/life/finances/insights?asOfDate=${today}`, { token: a.token });
    expect(insights.status).toBe(200);
    expect(insights.body.items.some((i: { category: string }) => i.category === 'budget')).toBe(true);
    expect(insights.body.items.every((i: { calculation: string }) => i.calculation.length > 5)).toBe(true);
    const budgetInsight = insights.body.items.find((i: { category: string }) => i.category === 'budget');
    expect(JSON.stringify(insights.body)).not.toContain('999900');
    expect((await call('POST', '/life/finances/insights/dismiss', { token: a.token, body: { insightKey: budgetInsight.key, asOfDate: today, category: 'budget' } })).status).toBe(200);
    const insights2 = await call('GET', `/life/finances/insights?asOfDate=${today}`, { token: a.token });
    expect(insights2.body.items.some((i: { key: string }) => i.key === budgetInsight.key)).toBe(false);
    expect((await call('PUT', '/life/finances/insight-preferences', { token: a.token, body: { disabledCategories: ['spending_trend'] } })).status).toBe(200);

    const base = await call('POST', '/life/finances/scenarios', { token: a.token, body: { name: 'Base plan', visibility: 'shared', currency: 'USD', horizonMonths: 12, assumptions: { initialSavingsMinor: 1000000, monthlyIncomeMinor: 800000, monthlyExpensesMinor: 500000, monthlyContributionsMinor: 50000, goals: [{ name: 'Emergency fund', targetMinor: 2000000, targetMonth: 12 }] } } });
    expect(base.status).toBe(201);
    expect(base.body.result.assumptions.annualReturnBasisPoints).toBe(0);
    const alt = await call('POST', '/life/finances/scenarios', { token: a.token, body: { name: 'Save more', visibility: 'shared', currency: 'USD', horizonMonths: 12, assumptions: { initialSavingsMinor: 1000000, monthlyIncomeMinor: 800000, monthlyExpensesMinor: 500000, monthlyContributionsMinor: 150000, annualReturnBasisPoints: 600 } } });
    expect(alt.status).toBe(201);
    const bPrivate = await call('POST', '/life/finances/scenarios', { token: b.token, body: { name: 'B PRIVATE SCENARIO', assumptions: { initialSavingsMinor: 1, monthlyIncomeMinor: 1, monthlyExpensesMinor: 1 } } });
    expect(bPrivate.status).toBe(201);
    expect((await call('GET', `/life/finances/scenarios/${bPrivate.body.id}`, { token: a.token })).status).toBe(404);
    const cmp = await call('POST', '/life/finances/scenarios/compare', { token: a.token, body: { baseScenarioId: base.body.id, scenarioIds: [alt.body.id] } });
    expect(cmp.status).toBe(200);
    expect(cmp.body.comparison.scenarios).toHaveLength(1);
    expect(cmp.body.comparison.scenarios[0].differenceFromBaseEndingBalanceMinor).toBeGreaterThan(0);
    const simulated = await call('POST', `/life/finances/scenarios/${base.body.id}/simulate`, { token: a.token, body: { overrides: { monthlyContributionsMinor: 100000 } } });
    expect(simulated.status).toBe(200);
    expect(simulated.body.saved).toBe(false);

    const calc = await call('POST', '/life/finances/calculators/emergency_fund/run', { token: a.token, body: { monthlyEssentialExpensesMinor: 200000, months: 6, currentSavingsMinor: 300000 } });
    expect(calc.status).toBe(200);
    expect(calc.body.result.targetMinor).toBe(1200000);
    expect(calc.body.formula.length).toBeGreaterThan(0);
    expect(calc.body.notice).toContain('not financial');
    const preset = await call('POST', '/life/finances/calculator-presets', { token: a.token, body: { calculatorKey: 'emergency_fund', name: 'Our fund', inputs: { monthlyEssentialExpensesMinor: 200000, months: 6 } } });
    expect(preset.status).toBe(201);
    expect((await call('POST', '/life/finances/calculators/unknown/run', { token: a.token, body: {} })).status).toBe(404);

    const goal = await call('POST', '/life/savings-goals', { token: a.token, body: { name: 'Future home', targetMinor: 10000000, currency: 'USD', visibility: 'shared', illustrationKey: 'house' } });
    expect(goal.status).toBe(201);
    const goalId = goal.body.id as string ?? goal.body.goal?.id;
    expect(goalId).toBeTruthy();
    const contrib = await call('POST', `/life/savings-goals/${goalId}/contributions`, { token: b.token, body: { amountMinor: 2500000 } });
    expect(contrib.status).toBe(201);
    const visual0 = await call('GET', `/life/savings-goals/${goalId}/visual`, { token: b.token });
    expect(visual0.status).toBe(200);
    expect(visual0.body.environment.key).toBe('future_home');
    expect(visual0.body.progressBasisPoints).toBe(2500);
    expect(visual0.body.disclaimer).toContain('does not represent money held');
    expect(visual0.body.environment.stages.find((s: { atBasisPoints: number }) => s.atBasisPoints === 2500).unlocked).toBe(true);
    expect(visual0.body.environment.stages.find((s: { atBasisPoints: number }) => s.atBasisPoints === 5000).unlocked).toBe(false);
    expect((await call('PUT', `/life/savings-goals/${goalId}/visual`, { token: b.token, body: { environmentKey: 'travel_together' } })).status).toBe(200);
    expect((await call('GET', `/life/savings-goals/${goalId}/visual`, { token: a.token })).body.environment.key).toBe('travel_together');
  });

  it('applies a Moving Home template, collaborates on tasks/milestones/dependencies/budget/calendar, and blocks cycles', async () => {
    const { a, b } = await pair();
    const startDate = isoDate(Date.now() + DAY); const targetDate = isoDate(Date.now() + 40 * DAY);
    const tpls = await call('GET', '/life/projects/templates', { token: a.token });
    expect(tpls.status).toBe(200);
    expect(tpls.body.items.find((t: { key: string }) => t.key === 'moving-home-default').stages).toHaveLength(12);
    const applied = await call('POST', '/life/projects/from-template', { token: a.token, body: { templateKey: 'moving-home-default', startDate, targetDate, estimatedBudgetMinor: 1000000, currency: 'USD' } });
    expect(applied.status).toBe(201);
    const projectId = applied.body.id as string;
    expect(applied.body.visibility).toBe('shared');
    expect(applied.body.tasks.length).toBeGreaterThanOrEqual(15);
    expect(applied.body.milestones).toHaveLength(5);
    expect(applied.body.budgetLinks.length).toBeGreaterThan(0);
    // Spouse can collaborate.
    const bView = await call('GET', `/life/projects/${projectId}`, { token: b.token });
    expect(bView.status).toBe(200);
    const task = await call('POST', `/life/projects/${projectId}/tasks`, { token: b.token, body: { title: 'Book parking permits', category: 'logistics', dueDate: isoDate(Date.now() + 5 * DAY), dependsOnTaskIds: [applied.body.tasks[0].id] } });
    expect(task.status).toBe(201);
    const task2 = await call('POST', `/life/projects/${projectId}/tasks`, { token: a.token, body: { title: 'Confirm elevator booking' } });
    // Create circular dependency: task2 depends on task, then task tries to depend on task2 (task already depends on task0, fine; add task -> task2 would create cycle since task2 has no deps yet; first add task2 depends on task).
    const link1 = await call('POST', `/life/projects/${projectId}/tasks/${task2.body.id}/dependencies`, { token: a.token, body: { dependsOnTaskId: task.body.id } });
    expect(link1.status).toBe(201);
    const cycle = await call('POST', `/life/projects/${projectId}/tasks/${task.body.id}/dependencies`, { token: a.token, body: { dependsOnTaskId: task2.body.id } });
    expect(cycle.status).toBe(409);
    expect(cycle.body.error.code).toBe('circular_dependency');
    // Milestone complete triggers domain event and progress.
    const milestone = applied.body.milestones[0];
    const msDone = await call('PATCH', `/life/projects/${projectId}/milestones/${milestone.id}`, { token: b.token, body: { status: 'done' } });
    expect(msDone.status).toBe(200);
    expect(msDone.body.progress).toBeGreaterThan(0);
    // Budget link verification.
    const budget = await call('POST', '/life/budgets', { token: a.token, body: { name: 'Move budget', periodStart: `${startDate.slice(0, 8)}01`, periodEnd: `${startDate.slice(0, 8)}28`, visibility: 'shared', currency: 'USD' } });
    const linkBudget = await call('POST', `/life/projects/${projectId}/budget-links`, { token: b.token, body: { budgetId: budget.body.id, budgetCategory: 'moving', allocatedMinor: 200000, currency: 'USD' } });
    expect(linkBudget.status).toBe(201);
    const bPrivateBudget = await call('POST', '/life/budgets', { token: b.token, body: { name: 'B private budget', periodStart: `${startDate.slice(0, 8)}01`, periodEnd: `${startDate.slice(0, 8)}28`, visibility: 'personal', currency: 'USD' } });
    expect((await call('POST', `/life/projects/${projectId}/budget-links`, { token: a.token, body: { budgetId: bPrivateBudget.body.id } })).status).toBe(404);
    // Link a calendar event + private celebration from a (unauthorized for b).
    const cal = await call('POST', `/life/projects/${projectId}/calendar-event`, { token: a.token, body: { title: 'Moving day', startAt: Date.now() + 20 * DAY, endAt: Date.now() + 20 * DAY + 7200_000 } });
    expect(cal.status).toBe(201);
    const secretCelebration = await call('POST', '/life/celebrations', { token: a.token, body: { title: 'A PRIVATE SURPRISE', type: 'anniversary', surprise: true } });
    expect(secretCelebration.body.visibility).toBe('private');
    const linkPrivate = await call('POST', `/life/projects/${projectId}/resources`, { token: a.token, body: { resourceType: 'celebration', resourceId: secretCelebration.body.id } });
    expect(linkPrivate.status).toBe(201);
    const bProject = await call('GET', `/life/projects/${projectId}`, { token: b.token });
    expect(JSON.stringify(bProject.body)).not.toContain('A PRIVATE SURPRISE');
    expect(bProject.body.restrictedResourceCount).toBeGreaterThanOrEqual(1);
    expect((await call('POST', `/life/projects/${projectId}/resources`, { token: b.token, body: { resourceType: 'celebration', resourceId: secretCelebration.body.id } })).status).toBe(404);
    const note = await call('POST', `/life/projects/${projectId}/notes`, { token: b.token, body: { body: 'Utility company opens at 8.' } });
    expect(note.status).toBe(201);
    const history = await call('GET', `/life/projects/${projectId}/history`, { token: a.token });
    expect(history.body.items.length).toBeGreaterThanOrEqual(4);
    // Privacy: private project not visible to spouse.
    const privateProject = await call('POST', '/life/projects', { token: b.token, body: { title: 'Private journal project', visibility: 'private' } });
    expect(privateProject.status).toBe(201);
    expect((await call('GET', `/life/projects/${privateProject.body.id}`, { token: a.token })).status).toBe(404);
    // Archive.
    const archived = await call('DELETE', `/life/projects/${projectId}`, { token: a.token });
    expect(archived.status).toBe(204);
  });

  it('handles planning template marketplace apply/duplicate/undo, celebrations, surprise protection, gifts, emergency and family organizer', async () => {
    const { a, b } = await pair();
    const list = await call('GET', '/life/planning-templates', { token: a.token });
    expect(list.status).toBe(200);
    expect(list.body.items.length).toBe(30);
    expect(Object.keys(list.body.counts)).toHaveLength(15);
    const startDate = isoDate(Date.now());
    const preview = await call('POST', '/life/planning-templates/moving-home-template/preview', { token: a.token, body: { startDate, targetDate: isoDate(Date.now() + 30 * DAY), selectedModules: ['tasks', 'milestones', 'automation', 'budget'] } });
    expect(preview.status).toBe(200);
    expect(preview.body.preview.automationRules.every((r: { enabled: boolean }) => !r.enabled)).toBe(true);
    // Existing user record must be preserved across apply/undo.
    const existingTask = await call('POST', '/life/tasks', { token: a.token, body: { title: 'My existing task' } });
    const applied = await call('POST', '/life/planning-templates/moving-home-template/apply', { token: a.token, body: { startDate, targetDate: isoDate(Date.now() + 40 * DAY), selectedModules: ['tasks', 'milestones', 'checklists', 'automation', 'budget', 'reminders'] } });
    expect(applied.status).toBe(201);
    expect(applied.body.created.taskIds.length).toBeGreaterThan(5);
    expect(applied.body.rulesPausedNotice).toBeTruthy();
    expect(applied.body.rulesEnabled).toEqual([]);
    const duplicate = await call('POST', '/life/planning-templates/moving-home-template/apply', { token: a.token, body: { startDate } });
    expect(duplicate.status).toBe(409);
    const applicationId = applied.body.applicationId as string;
    const applicationRow = await call('GET', '/life/planning-template-applications', { token: a.token });
    expect(applicationRow.body.items.some((x: { id: string }) => x.id === applicationId)).toBe(true);
    const undo = await call('POST', `/life/planning-template-applications/${applicationId}/undo`, { token: a.token, body: {} });
    expect(undo.status).toBe(200);
    expect(undo.body.status).toBe('undone');
    const existingAfter = await call('GET', `/life/tasks/${existingTask.body.task.id}`, { token: a.token });
    expect(existingAfter.status).toBe(200);
    // Projects from undo are archived, not deleted.
    const projectAfter = await call('GET', `/life/projects/${applied.body.created.projectId}`, { token: a.token });
    expect(projectAfter.body.status).toBe('archived');

    // Celebration template + tasks + guest + surprise privacy.
    const celebration = await call('POST', '/life/celebrations/from-template', { token: a.token, body: { templateKey: 'celebration-anniversary', eventDate: isoDate(Date.now() + 20 * DAY), surprise: true } });
    expect(celebration.status).toBe(201);
    expect(celebration.body.surprise).toBe(true);
    expect(celebration.body.visibility).toBe('private');
    expect(celebration.body.tasks.length).toBeGreaterThan(3);
    expect((await call('GET', `/life/celebrations/${celebration.body.id}`, { token: b.token })).status).toBe(404);
    const bCelebrations = await call('GET', '/life/celebrations', { token: b.token });
    expect(JSON.stringify(bCelebrations.body)).not.toContain('A PRIVATE');
    expect(JSON.stringify(bCelebrations.body)).not.toContain(celebration.body.title);
    const guest = await call('POST', `/life/celebrations/${celebration.body.id}/guests`, { token: a.token, body: { name: 'Aunt Maryam', rsvp: 'invited' } });
    expect(guest.status).toBe(201);
    const sharedCelebration = await call('POST', '/life/celebrations', { token: a.token, body: { title: 'Eid gathering', type: 'eid', eventDate: isoDate(Date.now() + 25 * DAY), visibility: 'shared' } });
    expect(sharedCelebration.status).toBe(201);
    expect((await call('GET', `/life/celebrations/${sharedCelebration.body.id}`, { token: b.token })).status).toBe(200);
    const surpriseCal = await call('POST', `/life/celebrations/${celebration.body.id}/calendar-event`, { token: a.token, body: { startAt: Date.now() + 20 * DAY, endAt: Date.now() + 20 * DAY + 3600_000 } });
    expect(surpriseCal.body.visibility).toBe('private');
    const bEvents = await call('GET', `/life/events?from=${Date.now() + 19 * DAY}&to=${Date.now() + 21 * DAY}`, { token: b.token });
    expect(JSON.stringify(bEvents.body)).not.toContain(String(celebration.body.title));

    // Anniversaries: private surprise hidden, shared visible.
    const surpriseAnniv = await call('POST', '/life/anniversaries', { token: a.token, body: { title: 'Secret anniversary plan', anniversaryDate: isoDate(Date.now() + 15 * DAY), surprise: true, privateNotes: 'SECRET GIFT IDEA' } });
    expect(surpriseAnniv.status).toBe(201);
    expect((await call('GET', `/life/anniversaries/${surpriseAnniv.body.id}`, { token: b.token })).status).toBe(404);
    const bAnniv = await call('GET', '/life/anniversaries', { token: b.token });
    expect(JSON.stringify(bAnniv.body)).not.toContain('Secret anniversary');
    const sharedAnniv = await call('POST', '/life/anniversaries', { token: a.token, body: { title: 'Our shared anniversary plan', anniversaryDate: isoDate(Date.now() + 15 * DAY), visibility: 'shared' } });
    expect((await call('GET', `/life/anniversaries/${sharedAnniv.body.id}`, { token: b.token })).status).toBe(200);
    const annivDetail = await call('GET', `/life/anniversaries/${surpriseAnniv.body.id}`, { token: a.token });
    expect(annivDetail.body.preparation.privacyNote).toContain('never included in shared dashboards');

    // Gifts: surprise private hidden, shared visible; plan + reminder.
    const surpriseGift = await call('POST', '/life/gifts', { token: a.token, body: { title: 'Surprise scarf', recipientKind: 'partner', occasion: 'anniversary', surprise: true, visibility: 'shared' } });
    expect(surpriseGift.status).toBe(201);
    expect(surpriseGift.body.visibility).toBe('private');
    expect(surpriseGift.body.surprise).toBe(true);
    const bGifts = await call('GET', '/life/gifts', { token: b.token });
    expect(JSON.stringify(bGifts.body)).not.toContain('Surprise scarf');
    const plan = await call('POST', '/life/gifts/plans', { token: a.token, body: { giftIdeaId: surpriseGift.body.id, plannedDate: isoDate(Date.now() + 10 * DAY), budgetMinor: 20000, currency: 'USD', reminderAt: Date.now() + 9 * DAY } });
    expect(plan.status).toBe(201);
    const updatedGift = await call('PATCH', `/life/gifts/${surpriseGift.body.id}`, { token: a.token, body: { purchaseStatus: 'purchased', wrappingDone: true } });
    expect(updatedGift.body.purchaseStatus).toBe('purchased');

    // Emergency contacts private by default then explicitly shared.
    const emergency = await call('POST', '/life/emergency/contacts', { token: a.token, body: { name: 'Neighbour Sam', contactNote: 'Has spare key', visibility: 'private' } });
    expect(emergency.status).toBe(201);
    expect((await call('GET', '/life/emergency', { token: b.token })).body.contacts.some((x: { name: string }) => x.name === 'Neighbour Sam')).toBe(false);
    await call('PATCH', `/life/emergency/contacts/${emergency.body.id}`, { token: a.token, body: { visibility: 'shared' } });
    const bEmergency = await call('GET', '/life/emergency', { token: b.token });
    expect(bEmergency.body.contacts.some((x: { name: string }) => x.name === 'Neighbour Sam')).toBe(true);
    expect(bEmergency.body.notice).toContain('not an emergency response service');
    expect((await call('PATCH', `/life/emergency/contacts/${emergency.body.id}`, { token: b.token, body: { name: 'Hijacked' } })).status).toBe(403);

    // Family organizer aggregate includes shared contacts only.
    await call('POST', '/life/family/contacts', { token: a.token, body: { name: 'Shared Uncle', relationship: 'Uncle', visibility: 'shared' } });
    await call('POST', '/life/family/contacts', { token: a.token, body: { name: 'PRIVATE CONTACT', relationship: 'Friend', visibility: 'private' } });
    const organizer = await call('GET', '/life/family/organizer', { token: b.token });
    expect(organizer.status).toBe(200);
    expect(organizer.body.contacts.some((c: { name: string }) => c.name === 'Shared Uncle')).toBe(true);
    expect(JSON.stringify(organizer.body)).not.toContain('PRIVATE CONTACT');
  });
});

describe('Phase 8.1 — Smart Inbox, search, recommendations, weekly review, sessions, room, relationships, offline and admin', () => {
  it('supports Smart Inbox actions, digests, authorized search, recommendations feedback, weekly review, annual planning, planning sessions, room and command center', async () => {
    const { a, b } = await pair();
    const today = isoDate(Date.now());
    // Create a shared task assigned by a to b → b has attention item.
    const task = await call('POST', '/life/tasks', { token: a.token, body: { title: 'Pay electricity bill', category: 'bills', assigneeId: b.id } });
    expect(task.status).toBe(201);
    const inbox = await call('GET', '/life/inbox?category=attention', { token: b.token });
    expect(inbox.status).toBe(200);
    expect(inbox.body.items.some((i: { kind: string }) => i.kind === 'task_assigned')).toBe(true);
    const item = inbox.body.items.find((i: { kind: string }) => i.kind === 'task_assigned');
    const accept = await call('POST', `/life/inbox/${item.id}/action`, { token: b.token, body: { action: 'accept' } });
    expect(accept.status).toBe(200);
    expect(accept.body.status).toBe('accepted');
    const bTask = await call('GET', `/life/tasks/${task.body.task.id}`, { token: b.token });
    expect(bTask.body.task.assigneeId).toBe(b.id);
    // Snooze/dismiss derived or stored items.
    const task2 = await call('POST', '/life/tasks', { token: a.token, body: { title: 'Water the plants', assigneeId: b.id } });
    const inbox2 = await call('GET', '/life/inbox?category=attention', { token: b.token });
    const item2 = inbox2.body.items.find((i: { sourceId: string | null }) => i.sourceId === task2.body.task.pendingAssignment.id);
    const snooze = await call('POST', `/life/inbox/${item2.id}/action`, { token: b.token, body: { action: 'snooze', minutes: 30 } });
    expect(snooze.status).toBe(200);
    expect((await call('GET', '/life/inbox?category=attention', { token: b.token })).body.items.some((i: { id: string }) => i.id === item2.id)).toBe(false);
    const digestPrefs = await call('PUT', '/life/notification-digest/preferences', { token: a.token, body: { dailyEnabled: true, dailyTime: '08:15', weeklyEnabled: true, weeklyDay: 0 } });
    expect(digestPrefs.status).toBe(200);
    const digest = await call('GET', '/life/notification-digest/preview?kind=daily', { token: a.token });
    expect(digest.status).toBe(200);
    expect(digest.body.privacySafe).toBe(true);
    expect(digest.body.summaryText).not.toContain('electricity');
    expect(JSON.stringify(digest.body.counts)).not.toContain('120');

    // Unified search authorization: shared task visible to both; private note only to owner; shared doc metadata.
    await call('POST', '/life/quick-capture/execute', { token: a.token, body: { text: 'Note: electricity meter cabinet code', confirmed: true } });
    const searchA = await call('GET', '/life/search?q=electricity', { token: a.token });
    expect(searchA.status).toBe(200);
    expect(searchA.body.items.some((h: { type: string; title: string }) => h.type === 'task' && h.title.includes('electricity'))).toBe(true);
    const searchB = await call('GET', '/life/search?q=meter%20cabinet', { token: b.token });
    expect(searchB.body.items.some((h: { title: string }) => h.title.includes('meter cabinet'))).toBe(false);
    const recent = await call('GET', '/life/search/recent', { token: a.token });
    expect(recent.body.items.length).toBeGreaterThan(0);
    expect((await call('DELETE', '/life/search/recent', { token: a.token })).status).toBe(204);

    // Recommendations: generated with explanations, feedback hides/disables, reset restores.
    const recs = await call('GET', '/life/recommendations', { token: a.token });
    expect(recs.status).toBe(200);
    expect(recs.body.items.length).toBeGreaterThan(0);
    expect(recs.body.privacy).toContain('never read private conversations');
    const firstRec = recs.body.items[0];
    const hide = await call('POST', '/life/recommendations/feedback', { token: a.token, body: { targetType: 'item', targetId: firstRec.key, signal: 'hide' } });
    expect(hide.status).toBe(200);
    expect(hide.body.preferences.hiddenKeys).toContain(firstRec.key);
    const recs2 = await call('GET', '/life/recommendations', { token: a.token });
    expect(recs2.body.items.some((r: { key: string }) => r.key === firstRec.key)).toBe(false);
    const disable = await call('POST', '/life/recommendations/feedback', { token: a.token, body: { targetType: 'category', targetId: 'meal', signal: 'disable_category' } });
    expect(disable.body.preferences.disabledCategories).toContain('meal');
    expect((await call('POST', '/life/recommendations/reset', { token: a.token, body: {} })).body.hiddenKeys).toEqual([]);

    // Weekly review preview uses shared counts only; preferences reorder.
    await call('PUT', '/life/weekly-review/preferences', { token: a.token, body: { sectionOrder: ['shopping', 'events'], includedSections: ['shopping', 'events'] } });
    const reviewPreview = await call('GET', '/life/weekly-review/preview', { token: a.token });
    expect(reviewPreview.status).toBe(200);
    expect(reviewPreview.body.sections[0].key).toBe('shopping');
    expect(reviewPreview.body.included).toBeUndefined();
    expect(reviewPreview.body.sections.find((s: { key: string }) => s.key === 'goals').included).toBe(false);
    expect(reviewPreview.body.autoAssignsTasks).toBe(false);
    const week = reviewPreview.body.weekStart;
    // Annual planning options only shared records; book only selected.
    await call('POST', '/life/tasks', { token: a.token, body: { title: 'Private finance thing', scope: 'personal', visibility: 'private' } });
    const options = await call('GET', '/life/annual-planning/options?year=2027', { token: a.token });
    expect(options.status).toBe(200);
    expect(options.body.privacy).toContain('Only shared records');
    const book = await call('POST', '/life/annual-planning/book', { token: a.token, body: { year: 2027, include: ['goals', 'travel'], selected: { goals: [{ title: 'Learn together', progress: 20 }], travel: [{ title: 'Andalusia' }] } } });
    expect(book.status).toBe(200);
    expect(book.body.book.sections.find((s: { key: string }) => s.key === 'goals').included).toBe(true);
    expect(book.body.book.sections.find((s: { key: string }) => s.key === 'dreamBoard').included).toBe(false);
    expect(book.body.selectedCounts.goals).toBe(1);

    // Together Time planning session lifecycle with optimistic versioning and reconnect.
    const session = await call('POST', '/life/plan-together/sessions', { token: a.token, body: { sessionType: 'plan_our_week', topic: 'Week ahead' } });
    expect(session.status).toBe(201);
    expect(session.body.status).toBe('invited');
    expect(session.body.steps.length).toBeGreaterThan(2);
    expect((await call('POST', `/life/plan-together/sessions/${session.body.id}/respond`, { token: b.token, body: { response: 'accepted' } })).body.status).toBe('active');
    const step1 = await call('POST', `/life/plan-together/sessions/${session.body.id}/step`, { token: a.token, body: { action: 'next', baseVersion: 1 } });
    expect(step1.status).toBe(200);
    expect(step1.body.currentStep).toBe(1);
    expect(step1.body.version).toBe(2);
    const conflict = await call('POST', `/life/plan-together/sessions/${session.body.id}/step`, { token: b.token, body: { action: 'update', baseVersion: 1, sharedState: { note: 'Stale' } } });
    expect(conflict.status).toBe(409);
    const update = await call('POST', `/life/plan-together/sessions/${session.body.id}/step`, { token: b.token, body: { action: 'update', baseVersion: 2, sharedState: { notes: { together: 'Saturday tea' } } } });
    expect(update.status).toBe(200);
    expect(update.body.sharedState.notes.together).toBe('Saturday tea');
    const reconnect = await call('POST', `/life/plan-together/sessions/${session.body.id}/reconnect`, { token: a.token, body: {} });
    expect(reconnect.body.serverVersion).toBe(3);
    const complete = await call('POST', `/life/plan-together/sessions/${session.body.id}/step`, { token: a.token, body: { action: 'complete', baseVersion: 3, summary: 'Week planned gently' } });
    expect(complete.status).toBe(200);
    expect(complete.body.status).toBe('completed');

    // Planning Room 2.0: objects, customization, privacy-safe displays.
    const room = await call('GET', '/life/planning-room', { token: a.token });
    expect(room.status).toBe(200);
    expect(room.body.objects.length).toBeGreaterThanOrEqual(25);
    expect(room.body.objects.some((o: { key: string }) => o.key === 'alarm-clock')).toBe(true);
    expect(room.body.privacy).toContain('never displays private financial amounts');
    const updatedRoom = await call('PUT', '/life/planning-room', { token: a.token, body: { lighting: 'evening', theme: 'teal', enabledEffects: ['celebration_decor', 'shopping_basket'] } });
    expect(updatedRoom.status).toBe(200);
    expect(updatedRoom.body.lighting).toBe('evening');

    // Resource relationships hide unauthorized spouse-private targets.
    const secret = await call('POST', '/life/gifts', { token: a.token, body: { title: 'SECRET GIFT LINK', surprise: true } });
    const sharedGoal = await call('POST', '/life/goals', { token: a.token, body: { title: 'Shared reading goal', scope: 'shared', visibility: 'shared' } }).catch(() => null);
    void sharedGoal;
    const rel = await call('POST', '/life/relationships', { token: a.token, body: { sourceType: 'task', sourceId: task.body.task.id, targetType: 'project', targetId: 'nonexistent' } });
    expect(rel.status).toBe(404);
    const proj = await call('POST', '/life/projects', { token: a.token, body: { title: 'Shared relationship project', visibility: 'shared' } });
    const relOk = await call('POST', '/life/relationships', { token: a.token, body: { sourceType: 'task', sourceId: task.body.task.id, targetType: 'project', targetId: proj.body.id } });
    expect(relOk.status).toBe(201);
    const bRel = await call('GET', `/life/relationships?sourceType=task&sourceId=${task.body.task.id}`, { token: b.token });
    expect(bRel.status).toBe(200);
    expect(bRel.body.links.some((l: { resourceType: string; title: string }) => l.resourceType === 'project' && l.title === 'Shared relationship project')).toBe(true);

    // Family Command Center sections and hidden preference.
    await call('PATCH', '/life/dashboard/preferences', { token: a.token, body: { hiddenSections: ['upcomingBills'], compactMode: true } });
    const cc = await call('GET', '/life/command-center', { token: a.token });
    expect(cc.status).toBe(200);
    expect(cc.body.sections.some((s: { key: string }) => s.key === 'upcomingBills')).toBe(false);
    expect(cc.body.sections.some((s: { key: string }) => s.key === 'todayTogether')).toBe(true);
    expect(cc.body.quickCapture.examples).toHaveLength(5);
    expect(JSON.stringify(cc.body)).not.toContain('SECRET GIFT LINK');
    expect(cc.body.weeklyPlanning.weekStart).toBeTruthy();
    void secret; void week;
  });

  it('supports offline sync for planner blocks and project tasks with idempotency, version conflicts and authorization', async () => {
    const { a, b } = await pair();
    const date = isoDate(Date.now());
    const create = { clientMutationId: 'off-planner-1', entity: 'planner_time_block', op: 'create', payload: { planDate: date, title: 'Offline focus', startAt: Date.now() + 3600_000, endAt: Date.now() + 7200_000, flexible: true } };
    const first = await call('POST', '/life/sync/push', { token: a.token, body: { mutations: [create] } });
    expect(first.status).toBe(200);
    expect(first.body.applied).toBe(1);
    const blockId = first.body.results[0].entityId;
    const replay = await call('POST', '/life/sync/push', { token: a.token, body: { mutations: [create] } });
    expect(replay.body.duplicates).toBe(1);
    const update = await call('POST', '/life/sync/push', { token: a.token, body: { mutations: [{ clientMutationId: 'off-planner-2', entity: 'planner_time_block', op: 'update', entityId: blockId, baseVersion: 1, payload: { blockId, title: 'Offline focus updated', startAt: Date.now() + 4000_000, endAt: Date.now() + 8000_000 } }] } });
    expect(update.body.applied).toBe(1);
    const stale = await call('POST', '/life/sync/push', { token: a.token, body: { mutations: [{ clientMutationId: 'off-planner-3', entity: 'planner_time_block', op: 'update', entityId: blockId, baseVersion: 0, payload: { blockId, title: 'Stale' } }] } });
    expect(stale.body.conflicts).toBe(1);

    const project = await call('POST', '/life/projects', { token: a.token, body: { title: 'Offline project', visibility: 'private' } });
    const taskSync = { clientMutationId: 'off-task-1', entity: 'project_task', op: 'create', payload: { projectId: project.body.id, title: 'Offline task', category: 'admin' } };
    const taskFirst = await call('POST', '/life/sync/push', { token: a.token, body: { mutations: [taskSync] } });
    expect(taskFirst.body.applied).toBe(1);
    const taskId = taskFirst.body.results[0].entityId;
    const complete = await call('POST', '/life/sync/push', { token: a.token, body: { mutations: [{ clientMutationId: 'off-task-2', entity: 'project_task', op: 'complete', entityId: taskId, baseVersion: 1, payload: { taskId } }] } });
    expect(complete.body.applied).toBe(1);
    // Spouse cannot sync into a private project they cannot access.
    const bAttempt = await call('POST', '/life/sync/push', { token: b.token, body: { mutations: [{ clientMutationId: 'off-task-3', entity: 'project_task', op: 'create', payload: { projectId: project.body.id, title: 'Unauthorized' } }] } });
    expect(bAttempt.body.failed).toBe(1);
  });

  it('exposes admin templates/catalogs with validation/versioning while excluding private household data', async () => {
    const { a, b } = await pair();
    const secret = await call('POST', '/life/finances/transactions', { token: a.token, body: { amountMinor: 777700, currency: 'USD', description: 'ADMIN SECRET TRANSACTION', visibility: 'private' } });
    expect(secret.status).toBe(201);
    await grantAdmin(a.id, 'content_editor');
    await grantAdmin(b.id, 'analyst');
    const overview = await call('GET', '/admin/life/overview', { token: a.token });
    expect(overview.status).toBe(200);
    expect(overview.body.artworkTotal).toBe(340);
    expect(overview.body.intelligentArtworkTotal).toBe(360);
    expect(overview.body.automationTemplatesTotal).toBeGreaterThanOrEqual(50);
    expect(overview.body.planningTemplatesTotal).toBe(30);
    expect(overview.body.intelligentLifePrivacy).toContain('never accessible');
    expect(JSON.stringify(overview.body)).not.toContain('ADMIN SECRET TRANSACTION');
    const registry = await call('GET', '/admin/life/registry', { token: a.token });
    expect(registry.body.triggers).toHaveLength(18);
    expect(registry.body.actions.length).toBeGreaterThanOrEqual(12);
    const validation = await call('POST', '/admin/life/automation/validate', { token: a.token, body: { trigger: { type: 'task_created', config: {} }, actions: [{ type: 'delete_everything', config: {} }] } });
    expect(validation.status).toBe(200);
    expect(validation.body.validation.valid).toBe(false);
    // Analyst read-only cannot mutate catalogs.
    const denied = await call('POST', '/admin/life/planning-templates', { token: b.token, body: { key: 'admin:test-plan', category: 'annual_goal_planning', title: 'Admin test', description: 'Test', modules: { tasks: [{ title: 'One' }], milestones: [] }, provenance: 'Original NOOR Together', license: 'Original work' } });
    expect(denied.status).toBe(403);
    const createTpl = await call('POST', '/admin/life/planning-templates', { token: a.token, body: { key: 'admin:test-plan', category: 'annual_goal_planning', title: 'Admin test', description: 'Test', modules: { tasks: [{ title: 'One' }], milestones: [], automationRuleKeys: ['daily-planner-morning'] }, status: 'draft', provenance: 'Original NOOR Together', license: 'Original work' } });
    expect(createTpl.status).toBe(201);
    expect(createTpl.body.version).toBe(1);
    expect((await call('POST', '/admin/life/planning-templates/admin:test-plan/status', { token: a.token, body: { status: 'published', note: 'Reviewed' } })).body.version).toBe(2);
    const rollback = await call('POST', '/admin/life/planning-templates/admin:test-plan/rollback', { token: a.token, body: { version: 1 } });
    expect(rollback.status).toBe(200);
    expect(rollback.body.status).toBe('draft');
    const autoTpl = await call('POST', '/admin/life/automation-templates', { token: a.token, body: { key: 'admin:test-auto', category: 'household', title: 'Test auto', description: 'Test', triggerType: 'task_created', triggerConfig: {}, actions: [{ type: 'add_to_activity_inbox', config: { title: 'Hi' } }], artKey: 'automation:household', status: 'draft', provenance: 'Original NOOR Together', license: 'Original work' } });
    expect(autoTpl.status).toBe(201);
    expect(autoTpl.body.version).toBe(1);
    const ingredient = await call('POST', '/admin/life/ingredients', { token: a.token, body: { name: 'Saffron', category: 'pantry', defaultUnit: 'g', aliases: ['saffron threads'] } });
    expect(ingredient.status).toBe(201);
    const calc = await call('GET', '/admin/life/calculators', { token: a.token });
    expect(calc.body.items).toHaveLength(10);
    expect((await call('PUT', '/admin/life/calculators/emergency_fund', { token: a.token, body: { description: 'Updated description' } })).status).toBe(200);
  });
});
