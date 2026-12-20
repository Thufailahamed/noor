/** Our Life dashboard, preferences, unified reminders, activity inbox, catalogs and personal export. */
import {
  artworkTargets, eventCategoryMeta, householdRoutineTemplates, lifeArtworkAssets, lifeDashboardSections, lifeModuleDefinitions,
  mealSlots, planningRoomObjects, recurringFrequencies, shoppingCategories, shoppingCategoryKeys, supportedCurrencies,
} from '@noor-together/life';
import {
  lifeDashboardPreferencesSchema, lifeReminderActionSchema, lifeReminderCreateSchema, lifeReminderPreferenceSchema, lifeReminderUpdateSchema,
  lifeActivityRespondSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { requireCouple, publish } from '../lib/couple';
import { all, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { dayRangeUtc, visibleEventsForUser } from '../lib/life-calendar';
import { ensureDefaultShoppingList, parseJson, timeZoneOf, todayFor } from '../lib/life';
import { register } from '../lib/router';
import { addDaysIso } from '@noor-together/life';

const REMINDER_CATEGORIES = ['calendar', 'task', 'household', 'shopping', 'meal', 'bill', 'savings', 'maintenance', 'document', 'travel', 'date', 'family', 'review'];

export function lifeCoreRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/life/taxonomy', summary: 'Our Life supported currencies, categories, event types and reminder categories', auth: 'user' }, requireUser, async (c) => c.json({
    currencies: supportedCurrencies,
    shoppingCategories: shoppingCategoryKeys.map((key) => ({ key, ...shoppingCategories[key] })),
    mealSlots,
    eventCategories: Object.entries(eventCategoryMeta).map(([key, value]) => ({ key, ...value })),
    recurrenceFrequencies: recurringFrequencies,
    reminderCategories: REMINDER_CATEGORIES,
    modules: lifeModuleDefinitions,
    artworkCategories: Object.keys(artworkTargets),
  }));

  register(app, { method: 'get', path: '/life/catalogs', summary: 'Original Our Life catalogs: artwork metadata, templates and planning room objects', auth: 'user' }, requireUser, async (c) => {
    const [assets, templates, routines] = await Promise.all([
      all<Record<string, unknown>>(c.env, "SELECT id,category,slug,name,art_key,provenance,license,position FROM life_artwork_assets WHERE status='published' ORDER BY position LIMIT 500"),
      all<Record<string, unknown>>(c.env, "SELECT key,category,title,description,status,version,provenance,license FROM life_templates WHERE status='published' ORDER BY category,key LIMIT 500"),
      all<Record<string, unknown>>(c.env, 'SELECT key,title,description,category,palette,layout,cover_key FROM dream_board_templates ORDER BY position LIMIT 100'),
    ]);
    const countByCategory = Object.fromEntries(Object.entries(artworkTargets).map(([cat]) => [cat, assets.filter((a) => a.category === cat).length]));
    return c.json({
      artwork: { items: assets, countByCategory, provenance: assets[0]?.provenance ?? 'Original NOOR Together procedural artwork (Our Life)' },
      templates: templates.map((t) => ({ ...t, payload: undefined })),
      routineTemplates: householdRoutineTemplates,
      dreamBoardTemplates: routines.map((r) => ({ key: r.key, title: r.title, description: r.description, category: r.category, palette: parseJson<string[]>(String(r.palette), []), layout: r.layout, coverKey: r.cover_key })),
      planningRoomObjects,
      artworkStatic: lifeArtworkAssets().length,
    });
  });

  /* ---------------------------------------------------------------- Dashboard ------ */
  register(app, { method: 'get', path: '/life/dashboard', summary: 'Personalized Our Life dashboard built only from authorized shared and personal records', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const now = Date.now();
    const { date: today, timeZone } = await todayFor(env, userId, now);
    const day = dayRangeUtc(today, timeZone);
    const prefs = await first<{ hidden_sections: string; section_order: string; compact_mode: number }>(env, 'SELECT hidden_sections,section_order,compact_mode FROM life_dashboard_preferences WHERE user_id=?', userId);
    const hidden = new Set(parseJson<string[]>(prefs?.hidden_sections, []));
    const order = parseJson<string[]>(prefs?.section_order, []);
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(now));
    const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

    const dayEvents = await visibleEventsForUser(env, coupleId, userId, partnerId, day.from, day.to);
    const upcomingWindow = await visibleEventsForUser(env, coupleId, userId, partnerId, now, now + 14 * 86_400_000);
    const appointments = upcomingWindow.filter((e) => (e.occurrenceStart ?? e.startAt) > now && !e.masked).slice(0, 5);
    const [reminders, responsibilities, mealRows, dateRows, savingsRows, goalRows, tripRows, familyRows, activityCount] = await Promise.all([
      all<{ id: string; title: string; due_at: number; category: string }>(env, "SELECT id,title,COALESCE(next_trigger_at,due_at) AS due_at,category FROM life_reminders WHERE owner_id=? AND status='active' AND COALESCE(next_trigger_at,due_at)>=? ORDER BY COALESCE(next_trigger_at,due_at) LIMIT 5", userId, now - 12 * 3_600_000),
      all<{ id: string; title: string; category: string; next_due_date: string | null; assigned_to: string | null }>(env, "SELECT id,title,category,next_due_date,assigned_to FROM household_responsibilities WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND (paused_until IS NULL OR paused_until<=?) ORDER BY COALESCE(next_due_date,'9999-12-31') LIMIT 5", coupleId, today),
      all<{ id: string; meal: string; title: string; recipe_id: string | null; servings: number; visibility: string; created_by: string | null }>(env, "SELECT id,meal,title,recipe_id,servings,visibility,created_by FROM meal_plan_entries WHERE couple_id=? AND day=? ORDER BY CASE meal WHEN 'breakfast' THEN 0 WHEN 'suhoor' THEN 1 WHEN 'lunch' THEN 2 WHEN 'dinner' THEN 3 WHEN 'iftar' THEN 4 ELSE 5 END LIMIT 5", coupleId, today),
      all<{ id: string; title: string; status: string; planned_for: string | null; estimated_budget_minor: number | null; currency: string | null }>(env, "SELECT cdi.id,di.title,cdi.status,cdi.planned_for,cdi.estimated_budget_minor,cdi.currency FROM couple_date_ideas cdi JOIN date_ideas di ON di.id=cdi.idea_id WHERE cdi.couple_id=? AND cdi.status IN ('accepted','planned','suggested') AND (cdi.planned_for IS NULL OR cdi.planned_for>=?) ORDER BY CASE WHEN cdi.planned_for IS NULL THEN 1 ELSE 0 END, cdi.planned_for LIMIT 3", coupleId, today),
      all<{ id: string; name: string; target_minor: number; saved_minor: number; currency: string; illustration_key: string }>(env, "SELECT sg.id,COALESCE(sg.name,g.title,'Savings goal') AS name,sg.target_minor,sg.saved_minor,sg.currency,COALESCE(sg.illustration_key,'jar') AS illustration_key FROM savings_goals sg LEFT JOIN shared_goals g ON g.id=sg.goal_id WHERE sg.couple_id=? AND sg.deleted_at IS NULL AND sg.visibility='shared' AND sg.status='active' ORDER BY sg.updated_at DESC LIMIT 3", coupleId),
      all<{ id: string; title: string; horizon: string; progress: number; target_date: string | null }>(env, "SELECT id,title,horizon,progress,target_date FROM shared_goals WHERE couple_id=? AND deleted_at IS NULL AND scope='shared' AND visibility='shared' AND status='active' ORDER BY sort_order, updated_at DESC LIMIT 4", coupleId),
      all<{ id: string; title: string; destination: string | null; start_date: string | null; end_date: string | null }>(env, "SELECT id,title,destination,start_date,end_date FROM trips WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status NOT IN ('cancelled') AND (start_date IS NULL OR start_date>=?) ORDER BY COALESCE(start_date,'9999-12-31') LIMIT 3", coupleId, today),
      all<{ id: string; title: string; occasion_date: string; occasion_type: string; yearly: number }>(env, "SELECT id,title,occasion_date,occasion_type,yearly FROM family_occasions WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' ORDER BY occasion_date LIMIT 100", coupleId),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM life_activity_items WHERE recipient_id=? AND status='unread'", userId),
    ]);
    const list = await ensureDefaultShoppingList(env, coupleId, timeZone);
    const [preview, remaining] = await Promise.all([
      all<{ id: string; name: string; category: string; quantity: number | null; unit: string | null }>(env, 'SELECT id,name,category,quantity,unit FROM shopping_list_items WHERE list_id=? AND couple_id=? AND checked=0 AND deleted_at IS NULL ORDER BY position, created_at LIMIT 5', list.id, coupleId),
      first<{ n: number }>(env, 'SELECT COUNT(*) AS n FROM shopping_list_items WHERE list_id=? AND couple_id=? AND checked=0 AND deleted_at IS NULL', list.id, coupleId),
    ]);
    const visibleMeal = mealRows.find((m) => m.visibility === 'shared' || m.created_by === userId) ?? null;
    const familyEvents = familyRows.map((row) => {
      let next = row.occasion_date;
      if (row.yearly) {
        const md = row.occasion_date.slice(5);
        const candidate = `${today.slice(0, 4)}-${md}`;
        next = candidate >= today ? candidate : `${Number(today.slice(0, 4)) + 1}-${md}`;
      }
      return { ...row, nextDate: next };
    }).filter((r) => r.nextDate >= today).sort((a, b) => a.nextDate.localeCompare(b.nextDate)).slice(0, 5);
    const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
    const periodStart = addDaysIso(today, -((dow + 6) % 7));
    const periodEnd = addDaysIso(periodStart, 6);

    const counts: Record<string, number> = {
      schedule: dayEvents.length, appointments: appointments.length, reminders: reminders.length,
      responsibilities: responsibilities.length, shopping: remaining?.n ?? 0, meal: visibleMeal ? 1 : 0,
      date: dateRows.length, savings: savingsRows.length, goals: goalRows.length, trips: tripRows.length,
      family: familyEvents.length, 'weekly-review': 1,
    };
    const sections = lifeDashboardSections
      .map((s) => ({ key: s.key, title: s.title, hidden: hidden.has(s.key), count: counts[s.key] }))
      .sort((a, b) => {
        const ai = order.indexOf(a.key); const bi = order.indexOf(b.key);
        return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
      });

    return c.json({
      greeting, localDate: today, timeZone, compact: Boolean(prefs?.compact_mode), sections, unreadActivity: activityCount?.n ?? 0,
      schedule: dayEvents.map((e) => ({ id: e.id, title: e.title, masked: e.masked, startAt: e.occurrenceStart ?? e.startAt, endAt: e.occurrenceEnd ?? e.endAt, allDay: e.allDay, location: e.location, category: e.category, visibility: e.visibility })),
      appointments: appointments.map((e) => ({ id: e.id, title: e.title, masked: e.masked, startAt: e.occurrenceStart ?? e.startAt, location: e.location })),
      reminders: reminders.map((r) => ({ id: r.id, title: r.title, dueAt: r.due_at, category: r.category })),
      responsibilities,
      shopping: { listId: list.id, listName: list.name, remainingCount: remaining?.n ?? 0, items: preview },
      meal: visibleMeal ? { meal: visibleMeal.meal, title: visibleMeal.title, recipeId: visibleMeal.recipe_id, servings: visibleMeal.servings } : null,
      datePlan: dateRows[0] ?? null,
      savings: savingsRows,
      goals: goalRows,
      trips: tripRows,
      familyEvents,
      weeklyReview: { available: true, periodStart, periodEnd },
    });
  });

  register(app, { method: 'get', path: '/life/dashboard/preferences', summary: 'Your dashboard section visibility and order', auth: 'user' }, requireUser, async (c) => {
    const row = await first<{ hidden_sections: string; section_order: string; compact_mode: number }>(c.env, 'SELECT hidden_sections,section_order,compact_mode FROM life_dashboard_preferences WHERE user_id=?', c.get('userId'));
    return c.json({ hiddenSections: parseJson<string[]>(row?.hidden_sections, []), sectionOrder: parseJson<string[]>(row?.section_order, []), compactMode: Boolean(row?.compact_mode) });
  });

  register(app, { method: 'patch', path: '/life/dashboard/preferences', summary: 'Customize dashboard sections and compact Today view', auth: 'user', body: lifeDashboardPreferencesSchema }, requireUser, async (c) => {
    const input = await readBody(c, lifeDashboardPreferencesSchema);
    const current = await first<{ hidden_sections: string; section_order: string; compact_mode: number }>(c.env, 'SELECT hidden_sections,section_order,compact_mode FROM life_dashboard_preferences WHERE user_id=?', c.get('userId'));
    const hidden = input.hiddenSections ?? parseJson<string[]>(current?.hidden_sections, []);
    const order = input.sectionOrder ?? parseJson<string[]>(current?.section_order, []);
    const compact = input.compactMode ?? Boolean(current?.compact_mode);
    await run(c.env, `INSERT INTO life_dashboard_preferences (user_id,hidden_sections,section_order,compact_mode,updated_at) VALUES (?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET hidden_sections=excluded.hidden_sections, section_order=excluded.section_order, compact_mode=excluded.compact_mode, updated_at=excluded.updated_at`,
      c.get('userId'), JSON.stringify(hidden.slice(0, 30)), JSON.stringify(order.slice(0, 30)), compact ? 1 : 0, Date.now());
    await publish(c.env, c.get('coupleId'), 'life.dashboard.updated', c.get('userId'), {});
    return c.json({ hiddenSections: hidden, sectionOrder: order, compactMode: compact });
  });

  /* ---------------------------------------------------------------- Unified reminders ------ */
  const reminderDto = (r: Record<string, unknown>) => ({
    id: r.id, title: r.title, body: r.body, category: r.category, sourceType: r.source_type, sourceId: r.source_id,
    kind: r.kind, dueAt: r.due_at, timeZone: r.time_zone, recurrence: parseJson(r.recurrence as string | null, null),
    snoozedUntil: r.snoozed_until, status: r.status, nextTriggerAt: r.next_trigger_at, version: r.version, updatedAt: r.updated_at,
  });

  register(app, { method: 'get', path: '/life/reminders', summary: 'Your reminders across Our Life categories', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ status: z.string().max(20).optional(), category: z.string().max(40).optional(), limit: z.coerce.number().int().min(1).max(100).default(60) }), c.req.query());
    const where = ['owner_id=?']; const args: unknown[] = [c.get('userId')];
    if (q.status) { where.push('status=?'); args.push(q.status); }
    if (q.category) { where.push('category=?'); args.push(q.category); }
    const rows = await all<Record<string, unknown>>(c.env, `SELECT * FROM life_reminders WHERE ${where.join(' AND ')} ORDER BY COALESCE(next_trigger_at,due_at) LIMIT ?`, ...args, q.limit);
    return c.json({ items: rows.map(reminderDto) });
  });

  register(app, { method: 'post', path: '/life/reminders', summary: 'Create a one-time or recurring reminder in your own time zone', auth: 'couple', body: lifeReminderCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeReminderCreateSchema);
    const tz = input.timeZone ?? await timeZoneOf(c.env, c.get('userId'));
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { throw new ApiError(400, 'validation_failed', 'Unknown time zone'); }
    if (input.kind === 'recurring' && !input.recurrence) throw new ApiError(400, 'validation_failed', 'A recurring reminder needs a recurrence rule');
    const id = uid(); const now = Date.now();
    await run(c.env, `INSERT INTO life_reminders (id,couple_id,owner_id,created_by,title,body,category,source_type,source_id,kind,due_at,time_zone,recurrence,status,next_trigger_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'active',?,?,?)`,
      id, c.get('coupleId'), c.get('userId'), c.get('userId'), input.title, input.body ?? null, input.category, input.sourceType ?? null, input.sourceId ?? null,
      input.kind ?? (input.recurrence ? 'recurring' : 'one_time'), input.dueAt, tz, input.recurrence ? JSON.stringify(input.recurrence) : null, input.dueAt, now, now);
    await publish(c.env, c.get('coupleId'), 'life.reminder.updated', c.get('userId'), { reminderId: id });
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM life_reminders WHERE id=?', id);
    return c.json(reminderDto(row!), 201);
  });

  register(app, { method: 'patch', path: '/life/reminders/:id', summary: 'Edit, pause, reschedule or cancel your reminder', auth: 'couple', body: lifeReminderUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeReminderUpdateSchema);
    const id = c.req.param('id')!;
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM life_reminders WHERE id=? AND owner_id=? AND couple_id=?', id, c.get('userId'), c.get('coupleId'));
    if (!row) throw notFound();
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This reminder changed on another device');
    const nextDue = input.dueAt ?? (row.due_at as number);
    const nextStatus = input.status ?? (row.status as string);
    const nextTrigger = nextStatus === 'active' ? nextDue : (row.next_trigger_at as number | null);
    await run(c.env, `UPDATE life_reminders SET title=?, body=?, category=?, due_at=?, time_zone=?, recurrence=?, status=?, next_trigger_at=?, updated_at=?, version=version+1 WHERE id=?`,
      input.title ?? row.title, input.body !== undefined ? input.body : row.body, input.category ?? row.category, nextDue,
      input.timeZone ?? row.time_zone, input.recurrence !== undefined ? (input.recurrence ? JSON.stringify(input.recurrence) : null) : row.recurrence,
      nextStatus, nextTrigger, Date.now(), id);
    const fresh = await first<Record<string, unknown>>(c.env, 'SELECT * FROM life_reminders WHERE id=?', id);
    await publish(c.env, c.get('coupleId'), 'life.reminder.updated', c.get('userId'), { reminderId: id });
    return c.json(reminderDto(fresh!));
  });

  register(app, { method: 'post', path: '/life/reminders/:id/action', summary: 'Snooze, dismiss, complete, pause or resume a reminder', auth: 'couple', body: lifeReminderActionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeReminderActionSchema);
    const id = c.req.param('id')!;
    const row = await first<{ id: string; status: string; due_at: number }>(c.env, 'SELECT id,status,due_at FROM life_reminders WHERE id=? AND owner_id=? AND couple_id=?', id, c.get('userId'), c.get('coupleId'));
    if (!row) throw notFound();
    const now = Date.now();
    if (input.action === 'snooze') {
      const until = now + (input.minutes ?? 30) * 60_000;
      await run(c.env, "UPDATE life_reminders SET snoozed_until=?, next_trigger_at=?, status='active', updated_at=?, version=version+1 WHERE id=?", until, until, now, id);
    } else if (input.action === 'dismiss') {
      await run(c.env, "UPDATE life_reminders SET status='dismissed', next_trigger_at=NULL, updated_at=?, version=version+1 WHERE id=?", now, id);
    } else if (input.action === 'complete') {
      await run(c.env, "UPDATE life_reminders SET status='completed', next_trigger_at=NULL, updated_at=?, version=version+1 WHERE id=?", now, id);
    } else if (input.action === 'pause') {
      await run(c.env, "UPDATE life_reminders SET status='paused', updated_at=?, version=version+1 WHERE id=?", now, id);
    } else {
      await run(c.env, "UPDATE life_reminders SET status='active', next_trigger_at=?, snoozed_until=NULL, updated_at=?, version=version+1 WHERE id=?", Math.max(now, row.due_at), now, id);
    }
    await publish(c.env, c.get('coupleId'), 'life.reminder.updated', c.get('userId'), { reminderId: id });
    const fresh = await first<Record<string, unknown>>(c.env, 'SELECT * FROM life_reminders WHERE id=?', id);
    return c.json(reminderDto(fresh!));
  });

  register(app, { method: 'delete', path: '/life/reminders/:id', summary: 'Cancel a reminder', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, "UPDATE life_reminders SET status='cancelled', next_trigger_at=NULL, updated_at=?, version=version+1 WHERE id=? AND owner_id=? AND couple_id=?", Date.now(), c.req.param('id')!, c.get('userId'), c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/life/reminder-preferences', summary: 'Category reminder preferences and quiet hours', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ category: string; enabled: number; quiet_start: number | null; quiet_end: number | null }>(c.env, 'SELECT category,enabled,quiet_start,quiet_end FROM life_reminder_preferences WHERE user_id=?', c.get('userId'));
    const map = new Map(rows.map((r) => [r.category, r]));
    const userPrefs = await first<{ quiet_start: number | null; quiet_end: number | null }>(c.env, 'SELECT quiet_start,quiet_end FROM user_preferences WHERE user_id=?', c.get('userId'));
    return c.json({
      items: REMINDER_CATEGORIES.map((category) => {
        const row = map.get(category);
        return { category, enabled: row ? Boolean(row.enabled) : true, quietStart: row?.quiet_start ?? userPrefs?.quiet_start ?? null, quietEnd: row?.quiet_end ?? userPrefs?.quiet_end ?? null };
      }),
    });
  });

  register(app, { method: 'put', path: '/life/reminder-preferences', summary: 'Set category-level reminders and quiet hours', auth: 'user', body: lifeReminderPreferenceSchema }, requireUser, async (c) => {
    const input = await readBody(c, lifeReminderPreferenceSchema);
    if (!REMINDER_CATEGORIES.includes(input.category)) throw new ApiError(400, 'validation_failed', 'Unknown reminder category');
    await run(c.env, `INSERT INTO life_reminder_preferences (user_id,category,enabled,quiet_start,quiet_end,updated_at) VALUES (?,?,?,?,?,?)
      ON CONFLICT(user_id,category) DO UPDATE SET enabled=excluded.enabled, quiet_start=excluded.quiet_start, quiet_end=excluded.quiet_end, updated_at=excluded.updated_at`,
      c.get('userId'), input.category, input.enabled ? 1 : 0, input.quietStart ?? null, input.quietEnd ?? null, Date.now());
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Activity inbox ------ */
  register(app, { method: 'get', path: '/life/activity', summary: 'Unified Our Life activity inbox', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ status: z.string().max(20).optional(), limit: z.coerce.number().int().min(1).max(100).default(40) }), c.req.query());
    const rows = await all<Record<string, unknown>>(c.env,
      `SELECT id,kind,title,route,source_type,source_id,status,metadata,actor_id,created_at FROM life_activity_items WHERE couple_id=? AND recipient_id=? ${q.status ? 'AND status=?' : ''} ORDER BY created_at DESC LIMIT ?`,
      ...(q.status ? [c.get('coupleId'), c.get('userId'), q.status, q.limit] : [c.get('coupleId'), c.get('userId'), q.limit]));
    return c.json({ items: rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, route: r.route, sourceType: r.source_type, sourceId: r.source_id, status: r.status, metadata: parseJson(r.metadata as string, {}), createdAt: r.created_at, actorId: r.actor_id })) });
  });

  register(app, { method: 'post', path: '/life/activity/:id/respond', summary: 'Open, accept, decline, read or archive an activity item', auth: 'couple', body: lifeActivityRespondSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeActivityRespondSchema);
    const id = c.req.param('id')!;
    const row = await first<{ id: string; source_type: string | null; source_id: string | null }>(c.env, 'SELECT id,source_type,source_id FROM life_activity_items WHERE id=? AND couple_id=? AND recipient_id=?', id, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    const now = Date.now();
    await run(c.env, 'UPDATE life_activity_items SET status=?, read_at=COALESCE(read_at,?), archived_at=CASE WHEN ?=\'archived\' THEN ? ELSE archived_at END, responded_at=CASE WHEN ? IN (\'accepted\',\'declined\') THEN ? ELSE responded_at END WHERE id=?',
      input.action, now, input.action, now, input.action, now, id);
    if (row.source_type === 'task_assignment' && row.source_id && (input.action === 'accepted' || input.action === 'declined')) {
      const assignment = await first<{ id: string; task_id: string; to_user_id: string; status: string }>(c.env, 'SELECT id,task_id,to_user_id,status FROM task_assignments WHERE id=?', row.source_id);
      if (assignment && assignment.to_user_id === c.get('userId') && assignment.status === 'requested') {
        await run(c.env, 'UPDATE task_assignments SET status=?, responded_at=?, updated_at=? WHERE id=?', input.action, now, now, assignment.id);
        if (input.action === 'accepted') await run(c.env, 'UPDATE shared_tasks SET assignee_id=?, updated_at=?, version=version+1 WHERE id=?', c.get('userId'), now, assignment.task_id);
        await publish(c.env, c.get('coupleId'), 'task.assignment.responded', c.get('userId'), { taskId: assignment.task_id });
      }
    }
    if (row.source_type === 'trip_member' && row.source_id && (input.action === 'accepted' || input.action === 'declined')) {
      await run(c.env, 'UPDATE trip_members SET status=?, responded_at=? WHERE trip_id=? AND user_id=?', input.action, now, row.source_id, c.get('userId'));
      await publish(c.env, c.get('coupleId'), 'travel.plan.updated', c.get('userId'), { tripId: row.source_id });
    }
    return c.json({ ok: true, status: input.action });
  });

  /* ---------------------------------------------------------------- Personal export ------ */
  register(app, { method: 'get', path: '/life/export', summary: 'Export your own eligible Our Life records (never your spouse\'s private data)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const [calendars, events, tasks, shoppingLists, shoppingItems, pantry, recipes, mealEntries, transactions, budgets, accounts, recurring, savings, obligations, goals, boards, trips, itinerary, packing, inventory, maintenance, documents, familyContacts, decisions, reviews, reminders] = await Promise.all([
      all(env, 'SELECT * FROM calendars WHERE couple_id=? AND owner_id=? AND deleted_at IS NULL', coupleId, userId),
      all(env, 'SELECT * FROM calendar_events WHERE couple_id=? AND owner_id=? AND deleted_at IS NULL', coupleId, userId),
      all(env, "SELECT * FROM shared_tasks WHERE couple_id=? AND (created_by=? OR assignee_id=? OR (scope='shared' AND visibility='shared')) AND deleted_at IS NULL", coupleId, userId, userId),
      all(env, "SELECT * FROM shopping_lists WHERE couple_id=? AND (kind='shared' OR owner_id=?) AND deleted_at IS NULL", coupleId, userId),
      all(env, "SELECT i.* FROM shopping_list_items i JOIN shopping_lists l ON l.id=i.list_id WHERE i.couple_id=? AND (l.kind='shared' OR l.owner_id=?) AND i.deleted_at IS NULL", coupleId, userId),
      all(env, 'SELECT * FROM pantry_items WHERE couple_id=? AND deleted_at IS NULL', coupleId),
      all(env, "SELECT * FROM recipes WHERE (visibility='system' OR (visibility='couple' AND couple_id=?) OR owner_id=?) AND deleted_at IS NULL", coupleId, userId),
      all(env, "SELECT * FROM meal_plan_entries WHERE couple_id=? AND (visibility='shared' OR created_by=?)", coupleId, userId),
      all(env, "SELECT * FROM financial_transactions WHERE couple_id=? AND owner_id=? AND deleted_at IS NULL", coupleId, userId),
      all(env, "SELECT b.* FROM budgets b WHERE b.couple_id=? AND (b.visibility='shared' OR b.owner_id=?) AND b.deleted_at IS NULL", coupleId, userId),
      all(env, "SELECT * FROM financial_accounts WHERE couple_id=? AND owner_id=? AND deleted_at IS NULL", coupleId, userId),
      all(env, "SELECT * FROM recurring_expenses WHERE couple_id=? AND owner_id=? AND deleted_at IS NULL", coupleId, userId),
      all(env, "SELECT sg.* FROM savings_goals sg WHERE sg.couple_id=? AND sg.deleted_at IS NULL AND (sg.visibility='shared' OR sg.owner_id=?)", coupleId, userId),
      all(env, "SELECT * FROM financial_obligations WHERE couple_id=? AND owner_id=? AND deleted_at IS NULL", coupleId, userId),
      all(env, "SELECT * FROM shared_goals WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", coupleId, userId),
      all(env, "SELECT * FROM dream_boards WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", coupleId, userId),
      all(env, "SELECT * FROM trips WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", coupleId, userId),
      all(env, "SELECT ti.* FROM trip_itinerary_items ti JOIN trips t ON t.id=ti.trip_id WHERE ti.couple_id=? AND (t.visibility='shared' OR t.owner_id=?)", coupleId, userId),
      all(env, "SELECT pi.* FROM trip_packing_items pi JOIN trips t ON t.id=pi.trip_id WHERE pi.couple_id=? AND (t.visibility='shared' OR t.owner_id=?)", coupleId, userId),
      all(env, "SELECT * FROM household_inventory WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", coupleId, userId),
      all(env, "SELECT * FROM household_maintenance WHERE couple_id=? AND deleted_at IS NULL", coupleId),
      all(env, "SELECT * FROM vault_documents WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", coupleId, userId),
      all(env, "SELECT * FROM family_contacts WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", coupleId, userId),
      all(env, "SELECT * FROM shared_decisions WHERE couple_id=? AND deleted_at IS NULL", coupleId),
      all(env, "SELECT * FROM life_review_sessions WHERE couple_id=?", coupleId),
      all(env, "SELECT * FROM life_reminders WHERE couple_id=? AND owner_id=?", coupleId, userId),
    ]);
    return c.json({
      exportedAt: Date.now(), ownerId: userId, coupleId,
      notice: 'Only records you own or explicitly shared are included. Your spouse\'s private calendars, financial records, documents and decision responses are never exported. Attached binaries require separate download while authorized.',
      data: { calendars, events, tasks, shoppingLists, shoppingItems, pantry, recipes, mealEntries, transactions, budgets, accounts, recurring, savings, obligations, goals, boards, trips, itinerary, packing, inventory, maintenance, documents, familyContacts, decisions, reviews, reminders },
    });
  });
}
