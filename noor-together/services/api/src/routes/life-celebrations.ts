/** Phase 8.1 — Celebration Planner, Anniversary preparation, Gift Organizer, Emergency Information Organizer and expanded Family Organizer aggregate. */
import {
  addDaysIso, anniversaryPreparationPlan, celebrationTemplates, celebrationTypes, giftOccasions, giftStatuses, zonedTimeToUtc,
} from '@noor-together/life';
import {
  lifeAnniversaryCreateSchema, lifeAnniversaryUpdateSchema, lifeCelebrationCreateSchema, lifeCelebrationFromTemplateSchema,
  lifeCelebrationGuestSchema, lifeCelebrationTaskSchema, lifeCelebrationUpdateSchema, lifeEmergencyContactSchema,
  lifeEmergencyRecordSchema, lifeGiftCreateSchema, lifeGiftPlanSchema, lifeGiftUpdateSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { ensureDefaultCalendar, parseJson, todayFor, timeZoneOf } from '../lib/life';
import { register } from '../lib/router';

interface CelebrationRow {
  id: string; couple_id: string; owner_id: string | null; title: string; type: string; theme: string | null; event_date: string | null;
  start_time: string | null; end_time: string | null; time_zone: string; location_label: string | null; menu_notes: string | null;
  decoration_notes: string | null; invitation_notes: string | null; budget_minor: number | null; currency: string | null;
  visibility: string; surprise: number; template_key: string | null; notes: string | null; status: string; version: number;
  created_by: string | null; deleted_at: number | null; created_at: number; updated_at: number;
}

function celebrationVisible(row: CelebrationRow, userId: string): boolean {
  if (row.surprise) return row.owner_id === userId;
  return row.visibility === 'shared' || row.owner_id === userId;
}

async function loadCelebration(env: Env, id: string, coupleId: string, userId: string): Promise<CelebrationRow> {
  const row = await first<CelebrationRow>(env, 'SELECT * FROM celebrations WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
  if (!row || !celebrationVisible(row, userId)) throw notFound();
  return row;
}

function celebrationDto(row: CelebrationRow) {
  return {
    id: row.id, ownerId: row.owner_id, title: row.title, type: row.type, theme: row.theme, eventDate: row.event_date,
    startTime: row.start_time, endTime: row.end_time, timeZone: row.time_zone, locationLabel: row.location_label,
    menuNotes: row.menu_notes, decorationNotes: row.decoration_notes, invitationNotes: row.invitation_notes,
    budgetMinor: row.budget_minor, currency: row.currency, visibility: row.surprise ? 'private' : row.visibility,
    surprise: Boolean(row.surprise), templateKey: row.template_key, notes: row.notes, status: row.status,
    version: row.version, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

async function celebrationDetail(env: Env, row: CelebrationRow, userId: string) {
  const [tasks, guests] = await Promise.all([
    all<Record<string, unknown>>(env, 'SELECT * FROM celebration_tasks WHERE celebration_id=? ORDER BY position, created_at', row.id),
    all<Record<string, unknown>>(env, 'SELECT * FROM celebration_guest_records WHERE celebration_id=? ORDER BY created_at', row.id),
  ]);
  const gifts = await all<Record<string, unknown>>(env, "SELECT * FROM gift_ideas WHERE couple_id=? AND celebration_id=? AND deleted_at IS NULL AND ((visibility='shared' AND surprise=0) OR owner_id=?) ORDER BY created_at DESC", row.couple_id, row.id, userId);
  return {
    ...celebrationDto(row),
    tasks: tasks.map((t) => ({ id: t.id, title: t.title, stage: t.stage, category: t.category, dueDate: t.due_date, status: t.status, assigneeId: t.assignee_id, position: t.position })),
    guests: guests.map((g) => ({ id: g.id, name: g.name, relationship: g.relationship, contactNote: g.contact_note, rsvp: g.rsvp, dietaryNote: g.dietary_note, plusOnes: g.plus_ones, notes: g.notes })),
    giftIdeas: gifts.map(giftDto),
    integrationNote: 'Invitations are designed in Creative Studio and never sent externally. Menu and decorations are free-text plans. Memories/keepsakes can be linked to a project or plan in Creative Studio.',
  };
}

function giftDto(row: Record<string, unknown>) {
  const surprise = Boolean(row.surprise);
  const shared = row.visibility === 'shared' && !surprise;
  return {
    id: row.id, ownerId: row.owner_id, recipientKind: row.recipient_kind, recipientLabel: row.recipient_label,
    recipientContactId: row.recipient_contact_id, celebrationId: row.celebration_id, occasion: row.occasion, title: row.title,
    description: row.description, productUrl: row.product_url, estimatedBudgetMinor: row.estimated_budget_minor, currency: row.currency,
    purchaseStatus: row.purchase_status, purchasePriceMinor: row.purchase_price_minor, deliveryNotes: row.delivery_notes,
    wrappingTask: row.wrapping_task, wrappingDone: Boolean(row.wrapping_done), personalMessage: row.personal_message,
    visibility: surprise ? 'private' : row.visibility, surprise, notes: row.notes, version: row.version,
    createdAt: row.created_at, updatedAt: row.updated_at, sharedVisibility: shared,
  };
}

function giftVisible(row: Record<string, unknown>, userId: string): boolean {
  if (row.surprise) return row.owner_id === userId;
  return row.visibility === 'shared' || row.owner_id === userId;
}

async function loadGift(env: Env, id: string, coupleId: string, userId: string) {
  const row = await first<Record<string, unknown>>(env, 'SELECT * FROM gift_ideas WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
  if (!row || !giftVisible(row, userId)) throw notFound();
  return row;
}

function nextOccurrence(occasionDate: string, yearly: boolean, today: string): string {
  if (!yearly) return occasionDate;
  const md = occasionDate.slice(5);
  const candidate = `${today.slice(0, 4)}-${md}`;
  return candidate >= today ? candidate : `${Number(today.slice(0, 4)) + 1}-${md}`;
}

export function lifeCelebrationRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Celebration templates ------ */
  register(app, { method: 'get', path: '/life/celebrations/templates', summary: 'Original celebration templates for anniversaries, nikah, weddings, Eid, iftar, reunions and milestones', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, "SELECT * FROM celebration_templates WHERE status='published' ORDER BY key");
    return c.json({
      items: rows.map((r) => ({ key: r.key, type: r.type, title: r.title, description: r.description, coverArtKey: r.cover_art_key, ...parseJson<Record<string, unknown>>(r.payload as string, {}), version: r.version, provenance: r.provenance, license: r.license })),
      types: celebrationTypes, notice: 'Templates suggest possibilities only. No cultural or religious practices are assumed.',
    });
  });

  register(app, { method: 'get', path: '/life/celebrations/templates/:key', summary: 'One celebration template', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const r = await first<Record<string, unknown>>(c.env, "SELECT * FROM celebration_templates WHERE key=? AND status='published'", c.req.param('key')!);
    if (!r) throw notFound();
    return c.json({ key: r.key, type: r.type, title: r.title, description: r.description, coverArtKey: r.cover_art_key, ...parseJson<Record<string, unknown>>(r.payload as string, {}), version: r.version, provenance: r.provenance, license: r.license });
  });

  /* ---------------------------------------------------------------- Celebrations CRUD ------ */
  register(app, { method: 'get', path: '/life/celebrations', summary: 'Authorized celebrations (surprise plans stay visible only to their creator)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ type: z.string().max(40).optional(), status: z.string().max(20).optional(), limit: z.coerce.number().int().min(1).max(100).default(50) }), c.req.query());
    const where = ['couple_id=?', 'deleted_at IS NULL', "((surprise=1 AND owner_id=?) OR (surprise=0 AND (visibility='shared' OR owner_id=?)))"];
    const args: unknown[] = [c.get('coupleId'), c.get('userId'), c.get('userId')];
    if (q.type) { where.push('type=?'); args.push(q.type); }
    if (q.status) { where.push('status=?'); args.push(q.status); }
    const rows = await all<CelebrationRow>(c.env, `SELECT * FROM celebrations WHERE ${where.join(' AND ')} ORDER BY COALESCE(event_date,'9999-12-31'), created_at DESC LIMIT ?`, ...args, q.limit);
    const { date: today } = await todayFor(c.env, c.get('userId'));
    return c.json({
      items: rows.map((r) => ({ ...celebrationDto(r), daysUntil: r.event_date ? Math.round((Date.parse(`${r.event_date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) : null })),
      privacyNote: 'Private and surprise celebration plans are never included in shared dashboards, notifications, realtime events or exports for your spouse.',
    });
  });

  register(app, { method: 'post', path: '/life/celebrations', summary: 'Create a celebration plan. Surprise plans are forced private to their creator.', auth: 'couple', body: lifeCelebrationCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeCelebrationCreateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const surprise = Boolean(input.surprise);
    const visibility = surprise ? 'private' : (input.visibility ?? 'shared');
    const id = uid(); const now = Date.now();
    await run(env, `INSERT INTO celebrations (id,couple_id,owner_id,title,type,theme,event_date,start_time,end_time,time_zone,location_label,menu_notes,decoration_notes,invitation_notes,budget_minor,currency,visibility,surprise,template_key,notes,status,version,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'planning',1,?,?,?)`,
      id, coupleId, userId, input.title, input.type ?? 'custom', input.theme ?? null, input.eventDate ?? null, input.startTime ?? null,
      input.endTime ?? null, input.timeZone ?? await timeZoneOf(env, userId), input.locationLabel ?? null, input.menuNotes ?? null,
      input.decorationNotes ?? null, input.invitationNotes ?? null, input.budgetMinor ?? null, input.currency ?? null, visibility, surprise ? 1 : 0,
      input.templateKey ?? null, input.notes ?? null, userId, now, now);
    if (visibility === 'shared' && !surprise) await publish(env, coupleId, 'celebration.updated', userId, { celebrationId: id });
    const row = await loadCelebration(env, id, coupleId, userId);
    return c.json(await celebrationDetail(env, row, userId), 201);
  });

  register(app, { method: 'post', path: '/life/celebrations/from-template', summary: 'Create a celebration from an original template with suggested tasks, menu and decoration notes', auth: 'couple', body: lifeCelebrationFromTemplateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeCelebrationFromTemplateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const tplRow = await first<Record<string, unknown>>(env, "SELECT * FROM celebration_templates WHERE key=? AND status='published'", input.templateKey);
    if (!tplRow) throw notFound();
    const tpl = parseJson<typeof celebrationTemplates[number]>(tplRow.payload as string, celebrationTemplates[0]!);
    const surprise = Boolean(input.surprise);
    const visibility = surprise ? 'private' : (input.visibility ?? 'shared');
    const id = uid(); const now = Date.now();
    const title = input.title?.trim() || tpl.title;
    await run(env, `INSERT INTO celebrations (id,couple_id,owner_id,title,type,theme,event_date,time_zone,menu_notes,decoration_notes,invitation_notes,budget_minor,currency,visibility,surprise,template_key,notes,status,version,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,NULL,NULL,?,?,?,?,?, 'planning',1,?,?,?)`,
      id, coupleId, userId, title.slice(0, 180), tpl.type, tpl.theme.mood, input.eventDate ?? null, await timeZoneOf(env, userId),
      tpl.menuIdeas.join('\n') || null, tpl.decorationIdeas.join('\n') || null, input.currency ?? null, visibility, surprise ? 1 : 0, tpl.key, tpl.description, userId, now, now);
    const taskTitles = [...new Set([...tpl.suggestedTasks, ...tpl.checklist])];
    for (const [index, taskTitle] of taskTitles.entries()) {
      await run(env, "INSERT INTO celebration_tasks (id,celebration_id,couple_id,title,stage,category,status,position,created_at,updated_at) VALUES (?,?,?,?,?,'planning','open',?,?,?)", uid(), id, coupleId, taskTitle.slice(0, 200), 'Preparation', index, now, now);
    }
    if (visibility === 'shared' && !surprise) await publish(env, coupleId, 'celebration.updated', userId, { celebrationId: id });
    return c.json({ ...(await celebrationDetail(env, await loadCelebration(env, id, coupleId, userId), userId)), templateKey: tpl.key, createdTasks: taskTitles.length }, 201);
  });

  register(app, { method: 'get', path: '/life/celebrations/:id', summary: 'One authorized celebration with tasks, manual guest list and linked gift ideas', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadCelebration(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await celebrationDetail(c.env, row, c.get('userId')));
  });

  register(app, { method: 'patch', path: '/life/celebrations/:id', summary: 'Edit a celebration. Surprise plans can never be made shared without turning surprise mode off.', auth: 'couple', body: lifeCelebrationUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeCelebrationUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const row = await loadCelebration(env, c.req.param('id')!, c.get('coupleId'), userId);
    if ((row.surprise || row.visibility === 'private') && row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the owner can edit this private celebration');
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This celebration changed on another device');
    const surprise = input.surprise === undefined ? Boolean(row.surprise) : input.surprise;
    let visibility = input.visibility ?? row.visibility;
    if (surprise) visibility = 'private';
    if (row.surprise && !surprise && visibility === 'shared') visibility = 'private';
    await run(env, `UPDATE celebrations SET title=?, type=?, theme=?, event_date=?, start_time=?, end_time=?, time_zone=?, location_label=?, menu_notes=?, decoration_notes=?, invitation_notes=?, budget_minor=?, currency=?, visibility=?, surprise=?, notes=?, status=?, updated_at=?, version=version+1 WHERE id=?`,
      input.title ?? row.title, input.type ?? row.type, input.theme !== undefined ? input.theme : row.theme, input.eventDate !== undefined ? input.eventDate : row.event_date,
      input.startTime !== undefined ? input.startTime : row.start_time, input.endTime !== undefined ? input.endTime : row.end_time,
      input.timeZone ?? row.time_zone, input.locationLabel !== undefined ? input.locationLabel : row.location_label,
      input.menuNotes !== undefined ? input.menuNotes : row.menu_notes, input.decorationNotes !== undefined ? input.decorationNotes : row.decoration_notes,
      input.invitationNotes !== undefined ? input.invitationNotes : row.invitation_notes, input.budgetMinor !== undefined ? input.budgetMinor : row.budget_minor,
      input.currency !== undefined ? input.currency : row.currency, visibility, surprise ? 1 : 0, input.notes !== undefined ? input.notes : row.notes,
      input.status ?? row.status, Date.now(), row.id);
    if (visibility === 'shared' && !surprise) await publish(env, row.couple_id, 'celebration.updated', userId, { celebrationId: row.id });
    return c.json(await celebrationDetail(env, await loadCelebration(env, row.id, row.couple_id, userId), userId));
  });

  register(app, { method: 'delete', path: '/life/celebrations/:id', summary: 'Delete a celebration you own or a shared celebration (owner only for surprise/private)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadCelebration(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if ((row.surprise || row.visibility === 'private') && row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the owner can delete this private celebration');
    await run(c.env, 'UPDATE celebrations SET deleted_at=?, updated_at=? WHERE id=?', Date.now(), Date.now(), row.id);
    if (!row.surprise) await publish(c.env, row.couple_id, 'celebration.updated', c.get('userId'), { celebrationId: row.id, deleted: true });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/celebrations/:id/tasks', summary: 'Add a preparation task to a celebration', auth: 'couple', body: lifeCelebrationTaskSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeCelebrationTaskSchema);
    const row = await loadCelebration(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (input.title === undefined) throw new ApiError(400, 'validation_failed', 'Task title is required');
    const id = uid(); const now = Date.now(); const pos = input.position ?? ((await first<{ p: number | null }>(c.env, 'SELECT MAX(position) AS p FROM celebration_tasks WHERE celebration_id=?', row.id))?.p ?? -1) + 1;
    await run(c.env, 'INSERT INTO celebration_tasks (id,celebration_id,couple_id,title,stage,category,due_date,status,assignee_id,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      id, row.id, row.couple_id, input.title, input.stage ?? null, input.category ?? 'planning', input.dueDate ?? null, input.status ?? 'open', input.assigneeId ?? null, pos, now, now);
    return c.json({ id, celebrationId: row.id, title: input.title, status: input.status ?? 'open', dueDate: input.dueDate ?? null, position: pos }, 201);
  });

  register(app, { method: 'patch', path: '/life/celebrations/:id/tasks/:taskId', summary: 'Update or complete a celebration task', auth: 'couple', body: lifeCelebrationTaskSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeCelebrationTaskSchema);
    const env = c.env; const row = await loadCelebration(env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const task = await first<Record<string, unknown>>(env, 'SELECT * FROM celebration_tasks WHERE id=? AND celebration_id=?', c.req.param('taskId')!, row.id);
    if (!task) throw notFound();
    await run(env, 'UPDATE celebration_tasks SET title=?, stage=?, category=?, due_date=?, status=?, assignee_id=?, position=?, updated_at=? WHERE id=?',
      input.title ?? task.title, input.stage !== undefined ? input.stage : task.stage, input.category ?? task.category,
      input.dueDate !== undefined ? input.dueDate : task.due_date, input.status ?? task.status,
      input.assigneeId !== undefined ? input.assigneeId : task.assignee_id, input.position ?? task.position, Date.now(), task.id);
    return c.json({ id: task.id, title: input.title ?? task.title, status: input.status ?? task.status, dueDate: input.dueDate !== undefined ? input.dueDate : task.due_date });
  });

  register(app, { method: 'post', path: '/life/celebrations/:id/guests', summary: 'Add a guest manually. No external invitations are sent and contacts are not uploaded.', auth: 'couple', body: lifeCelebrationGuestSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeCelebrationGuestSchema);
    const env = c.env; const row = await loadCelebration(env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const id = uid(); const now = Date.now();
    await run(env, 'INSERT INTO celebration_guest_records (id,celebration_id,couple_id,name,relationship,contact_note,rsvp,dietary_note,plus_ones,notes,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id, row.id, row.couple_id, input.name, input.relationship ?? null, input.contactNote ?? null, input.rsvp ?? 'invited', input.dietaryNote ?? null, input.plusOnes ?? 0, input.notes ?? null, c.get('userId'), now, now);
    return c.json({ id, celebrationId: row.id, name: input.name, rsvp: input.rsvp ?? 'invited', plusOnes: input.plusOnes ?? 0 }, 201);
  });

  register(app, { method: 'patch', path: '/life/celebrations/:id/guests/:guestId', summary: 'Update a manually entered guest record or RSVP note', auth: 'couple', body: lifeCelebrationGuestSchema.partial() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeCelebrationGuestSchema.partial());
    const env = c.env; const row = await loadCelebration(env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const guest = await first<Record<string, unknown>>(env, 'SELECT * FROM celebration_guest_records WHERE id=? AND celebration_id=?', c.req.param('guestId')!, row.id);
    if (!guest) throw notFound();
    await run(env, 'UPDATE celebration_guest_records SET name=?, relationship=?, contact_note=?, rsvp=?, dietary_note=?, plus_ones=?, notes=?, updated_at=? WHERE id=?',
      input.name ?? guest.name, input.relationship !== undefined ? input.relationship : guest.relationship, input.contactNote !== undefined ? input.contactNote : guest.contact_note,
      input.rsvp ?? guest.rsvp, input.dietaryNote !== undefined ? input.dietaryNote : guest.dietary_note, input.plusOnes ?? guest.plus_ones,
      input.notes !== undefined ? input.notes : guest.notes, Date.now(), guest.id);
    return c.json({ id: guest.id, rsvp: input.rsvp ?? guest.rsvp, updated: true });
  });

  register(app, { method: 'delete', path: '/life/celebrations/:id/guests/:guestId', summary: 'Remove a manual guest record', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadCelebration(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    await run(c.env, 'DELETE FROM celebration_guest_records WHERE id=? AND celebration_id=? AND couple_id=?', c.req.param('guestId')!, row.id, row.couple_id);
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/celebrations/:id/calendar-event', summary: 'Add a celebration to the calendar. Surprise plans create a private event with no shared notifications.', auth: 'couple', body: z.object({ startAt: z.number().int().min(0), endAt: z.number().int().min(0), title: z.string().trim().max(160).optional() }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ startAt: z.number().int().min(0), endAt: z.number().int().min(0), title: z.string().trim().max(160).optional() }));
    if (input.endAt <= input.startAt) throw new ApiError(400, 'validation_failed', 'End must be after start');
    const env = c.env; const userId = c.get('userId'); const row = await loadCelebration(env, c.req.param('id')!, c.get('coupleId'), userId);
    const tz = await timeZoneOf(env, userId); const calendarId = await ensureDefaultCalendar(env, row.couple_id, userId, tz);
    const now = Date.now(); const eventId = uid();
    const shared = !row.surprise && row.visibility === 'shared';
    const title = input.title?.trim() || row.title;
    await run(env, `INSERT INTO calendar_events (id,couple_id,calendar_id,owner_id,created_by,updated_by,title,description,starts_at,ends_at,all_day,time_zone,location,category,custom_category,color,visibility,source,status,version,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,0,?,?,?,NULL,NULL,?,'noor','confirmed',1,?,?)`,
      eventId, row.couple_id, calendarId, userId, userId, userId, title.slice(0, 160), `Celebration: ${row.type}`, input.startAt, input.endAt, tz,
      shared ? row.location_label : null, row.type === 'anniversary' ? 'anniversary' : 'family', shared ? 'shared' : 'private', now, now);
    if (shared && c.get('partnerId')) {
      await run(env, "INSERT INTO calendar_event_participants (id,event_id,couple_id,user_id,status,invited_by,created_at,updated_at) VALUES (?,?,?,?,'invited',?,?,?)", uid(), eventId, row.couple_id, c.get('partnerId'), userId, now, now);
      await publish(env, row.couple_id, 'calendar.event.created', userId, { eventId, shared: true });
    }
    await run(env, 'INSERT OR IGNORE INTO resource_relationships (id,couple_id,source_type,source_id,target_type,target_id,relationship_type,owner_id,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', uid(), row.couple_id, 'celebration', row.id, 'calendar_event', eventId, 'scheduled_as', userId, userId, now);
    return c.json({ celebrationId: row.id, eventId, startAt: input.startAt, endAt: input.endAt, visibility: shared ? 'shared' : 'private' }, 201);
  });

  /* ---------------------------------------------------------------- Anniversary planning ------ */
  register(app, { method: 'get', path: '/life/anniversaries', summary: 'Anniversary plans and countdowns. Private surprise plans are visible only to their creator.', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, "SELECT * FROM anniversary_plans WHERE couple_id=? AND deleted_at IS NULL AND ((surprise=1 AND owner_id=?) OR (surprise=0 AND (visibility='shared' OR owner_id=?))) ORDER BY COALESCE(anniversary_date,'9999-12-31') LIMIT 60", c.get('coupleId'), c.get('userId'), c.get('userId'));
    const { date: today } = await todayFor(c.env, c.get('userId'));
    return c.json({
      items: rows.map((r) => {
        const daysUntil = r.anniversary_date ? Math.round((Date.parse(`${String(r.anniversary_date)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) : null;
        return { id: r.id, title: r.title, anniversaryDate: r.anniversary_date, visibility: r.surprise ? 'private' : r.visibility, surprise: Boolean(r.surprise), countdownEnabled: Boolean(r.countdown_enabled), reminderDaysBefore: r.reminder_days_before, celebrationId: r.celebration_id, daysUntil, version: r.version, updatedAt: r.updated_at, mine: r.owner_id === c.get('userId') };
      }),
      privacyNote: 'Surprise plans are private to their creator and excluded from shared dashboards, notifications, search, exports and realtime events.',
    });
  });

  register(app, { method: 'post', path: '/life/anniversaries', summary: 'Create an anniversary plan (private or shared) with optional private reminder', auth: 'couple', body: lifeAnniversaryCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeAnniversaryCreateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const surprise = input.surprise ?? false;
    const visibility = surprise ? 'private' : (input.visibility ?? 'private');
    if (input.celebrationId) {
      const cel = await first<{ id: string }>(env, 'SELECT id FROM celebrations WHERE id=? AND couple_id=? AND deleted_at IS NULL', input.celebrationId, coupleId);
      if (!cel) throw new ApiError(400, 'validation_failed', 'That celebration is not available');
    }
    const id = uid(); const now = Date.now();
    await run(env, `INSERT INTO anniversary_plans (id,couple_id,celebration_id,owner_id,title,anniversary_date,visibility,surprise,private_notes,reservation_notes,surprise_notes,countdown_enabled,reminder_days_before,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, coupleId, input.celebrationId ?? null, userId, input.title, input.anniversaryDate ?? null, visibility, surprise ? 1 : 0,
      input.privateNotes ?? null, input.reservationNotes ?? null, input.surpriseNotes ?? null,
      input.countdownEnabled === false ? 0 : 1, input.reminderDaysBefore ?? 30, now, now);
    if (input.anniversaryDate && !surprise) await scheduleAnniversaryReminder(env, coupleId, userId, id, input.title, input.anniversaryDate, input.reminderDaysBefore ?? 30);
    return c.json({ id, title: input.title, anniversaryDate: input.anniversaryDate ?? null, visibility, surprise, reminderScheduled: Boolean(input.anniversaryDate && !surprise) }, 201);
  });

  register(app, { method: 'get', path: '/life/anniversaries/:id', summary: 'Anniversary plan detail with countdown and optional preparation suggestions', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<Record<string, unknown>>(c.env, "SELECT * FROM anniversary_plans WHERE id=? AND couple_id=? AND deleted_at IS NULL AND ((surprise=1 AND owner_id=?) OR (surprise=0 AND (visibility='shared' OR owner_id=?)))", c.req.param('id')!, c.get('coupleId'), c.get('userId'), c.get('userId'));
    if (!row) throw notFound();
    const { date: today } = await todayFor(c.env, c.get('userId'));
    const daysUntil = row.anniversary_date ? Math.round((Date.parse(`${String(row.anniversary_date)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) : null;
    const preparation = daysUntil !== null ? anniversaryPreparationPlan(daysUntil, { shared: row.visibility === 'shared' && !row.surprise, surprise: Boolean(row.surprise) }) : null;
    const gifts = await all<Record<string, unknown>>(c.env, "SELECT * FROM gift_ideas WHERE couple_id=? AND occasion='anniversary' AND deleted_at IS NULL AND ((visibility='shared' AND surprise=0) OR owner_id=?) ORDER BY created_at DESC LIMIT 20", c.get('coupleId'), c.get('userId'));
    return c.json({
      id: row.id, title: row.title, anniversaryDate: row.anniversary_date, visibility: row.surprise ? 'private' : row.visibility,
      surprise: Boolean(row.surprise), privateNotes: row.private_notes, reservationNotes: row.reservation_notes, surpriseNotes: row.surprise_notes,
      countdownEnabled: Boolean(row.countdown_enabled), reminderDaysBefore: row.reminder_days_before, celebrationId: row.celebration_id,
      daysUntil, preparation, giftIdeas: gifts.map(giftDto), version: row.version, updatedAt: row.updated_at,
      privacy: 'Surprise details are never sent in notifications, shared dashboards or realtime events. No gifts are purchased automatically.',
    });
  });

  register(app, { method: 'patch', path: '/life/anniversaries/:id', summary: 'Edit an anniversary plan (owner only for private/surprise plans)', auth: 'couple', body: lifeAnniversaryUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeAnniversaryUpdateSchema);
    const env = c.env; const userId = c.get('userId');
    const row = await first<Record<string, unknown>>(env, 'SELECT * FROM anniversary_plans WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    const visible = row.surprise ? row.owner_id === userId : (row.visibility === 'shared' || row.owner_id === userId);
    if (!visible) throw notFound();
    if ((row.surprise || row.visibility !== 'shared') && row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the owner can edit this anniversary plan');
    const surprise = input.surprise === undefined ? Boolean(row.surprise) : input.surprise;
    let visibility = input.visibility ?? row.visibility;
    if (surprise) visibility = 'private';
    await run(env, `UPDATE anniversary_plans SET title=?, anniversary_date=?, visibility=?, surprise=?, private_notes=?, reservation_notes=?, surprise_notes=?, countdown_enabled=?, reminder_days_before=?, updated_at=? WHERE id=?`,
      input.title ?? row.title, input.anniversaryDate !== undefined ? input.anniversaryDate : row.anniversary_date, visibility, surprise ? 1 : 0,
      input.privateNotes !== undefined ? input.privateNotes : row.private_notes, input.reservationNotes !== undefined ? input.reservationNotes : row.reservation_notes,
      input.surpriseNotes !== undefined ? input.surpriseNotes : row.surprise_notes, input.countdownEnabled === undefined ? row.countdown_enabled : input.countdownEnabled ? 1 : 0,
      input.reminderDaysBefore ?? row.reminder_days_before, Date.now(), row.id);
    if (visibility === 'shared' && !surprise) await publish(env, String(row.couple_id), 'celebration.updated', userId, { anniversaryId: String(row.id) });
    return c.json({ id: row.id, title: input.title ?? row.title, visibility, surprise, updated: true });
  });

  register(app, { method: 'delete', path: '/life/anniversaries/:id', summary: 'Delete an anniversary plan and cancel its private reminder', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId');
    const row = await first<Record<string, unknown>>(env, 'SELECT * FROM anniversary_plans WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.owner_id !== userId && row.surprise) throw notFound();
    await run(env, 'UPDATE anniversary_plans SET deleted_at=?, updated_at=? WHERE id=?', Date.now(), Date.now(), row.id);
    await run(env, "UPDATE life_reminders SET status='cancelled', next_trigger_at=NULL, updated_at=? WHERE source_type='anniversary' AND source_id=? AND status='active'", Date.now(), row.id);
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Gift Organizer ------ */
  register(app, { method: 'get', path: '/life/gifts', summary: 'Gift ideas and plans. Private surprise gifts are visible only to their creator.', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ status: z.string().max(30).optional(), occasion: z.string().max(30).optional(), recipientKind: z.string().max(20).optional(), limit: z.coerce.number().int().min(1).max(100).default(50) }), c.req.query());
    const where = ['couple_id=?', 'deleted_at IS NULL', "((surprise=1 AND owner_id=?) OR (surprise=0 AND (visibility='shared' OR owner_id=?)))"];
    const args: unknown[] = [c.get('coupleId'), c.get('userId'), c.get('userId')];
    if (q.status) { where.push('purchase_status=?'); args.push(q.status); }
    if (q.occasion) { where.push('occasion=?'); args.push(q.occasion); }
    if (q.recipientKind) { where.push('recipient_kind=?'); args.push(q.recipientKind); }
    const gifts = await all<Record<string, unknown>>(c.env, `SELECT * FROM gift_ideas WHERE ${where.join(' AND ')} ORDER BY COALESCE(estimated_budget_minor,0) DESC, created_at DESC LIMIT ?`, ...args, q.limit);
    const plans = await all<Record<string, unknown>>(c.env, "SELECT p.* FROM gift_plans p LEFT JOIN gift_ideas g ON g.id=p.gift_idea_id WHERE p.couple_id=? AND p.deleted_at IS NULL AND ((p.surprise=1 AND p.owner_id=?) OR (p.surprise=0 AND (p.visibility='shared' OR p.owner_id=?))) ORDER BY COALESCE(p.planned_date,'9999-12-31') LIMIT 100", c.get('coupleId'), c.get('userId'), c.get('userId'));
    return c.json({
      items: gifts.map(giftDto), statuses: giftStatuses, occasions: giftOccasions,
      plans: plans.map((p) => ({ id: p.id, giftIdeaId: p.gift_idea_id, celebrationId: p.celebration_id, plannedDate: p.planned_date, budgetMinor: p.budget_minor, currency: p.currency, status: p.status, wrappingNotes: p.wrapping_notes, deliveryNotes: p.delivery_notes, reminderAt: p.reminder_at, visibility: p.surprise ? 'private' : p.visibility, surprise: Boolean(p.surprise) })),
      notice: 'No affiliate links, commercial recommendations or automatic purchases. Product links are entered by you and never opened automatically.',
    });
  });

  register(app, { method: 'post', path: '/life/gifts', summary: 'Save a gift idea. Private surprise ideas are forced private to the creator.', auth: 'couple', body: lifeGiftCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeGiftCreateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const surprise = Boolean(input.surprise);
    const visibility = surprise ? 'private' : (input.visibility ?? 'private');
    if (input.recipientContactId) {
      const contact = await first<{ id: string }>(env, "SELECT id FROM family_contacts WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", input.recipientContactId, coupleId, userId);
      if (!contact) throw new ApiError(400, 'validation_failed', 'That family contact is not available');
    }
    if (input.celebrationId) {
      const cel = await first<CelebrationRow>(env, 'SELECT * FROM celebrations WHERE id=? AND couple_id=? AND deleted_at IS NULL', input.celebrationId, coupleId);
      if (!cel || !celebrationVisible(cel, userId)) throw new ApiError(400, 'validation_failed', 'That celebration is not available');
    }
    const id = uid(); const now = Date.now();
    await run(env, `INSERT INTO gift_ideas (id,couple_id,owner_id,recipient_kind,recipient_label,recipient_contact_id,celebration_id,occasion,title,description,product_url,estimated_budget_minor,currency,purchase_status,purchase_price_minor,delivery_notes,wrapping_task,wrapping_done,personal_message,visibility,surprise,version,created_by,notes,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?,?)`,
      id, coupleId, userId, input.recipientKind ?? 'family', input.recipientLabel ?? null, input.recipientContactId ?? null, input.celebrationId ?? null,
      input.occasion ?? 'custom', input.title, input.description ?? null, input.productUrl ?? null, input.estimatedBudgetMinor ?? null,
      input.currency ?? null, input.purchaseStatus ?? 'idea', input.purchasePriceMinor ?? null, input.deliveryNotes ?? null,
      input.wrappingTask ?? null, input.wrappingDone ? 1 : 0, input.personalMessage ?? null, visibility, surprise ? 1 : 0, userId, input.notes ?? null, now, now);
    return c.json(giftDto((await loadGift(env, id, coupleId, userId))), 201);
  });

  register(app, { method: 'patch', path: '/life/gifts/:id', summary: 'Update a gift idea and its wrapping/purchase status', auth: 'couple', body: lifeGiftUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeGiftUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const row = await loadGift(env, c.req.param('id')!, c.get('coupleId'), userId);
    if ((row.surprise || row.visibility !== 'shared') && row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the owner can edit this private gift idea');
    const surprise = input.surprise === undefined ? Boolean(row.surprise) : input.surprise;
    let visibility = input.visibility ?? row.visibility;
    if (surprise) visibility = 'private';
    await run(env, `UPDATE gift_ideas SET recipient_kind=?, recipient_label=?, recipient_contact_id=?, celebration_id=?, occasion=?, title=?, description=?, product_url=?, estimated_budget_minor=?, currency=?, purchase_status=?, purchase_price_minor=?, delivery_notes=?, wrapping_task=?, wrapping_done=?, personal_message=?, visibility=?, surprise=?, notes=?, updated_at=?, version=version+1 WHERE id=?`,
      input.recipientKind ?? row.recipient_kind, input.recipientLabel !== undefined ? input.recipientLabel : row.recipient_label,
      input.recipientContactId !== undefined ? input.recipientContactId : row.recipient_contact_id, input.celebrationId !== undefined ? input.celebrationId : row.celebration_id,
      input.occasion ?? row.occasion, input.title ?? row.title, input.description !== undefined ? input.description : row.description,
      input.productUrl !== undefined ? input.productUrl : row.product_url, input.estimatedBudgetMinor !== undefined ? input.estimatedBudgetMinor : row.estimated_budget_minor,
      input.currency !== undefined ? input.currency : row.currency, input.purchaseStatus ?? row.purchase_status,
      input.purchasePriceMinor !== undefined ? input.purchasePriceMinor : row.purchase_price_minor, input.deliveryNotes !== undefined ? input.deliveryNotes : row.delivery_notes,
      input.wrappingTask !== undefined ? input.wrappingTask : row.wrapping_task, input.wrappingDone === undefined ? row.wrapping_done : input.wrappingDone ? 1 : 0,
      input.personalMessage !== undefined ? input.personalMessage : row.personal_message, visibility, surprise ? 1 : 0,
      input.notes !== undefined ? input.notes : row.notes, Date.now(), row.id);
    return c.json(giftDto((await loadGift(env, row.id as string, String(row.couple_id), userId))));
  });

  register(app, { method: 'delete', path: '/life/gifts/:id', summary: 'Delete a gift idea you own', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadGift(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the owner can delete this gift idea');
    await run(c.env, 'UPDATE gift_ideas SET deleted_at=?, updated_at=? WHERE id=?', Date.now(), Date.now(), row.id);
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/gifts/plans', summary: 'Create a gift plan with budget, wrapping tasks and reminder time', auth: 'couple', body: lifeGiftPlanSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeGiftPlanSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    if (input.giftIdeaId) await loadGift(env, input.giftIdeaId, coupleId, userId);
    const surprise = Boolean(input.surprise);
    const visibility = surprise ? 'private' : (input.visibility ?? 'private');
    const id = uid(); const now = Date.now();
    await run(env, 'INSERT INTO gift_plans (id,couple_id,owner_id,gift_idea_id,celebration_id,planned_date,budget_minor,currency,status,wrapping_notes,delivery_notes,reminder_at,visibility,surprise,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id, coupleId, userId, input.giftIdeaId ?? null, input.celebrationId ?? null, input.plannedDate ?? null, input.budgetMinor ?? null, input.currency ?? null,
      input.status ?? 'planned', input.wrappingNotes ?? null, input.deliveryNotes ?? null, input.reminderAt ?? null, visibility, surprise ? 1 : 0, now, now);
    if (input.reminderAt) {
      await run(env, `INSERT INTO life_reminders (id,couple_id,owner_id,created_by,title,body,category,source_type,source_id,kind,due_at,time_zone,status,next_trigger_at,created_at,updated_at)
        VALUES (?,?,?,?,?,?,'family','gift_plan',?,'one_time',?,?,'active',?,?,?)`,
        uid(), coupleId, userId, userId, 'Gift planning reminder', 'A gift plan you saved has a reminder. Details stay private to you.', id, input.reminderAt, await timeZoneOf(env, userId), input.reminderAt, now, now);
    }
    return c.json({ id, giftIdeaId: input.giftIdeaId ?? null, plannedDate: input.plannedDate ?? null, status: input.status ?? 'planned', visibility, surprise }, 201);
  });

  register(app, { method: 'patch', path: '/life/gifts/plans/:id', summary: 'Update a gift plan status or notes', auth: 'couple', body: lifeGiftPlanSchema.partial() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeGiftPlanSchema.partial());
    const env = c.env; const userId = c.get('userId');
    const row = await first<Record<string, unknown>>(env, 'SELECT * FROM gift_plans WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if ((row.surprise || row.visibility !== 'shared') && row.owner_id !== userId) throw notFound();
    await run(env, 'UPDATE gift_plans SET planned_date=?, budget_minor=?, currency=?, status=?, wrapping_notes=?, delivery_notes=?, reminder_at=?, updated_at=? WHERE id=?',
      input.plannedDate !== undefined ? input.plannedDate : row.planned_date, input.budgetMinor !== undefined ? input.budgetMinor : row.budget_minor,
      input.currency !== undefined ? input.currency : row.currency, input.status ?? row.status,
      input.wrappingNotes !== undefined ? input.wrappingNotes : row.wrapping_notes, input.deliveryNotes !== undefined ? input.deliveryNotes : row.delivery_notes,
      input.reminderAt !== undefined ? input.reminderAt : row.reminder_at, Date.now(), row.id);
    return c.json({ id: row.id, status: input.status ?? row.status, updated: true });
  });

  /* ---------------------------------------------------------------- Emergency information ------ */
  register(app, { method: 'get', path: '/life/emergency', summary: 'Optional emergency contacts, service providers, insurance references and instructions (private or explicitly shared)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const [contacts, records] = await Promise.all([
      all<Record<string, unknown>>(c.env, "SELECT * FROM emergency_contacts WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY priority, name", c.get('coupleId'), c.get('userId')),
      all<Record<string, unknown>>(c.env, "SELECT * FROM emergency_records WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY sort_order, title", c.get('coupleId'), c.get('userId')),
    ]);
    return c.json({
      contacts: contacts.map((r) => ({ id: r.id, name: r.name, relationship: r.relationship, contactNote: r.contact_note, priority: r.priority, notes: r.notes, visibility: r.visibility, mine: r.owner_id === c.get('userId'), offlineAvailable: true, version: r.version })),
      records: records.map((r) => ({ id: r.id, kind: r.kind, title: r.title, providerName: r.provider_name, referenceNote: r.reference_note, contactNote: r.contact_note, addressNote: r.address_note, documentLocation: r.document_location, instructions: r.instructions, visibility: r.visibility, mine: r.owner_id === c.get('userId'), offlineAvailable: Boolean(r.offline_available), sortOrder: r.sort_order, version: r.version })),
      notice: 'NOOR Together is not an emergency response service and never contacts anyone automatically. For real emergencies contact local emergency services directly. Store only what you choose; avoid unnecessary medical information.',
      offlineNote: 'Authorized entries can be cached for offline access on your device through the mobile app cache. Shared entries are visible only to your spouse while your couple space is active.',
    });
  });

  register(app, { method: 'post', path: '/life/emergency/contacts', summary: 'Add an emergency contact record manually (private by default)', auth: 'couple', body: lifeEmergencyContactSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeEmergencyContactSchema);
    const id = uid(); const now = Date.now();
    await run(c.env, 'INSERT INTO emergency_contacts (id,couple_id,owner_id,name,relationship,contact_note,priority,notes,visibility,version,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,1,?,?)',
      id, c.get('coupleId'), c.get('userId'), input.name, input.relationship ?? null, input.contactNote ?? null, input.priority ?? 0, input.notes ?? null, input.visibility ?? 'private', now, now);
    return c.json({ id, name: input.name, visibility: input.visibility ?? 'private', contactNote: input.contactNote ?? null }, 201);
  });

  register(app, { method: 'patch', path: '/life/emergency/contacts/:id', summary: 'Edit your emergency contact record', auth: 'couple', body: lifeEmergencyContactSchema.partial() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeEmergencyContactSchema.partial());
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM emergency_contacts WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.visibility === 'private' && row.owner_id !== c.get('userId')) throw notFound();
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the owner can edit this contact');
    await run(c.env, 'UPDATE emergency_contacts SET name=?, relationship=?, contact_note=?, priority=?, notes=?, visibility=?, updated_at=?, version=version+1 WHERE id=?',
      input.name ?? row.name, input.relationship !== undefined ? input.relationship : row.relationship,
      input.contactNote !== undefined ? input.contactNote : row.contact_note, input.priority ?? row.priority,
      input.notes !== undefined ? input.notes : row.notes, input.visibility ?? row.visibility, Date.now(), row.id);
    return c.json({ id: row.id, updated: true, visibility: input.visibility ?? row.visibility });
  });

  register(app, { method: 'delete', path: '/life/emergency/contacts/:id', summary: 'Delete your emergency contact record (revokes shared access)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<{ owner_id: string }>(c.env, 'SELECT owner_id FROM emergency_contacts WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the owner can delete this contact');
    await run(c.env, 'UPDATE emergency_contacts SET deleted_at=?, updated_at=? WHERE id=?', Date.now(), Date.now(), c.req.param('id')!);
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/emergency/records', summary: 'Add an emergency reference record or instruction (private by default)', auth: 'couple', body: lifeEmergencyRecordSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeEmergencyRecordSchema);
    const id = uid(); const now = Date.now();
    await run(c.env, `INSERT INTO emergency_records (id,couple_id,owner_id,kind,title,provider_name,reference_note,contact_note,address_note,document_location,instructions,visibility,offline_available,sort_order,version,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)`,
      id, c.get('coupleId'), c.get('userId'), input.kind ?? 'other', input.title, input.providerName ?? null, input.referenceNote ?? null,
      input.contactNote ?? null, input.addressNote ?? null, input.documentLocation ?? null, input.instructions ?? null,
      input.visibility ?? 'private', input.offlineAvailable === false ? 0 : 1, input.sortOrder ?? 0, now, now);
    return c.json({ id, title: input.title, kind: input.kind ?? 'other', visibility: input.visibility ?? 'private' }, 201);
  });

  register(app, { method: 'patch', path: '/life/emergency/records/:id', summary: 'Edit your emergency reference record', auth: 'couple', body: lifeEmergencyRecordSchema.partial() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeEmergencyRecordSchema.partial());
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM emergency_records WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.visibility === 'private' && row.owner_id !== c.get('userId')) throw notFound();
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the owner can edit this record');
    await run(c.env, `UPDATE emergency_records SET kind=?, title=?, provider_name=?, reference_note=?, contact_note=?, address_note=?, document_location=?, instructions=?, visibility=?, offline_available=?, sort_order=?, updated_at=?, version=version+1 WHERE id=?`,
      input.kind ?? row.kind, input.title ?? row.title, input.providerName !== undefined ? input.providerName : row.provider_name,
      input.referenceNote !== undefined ? input.referenceNote : row.reference_note, input.contactNote !== undefined ? input.contactNote : row.contact_note,
      input.addressNote !== undefined ? input.addressNote : row.address_note, input.documentLocation !== undefined ? input.documentLocation : row.document_location,
      input.instructions !== undefined ? input.instructions : row.instructions, input.visibility ?? row.visibility,
      input.offlineAvailable === undefined ? row.offline_available : input.offlineAvailable ? 1 : 0, input.sortOrder ?? row.sort_order, Date.now(), row.id);
    return c.json({ id: row.id, updated: true, visibility: input.visibility ?? row.visibility });
  });

  register(app, { method: 'delete', path: '/life/emergency/records/:id', summary: 'Delete your emergency reference record', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<{ owner_id: string }>(c.env, 'SELECT owner_id FROM emergency_records WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the owner can delete this record');
    await run(c.env, 'UPDATE emergency_records SET deleted_at=?, updated_at=? WHERE id=?', Date.now(), Date.now(), c.req.param('id')!);
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Advanced Family Organizer aggregate ------ */
  register(app, { method: 'get', path: '/life/family/organizer', summary: 'Expanded family organizer overview: important dates, visits, shared caregiving tasks, family projects, travel and gift planning authorized for you', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const { date: today } = await todayFor(env, userId);
    const [contacts, occasions, visits, tasks, projects, trips, gifts, sharedEmergency] = await Promise.all([
      all<Record<string, unknown>>(env, "SELECT id,name,relationship,birth_date,anniversary_date,visibility FROM family_contacts WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY name LIMIT 100", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT id,contact_id,title,occasion_type,occasion_date,yearly,visibility,reminder_enabled FROM family_occasions WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR created_by=?) ORDER BY occasion_date LIMIT 100", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT id,contact_id,title,planned_on,location_label,status FROM family_visits WHERE couple_id=? ORDER BY COALESCE(planned_on,'9999-12-31') LIMIT 30", coupleId),
      all<Record<string, unknown>>(env, "SELECT id,title,status,due_date FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND status NOT IN ('done','cancelled') AND scope='shared' AND visibility='shared' AND (category='family' OR category='caregiving') ORDER BY COALESCE(due_date,'9999-12-31') LIMIT 20", coupleId),
      all<Record<string, unknown>>(env, "SELECT id,title,category,status,target_date FROM life_projects WHERE couple_id=? AND deleted_at IS NULL AND status<>'archived' AND (visibility='shared' OR owner_id=?) AND category IN ('family_celebration','wedding_preparation','travel','household_improvement') ORDER BY updated_at DESC LIMIT 10", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT id,title,destination,start_date,end_date,status FROM trips WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status<>'cancelled' ORDER BY COALESCE(start_date,'9999-12-31') LIMIT 10", coupleId),
      all<Record<string, unknown>>(env, "SELECT id,title,occasion,purchase_status,recipient_label,visibility,surprise FROM gift_ideas WHERE couple_id=? AND deleted_at IS NULL AND ((visibility='shared' AND surprise=0) OR owner_id=?) ORDER BY created_at DESC LIMIT 20", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT id,name,relationship,contact_note FROM emergency_contacts WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' ORDER BY priority LIMIT 10", coupleId),
    ]);
    const upcoming = occasions.map((o) => ({ ...o, nextDate: nextOccurrence(String(o.occasion_date), Boolean(o.yearly), today) })).filter((o) => o.nextDate >= today).sort((a, b) => a.nextDate.localeCompare(b.nextDate)).slice(0, 15);
    return c.json({
      contacts: contacts.map((r) => ({ id: r.id, name: r.name, relationship: r.relationship, birthDate: r.birth_date, anniversaryDate: r.anniversary_date, visibility: r.visibility })),
      upcomingDates: upcoming, visits,
      sharedCaregivingTasks: tasks.map((t) => ({ id: t.id, title: t.title, status: t.status, dueDate: t.due_date })),
      familyProjects: projects, familyTravel: trips,
      giftPlanning: gifts.map((g) => ({ id: g.id, title: g.title, occasion: g.occasion, purchaseStatus: g.purchase_status, recipientLabel: g.recipient_label })),
      sharedEmergencyContacts: sharedEmergency.map((e) => ({ id: e.id, name: e.name, relationship: e.relationship, contactNote: e.contact_note })),
      notice: 'Focused on your linked couple. No additional family-member accounts are created, contacts are never uploaded automatically and third-party details stay private unless you explicitly share them.',
    });
  });
}

async function scheduleAnniversaryReminder(env: Env, coupleId: string, userId: string, planId: string, title: string, anniversaryDate: string, daysBefore: number): Promise<void> {
  const dueDate = addDaysIso(anniversaryDate, -daysBefore);
  const tz = await timeZoneOf(env, userId);
  const parsed = new Date(`${dueDate}T00:00:00Z`);
  const dueAt = zonedTimeToUtc(parsed.getUTCFullYear(), parsed.getUTCMonth() + 1, parsed.getUTCDate(), 9, 0, tz);
  const now = Date.now();
  await run(env, `INSERT INTO life_reminders (id,couple_id,owner_id,created_by,title,body,category,source_type,source_id,kind,due_at,time_zone,status,next_trigger_at,created_at,updated_at)
    VALUES (?,?,?,?,?,?,'family','anniversary',?,'one_time',?,?,'active',?,?,?)`,
    uid(), coupleId, userId, userId, `Prepare: ${title.slice(0, 100)}`, 'A private reminder for a date you are planning. Details are never shown to your spouse automatically.', planId, Math.max(now, dueAt), tz, Math.max(now, dueAt), now, now);
}
