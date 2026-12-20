/** Shared tasks, mutual assignment, household responsibilities/routines, inventory and maintenance. */
import { addRecurringPeriod, householdRoutineTemplates, householdTaskTemplates } from '@noor-together/life';
import {
  lifeHouseholdCategorySchema, lifeInventoryCreateSchema, lifeInventoryUpdateSchema, lifeMaintenanceCreateSchema,
  lifeMaintenanceUpdateSchema, lifeResponsibilityCompleteSchema, lifeResponsibilityCreateSchema, lifeResponsibilityUpdateSchema,
  lifeRoutineCompleteSchema, lifeRoutineCreateSchema, lifeRoutineUpdateSchema, lifeServiceRecordSchema, lifeTaskAssignmentRespondSchema,
  lifeTaskAssignmentSchema, lifeTaskCommentSchema, lifeTaskCreateSchema, lifeTaskListSchema, lifeTaskQuerySchema, lifeTaskSubtaskSchema,
  lifeTaskSubtaskUpdateSchema, lifeTaskUpdateSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { addActivity, parseJson, todayFor } from '../lib/life';
import { emitLifeEvent } from '../lib/intelligent-life';
import { register } from '../lib/router';

interface TaskRow {
  id: string; couple_id: string; title: string; description: string | null; notes: string | null; scope: string; visibility: string;
  category: string; priority: string; status: string; assignee_id: string | null; created_by: string | null; due_date: string | null;
  due_at: number | null; reminder_at: number | null; list_id: string | null; recurrence: string | null; recurrence_parent_id: string | null;
  position: number; done_at: number | null; completed_by: string | null; completed_at: number | null; deleted_at: number | null;
  version: number; created_at: number; updated_at: number;
}

function taskAccess(row: TaskRow, userId: string, partnerId: string | null): boolean {
  void partnerId;
  if (row.visibility === 'shared' && row.scope === 'shared') return true;
  return row.created_by === userId || row.assignee_id === userId;
}

async function taskDto(env: Env, row: TaskRow) {
  const [checklist, assignment, comments] = await Promise.all([
    all<{ id: string; title: string; done: number; position: number }>(env, 'SELECT id,title,done,position FROM task_checklist_items WHERE task_id=? ORDER BY position, created_at', row.id),
    first<{ id: string; to_user_id: string; status: string; note: string | null }>(env, "SELECT id,to_user_id,status,note FROM task_assignments WHERE task_id=? AND status='requested' ORDER BY created_at DESC LIMIT 1", row.id),
    first<{ n: number }>(env, 'SELECT COUNT(*) AS n FROM task_comments WHERE task_id=? AND deleted_at IS NULL', row.id),
  ]);
  return {
    id: row.id, title: row.title, description: row.description, notes: row.notes, scope: row.scope, visibility: row.visibility,
    category: row.category, priority: row.priority, status: row.status, assigneeId: row.assignee_id, createdBy: row.created_by,
    dueDate: row.due_date, dueAt: row.due_at, reminderAt: row.reminder_at, listId: row.list_id,
    recurrence: parseJson<unknown>(row.recurrence, null), parentTaskId: row.recurrence_parent_id, doneAt: row.done_at,
    completedBy: row.completed_by, completedAt: row.completed_at, position: row.position, version: row.version,
    checklist: checklist.map((x) => ({ id: x.id, title: x.title, done: Boolean(x.done), position: x.position })),
    pendingAssignment: assignment ? { id: assignment.id, toUserId: assignment.to_user_id, status: assignment.status, note: assignment.note } : null,
    commentsCount: comments?.n ?? 0, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

async function loadTask(env: Env, id: string, coupleId: string, userId: string, partnerId: string | null): Promise<TaskRow> {
  const row = await first<TaskRow>(env, 'SELECT * FROM shared_tasks WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
  if (!row || !taskAccess(row, userId, partnerId)) throw notFound();
  return row;
}

function nextDueFrom(cadence: string, currentDue: string | null, today: string, intervalDays: number | null, weekdays: number[] = []): string {
  const base = currentDue && currentDue >= today ? currentDue : today;
  if (cadence === 'custom_days') return addRecurringPeriod(base, 'custom_days', 1, intervalDays ?? 7);
  if (cadence === 'weekly' && weekdays.length) {
    const [y, m, d] = base.split('-').map(Number) as [number, number, number];
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const sorted = [...weekdays].sort((a, b) => a - b);
    const nextDow = sorted.find((w) => w > dow) ?? sorted[0]!;
    const delta = (nextDow - dow + 7) % 7 || 7;
    return addRecurringPeriod(base, 'custom_days', 1, delta);
  }
  if (cadence === 'biweekly') return addRecurringPeriod(base, 'biweekly');
  if (cadence === 'semi_annual') return addRecurringPeriod(base, 'semiannual');
  return addRecurringPeriod(base, cadence as 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual');
}

function responsibilityDto(r: Record<string, unknown>) {
  return {
    id: r.id, title: r.title, category: r.category, notes: r.notes, cadence: r.cadence, intervalDays: r.interval_days,
    weekdays: parseJson<number[]>(r.weekdays as string, []), assignedTo: r.assigned_to, rotationMode: r.rotation_mode,
    rotationUsers: parseJson<string[]>(r.rotation_users as string, []), rotationIndex: r.rotation_index, nextDueDate: r.next_due_date,
    lastCompletedAt: r.last_completed_at, lastCompletedBy: r.last_completed_by, reminderEnabled: Boolean(r.reminder_enabled),
    reminderTime: r.reminder_time, pausedUntil: r.paused_until, status: r.status, estimatedMinutes: r.estimated_minutes,
    version: r.version, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

function inventoryDto(row: Record<string, unknown>, userId: string) {
  const owner = row.owner_id === userId;
  return {
    id: row.id, name: row.name, category: row.category, photoMediaId: row.photo_media_id, purchaseDate: row.purchase_date,
    purchasePriceMinor: row.purchase_price_minor, currency: row.currency, warrantyExpiresOn: row.warranty_expires_on,
    serialNumber: owner ? row.serial_number : null, receiptMediaId: owner ? row.receipt_media_id : null,
    maintenanceNotes: row.maintenance_notes, locationLabel: row.location_label, ownership: row.ownership,
    visibility: row.visibility, mine: owner, version: row.version, updatedAt: row.updated_at,
  };
}

async function maintenanceDto(env: Env, row: Record<string, unknown>) {
  const records = await all<{ id: string; serviced_on: string; cost_minor: number | null; currency: string | null; provider: string | null; notes: string | null }>(env, 'SELECT id,serviced_on,cost_minor,currency,provider,notes FROM household_service_records WHERE maintenance_id=? ORDER BY serviced_on DESC', row.id);
  return {
    id: row.id, title: row.title, category: row.category, description: row.description, inventoryId: row.inventory_id,
    lastServiceDate: row.last_service_date, nextServiceDate: row.next_service_date, recurrence: row.recurrence,
    estimatedCostMinor: row.estimated_cost_minor, currency: row.currency, serviceProviderNotes: row.service_provider_notes,
    ownerId: row.owner_id, reminderEnabled: Boolean(row.reminder_enabled), status: row.status,
    records: records.map((r) => ({ id: r.id, servicedOn: r.serviced_on, costMinor: r.cost_minor, currency: r.currency, provider: r.provider, notes: r.notes })),
    version: row.version, updatedAt: row.updated_at,
  };
}

export function lifeTaskRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Task lists & categories ------ */
  register(app, { method: 'get', path: '/life/task-lists', summary: 'Shared and personal task lists', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env,
      "SELECT l.id,l.name,l.kind,l.color,l.position FROM task_lists l WHERE l.couple_id=? AND l.deleted_at IS NULL AND (l.kind='shared' OR l.owner_id=?) ORDER BY l.position,l.created_at",
      c.get('coupleId'), c.get('userId'));
    const counts = await all<{ list_id: string; n: number }>(c.env, "SELECT list_id,COUNT(*) AS n FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND status NOT IN ('done','cancelled') AND list_id IS NOT NULL GROUP BY list_id", c.get('coupleId'));
    const countMap = new Map(counts.map((x) => [x.list_id, x.n]));
    return c.json({ items: rows.map((r) => ({ id: r.id, name: r.name, kind: r.kind, color: r.color, position: r.position, openCount: countMap.get(String(r.id)) ?? 0 })) });
  });

  register(app, { method: 'post', path: '/life/task-lists', summary: 'Create a task list', auth: 'couple', body: lifeTaskListSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeTaskListSchema);
    const id = uid(); const now = Date.now();
    const kind = input.kind ?? 'shared';
    await run(c.env, 'INSERT INTO task_lists (id,couple_id,owner_id,name,kind,color,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), kind === 'personal' ? c.get('userId') : null, input.name, kind, input.color ?? '#286B68', input.position ?? 0, now, now);
    return c.json({ id, name: input.name, kind, color: input.color ?? '#286B68', position: input.position ?? 0 }, 201);
  });

  register(app, { method: 'get', path: '/life/task-categories', summary: 'Default and custom task categories', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ key: string; name: string; color: string; icon: string }>(c.env,
      'SELECT key,name,color,icon FROM task_categories WHERE couple_id IS NULL OR couple_id=? ORDER BY position', c.get('coupleId'));
    return c.json({ items: rows });
  });

  register(app, { method: 'post', path: '/life/household-categories', summary: 'Create a custom household category', auth: 'couple', body: lifeHouseholdCategorySchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeHouseholdCategorySchema);
    const existing = await first<{ id: string }>(c.env, 'SELECT id FROM life_household_categories WHERE couple_id=? AND key=?', c.get('coupleId'), input.key);
    if (existing) throw new ApiError(409, 'category_exists', 'That household category already exists');
    const id = uid();
    await run(c.env, 'INSERT INTO life_household_categories (id,couple_id,key,label,position,created_at) VALUES (?,?,?,?,100,?)', id, c.get('coupleId'), input.key, input.label, Date.now());
    return c.json({ key: input.key, label: input.label }, 201);
  });

  register(app, { method: 'get', path: '/life/household-categories', summary: 'Default and custom household categories', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ key: string; label: string; custom: number }>(c.env,
      'SELECT key,label,CASE WHEN couple_id IS NULL THEN 0 ELSE 1 END AS custom FROM life_household_categories WHERE couple_id IS NULL OR couple_id=? ORDER BY position', c.get('coupleId'));
    return c.json({ items: rows });
  });

  /* ---------------------------------------------------------------- Tasks ------ */
  register(app, { method: 'get', path: '/life/tasks', summary: 'Collaborative task views: today, upcoming, all, completed, board, category and assignee filters', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(lifeTaskQuerySchema, c.req.query());
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const { date: today } = await todayFor(env, userId);
    const where = ['couple_id=?', 'deleted_at IS NULL', "(created_by=? OR assignee_id=? OR (visibility='shared' AND scope='shared'))"];
    const args: unknown[] = [coupleId, userId, userId];
    if (q.scope) { where.push('scope=?'); args.push(q.scope); }
    if (q.category) { where.push('category=?'); args.push(q.category); }
    if (q.assigneeId) { where.push('assignee_id=?'); args.push(q.assigneeId); }
    if (q.listId) { where.push('list_id=?'); args.push(q.listId); }
    if (q.q) { where.push('(title LIKE ? OR COALESCE(description,\'\') LIKE ?)'); args.push(`%${q.q}%`, `%${q.q}%`); }
    if (q.view === 'completed') where.push("status IN ('done','cancelled')");
    else where.push("status NOT IN ('done','cancelled')");
    if (q.view === 'today') { where.push('(due_date=? OR (due_at IS NOT NULL AND due_at>=? AND due_at<?))'); const start = Date.parse(`${today}T00:00:00Z`); args.push(today, start - 14 * 3_600_000, start + 38 * 3_600_000); }
    if (q.view === 'upcoming') { where.push('(due_date>? OR (due_at IS NOT NULL AND due_at>?))'); args.push(today, Date.now()); }
    const offset = q.cursor ?? 0;
    const rows = await all<TaskRow>(env, `SELECT * FROM shared_tasks WHERE ${where.join(' AND ')} ORDER BY CASE priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END, COALESCE(due_date,'9999-12-31'), COALESCE(due_at,9999999999999), position, created_at DESC LIMIT ? OFFSET ?`, ...args, q.limit, offset);
    const total = await first<{ n: number }>(env, `SELECT COUNT(*) AS n FROM shared_tasks WHERE ${where.join(' AND ')}`, ...args);
    const items = await Promise.all(rows.map((row) => taskDto(env, row)));
    const next = offset + rows.length < (total?.n ?? 0) && rows.length === q.limit ? String(offset + rows.length) : null;
    return c.json({ items, nextCursor: next, total: total?.n ?? 0, counts: await (async () => {
      const c1 = await first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND status NOT IN ('done','cancelled') AND (created_by=? OR assignee_id=? OR (visibility='shared' AND scope='shared'))", coupleId, userId, userId);
      const c2 = await first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND status='done' AND (created_by=? OR assignee_id=? OR (visibility='shared' AND scope='shared'))", coupleId, userId, userId);
      return { open: c1?.n ?? 0, completed: c2?.n ?? 0 };
    })() });
  });

  register(app, { method: 'post', path: '/life/tasks', summary: 'Create a personal or shared task. Assigning a spouse creates a request they can accept or decline.', auth: 'couple', body: lifeTaskCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeTaskCreateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const scope = input.scope ?? 'shared';
    const visibility = input.visibility ?? (scope === 'personal' ? 'private' : 'shared');
    if (visibility === 'private' && scope === 'shared') { /* allowed: private shared-scope means owner-only despite legacy scope label */ }
    if (input.clientMutationId) {
      const dup = await first<{ id: string }>(env, 'SELECT id FROM shared_tasks WHERE couple_id=? AND client_mutation_id=?', coupleId, input.clientMutationId);
      if (dup) return c.json({ task: await taskDto(env, await loadTask(env, dup.id, coupleId, userId, partnerId)) }, 200);
    }
    if (input.assigneeId && !partnerId && input.assigneeId !== userId) throw new ApiError(400, 'validation_failed', 'That person is not in your couple space');
    if (input.assigneeId && input.assigneeId !== userId && input.assigneeId !== partnerId) throw new ApiError(400, 'validation_failed', 'That person is not in your couple space');
    if (input.listId) {
      const list = await first<{ id: string; kind: string; owner_id: string | null }>(env, 'SELECT id,kind,owner_id FROM task_lists WHERE id=? AND couple_id=? AND deleted_at IS NULL', input.listId, coupleId);
      if (!list || (list.kind === 'personal' && list.owner_id !== userId)) throw new ApiError(400, 'validation_failed', 'That task list is not available');
    }
    const now = Date.now(); const id = uid();
    const directAssignee = input.assigneeId === userId ? userId : null;
    await run(env, `INSERT INTO shared_tasks (id,couple_id,checklist_id,title,description,notes,assignee_id,due_date,due_at,reminder_at,done_at,created_at,updated_at,category,priority,scope,visibility,created_by,updated_by,status,list_id,recurrence,position,completed_at,version,client_mutation_id)
      VALUES (?,?,NULL,?,?,?,?,?,?,?,NULL,?,?,?,?,?,?,?,?,'open',?,?,?,NULL,1,?)`,
      id, coupleId, input.title, input.description ?? null, input.notes ?? null, directAssignee, input.dueDate ?? null, input.dueAt ?? null, input.reminderAt ?? null,
      now, now, input.category ?? 'general', input.priority ?? 'normal', scope, visibility, userId, userId, input.listId ?? null,
      input.recurrence ? JSON.stringify(input.recurrence) : null, input.position ?? 0, input.clientMutationId ?? null);
    for (const [i, title] of (input.checklist ?? []).entries()) {
      await run(env, 'INSERT INTO task_checklist_items (id,task_id,couple_id,title,done,position,created_at,updated_at) VALUES (?,?,?,?,0,?,?,?)', uid(), id, coupleId, title, i, now, now);
    }
    if (input.assigneeId && input.assigneeId !== userId) {
      const assignmentId = uid();
      await run(env, "INSERT INTO task_assignments (id,task_id,couple_id,from_user_id,to_user_id,status,note,created_at,updated_at) VALUES (?,?,?,?,?,'requested',?,?,?)",
        assignmentId, id, coupleId, userId, input.assigneeId, null, now, now);
      await addActivity(env, { coupleId, recipientId: input.assigneeId, actorId: userId, kind: 'task_assigned', title: `Task assignment requested: ${input.title.slice(0, 100)}`, route: '/future/tasks', sourceType: 'task_assignment', sourceId: assignmentId, notifyCategory: 'life_task', publishType: 'task.assignment.requested' });
    }
    if (visibility !== 'private' && scope === 'shared') await publish(env, coupleId, 'task.created', userId, { taskId: id });
    const sharedEvent = visibility === 'shared' && scope === 'shared';
    await emitLifeEvent(env, { type: 'task.created', coupleId, aggregateType: 'task', aggregateId: id, actorId: userId, ownerId: userId,
      scope: sharedEvent ? 'shared' : 'personal', visibility: sharedEvent ? 'shared' : 'private',
      payload: { taskId: id, title: input.title, category: input.category ?? 'general', priority: input.priority ?? 'normal', assigneeId: directAssignee, createdBy: userId, scope, visibility, remainingOpenCount: 0 } });
    const row = await loadTask(env, id, coupleId, userId, partnerId);
    return c.json({ task: await taskDto(env, row) }, 201);
  });

  register(app, { method: 'get', path: '/life/tasks/:id', summary: 'One task with checklist and pending assignment', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadTask(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'), c.get('partnerId'));
    return c.json({ task: await taskDto(c.env, row) });
  });

  register(app, { method: 'patch', path: '/life/tasks/:id', summary: 'Update or complete a task; completing a recurring task creates its next occurrence', auth: 'couple', body: lifeTaskUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeTaskUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const id = c.req.param('id')!;
    const row = await loadTask(env, id, coupleId, userId, partnerId);
    if (row.visibility === 'private' && row.created_by !== userId) throw notFound();
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This task changed on another device');
    const now = Date.now();
    if (input.assigneeId !== undefined && input.assigneeId !== row.assignee_id) {
      if (input.assigneeId && input.assigneeId !== userId) {
        if (input.assigneeId !== partnerId) throw new ApiError(400, 'validation_failed', 'That person is not in your couple space');
        const assignmentId = uid();
        await run(env, "INSERT INTO task_assignments (id,task_id,couple_id,from_user_id,to_user_id,status,note,created_at,updated_at) VALUES (?,?,?,?,?,'requested',NULL,?,?)", assignmentId, id, coupleId, userId, input.assigneeId, now, now);
        await addActivity(env, { coupleId, recipientId: input.assigneeId, actorId: userId, kind: 'task_assigned', title: `Task assignment requested: ${row.title.slice(0, 100)}`, route: '/future/tasks', sourceType: 'task_assignment', sourceId: assignmentId, notifyCategory: 'life_task', publishType: 'task.assignment.requested' });
      } else {
        await run(env, 'UPDATE shared_tasks SET assignee_id=?, updated_at=?, version=version+1 WHERE id=?', input.assigneeId ?? null, now, id);
      }
    }
    const becomingDone = input.status === 'done' && row.status !== 'done';
    const nextStatus = input.status ?? row.status;
    const dueDate = input.dueDate !== undefined ? input.dueDate : row.due_date;
    const dueAt = input.dueAt !== undefined ? input.dueAt : row.due_at;
    await run(env, `UPDATE shared_tasks SET title=?, description=?, notes=?, scope=?, visibility=?, category=?, priority=?, status=?, due_date=?, due_at=?, reminder_at=?, list_id=?, recurrence=?, position=?, updated_by=?, updated_at=?, version=version+1,
      done_at=CASE WHEN ?='done' THEN COALESCE(done_at,?) WHEN ? IS NOT NULL THEN NULL ELSE done_at END,
      completed_at=CASE WHEN ?='done' THEN COALESCE(completed_at,?) WHEN ? IS NOT NULL THEN NULL ELSE completed_at END,
      completed_by=CASE WHEN ?='done' THEN ? WHEN ? IS NOT NULL THEN NULL ELSE completed_by END WHERE id=?`,
      input.title ?? row.title, input.description !== undefined ? input.description : row.description, input.notes !== undefined ? input.notes : row.notes,
      input.scope ?? row.scope, input.visibility ?? row.visibility, input.category ?? row.category, input.priority ?? row.priority,
      nextStatus, dueDate, dueAt, input.reminderAt !== undefined ? input.reminderAt : row.reminder_at, input.listId !== undefined ? input.listId : row.list_id,
      input.recurrence !== undefined ? (input.recurrence ? JSON.stringify(input.recurrence) : null) : row.recurrence, input.position ?? row.position,
      userId, now, nextStatus, now, input.status ?? null, nextStatus, now, input.status ?? null, nextStatus, userId, input.status ?? null, id);
    if (becomingDone) {
      await run(env, 'INSERT INTO task_completion_history (id,task_id,couple_id,completed_by,completed_at,note) VALUES (?,?,?,?,?,?)', uid(), id, coupleId, userId, now, input.notes ?? null);
      // Create next occurrence of a recurring task.
      const recurrence = input.recurrence !== undefined ? input.recurrence : parseJson<{ frequency?: 'daily' | 'weekly' | 'monthly' | 'yearly'; interval?: number } | null>(row.recurrence, null);
      if (recurrence?.frequency) {
        const baseDate = dueDate ?? (await todayFor(env, userId)).date;
        const freq = recurrence.frequency;
        const interval = Math.max(1, recurrence.interval ?? 1);
        const nextDate = addRecurringPeriod(baseDate, freq, interval);
        const nextId = uid();
        const nextDueAt = dueAt && dueDate ? dueAt + (Date.parse(`${nextDate}T00:00:00Z`) - Date.parse(`${dueDate}T00:00:00Z`)) : null;
        await run(env, `INSERT INTO shared_tasks (id,couple_id,title,description,notes,assignee_id,due_date,due_at,reminder_at,created_at,updated_at,category,priority,scope,visibility,created_by,updated_by,status,list_id,recurrence,recurrence_parent_id,position,version)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'open',?,?,?,?,1)`,
          nextId, coupleId, input.title ?? row.title, input.description !== undefined ? input.description : row.description, input.notes !== undefined ? input.notes : row.notes,
          input.assigneeId !== undefined ? (input.assigneeId === userId ? userId : row.assignee_id) : row.assignee_id, nextDate, nextDueAt, null, now, now,
          input.category ?? row.category, input.priority ?? row.priority, input.scope ?? row.scope, input.visibility ?? row.visibility,
          row.created_by ?? userId, userId, input.listId !== undefined ? input.listId : row.list_id, JSON.stringify(recurrence), row.recurrence_parent_id ?? row.id, row.position);
        for (const item of await all<{ title: string; position: number }>(env, 'SELECT title,position FROM task_checklist_items WHERE task_id=? ORDER BY position', id)) {
          await run(env, 'INSERT INTO task_checklist_items (id,task_id,couple_id,title,done,position,created_at,updated_at) VALUES (?,?,?,?,0,?,?,?)', uid(), nextId, coupleId, item.title, item.position, now, now);
        }
      }
    }
    if ((input.visibility ?? row.visibility) !== 'private' || row.visibility !== 'private') await publish(env, coupleId, becomingDone ? 'task.completed' : 'task.updated', userId, { taskId: id });
    const fresh = await loadTask(env, id, coupleId, userId, partnerId);
    if (becomingDone) {
      const remaining = await first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND status NOT IN ('done','cancelled') AND scope='shared' AND visibility='shared'", coupleId);
      const sharedEvent = fresh.visibility === 'shared' && fresh.scope === 'shared';
      await emitLifeEvent(env, { type: 'task.completed', coupleId, aggregateType: 'task', aggregateId: id, actorId: userId, ownerId: userId,
        scope: sharedEvent ? 'shared' : 'personal', visibility: sharedEvent ? 'shared' : 'private',
        payload: { taskId: id, title: fresh.title, category: fresh.category, completedBy: userId, remainingOpenCount: remaining?.n ?? 0, scope: fresh.scope, visibility: fresh.visibility } });
    }
    return c.json({ task: await taskDto(env, fresh) });
  });

  register(app, { method: 'delete', path: '/life/tasks/:id', summary: 'Delete your own task (shared tasks can be cancelled by the creator; history is preserved)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const id = c.req.param('id')!;
    const row = await first<TaskRow>(c.env, 'SELECT * FROM shared_tasks WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, c.get('coupleId'));
    if (!row || !taskAccess(row, c.get('userId'), c.get('partnerId'))) throw notFound();
    if (row.created_by !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the person who created this task can delete it');
    await run(c.env, 'UPDATE shared_tasks SET deleted_at=?, updated_at=?, version=version+1 WHERE id=?', Date.now(), Date.now(), id);
    if (row.visibility !== 'private') await publish(c.env, c.get('coupleId'), 'task.updated', c.get('userId'), { taskId: id, deleted: true });
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Assignment agreement flow ------ */
  register(app, { method: 'post', path: '/life/tasks/:id/assign', summary: 'Directly self-assign or request assignment from your spouse (they accept, decline or suggest)', auth: 'couple', body: lifeTaskAssignmentSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeTaskAssignmentSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const row = await loadTask(env, c.req.param('id')!, coupleId, userId, partnerId);
    if (input.toUserId !== userId && input.toUserId !== partnerId) throw new ApiError(400, 'validation_failed', 'That person is not in your couple space');
    const now = Date.now();
    if (input.toUserId === userId) {
      await run(env, 'UPDATE shared_tasks SET assignee_id=?, updated_at=?, version=version+1 WHERE id=?', userId, now, row.id);
      await publish(env, coupleId, 'task.updated', userId, { taskId: row.id });
      return c.json({ taskId: row.id, assignment: null, assigneeId: userId });
    }
    const id = uid();
    await run(env, "INSERT INTO task_assignments (id,task_id,couple_id,from_user_id,to_user_id,status,note,created_at,updated_at) VALUES (?,?,?,?,?,'requested',?,?,?)", id, row.id, coupleId, userId, input.toUserId, input.note ?? null, now, now);
    await addActivity(env, { coupleId, recipientId: input.toUserId, actorId: userId, kind: 'task_assigned', title: `Task assignment requested: ${row.title.slice(0, 100)}`, route: '/future/tasks', sourceType: 'task_assignment', sourceId: id, notifyCategory: 'life_task', publishType: 'task.assignment.requested' });
    return c.json({ taskId: row.id, assignment: { id, taskId: row.id, fromUserId: userId, toUserId: input.toUserId, status: 'requested', note: input.note ?? null, respondedAt: null, createdAt: now, updatedAt: now } }, 201);
  });

  register(app, { method: 'post', path: '/life/task-assignments/:id/respond', summary: 'Accept or decline a task assignment request', auth: 'couple', body: lifeTaskAssignmentRespondSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeTaskAssignmentRespondSchema);
    const assignment = await first<{ id: string; task_id: string; from_user_id: string | null; to_user_id: string; status: string; couple_id: string }>(c.env, 'SELECT * FROM task_assignments WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!assignment) throw notFound();
    if (assignment.to_user_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the person asked can respond');
    if (assignment.status !== 'requested') throw new ApiError(409, 'invalid_state', 'This request has already been answered');
    const now = Date.now();
    await run(c.env, 'UPDATE task_assignments SET status=?, responded_at=?, updated_at=? WHERE id=?', input.response, now, now, assignment.id);
    if (input.response === 'accepted') await run(c.env, 'UPDATE shared_tasks SET assignee_id=?, updated_at=?, version=version+1 WHERE id=?', c.get('userId'), now, assignment.task_id);
    if (input.response === 'declined' && input.suggestedUserId) {
      const suggest = input.suggestedUserId;
      if (suggest !== c.get('userId') && suggest !== c.get('partnerId')) throw new ApiError(400, 'validation_failed', 'That person is not in your couple space');
      if (suggest === c.get('userId')) {
        await run(c.env, 'UPDATE shared_tasks SET assignee_id=?, updated_at=?, version=version+1 WHERE id=?', c.get('userId'), now, assignment.task_id);
      }
    }
    await run(c.env, 'UPDATE task_assignments SET note=COALESCE(?,note) WHERE id=?', input.note ?? null, assignment.id);
    const task = await first<{ title: string }>(c.env, 'SELECT title FROM shared_tasks WHERE id=?', assignment.task_id);
    await addActivity(c.env, { coupleId: c.get('coupleId'), recipientId: assignment.from_user_id, actorId: c.get('userId'), kind: 'task_reassignment_requested', title: `Task assignment ${input.response}: ${task?.title?.slice(0, 100) ?? 'task'}`, route: '/future/tasks', sourceType: 'task', sourceId: assignment.task_id });
    await publish(c.env, c.get('coupleId'), 'task.assignment.responded', c.get('userId'), { taskId: assignment.task_id, response: input.response });
    return c.json({ id: assignment.id, status: input.response, taskId: assignment.task_id });
  });

  /* ---------------------------------------------------------------- Subtasks & comments ------ */
  register(app, { method: 'get', path: '/life/tasks/:id/comments', summary: 'Task comments (shared task participants only)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const task = await loadTask(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'), c.get('partnerId'));
    if (task.visibility === 'private' && task.created_by !== c.get('userId')) throw notFound();
    const items = await all<Record<string, unknown>>(c.env, 'SELECT id,author_id,body,created_at,updated_at FROM task_comments WHERE task_id=? AND deleted_at IS NULL ORDER BY created_at', task.id);
    return c.json({ items: items.map((r) => ({ id: r.id, authorId: r.author_id, body: r.body, createdAt: r.created_at, updatedAt: r.updated_at })) });
  });

  register(app, { method: 'post', path: '/life/tasks/:id/comments', summary: 'Add a comment to a task', auth: 'couple', body: lifeTaskCommentSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeTaskCommentSchema);
    const task = await loadTask(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'), c.get('partnerId'));
    if (task.visibility === 'private' && task.created_by !== c.get('userId')) throw notFound();
    const id = uid(); const now = Date.now();
    await run(c.env, 'INSERT INTO task_comments (id,task_id,couple_id,author_id,body,created_at,updated_at) VALUES (?,?,?,?,?,?,?)', id, task.id, c.get('coupleId'), c.get('userId'), input.body, now, now);
    return c.json({ id, authorId: c.get('userId'), body: input.body, createdAt: now, updatedAt: now }, 201);
  });

  register(app, { method: 'delete', path: '/life/tasks/:id/comments/:commentId', summary: 'Delete your own comment', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'UPDATE task_comments SET deleted_at=? WHERE id=? AND task_id=? AND couple_id=? AND author_id=?', Date.now(), c.req.param('commentId')!, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/tasks/:id/subtasks', summary: 'Add a checklist item', auth: 'couple', body: lifeTaskSubtaskSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeTaskSubtaskSchema);
    const task = await loadTask(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'), c.get('partnerId'));
    const id = uid(); const now = Date.now();
    const position = input.position ?? (await first<{ n: number }>(c.env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM task_checklist_items WHERE task_id=?', task.id))?.n ?? 0;
    await run(c.env, 'INSERT INTO task_checklist_items (id,task_id,couple_id,title,done,position,created_at,updated_at) VALUES (?,?,?,?,0,?,?,?)', id, task.id, c.get('coupleId'), input.title, position, now, now);
    return c.json({ id, title: input.title, done: false, position }, 201);
  });

  register(app, { method: 'patch', path: '/life/tasks/:id/subtasks/:subtaskId', summary: 'Update a checklist item', auth: 'couple', body: lifeTaskSubtaskUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeTaskSubtaskUpdateSchema);
    await loadTask(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'), c.get('partnerId'));
    const row = await first<{ id: string; title: string; done: number; position: number }>(c.env, 'SELECT id,title,done,position FROM task_checklist_items WHERE id=? AND task_id=? AND couple_id=?', c.req.param('subtaskId')!, c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    await run(c.env, 'UPDATE task_checklist_items SET title=?, done=?, position=?, updated_at=? WHERE id=?', input.title ?? row.title, input.done === undefined ? row.done : input.done ? 1 : 0, input.position ?? row.position, Date.now(), row.id);
    return c.json({ id: row.id, title: input.title ?? row.title, done: input.done ?? Boolean(row.done), position: input.position ?? row.position });
  });

  register(app, { method: 'delete', path: '/life/tasks/:id/subtasks/:subtaskId', summary: 'Delete a checklist item', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    await loadTask(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'), c.get('partnerId'));
    const res = await run(c.env, 'DELETE FROM task_checklist_items WHERE id=? AND task_id=? AND couple_id=?', c.req.param('subtaskId')!, c.req.param('id')!, c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Household responsibilities ------ */
  register(app, { method: 'get', path: '/life/responsibilities', summary: 'Shared household responsibilities without scores or comparisons', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ status: z.string().max(20).optional(), category: z.string().max(40).optional() }), c.req.query());
    const where = ['couple_id=?', 'deleted_at IS NULL']; const args: unknown[] = [c.get('coupleId')];
    if (q.status) { where.push('status=?'); args.push(q.status); }
    if (q.category) { where.push('category=?'); args.push(q.category); }
    const rows = await all<Record<string, unknown>>(c.env, `SELECT * FROM household_responsibilities WHERE ${where.join(' AND ')} ORDER BY COALESCE(next_due_date,'9999-12-31'), created_at`, ...args);
    return c.json({ items: rows.map(responsibilityDto), templates: householdTaskTemplates.map(([title, category, cadence]) => ({ title, category, cadence })) });
  });

  register(app, { method: 'post', path: '/life/responsibilities', summary: 'Create a recurring household responsibility with optional rotation and vacation pause', auth: 'couple', body: lifeResponsibilityCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeResponsibilityCreateSchema);
    const { date: today } = await todayFor(c.env, c.get('userId'));
    for (const uidToCheck of [input.assignedTo, ...(input.rotationUsers ?? [])]) {
      if (uidToCheck && uidToCheck !== c.get('userId') && uidToCheck !== c.get('partnerId')) throw new ApiError(400, 'validation_failed', 'That person is not in your couple space');
    }
    const cadence = input.cadence ?? 'weekly';
    const nextDue = input.nextDueDate ?? today;
    const rotationUsers = input.rotationUsers ?? [];
    const assigned = input.assignedTo ?? (rotationUsers[0] ?? null);
    const id = uid(); const now = Date.now();
    await run(c.env, `INSERT INTO household_responsibilities (id,couple_id,title,category,notes,cadence,interval_days,weekdays,assigned_to,rotation_mode,rotation_users,rotation_index,next_due_date,estimated_minutes,reminder_enabled,reminder_time,status,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,?,'active',?,?,?)`,
      id, c.get('coupleId'), input.title, input.category ?? 'household', input.notes ?? null, cadence, input.intervalDays ?? null,
      JSON.stringify(input.weekdays ?? []), assigned, input.rotationMode ?? (rotationUsers.length > 1 ? 'alternate' : 'none'), JSON.stringify(rotationUsers),
      nextDue, input.estimatedMinutes ?? null, input.reminderEnabled ? 1 : 0, input.reminderTime ?? null, c.get('userId'), now, now);
    if (input.reminderEnabled) await ensureResponsibilityReminder(c.env, id, c.get('coupleId'), c.get('userId'), input.title, nextDue, input.reminderTime ?? null, await todayFor(c.env, c.get('userId')).then((t) => t.timeZone));
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM household_responsibilities WHERE id=?', id);
    await publish(c.env, c.get('coupleId'), 'household.task.updated', c.get('userId'), { responsibilityId: id });
    return c.json(responsibilityDto(row!), 201);
  });

  register(app, { method: 'patch', path: '/life/responsibilities/:id', summary: 'Update, reschedule, pause (vacation) or archive a household responsibility', auth: 'couple', body: lifeResponsibilityUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeResponsibilityUpdateSchema);
    const id = c.req.param('id')!;
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM household_responsibilities WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, c.get('coupleId'));
    if (!row) throw notFound();
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This responsibility changed on another device');
    const rotationUsers = input.rotationUsers ?? parseJson<string[]>(row.rotation_users as string, []);
    for (const u of [input.assignedTo, ...rotationUsers]) {
      if (u && u !== c.get('userId') && u !== c.get('partnerId')) throw new ApiError(400, 'validation_failed', 'That person is not in your couple space');
    }
    await run(c.env, `UPDATE household_responsibilities SET title=?, category=?, notes=?, cadence=?, interval_days=?, weekdays=?, assigned_to=?, rotation_mode=?, rotation_users=?, next_due_date=?, estimated_minutes=?, reminder_enabled=?, reminder_time=?, paused_until=?, status=?, updated_at=?, version=version+1 WHERE id=?`,
      input.title ?? row.title, input.category ?? row.category, input.notes !== undefined ? input.notes : row.notes, input.cadence ?? row.cadence,
      input.intervalDays !== undefined ? input.intervalDays : row.interval_days, input.weekdays ? JSON.stringify(input.weekdays) : row.weekdays,
      input.assignedTo !== undefined ? input.assignedTo : row.assigned_to, input.rotationMode ?? row.rotation_mode, JSON.stringify(rotationUsers),
      input.nextDueDate !== undefined ? input.nextDueDate : row.next_due_date, input.estimatedMinutes !== undefined ? input.estimatedMinutes : row.estimated_minutes,
      input.reminderEnabled === undefined ? row.reminder_enabled : input.reminderEnabled ? 1 : 0, input.reminderTime !== undefined ? input.reminderTime : row.reminder_time,
      input.pausedUntil !== undefined ? input.pausedUntil : row.paused_until, input.status ?? row.status, Date.now(), id);
    if (input.status === 'paused') await run(c.env, "UPDATE life_reminders SET status='paused', updated_at=? WHERE source_type='responsibility' AND source_id=? AND owner_id=? AND status='active'", Date.now(), id, c.get('userId'));
    if (input.status === 'active') await run(c.env, "UPDATE life_reminders SET status='active', updated_at=? WHERE source_type='responsibility' AND source_id=? AND owner_id=? AND status='paused'", Date.now(), id, c.get('userId'));
    const fresh = await first<Record<string, unknown>>(c.env, 'SELECT * FROM household_responsibilities WHERE id=?', id);
    await publish(c.env, c.get('coupleId'), 'household.task.updated', c.get('userId'), { responsibilityId: id });
    return c.json(responsibilityDto(fresh!));
  });

  register(app, { method: 'delete', path: '/life/responsibilities/:id', summary: 'Archive a household responsibility while keeping its completion history', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const id = c.req.param('id')!;
    const res = await run(c.env, "UPDATE household_responsibilities SET deleted_at=?, status='archived', updated_at=?, version=version+1 WHERE id=? AND couple_id=?", Date.now(), Date.now(), id, c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    await run(c.env, "UPDATE life_reminders SET status='cancelled', next_trigger_at=NULL, updated_at=? WHERE source_type='responsibility' AND source_id=? AND owner_id=? AND status IN ('active','paused')", Date.now(), id, c.get('userId'));
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/responsibilities/:id/complete', summary: 'Record a completed responsibility, rotate assignment and schedule the next occurrence', auth: 'couple', body: lifeResponsibilityCompleteSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeResponsibilityCompleteSchema);
    const env = c.env; const id = c.req.param('id')!; const userId = c.get('userId');
    const row = await first<Record<string, unknown>>(env, 'SELECT * FROM household_responsibilities WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, c.get('coupleId'));
    if (!row) throw notFound();
    const now = input.completedAt ?? Date.now();
    const { date: today } = await todayFor(env, userId, now);
    const dueDate = input.dueDate ?? (row.next_due_date as string | null) ?? today;
    await run(env, 'INSERT INTO household_responsibility_completions (id,responsibility_id,couple_id,completed_by,due_date,completed_at,note) VALUES (?,?,?,?,?,?,?)', uid(), id, c.get('coupleId'), userId, dueDate, now, input.note ?? null);
    const nextDue = nextDueFrom(String(row.cadence), dueDate, today, row.interval_days as number | null, parseJson<number[]>(row.weekdays as string, []));
    const rotationUsers = parseJson<string[]>(row.rotation_users as string, []);
    let nextAssignee = (row.assigned_to as string | null) ?? null;
    let rotationIndex = Number(row.rotation_index ?? 0);
    if ((row.rotation_mode === 'alternate' || row.rotation_mode === 'custom') && rotationUsers.length > 1) {
      rotationIndex = (rotationIndex + 1) % rotationUsers.length;
      nextAssignee = rotationUsers[rotationIndex] ?? nextAssignee;
    }
    await run(env, 'UPDATE household_responsibilities SET next_due_date=?, last_completed_at=?, last_completed_by=?, assigned_to=?, rotation_index=?, updated_at=?, version=version+1 WHERE id=?',
      nextDue, now, userId, nextAssignee, rotationIndex, now, id);
    if (row.reminder_enabled) {
      await run(env, "UPDATE life_reminders SET status='cancelled', next_trigger_at=NULL, updated_at=? WHERE source_type='responsibility' AND source_id=? AND status='active'", now, id);
      await ensureResponsibilityReminder(env, id, c.get('coupleId'), userId, String(row.title), nextDue, row.reminder_time as string | null, await todayFor(env, userId).then((t) => t.timeZone));
    }
    await publish(env, c.get('coupleId'), 'household.task.updated', userId, { responsibilityId: id });
    const fresh = await first<Record<string, unknown>>(env, 'SELECT * FROM household_responsibilities WHERE id=?', id);
    const history = await all<{ id: string; completed_by: string | null; due_date: string | null; completed_at: number; note: string | null }>(env, 'SELECT id,completed_by,due_date,completed_at,note FROM household_responsibility_completions WHERE responsibility_id=? ORDER BY completed_at DESC LIMIT 20', id);
    return c.json({ responsibility: responsibilityDto(fresh!), history: history.map((h) => ({ id: h.id, responsibilityId: id, completedBy: h.completed_by, dueDate: h.due_date, completedAt: h.completed_at, note: h.note })) });
  });

  register(app, { method: 'get', path: '/life/responsibilities/:id/history', summary: 'Completion history for a household responsibility', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<{ id: string }>(c.env, 'SELECT id FROM household_responsibilities WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    const history = await all<{ id: string; completed_by: string | null; due_date: string | null; completed_at: number; note: string | null }>(c.env, 'SELECT id,completed_by,due_date,completed_at,note FROM household_responsibility_completions WHERE responsibility_id=? ORDER BY completed_at DESC LIMIT 100', row.id);
    return c.json({ items: history.map((h) => ({ id: h.id, responsibilityId: row.id, completedBy: h.completed_by, dueDate: h.due_date, completedAt: h.completed_at, note: h.note })) });
  });

  /* ---------------------------------------------------------------- Routines ------ */
  register(app, { method: 'get', path: '/life/routines', summary: 'Reusable household routines with optional completion tracking', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const { date: today } = await todayFor(c.env, c.get('userId'));
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT * FROM household_routines WHERE couple_id=? AND deleted_at IS NULL ORDER BY created_at', c.get('coupleId'));
    const items: Record<string, unknown>[] = [];
    for (const row of rows) {
      const list = await all<{ id: string; title: string; category: string; minutes: number | null; position: number }>(c.env, 'SELECT id,title,category,minutes,position FROM household_routine_items WHERE routine_id=? ORDER BY position', row.id);
      const done = await first<{ id: string }>(c.env, 'SELECT id FROM household_routine_completions WHERE routine_id=? AND user_id=? AND local_date=?', row.id, c.get('userId'), today);
      items.push({
        id: row.id, templateKey: row.template_key, title: row.title, description: row.description, cadence: row.cadence,
        timeOfDay: row.time_of_day, active: Boolean(row.active),
        items: list.map((i) => ({ id: i.id, title: i.title, category: i.category, minutes: i.minutes, position: i.position })),
        completedOn: done ? today : null, createdAt: row.created_at, updatedAt: row.updated_at,
      });
    }
    return c.json({ items, templates: householdRoutineTemplates });
  });

  register(app, { method: 'post', path: '/life/routines', summary: 'Create a routine from a template or custom steps', auth: 'couple', body: lifeRoutineCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeRoutineCreateSchema);
    const template = input.templateKey ? householdRoutineTemplates.find((t) => t.key === input.templateKey) : undefined;
    if (input.templateKey && !template) throw new ApiError(400, 'validation_failed', 'Unknown routine template');
    const id = uid(); const now = Date.now();
    const steps = input.items?.length ? input.items : (template?.items ?? []);
    await run(c.env, 'INSERT INTO household_routines (id,couple_id,template_key,title,description,cadence,time_of_day,active,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,1,?,?,?)',
      id, c.get('coupleId'), input.templateKey ?? null, input.title, input.description ?? template?.description ?? null, input.cadence ?? template?.cadence ?? 'daily', input.timeOfDay ?? template?.suggestedTime ?? null, c.get('userId'), now, now);
    for (const [i, step] of steps.entries()) {
      await run(c.env, 'INSERT INTO household_routine_items (id,routine_id,couple_id,title,category,minutes,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
        uid(), id, c.get('coupleId'), step.title, step.category ?? 'administrative', step.minutes ?? null, i, now, now);
    }
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM household_routines WHERE id=?', id);
    const list = await all<{ id: string; title: string; category: string; minutes: number | null; position: number }>(c.env, 'SELECT id,title,category,minutes,position FROM household_routine_items WHERE routine_id=? ORDER BY position', id);
    await publish(c.env, c.get('coupleId'), 'household.task.updated', c.get('userId'), { routineId: id });
    return c.json({ id, templateKey: row!.template_key, title: row!.title, description: row!.description, cadence: row!.cadence, timeOfDay: row!.time_of_day, active: true, items: list.map((i) => ({ id: i.id, title: i.title, category: i.category, minutes: i.minutes, position: i.position })), completedOn: null, createdAt: now, updatedAt: now }, 201);
  });

  register(app, { method: 'patch', path: '/life/routines/:id', summary: 'Edit or deactivate a household routine', auth: 'couple', body: lifeRoutineUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeRoutineUpdateSchema);
    const id = c.req.param('id')!;
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM household_routines WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, c.get('coupleId'));
    if (!row) throw notFound();
    const now = Date.now();
    await run(c.env, 'UPDATE household_routines SET title=?, description=?, cadence=?, time_of_day=?, active=?, updated_at=? WHERE id=?',
      input.title ?? row.title, input.description !== undefined ? input.description : row.description, input.cadence ?? row.cadence,
      input.timeOfDay !== undefined ? input.timeOfDay : row.time_of_day, input.active === undefined ? row.active : input.active ? 1 : 0, now, id);
    if (input.items) {
      await run(c.env, 'DELETE FROM household_routine_items WHERE routine_id=?', id);
      for (const [i, step] of input.items.entries()) {
        await run(c.env, 'INSERT INTO household_routine_items (id,routine_id,couple_id,title,category,minutes,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
          uid(), id, c.get('coupleId'), step.title, step.category ?? 'administrative', step.minutes ?? null, i, now, now);
      }
    }
    const fresh = await first<Record<string, unknown>>(c.env, 'SELECT * FROM household_routines WHERE id=?', id);
    const list = await all<{ id: string; title: string; category: string; minutes: number | null; position: number }>(c.env, 'SELECT id,title,category,minutes,position FROM household_routine_items WHERE routine_id=? ORDER BY position', id);
    return c.json({ id, templateKey: fresh!.template_key, title: fresh!.title, description: fresh!.description, cadence: fresh!.cadence, timeOfDay: fresh!.time_of_day, active: Boolean(fresh!.active), items: list.map((i) => ({ id: i.id, title: i.title, category: i.category, minutes: i.minutes, position: i.position })), createdAt: fresh!.created_at, updatedAt: fresh!.updated_at });
  });

  register(app, { method: 'delete', path: '/life/routines/:id', summary: 'Archive a routine without affecting other routines', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'UPDATE household_routines SET deleted_at=?, active=0, updated_at=? WHERE id=? AND couple_id=?', Date.now(), Date.now(), c.req.param('id')!, c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/routines/:id/complete', summary: 'Record flexible routine completion for today (optional, no streaks or penalties)', auth: 'couple', body: lifeRoutineCompleteSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeRoutineCompleteSchema);
    const id = c.req.param('id')!;
    const row = await first<{ id: string }>(c.env, 'SELECT id FROM household_routines WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, c.get('coupleId'));
    if (!row) throw notFound();
    const { date: today } = await todayFor(c.env, c.get('userId'));
    const date = input.localDate ?? today;
    const now = Date.now();
    await run(c.env, `INSERT INTO household_routine_completions (id,routine_id,couple_id,user_id,local_date,item_ids,notes,created_at) VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(routine_id,local_date,user_id) DO UPDATE SET item_ids=excluded.item_ids, notes=excluded.notes, created_at=excluded.created_at`,
      uid(), id, c.get('coupleId'), c.get('userId'), date, JSON.stringify(input.itemIds ?? []), input.notes ?? null, now);
    await publish(c.env, c.get('coupleId'), 'household.task.updated', c.get('userId'), { routineId: id });
    return c.json({ routineId: id, completedOn: date });
  });

  /* ---------------------------------------------------------------- Household inventory ------ */
  register(app, { method: 'get', path: '/life/inventory', summary: 'Home inventory with sensitive serial numbers and receipts visible only to the owner', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const rows = await all<Record<string, unknown>>(c.env, "SELECT * FROM household_inventory WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY updated_at DESC LIMIT 300", c.get('coupleId'), userId);
    return c.json({ items: rows.map((r) => inventoryDto(r, userId)) });
  });

  register(app, { method: 'post', path: '/life/inventory', summary: 'Add a household item (private by default)', auth: 'couple', body: lifeInventoryCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeInventoryCreateSchema);
    if (input.photoMediaId) await assertOwnMedia(c.env, input.photoMediaId, c.get('coupleId'), c.get('userId'));
    if (input.receiptMediaId) await assertOwnMedia(c.env, input.receiptMediaId, c.get('coupleId'), c.get('userId'));
    const id = uid(); const now = Date.now();
    await run(c.env, `INSERT INTO household_inventory (id,couple_id,owner_id,name,category,photo_media_id,purchase_date,purchase_price_minor,currency,warranty_expires_on,serial_number,receipt_media_id,maintenance_notes,location_label,ownership,visibility,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, c.get('coupleId'), c.get('userId'), input.name, input.category ?? 'other', input.photoMediaId ?? null, input.purchaseDate ?? null,
      input.purchasePriceMinor ?? null, input.currency ?? null, input.warrantyExpiresOn ?? null, input.serialNumber ?? null, input.receiptMediaId ?? null,
      input.maintenanceNotes ?? null, input.locationLabel ?? null, input.ownership ?? 'shared', input.visibility ?? 'private', c.get('userId'), now, now);
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM household_inventory WHERE id=?', id);
    await publish(c.env, c.get('coupleId'), 'household.inventory.updated', c.get('userId'), { inventoryId: id });
    await emitLifeEvent(c.env, { type: 'household.item.added', coupleId: c.get('coupleId'), aggregateType: 'household_inventory', aggregateId: id, actorId: c.get('userId'), ownerId: c.get('userId'), scope: 'personal', visibility: 'private',
      payload: { itemId: id, name: input.name, category: input.category ?? 'other', warrantyExpiresOn: input.warrantyExpiresOn ?? null, purchaseDate: input.purchaseDate ?? null } });
    return c.json(inventoryDto(row!, c.get('userId')), 201);
  });

  register(app, { method: 'patch', path: '/life/inventory/:id', summary: 'Edit your inventory item', auth: 'couple', body: lifeInventoryUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeInventoryUpdateSchema);
    const id = c.req.param('id')!;
    const row = await first<Record<string, unknown>>(c.env, "SELECT * FROM household_inventory WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", id, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the owner can edit this item');
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This item changed on another device');
    if (input.photoMediaId) await assertOwnMedia(c.env, input.photoMediaId, c.get('coupleId'), c.get('userId'));
    if (input.receiptMediaId) await assertOwnMedia(c.env, input.receiptMediaId, c.get('coupleId'), c.get('userId'));
    await run(c.env, `UPDATE household_inventory SET name=?, category=?, photo_media_id=?, purchase_date=?, purchase_price_minor=?, currency=?, warranty_expires_on=?, serial_number=?, receipt_media_id=?, maintenance_notes=?, location_label=?, ownership=?, visibility=?, updated_at=?, version=version+1 WHERE id=?`,
      input.name ?? row.name, input.category ?? row.category, input.photoMediaId !== undefined ? input.photoMediaId : row.photo_media_id,
      input.purchaseDate !== undefined ? input.purchaseDate : row.purchase_date, input.purchasePriceMinor !== undefined ? input.purchasePriceMinor : row.purchase_price_minor,
      input.currency !== undefined ? input.currency : row.currency, input.warrantyExpiresOn !== undefined ? input.warrantyExpiresOn : row.warranty_expires_on,
      input.serialNumber !== undefined ? input.serialNumber : row.serial_number, input.receiptMediaId !== undefined ? input.receiptMediaId : row.receipt_media_id,
      input.maintenanceNotes !== undefined ? input.maintenanceNotes : row.maintenance_notes, input.locationLabel !== undefined ? input.locationLabel : row.location_label,
      input.ownership ?? row.ownership, input.visibility ?? row.visibility, Date.now(), id);
    const fresh = await first<Record<string, unknown>>(c.env, 'SELECT * FROM household_inventory WHERE id=?', id);
    return c.json(inventoryDto(fresh!, c.get('userId')));
  });

  register(app, { method: 'delete', path: '/life/inventory/:id', summary: 'Delete your own inventory item', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<{ owner_id: string }>(c.env, 'SELECT owner_id FROM household_inventory WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the owner can delete this item');
    await run(c.env, 'UPDATE household_inventory SET deleted_at=?, updated_at=? WHERE id=?', Date.now(), Date.now(), c.req.param('id')!);
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Maintenance ------ */
  register(app, { method: 'get', path: '/life/maintenance', summary: 'Home maintenance schedule and service history', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, "SELECT * FROM household_maintenance WHERE couple_id=? AND deleted_at IS NULL AND status<>'archived' ORDER BY COALESCE(next_service_date,'9999-12-31')", c.get('coupleId'));
    return c.json({ items: await Promise.all(rows.map((r) => maintenanceDto(c.env, r))) });
  });

  register(app, { method: 'post', path: '/life/maintenance', summary: 'Add a maintenance item with optional reminder', auth: 'couple', body: lifeMaintenanceCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeMaintenanceCreateSchema);
    if (input.inventoryId) {
      const inv = await first<{ id: string }>(c.env, 'SELECT id FROM household_inventory WHERE id=? AND couple_id=? AND deleted_at IS NULL', input.inventoryId, c.get('coupleId'));
      if (!inv) throw new ApiError(400, 'validation_failed', 'That household item is not available');
    }
    const id = uid(); const now = Date.now();
    await run(c.env, `INSERT INTO household_maintenance (id,couple_id,title,category,description,inventory_id,last_service_date,next_service_date,recurrence,estimated_cost_minor,currency,service_provider_notes,owner_id,reminder_enabled,status,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'active',?,?,?)`,
      id, c.get('coupleId'), input.title, input.category ?? 'general', input.description ?? null, input.inventoryId ?? null,
      input.lastServiceDate ?? null, input.nextServiceDate ?? null, input.recurrence ?? null, input.estimatedCostMinor ?? null,
      input.currency ?? null, input.serviceProviderNotes ?? null, input.ownerId ?? c.get('userId'), input.reminderEnabled ? 1 : 0, c.get('userId'), now, now);
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM household_maintenance WHERE id=?', id);
    await publish(c.env, c.get('coupleId'), 'household.maintenance.updated', c.get('userId'), { maintenanceId: id });
    return c.json(await maintenanceDto(c.env, row!), 201);
  });

  register(app, { method: 'patch', path: '/life/maintenance/:id', summary: 'Update maintenance schedule, notes or reminders', auth: 'couple', body: lifeMaintenanceUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeMaintenanceUpdateSchema);
    const id = c.req.param('id')!;
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM household_maintenance WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, c.get('coupleId'));
    if (!row) throw notFound();
    await run(c.env, `UPDATE household_maintenance SET title=?, category=?, description=?, inventory_id=?, last_service_date=?, next_service_date=?, recurrence=?, estimated_cost_minor=?, currency=?, service_provider_notes=?, owner_id=?, reminder_enabled=?, status=?, updated_at=?, version=version+1 WHERE id=?`,
      input.title ?? row.title, input.category ?? row.category, input.description !== undefined ? input.description : row.description,
      input.inventoryId !== undefined ? input.inventoryId : row.inventory_id, input.lastServiceDate !== undefined ? input.lastServiceDate : row.last_service_date,
      input.nextServiceDate !== undefined ? input.nextServiceDate : row.next_service_date, input.recurrence !== undefined ? input.recurrence : row.recurrence,
      input.estimatedCostMinor !== undefined ? input.estimatedCostMinor : row.estimated_cost_minor, input.currency !== undefined ? input.currency : row.currency,
      input.serviceProviderNotes !== undefined ? input.serviceProviderNotes : row.service_provider_notes, input.ownerId !== undefined ? input.ownerId : row.owner_id,
      input.reminderEnabled === undefined ? row.reminder_enabled : input.reminderEnabled ? 1 : 0, input.status ?? row.status, Date.now(), id);
    if (input.status && input.status !== 'active') await run(c.env, 'UPDATE life_reminders SET status=\'cancelled\', next_trigger_at=NULL, updated_at=? WHERE source_type=\'maintenance\' AND source_id=?', Date.now(), id);
    const fresh = await first<Record<string, unknown>>(c.env, 'SELECT * FROM household_maintenance WHERE id=?', id);
    await publish(c.env, c.get('coupleId'), 'household.maintenance.updated', c.get('userId'), { maintenanceId: id });
    return c.json(await maintenanceDto(c.env, fresh!));
  });

  register(app, { method: 'post', path: '/life/maintenance/:id/records', summary: 'Record a service visit or repair (user-entered history only)', auth: 'couple', body: lifeServiceRecordSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeServiceRecordSchema);
    const id = c.req.param('id')!;
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM household_maintenance WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, c.get('coupleId'));
    if (!row) throw notFound();
    const now = Date.now();
    await run(c.env, 'INSERT INTO household_service_records (id,maintenance_id,couple_id,serviced_on,cost_minor,currency,provider,notes,receipt_media_id,recorded_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      uid(), id, c.get('coupleId'), input.servicedOn, input.costMinor ?? null, input.currency ?? null, input.provider ?? null, input.notes ?? null, input.receiptMediaId ?? null, c.get('userId'), now);
    if (input.updateLastService !== false) {
      const recurrence = row.recurrence ? String(row.recurrence) : null;
      const cadence = recurrence && ['daily', 'weekly', 'monthly', 'quarterly', 'semiannual', 'annual'].includes(recurrence) ? recurrence as 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual' : null;
      const next = cadence ? addRecurringPeriod(input.servicedOn, cadence) : (row.next_service_date as string | null);
      await run(c.env, 'UPDATE household_maintenance SET last_service_date=?, next_service_date=?, updated_at=?, version=version+1 WHERE id=?', input.servicedOn, next, now, id);
    }
    const fresh = await first<Record<string, unknown>>(c.env, 'SELECT * FROM household_maintenance WHERE id=?', id);
    await publish(c.env, c.get('coupleId'), 'household.maintenance.updated', c.get('userId'), { maintenanceId: id });
    return c.json(await maintenanceDto(c.env, fresh!), 201);
  });
}

async function assertOwnMedia(env: Env, mediaId: string, coupleId: string, userId: string) {
  const media = await first<{ owner_id: string }>(env, 'SELECT owner_id FROM media_assets WHERE id=? AND couple_id=?', mediaId, coupleId);
  if (!media || media.owner_id !== userId) throw new ApiError(400, 'invalid_media', 'That media is not yours');
}

async function ensureResponsibilityReminder(env: Env, responsibilityId: string, coupleId: string, userId: string, title: string, nextDueDate: string, reminderTime: string | null, timeZone: string) {
  const time = reminderTime ?? '09:00';
  const [y, m, d] = nextDueDate.split('-').map(Number) as [number, number, number];
  const [h, mi] = time.split(':').map(Number) as [number, number];
  const naive = Date.UTC(y, m - 1, d, h, mi);
  const offsetParts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(naive);
  const get = (t: string) => Number(offsetParts.find((p) => p.type === t)?.value ?? 0);
  const offset = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')) - naive;
  const dueAt = naive - offset;
  await run(env, `INSERT INTO life_reminders (id,couple_id,owner_id,created_by,title,body,category,source_type,source_id,kind,due_at,time_zone,status,next_trigger_at,created_at,updated_at)
    VALUES (?,?,?,?,?,?,'household','responsibility',?,'one_time',?,?,'active',?,?,?)`,
    uid(), coupleId, userId, userId, `Household: ${title.slice(0, 100)}`, 'A household responsibility you scheduled is due.', responsibilityId, dueAt, timeZone, Math.max(Date.now(), dueAt), Date.now(), Date.now());
}
