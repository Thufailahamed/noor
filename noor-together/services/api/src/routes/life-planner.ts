/** Phase 8.1 — Intelligent Daily Planner, scheduling, Find Time Together, Morning Briefing, Evening Review and Quick Capture. */
import {
  addDaysIso, addMonthsIso, busyFromOccurrences, buildDailyTimeline, buildEveningReview, buildMorningBriefing, classifyProduct, isSupportedCurrency,
  defaultBriefingPreferences, freeIntervalsForUser, findMutualTimes, localDateString, parseQuickCapture, quickCaptureExamples,
  quickCaptureKinds, reorderTimelineItem, roundQuantity, suggestSchedule, timeOfDayWindows, utcToZonedParts, zonedTimeToUtc,
  type BriefingSectionKey, type DailyEventInput, type DailyTaskInput, type SchedulingPreferences,
  type TimeInterval,
} from '@noor-together/life';
import {
  lifeAvailabilityPreferencesSchema, lifeBriefingPreferencesSchema, lifeEveningReflectSchema, lifeEveningRescheduleSchema,
  lifeFindTimeSchema, lifePlannerAcceptSchema, lifePlannerBlockCreateSchema, lifePlannerBlockUpdateSchema, lifePlannerGenerateSchema,
  lifePlannerPreferencesSchema, lifePlannerReorderSchema, lifeQuickCaptureExecuteSchema, lifeQuickCaptureParseSchema, lifeSuggestionRespondSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { addActivity, ensureDefaultCalendar, ensureDefaultShoppingList, ensureFinancePrefs, parseJson, timeZoneOf, todayFor } from '../lib/life';
import { dayRangeUtc, visibleEventsForUser } from '../lib/life-calendar';
import { emitLifeEvent } from '../lib/intelligent-life';
import { register } from '../lib/router';

const DAY = 86_400_000;

interface PlannerPrefsRow {
  user_id: string; time_zone: string; working_hours: string; planning_hours: string; quiet_hours: string;
  minimum_notice_minutes: number; max_continuous_minutes: number; break_minutes: number; travel_buffer_minutes: number;
  max_flexible_minutes_per_day: number; hide_optional_suggestions: number; updated_at: number;
}

async function ensurePlannerPrefs(env: Env, userId: string): Promise<PlannerPrefsRow> {
  const existing = await first<PlannerPrefsRow>(env, 'SELECT * FROM planner_preferences WHERE user_id=?', userId);
  if (existing) return existing;
  const tz = await timeZoneOf(env, userId); const now = Date.now();
  await run(env, `INSERT OR IGNORE INTO planner_preferences (user_id,time_zone,working_hours,planning_hours,quiet_hours,minimum_notice_minutes,max_continuous_minutes,break_minutes,travel_buffer_minutes,max_flexible_minutes_per_day,hide_optional_suggestions,created_at,updated_at)
    VALUES (?,?,'{}','[{"start":"09:00","end":"21:00"}]','[{"start":"22:00","end":"06:00"}]',0,120,5,0,480,0,?,?)`, userId, tz, now, now);
  return (await first<PlannerPrefsRow>(env, 'SELECT * FROM planner_preferences WHERE user_id=?', userId))!;
}

function plannerPrefsDto(row: PlannerPrefsRow) {
  return {
    timeZone: row.time_zone, workingHours: parseJson<Record<string, unknown>>(row.working_hours, {}),
    planningHours: parseJson<unknown[]>(row.planning_hours, [{ start: '09:00', end: '21:00' }]),
    quietHours: parseJson<unknown[]>(row.quiet_hours, []), minimumNoticeMinutes: row.minimum_notice_minutes,
    maxContinuousMinutes: row.max_continuous_minutes, breakMinutes: row.break_minutes, travelBufferMinutes: row.travel_buffer_minutes,
    maxFlexibleMinutesPerDay: row.max_flexible_minutes_per_day, hideOptionalSuggestions: Boolean(row.hide_optional_suggestions),
    updatedAt: row.updated_at,
  };
}

async function schedulingPrefsFor(env: Env, userId: string): Promise<SchedulingPreferences> {
  const row = await ensurePlannerPrefs(env, userId);
  const hide = Boolean(row.hide_optional_suggestions);
  return {
    timeZone: row.time_zone, workingHours: parseJson(row.working_hours, {}), planningHours: parseJson(row.planning_hours, [{ start: '09:00', end: '21:00' }]),
    quietHours: parseJson(row.quiet_hours, []), minimumNoticeMinutes: row.minimum_notice_minutes, maxContinuousMinutes: row.max_continuous_minutes,
    breakMinutes: row.break_minutes, travelBufferMinutes: row.travel_buffer_minutes, maxFlexibleMinutesPerDay: row.max_flexible_minutes_per_day,
    hideOptionalSuggestions: hide,
  } as SchedulingPreferences & { hideOptionalSuggestions?: boolean };
}

function toDailyEvent(e: Awaited<ReturnType<typeof visibleEventsForUser>>[number]): DailyEventInput {
  return {
    id: e.id, title: e.masked ? null : e.title, masked: e.masked, startAt: e.startAt, endAt: e.endAt,
    occurrenceStart: e.occurrenceStart, occurrenceEnd: e.occurrenceEnd, allDay: e.allDay,
    location: e.location, category: e.category, visibility: e.visibility,
  };
}

async function loadVisibleTasksForDay(env: Env, coupleId: string, userId: string, date: string, timeZone: string): Promise<DailyTaskInput[]> {
  const day = dayRangeUtc(date, timeZone);
  const rows = await all<Record<string, unknown>>(env,
    `SELECT * FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND ((visibility='shared' AND scope='shared') OR created_by=? OR assignee_id=?) AND (
      due_date=? OR (due_date IS NOT NULL AND due_date<? AND status NOT IN ('done','cancelled')) OR (due_at IS NOT NULL AND due_at>=? AND due_at<?) OR (status='done' AND completed_at>=? AND completed_at<?)
    ) ORDER BY COALESCE(due_at, 9999999999999), CASE priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END LIMIT 120`,
    coupleId, userId, userId, date, date, day.from, day.to, day.from, day.to);
  return rows.map((r) => ({
    id: String(r.id), title: String(r.title), status: String(r.status), priority: String(r.priority ?? 'normal'),
    dueDate: (r.due_date as string | null) ?? null, dueAt: (r.due_at as number | null) ?? null,
    category: (r.category as string | null) ?? null, assignedTo: (r.assignee_id as string | null) ?? null,
    createdBy: (r.created_by as string | null) ?? null, visibility: String(r.visibility ?? 'shared'), scope: String(r.scope ?? 'shared'),
    estimatedMinutes: (r.estimated_minutes as number | null) ?? null,
  }));
}

async function loadDailyTimelineData(env: Env, coupleId: string, userId: string, partnerId: string | null, date: string, timeZone: string, now: number) {
  const day = dayRangeUtc(date, timeZone);
  const prefs = await ensurePlannerPrefs(env, userId);
  const [events, tasks, blocks, meals, routines, reminders, planRow] = await Promise.all([
    visibleEventsForUser(env, coupleId, userId, partnerId, day.from, day.to),
    loadVisibleTasksForDay(env, coupleId, userId, date, timeZone),
    all<Record<string, unknown>>(env, "SELECT * FROM planner_time_blocks WHERE user_id=? AND couple_id=? AND plan_date=? AND status<>'cancelled' ORDER BY start_at", userId, coupleId, date),
    all<Record<string, unknown>>(env, 'SELECT id,meal,title,servings,status,recipe_id FROM meal_plan_entries WHERE couple_id=? AND day=? AND (visibility=\'shared\' OR created_by=?) ORDER BY created_at', coupleId, date, userId),
    all<Record<string, unknown>>(env, "SELECT r.id,r.title,r.cadence,r.time_of_day, EXISTS(SELECT 1 FROM household_routine_completions c WHERE c.routine_id=r.id AND c.local_date=? AND c.user_id=?) AS completed FROM household_routines r WHERE r.couple_id=? AND r.deleted_at IS NULL AND r.active=1 ORDER BY r.created_at", date, userId, coupleId),
    all<{ id: string; title: string; due_at: number; category: string; status: string }>(env, "SELECT id,title,due_at,category,status FROM life_reminders WHERE owner_id=? AND couple_id=? AND status IN ('active','completed') AND due_at>=? AND due_at<? ORDER BY due_at LIMIT 50", userId, coupleId, day.from, day.to),
    first<{ suggestions: string; status: string; timeline: string }>(env, 'SELECT suggestions,status,timeline FROM daily_plans WHERE user_id=? AND plan_date=?', userId, date),
  ]);
  const routineDetails = [];
  for (const r of routines) {
    const items = await all<{ id: string; title: string }>(env, 'SELECT id,title FROM household_routine_items WHERE routine_id=? ORDER BY position', r.id);
    routineDetails.push({ id: String(r.id), title: String(r.title), cadence: String(r.cadence), timeOfDay: (r.time_of_day as string | null) ?? null, completed: Boolean(r.completed), items: items.map((i) => ({ ...i, done: false })) });
  }
  const suggestionBlocks = planRow ? parseJson<{ blocks?: Array<{ id: string; kind: string; taskId: string | null; title: string; start: number; end: number; category?: string | null }> }>(planRow.suggestions, {}).blocks ?? [] : [];
  const suggestions = suggestionBlocks.filter((b) => b.kind === 'flexible' || b.kind === 'break').map((b) => ({
    id: b.id, title: b.title, startAt: b.start, endAt: b.end, kind: b.category ?? 'suggestion', taskId: b.taskId,
  }));
  return { events, tasks, blocks, meals, routines: routineDetails, reminders, suggestions, planRow, prefs };
}

function timeBlockDto(r: Record<string, unknown>) {
  return {
    id: r.id, planDate: r.plan_date, title: r.title, startAt: r.start_at, endAt: r.end_at, blockType: r.block_type,
    taskId: r.task_id, flexible: Boolean(r.flexible), status: r.status, color: r.color, notes: r.notes, source: r.source,
    version: r.version, updatedAt: r.updated_at,
  };
}

async function loadOwnBlock(env: Env, id: string, coupleId: string, userId: string) {
  const row = await first<Record<string, unknown>>(env, 'SELECT * FROM planner_time_blocks WHERE id=? AND couple_id=? AND user_id=?', id, coupleId, userId);
  if (!row) throw notFound();
  return row;
}

/** Splits a request range into bounded day windows for daily briefing helpers. */
function localDayRange(date: string, tz: string) {
  return dayRangeUtc(date, tz);
}

export function lifePlannerRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Planner preferences ------ */
  register(app, { method: 'get', path: '/life/planner/preferences', summary: 'Your working hours, planning hours, quiet hours, buffers and scheduling notice preferences', auth: 'user' }, requireUser, async (c) => {
    return c.json(plannerPrefsDto(await ensurePlannerPrefs(c.env, c.get('userId'))));
  });

  const updatePlannerPreferences: Parameters<typeof register>[3] = async (c) => {
    const input = await readBody(c, lifePlannerPreferencesSchema);
    const current = await ensurePlannerPrefs(c.env, c.get('userId'));
    const tz = input.timeZone ?? current.time_zone;
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { throw new ApiError(400, 'validation_failed', 'Unknown time zone'); }
    await run(c.env, `UPDATE planner_preferences SET time_zone=?, working_hours=?, planning_hours=?, quiet_hours=?, minimum_notice_minutes=?, max_continuous_minutes=?, break_minutes=?, travel_buffer_minutes=?, max_flexible_minutes_per_day=?, hide_optional_suggestions=?, updated_at=? WHERE user_id=?`,
      tz, input.workingHours !== undefined ? JSON.stringify(input.workingHours) : current.working_hours,
      input.planningHours !== undefined ? JSON.stringify(input.planningHours) : current.planning_hours,
      input.quietHours !== undefined ? JSON.stringify(input.quietHours) : current.quiet_hours,
      input.minimumNoticeMinutes ?? current.minimum_notice_minutes, input.maxContinuousMinutes ?? current.max_continuous_minutes,
      input.breakMinutes ?? current.break_minutes, input.travelBufferMinutes ?? current.travel_buffer_minutes,
      input.maxFlexibleMinutesPerDay ?? current.max_flexible_minutes_per_day,
      input.hideOptionalSuggestions === undefined ? current.hide_optional_suggestions : input.hideOptionalSuggestions ? 1 : 0, Date.now(), c.get('userId'));
    if (c.get('coupleId')) await publish(c.env, c.get('coupleId'), 'planner.updated', c.get('userId'), {}).catch(() => undefined);
    return c.json(plannerPrefsDto((await ensurePlannerPrefs(c.env, c.get('userId')))!));
  };
  register(app, { method: 'patch', path: '/life/planner/preferences', summary: 'Update your deterministic scheduling assumptions', auth: 'user', body: lifePlannerPreferencesSchema }, requireUser, updatePlannerPreferences);
  register(app, { method: 'put', path: '/life/planner/preferences', summary: 'Update your deterministic scheduling assumptions (PUT alias)', auth: 'user', body: lifePlannerPreferencesSchema }, requireUser, updatePlannerPreferences);

  /* ---------------------------------------------------------------- Daily planner ------ */
  register(app, { method: 'get', path: '/life/planner/daily', summary: 'Chronological daily timeline built from authorized events, tasks, meals, routines, reminders and optional suggestions', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }), c.req.query());
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const { date: today, timeZone: profileTz } = await todayFor(env, userId);
    const prefs = await ensurePlannerPrefs(env, userId);
    const date = q.date ?? (profileTz ? today : localDateString(Date.now(), prefs.time_zone));
    const data = await loadDailyTimelineData(env, coupleId, userId, c.get('partnerId'), date, prefs.time_zone, Date.now());
    const timeline = buildDailyTimeline({
      date, timeZone: prefs.time_zone, now: Date.now(),
      events: data.events.map(toDailyEvent), tasks: data.tasks,
      timeBlocks: data.blocks.map((b) => ({ id: String(b.id), title: String(b.title), startAt: Number(b.start_at), endAt: Number(b.end_at), blockType: String(b.block_type), taskId: (b.task_id as string | null) ?? null, flexible: Boolean(b.flexible), status: String(b.status), color: (b.color as string | null) ?? null, notes: (b.notes as string | null) ?? null })),
      meals: data.meals.map((m) => ({ id: String(m.id), meal: String(m.meal), title: String(m.title), servings: Number(m.servings ?? 1), status: String(m.status ?? 'planned'), recipeId: (m.recipe_id as string | null) ?? null })),
      routines: data.routines, reminders: data.reminders.map((r) => ({ id: r.id, title: r.title, dueAt: r.due_at, category: r.category, status: r.status })),
      suggestions: data.suggestions, hideOptionalSuggestions: Boolean(data.prefs.hide_optional_suggestions),
    });
    const planStatus = data.planRow?.status ?? 'draft';
    const suggestion = data.planRow ? parseJson<Record<string, unknown>>(data.planRow.suggestions, {}) : null;
    return c.json({
      date, timeZone: prefs.time_zone, timeline, plan: { status: planStatus, hasSuggestion: Boolean(data.planRow && Object.keys(suggestion ?? {}).length) },
      suggestion: data.planRow ? parseJson<Record<string, unknown> | null>(data.planRow.suggestions, null) : null,
      assumptions: timeline.assumptions, privacy: timeline.privacy,
    });
  });

  register(app, { method: 'post', path: '/life/planner/daily/generate', summary: 'Generate a deterministic daily schedule suggestion without changing confirmed appointments', auth: 'couple', body: lifePlannerGenerateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifePlannerGenerateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const prefsRow = await ensurePlannerPrefs(env, userId);
    const prefs = await schedulingPrefsFor(env, userId);
    const tz = prefs.timeZone; const day = dayRangeUtc(input.date, tz); const now = Date.now();
    const [events, tasks, blocks] = await Promise.all([
      visibleEventsForUser(env, coupleId, userId, c.get('partnerId'), day.from, day.to),
      loadVisibleTasksForDay(env, coupleId, userId, input.date, tz),
      all<Record<string, unknown>>(env, "SELECT * FROM planner_time_blocks WHERE user_id=? AND couple_id=? AND plan_date=? AND status='planned'", userId, coupleId, input.date),
    ]);
    const openTasks = tasks.filter((t) => t.status !== 'done' && t.status !== 'cancelled').map((t, index) => {
      const dueDateEnd = t.dueDate ? zonedTimeToUtc(...(addDaysIso(t.dueDate, 1).split('-').map(Number) as [number, number, number]), 0, 0, tz) : null;
      return {
        id: t.id, title: t.title, durationMinutes: t.estimatedMinutes && t.estimatedMinutes > 0 ? t.estimatedMinutes : 30,
        priority: t.priority === 'high' ? 1 : t.priority === 'low' ? 5 : 3, dueAt: t.dueAt ?? null,
        latestEnd: t.dueDate ? dueDateEnd : t.dueAt ?? null, category: t.category ?? undefined,
        bufferBeforeMinutes: prefs.travelBufferMinutes ?? 0,
        position: index,
      };
    });
    const busy = busyFromOccurrences(events.map((e) => ({ id: e.id, occurrenceStart: e.occurrenceStart, occurrenceEnd: e.occurrenceEnd, allDay: e.allDay, masked: e.masked, title: e.masked ? null : e.title, fixed: true })));
    const reserved = blocks.map((b) => ({ id: String(b.id), title: String(b.title), start: Number(b.start_at), end: Number(b.end_at) }));
    const suggestion = suggestSchedule({ date: input.date, now, preferences: prefs, busy, tasks: openTasks, reserved, includeFixed: input.includeFixed !== false });
    // Store as a suggestion only — no calendar events are created or moved.
    const planId = (await first<{ id: string }>(env, 'SELECT id FROM daily_plans WHERE user_id=? AND plan_date=?', userId, input.date))?.id ?? uid();
    await run(env, `INSERT INTO daily_plans (id,couple_id,user_id,plan_date,time_zone,status,timeline,suggestions,created_at,updated_at)
      VALUES (?,?,?,?,?,'draft',?,?,?,?)
      ON CONFLICT(user_id,plan_date) DO UPDATE SET time_zone=excluded.time_zone, status='draft', suggestions=excluded.suggestions, updated_at=excluded.updated_at`,
      planId, coupleId, userId, input.date, tz, JSON.stringify({ generatedAt: suggestion.generatedAt }), JSON.stringify(suggestion), now, now);
    await publish(env, coupleId, 'planner.updated', userId, { date: input.date });
    return c.json({ date: input.date, timeZone: tz, suggestion, requiresConfirmation: true, note: 'Suggestions are never applied automatically. Review and accept only the blocks you want.' });
  });

  register(app, { method: 'post', path: '/life/planner/daily/accept', summary: 'Accept suggested flexible blocks into your own planner time blocks. Confirmed calendar appointments are never modified.', auth: 'couple', body: lifePlannerAcceptSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifePlannerAcceptSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const plan = await first<{ id: string; suggestions: string; time_zone: string }>(env, 'SELECT id,suggestions,time_zone FROM daily_plans WHERE user_id=? AND couple_id=? AND plan_date=?', userId, coupleId, input.date);
    if (!plan) throw new ApiError(404, 'no_suggestion', 'Generate a schedule suggestion first');
    const suggestion = parseJson<{ blocks?: Array<{ id: string; kind: string; taskId: string | null; title: string; start: number; end: number; category?: string | null; fixed: boolean }>; unscheduled?: unknown[] }>(plan.suggestions, {});
    const flexible = (suggestion.blocks ?? []).filter((b) => !b.fixed && (b.kind === 'flexible' || b.kind === 'break'));
    const now = Date.now(); const createdIds: string[] = [];
    for (const b of flexible) {
      const existing = await first<{ id: string }>(env, "SELECT id FROM planner_time_blocks WHERE user_id=? AND couple_id=? AND plan_date=? AND title=? AND start_at=? AND end_at=? AND source='suggestion' AND status<>'cancelled'", userId, coupleId, input.date, b.title, b.start, b.end);
      if (existing) { createdIds.push(existing.id); continue; }
      const id = uid();
      await run(env, `INSERT INTO planner_time_blocks (id,couple_id,user_id,plan_date,title,start_at,end_at,block_type,task_id,flexible,status,source,version,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,1,'planned','suggestion',1,?,?)`,
        id, coupleId, userId, input.date, b.title, b.start, b.end, b.kind === 'break' ? 'break' : 'task', b.taskId, now, now);
      createdIds.push(id);
    }
    await run(env, "UPDATE daily_plans SET status='accepted', suggestions='[]', timeline=?, accepted_at=?, updated_at=? WHERE id=?",
      JSON.stringify({ acceptedBlocks: createdIds }), now, now, plan.id);
    await publish(env, coupleId, 'planner.updated', userId, { date: input.date, accepted: createdIds.length });
    return c.json({ date: input.date, acceptedBlocks: createdIds.length, blockIds: createdIds });
  });

  register(app, { method: 'delete', path: '/life/planner/daily/suggestion', summary: 'Hide or discard an unaccepted schedule suggestion', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }), c.req.query());
    const plan = await first<{ id: string; status: string }>(c.env, 'SELECT id,status FROM daily_plans WHERE user_id=? AND couple_id=? AND plan_date=?', c.get('userId'), c.get('coupleId'), q.date);
    if (!plan) throw notFound();
    await run(c.env, "UPDATE daily_plans SET status='archived', suggestions='[]', updated_at=? WHERE id=?", Date.now(), plan.id);
    await publish(c.env, c.get('coupleId'), 'planner.updated', c.get('userId'), { date: q.date });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/planner/time-blocks', summary: 'Create a personal planner time block (flexible task, reserved focus, break or custom block)', auth: 'couple', body: lifePlannerBlockCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifePlannerBlockCreateSchema);
    const env = c.env; const userId = c.get('userId'); const now = Date.now(); const id = uid();
    if (input.taskId) {
      const task = await first<{ id: string }>(env, "SELECT id FROM shared_tasks WHERE id=? AND couple_id=? AND deleted_at IS NULL AND ((visibility='shared' AND scope='shared') OR created_by=? OR assignee_id=?)", input.taskId, c.get('coupleId'), userId, userId);
      if (!task) throw new ApiError(400, 'validation_failed', 'That task is not available to you');
    }
    await run(env, `INSERT INTO planner_time_blocks (id,couple_id,user_id,plan_date,title,start_at,end_at,block_type,task_id,flexible,status,color,notes,source,version,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'manual',1,?,?)`,
      id, c.get('coupleId'), userId, input.planDate, input.title, input.startAt, input.endAt, input.blockType ?? 'task', input.taskId ?? null,
      input.flexible === false ? 0 : 1, 'planned', input.color ?? null, input.notes ?? null, now, now);
    await publish(env, c.get('coupleId'), 'planner.updated', userId, { date: input.planDate });
    return c.json(timeBlockDto((await loadOwnBlock(env, id, c.get('coupleId'), userId))!), 201);
  });

  register(app, { method: 'patch', path: '/life/planner/time-blocks/:id', summary: 'Edit, reschedule, complete or cancel your planner block. Moving a fixed block needs explicit confirmation.', auth: 'couple', body: lifePlannerBlockUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifePlannerBlockUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const row = await loadOwnBlock(env, c.req.param('id')!, c.get('coupleId'), userId);
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This block changed on another device');
    const startAt = input.startAt ?? Number(row.start_at); const endAt = input.endAt ?? Number(row.end_at);
    if (endAt <= startAt) throw new ApiError(400, 'validation_failed', 'The block must end after it starts');
    const timeChanged = startAt !== Number(row.start_at) || endAt !== Number(row.end_at);
    if (timeChanged && !row.flexible && !input.confirmFixedMove) throw new ApiError(409, 'fixed_block_requires_confirmation', 'This is a fixed block. Confirm explicitly to move it.');
    await run(env, 'UPDATE planner_time_blocks SET title=?, start_at=?, end_at=?, block_type=?, flexible=?, status=?, color=?, notes=?, updated_at=?, version=version+1 WHERE id=?',
      input.title ?? row.title, startAt, endAt, input.blockType ?? row.block_type,
      input.flexible === undefined ? row.flexible : input.flexible ? 1 : 0, input.status ?? row.status,
      input.color !== undefined ? input.color : row.color, input.notes !== undefined ? input.notes : row.notes, Date.now(), row.id);
    await publish(env, c.get('coupleId'), 'planner.updated', userId, { date: String(row.plan_date ?? '') });
    return c.json(timeBlockDto((await loadOwnBlock(env, String(row.id), c.get('coupleId'), userId))!));
  });

  register(app, { method: 'delete', path: '/life/planner/time-blocks/:id', summary: 'Cancel one of your planner blocks', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadOwnBlock(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    await run(c.env, "UPDATE planner_time_blocks SET status='cancelled', updated_at=?, version=version+1 WHERE id=?", Date.now(), row.id);
    await publish(c.env, c.get('coupleId'), 'planner.updated', c.get('userId'), { date: String(row.plan_date ?? '') });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/planner/reorder', summary: 'Reorder flexible timeline items only; fixed appointments cannot be moved by suggestions or reorder', auth: 'couple', body: lifePlannerReorderSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifePlannerReorderSchema);
    const env = c.env; const userId = c.get('userId'); const prefs = await ensurePlannerPrefs(env, userId);
    const data = await loadDailyTimelineData(env, c.get('coupleId'), userId, c.get('partnerId'), input.date, prefs.time_zone, Date.now());
    const timeline = buildDailyTimeline({
      date: input.date, timeZone: prefs.time_zone, now: Date.now(), events: data.events.map(toDailyEvent), tasks: data.tasks,
      timeBlocks: data.blocks.map((b) => ({ id: String(b.id), title: String(b.title), startAt: Number(b.start_at), endAt: Number(b.end_at), blockType: String(b.block_type), taskId: (b.task_id as string | null) ?? null, flexible: Boolean(b.flexible), status: String(b.status), color: (b.color as string | null) ?? null, notes: (b.notes as string | null) ?? null })),
      meals: data.meals.map((m) => ({ id: String(m.id), meal: String(m.meal), title: String(m.title), servings: Number(m.servings ?? 1), status: String(m.status ?? 'planned') })),
      routines: data.routines, reminders: data.reminders.map((r) => ({ id: r.id, title: r.title, dueAt: r.due_at, category: r.category, status: r.status })), suggestions: [],
    });
    const reordered = reorderTimelineItem(timeline.items, input.sourceId, input.direction);
    if (!reordered.ok) {
      if (reordered.reason === 'fixed_items_cannot_be_moved') throw new ApiError(409, 'fixed_items_cannot_be_moved', 'Confirmed appointments and fixed blocks are never moved automatically');
      throw new ApiError(409, 'cannot_reorder', reordered.reason ?? 'Could not reorder');
    }
    // Apply time swaps to matching planner blocks (flexible items only).
    const before = new Map(timeline.items.map((i) => [i.id, i]));
    for (const item of reordered.items) {
      if (item.kind !== 'time_block' && item.kind !== 'suggestion' && item.kind !== 'task') continue;
      const prev = before.get(item.id);
      if (!prev || prev.startAt === item.startAt) continue;
      const block = data.blocks.find((b) => String(b.id) === item.sourceId || (item.kind === 'suggestion' && String(b.title) === item.title && Number(b.start_at) === prev?.startAt));
      if (block && block.flexible) {
        await run(env, 'UPDATE planner_time_blocks SET start_at=?, end_at=?, updated_at=?, version=version+1 WHERE id=? AND user_id=?', item.startAt, item.endAt, Date.now(), block.id, userId);
      }
    }
    await publish(env, c.get('coupleId'), 'planner.updated', userId, { date: input.date });
    return c.json({ date: input.date, items: reordered.items });
  });

  /* ---------------------------------------------------------------- Availability & Find Time Together ------ */
  register(app, { method: 'get', path: '/life/availability/preferences', summary: 'Your shared availability preferences per activity type', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT * FROM availability_preferences WHERE couple_id=? AND user_id=? ORDER BY activity_type', c.get('coupleId'), c.get('userId'));
    return c.json({
      items: rows.map((r) => ({
        id: r.id, activityType: r.activity_type, durationMinutes: r.duration_minutes, preferredDays: parseJson<number[]>(r.preferred_days as string, []),
        preferredTimeOfDay: r.preferred_time_of_day, minimumNoticeMinutes: r.minimum_notice_minutes, shareAvailability: Boolean(r.share_availability),
        workingHours: parseJson(r.working_hours as string, {}), planningHours: parseJson(r.planning_hours as string, []), quietHours: parseJson(r.quiet_hours as string, []),
        timeZone: r.time_zone, updatedAt: r.updated_at,
      })),
      notice: 'Private calendar titles and descriptions are never used to find shared times. Only free/busy timing is computed. Sharing availability is optional and can be changed here.',
    });
  });

  register(app, { method: 'put', path: '/life/availability/preferences', summary: 'Set your shared availability preferences for an activity type', auth: 'couple', body: lifeAvailabilityPreferencesSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeAvailabilityPreferencesSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const activityType = input.activityType ?? 'any';
    const tz = input.timeZone ?? await timeZoneOf(env, userId);
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { throw new ApiError(400, 'validation_failed', 'Unknown time zone'); }
    const planner = await ensurePlannerPrefs(env, userId);
    const existing = await first<Record<string, unknown>>(env, 'SELECT * FROM availability_preferences WHERE user_id=? AND activity_type=?', userId, activityType);
    const now = Date.now(); const id = existing?.id ?? uid();
    await run(env, `INSERT INTO availability_preferences (id,couple_id,user_id,activity_type,duration_minutes,preferred_days,preferred_time_of_day,minimum_notice_minutes,share_availability,working_hours,planning_hours,quiet_hours,time_zone,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(user_id,activity_type) DO UPDATE SET duration_minutes=excluded.duration_minutes, preferred_days=excluded.preferred_days, preferred_time_of_day=excluded.preferred_time_of_day, minimum_notice_minutes=excluded.minimum_notice_minutes, share_availability=excluded.share_availability, working_hours=excluded.working_hours, planning_hours=excluded.planning_hours, quiet_hours=excluded.quiet_hours, time_zone=excluded.time_zone, updated_at=excluded.updated_at`,
      id, coupleId, userId, activityType, input.durationMinutes ?? Number(existing?.duration_minutes ?? 60),
      JSON.stringify(input.preferredDays ?? parseJson(existing?.preferred_days as string, [])),
      input.preferredTimeOfDay ?? String(existing?.preferred_time_of_day ?? 'any'),
      input.minimumNoticeMinutes ?? Number(existing?.minimum_notice_minutes ?? 30),
      (input.shareAvailability ?? Boolean(existing?.share_availability)) ? 1 : 0,
      JSON.stringify(input.workingHours ?? parseJson(existing?.working_hours as string ?? planner.working_hours, {})),
      JSON.stringify(input.planningHours ?? parseJson(existing?.planning_hours as string ?? planner.planning_hours, [])),
      JSON.stringify(input.quietHours ?? parseJson(existing?.quiet_hours as string ?? planner.quiet_hours, [])), tz, now);
    const row = await first<Record<string, unknown>>(env, 'SELECT * FROM availability_preferences WHERE user_id=? AND activity_type=?', userId, activityType);
    return c.json({ id: row?.id, activityType, shareAvailability: Boolean(row?.share_availability), updatedAt: row?.updated_at }, 200);
  });

  register(app, { method: 'post', path: '/life/availability/find-time', summary: 'Find mutually convenient times from authorized free/busy availability without revealing private appointment details', auth: 'couple', body: lifeFindTimeSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, lifeFindTimeSchema);
    const env = c.env; const userId = c.get('userId'); const partnerId = c.get('partnerId')!; const coupleId = c.get('coupleId');
    const activityType = input.activityType?.trim() || 'any';
    const [mine, theirs] = await Promise.all([availabilityConfig(env, coupleId, userId, activityType), availabilityConfig(env, coupleId, partnerId, activityType)]);
    const [myEvents, partnerEvents] = await Promise.all([
      visibleEventsForUser(env, coupleId, userId, partnerId, input.from, input.to),
      visibleEventsForUser(env, coupleId, partnerId, userId, input.from, input.to),
    ]);
    const myBusy: TimeInterval[] = myEvents.map((e) => ({ start: e.occurrenceStart ?? e.startAt, end: e.occurrenceEnd ?? e.endAt ?? (e.occurrenceStart ?? e.startAt) + 3_600_000 }));
    const theirBusy: TimeInterval[] = partnerEvents.map((e) => ({ start: e.occurrenceStart ?? e.startAt, end: e.occurrenceEnd ?? e.endAt ?? (e.occurrenceStart ?? e.startAt) + 3_600_000 }));
    const myFree = freeIntervalsForUser({ from: input.from, to: input.to, timeZone: mine.timeZone, busy: myBusy, workingHours: mine.workingHours, planningHours: mine.planningHours, quietHours: mine.quietHours });
    const partnerFree = freeIntervalsForUser({ from: input.from, to: input.to, timeZone: theirs.timeZone, busy: theirBusy, workingHours: theirs.workingHours, planningHours: theirs.planningHours, quietHours: theirs.quietHours });
    const result = findMutualTimes({
      from: input.from, to: input.to, durationMinutes: input.durationMinutes, now: Date.now(),
      minimumNoticeMinutes: input.minimumNoticeMinutes ?? Math.max(mine.minimumNoticeMinutes, theirs.minimumNoticeMinutes),
      timeOfDay: input.timeOfDay ?? mine.preferredTimeOfDay, myFree, partnerFree, preferredWeekdays: input.preferredWeekdays ?? (mine.preferredDays.length ? mine.preferredDays : undefined),
      maxSuggestions: input.maxSuggestions, requesterTimeZone: mine.timeZone, partnerTimeZone: theirs.timeZone, activityType,
    });
    const now = Date.now(); const id = uid();
    await run(env, `INSERT INTO scheduling_suggestions (id,couple_id,created_by,kind,target_user_id,activity_type,from_at,to_at,duration_minutes,slots,status,metadata,version,created_at,updated_at)
      VALUES (?,?,?,'shared_activity',?,?,?,?,?,?,'suggested',?,1,?,?)`,
      id, coupleId, userId, partnerId, activityType === 'any' ? null : activityType, input.from, input.to, input.durationMinutes, JSON.stringify(result.slots),
      JSON.stringify({ proposedStart: null, proposedBy: null, responses: {}, assumptions: result.assumptions }), now, now);
    if (result.slots.length) {
      await addActivity(env, { coupleId, recipientId: partnerId, actorId: userId, kind: 'availability_suggestion', title: 'A shared time suggestion is ready', route: '/future/find-time', sourceType: 'scheduling_suggestion', sourceId: id, notifyCategory: 'life_calendar', publishType: 'availability.suggestion.created' });
    }
    await publish(env, coupleId, 'availability.suggestion.created', userId, { suggestionId: id, slotCount: result.slots.length });
    return c.json({ suggestionId: id, activityType: activityType === 'any' ? null : activityType, ...result, status: 'suggested' }, 201);
  });

  register(app, { method: 'get', path: '/life/availability/suggestions', summary: 'Shared time suggestions for your couple', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ status: z.string().max(20).optional(), limit: z.coerce.number().int().min(1).max(50).default(20) }), c.req.query());
    const where = ['couple_id=?']; const args: unknown[] = [c.get('coupleId')];
    if (q.status) { where.push('status=?'); args.push(q.status); }
    const rows = await all<Record<string, unknown>>(c.env, `SELECT * FROM scheduling_suggestions WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ?`, ...args, q.limit);
    return c.json({ items: rows.map(suggestionDto) });
  });

  register(app, { method: 'get', path: '/life/availability/suggestions/:id', summary: 'One shared time suggestion with responses', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    return c.json(suggestionDto(await loadSuggestion(c.env, c.req.param('id')!, c.get('coupleId'))));
  });

  register(app, { method: 'post', path: '/life/availability/suggestions/:id/respond', summary: 'Propose a slot, accept, decline or counter a shared time suggestion. Both spouses must accept before confirmation.', auth: 'couple', body: lifeSuggestionRespondSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, lifeSuggestionRespondSchema);
    const env = c.env; const userId = c.get('userId'); const partnerId = c.get('partnerId')!; const coupleId = c.get('coupleId');
    const row = await loadSuggestion(env, c.req.param('id')!, coupleId);
    if (row.status === 'accepted' || row.status === 'cancelled' || row.status === 'declined' || row.status === 'expired') throw new ApiError(409, 'invalid_state', 'This suggestion is already closed');
    const slots = parseJson<Array<{ start: number; end: number }>>(row.slots, []);
    const meta = parseJson<Record<string, unknown>>(row.metadata, {});
    const responses = { ...(meta.responses as Record<string, string> | undefined) };
    const now = Date.now();
    const validSlot = input.slotStart !== undefined && slots.some((s) => s.start === input.slotStart);
    if (input.action === 'decline') {
      await run(env, "UPDATE scheduling_suggestions SET status='declined', responded_at=?, updated_at=?, version=version+1 WHERE id=?", now, now, row.id);
      await publish(env, coupleId, 'availability.suggestion.created', userId, { suggestionId: row.id, status: 'declined' });
      return c.json(suggestionDto((await loadSuggestion(env, row.id, coupleId))!));
    }
    if (input.action === 'counter' || input.action === 'propose') {
      if (!validSlot) throw new ApiError(400, 'validation_failed', 'Choose one of the suggested time slots');
      const nextMeta = { ...meta, proposedStart: input.slotStart, proposedBy: userId, responses: { [userId]: 'accepted' }, assumptions: meta.assumptions };
      await run(env, "UPDATE scheduling_suggestions SET status='suggested', metadata=?, responded_at=?, updated_at=?, version=version+1 WHERE id=?", JSON.stringify(nextMeta), now, now, row.id);
      await addActivity(env, { coupleId, recipientId: partnerId, actorId: userId, kind: 'availability_suggestion', title: input.action === 'counter' ? 'A different shared time was suggested' : 'A shared time was proposed', route: '/future/find-time', sourceType: 'scheduling_suggestion', sourceId: row.id, notifyCategory: 'life_calendar', publishType: 'availability.suggestion.created' });
      await publish(env, coupleId, 'availability.suggestion.created', userId, { suggestionId: row.id });
      return c.json(suggestionDto((await loadSuggestion(env, row.id, coupleId))!));
    }
    // accept
    if (!meta.proposedStart) {
      if (validSlot) {
        const nextMeta = { ...meta, proposedStart: input.slotStart, proposedBy: userId, responses: { ...responses, [userId]: 'accepted' } };
        await run(env, "UPDATE scheduling_suggestions SET metadata=?, responded_at=?, updated_at=?, version=version+1 WHERE id=?", JSON.stringify(nextMeta), now, now, row.id);
      } else {
        // Accepting before a slot is proposed: mark accepted preference and ask partner to pick a slot.
        const nextMeta = { ...meta, responses: { ...responses, [userId]: 'accepted' } };
        await run(env, "UPDATE scheduling_suggestions SET metadata=?, responded_at=?, updated_at=?, version=version+1 WHERE id=?", JSON.stringify(nextMeta), now, now, row.id);
      }
    } else {
      responses[userId] = 'accepted';
      const both = responses[partnerId] === 'accepted' && responses[userId] === 'accepted';
      const nextMeta = { ...meta, responses };
      await run(env, "UPDATE scheduling_suggestions SET status=?, metadata=?, responded_at=?, updated_at=?, version=version+1 WHERE id=?", both ? 'accepted' : 'suggested', JSON.stringify(nextMeta), now, now, row.id);
      if (both) {
        await addActivity(env, { coupleId, recipientId: partnerId === userId ? row.created_by : partnerId, actorId: userId, kind: 'availability_suggestion', title: 'Shared time accepted — confirm to add it to the calendar', route: '/future/find-time', sourceType: 'scheduling_suggestion', sourceId: row.id, notifyCategory: 'life_calendar', publishType: 'availability.suggestion.created' });
      }
    }
    await publish(env, coupleId, 'availability.suggestion.created', userId, { suggestionId: row.id });
    return c.json(suggestionDto((await loadSuggestion(env, row.id, coupleId))!));
  });

  register(app, { method: 'post', path: '/life/availability/suggestions/:id/confirm', summary: 'Explicitly confirm a mutually accepted time and add a shared activity to the couple calendar', auth: 'couple', body: lifeSuggestionRespondSchema.partial() }, requireUser, requireCouple(true), async (c) => {
    const env = c.env; const userId = c.get('userId'); const partnerId = c.get('partnerId')!; const coupleId = c.get('coupleId');
    const row = await loadSuggestion(env, c.req.param('id')!, coupleId);
    if (row.status !== 'accepted') throw new ApiError(409, 'acceptance_required', 'Both spouses need to accept a proposed time before it can be confirmed');
    const meta = parseJson<Record<string, unknown>>(row.metadata, {});
    const slot = (meta.proposedStart as number | null | undefined) ?? parseJson<Array<{ start: number; end: number }>>(row.slots, [])[0]?.start;
    if (!slot) throw new ApiError(400, 'validation_failed', 'No accepted time slot is available');
    const now = Date.now();
    const durationMs = row.duration_minutes * 60_000;
    const tz = await timeZoneOf(env, userId);
    const calendarId = await ensureDefaultCalendar(env, coupleId, userId, tz);
    const eventId = uid();
    const title = `Together time${row.activity_type ? ` · ${row.activity_type.replaceAll('_', ' ')}` : ''}`;
    await run(env, `INSERT INTO calendar_events (id,couple_id,calendar_id,owner_id,created_by,updated_by,title,description,starts_at,ends_at,all_day,time_zone,location,category,custom_category,color,visibility,related_task_id,related_trip_id,source,status,version,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,0,?,NULL,?,NULL,NULL,'shared',NULL,NULL,'noor','confirmed',1,?,?)`,
      eventId, coupleId, calendarId, userId, userId, userId, title, 'Confirmed together from a mutually accepted time suggestion.', slot, slot + durationMs, tz, 'date', now, now);
    await run(env, "INSERT INTO calendar_event_participants (id,event_id,couple_id,user_id,status,invited_by,responded_at,created_at,updated_at) VALUES (?,?,?,?,'accepted',?,?,?,?) ON CONFLICT(event_id,user_id) DO UPDATE SET status='accepted', responded_at=excluded.responded_at",
      uid(), eventId, coupleId, partnerId, userId, now, now, now);
    const nextMeta = { ...meta, confirmedEventId: eventId, confirmedBy: userId, confirmedAt: now };
    await run(env, 'UPDATE scheduling_suggestions SET metadata=?, updated_at=?, version=version+1 WHERE id=?', JSON.stringify(nextMeta), now, row.id);
    await publish(env, coupleId, 'calendar.event.created', userId, { eventId, shared: true });
    await addActivity(env, { coupleId, recipientId: partnerId, actorId: userId, kind: 'shared_activity_confirmed', title: 'A shared activity was added to your calendar', route: '/future/calendar', sourceType: 'calendar_event', sourceId: eventId, notifyCategory: 'life_calendar', publishType: 'calendar.event.created' });
    return c.json({ suggestionId: row.id, eventId, startsAt: slot, endsAt: slot + durationMs, title, status: 'accepted' }, 201);
  });

  /* ---------------------------------------------------------------- Morning Briefing & Evening Review ------ */
  register(app, { method: 'get', path: '/life/briefing/preferences', summary: 'Your morning briefing or evening review delivery preferences', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ kind: z.enum(['morning', 'evening']).default('morning') }), c.req.query());
    return c.json(await ensureBriefingPrefs(c.env, c.get('userId'), c.get('coupleId'), q.kind));
  });

  register(app, { method: 'put', path: '/life/briefing/preferences', summary: 'Configure briefing sections, time, time zone and optional neutral notification', auth: 'couple', body: lifeBriefingPreferencesSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeBriefingPreferencesSchema);
    const env = c.env; const userId = c.get('userId'); const kind = input.kind ?? 'morning';
    const current = await ensureBriefingPrefs(env, userId, c.get('coupleId'), kind);
    const tz = input.timeZone ?? current.timeZone;
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { throw new ApiError(400, 'validation_failed', 'Unknown time zone'); }
    await run(env, 'UPDATE briefing_preferences SET enabled=?, delivery_time=?, time_zone=?, sections=?, include_reflection=?, notify=?, updated_at=? WHERE user_id=? AND kind=?',
      input.enabled === undefined ? (current.enabled ? 1 : 0) : input.enabled ? 1 : 0, input.deliveryTime ?? current.deliveryTime, tz,
      JSON.stringify(input.sections ?? current.sections), input.includeReflection === undefined ? (current.includeReflection ? 1 : 0) : input.includeReflection ? 1 : 0,
      input.notify === undefined ? (current.notify ? 1 : 0) : input.notify ? 1 : 0, Date.now(), userId, kind);
    return c.json(await ensureBriefingPrefs(env, userId, c.get('coupleId'), kind));
  });

  register(app, { method: 'get', path: '/life/briefing/morning', summary: 'Deterministic personalized Morning Briefing built from authorized data, with privacy-safe notification text', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const prefsRow = await ensureBriefingPrefs(env, userId, coupleId, 'morning');
    const prefs = { ...defaultBriefingPreferences, ...prefsRow };
    const tz = prefs.timeZone || await timeZoneOf(env, userId);
    const now = Date.now();
    const { date } = await todayFor(env, userId, now);
    const today = localDateString(now, tz);
    const day = dayRangeUtc(today, tz);
    const [events, reminders, meals, goals, tasksDeadlines] = await Promise.all([
      visibleEventsForUser(env, coupleId, userId, partnerId, day.from, day.to),
      all<{ id: string; title: string; due_at: number; category: string }>(env, "SELECT id,title,due_at,category FROM life_reminders WHERE owner_id=? AND couple_id=? AND status='active' AND due_at>=? AND due_at<? ORDER BY due_at LIMIT 20", userId, coupleId, day.from, day.to),
      all<Record<string, unknown>>(env, "SELECT id,meal,title,servings,visibility,created_by FROM meal_plan_entries WHERE couple_id=? AND day=? AND (visibility='shared' OR created_by=?) ORDER BY CASE meal WHEN 'breakfast' THEN 0 WHEN 'lunch' THEN 1 ELSE 2 END LIMIT 5", coupleId, today, userId),
      all<{ id: string; title: string; progress: number; target_date: string | null }>(env, "SELECT id,title,progress,target_date FROM shared_goals WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status='active' ORDER BY updated_at DESC LIMIT 5", coupleId),
      all<Record<string, unknown>>(env, "SELECT id,title,due_date,visibility FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND status NOT IN ('done','cancelled') AND due_date IS NOT NULL AND due_date<=? AND ((visibility='shared' AND scope='shared') OR created_by=? OR assignee_id=?) ORDER BY due_date LIMIT 20", coupleId, addDaysIso(today, 3), userId, userId),
    ]);
    const householdTasks = await all<Record<string, unknown>>(env, "SELECT id,title,assignee_id,due_date FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND status NOT IN ('done','cancelled') AND (scope='shared' AND visibility='shared' OR assignee_id=?) AND (due_date=? OR due_date<?) ORDER BY COALESCE(due_date,'9999-12-31') LIMIT 10", coupleId, userId, today, today);
    const visibleMeal = meals.find((m) => m.visibility === 'shared' || m.created_by === userId);
    const morning = buildMorningBriefing({
      userId, now, timeZone: tz, preferences: prefs,
      schedule: events.filter((e) => !e.masked && (e.visibility === 'shared' || e.ownerId === userId)).slice(0, 20).map((e) => ({ id: e.id, title: e.title, masked: false, startAt: e.occurrenceStart ?? e.startAt, endAt: e.occurrenceEnd ?? e.endAt, allDay: e.allDay, category: e.category, visibility: e.visibility })),
      reminders: reminders.map((r) => ({ id: r.id, title: r.title, dueAt: r.due_at, category: r.category })),
      householdTasks: householdTasks.map((t) => ({ id: String(t.id), title: String(t.title), assignedTo: (t.assignee_id as string | null) ?? null, dueDate: (t.due_date as string | null) ?? null })),
      meal: visibleMeal ? { meal: String(visibleMeal.meal), title: String(visibleMeal.title), servings: Number(visibleMeal.servings ?? 1) } : null,
      sharedActivities: events.filter((e) => !e.masked && e.visibility === 'shared' && ['date', 'family', 'travel', 'anniversary'].includes(String(e.category))).slice(0, 10).map((e) => ({ id: e.id, title: e.title ?? 'Shared event', startAt: e.occurrenceStart ?? e.startAt, source: 'calendar' })),
      deadlines: tasksDeadlines.map((t) => ({ id: String(t.id), title: String(t.title), dueAt: zonedTimeToUtc(...(String(t.due_date).split('-').map(Number) as [number, number, number]), 23, 59, tz), source: 'task' })),
      goals: goals.map((g) => ({ id: g.id, title: g.title, progress: g.progress, targetDate: g.target_date })),
    });
    const historyId = uid();
    await run(env, `INSERT INTO briefing_history (id,couple_id,user_id,kind,local_date,generated_at,briefing) VALUES (?,?,?,'morning',?,?,?)
      ON CONFLICT(user_id,kind,local_date) DO UPDATE SET generated_at=excluded.generated_at, briefing=excluded.briefing`, historyId, coupleId, userId, today, now, JSON.stringify(morning));
    return c.json({ ...morning, date: today, preferences: prefsRow, notificationPreview: { title: morning.notification.title, body: morning.notification.body, privacySafe: true, note: 'Only neutral counts are shown. In-app content includes only records you are authorized to see.' } });
  });

  register(app, { method: 'get', path: '/life/briefing/evening', summary: 'Peaceful Evening Review with completed items, unfinished tasks (no scores), tomorrow preview and optional reflection', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }), c.req.query());
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const prefs = await ensureBriefingPrefs(env, userId, coupleId, 'evening');
    const { date: today } = await todayFor(env, userId);
    const date = q.date ?? today;
    const tz = prefs.timeZone || await timeZoneOf(env, userId);
    const day = dayRangeUtc(date, tz); const next = addDaysIso(date, 1); const nextDay = dayRangeUtc(next, tz);
    const [completed, unfinished, tomorrowEvents, tomorrowTasks, householdNeeds, shopping, tomorrowReminders] = await Promise.all([
      all<Record<string, unknown>>(env, "SELECT id,title,category,completed_at FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND status='done' AND completed_at>=? AND completed_at<? AND ((visibility='shared' AND scope='shared') OR created_by=? OR assignee_id=?) ORDER BY completed_at", coupleId, day.from, day.to, userId, userId),
      all<Record<string, unknown>>(env, "SELECT id,title,due_date,category,visibility FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND status NOT IN ('done','cancelled') AND ((visibility='shared' AND scope='shared') OR created_by=? OR assignee_id=?) AND (due_date<=? OR due_at<?) ORDER BY COALESCE(due_date,'9999-12-31') LIMIT 30", coupleId, userId, userId, date, day.to),
      visibleEventsForUser(env, coupleId, userId, partnerId, nextDay.from, nextDay.to),
      all<Record<string, unknown>>(env, "SELECT id,title,due_date FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND status NOT IN ('done','cancelled') AND due_date=? AND ((visibility='shared' AND scope='shared') OR created_by=? OR assignee_id=?) ORDER BY priority DESC LIMIT 20", coupleId, next, userId, userId),
      all<Record<string, unknown>>(env, "SELECT id,name AS title,category FROM pantry_items WHERE couple_id=? AND deleted_at IS NULL AND minimum_quantity IS NOT NULL AND quantity IS NOT NULL AND quantity<=minimum_quantity ORDER BY name LIMIT 10", coupleId),
      all<Record<string, unknown>>(env, "SELECT i.name FROM shopping_list_items i JOIN shopping_lists l ON l.id=i.list_id WHERE i.couple_id=? AND l.status='active' AND (l.kind='shared' OR l.owner_id=?) AND i.checked=0 AND i.deleted_at IS NULL ORDER BY i.position LIMIT 10", coupleId, userId),
      all<{ id: string; title: string; due_at: number }>(env, "SELECT id,title,due_at FROM life_reminders WHERE owner_id=? AND couple_id=? AND status='active' AND due_at>=? AND due_at<? LIMIT 10", userId, coupleId, nextDay.from, nextDay.to),
    ]);
    const review = buildEveningReview({
      date, timeZone: tz, now: Date.now(),
      completed: completed.map((t) => ({ id: String(t.id), title: String(t.title), kind: 'task', completedAt: Number(t.completed_at) })),
      unfinished: unfinished.map((t) => ({ id: String(t.id), title: String(t.title), kind: 'task', dueDate: (t.due_date as string | null) ?? null, sourceId: String(t.id) })),
      tomorrow: [
        ...tomorrowEvents.filter((e) => !e.masked && (e.visibility === 'shared' || e.ownerId === userId)).map((e) => ({ id: e.id, title: e.title ?? 'Event', startAt: e.occurrenceStart ?? e.startAt, kind: 'event', fixed: true })),
        ...tomorrowTasks.map((t) => ({ id: String(t.id), title: String(t.title), startAt: null, kind: 'task', fixed: false })),
        ...tomorrowReminders.map((r) => ({ id: r.id, title: r.title, startAt: r.due_at, kind: 'reminder', fixed: false })),
      ],
      householdNeeds: [
        ...householdNeeds.map((p) => ({ id: String(p.id), title: String(p.title), category: (p.category as string | null) ?? null })),
        ...shopping.map((s) => ({ id: `shop:${String(s.name)}`, title: String(s.name), category: 'shopping' })),
      ],
      prepChecklist: [
        { id: 'prep-calendar', title: 'Look at tomorrow’s authorized events', done: false },
        { id: 'prep-essentials', title: 'Set out anything you need for the morning', done: false },
        { id: 'prep-household', title: 'Check one small household need if you have energy', done: false },
      ],
    });
    await run(env, `INSERT INTO evening_review_history (id,couple_id,user_id,local_date,review,created_at) VALUES (?,?,?,?,?,?)
      ON CONFLICT(user_id,local_date) DO UPDATE SET review=excluded.review, created_at=excluded.created_at`, uid(), coupleId, userId, date, JSON.stringify(review), Date.now());
    return c.json({ ...review, notificationSafe: true, privacy: 'Only records you are authorized to see are included. No productivity scores or comparisons are created.' });
  });

  register(app, { method: 'post', path: '/life/briefing/evening/reflect', summary: 'Save an optional private reflection from the Evening Review', auth: 'couple', body: lifeEveningReflectSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeEveningReflectSchema);
    const now = Date.now();
    await run(c.env, `INSERT INTO evening_review_history (id,couple_id,user_id,local_date,review,reflected_on,created_at) VALUES (?,?,?,?,'{}',?,?)
      ON CONFLICT(user_id,local_date) DO UPDATE SET reflected_on=excluded.reflected_on`, uid(), c.get('coupleId'), c.get('userId'), input.date, input.reflection, now);
    return c.json({ date: input.date, saved: true, visibility: 'private' });
  });

  register(app, { method: 'post', path: '/life/briefing/evening/reschedule', summary: 'Gently move an unfinished task to another day or time', auth: 'couple', body: lifeEveningRescheduleSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeEveningRescheduleSchema);
    const env = c.env; const userId = c.get('userId'); const partnerId = c.get('partnerId');
    const row = await first<Record<string, unknown>>(env, 'SELECT * FROM shared_tasks WHERE id=? AND couple_id=? AND deleted_at IS NULL', input.taskId, c.get('coupleId'));
    if (!row) throw notFound();
    if (!((row.visibility === 'shared' && row.scope === 'shared') || row.created_by === userId || row.assignee_id === userId)) throw notFound();
    const { date: today } = await todayFor(env, userId);
    const toDate = input.toDate ?? addDaysIso(today, 1);
    await run(env, 'UPDATE shared_tasks SET due_date=?, due_at=?, updated_by=?, updated_at=?, version=version+1 WHERE id=?', toDate, input.toStartAt ?? null, userId, Date.now(), input.taskId);
    if (row.visibility !== 'private') await publish(env, c.get('coupleId'), 'task.updated', userId, { taskId: input.taskId });
    void partnerId;
    return c.json({ taskId: input.taskId, dueDate: toDate, dueAt: input.toStartAt ?? null });
  });

  /* ---------------------------------------------------------------- Quick Capture ------ */
  register(app, { method: 'get', path: '/life/quick-capture/examples', summary: 'Examples of documented deterministic local quick-capture commands', auth: 'user' }, requireUser, async (c) => c.json({ examples: quickCaptureExamples, privacy: 'Commands are parsed locally with deterministic patterns. They are never sent to external AI providers.' }));

  register(app, { method: 'post', path: '/life/quick-capture/parse', summary: 'Parse a local quick-capture command deterministically and show the interpreted action before saving', auth: 'couple', body: lifeQuickCaptureParseSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeQuickCaptureParseSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const tz = await timeZoneOf(env, userId);
    const finance = await ensureFinancePrefs(env, userId);
    const recent = await all<{ parsed_kind: string }>(env, 'SELECT parsed_kind FROM quick_capture_entries WHERE user_id=? ORDER BY created_at DESC LIMIT 5', userId);
    const allowedKinds = new Set(quickCaptureKinds());
    const parsed = parseQuickCapture(input.text, { now: Date.now(), timeZone: tz, defaultCurrency: finance.displayCurrency, recentKinds: recent.map((r) => r.parsed_kind).filter((k) => allowedKinds.has(k as never)) as never });
    const entryId = uid();
    await run(env, 'INSERT INTO quick_capture_entries (id,couple_id,user_id,source_text,parsed_kind,parsed_result,status,created_at) VALUES (?,?,?,?,?,?,?,?)', entryId, coupleId, userId, input.text, parsed.kind, JSON.stringify(parsed), 'parsed', Date.now());
    return c.json({ entryId, parsed, requiresConfirmation: parsed.requiresConfirmation });
  });

  register(app, { method: 'post', path: '/life/quick-capture/execute', summary: 'Execute a parsed local command. Ambiguous commands require explicit confirmation; nothing is sent to external AI.', auth: 'couple', body: lifeQuickCaptureExecuteSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeQuickCaptureExecuteSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const tz = await timeZoneOf(env, userId); const now = Date.now();
    let entry = input.entryId ? await first<Record<string, unknown>>(env, 'SELECT * FROM quick_capture_entries WHERE id=? AND user_id=? AND couple_id=?', input.entryId, userId, coupleId) : null;
    let parsed: ReturnType<typeof parseQuickCapture>;
    if (input.text) {
      const finance = await ensureFinancePrefs(env, userId);
      parsed = parseQuickCapture(input.text, { now, timeZone: tz, defaultCurrency: finance.displayCurrency });
      const entryId = uid();
      await run(env, 'INSERT INTO quick_capture_entries (id,couple_id,user_id,source_text,parsed_kind,parsed_result,status,created_at) VALUES (?,?,?,?,?,?,?,?)', entryId, coupleId, userId, input.text, parsed.kind, JSON.stringify(parsed), 'parsed', now);
      entry = await first<Record<string, unknown>>(env, 'SELECT * FROM quick_capture_entries WHERE id=?', entryId);
    } else if (entry) {
      parsed = parseJson<ReturnType<typeof parseQuickCapture>>(String(entry.parsed_result), null as never);
    } else throw notFound();
    if (!parsed) throw new ApiError(400, 'invalid_entry', 'Quick capture entry could not be read');
    if (entry?.status === 'executed') return c.json({ entryId: entry.id, duplicate: true, entityType: entry.executed_entity_type, entityId: entry.executed_entity_id, parsed });
    const kind = input.overrideKind ?? parsed.kind;
    const ambiguous = parsed.ambiguous || kind !== parsed.kind;
    if ((parsed.requiresConfirmation || ambiguous) && !input.confirmed) {
      throw new ApiError(409, 'confirmation_required', 'Please review and confirm the interpreted action before saving', [{ path: 'confirmed', message: parsed.interpretation }]);
    }
    const fields = { ...parsed.fields, ...(input.overrideFields ?? {}) } as Record<string, unknown>;
    let entityType: string = kind; let entityId = ''; let result: Record<string, unknown> = {};
    const id = uid();
    switch (kind) {
      case 'shopping_items': {
        const list = await ensureDefaultShoppingList(env, coupleId, tz);
        const items = (parsed.items ?? []).map((item) => ({ ...item, ...(Array.isArray(fields.items) ? fields.items as Array<Record<string, unknown>> : []) }));
        const created: Array<Record<string, unknown>> = [];
        const skipped: string[] = [];
        for (const item of items) {
          const name = String(item.name ?? '').trim(); if (!name) continue;
          const normalized = name.toLowerCase();
          const dup = await first<{ id: string; name: string }>(env, 'SELECT id,name FROM shopping_list_items WHERE list_id=? AND couple_id=? AND normalized_name=? AND checked=0 AND deleted_at IS NULL', list.id, coupleId, normalized);
          if (dup) { skipped.push(dup.name); continue; }
          const maxPos = await first<{ p: number | null }>(env, 'SELECT MAX(position) AS p FROM shopping_list_items WHERE list_id=?', list.id);
          const itemId = uid();
          await run(env, `INSERT INTO shopping_list_items (id,list_id,couple_id,name,normalized_name,category,quantity,unit,position,source,created_by,updated_by,created_at,updated_at,version)
            VALUES (?,?,?,?,?,?,?,?,?,'manual',?,?,?,?,1)`,
            itemId, list.id, coupleId, name, normalized, String(item.category ?? classifyProduct(name)), item.quantity ?? null, item.unit ? String(item.unit) : null, (maxPos?.p ?? -1) + 1, userId, userId, now, now);
          created.push({ id: itemId, name, category: item.category ?? classifyProduct(name), quantity: item.quantity ?? null, unit: item.unit ?? null });
          await publish(env, coupleId, 'shopping.item.added', userId, { itemId, listId: list.id });
        }
        entityId = String(created[0]?.id ?? ''); result = { listId: list.id, listName: list.name, items: created, skippedDuplicates: skipped };
        break;
      }
      case 'reminder': {
        const dueAt = Number(fields.dueAt ?? parsed.when?.at ?? now);
        if (!Number.isFinite(dueAt)) throw new ApiError(400, 'validation_failed', 'Reminder needs a date and time');
        const allowed = ['calendar', 'task', 'household', 'shopping', 'meal', 'bill', 'savings', 'maintenance', 'document', 'travel', 'date', 'family', 'review'];
        const category = allowed.includes(String(fields.category ?? '')) ? String(fields.category) : 'task';
        await run(env, `INSERT INTO life_reminders (id,couple_id,owner_id,created_by,title,body,category,source_type,source_id,kind,due_at,time_zone,status,next_trigger_at,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,'quick_capture',?,'one_time',?,?,'active',?,?,?)`,
          id, coupleId, userId, userId, String(fields.title ?? parsed.title).slice(0, 160), null, category, entry?.id ?? null, dueAt, tz, dueAt, now, now);
        entityType = 'reminder'; entityId = id; result = { reminderId: id, dueAt, timeZone: tz, category };
        await publish(env, coupleId, 'life.reminder.updated', userId, { reminderId: id });
        break;
      }
      case 'calendar_event': {
        const startAt = Number(fields.startAt ?? parsed.when?.at);
        if (!Number.isFinite(startAt)) throw new ApiError(400, 'validation_failed', 'Event needs a start time');
        const endAt = Number(fields.endAt ?? startAt + Number(fields.durationMinutes ?? 60) * 60_000);
        const visibility = fields.visibility === 'shared' ? 'shared' : 'private';
        const invitePartner = Boolean(fields.invitePartner) && Boolean(partnerId) && visibility === 'shared';
        const calendarId = await ensureDefaultCalendar(env, coupleId, userId, tz);
        const category = String(fields.category ?? 'shared');
        await run(env, `INSERT INTO calendar_events (id,couple_id,calendar_id,owner_id,created_by,updated_by,title,description,starts_at,ends_at,all_day,time_zone,location,category,custom_category,color,visibility,source,status,version,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,0,?,NULL,?,NULL,NULL,?,'noor','confirmed',1,?,?)`,
          id, coupleId, calendarId, userId, userId, userId, String(fields.title ?? parsed.title).slice(0, 160), 'Created with Quick Capture.', startAt, endAt, tz, category, visibility, now, now);
        if (invitePartner) {
          await run(env, "INSERT INTO calendar_event_participants (id,event_id,couple_id,user_id,status,invited_by,created_at,updated_at) VALUES (?,?,?,?,'invited',?,?,?)", uid(), id, coupleId, partnerId, userId, now, now);
          await addActivity(env, { coupleId, recipientId: partnerId, actorId: userId, kind: 'calendar_invitation', title: `Calendar invitation: ${String(fields.title ?? parsed.title).slice(0, 100)}`, route: '/future/calendar', sourceType: 'calendar_event', sourceId: id, notifyCategory: 'life_calendar', publishType: 'calendar.invitation' });
        }
        if (visibility === 'shared' || invitePartner) await publish(env, coupleId, 'calendar.event.created', userId, { eventId: id, shared: visibility === 'shared' });
        entityType = 'calendar_event'; entityId = id; result = { eventId: id, title: String(fields.title ?? parsed.title), startAt, endAt, visibility, category };
        break;
      }
      case 'expense': {
        const amountMinor = Number(fields.amountMinor ?? 0);
        if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new ApiError(400, 'validation_failed', 'Enter a positive amount');
        const currency = String(fields.currency ?? 'USD');
        if (!isSupportedCurrency(currency)) throw new ApiError(400, 'validation_failed', 'Unsupported currency');
        const occurredOn = String(fields.occurredOn ?? localDateString(now, tz));
        await run(env, `INSERT INTO financial_transactions (id,couple_id,owner_id,created_by,kind,amount_minor,currency,occurred_on,category,description,visibility,created_at,updated_at,version)
          VALUES (?,?,?,?,'expense',?,?,?,?,?,'private',?,?,1)`,
          id, coupleId, userId, userId, amountMinor, currency, occurredOn, String(fields.category ?? 'other'), String(fields.description ?? parsed.title).slice(0, 300), now, now);
        entityType = 'financial_transaction'; entityId = id; result = { transactionId: id, amountMinor, currency, occurredOn, category: String(fields.category ?? 'other'), visibility: 'private' };
        break;
      }
      case 'task': {
        const dueDate = fields.dueDate ? String(fields.dueDate) : null; const dueAt = fields.dueAt ? Number(fields.dueAt) : null;
        await run(env, `INSERT INTO shared_tasks (id,couple_id,title,description,notes,created_at,updated_at,category,priority,scope,visibility,created_by,updated_by,status,due_date,due_at,position,version)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'open',?,?,0,1)`,
          id, coupleId, String(fields.title ?? parsed.title).slice(0, 160), 'Created with Quick Capture.', null, now, now,
          String(fields.category ?? 'general').slice(0, 40), ['low', 'normal', 'high'].includes(String(fields.priority)) ? String(fields.priority) : 'normal',
          'shared', 'shared', userId, userId, dueDate, dueAt);
        entityType = 'task'; entityId = id; result = { taskId: id, title: String(fields.title ?? parsed.title), dueDate, dueAt };
        await publish(env, coupleId, 'task.created', userId, { taskId: id });
        await emitLifeEvent(env, { type: 'task.created', coupleId, aggregateType: 'task', aggregateId: id, actorId: userId, ownerId: userId, scope: 'shared', visibility: 'shared', payload: { taskId: id, title: String(fields.title ?? parsed.title), category: String(fields.category ?? 'general'), priority: String(fields.priority ?? 'normal'), scope: 'shared', createdBy: userId } });
        break;
      }
      case 'note': {
        const title = String(fields.title ?? parsed.title).slice(0, 160);
        await run(env, 'INSERT INTO quick_notes (id,couple_id,owner_id,title,body,visibility,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)',
          id, coupleId, userId, title, String(fields.body ?? parsed.title).slice(0, 5000), fields.visibility === 'shared' ? 'shared' : 'private', now, now);
        entityType = 'note'; entityId = id; result = { noteId: id, title, visibility: fields.visibility === 'shared' ? 'shared' : 'private' };
        break;
      }
      case 'meal_plan': {
        const day = String(fields.day ?? localDateString(now, tz)); const meal = String(fields.meal ?? 'dinner');
        if (!['breakfast', 'lunch', 'dinner', 'snack', 'suhoor', 'iftar', 'custom'].includes(meal)) throw new ApiError(400, 'validation_failed', 'Unknown meal slot');
        await run(env, `INSERT INTO meal_plan_entries (id,couple_id,day,meal,custom_meal,title,notes,servings,assigned_to,guest_count,created_by,created_at,updated_at,prep_tasks,status,visibility,version)
          VALUES (?,?,?,?,NULL,?,NULL,2,NULL,0,?,?,?,'[]','planned','shared',1)`,
          id, coupleId, day, meal, String(fields.title ?? parsed.title).slice(0, 160), userId, now, now);
        entityType = 'meal_plan_entry'; entityId = id; result = { mealEntryId: id, day, meal, title: String(fields.title ?? parsed.title) };
        await publish(env, coupleId, 'meal.plan.updated', userId, { mealId: id, day });
        await emitLifeEvent(env, { type: 'meal.plan.updated', coupleId, aggregateType: 'meal_plan_entry', aggregateId: id, actorId: userId, ownerId: userId, scope: 'shared', visibility: 'shared', payload: { mealEntryId: id, day, meal, title: String(fields.title ?? parsed.title), recipeId: null, servings: 2, visibility: 'shared', ingredientCount: 0 } });
        break;
      }
      case 'goal': {
        const targetDate = fields.targetDate ? String(fields.targetDate) : null;
        await run(env, `INSERT INTO shared_goals (id,couple_id,title,kind,status,scope,visibility,horizon,category,target_date,created_by,created_at,updated_at,version)
          VALUES (?,?,?,'life_goal','active','shared','shared',?,?,?,?,?,?,1)`,
          id, coupleId, String(fields.title ?? parsed.title).slice(0, 160), ['short_term', 'medium_term', 'long_term'].includes(String(fields.horizon)) ? String(fields.horizon) : 'medium_term', String(fields.category ?? 'general'), targetDate, userId, now, now);
        entityType = 'goal'; entityId = id; result = { goalId: id, title: String(fields.title ?? parsed.title), targetDate };
        await publish(env, coupleId, 'life.goal.updated', userId, { goalId: id });
        break;
      }
      case 'savings_goal': {
        const targetMinor = Number(fields.targetMinor ?? 0); const currency = String(fields.currency ?? 'USD');
        if (!Number.isSafeInteger(targetMinor) || targetMinor <= 0) throw new ApiError(400, 'validation_failed', 'Savings goal needs a positive target');
        if (!isSupportedCurrency(currency)) throw new ApiError(400, 'validation_failed', 'Unsupported currency');
        const goalId = uid();
        await run(env, `INSERT INTO shared_goals (id,couple_id,title,kind,status,scope,visibility,horizon,category,created_by,created_at,updated_at,version)
          VALUES (?,?,?,'savings','active','shared','shared','medium_term','savings',?,?,?,1)`, goalId, coupleId, String(fields.name ?? parsed.title).slice(0, 160), userId, now, now);
        const sgId = uid();
        await run(env, `INSERT INTO savings_goals (id,couple_id,goal_id,currency,target_minor,saved_minor,created_at,updated_at,name,illustration_key,visibility,owner_id,status,created_by,version)
          VALUES (?,?,?,?,?,0,?,?,?,'savings','shared',?,'active',?,1)`,
          sgId, coupleId, goalId, currency, targetMinor, now, now, String(fields.name ?? parsed.title).slice(0, 120), userId, userId);
        await run(env, 'UPDATE shared_goals SET related_savings_goal_id=? WHERE id=?', sgId, goalId);
        entityType = 'savings_goal'; entityId = sgId; result = { savingsGoalId: sgId, goalId, name: String(fields.name ?? parsed.title), targetMinor, currency };
        await publish(env, coupleId, 'savings.goal.updated', userId, { goalId: sgId });
        break;
      }
      case 'project_item': {
        const projectName = String(fields.projectName ?? '').trim();
        const project = await first<{ id: string; title: string }>(env, "SELECT id,title FROM life_projects WHERE couple_id=? AND deleted_at IS NULL AND lower(title)=lower(?) AND (visibility='shared' OR owner_id=?) LIMIT 1", coupleId, projectName, userId);
        if (!project) throw new ApiError(404, 'project_not_found', `No authorized project named “${projectName}” was found. Create the project first or check the name.`);
        const title = String(fields.taskTitle ?? fields.title ?? parsed.title).slice(0, 200);
        const pos = await first<{ p: number | null }>(env, 'SELECT MAX(position) AS p FROM project_tasks WHERE project_id=?', project.id);
        await run(env, `INSERT INTO project_tasks (id,project_id,couple_id,title,category,status,priority,position,created_at,updated_at,version)
          VALUES (?,?,?,?, 'general','todo','normal',?,?,?,1)`, id, project.id, coupleId, title, (pos?.p ?? -1) + 1, now, now);
        await run(env, 'INSERT INTO project_history (id,project_id,couple_id,actor_id,event_type,summary,created_at) VALUES (?,?,?,?,?,?,?)', uid(), project.id, coupleId, userId, 'task.created', `Quick Capture added task: ${title.slice(0, 100)}`, now);
        await publish(env, coupleId, 'project.updated', userId, { projectId: project.id });
        entityType = 'project_task'; entityId = id; result = { taskId: id, projectId: project.id, projectTitle: project.title, title };
        break;
      }
      default: throw new ApiError(400, 'unsupported_kind', 'Unsupported capture type');
    }
    if (entry) {
      await run(env, "UPDATE quick_capture_entries SET status='executed', parsed_kind=?, executed_entity_type=?, executed_entity_id=?, executed_at=? WHERE id=?", kind, entityType, entityId, now, entry.id);
    }
    return c.json({ entryId: entry?.id ?? null, entityType, entityId, parsed, result, saved: true }, 201);
  });

  register(app, { method: 'get', path: '/life/quick-capture/notes', summary: 'Quick notes you or your spouse explicitly shared', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, "SELECT * FROM quick_notes WHERE couple_id=? AND deleted_at IS NULL AND (owner_id=? OR visibility='shared') ORDER BY created_at DESC LIMIT 100", c.get('coupleId'), c.get('userId'));
    return c.json({ items: rows.map((r) => ({ id: r.id, title: r.title, body: r.body, visibility: r.visibility, mine: r.owner_id === c.get('userId'), createdAt: r.created_at, updatedAt: r.updated_at })) });
  });

  register(app, { method: 'get', path: '/life/quick-capture/history', summary: 'Your recent quick capture entries', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT id,source_text,parsed_kind,status,executed_entity_type,executed_entity_id,created_at,executed_at FROM quick_capture_entries WHERE user_id=? AND couple_id=? ORDER BY created_at DESC LIMIT 30', c.get('userId'), c.get('coupleId'));
    return c.json({ items: rows });
  });
}

/* ---------------------------------------------------------------- Helpers shared by routes ------ */

async function ensureBriefingPrefs(env: Env, userId: string, coupleId: string | null, kind: 'morning' | 'evening') {
  const existing = await first<Record<string, unknown>>(env, 'SELECT * FROM briefing_preferences WHERE user_id=? AND kind=?', userId, kind);
  if (existing) return briefingPrefsDto(existing);
  const tz = await timeZoneOf(env, userId); const now = Date.now();
  if (coupleId) {
    await run(env, `INSERT OR IGNORE INTO briefing_preferences (id,couple_id,user_id,kind,enabled,delivery_time,time_zone,sections,include_reflection,notify,updated_at)
      VALUES (?,?,?,?,1,?,?,'["schedule","reminders","household","meal","sharedActivities","deadlines","goals","reflection"]',1,0,?)`, uid(), coupleId, userId, kind, kind === 'morning' ? '07:30' : '21:00', tz, now);
  }
  const row = await first<Record<string, unknown>>(env, 'SELECT * FROM briefing_preferences WHERE user_id=? AND kind=?', userId, kind);
  return row ? briefingPrefsDto(row) : { ...defaultBriefingPreferences, timeZone: tz, deliveryTime: kind === 'morning' ? '07:30' : '21:00' };
}

function briefingPrefsDto(row: Record<string, unknown>) {
  return {
    kind: String(row.kind ?? 'morning'), enabled: Boolean(row.enabled), deliveryTime: String(row.delivery_time ?? '07:30'),
    timeZone: String(row.time_zone ?? 'UTC'), sections: parseJson<string[]>(row.sections as string, [...defaultBriefingPreferences.sections]) as BriefingSectionKey[],
    includeReflection: Boolean(row.include_reflection), notify: Boolean(row.notify), updatedAt: Number(row.updated_at ?? 0),
  };
}

function suggestionDto(row: Record<string, unknown>) {
  const meta = parseJson<Record<string, unknown>>(row.metadata as string, {});
  return {
    id: row.id, kind: row.kind, createdBy: row.created_by, targetUserId: row.target_user_id, activityType: row.activity_type,
    fromAt: row.from_at, toAt: row.to_at, durationMinutes: row.duration_minutes,
    slots: parseJson<unknown[]>(row.slots as string, []), status: row.status, acceptedBy: row.accepted_by,
    proposedStart: meta.proposedStart ?? null, proposedBy: meta.proposedBy ?? null, responses: meta.responses ?? {},
    confirmedEventId: meta.confirmedEventId ?? null, assumptions: meta.assumptions ?? [], metadata: meta,
    version: row.version, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

interface SuggestionRow {
  [key: string]: unknown;
  id: string; couple_id: string; created_by: string | null; kind: string; target_user_id: string | null; activity_type: string | null;
  from_at: number | null; to_at: number | null; duration_minutes: number; slots: string; status: string; accepted_by: string | null;
  responded_at: number | null; metadata: string; version: number; created_at: number; updated_at: number;
}

async function loadSuggestion(env: Env, id: string, coupleId: string): Promise<SuggestionRow> {
  const row = await first<SuggestionRow>(env, 'SELECT * FROM scheduling_suggestions WHERE id=? AND couple_id=?', id, coupleId);
  if (!row) throw notFound();
  return row;
}

interface AvailabilityConfig {
  timeZone: string; workingHours: Record<string, unknown>; planningHours: Array<{ start: string; end: string }>; quietHours: Array<{ start: string; end: string }>;
  preferredTimeOfDay: 'any' | 'morning' | 'afternoon' | 'evening' | 'night'; preferredDays: number[]; minimumNoticeMinutes: number; shareAvailability: boolean;
}

async function availabilityConfig(env: Env, coupleId: string, userId: string, activityType: string): Promise<AvailabilityConfig> {
  const pref = await first<Record<string, unknown>>(env, "SELECT * FROM availability_preferences WHERE couple_id=? AND user_id=? AND (activity_type=? OR activity_type='any') ORDER BY CASE WHEN activity_type=? THEN 0 ELSE 1 END LIMIT 1", coupleId, userId, activityType, activityType);
  const planner = await ensurePlannerPrefs(env, userId);
  return {
    timeZone: String(pref?.time_zone ?? planner.time_zone ?? 'UTC'),
    workingHours: parseJson(pref?.working_hours as string ?? planner.working_hours, {}),
    planningHours: parseJson(pref?.planning_hours as string ?? planner.planning_hours, [{ start: '09:00', end: '21:00' }]),
    quietHours: parseJson(pref?.quiet_hours as string ?? planner.quiet_hours, []),
    preferredTimeOfDay: (['any', 'morning', 'afternoon', 'evening', 'night'].includes(String(pref?.preferred_time_of_day)) ? String(pref?.preferred_time_of_day) : 'any') as AvailabilityConfig['preferredTimeOfDay'],
    preferredDays: parseJson<number[]>(pref?.preferred_days as string, []),
    minimumNoticeMinutes: Number(pref?.minimum_notice_minutes ?? planner.minimum_notice_minutes ?? 0),
    shareAvailability: Boolean(pref?.share_availability),
  };
}

export { ensurePlannerPrefs, availabilityConfig, roundQuantity, addMonthsIso, utcToZonedParts, timeOfDayWindows };
