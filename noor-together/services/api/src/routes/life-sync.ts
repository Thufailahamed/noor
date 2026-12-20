/** Offline-first sync endpoint: idempotent mutation queue with version conflict detection and receipts. */
import { addRecurringPeriod, classifyProduct, normalizeItemName } from '@noor-together/life';
import {
  lifeMealPlanEntryCreateSchema, lifeSavingsContributionSchema, lifeShoppingItemCreateSchema, lifeShoppingItemUpdateSchema,
  lifeSyncPushSchema, lifeTaskCreateSchema, lifeTaskUpdateSchema, lifeTransactionCreateSchema, lifePlannerBlockCreateSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, uid } from '../lib/db';
import { ApiError, readBody, validate } from '../lib/http';
import { findSyncReceipt, todayFor, writeSyncReceipt } from '../lib/life';
import { register } from '../lib/router';
import { addShoppingItemCore } from './life-shopping';
import { createTransactionCore } from './life-finances';
import { emitLifeEvent } from '../lib/intelligent-life';

type Mutation = z.infer<typeof lifeSyncPushSchema>['mutations'][number];
interface SyncResult { clientMutationId: string; entity: string; status: 'applied' | 'duplicate' | 'conflict' | 'failed'; entityId?: string | null; error?: string; server?: unknown }

async function applyShoppingItem(env: Env, ctx: { coupleId: string; userId: string; partnerId: string | null }, m: Mutation, today: string): Promise<{ entityId: string | null; conflict?: unknown }> {
  const payload = m.payload as Record<string, unknown>;
  if (m.op === 'create') {
    const listId = String(payload.listId ?? '');
    const list = await first<Record<string, unknown>>(env, "SELECT * FROM shopping_lists WHERE id=? AND couple_id=? AND deleted_at IS NULL AND status='active' AND (kind='shared' OR owner_id=?)", listId, ctx.coupleId, ctx.userId);
    if (!list) throw new ApiError(404, 'not_found', 'The shopping list is not available offline or was removed');
    const input = validate(lifeShoppingItemCreateSchema, { ...payload, clientMutationId: m.clientMutationId });
    const result = await addShoppingItemCore(env, list as never, ctx.userId, input);
    return { entityId: result.item.id };
  }
  if (m.op === 'delete') {
    const itemId = String(payload.itemId ?? m.entityId ?? '');
    const item = await first<{ id: string; list_id: string; kind: string; owner_id: string | null; version: number }>(env, 'SELECT i.id,i.list_id,l.kind,l.owner_id,i.version FROM shopping_list_items i JOIN shopping_lists l ON l.id=i.list_id WHERE i.id=? AND i.couple_id=?', itemId, ctx.coupleId);
    if (!item) return { entityId: null };
    if (item.kind === 'personal' && item.owner_id !== ctx.userId) throw new ApiError(403, 'forbidden', 'Not your personal list');
    if (m.baseVersion !== null && m.baseVersion !== undefined && m.baseVersion < Number(item.version)) {
      return { entityId: itemId, conflict: { currentVersion: item.version } };
    }
    const now = Date.now();
    await run(env, 'UPDATE shopping_list_items SET deleted_at=?, updated_at=?, version=version+1 WHERE id=?', now, now, itemId);
    if (item.kind === 'shared') await publish(env, ctx.coupleId, 'shopping.item.updated', ctx.userId, { itemId, deleted: true });
    return { entityId: itemId };
  }
  const itemId = String(payload.itemId ?? m.entityId ?? '');
  const item = await first<Record<string, unknown>>(env, 'SELECT i.*,l.kind AS list_kind,l.owner_id AS list_owner FROM shopping_list_items i JOIN shopping_lists l ON l.id=i.list_id WHERE i.id=? AND i.couple_id=? AND i.deleted_at IS NULL', itemId, ctx.coupleId);
  if (!item) throw new ApiError(404, 'not_found', 'This shopping item no longer exists');
  if (item.list_kind === 'personal' && item.list_owner !== ctx.userId) throw new ApiError(403, 'forbidden', 'Not your personal list');
  if (m.baseVersion !== null && m.baseVersion !== undefined && m.baseVersion < Number(item.version)) {
    return { entityId: itemId, conflict: { currentVersion: item.version, checked: Boolean(item.checked), name: item.name, quantity: item.quantity } };
  }
  const prior = await first<{ item_id: string | null }>(env, 'SELECT item_id FROM shopping_item_mutations WHERE list_id=? AND client_mutation_id=?', item.list_id, m.clientMutationId);
  if (prior) return { entityId: prior.item_id };
  const input = validate(lifeShoppingItemUpdateSchema, { ...payload, clientMutationId: m.clientMutationId });
  const now = Date.now();
  const checked = m.op === 'complete' ? 1 : input.checked === undefined ? item.checked : input.checked ? 1 : 0;
  const checkedChanged = Boolean(checked) !== Boolean(item.checked);
  await run(env, 'UPDATE shopping_list_items SET name=?, normalized_name=?, category=?, category_manual=?, quantity=?, unit=?, estimated_price_minor=?, actual_price_minor=?, currency=?, notes=?, favorite=?, checked=?, checked_at=?, checked_by=?, updated_by=?, updated_at=?, version=version+1 WHERE id=?',
    input.name ?? item.name, normalizeItemName(String(input.name ?? item.name)), input.category ?? item.category, input.category ? 1 : item.category_manual,
    input.quantity !== undefined ? input.quantity : item.quantity, input.unit !== undefined ? input.unit : item.unit,
    input.estimatedPriceMinor !== undefined ? input.estimatedPriceMinor : item.estimated_price_minor, input.actualPriceMinor !== undefined ? input.actualPriceMinor : item.actual_price_minor,
    input.currency !== undefined ? input.currency : item.currency, input.notes !== undefined ? input.notes : item.notes,
    input.favorite === undefined ? item.favorite : input.favorite ? 1 : 0, checked, checkedChanged ? (checked ? now : null) : item.checked_at,
    checkedChanged ? (checked ? ctx.userId : null) : item.checked_by, ctx.userId, now, itemId);
  await run(env, 'INSERT OR IGNORE INTO shopping_item_mutations (id,couple_id,list_id,item_id,user_id,client_mutation_id,result_status,created_at) VALUES (?,?,?,?,?,?,?,?)',
    uid(), ctx.coupleId, item.list_id, itemId, ctx.userId, m.clientMutationId, checked ? 'completed' : 'updated', now);
  if (item.list_kind === 'shared') await publish(env, ctx.coupleId, checked ? 'shopping.item.completed' : 'shopping.item.updated', ctx.userId, { itemId, checked: Boolean(checked) });
  if (item.list_kind === 'shared' && checked && checkedChanged) {
    const listRow = await first<{ name: string }>(env, 'SELECT name FROM shopping_lists WHERE id=?', item.list_id);
    const remaining = await first<{ n: number }>(env, 'SELECT COUNT(*) AS n FROM shopping_list_items WHERE list_id=? AND couple_id=? AND checked=0 AND deleted_at IS NULL', item.list_id, ctx.coupleId);
    const freshItem = await first<{ name: string; category: string; quantity: number | null }>(env, 'SELECT name,category,quantity FROM shopping_list_items WHERE id=?', itemId);
    await emitLifeEvent(env, { type: 'shopping.item.completed', coupleId: ctx.coupleId, aggregateType: 'shopping_list_item', aggregateId: itemId, actorId: ctx.userId, ownerId: ctx.userId, scope: 'shared', visibility: 'shared',
      payload: { listId: item.list_id, listName: listRow?.name ?? 'Shared list', itemId, name: freshItem?.name ?? String(item.name), category: freshItem?.category ?? item.category, quantity: freshItem?.quantity ?? null, remainingCount: remaining?.n ?? 0 } });
  }
  return { entityId: itemId };
}

async function applyTask(env: Env, ctx: { coupleId: string; userId: string; partnerId: string | null }, m: Mutation): Promise<{ entityId: string | null; conflict?: unknown }> {
  const payload = m.payload as Record<string, unknown>;
  if (m.op === 'create') {
    const input = validate(lifeTaskCreateSchema, { ...payload, clientMutationId: m.clientMutationId });
    const dup = await first<{ id: string }>(env, 'SELECT id FROM shared_tasks WHERE couple_id=? AND client_mutation_id=?', ctx.coupleId, m.clientMutationId);
    if (dup) return { entityId: dup.id };
    const scope = input.scope ?? 'shared';
    const visibility = input.visibility ?? (scope === 'personal' ? 'private' : 'shared');
    const id = uid(); const now = Date.now();
    await run(env, `INSERT INTO shared_tasks (id,couple_id,title,description,notes,assignee_id,due_date,due_at,reminder_at,created_at,updated_at,category,priority,scope,visibility,created_by,updated_by,status,list_id,recurrence,position,version,client_mutation_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'open',?,?,?,1,?)`,
      id, ctx.coupleId, input.title, input.description ?? null, input.notes ?? null, input.assigneeId === ctx.userId ? ctx.userId : null,
      input.dueDate ?? null, input.dueAt ?? null, input.reminderAt ?? null, now, now, input.category ?? 'general', input.priority ?? 'normal',
      scope, visibility, ctx.userId, ctx.userId, input.listId ?? null, input.recurrence ? JSON.stringify(input.recurrence) : null, input.position ?? 0, m.clientMutationId);
    for (const [i, title] of (input.checklist ?? []).entries()) await run(env, 'INSERT INTO task_checklist_items (id,task_id,couple_id,title,done,position,created_at,updated_at) VALUES (?,?,?,?,0,?,?,?)', uid(), id, ctx.coupleId, title, i, now, now);
    if (visibility === 'shared' && scope === 'shared') await publish(env, ctx.coupleId, 'task.created', ctx.userId, { taskId: id });
    const sharedEvent = visibility === 'shared' && scope === 'shared';
    await emitLifeEvent(env, { type: 'task.created', coupleId: ctx.coupleId, aggregateType: 'task', aggregateId: id, actorId: ctx.userId, ownerId: ctx.userId, scope: sharedEvent ? 'shared' : 'personal', visibility: sharedEvent ? 'shared' : 'private',
      payload: { taskId: id, title: input.title, category: input.category ?? 'general', priority: input.priority ?? 'normal', assigneeId: input.assigneeId === ctx.userId ? ctx.userId : null, createdBy: ctx.userId, scope, visibility } });
    return { entityId: id };
  }
  const taskId = String(payload.taskId ?? m.entityId ?? '');
  const row = await first<Record<string, unknown>>(env, 'SELECT * FROM shared_tasks WHERE id=? AND couple_id=? AND deleted_at IS NULL', taskId, ctx.coupleId);
  if (!row) throw new ApiError(404, 'not_found', 'This task no longer exists');
  if (!(row.visibility === 'shared' && row.scope === 'shared') && row.created_by !== ctx.userId && row.assignee_id !== ctx.userId) throw new ApiError(403, 'forbidden', 'Not your task');
  if (m.baseVersion !== null && m.baseVersion !== undefined && m.baseVersion < Number(row.version)) {
    return { entityId: taskId, conflict: { currentVersion: row.version, status: row.status, title: row.title, dueDate: row.due_date } };
  }
  const input = validate(lifeTaskUpdateSchema, { ...payload, status: m.op === 'complete' ? 'done' : (payload.status ?? undefined) });
  const now = Date.now();
  const status = m.op === 'complete' ? 'done' : input.status ?? row.status;
  const becomingDone = status === 'done' && row.status !== 'done';
  await run(env, `UPDATE shared_tasks SET title=?, notes=?, status=?, due_date=?, priority=?, updated_by=?, updated_at=?, version=version+1, done_at=CASE WHEN ?='done' THEN COALESCE(done_at,?) ELSE done_at END, completed_at=CASE WHEN ?='done' THEN COALESCE(completed_at,?) ELSE completed_at END WHERE id=?`,
    input.title ?? row.title, input.notes !== undefined ? input.notes : row.notes, status, input.dueDate !== undefined ? input.dueDate : row.due_date,
    input.priority ?? row.priority, ctx.userId, now, status, now, status, now, taskId);
  if (becomingDone) {
    await run(env, 'INSERT INTO task_completion_history (id,task_id,couple_id,completed_by,completed_at,note) VALUES (?,?,?,?,?,NULL)', uid(), taskId, ctx.coupleId, ctx.userId, now);
    const recurrence = input.recurrence ?? (typeof row.recurrence === 'string' && row.recurrence ? JSON.parse(row.recurrence) as { frequency?: 'daily' | 'weekly' | 'monthly' | 'yearly'; interval?: number } : null);
    if (recurrence?.frequency) {
      const base = String(input.dueDate ?? row.due_date ?? (await todayFor(env, ctx.userId)).date);
      const nextDate = addRecurringPeriod(base, recurrence.frequency, Math.max(1, recurrence.interval ?? 1));
      await run(env, `INSERT INTO shared_tasks (id,couple_id,title,description,notes,assignee_id,due_date,created_at,updated_at,category,priority,scope,visibility,created_by,updated_by,status,list_id,recurrence,recurrence_parent_id,position,version)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'open',?,?,?,?,1)`,
        uid(), ctx.coupleId, row.title, row.description, row.notes, row.assignee_id, nextDate, now, now, row.category, row.priority, row.scope, row.visibility, row.created_by, ctx.userId, row.list_id, JSON.stringify(recurrence), row.recurrence_parent_id ?? taskId, row.position);
    }
  }
  if (row.visibility !== 'private') await publish(env, ctx.coupleId, becomingDone ? 'task.completed' : 'task.updated', ctx.userId, { taskId });
  if (becomingDone) {
    const remaining = await first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND status NOT IN ('done','cancelled') AND scope='shared' AND visibility='shared'", ctx.coupleId);
    const sharedEvent = row.visibility === 'shared' && row.scope === 'shared';
    await emitLifeEvent(env, { type: 'task.completed', coupleId: ctx.coupleId, aggregateType: 'task', aggregateId: taskId, actorId: ctx.userId, ownerId: ctx.userId, scope: sharedEvent ? 'shared' : 'personal', visibility: sharedEvent ? 'shared' : 'private',
      payload: { taskId, title: input.title ?? row.title, category: input.category ?? row.category, completedBy: ctx.userId, remainingOpenCount: remaining?.n ?? 0, visibility: row.visibility, scope: row.scope } });
  }
  return { entityId: taskId };
}

async function applyMeal(env: Env, ctx: { coupleId: string; userId: string }, m: Mutation): Promise<{ entityId: string | null; conflict?: unknown }> {
  const payload = m.payload as Record<string, unknown>;
  if (m.op === 'create') {
    const input = validate(lifeMealPlanEntryCreateSchema, { ...payload, clientMutationId: m.clientMutationId });
    const dup = await first<{ id: string }>(env, 'SELECT id FROM meal_plan_entries WHERE couple_id=? AND client_mutation_id=?', ctx.coupleId, m.clientMutationId);
    if (dup) return { entityId: dup.id };
    const id = uid(); const now = Date.now();
    const prep = JSON.stringify((input.prepTasks ?? []).map((label, i) => ({ id: `prep-${i}`, label, done: false })));
    await run(env, `INSERT INTO meal_plan_entries (id,couple_id,day,meal,custom_meal,title,notes,recipe_id,servings,assigned_to,guest_count,created_by,created_at,updated_at,leftover_plan,prep_tasks,status,leftover_of_id,visibility,version,client_mutation_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?)`,
      id, ctx.coupleId, input.day, input.meal, input.customMeal ?? null, input.title, input.notes ?? null, input.recipeId ?? null,
      input.servings ?? 2, input.assignedTo ?? null, input.guestCount ?? 0, ctx.userId, now, now, input.leftoverPlan ?? null, prep,
      input.status ?? 'planned', input.leftOverOfId ?? null, input.visibility ?? 'shared', m.clientMutationId);
    if ((input.visibility ?? 'shared') === 'shared') await publish(env, ctx.coupleId, 'meal.plan.updated', ctx.userId, { mealId: id, day: input.day });
    await emitLifeEvent(env, { type: 'meal.plan.updated', coupleId: ctx.coupleId, aggregateType: 'meal_plan_entry', aggregateId: id, actorId: ctx.userId, ownerId: ctx.userId,
      scope: (input.visibility ?? 'shared') === 'shared' ? 'shared' : 'personal', visibility: (input.visibility ?? 'shared') === 'shared' ? 'shared' : 'private',
      payload: { mealEntryId: id, day: input.day, meal: input.meal, title: input.title, recipeId: input.recipeId ?? null, servings: input.servings ?? 2, visibility: input.visibility ?? 'shared', ingredientCount: 0 } });
    return { entityId: id };
  }
  const mealId = String(payload.mealId ?? m.entityId ?? '');
  const row = await first<Record<string, unknown>>(env, 'SELECT * FROM meal_plan_entries WHERE id=? AND couple_id=?', mealId, ctx.coupleId);
  if (!row) throw new ApiError(404, 'not_found', 'This meal entry no longer exists');
  if (row.visibility !== 'shared' && row.created_by !== ctx.userId) throw new ApiError(403, 'forbidden', 'Not your meal entry');
  if (m.baseVersion !== null && m.baseVersion !== undefined && m.baseVersion < Number(row.version)) return { entityId: mealId, conflict: { currentVersion: row.version, title: row.title, status: row.status } };
  const now = Date.now();
  const status = m.op === 'complete' ? 'prepared' : (payload.status as string | undefined) ?? row.status;
  const becomingPrepared = status === 'prepared' && row.status !== 'prepared';
  await run(env, 'UPDATE meal_plan_entries SET title=?, notes=?, servings=?, status=?, prepared_at=?, prepared_by=?, updated_at=?, version=version+1 WHERE id=?',
    (payload.title as string | undefined) ?? row.title, payload.notes !== undefined ? payload.notes : row.notes,
    typeof payload.servings === 'number' ? payload.servings : row.servings, status, becomingPrepared ? now : row.prepared_at,
    becomingPrepared ? ctx.userId : row.prepared_by, now, mealId);
  if (row.visibility === 'shared') await publish(env, ctx.coupleId, 'meal.plan.updated', ctx.userId, { mealId });
  const freshMeal = await first<Record<string, unknown>>(env, 'SELECT * FROM meal_plan_entries WHERE id=?', mealId);
  await emitLifeEvent(env, { type: 'meal.plan.updated', coupleId: ctx.coupleId, aggregateType: 'meal_plan_entry', aggregateId: mealId, actorId: ctx.userId, ownerId: ctx.userId,
    scope: row.visibility === 'shared' ? 'shared' : 'personal', visibility: row.visibility === 'shared' ? 'shared' : 'private',
    payload: { mealEntryId: mealId, day: freshMeal?.day ?? row.day, meal: freshMeal?.meal ?? row.meal, title: freshMeal?.title ?? row.title, recipeId: freshMeal?.recipe_id ?? row.recipe_id, servings: freshMeal?.servings ?? row.servings, visibility: row.visibility, ingredientCount: 0 } });
  return { entityId: mealId };
}

async function applySavingsContribution(env: Env, ctx: { coupleId: string; userId: string; partnerId: string | null }, m: Mutation): Promise<{ entityId: string | null; conflict?: unknown }> {
  const payload = m.payload as Record<string, unknown>;
  const goalId = String(payload.goalId ?? m.entityId ?? '');
  const row = await first<{ id: string; saved_minor: number; target_minor: number; currency: string; status: string; visibility: string; owner_id: string | null; goal_id: string | null; version: number }>(env,
    "SELECT * FROM savings_goals WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", goalId, ctx.coupleId, ctx.userId);
  if (!row) throw new ApiError(404, 'not_found', 'Savings goal is not available');
  if (m.baseVersion !== null && m.baseVersion !== undefined && m.baseVersion < row.version) return { entityId: goalId, conflict: { currentVersion: row.version, savedMinor: row.saved_minor } };
  const input = validate(lifeSavingsContributionSchema, { ...payload, clientMutationId: m.clientMutationId });
  if ((input.currency ?? row.currency) !== row.currency) throw new ApiError(400, 'validation_failed', 'Use the goal currency');
  const next = row.saved_minor + input.amountMinor;
  if (next < 0) throw new ApiError(400, 'validation_failed', 'Savings cannot become negative');
  const now = Date.now();
  const { date: today } = await todayFor(env, ctx.userId);
  const contributionId = uid();
  await run(env, 'INSERT INTO savings_contributions (id,goal_id,couple_id,user_id,amount_minor,currency,contributed_on,note,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    contributionId, goalId, ctx.coupleId, ctx.userId, input.amountMinor, row.currency, input.contributedOn ?? today, input.note ?? null, ctx.userId, now);
  const status = next >= row.target_minor ? 'achieved' : row.status === 'achieved' ? 'active' : row.status;
  await run(env, 'UPDATE savings_goals SET saved_minor=?, status=?, updated_at=?, version=version+1 WHERE id=?', next, status, now, goalId);
  if (row.goal_id) await run(env, "UPDATE shared_goals SET progress=?, status=CASE WHEN ?='achieved' THEN 'done' ELSE status END, updated_at=? WHERE id=?", Math.max(0, Math.min(100, Math.round((next * 100) / row.target_minor))), status, now, row.goal_id);
  await writeSyncReceipt(env, ctx.coupleId, ctx.userId, m.clientMutationId, 'savings_contribution', contributionId, 'created');
  if (row.visibility === 'shared') {
    await publish(env, ctx.coupleId, 'savings.goal.updated', ctx.userId, { goalId });
    await emitLifeEvent(env, { type: 'savings.contribution.recorded', coupleId: ctx.coupleId, aggregateType: 'savings_goal', aggregateId: goalId, actorId: ctx.userId, ownerId: ctx.userId, scope: 'shared', visibility: 'shared',
      payload: { goalId, goalName: 'Savings goal', amountMinor: input.amountMinor, currency: row.currency, savedMinor: next, targetMinor: row.target_minor, progressBasisPoints: row.target_minor > 0 ? Math.round((next * 10_000) / row.target_minor) : 0 } });
  }
  return { entityId: goalId };
}

async function applyPlannerBlock(env: Env, ctx: { coupleId: string; userId: string }, m: Mutation): Promise<{ entityId: string | null; conflict?: unknown }> {
  const payload = m.payload as Record<string, unknown>;
  if (m.op === 'create') {
    const input = validate(lifePlannerBlockCreateSchema, payload);
    const id = uid(); const now = Date.now();
    await run(env, `INSERT INTO planner_time_blocks (id,couple_id,user_id,plan_date,title,start_at,end_at,block_type,task_id,flexible,status,color,notes,source,version,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?, 'planned',?,?,'manual',1,?,?)`, id, ctx.coupleId, ctx.userId, input.planDate, input.title, input.startAt, input.endAt, input.blockType ?? 'task', input.taskId ?? null, input.flexible === false ? 0 : 1, input.color ?? null, input.notes ?? null, now, now);
    await publish(env, ctx.coupleId, 'planner.updated', ctx.userId, { date: input.planDate });
    return { entityId: id };
  }
  const blockId = String(payload.blockId ?? payload.id ?? m.entityId ?? '');
  const row = await first<Record<string, unknown>>(env, 'SELECT * FROM planner_time_blocks WHERE id=? AND couple_id=? AND user_id=?', blockId, ctx.coupleId, ctx.userId);
  if (!row) throw new ApiError(404, 'not_found', 'This planner block no longer exists');
  if (m.baseVersion !== null && m.baseVersion !== undefined && m.baseVersion < Number(row.version)) return { entityId: blockId, conflict: { currentVersion: row.version, title: row.title, startAt: row.start_at, endAt: row.end_at } };
  const now = Date.now();
  if (m.op === 'delete') {
    await run(env, "UPDATE planner_time_blocks SET status='cancelled', updated_at=?, version=version+1 WHERE id=?", now, blockId);
  } else {
    const startAt = typeof payload.startAt === 'number' ? payload.startAt : Number(row.start_at);
    const endAt = typeof payload.endAt === 'number' ? payload.endAt : Number(row.end_at);
    if (endAt <= startAt) throw new ApiError(400, 'validation_failed', 'End must be after start');
    if ((startAt !== Number(row.start_at) || endAt !== Number(row.end_at)) && !row.flexible) throw new ApiError(409, 'fixed_block_requires_confirmation', 'Fixed blocks cannot be moved offline without confirmation');
    await run(env, 'UPDATE planner_time_blocks SET title=?, start_at=?, end_at=?, block_type=?, status=?, notes=?, updated_at=?, version=version+1 WHERE id=?',
      typeof payload.title === 'string' ? payload.title.slice(0, 160) : row.title, startAt, endAt, typeof payload.blockType === 'string' ? payload.blockType : row.block_type,
      m.op === 'complete' ? 'done' : typeof payload.status === 'string' ? payload.status : row.status,
      payload.notes !== undefined ? payload.notes : row.notes, now, blockId);
  }
  await publish(env, ctx.coupleId, 'planner.updated', ctx.userId, { date: String(row.plan_date) });
  return { entityId: blockId };
}

async function applyProjectTask(env: Env, ctx: { coupleId: string; userId: string }, m: Mutation): Promise<{ entityId: string | null; conflict?: unknown }> {
  const payload = m.payload as Record<string, unknown>;
  const now = Date.now();
  if (m.op === 'create') {
    const projectId = String(payload.projectId ?? '');
    const project = await first<{ id: string; title: string; visibility: string; owner_id: string | null }>(env, 'SELECT id,title,visibility,owner_id FROM life_projects WHERE id=? AND couple_id=? AND deleted_at IS NULL', projectId, ctx.coupleId);
    if (!project || (project.visibility === 'private' && project.owner_id !== ctx.userId)) throw new ApiError(404, 'not_found', 'This project is not available');
    const title = String(payload.title ?? '').trim();
    if (!title) throw new ApiError(400, 'validation_failed', 'Task title is required');
    const id = uid();
    const pos = (await first<{ p: number | null }>(env, 'SELECT MAX(position) AS p FROM project_tasks WHERE project_id=?', projectId))?.p ?? -1;
    await run(env, `INSERT INTO project_tasks (id,project_id,couple_id,title,description,category,stage,status,priority,estimated_minutes,due_date,position,created_at,updated_at,version)
      VALUES (?,?,?,?,?,?,?,'todo',?,?,?,?,?,?,1)`, id, projectId, ctx.coupleId, title.slice(0, 200), typeof payload.description === 'string' ? payload.description : null,
      typeof payload.category === 'string' ? payload.category : 'general', typeof payload.stage === 'string' ? payload.stage : null, typeof payload.priority === 'string' ? payload.priority : 'normal',
      typeof payload.estimatedMinutes === 'number' ? payload.estimatedMinutes : null, typeof payload.dueDate === 'string' ? payload.dueDate : null, pos + 1, now, now);
    await run(env, 'INSERT INTO project_history (id,project_id,couple_id,actor_id,event_type,summary,created_at) VALUES (?,?,?,?,?,?,?)', uid(), projectId, ctx.coupleId, ctx.userId, 'task.created.offline', `Offline task added: ${title.slice(0, 100)}`, now);
    await publish(env, ctx.coupleId, 'project.updated', ctx.userId, { projectId });
    return { entityId: id };
  }
  const taskId = String(payload.taskId ?? m.entityId ?? '');
  const row = await first<Record<string, unknown>>(env, 'SELECT t.*, p.visibility AS project_visibility, p.owner_id AS project_owner FROM project_tasks t JOIN life_projects p ON p.id=t.project_id WHERE t.id=? AND t.couple_id=? AND t.deleted_at IS NULL AND p.deleted_at IS NULL', taskId, ctx.coupleId);
  if (!row || (row.project_visibility === 'private' && row.project_owner !== ctx.userId)) throw new ApiError(404, 'not_found', 'This project task no longer exists');
  if (m.baseVersion !== null && m.baseVersion !== undefined && m.baseVersion < Number(row.version)) return { entityId: taskId, conflict: { currentVersion: row.version, status: row.status, title: row.title } };
  const status = m.op === 'complete' ? 'done' : typeof payload.status === 'string' ? payload.status : row.status;
  const becomingDone = status === 'done' && row.status !== 'done';
  await run(env, 'UPDATE project_tasks SET title=?, status=?, due_date=?, completed_at=?, completed_by=?, updated_at=?, version=version+1 WHERE id=?',
    typeof payload.title === 'string' && payload.title.trim() ? payload.title.trim().slice(0, 200) : row.title, status,
    payload.dueDate !== undefined ? payload.dueDate : row.due_date, becomingDone ? now : status === 'done' ? row.completed_at : null,
    becomingDone ? ctx.userId : status === 'done' ? row.completed_by : null, now, taskId);
  await publish(env, ctx.coupleId, 'project.updated', ctx.userId, { projectId: String(row.project_id), taskId });
  return { entityId: taskId };
}

export function lifeSyncRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'post', path: '/life/sync/push', summary: 'Push queued offline mutations idempotently; returns applied, duplicate, conflict or failed per mutation', auth: 'couple', body: lifeSyncPushSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeSyncPushSchema);
    const env = c.env; const ctx = { coupleId: c.get('coupleId'), userId: c.get('userId'), partnerId: c.get('partnerId') };
    const { date: today } = await todayFor(env, ctx.userId);
    const results: SyncResult[] = [];
    for (const m of input.mutations) {
      try {
        const receipt = await findSyncReceipt(env, ctx.coupleId, m.clientMutationId);
        if (receipt) {
          results.push({ clientMutationId: m.clientMutationId, entity: m.entity, status: 'duplicate', entityId: receipt.entity_id });
          continue;
        }
        let outcome: { entityId: string | null; conflict?: unknown };
        if (m.entity === 'shopping_item') outcome = await applyShoppingItem(env, ctx, m, today);
        else if (m.entity === 'task') outcome = await applyTask(env, ctx, m);
        else if (m.entity === 'meal_plan_entry') outcome = await applyMeal(env, ctx, m);
        else if (m.entity === 'financial_transaction') {
          if (m.op === 'create') {
            const txInput = validate(lifeTransactionCreateSchema, { ...m.payload, clientMutationId: m.clientMutationId });
            const created = await createTransactionCore(env, { userId: ctx.userId, partnerId: ctx.partnerId, coupleId: ctx.coupleId }, txInput);
            outcome = { entityId: created.transaction.id };
            if (created.duplicate) { results.push({ clientMutationId: m.clientMutationId, entity: m.entity, status: 'duplicate', entityId: created.transaction.id }); continue; }
          } else throw new ApiError(400, 'sync_update_unsupported', 'Offline edits to financial transactions are saved as drafts locally and must be confirmed online.');
        } else if (m.entity === 'savings_contribution') outcome = await applySavingsContribution(env, ctx, m);
        else if (m.entity === 'planner_time_block') outcome = await applyPlannerBlock(env, ctx, m);
        else if (m.entity === 'project_task') outcome = await applyProjectTask(env, ctx, m);
        else throw new ApiError(400, 'sync_entity_unsupported', 'This entity type cannot be synced offline');
        if (outcome.conflict) {
          results.push({ clientMutationId: m.clientMutationId, entity: m.entity, status: 'conflict', entityId: outcome.entityId, error: 'version_conflict', server: outcome.conflict });
          continue;
        }
        if (m.entity !== 'savings_contribution' || m.op !== 'create') await writeSyncReceipt(env, ctx.coupleId, ctx.userId, m.clientMutationId, m.entity, outcome.entityId, 'applied');
        results.push({ clientMutationId: m.clientMutationId, entity: m.entity, status: 'applied', entityId: outcome.entityId });
      } catch (error) {
        const code = error instanceof ApiError ? error.code : 'sync_failed';
        results.push({ clientMutationId: m.clientMutationId, entity: m.entity, status: 'failed', error: code });
      }
    }
    void all;
    return c.json({ results, applied: results.filter((r) => r.status === 'applied').length, duplicates: results.filter((r) => r.status === 'duplicate').length, conflicts: results.filter((r) => r.status === 'conflict').length, failed: results.filter((r) => r.status === 'failed').length });
  });
}
