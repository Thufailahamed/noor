/** Future planning: shared life goals, dream boards, roadmap and date planner (reusing existing date_ideas). */
import {
  lifeDatePlanCreateSchema, lifeDatePlanRespondSchema, lifeDatePlanUpdateSchema, lifeDreamBoardCreateSchema,
  lifeDreamBoardUpdateSchema, lifeDreamElementSchema, lifeGoalChecklistSchema, lifeGoalCreateSchema, lifeGoalLinkSchema,
  lifeGoalMilestoneCreateSchema, lifeGoalMilestoneUpdateSchema, lifeGoalUpdatePostSchema, lifeGoalUpdateSchema, lifeRoadmapEntrySchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { recordConnectionEvent } from '../lib/connection';
import { all, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { addActivity, ensureDefaultCalendar, parseJson, todayFor } from '../lib/life';
import { emitLifeEvent } from '../lib/intelligent-life';
import { register } from '../lib/router';

interface GoalRow {
  id: string; couple_id: string; title: string; kind: string; due_date: string | null; status: string; created_at: number; updated_at: number;
  description: string | null; scope: string; owner_id: string | null; visibility: string; horizon: string; category: string;
  target_date: string | null; progress: number; illustration_key: string | null; related_savings_goal_id: string | null;
  created_by: string | null; version: number; sort_order: number;
}

function goalVisible(row: { visibility: string; owner_id: string | null }, userId: string): boolean {
  return row.visibility === 'shared' || row.owner_id === userId;
}

async function loadGoal(env: Env, id: string, coupleId: string, userId: string): Promise<GoalRow> {
  const row = await first<GoalRow>(env, 'SELECT * FROM shared_goals WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
  if (!row || !goalVisible(row, userId)) throw notFound();
  return row;
}

async function goalDto(env: Env, row: GoalRow, userId: string) {
  const [milestones, checklist, updates] = await Promise.all([
    all<{ id: string; title: string; description: string | null; due_date: string | null; position: number; done_at: number | null; completed_by: string | null }>(env, 'SELECT id,title,description,due_date,position,done_at,completed_by FROM goal_milestones WHERE goal_id=? ORDER BY position, created_at', row.id),
    all<{ id: string; title: string; done: number; position: number }>(env, 'SELECT id,title,done,position FROM life_goal_checklist_items WHERE goal_id=? ORDER BY position', row.id),
    all<{ id: string; body: string; progress: number | null; created_at: number }>(env, 'SELECT id,body,progress,created_at FROM life_goal_updates WHERE goal_id=? ORDER BY created_at DESC LIMIT 50', row.id),
  ]);
  return {
    id: row.id, title: row.title, description: row.description, kind: row.kind, scope: row.scope, visibility: row.visibility,
    horizon: row.horizon, category: row.category, status: row.status, targetDate: row.target_date ?? row.due_date, progress: row.progress,
    illustrationKey: row.illustration_key, relatedSavingsGoalId: row.related_savings_goal_id, ownerId: row.owner_id,
    mine: row.owner_id === userId || row.created_by === userId,
    milestones: milestones.map((m) => ({ id: m.id, title: m.title, description: m.description, dueDate: m.due_date, position: m.position, doneAt: m.done_at, completedBy: m.completed_by })),
    checklist: checklist.map((c) => ({ id: c.id, title: c.title, done: Boolean(c.done), position: c.position })),
    updates: updates.map((u) => ({ id: u.id, body: u.body, progress: u.progress, createdAt: u.created_at })),
    version: row.version, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

interface BoardRow {
  id: string; couple_id: string; title: string; created_at: number; updated_at: number; owner_id: string | null; visibility: string;
  category: string; description: string | null; cover_key: string | null; template_key: string | null; document: string; version: number;
  updated_by: string | null; deleted_at: number | null;
}

async function loadBoard(env: Env, id: string, coupleId: string, userId: string): Promise<BoardRow> {
  const row = await first<BoardRow>(env, 'SELECT * FROM dream_boards WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
  if (!row || (row.visibility === 'private' && row.owner_id !== userId)) throw notFound();
  return row;
}

async function boardDto(env: Env, row: BoardRow, userId: string) {
  const elements = await all<Record<string, unknown>>(env, 'SELECT * FROM dream_board_elements WHERE board_id=? ORDER BY z_index, created_at', row.id);
  return {
    id: row.id, title: row.title, description: row.description, category: row.category, visibility: row.visibility, coverKey: row.cover_key,
    templateKey: row.template_key, document: parseJson<Record<string, unknown>>(row.document, {}), ownerId: row.owner_id,
    mine: row.owner_id === userId, version: row.version, createdAt: row.created_at, updatedAt: row.updated_at,
    elements: elements.map((e) => ({
      id: e.id, kind: e.kind, title: e.title, body: e.body, mediaId: e.media_id, savingsGoalId: e.savings_goal_id,
      lifeGoalId: e.life_goal_id, x: e.x, y: e.y, width: e.width, height: e.height, rotation: e.rotation,
      zIndex: e.z_index, style: parseJson<Record<string, unknown>>(e.style as string, {}),
    })),
  };
}

interface DateIdeaRow {
  id: string; category: string; title: string; description: string; duration_minutes: number; cost_category: string;
  preparation: string; setting: string; long_distance: number; illustration_key: string | null;
}

function datePlanDto(plan: Record<string, unknown>, idea: { title: string; description: string; duration_minutes: number; cost_category: string; setting: string; long_distance: number; illustration_key: string | null }, tasks: Array<{ id: string; title: string; done: number; position: number }>) {
  return {
    id: plan.id, ideaId: plan.idea_id, title: idea.title, description: idea.description, status: plan.status,
    suggestedBy: plan.suggested_by, note: plan.note, plannedFor: plan.planned_for, estimatedBudgetMinor: plan.estimated_budget_minor,
    currency: plan.currency, location: plan.location, calendarEventId: plan.calendar_event_id, memoryId: plan.memory_id,
    completedAt: plan.completed_at, collectionKey: plan.collection_key ?? null, createdBy: plan.created_by,
    version: plan.version, createdAt: plan.created_at, updatedAt: plan.updated_at, durationMinutes: idea.duration_minutes,
    costCategory: idea.cost_category, setting: idea.setting, longDistance: Boolean(idea.long_distance), illustrationKey: idea.illustration_key,
    tasks: tasks.map((t) => ({ id: t.id, title: t.title, done: Boolean(t.done), position: t.position })),
  };
}

async function loadDatePlan(env: Env, id: string, coupleId: string) {
  const plan = await first<Record<string, unknown>>(env, 'SELECT * FROM couple_date_ideas WHERE id=? AND couple_id=?', id, coupleId);
  if (!plan) throw notFound();
  const idea = await first<DateIdeaRow>(env, 'SELECT * FROM date_ideas WHERE id=?', plan.idea_id);
  if (!idea) throw notFound();
  const tasks = await all<{ id: string; title: string; done: number; position: number }>(env, 'SELECT id,title,done,position FROM date_plan_tasks WHERE couple_date_idea_id=? ORDER BY position', id);
  return { plan, idea, tasks, dto: datePlanDto(plan, idea, tasks) };
}

export function lifeFutureRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Life goals ------ */
  register(app, { method: 'get', path: '/life/goals', summary: 'Personal and shared life goals with milestones, checklists and progress updates', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ status: z.string().max(20).optional(), scope: z.enum(['personal', 'shared']).optional(), horizon: z.string().max(20).optional() }), c.req.query());
    const where = ['couple_id=?', 'deleted_at IS NULL', "(visibility='shared' OR owner_id=?)"];
    const args: unknown[] = [c.get('coupleId'), c.get('userId')];
    if (q.status) { where.push('status=?'); args.push(q.status); }
    if (q.scope) { where.push('scope=?'); args.push(q.scope); }
    if (q.horizon) { where.push('horizon=?'); args.push(q.horizon); }
    const rows = await all<GoalRow>(c.env, `SELECT * FROM shared_goals WHERE ${where.join(' AND ')} AND kind<>'savings' ORDER BY sort_order, updated_at DESC LIMIT 200`, ...args);
    return c.json({ items: await Promise.all(rows.map((r) => goalDto(c.env, r, c.get('userId')))) });
  });

  register(app, { method: 'post', path: '/life/goals', summary: 'Create a life goal with optional milestones and checklist', auth: 'couple', body: lifeGoalCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeGoalCreateSchema);
    const env = c.env; const userId = c.get('userId');
    const scope = input.scope ?? 'shared';
    const visibility = input.visibility ?? (scope === 'shared' ? 'shared' : 'private');
    if (input.relatedSavingsGoalId) {
      const sg = await first<{ id: string }>(env, "SELECT id FROM savings_goals WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", input.relatedSavingsGoalId, c.get('coupleId'), userId);
      if (!sg) throw new ApiError(400, 'validation_failed', 'That savings goal is not available');
    }
    const id = uid(); const now = Date.now();
    await run(env, `INSERT INTO shared_goals (id,couple_id,title,kind,due_date,status,created_at,updated_at,description,scope,owner_id,visibility,horizon,category,target_date,progress,illustration_key,related_savings_goal_id,created_by,version,sort_order)
      VALUES (?,?,?,'goal',?,'active',?,?,?,?,?,?,?,?,?,0,?,?,?,1,?)`,
      id, c.get('coupleId'), input.title, input.targetDate ?? null, now, now, input.description ?? null, scope, userId, visibility,
      input.horizon ?? 'medium_term', input.category ?? 'other', input.targetDate ?? null, input.illustrationKey ?? null,
      input.relatedSavingsGoalId ?? null, userId, (await first<{ n: number }>(env, 'SELECT COALESCE(MAX(sort_order),-1)+1 AS n FROM shared_goals WHERE couple_id=?', c.get('coupleId')))?.n ?? 0);
    for (const [i, m] of (input.milestones ?? []).entries()) {
      await run(env, 'INSERT INTO goal_milestones (id,goal_id,title,created_at,description,due_date,position) VALUES (?,?,?,?,?,?,?)', uid(), id, m.title, now, m.description ?? null, m.dueDate ?? null, i);
    }
    for (const [i, title] of (input.checklist ?? []).entries()) {
      await run(env, 'INSERT INTO life_goal_checklist_items (id,goal_id,couple_id,title,done,position,created_at,updated_at) VALUES (?,?,?,?,0,?,?,?)', uid(), id, c.get('coupleId'), title, i, now, now);
    }
    if (visibility === 'shared') await publish(env, c.get('coupleId'), 'life.goal.updated', userId, { goalId: id });
    const row = await loadGoal(env, id, c.get('coupleId'), userId);
    return c.json(await goalDto(env, row, userId), 201);
  });

  register(app, { method: 'get', path: '/life/goals/:id', summary: 'One life goal with milestones, checklist and updates', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadGoal(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await goalDto(c.env, row, c.get('userId')));
  });

  register(app, { method: 'patch', path: '/life/goals/:id', summary: 'Update, pause, revise or abandon a goal without penalties', auth: 'couple', body: lifeGoalUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeGoalUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await loadGoal(env, id, c.get('coupleId'), userId);
    if (row.visibility === 'private' && row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the owner can edit a private goal');
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This goal changed on another device');
    if (input.relatedSavingsGoalId) {
      const sg = await first<{ id: string }>(env, "SELECT id FROM savings_goals WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", input.relatedSavingsGoalId, c.get('coupleId'), userId);
      if (!sg) throw new ApiError(400, 'validation_failed', 'That savings goal is not available');
    }
    const now = Date.now();
    const status = input.status ?? row.status;
    const pausedAt = status === 'paused' ? now : status === 'active' ? null : (row as GoalRow & { paused_at?: number | null }).paused_at ?? null;
    const abandonedAt = status === 'archived' ? now : null;
    await run(env, `UPDATE shared_goals SET title=?, description=?, scope=?, visibility=?, horizon=?, category=?, target_date=?, due_date=?, illustration_key=?, related_savings_goal_id=?, status=?, progress=?, paused_at=?, abandoned_at=?, updated_at=?, version=version+1 WHERE id=?`,
      input.title ?? row.title, input.description !== undefined ? input.description : row.description, input.scope ?? row.scope,
      input.visibility ?? row.visibility, input.horizon ?? row.horizon, input.category ?? row.category,
      input.targetDate !== undefined ? input.targetDate : row.target_date, input.targetDate !== undefined ? input.targetDate : row.due_date,
      input.illustrationKey !== undefined ? input.illustrationKey : row.illustration_key,
      input.relatedSavingsGoalId !== undefined ? input.relatedSavingsGoalId : row.related_savings_goal_id,
      status, input.progress ?? row.progress, pausedAt, abandonedAt, now, id);
    if (row.visibility === 'shared' || input.visibility === 'shared') await publish(env, c.get('coupleId'), 'life.goal.updated', userId, { goalId: id });
    const fresh = await loadGoal(env, id, c.get('coupleId'), userId);
    return c.json(await goalDto(env, fresh, userId));
  });

  register(app, { method: 'post', path: '/life/goals/:id/milestones', summary: 'Add a custom milestone', auth: 'couple', body: lifeGoalMilestoneCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeGoalMilestoneCreateSchema);
    const goal = await loadGoal(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const id = uid(); const now = Date.now();
    const position = (await first<{ n: number }>(c.env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM goal_milestones WHERE goal_id=?', goal.id))?.n ?? 0;
    await run(c.env, 'INSERT INTO goal_milestones (id,goal_id,title,created_at,description,due_date,position) VALUES (?,?,?,?,?,?,?)', id, goal.id, input.title, now, input.description ?? null, input.dueDate ?? null, position);
    await run(c.env, 'UPDATE shared_goals SET updated_at=?, version=version+1 WHERE id=?', now, goal.id);
    if (goal.visibility === 'shared') await publish(c.env, c.get('coupleId'), 'life.goal.updated', c.get('userId'), { goalId: goal.id });
    return c.json({ id, title: input.title, description: input.description ?? null, dueDate: input.dueDate ?? null, position, doneAt: null, completedBy: null }, 201);
  });

  register(app, { method: 'patch', path: '/life/goals/:id/milestones/:milestoneId', summary: 'Update or complete a milestone', auth: 'couple', body: lifeGoalMilestoneUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeGoalMilestoneUpdateSchema);
    const env = c.env; const userId = c.get('userId');
    const goal = await loadGoal(env, c.req.param('id')!, c.get('coupleId'), userId);
    const row = await first<{ id: string; title: string; description: string | null; due_date: string | null; done_at: number | null; completed_by: string | null; position: number }>(env, 'SELECT * FROM goal_milestones WHERE id=? AND goal_id=?', c.req.param('milestoneId')!, goal.id);
    if (!row) throw notFound();
    const now = Date.now();
    const doneAt = input.done === undefined ? row.done_at : input.done ? now : null;
    await run(env, 'UPDATE goal_milestones SET title=?, description=?, due_date=?, done_at=?, completed_by=? WHERE id=?',
      input.title ?? row.title, input.description !== undefined ? input.description : row.description, input.dueDate !== undefined ? input.dueDate : row.due_date,
      doneAt, input.done ? userId : input.done === false ? null : row.completed_by, row.id);
    if (input.done !== undefined) {
      const allMs = await all<{ done_at: number | null }>(env, 'SELECT done_at FROM goal_milestones WHERE goal_id=?', goal.id);
      const done = allMs.filter((m) => m.done_at !== null).length;
      const progress = allMs.length ? Math.round((done * 100) / allMs.length) : goal.progress;
      await run(env, 'UPDATE shared_goals SET progress=?, updated_at=?, version=version+1 WHERE id=?', progress, now, goal.id);
    }
    if (goal.visibility === 'shared') await publish(env, c.get('coupleId'), 'life.goal.updated', userId, { goalId: goal.id });
    if (input.done === true && goal.visibility === 'shared') {
      const goalRow = await first<{ title: string; progress: number }>(env, 'SELECT title,progress FROM shared_goals WHERE id=?', goal.id);
      await emitLifeEvent(env, { type: 'goal.milestone.completed', coupleId: c.get('coupleId'), aggregateType: 'goal_milestone', aggregateId: row.id, actorId: userId, ownerId: userId, scope: 'shared', visibility: 'shared',
        payload: { goalId: goal.id, goalTitle: goalRow?.title ?? 'Shared goal', milestoneId: row.id, milestoneTitle: input.title ?? row.title, progress: goalRow?.progress ?? 0 } });
    }
    return c.json({ id: row.id, title: input.title ?? row.title, description: input.description !== undefined ? input.description : row.description, dueDate: input.dueDate !== undefined ? input.dueDate : row.due_date, doneAt, completedBy: input.done ? userId : null });
  });

  register(app, { method: 'delete', path: '/life/goals/:id/milestones/:milestoneId', summary: 'Remove a milestone', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const goal = await loadGoal(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const res = await run(c.env, 'DELETE FROM goal_milestones WHERE id=? AND goal_id=?', c.req.param('milestoneId')!, goal.id);
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/goals/:id/checklist', summary: 'Add a goal checklist item', auth: 'couple', body: lifeGoalChecklistSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeGoalChecklistSchema);
    const goal = await loadGoal(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const id = uid(); const now = Date.now();
    const position = (await first<{ n: number }>(c.env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM life_goal_checklist_items WHERE goal_id=?', goal.id))?.n ?? 0;
    await run(c.env, 'INSERT INTO life_goal_checklist_items (id,goal_id,couple_id,title,done,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)', id, goal.id, c.get('coupleId'), input.title, input.done ? 1 : 0, position, now, now);
    return c.json({ id, title: input.title, done: Boolean(input.done), position }, 201);
  });

  register(app, { method: 'patch', path: '/life/goals/:goalId/checklist/:itemId', summary: 'Update or complete a goal checklist item', auth: 'couple', body: z.object({ title: z.string().trim().min(1).max(200).optional(), done: z.boolean().optional() }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ title: z.string().trim().min(1).max(200).optional(), done: z.boolean().optional() }));
    const goal = await loadGoal(c.env, c.req.param('goalId')!, c.get('coupleId'), c.get('userId'));
    const row = await first<{ id: string; title: string; done: number; position: number }>(c.env, 'SELECT id,title,done,position FROM life_goal_checklist_items WHERE id=? AND goal_id=?', c.req.param('itemId')!, goal.id);
    if (!row) throw notFound();
    await run(c.env, 'UPDATE life_goal_checklist_items SET title=?, done=?, updated_at=? WHERE id=?', input.title ?? row.title, input.done === undefined ? row.done : input.done ? 1 : 0, Date.now(), row.id);
    return c.json({ id: row.id, title: input.title ?? row.title, done: input.done ?? Boolean(row.done), position: row.position });
  });

  register(app, { method: 'post', path: '/life/goals/:id/updates', summary: 'Post a progress update on a goal', auth: 'couple', body: lifeGoalUpdatePostSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeGoalUpdatePostSchema);
    const goal = await loadGoal(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const id = uid(); const now = Date.now();
    await run(c.env, 'INSERT INTO life_goal_updates (id,goal_id,couple_id,author_id,body,progress,created_at) VALUES (?,?,?,?,?,?,?)', id, goal.id, c.get('coupleId'), c.get('userId'), input.body, input.progress ?? null, now);
    if (input.progress !== undefined) await run(c.env, 'UPDATE shared_goals SET progress=?, updated_at=?, version=version+1 WHERE id=?', input.progress, now, goal.id);
    if (goal.visibility === 'shared') await publish(c.env, c.get('coupleId'), 'life.goal.updated', c.get('userId'), { goalId: goal.id });
    return c.json({ id, body: input.body, progress: input.progress ?? null, createdAt: now }, 201);
  });

  register(app, { method: 'post', path: '/life/goals/:id/links', summary: 'Link a goal to a task, savings goal, document, event or trip', auth: 'couple', body: lifeGoalLinkSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeGoalLinkSchema);
    const goal = await loadGoal(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const table = { task: 'shared_tasks', savings_goal: 'savings_goals', document: 'vault_documents', calendar_event: 'calendar_events', trip: 'trips' }[input.kind];
    const target = await first<{ id: string }>(c.env, `SELECT id FROM ${table} WHERE id=? AND couple_id=?`, input.targetId, c.get('coupleId'));
    if (!target) throw new ApiError(400, 'validation_failed', 'That linked record is not available');
    await run(c.env, 'INSERT OR IGNORE INTO life_goal_links (id,couple_id,goal_id,kind,target_id,created_at) VALUES (?,?,?,?,?,?)', uid(), c.get('coupleId'), goal.id, input.kind, input.targetId, Date.now());
    return c.json({ goalId: goal.id, kind: input.kind, targetId: input.targetId }, 201);
  });

  /* ---------------------------------------------------------------- Dream boards ------ */
  register(app, { method: 'get', path: '/life/dreams/templates', summary: 'Original dream board templates', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, "SELECT key,title,category,description,palette,layout,cover_key FROM dream_board_templates WHERE status='published' ORDER BY position");
    return c.json({ items: rows.map((r) => ({ key: r.key, title: r.title, category: r.category, description: r.description, palette: parseJson<string[]>(r.palette as string, []), layout: r.layout, coverKey: r.cover_key })) });
  });

  register(app, { method: 'get', path: '/life/dreams', summary: 'Private and shared dream boards', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<BoardRow>(c.env, "SELECT * FROM dream_boards WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY updated_at DESC LIMIT 100", c.get('coupleId'), c.get('userId'));
    return c.json({ items: await Promise.all(rows.map((r) => boardDto(c.env, r, c.get('userId')))) });
  });

  register(app, { method: 'post', path: '/life/dreams', summary: 'Create a private or shared dream board, optionally from an original template', auth: 'couple', body: lifeDreamBoardCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeDreamBoardCreateSchema);
    const env = c.env; const userId = c.get('userId');
    const template = input.templateKey ? await first<Record<string, unknown>>(env, 'SELECT * FROM dream_board_templates WHERE key=?', input.templateKey) : null;
    if (input.templateKey && !template) throw new ApiError(400, 'validation_failed', 'Unknown dream board template');
    const id = uid(); const now = Date.now();
    const visibility = input.visibility ?? 'shared';
    await run(env, 'INSERT INTO dream_boards (id,couple_id,title,created_at,updated_at,owner_id,visibility,category,description,cover_key,template_key,document,version,updated_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1,?)',
      id, c.get('coupleId'), input.title, now, now, userId, visibility, input.category ?? (template?.category as string | undefined) ?? 'custom',
      input.description ?? null, input.coverKey ?? (template?.cover_key as string | undefined) ?? null, input.templateKey ?? null,
      JSON.stringify(input.document ?? {}), userId);
    for (const [i, el] of (input.elements ?? []).entries()) {
      await validateBoardRefs(env, c.get('coupleId'), userId, el);
      await run(env, `INSERT INTO dream_board_elements (id,board_id,couple_id,kind,title,body,media_id,savings_goal_id,life_goal_id,x,y,width,height,rotation,z_index,style,created_by,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        uid(), id, c.get('coupleId'), el.kind, el.title ?? null, el.body ?? null, el.mediaId ?? null, el.savingsGoalId ?? null, el.lifeGoalId ?? null,
        el.x, el.y, el.width, el.height, el.rotation ?? 0, el.zIndex ?? i, JSON.stringify(el.style ?? {}), userId, now, now);
    }
    if (visibility === 'shared') await publish(env, c.get('coupleId'), 'dream.board.updated', userId, { boardId: id });
    const row = await loadBoard(env, id, c.get('coupleId'), userId);
    return c.json(await boardDto(env, row, userId), 201);
  });

  register(app, { method: 'get', path: '/life/dreams/:id', summary: 'One dream board with arranged elements', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadBoard(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await boardDto(c.env, row, c.get('userId')));
  });

  register(app, { method: 'patch', path: '/life/dreams/:id', summary: 'Edit a dream board', auth: 'couple', body: lifeDreamBoardUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeDreamBoardUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await loadBoard(env, id, c.get('coupleId'), userId);
    if (row.visibility === 'private' && row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the owner can edit a private board');
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This board changed on another device. Reload before saving.');
    if (row.owner_id !== userId && input.visibility && input.visibility !== 'shared') throw new ApiError(403, 'forbidden', 'Only the owner can make a shared board private');
    const now = Date.now();
    await run(env, 'UPDATE dream_boards SET title=?, description=?, category=?, visibility=?, cover_key=?, template_key=?, document=?, updated_by=?, updated_at=?, version=version+1 WHERE id=?',
      input.title ?? row.title, input.description !== undefined ? input.description : row.description, input.category ?? row.category,
      input.visibility ?? row.visibility, input.coverKey !== undefined ? input.coverKey : row.cover_key,
      input.templateKey !== undefined ? input.templateKey : row.template_key,
      input.document ? JSON.stringify(input.document) : row.document, userId, now, id);
    if (row.visibility === 'shared' || input.visibility === 'shared') await publish(env, c.get('coupleId'), 'dream.board.updated', userId, { boardId: id });
    const fresh = await loadBoard(env, id, c.get('coupleId'), userId);
    return c.json(await boardDto(env, fresh, userId));
  });

  register(app, { method: 'delete', path: '/life/dreams/:id', summary: 'Delete a dream board (owner only)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await loadBoard(env, id, c.get('coupleId'), userId);
    if (row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the owner can delete this board');
    await run(env, 'UPDATE dream_boards SET deleted_at=?, updated_at=? WHERE id=?', Date.now(), Date.now(), id);
    if (row.visibility === 'shared') await publish(env, c.get('coupleId'), 'dream.board.updated', userId, { boardId: id, deleted: true });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/dreams/:id/elements', summary: 'Add a dream board element (text, image, goal, savings goal, milestone, illustration)', auth: 'couple', body: lifeDreamElementSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeDreamElementSchema);
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await loadBoard(env, id, c.get('coupleId'), userId);
    if (row.visibility === 'private' && row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the owner can edit a private board');
    if (!input.kind) throw new ApiError(400, 'validation_failed', 'Choose an element kind');
    await validateBoardRefs(env, c.get('coupleId'), userId, input);
    const now = Date.now(); const elId = uid();
    const zIndex = input.zIndex ?? ((await first<{ n: number }>(env, 'SELECT COALESCE(MAX(z_index),-1)+1 AS n FROM dream_board_elements WHERE board_id=?', id))?.n ?? 0);
    await run(env, `INSERT INTO dream_board_elements (id,board_id,couple_id,kind,title,body,media_id,savings_goal_id,life_goal_id,x,y,width,height,rotation,z_index,style,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      elId, id, c.get('coupleId'), input.kind, input.title ?? null, input.body ?? null, input.mediaId ?? null, input.savingsGoalId ?? null,
      input.lifeGoalId ?? null, input.x ?? 0.1, input.y ?? 0.1, input.width ?? 0.3, input.height ?? 0.2, input.rotation ?? 0, zIndex,
      JSON.stringify(input.style ?? {}), userId, now, now);
    await run(env, 'UPDATE dream_boards SET updated_at=?, updated_by=?, version=version+1 WHERE id=?', now, userId, id);
    if (row.visibility === 'shared') await publish(env, c.get('coupleId'), 'dream.board.updated', userId, { boardId: id });
    const element = await first<Record<string, unknown>>(env, 'SELECT * FROM dream_board_elements WHERE id=?', elId);
    return c.json(mapBoardElement(element!), 201);
  });

  register(app, { method: 'patch', path: '/life/dreams/:id/elements/:elementId', summary: 'Move, resize or edit a dream board element', auth: 'couple', body: lifeDreamElementSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeDreamElementSchema);
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await loadBoard(env, id, c.get('coupleId'), userId);
    if (row.visibility === 'private' && row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the owner can edit a private board');
    const element = await first<Record<string, unknown>>(env, 'SELECT * FROM dream_board_elements WHERE id=? AND board_id=?', c.req.param('elementId')!, id);
    if (!element) throw notFound();
    await validateBoardRefs(env, c.get('coupleId'), userId, input);
    const now = Date.now();
    await run(env, `UPDATE dream_board_elements SET kind=?, title=?, body=?, media_id=?, savings_goal_id=?, life_goal_id=?, x=?, y=?, width=?, height=?, rotation=?, z_index=?, style=?, updated_at=? WHERE id=?`,
      input.kind ?? element.kind, input.title !== undefined ? input.title : element.title, input.body !== undefined ? input.body : element.body,
      input.mediaId !== undefined ? input.mediaId : element.media_id, input.savingsGoalId !== undefined ? input.savingsGoalId : element.savings_goal_id,
      input.lifeGoalId !== undefined ? input.lifeGoalId : element.life_goal_id, input.x ?? element.x, input.y ?? element.y,
      input.width ?? element.width, input.height ?? element.height, input.rotation ?? element.rotation, input.zIndex ?? element.z_index,
      input.style ? JSON.stringify(input.style) : element.style, now, element.id);
    await run(env, 'UPDATE dream_boards SET updated_at=?, updated_by=?, version=version+1 WHERE id=?', now, userId, id);
    if (row.visibility === 'shared') await publish(env, c.get('coupleId'), 'dream.board.updated', userId, { boardId: id });
    const fresh = await first<Record<string, unknown>>(env, 'SELECT * FROM dream_board_elements WHERE id=?', element.id);
    return c.json(mapBoardElement(fresh!));
  });

  register(app, { method: 'delete', path: '/life/dreams/:id/elements/:elementId', summary: 'Remove a dream board element', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await loadBoard(env, id, c.get('coupleId'), userId);
    if (row.visibility === 'private' && row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the owner can edit a private board');
    const res = await run(env, 'DELETE FROM dream_board_elements WHERE id=? AND board_id=?', c.req.param('elementId')!, id);
    if (!res.meta.changes) throw notFound();
    await run(env, 'UPDATE dream_boards SET updated_at=?, updated_by=?, version=version+1 WHERE id=?', Date.now(), userId, id);
    if (row.visibility === 'shared') await publish(env, c.get('coupleId'), 'dream.board.updated', userId, { boardId: id });
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Future Life Roadmap ------ */
  register(app, { method: 'get', path: '/life/roadmap', summary: 'Interactive future life roadmap with flexible horizons', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ horizon: z.string().max(20).optional(), category: z.string().max(40).optional() }), c.req.query());
    const where = ['couple_id=?', 'deleted_at IS NULL', "(visibility='shared' OR created_by=?)"];
    const args: unknown[] = [c.get('coupleId'), c.get('userId')];
    if (q.horizon) { where.push('horizon=?'); args.push(q.horizon); }
    if (q.category) { where.push('category=?'); args.push(q.category); }
    const rows = await all<Record<string, unknown>>(c.env, `SELECT * FROM life_roadmap_entries WHERE ${where.join(' AND ')} ORDER BY position, COALESCE(target_on,'9999-12-31'), created_at`, ...args);
    return c.json({ items: rows.map(roadmapDto) });
  });

  register(app, { method: 'post', path: '/life/roadmap', summary: 'Add an aspiration to the roadmap (no assumed life sequence or pressure)', auth: 'couple', body: lifeRoadmapEntrySchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeRoadmapEntrySchema);
    if (input.relatedGoalId) await loadGoal(c.env, input.relatedGoalId, c.get('coupleId'), c.get('userId'));
    const id = uid(); const now = Date.now();
    await run(c.env, `INSERT INTO life_roadmap_entries (id,couple_id,title,description,horizon,start_on,target_on,category,status,related_goal_id,illustration_key,position,visibility,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, c.get('coupleId'), input.title, input.description ?? null, input.horizon ?? 'next_year', input.startOn ?? null, input.targetOn ?? null,
      input.category ?? 'other', input.status ?? 'planned', input.relatedGoalId ?? null, input.illustrationKey ?? null, input.position ?? 0,
      input.visibility ?? 'shared', c.get('userId'), now, now);
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM life_roadmap_entries WHERE id=?', id);
    await publish(c.env, c.get('coupleId'), 'life.roadmap.updated', c.get('userId'), { roadmapId: id });
    return c.json(roadmapDto(row!), 201);
  });

  register(app, { method: 'patch', path: '/life/roadmap/:id', summary: 'Update roadmap entry progress or timing', auth: 'couple', body: lifeRoadmapEntrySchema.partial() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeRoadmapEntrySchema.partial());
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM life_roadmap_entries WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row || (row.visibility === 'private' && row.created_by !== c.get('userId'))) throw notFound();
    await run(c.env, 'UPDATE life_roadmap_entries SET title=?, description=?, horizon=?, start_on=?, target_on=?, category=?, status=?, related_goal_id=?, illustration_key=?, position=?, visibility=?, updated_at=?, version=version+1 WHERE id=?',
      input.title ?? row.title, input.description !== undefined ? input.description : row.description, input.horizon ?? row.horizon,
      input.startOn !== undefined ? input.startOn : row.start_on, input.targetOn !== undefined ? input.targetOn : row.target_on,
      input.category ?? row.category, input.status ?? row.status, input.relatedGoalId !== undefined ? input.relatedGoalId : row.related_goal_id,
      input.illustrationKey !== undefined ? input.illustrationKey : row.illustration_key, input.position ?? row.position,
      input.visibility ?? row.visibility, Date.now(), c.req.param('id')!);
    const fresh = await first<Record<string, unknown>>(c.env, 'SELECT * FROM life_roadmap_entries WHERE id=?', c.req.param('id')!);
    await publish(c.env, c.get('coupleId'), 'life.roadmap.updated', c.get('userId'), { roadmapId: c.req.param('id')! });
    return c.json(roadmapDto(fresh!));
  });

  register(app, { method: 'delete', path: '/life/roadmap/:id', summary: 'Remove a roadmap entry', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'UPDATE life_roadmap_entries SET deleted_at=?, updated_at=? WHERE id=? AND couple_id=?', Date.now(), Date.now(), c.req.param('id')!, c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Date Planner ------ */
  register(app, { method: 'get', path: '/life/dates/collections', summary: 'Original curated date collections reusing the existing date idea catalog', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const collections = await all<Record<string, unknown>>(c.env, 'SELECT key,title,description,category,cover_key,setting,long_distance FROM life_date_collections ORDER BY position');
    const mine = await all<{ idea_id: string; status: string; planned_for: string | null; id: string }>(c.env, 'SELECT id,idea_id,status,planned_for FROM couple_date_ideas WHERE couple_id=?', c.get('coupleId'));
    const stateMap = new Map(mine.map((m) => [m.idea_id, m]));
    const items = [];
    for (const col of collections) {
      const ideas = await all<DateIdeaRow>(c.env, `SELECT di.* FROM life_date_collection_items lci JOIN date_ideas di ON di.id=lci.idea_id WHERE lci.collection_key=? ORDER BY lci.position`, col.key);
      items.push({
        key: col.key, title: col.title, description: col.description, category: col.category, coverKey: col.cover_key,
        setting: col.setting, longDistance: Boolean(col.long_distance),
        ideas: ideas.map((idea) => ({
          id: idea.id, title: idea.title, description: idea.description, durationMinutes: idea.duration_minutes,
          costCategory: idea.cost_category, preparation: idea.preparation, setting: idea.setting, longDistance: Boolean(idea.long_distance),
          illustrationKey: idea.illustration_key,
          plan: stateMap.get(idea.id) ? { id: stateMap.get(idea.id)!.id, status: stateMap.get(idea.id)!.status, plannedFor: stateMap.get(idea.id)!.planned_for } : null,
        })),
      });
    }
    return c.json({ items });
  });

  register(app, { method: 'get', path: '/life/dates/plans', summary: 'Your shared date plans, tasks, budgets and memories', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ status: z.string().max(20).optional() }), c.req.query());
    const plans = await all<Record<string, unknown>>(c.env, `SELECT * FROM couple_date_ideas WHERE couple_id=? ${q.status ? 'AND status=?' : ''} ORDER BY updated_at DESC LIMIT 100`, ...(q.status ? [c.get('coupleId'), q.status] : [c.get('coupleId')]));
    const items = [];
    for (const plan of plans) {
      const idea = await first<DateIdeaRow>(c.env, 'SELECT * FROM date_ideas WHERE id=?', plan.idea_id);
      if (!idea) continue;
      const tasks = await all<{ id: string; title: string; done: number; position: number }>(c.env, 'SELECT id,title,done,position FROM date_plan_tasks WHERE couple_date_idea_id=? ORDER BY position', plan.id);
      items.push(datePlanDto(plan, idea, tasks));
    }
    return c.json({ items });
  });

  register(app, { method: 'post', path: '/life/dates/plans', summary: 'Suggest or save a date plan and invite your spouse to respond', auth: 'couple', body: lifeDatePlanCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeDatePlanCreateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const idea = await first<{ id: string; title: string }>(env, "SELECT id,title FROM date_ideas WHERE id=? AND review_status='approved' AND (status='published' OR (status='in_review' AND id LIKE 'life-date:%'))", input.ideaId);
    if (!idea) throw notFound();
    const existing = await first<Record<string, unknown>>(env, 'SELECT * FROM couple_date_ideas WHERE couple_id=? AND idea_id=?', coupleId, idea.id);
    const now = Date.now(); let planId: string;
    if (existing) {
      if (existing.status !== 'saved' && existing.status !== 'declined') throw new ApiError(409, 'plan_exists', 'You already have a plan for this date idea');
      planId = String(existing.id);
      await run(env, "UPDATE couple_date_ideas SET status='suggested', suggested_by=?, note=?, planned_for=?, estimated_budget_minor=?, currency=?, location=?, collection_key=?, created_by=?, updated_at=?, version=version+1 WHERE id=?",
        userId, input.note ?? null, input.plannedFor ?? null, input.estimatedBudgetMinor ?? null, input.currency ?? null, input.location ?? null, input.collectionKey ?? null, userId, now, planId);
    } else {
      planId = uid();
      await run(env, "INSERT INTO couple_date_ideas (id,couple_id,idea_id,status,suggested_by,note,planned_for,created_at,updated_at,estimated_budget_minor,currency,location,collection_key,created_by,version) VALUES (?,?,?,'suggested',?,?,?,?,?,?,?,?,?,?,1)",
        planId, coupleId, idea.id, userId, input.note ?? null, input.plannedFor ?? null, now, now, input.estimatedBudgetMinor ?? null, input.currency ?? null, input.location ?? null, input.collectionKey ?? null, userId);
    }
    for (const [i, title] of (input.tasks ?? []).entries()) {
      await run(env, 'INSERT INTO date_plan_tasks (id,couple_date_idea_id,couple_id,title,done,position,created_at,updated_at) VALUES (?,?,?,?,0,?,?,?)', uid(), planId, coupleId, title, i, now, now);
    }
    if (partnerId) {
      await addActivity(env, { coupleId, recipientId: partnerId, actorId: userId, kind: 'date_suggested', title: `Date suggestion: ${idea.title.slice(0, 100)}`, route: '/future/dates', sourceType: 'couple_date_idea', sourceId: planId, notifyCategory: 'life_date', publishType: 'date.plan.updated' });
    } else await publish(env, coupleId, 'date.plan.updated', userId, { planId });
    return c.json((await loadDatePlan(env, planId, coupleId)).dto, existing ? 200 : 201);
  });

  register(app, { method: 'get', path: '/life/dates/plans/:id', summary: 'One date plan with tasks and integration links', auth: 'couple' }, requireUser, requireCouple(), async (c) => c.json((await loadDatePlan(c.env, c.req.param('id')!, c.get('coupleId'))).dto));

  register(app, { method: 'patch', path: '/life/dates/plans/:id', summary: 'Set date/time, budget, location or notes for a date plan', auth: 'couple', body: lifeDatePlanUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeDatePlanUpdateSchema);
    const env = c.env; const planId = c.req.param('id')!;
    const { plan } = await loadDatePlan(env, planId, c.get('coupleId'));
    if (input.baseVersion !== undefined && input.baseVersion !== plan.version) throw new ApiError(409, 'version_conflict', 'This date plan changed on another device');
    await run(env, 'UPDATE couple_date_ideas SET planned_for=?, estimated_budget_minor=?, currency=?, location=?, note=?, updated_at=?, version=version+1 WHERE id=?',
      input.plannedFor !== undefined ? input.plannedFor : plan.planned_for, input.estimatedBudgetMinor !== undefined ? input.estimatedBudgetMinor : plan.estimated_budget_minor,
      input.currency !== undefined ? input.currency : plan.currency, input.location !== undefined ? input.location : plan.location,
      input.note !== undefined ? input.note : plan.note, Date.now(), planId);
    await publish(env, c.get('coupleId'), 'date.plan.updated', c.get('userId'), { planId });
    return c.json((await loadDatePlan(env, planId, c.get('coupleId'))).dto);
  });

  register(app, { method: 'post', path: '/life/dates/plans/:id/respond', summary: 'Accept or decline a date suggestion (the person who was invited responds)', auth: 'couple', body: lifeDatePlanRespondSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeDatePlanRespondSchema);
    const env = c.env; const userId = c.get('userId'); const planId = c.req.param('id')!;
    const { plan, idea } = await loadDatePlan(env, planId, c.get('coupleId'));
    if (plan.status !== 'suggested') throw new ApiError(409, 'invalid_state', 'There is no pending date suggestion to respond to');
    if (plan.suggested_by === userId) throw new ApiError(400, 'own_suggestion', 'Your spouse responds to a suggestion you shared');
    const now = Date.now();
    await run(env, 'UPDATE couple_date_ideas SET status=?, updated_at=?, version=version+1 WHERE id=?', input.response, now, planId);
    await addActivity(env, { coupleId: c.get('coupleId'), recipientId: plan.suggested_by as string | null, actorId: userId, kind: 'date_suggestion_response', title: `Date suggestion ${input.response}: ${idea.title.slice(0, 100)}`, route: '/future/dates', sourceType: 'couple_date_idea', sourceId: planId });
    await publish(env, c.get('coupleId'), 'date.plan.updated', userId, { planId });
    return c.json((await loadDatePlan(env, planId, c.get('coupleId'))).dto);
  });

  register(app, { method: 'post', path: '/life/dates/plans/:id/complete', summary: 'Mark a date as enjoyed and optionally link a saved memory', auth: 'couple', body: z.object({ memoryId: z.string().trim().max(80).optional() }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ memoryId: z.string().trim().max(80).optional() }));
    const env = c.env; const userId = c.get('userId'); const planId = c.req.param('id')!;
    const { plan, idea } = await loadDatePlan(env, planId, c.get('coupleId'));
    if (input.memoryId) {
      const memory = await first<{ id: string }>(env, 'SELECT id FROM memories WHERE id=? AND couple_id=? AND deleted_at IS NULL', input.memoryId, c.get('coupleId'));
      if (!memory) throw new ApiError(400, 'validation_failed', 'That memory is not available');
    }
    const now = Date.now();
    await run(env, "UPDATE couple_date_ideas SET status='completed', completed_at=?, memory_id=COALESCE(?,memory_id), updated_at=?, version=version+1 WHERE id=?", now, input.memoryId ?? null, now, planId);
    await recordConnectionEvent(env, { coupleId: c.get('coupleId'), actorId: userId, kind: 'date_idea_completed', refId: idea.id, title: `Completed a date idea: ${idea.title}` });
    await publish(env, c.get('coupleId'), 'date.plan.updated', userId, { planId });
    return c.json((await loadDatePlan(env, planId, c.get('coupleId'))).dto);
  });

  register(app, { method: 'post', path: '/life/dates/plans/:id/add-to-calendar', summary: 'Add a planned date to the shared calendar (user initiated; no automatic booking)', auth: 'couple', body: z.object({ startAt: z.number().int().min(0).optional(), timeZone: z.string().max(64).optional() }).optional() }, requireUser, requireCouple(), async (c) => {
    const input = (await c.req.json().catch(() => ({}))) as { startAt?: number; timeZone?: string };
    if (input.startAt !== undefined && (!Number.isInteger(input.startAt) || input.startAt < 0)) throw new ApiError(400, 'validation_failed', 'Invalid start time');
    const env = c.env; const userId = c.get('userId'); const planId = c.req.param('id')!;
    const { plan, idea } = await loadDatePlan(env, planId, c.get('coupleId'));
    if (plan.calendar_event_id) {
      const existing = await first<{ id: string }>(env, 'SELECT id FROM calendar_events WHERE id=? AND deleted_at IS NULL', plan.calendar_event_id);
      if (existing) return c.json({ calendarEventId: existing.id, plan: (await loadDatePlan(env, planId, c.get('coupleId'))).dto });
    }
    const tz = input.timeZone ?? (await todayFor(env, userId)).timeZone;
    const plannedFor = (plan.planned_for as string | null) ?? (await todayFor(env, userId)).date;
    const startAt = input.startAt ?? Date.UTC(Number(plannedFor.slice(0, 4)), Number(plannedFor.slice(5, 7)) - 1, Number(plannedFor.slice(8, 10)));
    const allDay = input.startAt === undefined;
    const calendarId = await ensureDefaultCalendar(env, c.get('coupleId'), userId, tz);
    const eventId = uid(); const now = Date.now();
    await run(env, `INSERT INTO calendar_events (id,couple_id,calendar_id,owner_id,created_by,updated_by,title,description,starts_at,ends_at,all_day,time_zone,location,category,visibility,source,status,version,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'shared','noor','confirmed',1,?,?)`,
      eventId, c.get('coupleId'), calendarId, userId, userId, userId, idea.title, idea.description, startAt, startAt + (allDay ? 86_400_000 : 2 * 3_600_000), allDay ? 1 : 0, tz, plan.location as string | null ?? null, 'date', now, now);
    await run(env, 'UPDATE couple_date_ideas SET calendar_event_id=?, updated_at=? WHERE id=?', eventId, now, planId);
    await publish(env, c.get('coupleId'), 'calendar.event.created', userId, { eventId, shared: true });
    const updated = await loadDatePlan(env, planId, c.get('coupleId'));
    return c.json({ calendarEventId: eventId, plan: updated.dto }, 201);
  });

  register(app, { method: 'post', path: '/life/dates/plans/:id/tasks', summary: 'Add a preparation task to a date plan', auth: 'couple', body: z.object({ title: z.string().trim().min(1).max(200) }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ title: z.string().trim().min(1).max(200) }));
    const env = c.env; const planId = c.req.param('id')!;
    await loadDatePlan(env, planId, c.get('coupleId'));
    const id = uid(); const now = Date.now();
    const position = (await first<{ n: number }>(env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM date_plan_tasks WHERE couple_date_idea_id=?', planId))?.n ?? 0;
    await run(env, 'INSERT INTO date_plan_tasks (id,couple_date_idea_id,couple_id,title,done,position,created_at,updated_at) VALUES (?,?,?,?,0,?,?,?)', id, planId, c.get('coupleId'), input.title, position, now, now);
    await publish(env, c.get('coupleId'), 'date.plan.updated', c.get('userId'), { planId });
    return c.json({ id, title: input.title, done: false, position }, 201);
  });

  register(app, { method: 'patch', path: '/life/dates/plan-tasks/:taskId', summary: 'Update or complete a date preparation task', auth: 'couple', body: z.object({ title: z.string().trim().min(1).max(200).optional(), done: z.boolean().optional() }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ title: z.string().trim().min(1).max(200).optional(), done: z.boolean().optional() }));
    const row = await first<{ id: string; title: string; done: number; position: number; couple_date_idea_id: string }>(c.env, 'SELECT id,title,done,position,couple_date_idea_id FROM date_plan_tasks WHERE id=? AND couple_id=?', c.req.param('taskId')!, c.get('coupleId'));
    if (!row) throw notFound();
    await run(c.env, 'UPDATE date_plan_tasks SET title=?, done=?, updated_at=? WHERE id=?', input.title ?? row.title, input.done === undefined ? row.done : input.done ? 1 : 0, Date.now(), row.id);
    await publish(c.env, c.get('coupleId'), 'date.plan.updated', c.get('userId'), { planId: row.couple_date_idea_id });
    return c.json({ id: row.id, title: input.title ?? row.title, done: input.done ?? Boolean(row.done), position: row.position });
  });
}

async function validateBoardRefs(env: Env, coupleId: string, userId: string, el: { mediaId?: string | null; savingsGoalId?: string | null; lifeGoalId?: string | null }) {
  if (el.mediaId) {
    const media = await first<{ owner_id: string }>(env, 'SELECT owner_id FROM media_assets WHERE id=? AND couple_id=?', el.mediaId, coupleId);
    if (!media || media.owner_id !== userId) throw new ApiError(400, 'invalid_media', 'That image is not your private media');
  }
  if (el.savingsGoalId) {
    const g = await first<{ id: string }>(env, "SELECT id FROM savings_goals WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", el.savingsGoalId, coupleId, userId);
    if (!g) throw new ApiError(400, 'validation_failed', 'That savings goal is not available');
  }
  if (el.lifeGoalId) {
    const g = await first<{ id: string }>(env, "SELECT id FROM shared_goals WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", el.lifeGoalId, coupleId, userId);
    if (!g) throw new ApiError(400, 'validation_failed', 'That goal is not available');
  }
}

function mapBoardElement(e: Record<string, unknown>) {
  return {
    id: e.id, kind: e.kind, title: e.title, body: e.body, mediaId: e.media_id, savingsGoalId: e.savings_goal_id,
    lifeGoalId: e.life_goal_id, x: e.x, y: e.y, width: e.width, height: e.height, rotation: e.rotation,
    zIndex: e.z_index, style: parseJson<Record<string, unknown>>(e.style as string, {}),
  };
}

function roadmapDto(r: Record<string, unknown>) {
  return {
    id: r.id, title: r.title, description: r.description, horizon: r.horizon, startOn: r.start_on, targetOn: r.target_on,
    category: r.category, status: r.status, relatedGoalId: r.related_goal_id, illustrationKey: r.illustration_key,
    position: r.position, visibility: r.visibility, version: r.version, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}
