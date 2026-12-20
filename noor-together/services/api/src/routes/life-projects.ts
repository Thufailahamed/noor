/** Phase 8.1 — Life Projects, project planning engine, Moving Home / Renovation / major life project collaboration. */
import {
  computeProjectProgress, detectDependencyCycles, buildProjectFromTemplate, mulRatio, type ProjectTemplate, type ProjectTemplate as ProjectTemplateType,
} from '@noor-together/life';
import {
  lifeProjectBudgetLinkSchema, lifeProjectCreateSchema, lifeProjectDependencySchema, lifeProjectFromTemplateSchema,
  lifeProjectMilestoneCreateSchema, lifeProjectMilestoneUpdateSchema, lifeProjectNoteSchema, lifeProjectResourceSchema,
  lifeProjectTaskCreateSchema, lifeProjectTaskUpdateSchema, lifeProjectUpdateSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { emitLifeEvent } from '../lib/intelligent-life';
import { authorizeResource } from '../lib/life-resources';
import { ensureDefaultCalendar, parseJson, timeZoneOf } from '../lib/life';
import { register } from '../lib/router';

interface ProjectRow {
  id: string; couple_id: string; owner_id: string | null; title: string; description: string | null; category: string;
  cover_art_key: string | null; status: string; visibility: string; start_date: string | null; target_date: string | null;
  estimated_budget_minor: number | null; currency: string | null; completed_at: number | null; archived_at: number | null;
  template_key: string | null; template_version: number | null; template_application_id: string | null; version: number;
  created_by: string | null; deleted_at: number | null; created_at: number; updated_at: number;
}

function projectAccess(row: ProjectRow, userId: string): boolean {
  return row.visibility === 'shared' || row.owner_id === userId;
}

async function loadProject(env: Env, id: string, coupleId: string, userId: string): Promise<ProjectRow> {
  const row = await first<ProjectRow>(env, 'SELECT * FROM life_projects WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
  if (!row || !projectAccess(row, userId)) throw notFound();
  return row;
}

async function projectHistory(env: Env, projectId: string, coupleId: string, actorId: string, eventType: string, summary: string, metadata: Record<string, unknown> = {}) {
  await run(env, 'INSERT INTO project_history (id,project_id,couple_id,actor_id,event_type,summary,metadata,created_at) VALUES (?,?,?,?,?,?,?,?)', uid(), projectId, coupleId, actorId, eventType, summary.slice(0, 300), JSON.stringify(metadata), Date.now());
}

async function projectTaskRows(env: Env, projectId: string, coupleId: string) {
  const tasks = await all<Record<string, unknown>>(env, "SELECT * FROM project_tasks WHERE project_id=? AND couple_id=? AND deleted_at IS NULL ORDER BY position, created_at", projectId, coupleId);
  const deps = await all<{ task_id: string; depends_on_task_id: string }>(env, 'SELECT task_id,depends_on_task_id FROM project_dependencies WHERE project_id=? AND couple_id=?', projectId, coupleId);
  return { tasks, deps };
}

async function projectDependencyGraph(env: Env, projectId: string, coupleId: string, extra?: { id: string; dependsOn: string[] }): Promise<Array<{ id: string; dependsOn: string[] }>> {
  const { tasks, deps } = await projectTaskRows(env, projectId, coupleId);
  const nodes = tasks.map((t) => ({ id: String(t.id), dependsOn: deps.filter((d) => d.task_id === t.id).map((d) => d.depends_on_task_id) }));
  if (extra) nodes.push(extra);
  return nodes;
}

async function milestoneGraph(env: Env, projectId: string, coupleId: string, extra?: { id: string; dependsOn: string[] }): Promise<Array<{ id: string; dependsOn: string[] }>> {
  const milestones = await all<{ id: string }>(env, 'SELECT id FROM project_milestones WHERE project_id=? AND couple_id=? AND deleted_at IS NULL', projectId, coupleId);
  const deps = await all<{ milestone_id: string; depends_on_milestone_id: string }>(env, 'SELECT milestone_id,depends_on_milestone_id FROM project_milestone_dependencies WHERE project_id=? AND couple_id=?', projectId, coupleId);
  const nodes = milestones.map((m) => ({ id: m.id, dependsOn: deps.filter((d) => d.milestone_id === m.id).map((d) => d.depends_on_milestone_id) }));
  if (extra) nodes.push(extra);
  return nodes;
}

async function taskDto(env: Env, projectId: string, coupleId: string, row: Record<string, unknown>) {
  const deps = await all<{ depends_on_task_id: string }>(env, 'SELECT depends_on_task_id FROM project_dependencies WHERE project_id=? AND task_id=?', projectId, row.id);
  const dependents = await all<{ task_id: string }>(env, 'SELECT task_id FROM project_dependencies WHERE project_id=? AND depends_on_task_id=?', projectId, row.id);
  return {
    id: row.id, projectId, milestoneId: row.milestone_id, title: row.title, description: row.description, category: row.category,
    stage: row.stage, status: row.status, priority: row.priority, assigneeId: row.assignee_id, estimatedMinutes: row.estimated_minutes,
    dueDate: row.due_date, completedAt: row.completed_at, completedBy: row.completed_by, position: row.position,
    version: row.version, dependsOnTaskIds: deps.map((d) => d.depends_on_task_id), dependentTaskIds: dependents.map((d) => d.task_id),
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

async function fullProject(env: Env, row: ProjectRow, userId: string, partnerId: string | null) {
  const { tasks, deps } = await projectTaskRows(env, row.id, row.couple_id);
  const milestones = await all<Record<string, unknown>>(env, 'SELECT * FROM project_milestones WHERE project_id=? AND couple_id=? AND deleted_at IS NULL ORDER BY position, created_at', row.id, row.couple_id);
  const mdeps = await all<{ milestone_id: string; depends_on_milestone_id: string }>(env, 'SELECT milestone_id,depends_on_milestone_id FROM project_milestone_dependencies WHERE project_id=? AND couple_id=?', row.id, row.couple_id);
  const members = await all<Record<string, unknown>>(env, 'SELECT user_id,role,status,joined_at FROM project_members WHERE project_id=? ORDER BY joined_at', row.id);
  const budgetLinks = await all<Record<string, unknown>>(env, 'SELECT * FROM project_budget_links WHERE project_id=? AND couple_id=? ORDER BY created_at', row.id, row.couple_id);
  const resourceLinks = await all<Record<string, unknown>>(env, 'SELECT * FROM project_resource_links WHERE project_id=? AND couple_id=? ORDER BY created_at', row.id, row.couple_id);
  const notes = await all<Record<string, unknown>>(env, "SELECT * FROM project_notes WHERE project_id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR author_id=?) ORDER BY created_at DESC LIMIT 100", row.id, row.couple_id, userId);
  const history = await all<Record<string, unknown>>(env, 'SELECT * FROM project_history WHERE project_id=? AND couple_id=? ORDER BY created_at DESC LIMIT 60', row.id, row.couple_id);
  const authorizedResources = [];
  let restrictedCount = 0;
  for (const link of resourceLinks) {
    const res = await authorizeResource(env, row.couple_id, userId, partnerId, String(link.resource_type) as never, String(link.resource_id));
    if (!res.authorized) { restrictedCount++; continue; }
    authorizedResources.push({ id: link.id, resourceType: link.resource_type, resourceId: link.resource_id, label: link.label ?? res.title, title: res.title, route: res.route, visibility: res.visibility });
  }
  const progress = computeProjectProgress({
    tasks: tasks.map((t) => ({ status: String(t.status), dueDate: (t.due_date as string | null) ?? null, stage: (t.stage as string | null) ?? null })),
    milestones: milestones.map((m) => ({ status: String(m.status), done: m.status === 'done', dueDate: (m.due_date as string | null) ?? null })),
  });
  return {
    id: row.id, ownerId: row.owner_id, title: row.title, description: row.description, category: row.category, coverArtKey: row.cover_art_key,
    status: row.status, visibility: row.visibility, startDate: row.start_date, targetDate: row.target_date,
    estimatedBudgetMinor: row.estimated_budget_minor, currency: row.currency, templateKey: row.template_key,
    templateVersion: row.template_version, version: row.version, completedAt: row.completed_at, archivedAt: row.archived_at,
    createdAt: row.created_at, updatedAt: row.updated_at,
    members: members.map((m) => ({ userId: m.user_id, role: m.role, status: m.status, joinedAt: m.joined_at })),
    tasks: tasks.map((t) => ({
      id: t.id, projectId: row.id, milestoneId: t.milestone_id, title: t.title, description: t.description, category: t.category, stage: t.stage,
      status: t.status, priority: t.priority, assigneeId: t.assignee_id, estimatedMinutes: t.estimated_minutes, dueDate: t.due_date,
      completedAt: t.completed_at, completedBy: t.completed_by, position: t.position, version: t.version,
      dependsOnTaskIds: deps.filter((d) => d.task_id === t.id).map((d) => d.depends_on_task_id),
      dependentTaskIds: deps.filter((d) => d.depends_on_task_id === t.id).map((d) => d.task_id), createdAt: t.created_at, updatedAt: t.updated_at,
    })),
    milestones: milestones.map((m) => ({
      id: m.id, title: m.title, description: m.description, dueDate: m.due_date, status: m.status, completedAt: m.completed_at,
      completedBy: m.completed_by, position: m.position, version: m.version,
      dependsOnMilestoneIds: mdeps.filter((d) => d.milestone_id === m.id).map((d) => d.depends_on_milestone_id),
      createdAt: m.created_at, updatedAt: m.updated_at,
    })),
    budgetLinks: budgetLinks.map((b) => ({ id: b.id, budgetId: b.budget_id, budgetCategory: b.budget_category, allocatedMinor: b.allocated_minor, currency: b.currency, note: b.note, createdAt: b.created_at })),
    resources: authorizedResources,
    restrictedResourceCount: restrictedCount,
    notes: notes.map((n) => ({ id: n.id, authorId: n.author_id, body: n.body, visibility: n.visibility, createdAt: n.created_at, updatedAt: n.updated_at })),
    history: history.map((h) => ({ id: h.id, actorId: h.actor_id, eventType: h.event_type, summary: h.summary, metadata: parseJson(h.metadata as string, {}), createdAt: h.created_at })),
    progress, privacy: 'Linked resources are authorized independently each time. Unauthorized linked titles are omitted.',
  };
}

export function lifeProjectRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Templates ------ */
  register(app, { method: 'get', path: '/life/projects/templates', summary: 'Original Life Project templates including Moving Home 12-stage plan and Home Renovation planner', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, "SELECT key,category,title,description,cover_art_key,version,provenance,license,payload FROM project_templates WHERE status='published' ORDER BY category, key");
    return c.json({
      items: rows.map((r) => {
        const payload = parseJson<ProjectTemplate>(r.payload as string, {} as ProjectTemplate);
        return { key: r.key, category: r.category, title: r.title, description: r.description, coverArtKey: r.cover_art_key, version: r.version, provenance: r.provenance, license: r.license, stages: payload.stages ?? [], taskCount: payload.tasks?.length ?? 0, milestoneCount: payload.milestones?.length ?? 0, budgetCategories: payload.budgetCategories ?? [], checklists: payload.checklists ?? [], notices: payload.notices ?? [] };
      }),
    });
  });

  register(app, { method: 'get', path: '/life/projects/templates/:key', summary: 'One project template in full', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const r = await first<Record<string, unknown>>(c.env, "SELECT * FROM project_templates WHERE key=? AND status='published'", c.req.param('key')!);
    if (!r) throw notFound();
    return c.json({ key: r.key, category: r.category, title: r.title, description: r.description, coverArtKey: r.cover_art_key, version: r.version, provenance: r.provenance, license: r.license, template: parseJson(r.payload as string, {}) });
  });

  const projectPreviewSchema = lifeProjectFromTemplateSchema.omit({ templateKey: true }).partial();
  register(app, { method: 'post', path: '/life/projects/templates/:key/preview', summary: 'Preview applying a project template with custom dates and selected modules without creating anything', auth: 'couple', body: projectPreviewSchema }, requireUser, requireCouple(), async (c) => {
    const input: z.infer<typeof projectPreviewSchema> = await readBody(c, projectPreviewSchema).catch(() => ({}));
    const r = await first<Record<string, unknown>>(c.env, "SELECT * FROM project_templates WHERE key=? AND status='published'", c.req.param('key')!);
    if (!r) throw notFound();
    const template = parseJson<ProjectTemplate>(r.payload as string, {} as ProjectTemplate);
    const startDate = input.startDate ?? new Date().toISOString().slice(0, 10);
    const plan = buildProjectFromTemplate(template, { startDate, targetDate: input.targetDate ?? null, selectedModules: input.selectedModules });
    return c.json({ templateKey: template.key, version: template.version, preview: plan, notice: 'Preview only. Nothing is created until you apply the template.' });
  });

  /* ---------------------------------------------------------------- Projects ------ */
  register(app, { method: 'get', path: '/life/projects', summary: 'Shared and personal life projects with neutral progress summaries', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ status: z.enum(['active', 'paused', 'completed', 'archived']).optional(), category: z.string().max(60).optional(), limit: z.coerce.number().int().min(1).max(100).default(50) }), c.req.query());
    const where = ['couple_id=?', 'deleted_at IS NULL', "(visibility='shared' OR owner_id=?)"]; const args: unknown[] = [c.get('coupleId'), c.get('userId')];
    if (q.status) { where.push('status=?'); args.push(q.status); }
    if (q.category) { where.push('category=?'); args.push(q.category); }
    const rows = await all<ProjectRow>(c.env, `SELECT * FROM life_projects WHERE ${where.join(' AND ')} ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END, updated_at DESC LIMIT ?`, ...args, q.limit);
    const items = [];
    for (const row of rows) {
      const { tasks } = await projectTaskRows(c.env, row.id, row.couple_id);
      const milestones = await all<Record<string, unknown>>(c.env, 'SELECT status FROM project_milestones WHERE project_id=? AND couple_id=? AND deleted_at IS NULL', row.id, row.couple_id);
      const progress = computeProjectProgress({ tasks: tasks.map((t) => ({ status: String(t.status), dueDate: (t.due_date as string | null) ?? null })), milestones: milestones.map((m) => ({ status: String(m.status), done: m.status === 'done' })) });
      items.push({ id: row.id, title: row.title, description: row.description, category: row.category, coverArtKey: row.cover_art_key, status: row.status, visibility: row.visibility, startDate: row.start_date, targetDate: row.target_date, templateKey: row.template_key, version: row.version, progress, updatedAt: row.updated_at });
    }
    return c.json({ items, stagesReference: { moving_home: ['Initial planning', 'Budget preparation', 'Property search notes', 'Property comparison', 'Document preparation', 'Packing', 'Transportation arrangements', 'Utility setup', 'Address update checklist', 'Moving day', 'Unpacking', 'Household setup'] } });
  });

  register(app, { method: 'get', path: '/life/projects/overview', summary: 'Project hub summary counts and upcoming milestones', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<ProjectRow>(c.env, "SELECT * FROM life_projects WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY updated_at DESC LIMIT 100", c.get('coupleId'), c.get('userId'));
    const counts = { active: 0, paused: 0, completed: 0, archived: 0 };
    for (const r of rows) counts[r.status as keyof typeof counts] = (counts[r.status as keyof typeof counts] ?? 0) + 1;
    const milestones = await all<Record<string, unknown>>(c.env, "SELECT m.id,m.title,m.due_date,m.status,p.id AS project_id,p.title AS project_title FROM project_milestones m JOIN life_projects p ON p.id=m.project_id WHERE m.couple_id=? AND m.deleted_at IS NULL AND m.status<>'done' AND p.deleted_at IS NULL AND (p.visibility='shared' OR p.owner_id=?) ORDER BY COALESCE(m.due_date,'9999-12-31') LIMIT 10", c.get('coupleId'), c.get('userId'));
    const templates = await first<{ n: number }>(c.env, "SELECT COUNT(*) AS n FROM project_templates WHERE status='published'");
    return c.json({ counts, total: rows.length, upcomingMilestones: milestones, templateCount: templates?.n ?? 0 });
  });

  register(app, { method: 'post', path: '/life/projects', summary: 'Create a collaborative life project', auth: 'couple', body: lifeProjectCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeProjectCreateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const now = Date.now();
    const id = uid(); const visibility = input.visibility ?? 'shared';
    await run(env, `INSERT INTO life_projects (id,couple_id,owner_id,title,description,category,cover_art_key,status,visibility,start_date,target_date,estimated_budget_minor,currency,version,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,'active',?,?,?,?,?,1,?,?,?)`,
      id, coupleId, userId, input.title, input.description ?? null, input.category ?? 'custom', input.coverArtKey ?? null, visibility,
      input.startDate ?? null, input.targetDate ?? null, input.estimatedBudgetMinor ?? null, input.currency ?? null, userId, now, now);
    await run(c.env, 'INSERT INTO project_members (project_id,user_id,couple_id,role,status,joined_at,created_at) VALUES (?,?,?,?, \'active\',?,?)', id, userId, coupleId, 'owner', now, now);
    if (visibility === 'shared' && c.get('partnerId')) await run(c.env, "INSERT OR IGNORE INTO project_members (project_id,user_id,couple_id,role,status,joined_at,created_at) VALUES (?,?,?,'member','active',?,?)", id, c.get('partnerId'), coupleId, now, now);
    await projectHistory(c.env, id, coupleId, userId, 'project.created', `Created project: ${input.title.slice(0, 100)}`);
    await publish(c.env, coupleId, 'project.created', userId, { projectId: id });
    return c.json(await fullProject(c.env, await loadProject(c.env, id, coupleId, userId), userId, c.get('partnerId')), 201);
  });

  register(app, { method: 'post', path: '/life/projects/from-template', summary: 'Create a life project from an original template with chosen dates, modules and ownership', auth: 'couple', body: lifeProjectFromTemplateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeProjectFromTemplateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId'); const now = Date.now();
    const row = await first<Record<string, unknown>>(env, "SELECT * FROM project_templates WHERE key=? AND status='published'", input.templateKey);
    if (!row) throw notFound();
    const template = parseJson<ProjectTemplate>(row.payload as string, {} as ProjectTemplate);
    const plan = buildProjectFromTemplate(template, { startDate: input.startDate, targetDate: input.targetDate ?? null, selectedModules: input.selectedModules });
    const ownership = input.ownership ?? 'shared';
    const visibility = input.visibility ?? (ownership === 'personal' ? 'private' : 'shared');
    const projectId = uid(); const applicationId = uid();
    const title = input.title?.trim() || plan.title;
    await run(env, `INSERT INTO life_projects (id,couple_id,owner_id,title,description,category,cover_art_key,status,visibility,start_date,target_date,estimated_budget_minor,currency,template_key,template_version,template_application_id,version,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,'active',?,?,?,?,?,?,?,?,1,?,?,?)`,
      projectId, coupleId, userId, title.slice(0, 180), template.description, template.category, template.coverArtKey, visibility,
      input.startDate, input.targetDate ?? null, input.estimatedBudgetMinor ?? null, input.currency ?? null, template.key, template.version, applicationId, userId, now, now);
    await run(env, "INSERT INTO project_members (project_id,user_id,couple_id,role,status,joined_at,created_at) VALUES (?,?,?,'owner','active',?,?)", projectId, userId, coupleId, now, now);
    if (visibility === 'shared' && partnerId) await run(env, "INSERT OR IGNORE INTO project_members (project_id,user_id,couple_id,role,status,joined_at,created_at) VALUES (?,?,?,'member','active',?,?)", projectId, partnerId, coupleId, now, now);
    const taskIds = new Map<string, string>();
    for (const [index, task] of plan.tasks.entries()) taskIds.set(task.templateKey, uid());
    const milestoneIds = new Map<string, string>();
    for (const [index, ms] of plan.milestones.entries()) {
      const msId = uid(); milestoneIds.set(ms.templateKey, msId);
      await run(env, 'INSERT INTO project_milestones (id,project_id,couple_id,title,due_date,status,position,created_at,updated_at,version) VALUES (?,?,?,?,?,\'pending\',?,?,?,1)',
        msId, projectId, coupleId, ms.title, ms.dueDate, index, now, now);
    }
    for (const [index, task] of plan.tasks.entries()) {
      const id = taskIds.get(task.templateKey)!;
      await run(env, `INSERT INTO project_tasks (id,project_id,couple_id,title,category,stage,status,priority,estimated_minutes,due_date,position,created_at,updated_at,version)
        VALUES (?,?,?,?,?,?,'todo',?,?,?,?,?,?,1)`,
        id, projectId, coupleId, task.title, task.category, task.stage, task.priority, task.estimatedMinutes, task.dueDate, index, now, now);
    }
    for (const task of plan.tasks) for (const depKey of task.dependsOn) {
      const taskId = taskIds.get(task.templateKey); const depId = taskIds.get(depKey);
      if (taskId && depId) await run(env, 'INSERT OR IGNORE INTO project_dependencies (id,couple_id,project_id,task_id,depends_on_task_id,created_at) VALUES (?,?,?,?,?,?)', uid(), coupleId, projectId, taskId, depId, now);
    }
    for (const ms of plan.milestones) for (const depKey of ms.dependsOn) {
      const msId = milestoneIds.get(ms.templateKey); const depId = milestoneIds.get(depKey);
      if (msId && depId) await run(env, 'INSERT OR IGNORE INTO project_milestone_dependencies (id,couple_id,project_id,milestone_id,depends_on_milestone_id,created_at) VALUES (?,?,?,?,?,?)', uid(), coupleId, projectId, msId, depId, now);
    }
    let position = plan.tasks.length;
    for (const checklist of plan.checklists) {
      for (const item of checklist.items) {
        await run(env, `INSERT INTO project_tasks (id,project_id,couple_id,title,category,stage,status,priority,position,created_at,updated_at,version) VALUES (?,?,?,?,'checklist',?,'todo','normal',?,?,?,1)`,
          uid(), projectId, coupleId, item, checklist.title, position++, now, now);
      }
    }
    for (const category of plan.budgetCategories) {
      const allocated = input.estimatedBudgetMinor ? mulRatio(input.estimatedBudgetMinor, category.suggestedBasisPoints, 10_000) : null;
      await run(env, 'INSERT INTO project_budget_links (id,project_id,couple_id,budget_id,budget_category,allocated_minor,currency,note,created_at) VALUES (?,?,?,NULL,?,?,?,?,?)',
        uid(), projectId, coupleId, category.category, allocated, input.currency ?? null, `Suggested share ${category.suggestedBasisPoints / 100}% of estimated project budget`, now);
    }
    await projectHistory(env, projectId, coupleId, userId, 'project.created_from_template', `Created “${title}” from template ${template.key} v${template.version}`, { templateKey: template.key, version: template.version, tasks: plan.tasks.length, milestones: plan.milestones.length });
    await publish(env, coupleId, 'project.created', userId, { projectId });
    const project = await fullProject(env, await loadProject(env, projectId, coupleId, userId), userId, partnerId);
    return c.json({ ...project, templateApplicationId: applicationId, notices: plan.notices, undoHint: 'Tasks, milestones and links are tagged with this project; delete or archive the project to undo the template application.' }, 201);
  });

  register(app, { method: 'get', path: '/life/projects/:id', summary: 'One authorized project with tasks, dependencies, milestones, budget links, resources, notes and history', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadProject(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await fullProject(c.env, row, c.get('userId'), c.get('partnerId')));
  });

  register(app, { method: 'patch', path: '/life/projects/:id', summary: 'Edit a project, its dates, budget estimate or status. Completion and archiving are neutral and reversible.', auth: 'couple', body: lifeProjectUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeProjectUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const row = await loadProject(env, c.req.param('id')!, c.get('coupleId'), userId);
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This project changed on another device');
    if (row.visibility === 'shared' && input.visibility === 'private' && row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the owner can make a shared project private');
    const now = Date.now();
    const status = input.status ?? row.status;
    const startDate = input.startDate !== undefined ? input.startDate : row.start_date;
    const targetDate = input.targetDate !== undefined ? input.targetDate : row.target_date;
    if (startDate && targetDate && targetDate < startDate) throw new ApiError(400, 'validation_failed', 'Target date must be after start date');
    await run(env, `UPDATE life_projects SET title=?, description=?, category=?, cover_art_key=?, visibility=?, start_date=?, target_date=?, estimated_budget_minor=?, currency=?, status=?, completed_at=?, archived_at=?, updated_at=?, version=version+1 WHERE id=?`,
      input.title ?? row.title, input.description !== undefined ? input.description : row.description, input.category ?? row.category,
      input.coverArtKey !== undefined ? input.coverArtKey : row.cover_art_key, input.visibility ?? row.visibility, startDate, targetDate,
      input.estimatedBudgetMinor !== undefined ? input.estimatedBudgetMinor : row.estimated_budget_minor, input.currency !== undefined ? input.currency : row.currency,
      status, status === 'completed' ? (row.completed_at ?? now) : null, status === 'archived' ? (row.archived_at ?? now) : null, now, row.id);
    if (input.status && input.status !== row.status) await projectHistory(env, row.id, row.couple_id, userId, `project.${input.status}`, `Project marked ${input.status}`);
    await publish(env, row.couple_id, 'project.updated', userId, { projectId: row.id, status });
    return c.json(await fullProject(env, await loadProject(env, row.id, row.couple_id, userId), userId, c.get('partnerId')));
  });

  register(app, { method: 'delete', path: '/life/projects/:id', summary: 'Archive a project (soft archive; history and links preserved)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadProject(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const now = Date.now();
    await run(c.env, "UPDATE life_projects SET status='archived', archived_at=?, updated_at=?, version=version+1 WHERE id=?", now, now, row.id);
    await projectHistory(c.env, row.id, row.couple_id, c.get('userId'), 'project.archived', 'Project archived');
    await publish(c.env, row.couple_id, 'project.updated', c.get('userId'), { projectId: row.id, archived: true });
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/life/projects/:id/history', summary: 'Project history timeline', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadProject(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const history = await all<Record<string, unknown>>(c.env, 'SELECT id,actor_id,event_type,summary,metadata,created_at FROM project_history WHERE project_id=? ORDER BY created_at DESC LIMIT 200', row.id);
    return c.json({ items: history.map((h) => ({ id: h.id, actorId: h.actor_id, eventType: h.event_type, summary: h.summary, metadata: parseJson(h.metadata as string, {}), createdAt: h.created_at })) });
  });

  /* ---------------------------------------------------------------- Tasks & dependencies ------ */
  register(app, { method: 'post', path: '/life/projects/:id/tasks', summary: 'Add a project task with optional milestone and dependency links; circular dependencies are rejected', auth: 'couple', body: lifeProjectTaskCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeProjectTaskCreateSchema);
    const env = c.env; const userId = c.get('userId'); const row = await loadProject(env, c.req.param('id')!, c.get('coupleId'), userId);
    if (input.milestoneId) {
      const ms = await first<{ id: string }>(env, 'SELECT id FROM project_milestones WHERE id=? AND project_id=? AND couple_id=? AND deleted_at IS NULL', input.milestoneId, row.id, row.couple_id);
      if (!ms) throw new ApiError(400, 'validation_failed', 'That milestone is not in this project');
    }
    if (input.assigneeId && input.assigneeId !== userId && input.assigneeId !== c.get('partnerId')) throw new ApiError(400, 'validation_failed', 'That person is not in your couple space');
    const id = uid(); const deps = input.dependsOnTaskIds ?? [];
    for (const depId of deps) {
      const dep = await first<{ id: string }>(env, 'SELECT id FROM project_tasks WHERE id=? AND project_id=? AND couple_id=? AND deleted_at IS NULL', depId, row.id, row.couple_id);
      if (!dep) throw new ApiError(400, 'validation_failed', 'A dependency task is not in this project');
    }
    if (deps.length) {
      const nodes = await projectDependencyGraph(env, row.id, row.couple_id, { id, dependsOn: deps });
      if (detectDependencyCycles(nodes).length) throw new ApiError(409, 'circular_dependency', 'This dependency would create a circular task dependency');
    }
    const now = Date.now(); const pos = input.position ?? ((await first<{ p: number | null }>(env, 'SELECT MAX(position) AS p FROM project_tasks WHERE project_id=?', row.id))?.p ?? -1) + 1;
    await run(env, `INSERT INTO project_tasks (id,project_id,couple_id,milestone_id,title,description,category,stage,status,priority,assignee_id,estimated_minutes,due_date,position,created_at,updated_at,version)
      VALUES (?,?,?,?,?,?,?,?,'todo',?,?,?,?,?,?,?,1)`,
      id, row.id, row.couple_id, input.milestoneId ?? null, input.title, input.description ?? null, input.category ?? 'general', input.stage ?? null,
      input.priority ?? 'normal', input.assigneeId ?? null, input.estimatedMinutes ?? null, input.dueDate ?? null, pos, now, now);
    for (const depId of deps) await run(env, 'INSERT OR IGNORE INTO project_dependencies (id,couple_id,project_id,task_id,depends_on_task_id,created_at) VALUES (?,?,?,?,?,?)', uid(), row.couple_id, row.id, id, depId, now);
    await projectHistory(env, row.id, row.couple_id, userId, 'task.created', `Added task: ${input.title.slice(0, 100)}`);
    await publish(env, row.couple_id, 'project.updated', userId, { projectId: row.id, taskId: id });
    const task = await first<Record<string, unknown>>(env, 'SELECT * FROM project_tasks WHERE id=?', id);
    return c.json(await taskDto(env, row.id, row.couple_id, task!), 201);
  });

  register(app, { method: 'patch', path: '/life/projects/:id/tasks/:taskId', summary: 'Edit, reassign, reschedule or complete a project task', auth: 'couple', body: lifeProjectTaskUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeProjectTaskUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const row = await loadProject(env, c.req.param('id')!, c.get('coupleId'), userId);
    const task = await first<Record<string, unknown>>(env, 'SELECT * FROM project_tasks WHERE id=? AND project_id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('taskId')!, row.id, row.couple_id);
    if (!task) throw notFound();
    if (input.baseVersion !== undefined && input.baseVersion !== task.version) throw new ApiError(409, 'version_conflict', 'This task changed on another device');
    if (input.assigneeId && input.assigneeId !== userId && input.assigneeId !== c.get('partnerId')) throw new ApiError(400, 'validation_failed', 'That person is not in your couple space');
    const now = Date.now(); const status = input.status ?? task.status;
    const becomingDone = status === 'done' && task.status !== 'done';
    await run(env, `UPDATE project_tasks SET title=?, description=?, category=?, stage=?, status=?, priority=?, milestone_id=?, assignee_id=?, estimated_minutes=?, due_date=?, completed_at=?, completed_by=?, updated_at=?, version=version+1 WHERE id=?`,
      input.title ?? task.title, input.description !== undefined ? input.description : task.description, input.category ?? task.category,
      input.stage !== undefined ? input.stage : task.stage, status, input.priority ?? task.priority,
      input.milestoneId !== undefined ? input.milestoneId : task.milestone_id, input.assigneeId !== undefined ? input.assigneeId : task.assignee_id,
      input.estimatedMinutes !== undefined ? input.estimatedMinutes : task.estimated_minutes, input.dueDate !== undefined ? input.dueDate : task.due_date,
      becomingDone ? now : status === 'done' ? task.completed_at : null, becomingDone ? userId : status === 'done' ? task.completed_by : null, now, task.id);
    await projectHistory(env, row.id, row.couple_id, userId, becomingDone ? 'task.completed' : 'task.updated', `${becomingDone ? 'Completed' : 'Updated'} task: ${String(input.title ?? task.title).slice(0, 100)}`);
    await publish(env, row.couple_id, 'project.updated', userId, { projectId: row.id, taskId: String(task.id) });
    const fresh = await first<Record<string, unknown>>(env, 'SELECT * FROM project_tasks WHERE id=?', task.id);
    return c.json(await taskDto(env, row.id, row.couple_id, fresh!));
  });

  register(app, { method: 'delete', path: '/life/projects/:id/tasks/:taskId', summary: 'Remove a task unless other tasks depend on it', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const row = await loadProject(env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const taskId = c.req.param('taskId')!;
    const task = await first<{ id: string; title: string }>(env, 'SELECT id,title FROM project_tasks WHERE id=? AND project_id=? AND couple_id=? AND deleted_at IS NULL', taskId, row.id, row.couple_id);
    if (!task) throw notFound();
    const dependents = await all<{ task_id: string }>(env, 'SELECT task_id FROM project_dependencies WHERE project_id=? AND depends_on_task_id=?', row.id, taskId);
    if (dependents.length) throw new ApiError(409, 'has_dependents', 'Remove dependent task links before deleting this task');
    const now = Date.now();
    await run(env, 'UPDATE project_tasks SET deleted_at=?, status=\'cancelled\', updated_at=?, version=version+1 WHERE id=?', now, now, taskId);
    await run(env, 'DELETE FROM project_dependencies WHERE task_id=?', taskId);
    await projectHistory(env, row.id, row.couple_id, c.get('userId'), 'task.deleted', `Removed task: ${task.title.slice(0, 100)}`);
    await publish(env, row.couple_id, 'project.updated', c.get('userId'), { projectId: row.id, taskId, deleted: true });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/projects/:id/tasks/:taskId/dependencies', summary: 'Add a task dependency while preventing circular dependencies', auth: 'couple', body: lifeProjectDependencySchema.extend({ dependsOnTaskId: z.string().trim().min(1).max(80) }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeProjectDependencySchema.extend({ dependsOnTaskId: z.string().trim().min(1).max(80) }));
    const env = c.env; const row = await loadProject(env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const taskId = c.req.param('taskId')!;
    const [task, dep] = await Promise.all([
      first<{ id: string }>(env, 'SELECT id FROM project_tasks WHERE id=? AND project_id=? AND couple_id=? AND deleted_at IS NULL', taskId, row.id, row.couple_id),
      first<{ id: string }>(env, 'SELECT id FROM project_tasks WHERE id=? AND project_id=? AND couple_id=? AND deleted_at IS NULL', input.dependsOnTaskId, row.id, row.couple_id),
    ]);
    if (!task || !dep) throw new ApiError(400, 'validation_failed', 'Both tasks must belong to this project');
    if (taskId === input.dependsOnTaskId) throw new ApiError(400, 'validation_failed', 'A task cannot depend on itself');
    const base = await projectDependencyGraph(env, row.id, row.couple_id);
    const existing = base.find((n) => n.id === taskId);
    const updated = { id: taskId, dependsOn: [...new Set([...(existing?.dependsOn ?? []), input.dependsOnTaskId])] };
    const nodes = [...base.filter((n) => n.id !== taskId), updated];
    if (detectDependencyCycles(nodes).length) throw new ApiError(409, 'circular_dependency', 'This dependency would create a circular task dependency');
    await run(env, 'INSERT OR IGNORE INTO project_dependencies (id,couple_id,project_id,task_id,depends_on_task_id,created_at) VALUES (?,?,?,?,?,?)', uid(), row.couple_id, row.id, taskId, input.dependsOnTaskId, Date.now());
    await projectHistory(env, row.id, row.couple_id, c.get('userId'), 'task.dependency.added', 'Linked task dependency');
    await publish(env, row.couple_id, 'project.updated', c.get('userId'), { projectId: row.id, taskId });
    return c.json({ taskId, dependsOnTaskId: input.dependsOnTaskId }, 201);
  });

  register(app, { method: 'delete', path: '/life/projects/:id/tasks/:taskId/dependencies/:dependsOnTaskId', summary: 'Remove a task dependency', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const row = await loadProject(env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    await run(env, 'DELETE FROM project_dependencies WHERE project_id=? AND couple_id=? AND task_id=? AND depends_on_task_id=?', row.id, row.couple_id, c.req.param('taskId')!, c.req.param('dependsOnTaskId')!);
    await publish(env, row.couple_id, 'project.updated', c.get('userId'), { projectId: row.id });
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Milestones ------ */
  register(app, { method: 'post', path: '/life/projects/:id/milestones', summary: 'Add a project milestone with optional milestone dependencies and cycle prevention', auth: 'couple', body: lifeProjectMilestoneCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeProjectMilestoneCreateSchema);
    const env = c.env; const userId = c.get('userId'); const row = await loadProject(env, c.req.param('id')!, c.get('coupleId'), userId);
    const id = uid(); const deps = input.dependsOnMilestoneIds ?? [];
    for (const depId of deps) {
      const dep = await first<{ id: string }>(env, 'SELECT id FROM project_milestones WHERE id=? AND project_id=? AND couple_id=? AND deleted_at IS NULL', depId, row.id, row.couple_id);
      if (!dep) throw new ApiError(400, 'validation_failed', 'A dependency milestone is not in this project');
    }
    if (deps.length) {
      const nodes = await milestoneGraph(env, row.id, row.couple_id, { id, dependsOn: deps });
      if (detectDependencyCycles(nodes).length) throw new ApiError(409, 'circular_dependency', 'This dependency would create a circular milestone dependency');
    }
    const now = Date.now(); const position = input.position ?? ((await first<{ p: number | null }>(env, 'SELECT MAX(position) AS p FROM project_milestones WHERE project_id=?', row.id))?.p ?? -1) + 1;
    await run(env, 'INSERT INTO project_milestones (id,project_id,couple_id,title,description,due_date,status,position,created_at,updated_at,version) VALUES (?,?,?,?,?,?,\'pending\',?,?,?,1)',
      id, row.id, row.couple_id, input.title, input.description ?? null, input.dueDate ?? null, position, now, now);
    for (const depId of deps) await run(env, 'INSERT OR IGNORE INTO project_milestone_dependencies (id,couple_id,project_id,milestone_id,depends_on_milestone_id,created_at) VALUES (?,?,?,?,?,?)', uid(), row.couple_id, row.id, id, depId, now);
    await projectHistory(env, row.id, row.couple_id, userId, 'milestone.created', `Added milestone: ${input.title.slice(0, 100)}`);
    await publish(env, row.couple_id, 'project.updated', userId, { projectId: row.id, milestoneId: id });
    return c.json({ id, projectId: row.id, title: input.title, description: input.description ?? null, dueDate: input.dueDate ?? null, status: 'pending', dependsOnMilestoneIds: deps, position, version: 1 }, 201);
  });

  register(app, { method: 'patch', path: '/life/projects/:id/milestones/:milestoneId', summary: 'Update or complete a project milestone and trigger authorized project milestone automations', auth: 'couple', body: lifeProjectMilestoneUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeProjectMilestoneUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const row = await loadProject(env, c.req.param('id')!, c.get('coupleId'), userId);
    const milestoneId = c.req.param('milestoneId')!;
    const ms = await first<Record<string, unknown>>(env, 'SELECT * FROM project_milestones WHERE id=? AND project_id=? AND couple_id=? AND deleted_at IS NULL', milestoneId, row.id, row.couple_id);
    if (!ms) throw notFound();
    if (input.baseVersion !== undefined && input.baseVersion !== ms.version) throw new ApiError(409, 'version_conflict', 'This milestone changed on another device');
    const now = Date.now(); const status = input.status ?? ms.status;
    const becomingDone = status === 'done' && ms.status !== 'done';
    await run(env, 'UPDATE project_milestones SET title=?, description=?, due_date=?, status=?, completed_at=?, completed_by=?, updated_at=?, version=version+1 WHERE id=?',
      input.title ?? ms.title, input.description !== undefined ? input.description : ms.description, input.dueDate !== undefined ? input.dueDate : ms.due_date,
      status, becomingDone ? now : status === 'done' ? ms.completed_at : null, becomingDone ? userId : status === 'done' ? ms.completed_by : null, now, ms.id);
    const { tasks } = await projectTaskRows(env, row.id, row.couple_id);
    const milestones = await all<{ status: string; due_date: string | null }>(env, 'SELECT status,due_date FROM project_milestones WHERE project_id=? AND couple_id=? AND deleted_at IS NULL', row.id, row.couple_id);
    const progress = computeProjectProgress({ tasks: tasks.map((t) => ({ status: String(t.status), dueDate: (t.due_date as string | null) ?? null })), milestones: milestones.map((m) => ({ status: m.status, done: m.status === 'done' })) });
    await projectHistory(env, row.id, row.couple_id, userId, becomingDone ? 'milestone.completed' : 'milestone.updated', `${becomingDone ? 'Completed' : 'Updated'} milestone: ${String(input.title ?? ms.title).slice(0, 100)}`);
    await publish(env, row.couple_id, becomingDone ? 'project.milestone.completed' : 'project.updated', userId, { projectId: row.id, milestoneId: String(ms.id) });
    if (row.visibility === 'shared') {
      await emitLifeEvent(env, {
        type: 'project.milestone.updated', coupleId: row.couple_id, aggregateType: 'project_milestone', aggregateId: String(ms.id),
        actorId: userId, ownerId: userId, scope: 'shared', visibility: 'shared',
        payload: { projectId: row.id, projectTitle: row.title, milestoneId: ms.id, milestoneTitle: String(input.title ?? ms.title), status, progress: Math.round(progress.progressBasisPoints / 100) },
      });
    }
    const fresh = await first<Record<string, unknown>>(env, 'SELECT * FROM project_milestones WHERE id=?', ms.id);
    return c.json({ id: fresh!.id, projectId: row.id, title: fresh!.title, status: fresh!.status, dueDate: fresh!.due_date, completedAt: fresh!.completed_at, progress: Math.round(progress.progressBasisPoints / 100), version: fresh!.version });
  });

  register(app, { method: 'delete', path: '/life/projects/:id/milestones/:milestoneId', summary: 'Remove an empty project milestone', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const row = await loadProject(env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const msId = c.req.param('milestoneId')!;
    const tasks = await first<{ n: number }>(env, 'SELECT COUNT(*) AS n FROM project_tasks WHERE milestone_id=? AND deleted_at IS NULL', msId);
    if ((tasks?.n ?? 0) > 0) throw new ApiError(409, 'milestone_has_tasks', 'Move or remove tasks linked to this milestone first');
    await run(env, 'UPDATE project_milestones SET deleted_at=?, updated_at=? WHERE id=? AND project_id=? AND couple_id=?', Date.now(), Date.now(), msId, row.id, row.couple_id);
    await publish(env, row.couple_id, 'project.updated', c.get('userId'), { projectId: row.id, milestoneId: msId, deleted: true });
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Budget, resources, notes ------ */
  register(app, { method: 'post', path: '/life/projects/:id/budget-links', summary: 'Associate an authorized budget or budget category with a project', auth: 'couple', body: lifeProjectBudgetLinkSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeProjectBudgetLinkSchema);
    const env = c.env; const userId = c.get('userId'); const row = await loadProject(env, c.req.param('id')!, c.get('coupleId'), userId);
    if (input.budgetId) {
      const budget = await authorizeResource(env, row.couple_id, userId, c.get('partnerId'), 'budget', input.budgetId);
      if (!budget.authorized) throw new ApiError(404, 'not_found', 'That budget is not available to you');
    }
    if (!input.budgetId && !input.budgetCategory) throw new ApiError(400, 'validation_failed', 'Provide a budget or category to link');
    const id = uid(); const now = Date.now();
    await run(env, 'INSERT INTO project_budget_links (id,project_id,couple_id,budget_id,budget_category,allocated_minor,currency,note,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      id, row.id, row.couple_id, input.budgetId ?? null, input.budgetCategory ?? null, input.allocatedMinor ?? null, input.currency ?? row.currency ?? null, input.note ?? null, now);
    await projectHistory(env, row.id, row.couple_id, userId, 'budget.linked', 'Linked project budget', { budgetId: input.budgetId ?? null, category: input.budgetCategory ?? null });
    await publish(env, row.couple_id, 'project.updated', userId, { projectId: row.id });
    return c.json({ id, projectId: row.id, budgetId: input.budgetId ?? null, budgetCategory: input.budgetCategory ?? null, allocatedMinor: input.allocatedMinor ?? null, currency: input.currency ?? row.currency ?? null, note: input.note ?? null }, 201);
  });

  register(app, { method: 'post', path: '/life/projects/:id/resources', summary: 'Link an independently authorized resource (event, task, document, trip, budget, expense, memory…)', auth: 'couple', body: lifeProjectResourceSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeProjectResourceSchema);
    const env = c.env; const userId = c.get('userId'); const row = await loadProject(env, c.req.param('id')!, c.get('coupleId'), userId);
    const res = await authorizeResource(env, row.couple_id, userId, c.get('partnerId'), (input.resourceType === 'financial_transaction' ? 'expense' : input.resourceType) as never, input.resourceId);
    if (!res.authorized) throw new ApiError(404, 'not_found', 'That resource is not available to you');
    const id = uid(); const now = Date.now();
    await run(env, 'INSERT OR IGNORE INTO project_resource_links (id,project_id,couple_id,resource_type,resource_id,label,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)',
      id, row.id, row.couple_id, input.resourceType, input.resourceId, input.label ?? null, userId, now);
    await run(env, `INSERT OR IGNORE INTO resource_relationships (id,couple_id,source_type,source_id,target_type,target_id,relationship_type,owner_id,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      uid(), row.couple_id, 'project', row.id, input.resourceType, input.resourceId, 'includes', userId, userId, now);
    await projectHistory(env, row.id, row.couple_id, userId, 'resource.linked', `Linked ${input.resourceType}`, { resourceType: input.resourceType, resourceId: input.resourceId });
    await publish(env, row.couple_id, 'project.updated', userId, { projectId: row.id });
    return c.json({ id, projectId: row.id, resourceType: input.resourceType, resourceId: input.resourceId, title: res.title, route: res.route, visibility: res.visibility }, 201);
  });

  register(app, { method: 'delete', path: '/life/projects/:id/resources/:linkId', summary: 'Remove a project resource link without deleting the linked resource', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const row = await loadProject(env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const link = await first<{ resource_type: string; resource_id: string }>(env, 'SELECT resource_type,resource_id FROM project_resource_links WHERE id=? AND project_id=? AND couple_id=?', c.req.param('linkId')!, row.id, row.couple_id);
    if (!link) throw notFound();
    await run(env, 'DELETE FROM project_resource_links WHERE id=?', c.req.param('linkId')!);
    await run(env, "UPDATE resource_relationships SET deleted_at=? WHERE couple_id=? AND source_type='project' AND source_id=? AND target_type=? AND target_id=?", Date.now(), row.couple_id, row.id, link.resource_type, link.resource_id);
    await publish(env, row.couple_id, 'project.updated', c.get('userId'), { projectId: row.id });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/projects/:id/notes', summary: 'Add a project note (shared or private to you)', auth: 'couple', body: lifeProjectNoteSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeProjectNoteSchema);
    const env = c.env; const userId = c.get('userId'); const row = await loadProject(env, c.req.param('id')!, c.get('coupleId'), userId);
    const id = uid(); const now = Date.now();
    await run(env, 'INSERT INTO project_notes (id,project_id,couple_id,author_id,body,visibility,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)', id, row.id, row.couple_id, userId, input.body, input.visibility ?? 'shared', now, now);
    await projectHistory(env, row.id, row.couple_id, userId, 'note.added', 'Added a project note');
    return c.json({ id, projectId: row.id, authorId: userId, body: input.body, visibility: input.visibility ?? 'shared', createdAt: now, updatedAt: now }, 201);
  });

  register(app, { method: 'delete', path: '/life/projects/:id/notes/:noteId', summary: 'Delete your own project note', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const row = await loadProject(env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const note = await first<{ author_id: string | null }>(env, 'SELECT author_id FROM project_notes WHERE id=? AND project_id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('noteId')!, row.id, row.couple_id);
    if (!note) throw notFound();
    if (note.author_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the author can delete this note');
    await run(env, 'UPDATE project_notes SET deleted_at=?, updated_at=? WHERE id=?', Date.now(), Date.now(), c.req.param('noteId')!);
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/projects/:id/calendar-event', summary: 'Create a calendar event for a project and link it', auth: 'couple', body: z.object({ title: z.string().trim().min(1).max(160), startAt: z.number().int().min(0), endAt: z.number().int().min(0), visibility: z.enum(['private', 'shared']).optional(), category: z.string().trim().max(40).optional() }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ title: z.string().trim().min(1).max(160), startAt: z.number().int().min(0), endAt: z.number().int().min(0), visibility: z.enum(['private', 'shared']).optional(), category: z.string().trim().max(40).optional() }));
    if (input.endAt <= input.startAt) throw new ApiError(400, 'validation_failed', 'End must be after start');
    const env = c.env; const userId = c.get('userId'); const row = await loadProject(env, c.req.param('id')!, c.get('coupleId'), userId);
    const tz = await timeZoneOf(env, userId); const calendarId = await ensureDefaultCalendar(env, row.couple_id, userId, tz);
    const now = Date.now(); const eventId = uid();
    const visibility = input.visibility ?? (row.visibility === 'shared' ? 'shared' : 'private');
    await run(env, `INSERT INTO calendar_events (id,couple_id,calendar_id,owner_id,created_by,updated_by,title,description,starts_at,ends_at,all_day,time_zone,location,category,custom_category,color,visibility,source,status,version,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,0,?,NULL,?,NULL,NULL,?,'noor','confirmed',1,?,?)`,
      eventId, row.couple_id, calendarId, userId, userId, userId, input.title, `Project: ${row.title}`.slice(0, 500), input.startAt, input.endAt, tz, input.category ?? 'shared', visibility, now, now);
    if (visibility === 'shared' && c.get('partnerId')) {
      await run(env, "INSERT INTO calendar_event_participants (id,event_id,couple_id,user_id,status,invited_by,created_at,updated_at) VALUES (?,?,?,?,'invited',?,?,?)", uid(), eventId, row.couple_id, c.get('partnerId'), userId, now, now);
    }
    await run(env, 'INSERT OR IGNORE INTO project_resource_links (id,project_id,couple_id,resource_type,resource_id,label,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)', uid(), row.id, row.couple_id, 'calendar_event', eventId, input.title, userId, now);
    await run(env, 'INSERT OR IGNORE INTO resource_relationships (id,couple_id,source_type,source_id,target_type,target_id,relationship_type,owner_id,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', uid(), row.couple_id, 'project', row.id, 'calendar_event', eventId, 'includes', userId, userId, now);
    await projectHistory(env, row.id, row.couple_id, userId, 'calendar.linked', `Added calendar event: ${input.title.slice(0, 100)}`);
    if (visibility === 'shared') await publish(env, row.couple_id, 'calendar.event.created', userId, { eventId, shared: true });
    await publish(env, row.couple_id, 'project.updated', userId, { projectId: row.id });
    return c.json({ projectId: row.id, eventId, title: input.title, startAt: input.startAt, endAt: input.endAt, visibility }, 201);
  });
}
void taskDto; void lifeProjectTaskCreateSchema;
