/** Phase 8.1 — Planning template marketplace, Smart Inbox, notification digests, unified search, recommendations, relationships, Weekly Review 2.0, annual planning, Together Time planning sessions, Planning Room 2.0 and Family Command Center. */
import {
  addDaysIso, addMonthsIso, applyRecommendationFeedback, automationTemplateByKey, buildAnnualPlanningBook, buildTemplateApplication,
  buildWeeklyReviewFlow, celebrationTemplates, defaultRecommendationPreference, domainEventCatalog, generateRecommendations, localDateString,
  planningRoomV2DailyEffects, planningRoomV2Objects, planningTemplateByKey, projectTemplates, rankSearchResults, templateApplicationDedupeKey,
  weekRangeFor, weeklyReviewFlowSections, type RecommendationPreference, type SearchHit, type SearchResourceType,
  type WeeklyReviewSectionKey,
} from '@noor-together/life';
import {
  lifeAnnualPlanningSchema, lifeDigestPreferencesSchema, lifeInboxActionSchema, lifePlanningRoomSchema, lifePlanningSessionActionSchema,
  lifePlanningSessionCreateSchema, lifeRecommendationFeedbackSchema, lifeRecommendationPreferencesSchema, lifeResourceRelationshipSchema,
  lifeTemplateApplySchema, lifeWeeklyReviewPreferencesSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { cancelAutomationExecution, confirmAutomationExecution, createRuleFromTemplate, emitLifeEvent } from '../lib/intelligent-life';
import { authorizeResource, type LinkableResourceType, type LinkableResourceType as LinkType } from '../lib/life-resources';
import { addActivity, ensureDefaultShoppingList, ensureFinancePrefs, parseJson, timeZoneOf, todayFor } from '../lib/life';
import { dayRangeUtc, visibleEventsForUser } from '../lib/life-calendar';
import { register } from '../lib/router';
import { formatMinor } from '@noor-together/life';

const PLANNING_CATEGORY_TO_PROJECT: Record<string, string> = {
  newlywed_household_setup: 'custom', weekly_household_organization: 'household_improvement', monthly_financial_planning: 'custom',
  moving_home: 'moving_home', renovation: 'home_renovation', travel: 'travel', anniversary: 'family_celebration',
  ramadan_preparation: 'custom', eid_preparation: 'custom', hajj_preparation: 'hajj_preparation', umrah_preparation: 'umrah_preparation',
  starting_business: 'starting_business', education_planning: 'education', annual_goal_planning: 'custom', family_celebrations: 'family_celebration',
};

const PLANNING_SESSION_TYPES = [
  { key: 'plan_our_week', title: 'Plan our week', description: 'Look at the week ahead together and choose a few shared priorities.', steps: [{ key: 'look', title: 'Look at upcoming events', prompt: 'What is already fixed this week? Appointments stay where they are.' }, { key: 'choose', title: 'Choose shared priorities', prompt: 'Pick up to three things that would make the week feel lighter.' }, { key: 'household', title: 'Household needs', prompt: 'Does anything need planning for meals, groceries or home?' }, { key: 'together', title: 'One shared moment', prompt: 'Would you like to reserve a little time together?' }] },
  { key: 'plan_our_meals', title: 'Plan our meals', description: 'Choose a gentle meal rhythm without pressure.', steps: [{ key: 'preferences', title: 'What sounds good?', prompt: 'Share cuisines, time limits, allergies or foods you would enjoy.' }, { key: 'suggestions', title: 'Review meal ideas', prompt: 'Look at suggestions and keep only what appeals to you both.' }, { key: 'groceries', title: 'Groceries', prompt: 'List ingredients you already have and anything to add.' }] },
  { key: 'review_shared_budget', title: 'Review shared budget', description: 'A neutral check-in on shared plans without requiring private records.', steps: [{ key: 'shared', title: 'What is shared?', prompt: 'Only discuss shared budgets and shared bills you are both comfortable viewing.' }, { key: 'upcoming', title: 'Upcoming shared bills', prompt: 'Note any shared bills due soon.' }, { key: 'next', title: 'One next step', prompt: 'Agree one small practical step for this month.' }] },
  { key: 'plan_a_trip', title: 'Plan a trip', description: 'Sketch a shared journey together.', steps: [{ key: 'dream', title: 'Destination ideas', prompt: 'Where would you both like to go, and when roughly?' }, { key: 'budget', title: 'Budget notes', prompt: 'Enter an estimate you are both comfortable with. Nothing is booked.' }, { key: 'tasks', title: 'First tasks', prompt: 'What would you check first: dates, documents or home care?' }] },
  { key: 'discuss_shared_decision', title: 'Discuss a shared decision', description: 'Talk through options calmly before deciding.', steps: [{ key: 'options', title: 'Options on the table', prompt: 'Name the options you want to consider.' }, { key: 'values', title: 'What matters most?', prompt: 'What would make a choice feel right for both of you?' }, { key: 'next', title: 'Next step', prompt: 'Do you need more time, more information, or a trial decision?' }] },
  { key: 'organize_a_celebration', title: 'Organize a celebration', description: 'Plan a shared celebration gently.', steps: [{ key: 'date', title: 'Date and mood', prompt: 'When is it, and what feeling would you like?' }, { key: 'guests', title: 'Guests and budget', prompt: 'Who matters, and what budget feels comfortable? (Manual guest notes only.)' }, { key: 'tasks', title: 'First tasks', prompt: 'Menu, invitations or gifts — what needs a small first step?' }] },
  { key: 'review_a_project', title: 'Review a project', description: 'Check progress on a shared project without judgement.', steps: [{ key: 'done', title: 'What is done?', prompt: 'Notice what has moved forward, even a little.' }, { key: 'blocked', title: 'What needs attention?', prompt: 'Are any tasks blocked or dates unrealistic? You can adjust plans freely.' }, { key: 'next', title: 'Next small step', prompt: 'Choose one manageable next step.' }] },
  { key: 'build_dream_board', title: 'Build our dream board', description: 'Collect images, words and hopes for the future.', steps: [{ key: 'theme', title: 'This year’s theme', prompt: 'Choose a word or feeling for your shared board.' }, { key: 'elements', title: 'Ideas to add', prompt: 'Mention places, home ideas, goals or simple joys you would like on the board.' }, { key: 'finish', title: 'What next?', prompt: 'Save your ideas to Our Dreams when you are ready.' }] },
  { key: 'prepare_for_ramadan', title: 'Prepare for Ramadan', description: 'Practical household preparation only — no religious rulings.', steps: [{ key: 'meals', title: 'Meal rhythm', prompt: 'What simple suhoor and iftar rhythm would feel manageable?' }, { key: 'groceries', title: 'Pantry and groceries', prompt: 'What staples would help to have ready?' }, { key: 'home', title: 'Calm home plan', prompt: 'What small home reset would make the month easier?' }] },
] as const;

async function planningTemplateFromDb(env: Env, key: string) {
  const row = await first<Record<string, unknown>>(env, "SELECT * FROM planning_templates WHERE key=? AND status='published'", key);
  if (!row) return null;
  const payload = parseJson<Record<string, unknown>>(row.payload as string, {});
  const modules = parseJson<Record<string, unknown>>(row.modules as string, {});
  return {
    key: String(row.key), category: String(row.category), title: String(row.title), description: String(row.description),
    version: Number(row.version), provenance: String(row.provenance), license: String(row.license),
    coverArtKey: String(row.cover_art_key ?? ''), durationDays: Number(row.duration_days), religiousGuidanceReviewRequired: Boolean(row.religious_guidance_review_required),
    payload, modules: {
      tasks: (modules.tasks as unknown[]) ?? [], milestones: (modules.milestones as unknown[]) ?? [], categories: (modules.categories as unknown[]) ?? [],
      checklists: (modules.checklists as unknown[]) ?? [], automationRuleKeys: (modules.automationRuleKeys as unknown[]) ?? [],
      suggestedBudget: (modules.suggestedBudget as unknown) ?? null, reminderSchedule: (modules.reminderSchedule as unknown[]) ?? [],
    },
    notices: Array.isArray(payload.notices) ? payload.notices.map(String) : [],
  };
}

function templateListDto(row: Record<string, unknown>) {
  const payload = parseJson<Record<string, unknown>>(row.payload as string, {});
  const modules = parseJson<Record<string, unknown>>(row.modules as string, {});
  return {
    key: row.key, category: row.category, title: row.title, description: row.description, version: row.version,
    coverArtKey: row.cover_art_key, durationDays: row.duration_days, status: row.status,
    religiousGuidanceReviewRequired: Boolean(row.religious_guidance_review_required),
    taskCount: Array.isArray(modules.tasks) ? modules.tasks.length : 0, milestoneCount: Array.isArray(modules.milestones) ? modules.milestones.length : 0,
    automationRuleCount: Array.isArray(modules.automationRuleKeys) ? modules.automationRuleKeys.length : 0,
    notices: Array.isArray(payload.notices) ? payload.notices : [], provenance: row.provenance, license: row.license,
  };
}

async function inboxDerivedAndStored(env: Env, coupleId: string, userId: string, partnerId: string | null, now: number) {
  const { date: today } = await todayFor(env, userId, now);
  const [stored, pendingExecutions, suggestions, sharedBills] = await Promise.all([
    all<Record<string, unknown>>(env, "SELECT * FROM life_activity_items WHERE couple_id=? AND recipient_id=? ORDER BY created_at DESC LIMIT 150", coupleId, userId),
    all<Record<string, unknown>>(env, "SELECT e.id,e.rule_id,e.event_type,e.created_at,e.confirmation_required,r.name AS rule_name FROM automation_executions e LEFT JOIN automation_rules r ON r.id=e.rule_id WHERE e.couple_id=? AND e.owner_id=? AND e.status='pending_confirmation' ORDER BY e.created_at DESC LIMIT 30", coupleId, userId),
    all<Record<string, unknown>>(env, "SELECT * FROM scheduling_suggestions WHERE couple_id=? AND status='suggested' AND (created_by=? OR target_user_id=?) ORDER BY created_at DESC LIMIT 20", coupleId, userId, userId),
    all<Record<string, unknown>>(env, "SELECT id,title,amount_minor,currency,next_due_date FROM recurring_expenses WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND visibility='shared' AND next_due_date>=? AND next_due_date<=? ORDER BY next_due_date LIMIT 20", coupleId, today, addDaysIso(today, 7)),
  ]);
  const trackers = new Map<string, Record<string, unknown>>();
  for (const s of stored) {
    if (s.kind === 'inbox_tracker' && s.source_type && s.source_id) trackers.set(`${String(s.source_type)}:${String(s.source_id)}`, s);
  }
  const hiddenDerived = (type: string, id: string) => {
    const t = trackers.get(`${type}:${id}`);
    if (!t) return false;
    if (t.status === 'dismissed' || t.status === 'archived' || t.status === 'completed') return true;
    if (t.status === 'snoozed' && Number(t.snoozed_until ?? 0) > now) return true;
    return false;
  };
  const categoryForKind = (kind: string): string => {
    if (['task_assigned', 'calendar_invitation', 'trip_invitation', 'date_suggestion', 'decision_invite', 'review_invitation', 'availability_suggestion', 'responsibility_offered', 'automation_confirmation', 'planning_session_invitation'].includes(kind)) return 'attention';
    if (['shared_activity_confirmed', 'trip_invitation_response', 'savings_goal_contribution', 'responsibility_offer_responded', 'automation_permission_approved'].includes(kind)) return 'shared_updates';
    if (['meal_suggestion', 'planning_summary', 'automation_suggestion', 'shared_activity_suggestion', 'planning_workflow'].includes(kind)) return 'planning_suggestions';
    if (kind.startsWith('household') || kind === 'responsibility_offered' || kind === 'responsibility_offer_responded') return 'household';
    if (kind.startsWith('project')) return 'projects';
    if (kind === 'financial_reminder') return 'financial_reminders';
    if (kind === 'automation_confirmation') return 'automation_history';
    return 'shared_updates';
  };
  const items: Array<Record<string, unknown>> = [];
  const seenDerived = new Set<string>();
  for (const row of stored) {
    if (row.kind === 'inbox_tracker') continue;
    const status = String(row.status);
    if (['dismissed', 'archived', 'completed'].includes(status)) continue;
    if (status === 'snoozed' && Number(row.snoozed_until ?? 0) > now) continue;
    const meta = parseJson<Record<string, unknown>>(row.metadata as string, {});
    items.push({
      id: row.id, origin: 'stored', kind: row.kind, category: categoryForKind(String(row.kind)), title: row.title, body: meta.body ?? null,
      route: row.route, sourceType: row.source_type, sourceId: row.source_id, status, priority: row.priority ?? 'normal',
      groupKey: row.group_key ?? null, metadata: meta, createdAt: row.created_at, snoozedUntil: row.snoozed_until ?? null,
      actionable: !['shared_updates'].includes(categoryForKind(String(row.kind))),
    });
  }
  for (const ex of pendingExecutions) {
    if (hiddenDerived('automation_execution', String(ex.id))) continue;
    const id = `autoexec:${String(ex.id)}`;
    if (seenDerived.has(id)) continue; seenDerived.add(id);
    const existing = stored.find((s) => s.source_type === 'automation_execution' && s.source_id === ex.id);
    if (existing && ['dismissed', 'archived', 'completed'].includes(String(existing.status))) continue;
    items.push({
      id, origin: 'derived', kind: 'automation_confirmation', category: 'attention', title: `Confirm automation: ${String(ex.rule_name ?? 'Rule').slice(0, 100)}`,
      body: 'A sensitive action is waiting for your explicit confirmation. Nothing has been changed yet.', route: '/future/automation',
      sourceType: 'automation_execution', sourceId: ex.id, status: 'pending_confirmation', priority: 'high', groupKey: 'automation_confirmations', metadata: { executionId: ex.id, ruleId: ex.rule_id }, createdAt: ex.created_at, actionable: true,
    });
  }
  for (const s of suggestions) {
    if (hiddenDerived('scheduling_suggestion', String(s.id))) continue;
    const meta = parseJson<Record<string, unknown>>(s.metadata as string, {});
    const proposedStart = meta.proposedStart as number | null | undefined; const proposedBy = meta.proposedBy as string | null | undefined;
    const responses = (meta.responses as Record<string, string> | undefined) ?? {};
    if (responses[userId] === 'accepted' && proposedBy === userId) continue;
    const needsYou = Boolean(proposedStart && proposedBy && proposedBy !== userId);
    const id = `suggestion:${String(s.id)}`;
    items.push({
      id, origin: 'derived', kind: 'availability_suggestion', category: 'attention', title: needsYou ? 'Review a proposed shared time' : 'A shared time suggestion is ready',
      body: needsYou ? 'Your spouse proposed a time from your mutual availability. Accept, decline or suggest another.' : 'Choose a time together from mutual free slots.',
      route: '/future/find-time', sourceType: 'scheduling_suggestion', sourceId: s.id, status: 'suggested', priority: needsYou ? 'high' : 'normal',
      groupKey: 'shared_time_suggestions', metadata: { proposedStart, proposedBy, slotCount: parseJson<unknown[]>(s.slots as string, []).length }, createdAt: s.created_at, actionable: true,
    });
  }
  for (const b of sharedBills) {
    const sourceKey = `${String(b.id)}:${String(b.next_due_date)}`;
    if (hiddenDerived('bill_reminder', sourceKey)) continue;
    const amountText = (() => { try { return formatMinor(Number(b.amount_minor), String(b.currency)); } catch { return String(b.currency); } })();
    items.push({
      id: `bill:${sourceKey}`, origin: 'derived', kind: 'financial_reminder', category: 'financial_reminders', title: `Shared bill due soon: ${String(b.title).slice(0, 100)}`,
      body: `${amountText} due ${String(b.next_due_date)}. Shared bill you both can see.`, route: '/future/recurring',
      sourceType: 'bill_reminder', sourceId: sourceKey, status: 'active', priority: 'normal', groupKey: 'shared_bills_due', metadata: { dueDate: b.next_due_date, amountMinor: b.amount_minor, currency: b.currency }, createdAt: now, actionable: true,
    });
  }
  const order: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 };
  items.sort((a, b) => (order[String(a.priority)] ?? 2) - (order[String(b.priority)] ?? 2) || Number(b.createdAt) - Number(a.createdAt));
  // Group repetitive updates (planning suggestions, shared updates) by groupKey/kind.
  const groupsMap = new Map<string, Array<Record<string, unknown>>>();
  for (const item of items) {
    if (item.category !== 'planning_suggestions' && item.category !== 'shared_updates') continue;
    const key = String(item.groupKey ?? `${item.kind}:${item.sourceType ?? 'general'}`);
    const list = groupsMap.get(key) ?? []; list.push(item); groupsMap.set(key, list);
  }
  const groups = [...groupsMap.entries()].filter(([, list]) => list.length > 1).map(([key, list]) => ({ key, count: list.length, category: list[0]!.category, items: list.slice(0, 5).map((i) => ({ id: i.id, title: i.title, route: i.route, createdAt: i.createdAt })), summary: `${list.length} similar updates` }));
  const groupedIds = new Set(groups.flatMap((g) => g.items.map((i) => String(i.id))));
  const flat = items.filter((i) => !(groups.length && groupedIds.has(String(i.id)) && i.category === 'planning_suggestions'));
  const counts: Record<string, number> = {};
  for (const item of items) counts[String(item.category)] = (counts[String(item.category)] ?? 0) + 1;
  void partnerId;
  return { items: flat, groups, counts, total: items.length };
}

export function lifeExperienceRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Planning template marketplace ------ */
  register(app, { method: 'get', path: '/life/planning-templates', summary: 'Life Planning Template marketplace across 15 categories with versions, covers and module counts', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ category: z.string().max(60).optional(), q: z.string().max(100).optional(), limit: z.coerce.number().int().min(1).max(100).default(60) }), c.req.query());
    const where = ["status='published'"]; const args: unknown[] = [];
    if (q.category) { where.push('category=?'); args.push(q.category); }
    if (q.q) { where.push('(title LIKE ? OR description LIKE ?)'); args.push(`%${q.q}%`, `%${q.q}%`); }
    const rows = await all<Record<string, unknown>>(c.env, `SELECT * FROM planning_templates WHERE ${where.join(' AND ')} ORDER BY category, title LIMIT ?`, ...args, q.limit);
    const counts: Record<string, number> = {};
    for (const r of rows) counts[String(r.category)] = (counts[String(r.category)] ?? 0) + 1;
    return c.json({ items: rows.map(templateListDto), counts, notice: 'Templates contain structured tasks, milestones, checklists, suggested budgets, reminders and paused automation suggestions. Review before applying; nothing is overwritten.' });
  });

  register(app, { method: 'get', path: '/life/planning-templates/:key', summary: 'One planning template with modules, notices and version', auth: 'user' }, requireUser, async (c) => {
    const tpl = await planningTemplateFromDb(c.env, c.req.param('key')!);
    if (!tpl) throw notFound();
    const versions = await all<{ version: number; note: string | null; created_at: number }>(c.env, 'SELECT version,note,created_at FROM planning_template_versions WHERE template_key=? ORDER BY version DESC LIMIT 10', tpl.key);
    return c.json({ ...tpl, versions });
  });

  register(app, { method: 'post', path: '/life/planning-templates/:key/preview', summary: 'Preview a planning template application with custom dates, modules and ownership without creating anything', auth: 'couple', body: z.object({ startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), selectedModules: z.array(z.enum(['tasks', 'milestones', 'categories', 'checklists', 'automation', 'budget', 'reminders'])).max(7).optional(), ownership: z.enum(['shared', 'personal']).optional(), sharing: z.enum(['shared', 'private']).optional(), customize: z.record(z.string(), z.unknown()).optional() }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), selectedModules: z.array(z.enum(['tasks', 'milestones', 'categories', 'checklists', 'automation', 'budget', 'reminders'])).max(7).optional(), ownership: z.enum(['shared', 'personal']).optional(), sharing: z.enum(['shared', 'private']).optional(), customize: z.record(z.string(), z.unknown()).optional() }));
    const tpl = await planningTemplateFromDb(c.env, c.req.param('key')!);
    if (!tpl) throw notFound();
    const { date: today } = await todayFor(c.env, c.get('userId'));
    const catalogTemplate = planningTemplateByKey[tpl.key];
    const template = catalogTemplate ? { ...catalogTemplate, version: tpl.version, modules: tpl.modules as typeof catalogTemplate.modules, notices: tpl.notices } : null;
    if (!template) throw new ApiError(400, 'template_not_supported', 'This template version is not supported by the current engine');
    const plan = buildTemplateApplication(template, { startDate: input.startDate ?? today, targetDate: input.targetDate ?? null, selectedModules: input.selectedModules, ownership: input.ownership, sharing: input.sharing, customize: input.customize as never });
    return c.json({ templateKey: tpl.key, version: tpl.version, preview: plan, privacyAndReligiousNotice: tpl.religiousGuidanceReviewRequired ? 'This template includes pilgrimage-related practical tasks. It does not provide religious rulings; consult qualified scholars and official authorities.' : null });
  });

  register(app, { method: 'post', path: '/life/planning-templates/:key/apply', summary: 'Apply a planning template: previewed, selective, preserves existing records and creates automation rules paused', auth: 'couple', body: lifeTemplateApplySchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeTemplateApplySchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const tpl = await planningTemplateFromDb(env, c.req.param('key')!);
    if (!tpl) throw notFound();
    const catalogTemplate = planningTemplateByKey[tpl.key];
    if (!catalogTemplate) throw new ApiError(400, 'template_not_supported', 'This template is not supported by the current engine');
    const template = { ...catalogTemplate, version: tpl.version, modules: tpl.modules as typeof catalogTemplate.modules, notices: tpl.notices };
    const plan = buildTemplateApplication(template, {
      startDate: input.startDate, targetDate: input.targetDate ?? null, selectedModules: input.selectedModules,
      ownership: input.ownership, sharing: input.sharing, customize: input.customize as never,
      enableAutomationRuleKeys: input.enableAutomationRuleKeys,
    });
    const ownership = plan.ownership; const dedupeKey = templateApplicationDedupeKey(tpl.key, tpl.version, `${ownership}:${input.startDate}`);
    const existing = await first<{ id: string; status: string }>(env, 'SELECT id,status FROM planning_template_applications WHERE couple_id=? AND dedupe_key=?', coupleId, dedupeKey);
    if (existing && existing.status === 'applied' && !input.allowReapply) throw new ApiError(409, 'duplicate_template_application', 'This template was already applied for that start date. Choose a different date or set allowReapply.', [{ path: 'allowReapply', message: `Existing application ${existing.id}` }]);
    const now = Date.now(); const applicationId = uid();
    const projectId = uid();
    const visibility = plan.sharing === 'shared' ? 'shared' : 'private';
    await run(env, `INSERT INTO life_projects (id,couple_id,owner_id,title,description,category,cover_art_key,status,visibility,start_date,target_date,template_key,template_version,template_application_id,version,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,'active',?,?,?,?,?,?,1,?,?,?)`,
      projectId, coupleId, userId, plan.title.slice(0, 180), template.description, PLANNING_CATEGORY_TO_PROJECT[tpl.category] ?? 'custom', tpl.coverArtKey, visibility,
      input.startDate, input.targetDate ?? null, tpl.key, tpl.version, applicationId, userId, now, now);
    await run(env, "INSERT INTO project_members (project_id,user_id,couple_id,role,status,joined_at,created_at) VALUES (?,?,?,'owner','active',?,?)", projectId, userId, coupleId, now, now);
    if (visibility === 'shared' && partnerId) await run(env, "INSERT OR IGNORE INTO project_members (project_id,user_id,couple_id,role,status,joined_at,created_at) VALUES (?,?,?,'member','active',?,?)", projectId, partnerId, coupleId, now, now);
    const taskIds: string[] = []; const milestoneIds: string[] = []; const reminderIds: string[] = []; const ruleIds: string[] = []; let budgetId: string | null = null;
    let position = 0;
    for (const task of plan.tasks) {
      const id = uid(); taskIds.push(id);
      await run(env, `INSERT INTO project_tasks (id,project_id,couple_id,title,category,stage,status,priority,estimated_minutes,due_date,position,created_at,updated_at,version)
        VALUES (?,?,?,?,?,?,'todo',?,?,?,?,?,?,1)`, id, projectId, coupleId, task.title.slice(0, 200), task.category, task.stage, task.priority, task.estimatedMinutes, task.dueDate, position++, now, now);
    }
    for (const checklist of plan.checklists) {
      for (const item of checklist.items) {
        const id = uid(); taskIds.push(id);
        await run(env, `INSERT INTO project_tasks (id,project_id,couple_id,title,category,stage,status,priority,position,created_at,updated_at,version) VALUES (?,?,?,?,'checklist',?,'todo','normal',?,?,?,1)`, id, projectId, coupleId, item.slice(0, 200), checklist.title, position++, now, now);
      }
    }
    for (const ms of plan.milestones) {
      const id = uid(); milestoneIds.push(id);
      await run(env, 'INSERT INTO project_milestones (id,project_id,couple_id,title,due_date,status,position,created_at,updated_at,version) VALUES (?,?,?,?,?,\'pending\',?,?,?,1)', id, projectId, coupleId, ms.title.slice(0, 200), ms.dueDate, milestoneIds.length - 1, now, now);
    }
    const ALLOWED_REMINDER_CATEGORIES = new Set(['calendar', 'task', 'household', 'shopping', 'meal', 'bill', 'savings', 'maintenance', 'document', 'travel', 'date', 'family', 'review']);
    for (const rem of plan.reminders) {
      const category = ALLOWED_REMINDER_CATEGORIES.has(rem.category) ? rem.category : 'task';
      const [y, m, d] = rem.dueDate.split('-').map(Number) as [number, number, number];
      const [h, min] = rem.timeOfDay.split(':').map(Number) as [number, number];
      const { zonedTimeToUtc } = await import('@noor-together/life');
      const dueAt = Math.max(now, zonedTimeToUtc(y, m, d, h || 9, min || 0, await timeZoneOf(env, userId)));
      const id = uid(); reminderIds.push(id);
      await run(env, `INSERT INTO life_reminders (id,couple_id,owner_id,created_by,title,body,category,source_type,source_id,kind,due_at,time_zone,status,next_trigger_at,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,'planning_template',?,'one_time',?,?,'active',?,?,?)`,
        id, coupleId, userId, userId, rem.title.slice(0, 160), `Created from planning template ${tpl.title}`.slice(0, 500), category, applicationId, dueAt, await timeZoneOf(env, userId), dueAt, now, now);
    }
    // Suggested budget is only created when the template actually provides non-zero suggested amounts; it never overwrites existing budgets.
    if (plan.budget) {
      const categories = plan.budget.categories.filter((c) => c.suggestedMinor > 0);
      if (categories.length) {
        budgetId = uid();
        const monthEnd = addDaysIso(addMonthsIso(`${input.startDate.slice(0, 7)}-01`, 1), -1);
        await run(env, `INSERT INTO budgets (id,couple_id,owner_id,name,period_type,period_start,period_end,currency,visibility,rollover,alert_enabled,created_by,created_at,updated_at,version)
          VALUES (?,?,?,?,'monthly',?,?,?,?,0,1,?,?,?,1)`, budgetId, coupleId, userId, `${plan.title} budget`.slice(0, 100), input.startDate, monthEnd, plan.budget.currency, visibility === 'shared' ? 'shared' : 'personal', userId, now, now);
        for (const cat of categories) await run(env, 'INSERT INTO budget_categories (id,budget_id,couple_id,category,planned_minor,rollover_minor,created_at,updated_at) VALUES (?,?,?,?,?,0,?,?)', uid(), budgetId, coupleId, cat.category, cat.suggestedMinor, now, now);
        await run(env, 'INSERT INTO project_budget_links (id,project_id,couple_id,budget_id,budget_category,allocated_minor,currency,note,created_at) VALUES (?,?,?,?,NULL,?,?,?,?)', uid(), projectId, coupleId, budgetId, categories.reduce((a, c) => a + c.suggestedMinor, 0), plan.budget.currency, 'Created from planning template suggested budget', now);
      }
    }
    // Automation rules are ALWAYS created paused unless explicitly enabled by key after review.
    const enableKeys = new Set(input.enableAutomationRuleKeys ?? []);
    for (const rulePlan of plan.automationRules) {
      try {
        const ruleRow = await createRuleFromTemplate(env, { coupleId, ownerId: userId, templateKey: rulePlan.templateKey, timeZone: await timeZoneOf(env, userId), scopeOverride: ownership === 'personal' ? 'personal' : undefined, enabled: enableKeys.has(rulePlan.templateKey), now });
        ruleIds.push(ruleRow.id);
      } catch { /* skip unsupported template references safely */ }
    }
    await run(env, 'INSERT INTO project_history (id,project_id,couple_id,actor_id,event_type,summary,metadata,created_at) VALUES (?,?,?,?,?,?,?,?)', uid(), projectId, coupleId, userId, 'template.applied', `Applied planning template: ${tpl.title}`, JSON.stringify({ applicationId, templateKey: tpl.key, version: tpl.version }), now);
    const createdRecords = { projectId, taskIds, milestoneIds, reminderIds, ruleIds, budgetId };
    await run(env, `INSERT INTO planning_template_applications (id,couple_id,owner_id,template_key,template_version,dedupe_key,applied_options,created_records,status,applied_at,created_at)
      VALUES (?,?,?,?,?,?,?,?,'applied',?,?)`, applicationId, coupleId, userId, tpl.key, tpl.version, dedupeKey, JSON.stringify({ startDate: input.startDate, targetDate: input.targetDate ?? null, ownership, sharing: visibility, selectedModules: input.selectedModules ?? null, enableAutomationRuleKeys: input.enableAutomationRuleKeys ?? [] }), JSON.stringify(createdRecords), now, now);
    await publish(env, coupleId, 'planning.template.applied', userId, { applicationId, templateKey: tpl.key });
    await publish(env, coupleId, visibility === 'shared' ? 'project.created' : 'planner.updated', userId, { projectId, applicationId });
    return c.json({ applicationId, templateKey: tpl.key, version: tpl.version, plan, created: createdRecords, rulesEnabled: input.enableAutomationRuleKeys ?? [], rulesPausedNotice: plan.automationRules.filter((r) => !enableKeys.has(r.templateKey)).length ? 'Included automation rules were created paused. Review and enable them yourself.' : null, notices: plan.notices, undoSupported: true }, 201);
  });

  register(app, { method: 'get', path: '/life/planning-template-applications', summary: 'Your planning template application history', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, "SELECT id,template_key,template_version,status,applied_options,created_records,applied_at,undone_at FROM planning_template_applications WHERE couple_id=? AND (owner_id=? OR status='applied') ORDER BY applied_at DESC LIMIT 50", c.get('coupleId'), c.get('userId'));
    return c.json({ items: rows.map((r) => ({ id: r.id, templateKey: r.template_key, templateVersion: r.template_version, status: r.status, appliedOptions: parseJson(r.applied_options as string, {}), createdRecords: parseJson(r.created_records as string, {}), appliedAt: r.applied_at, undoneAt: r.undone_at })) });
  });

  register(app, { method: 'post', path: '/life/planning-template-applications/:id/undo', summary: 'Undo supported changes created by a template application without touching existing user records', auth: 'couple', body: z.object({}).optional() }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const row = await first<Record<string, unknown>>(env, 'SELECT * FROM planning_template_applications WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the person who applied this template can undo it');
    if (row.status !== 'applied') throw new ApiError(409, 'invalid_state', 'This template application was already undone');
    const created = parseJson<{ projectId?: string; reminderIds?: string[]; ruleIds?: string[]; budgetId?: string | null }>(row.created_records as string, {});
    const now = Date.now(); const undone: string[] = []; const notes: string[] = [];
    if (created.projectId) {
      await run(env, "UPDATE life_projects SET status='archived', archived_at=?, updated_at=?, version=version+1 WHERE id=? AND couple_id=?", now, now, created.projectId, c.get('coupleId'));
      undone.push('project_archived');
    }
    for (const id of created.reminderIds ?? []) {
      await run(env, "UPDATE life_reminders SET status='cancelled', next_trigger_at=NULL, updated_at=? WHERE id=? AND owner_id=?", now, id, userId);
    }
    if ((created.reminderIds ?? []).length) undone.push('reminders_cancelled');
    for (const id of created.ruleIds ?? []) {
      const rule = await first<{ owner_id: string }>(env, 'SELECT owner_id FROM automation_rules WHERE id=?', id);
      if (rule && rule.owner_id === userId) {
        await run(env, "UPDATE automation_rules SET enabled=0, deleted_at=?, updated_at=?, version=version+1 WHERE id=?", now, now, id);
        await run(env, "UPDATE automation_permissions SET status='revoked', revoked_at=? WHERE rule_id=?", now, id);
      }
    }
    if ((created.ruleIds ?? []).length) undone.push('automation_rules_removed');
    if (created.budgetId) {
      const budget = await first<{ name: string }>(env, 'SELECT name FROM budgets WHERE id=?', created.budgetId);
      await run(env, 'UPDATE budgets SET deleted_at=?, updated_at=? WHERE id=? AND couple_id=?', now, now, created.budgetId, c.get('coupleId'));
      if (budget) undone.push('template_budget_archived');
      notes.push('A budget created by the template was archived. Existing budgets were never modified.');
    }
    await run(env, "UPDATE planning_template_applications SET status='undone', undone_at=? WHERE id=?", now, row.id);
    await run(env, 'INSERT INTO project_history (id,project_id,couple_id,actor_id,event_type,summary,created_at) VALUES (?,?,?,?,?,?,?)', uid(), created.projectId ?? '', c.get('coupleId'), userId, 'template.undone', 'Template application undone', now).catch(() => undefined);
    return c.json({ applicationId: row.id, status: 'undone', undone, notes, notice: 'Only records created by this application were changed. Existing user-created records were preserved.' });
  });

  /* ---------------------------------------------------------------- Smart Inbox & digests ------ */
  register(app, { method: 'get', path: '/life/inbox', summary: 'Smart Inbox with actionable items, invitations, suggestions, reminders, automation history, grouping and counts', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ category: z.string().max(40).optional(), status: z.string().max(30).optional(), limit: z.coerce.number().int().min(1).max(100).default(60) }), c.req.query());
    const env = c.env; const userId = c.get('userId'); const now = Date.now();
    const inbox = await inboxDerivedAndStored(env, c.get('coupleId'), userId, c.get('partnerId'), now);
    let items = inbox.items;
    if (q.category && q.category !== 'all') items = items.filter((i) => i.category === q.category);
    if (q.status) items = items.filter((i) => i.status === q.status);
    const shown = items.slice(0, q.limit);
    return c.json({
      items: shown, total: items.length, counts: inbox.counts, groups: inbox.groups,
      categories: [
        { key: 'attention', title: 'Requires your attention' }, { key: 'attention_invitations', title: 'Invitations' },
        { key: 'shared_updates', title: 'Shared updates' }, { key: 'planning_suggestions', title: 'Planning suggestions' },
        { key: 'household', title: 'Household updates' }, { key: 'projects', title: 'Project updates' },
        { key: 'financial_reminders', title: 'Financial reminders' }, { key: 'automation_history', title: 'Automation history' },
      ],
      privacy: 'Notification previews never include private amounts, calendar titles, document contents, relationship notes or surprise plans. Only authorized records appear here.',
    });
  });

  register(app, { method: 'post', path: '/life/inbox/:id/action', summary: 'Accept, decline, reschedule, snooze, complete, review, dismiss, open or archive an inbox item', auth: 'couple', body: lifeInboxActionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeInboxActionSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId'); const rawId = c.req.param('id')!; const now = Date.now();
    const snoozeUntil = now + (input.minutes ?? 60) * 60_000;
    if (rawId.startsWith('autoexec:')) {
      const executionId = rawId.slice('autoexec:'.length);
      if (input.action === 'accept' || input.action === 'complete') {
        const result = await confirmAutomationExecution(env, { coupleId, userId, executionId });
        return c.json({ id: rawId, action: input.action, status: result.status, result });
      }
      if (input.action === 'decline' || input.action === 'dismiss') {
        await cancelAutomationExecution(env, { coupleId, userId, executionId });
        return c.json({ id: rawId, action: input.action, status: 'cancelled' });
      }
      return c.json({ id: rawId, action: input.action, status: 'pending_confirmation', route: '/future/automation' });
    }
    if (rawId.startsWith('suggestion:')) {
      const suggestionId = rawId.slice('suggestion:'.length);
      const suggestion = await first<Record<string, unknown>>(env, 'SELECT * FROM scheduling_suggestions WHERE id=? AND couple_id=?', suggestionId, coupleId);
      if (!suggestion) throw notFound();
      if (['dismiss', 'snooze', 'archive'].includes(input.action)) {
        await run(env, "INSERT INTO life_activity_items (id,couple_id,recipient_id,kind,title,route,source_type,source_id,status,snoozed_until,metadata,created_at) VALUES (?,?,?,'inbox_tracker',?,?,'scheduling_suggestion',?,?,?,?,?)",
          uid(), coupleId, userId, 'Time suggestion snoozed', '/future/find-time', suggestionId, input.action === 'snooze' ? 'snoozed' : 'dismissed', input.action === 'snooze' ? snoozeUntil : null, '{}', now);
        return c.json({ id: rawId, action: input.action, status: input.action === 'snooze' ? 'snoozed' : 'dismissed' });
      }
      const meta = parseJson<Record<string, unknown>>(suggestion.metadata as string, {});
      const responses = { ...((meta.responses as Record<string, string> | undefined) ?? {}) };
      if (input.action === 'accept') {
        responses[userId] = 'accepted';
        const both = partnerId && responses[partnerId] === 'accepted';
        await run(env, 'UPDATE scheduling_suggestions SET status=?, metadata=?, responded_at=?, updated_at=?, version=version+1 WHERE id=?', both ? 'accepted' : 'suggested', JSON.stringify({ ...meta, responses }), now, now, suggestionId);
      } else if (input.action === 'decline') {
        await run(env, "UPDATE scheduling_suggestions SET status='declined', responded_at=?, updated_at=?, version=version+1 WHERE id=?", now, now, suggestionId);
      }
      await publish(env, coupleId, 'availability.suggestion.created', userId, { suggestionId });
      return c.json({ id: rawId, action: input.action, status: input.action === 'accept' ? (responses[partnerId ?? ''] === 'accepted' ? 'accepted' : 'suggested') : 'declined', route: '/future/find-time' });
    }
    if (rawId.startsWith('bill:')) {
      const sourceId = rawId.slice('bill:'.length);
      if (input.action === 'dismiss' || input.action === 'snooze') {
        await run(env, "INSERT INTO life_activity_items (id,couple_id,recipient_id,kind,title,route,source_type,source_id,status,snoozed_until,metadata,created_at) VALUES (?,?,?,'inbox_tracker',?,?,'bill_reminder',?,?,?,?,?)",
          uid(), coupleId, userId, 'Shared bill reminder snoozed', '/future/recurring', sourceId, input.action === 'snooze' ? 'snoozed' : 'dismissed', input.action === 'snooze' ? snoozeUntil : null, '{}', now);
      }
      return c.json({ id: rawId, action: input.action, status: input.action === 'snooze' ? 'snoozed' : input.action === 'dismiss' ? 'dismissed' : 'opened', route: '/future/recurring' });
    }
    const row = await first<Record<string, unknown>>(env, 'SELECT * FROM life_activity_items WHERE id=? AND couple_id=? AND recipient_id=?', rawId, coupleId, userId);
    if (!row) throw notFound();
    if (input.action === 'accept' || input.action === 'decline') {
      if (row.source_type === 'task_assignment' && row.source_id) {
        const assignment = await first<{ id: string; task_id: string; to_user_id: string; status: string }>(env, 'SELECT id,task_id,to_user_id,status FROM task_assignments WHERE id=?', row.source_id);
        if (assignment && assignment.to_user_id === userId && assignment.status === 'requested') {
          await run(env, 'UPDATE task_assignments SET status=?, responded_at=?, updated_at=? WHERE id=?', input.action === 'accept' ? 'accepted' : 'declined', now, now, assignment.id);
          if (input.action === 'accept') await run(env, 'UPDATE shared_tasks SET assignee_id=?, updated_at=?, version=version+1 WHERE id=?', userId, now, assignment.task_id);
          await publish(env, coupleId, 'task.assignment.responded', userId, { taskId: assignment.task_id });
        }
      }
      if (row.source_type === 'trip_member' && row.source_id) {
        await run(env, 'UPDATE trip_members SET status=?, responded_at=? WHERE trip_id=? AND user_id=?', input.action === 'accept' ? 'accepted' : 'declined', now, row.source_id, userId);
        await publish(env, coupleId, 'travel.plan.updated', userId, { tripId: String(row.source_id) });
      }
      if (row.source_type === 'responsibility_claim' && row.source_id) {
        const claim = await first<{ id: string; responsibility_id: string; user_id: string; offered_by: string | null; status: string }>(env, 'SELECT * FROM responsibility_pool_claims WHERE id=?', row.source_id);
        if (claim && claim.user_id === userId && claim.status === 'offered') {
          await run(env, 'UPDATE responsibility_pool_claims SET status=?, responded_at=? WHERE id=?', input.action === 'accept' ? 'accepted' : 'declined', now, claim.id);
          if (input.action === 'accept') await run(env, 'UPDATE household_responsibilities SET assigned_to=?, updated_at=?, version=version+1 WHERE id=?', userId, now, claim.responsibility_id);
          await publish(env, coupleId, 'household.task.updated', userId, { responsibilityId: claim.responsibility_id });
        }
      }
      await run(env, 'UPDATE life_activity_items SET status=?, responded_at=?, read_at=COALESCE(read_at,?) WHERE id=?', input.action === 'accept' ? 'accepted' : 'declined', now, now, rawId);
    } else if (input.action === 'complete') {
      await run(env, "UPDATE life_activity_items SET status='completed', completed_at=?, read_at=COALESCE(read_at,?) WHERE id=?", now, now, rawId);
    } else if (input.action === 'dismiss') {
      await run(env, "UPDATE life_activity_items SET status='dismissed', dismissed_at=? WHERE id=?", now, rawId);
    } else if (input.action === 'snooze') {
      await run(env, "UPDATE life_activity_items SET status='snoozed', snoozed_until=? WHERE id=?", snoozeUntil, rawId);
    } else if (input.action === 'archive') {
      await run(env, "UPDATE life_activity_items SET status='archived', archived_at=? WHERE id=?", now, rawId);
    } else {
      await run(env, "UPDATE life_activity_items SET status=CASE WHEN status='unread' THEN 'read' ELSE status END, read_at=COALESCE(read_at,?) WHERE id=?", now, rawId);
    }
    await publish(env, coupleId, 'life.inbox.updated', userId, { activityId: rawId });
    const fresh = await first<Record<string, unknown>>(env, 'SELECT * FROM life_activity_items WHERE id=?', rawId);
    return c.json({ id: rawId, action: input.action, status: fresh?.status ?? 'updated', snoozedUntil: input.action === 'snooze' ? snoozeUntil : null, route: fresh?.route ?? null });
  });

  register(app, { method: 'get', path: '/life/notification-digest/preferences', summary: 'Optional daily and weekly notification digest preferences', auth: 'user' }, requireUser, async (c) => {
    return c.json(await ensureDigestPrefs(c.env, c.get('userId')));
  });

  register(app, { method: 'put', path: '/life/notification-digest/preferences', summary: 'Configure optional daily/weekly neutral digests', auth: 'user', body: lifeDigestPreferencesSchema }, requireUser, async (c) => {
    const input = await readBody(c, lifeDigestPreferencesSchema);
    const current = await ensureDigestPrefs(c.env, c.get('userId'));
    const tz = input.timeZone ?? current.timeZone;
    try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { throw new ApiError(400, 'validation_failed', 'Unknown time zone'); }
    await run(c.env, `INSERT INTO notification_digest_preferences (user_id,daily_enabled,daily_time,weekly_enabled,weekly_day,weekly_time,time_zone,categories,include_planning,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET daily_enabled=excluded.daily_enabled, daily_time=excluded.daily_time, weekly_enabled=excluded.weekly_enabled, weekly_day=excluded.weekly_day, weekly_time=excluded.weekly_time, time_zone=excluded.time_zone, categories=excluded.categories, include_planning=excluded.include_planning, updated_at=excluded.updated_at`,
      c.get('userId'), (input.dailyEnabled ?? current.dailyEnabled) ? 1 : 0, input.dailyTime ?? current.dailyTime,
      (input.weeklyEnabled ?? current.weeklyEnabled) ? 1 : 0, input.weeklyDay ?? current.weeklyDay, input.weeklyTime ?? current.weeklyTime,
      tz, JSON.stringify(input.categories ?? current.categories), (input.includePlanning ?? current.includePlanning) ? 1 : 0, Date.now());
    return c.json(await ensureDigestPrefs(c.env, c.get('userId')));
  });

  register(app, { method: 'get', path: '/life/notification-digest/preview', summary: 'Preview a neutral privacy-safe daily or weekly digest summary', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ kind: z.enum(['daily', 'weekly']).default('daily') }), c.req.query());
    const summary = await buildDigestSummary(c.env, c.get('coupleId'), c.get('userId'), c.get('partnerId'), q.kind);
    return c.json({ kind: q.kind, ...summary, notificationPreview: { title: 'NOOR Together', body: summary.bodiesummary, privacySafe: true } });
  });

  register(app, { method: 'get', path: '/life/notification-digest/history', summary: 'Digest delivery history', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT id,kind,local_date,summary,status,created_at FROM notification_digest_runs WHERE user_id=? ORDER BY created_at DESC LIMIT 30', c.get('userId'));
    return c.json({ items: rows.map((r) => ({ id: r.id, kind: r.kind, localDate: r.local_date, summary: parseJson(r.summary as string, {}), status: r.status, createdAt: r.created_at })) });
  });

  /* ---------------------------------------------------------------- Unified search ------ */
  register(app, { method: 'get', path: '/life/search', summary: 'Unified authorized search across calendars, tasks, lists, recipes, projects, goals, travel, inventory, documents, financial metadata, templates and rules', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ q: z.string().trim().max(120).default(''), types: z.string().max(300).optional(), limit: z.coerce.number().int().min(1).max(60).default(40) }), c.req.query());
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId'); const now = Date.now();
    if (q.q.trim().length < 2) return c.json({ query: q.q, items: [], total: 0, notice: 'Type at least two characters. Search runs only on records you are authorized to see.' });
    const typeFilter = q.types ? q.types.split(',').map((s) => s.trim()).filter(Boolean) as SearchResourceType[] : null;
    const hits: SearchHit[] = [];
    const [events, tasks, lists, recipes, projects, goals, trips, inventory, docs, txs, templates, rules] = await Promise.all([
      visibleEventsForUser(env, coupleId, userId, partnerId, now - 180 * 86_400_000, now + 365 * 86_400_000),
      all<Record<string, unknown>>(env, "SELECT id,title,category,due_date,visibility FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND ((visibility='shared' AND scope='shared') OR created_by=? OR assignee_id=?) ORDER BY updated_at DESC LIMIT 300", coupleId, userId, userId),
      all<Record<string, unknown>>(env, "SELECT id,name,kind FROM shopping_lists WHERE couple_id=? AND deleted_at IS NULL AND (kind='shared' OR owner_id=?) ORDER BY updated_at DESC LIMIT 50", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT id,title,cuisine FROM recipes WHERE deleted_at IS NULL AND status='published' AND (visibility='system' OR (visibility='couple' AND couple_id=?) OR owner_id=?) ORDER BY title LIMIT 200", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT id,title,category FROM life_projects WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY updated_at DESC LIMIT 100", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT id,title,horizon FROM shared_goals WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY updated_at DESC LIMIT 100", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT id,title,destination FROM trips WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY updated_at DESC LIMIT 100", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT id,name,category FROM household_inventory WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY updated_at DESC LIMIT 200", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT id,title,category FROM vault_documents WHERE couple_id=? AND deleted_at IS NULL AND status<>'deleted' AND (visibility='shared' OR owner_id=?) ORDER BY updated_at DESC LIMIT 200", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT id,description,kind,category,occurred_on FROM financial_transactions WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) ORDER BY occurred_on DESC LIMIT 300", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT key,title,category FROM planning_templates WHERE status='published' ORDER BY key LIMIT 100"),
      all<Record<string, unknown>>(env, "SELECT id,name,scope FROM automation_rules WHERE couple_id=? AND deleted_at IS NULL AND (scope='shared' OR owner_id=?) ORDER BY updated_at DESC LIMIT 100", coupleId, userId),
    ]);
    const seenEvents = new Set<string>();
    for (const e of events) { if (e.masked || !e.title || seenEvents.has(e.id)) continue; seenEvents.add(e.id); hits.push({ type: 'calendar_event', id: e.id, title: e.title, subtitle: `${e.category ?? 'event'} · ${localDateString(e.startAt, e.visibility === 'shared' ? 'UTC' : 'UTC')}`, route: '/future/calendar', visibility: e.visibility === 'shared' ? 'shared' : 'private' }); }
    for (const t of tasks) hits.push({ type: 'task', id: String(t.id), title: String(t.title), subtitle: String(t.category ?? 'general'), route: '/future/tasks', visibility: t.visibility === 'shared' ? 'shared' : 'private', updatedAt: null });
    for (const l of lists) hits.push({ type: 'shopping_list', id: String(l.id), title: String(l.name), subtitle: String(l.kind), route: '/future/shopping', visibility: l.kind === 'shared' ? 'shared' : 'private' });
    for (const r of recipes) hits.push({ type: 'recipe', id: String(r.id), title: String(r.title), subtitle: r.cuisine ? String(r.cuisine) : null, route: '/future/recipes', visibility: 'shared' });
    for (const p of projects) hits.push({ type: 'project', id: String(p.id), title: String(p.title), subtitle: String(p.category), route: '/future/projects', visibility: 'shared' });
    for (const g of goals) hits.push({ type: 'goal', id: String(g.id), title: String(g.title), subtitle: String(g.horizon), route: '/future/goals', visibility: 'shared' });
    for (const t of trips) hits.push({ type: 'trip', id: String(t.id), title: String(t.title), subtitle: t.destination ? String(t.destination) : null, route: '/future/travel', visibility: 'shared' });
    for (const i of inventory) hits.push({ type: 'inventory', id: String(i.id), title: String(i.name), subtitle: String(i.category), route: '/future/inventory', visibility: 'shared' });
    for (const d of docs) hits.push({ type: 'document', id: String(d.id), title: String(d.title), subtitle: String(d.category).replaceAll('_', ' '), route: '/future/documents', visibility: 'shared' });
    for (const t of txs) hits.push({ type: 'financial_metadata', id: String(t.id), title: String(t.description), subtitle: `${String(t.kind)} · ${String(t.category).replaceAll('_', ' ')} · ${String(t.occurred_on)}`, route: '/future/finances', visibility: 'shared' });
    for (const tpl of templates) hits.push({ type: 'planning_template', id: String(tpl.key), title: String(tpl.title), subtitle: String(tpl.category).replaceAll('_', ' '), route: '/future/templates', visibility: 'shared' });
    for (const r of rules) hits.push({ type: 'automation_rule', id: String(r.id), title: String(r.name), subtitle: String(r.scope), route: '/future/automation', visibility: r.scope === 'shared' ? 'shared' : 'private' });
    const ranked = rankSearchResults(hits, q.q, { types: typeFilter ?? undefined, limit: q.limit });
    await run(env, 'INSERT INTO life_search_history (id,couple_id,user_id,query,types,created_at) VALUES (?,?,?,?,?,?)', uid(), coupleId, userId, q.q.trim().slice(0, 120), JSON.stringify(typeFilter ?? []), now);
    await run(env, 'DELETE FROM life_search_history WHERE user_id=? AND id NOT IN (SELECT id FROM life_search_history WHERE user_id=? ORDER BY created_at DESC LIMIT 10)', userId, userId);
    return c.json({
      query: q.q, items: ranked, total: ranked.length, appliedTypes: typeFilter,
      privacy: 'Search runs only against records you are authorized to see in your couple space. Private spouse records are never indexed into results and queries are never sent to external AI services.',
      resultTypes: ['calendar_event', 'task', 'shopping_list', 'recipe', 'project', 'goal', 'trip', 'inventory', 'document', 'financial_metadata', 'planning_template', 'automation_rule'],
    });
  });

  register(app, { method: 'get', path: '/life/search/recent', summary: 'Your recent searches (bounded to 10, private to you)', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ query: string; types: string; created_at: number }>(c.env, 'SELECT query,types,created_at FROM life_search_history WHERE user_id=? ORDER BY created_at DESC LIMIT 10', c.get('userId'));
    return c.json({ items: rows.map((r) => ({ query: r.query, types: parseJson<string[]>(r.types, []), createdAt: r.created_at })) });
  });

  register(app, { method: 'delete', path: '/life/search/recent', summary: 'Clear your recent search history', auth: 'user' }, requireUser, async (c) => {
    await run(c.env, 'DELETE FROM life_search_history WHERE user_id=?', c.get('userId'));
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Recommendations ------ */
  register(app, { method: 'get', path: '/life/recommendations', summary: 'Deterministic personalized recommendations with explanations and feedback controls', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const prefs = await loadRecommendationPrefs(env, userId);
    const now = Date.now(); const { date: today, timeZone } = await todayFor(env, userId, now);
    const day = dayRangeUtc(today, timeZone); const weekEnd = dayRangeUtc(addDaysIso(today, 7), timeZone);
    const [events, tasks, mealCount, shoppingCount, budgets, savings, projects, trips, celebrations, routines, inbox, userPrefs] = await Promise.all([
      visibleEventsForUser(env, coupleId, userId, partnerId, now, weekEnd.to),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND status NOT IN ('done','cancelled') AND ((visibility='shared' AND scope='shared') OR created_by=? OR assignee_id=?)", coupleId, userId, userId),
      first<{ n: number }>(env, 'SELECT COUNT(*) AS n FROM meal_plan_entries WHERE couple_id=? AND visibility=\'shared\' AND day>=? AND day<=?', coupleId, today, addDaysIso(today, 6)),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM shopping_list_items i JOIN shopping_lists l ON l.id=i.list_id WHERE i.couple_id=? AND l.kind='shared' AND l.deleted_at IS NULL AND i.checked=0 AND i.deleted_at IS NULL", coupleId),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM budgets WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared'", coupleId),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM savings_goals WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status='active'", coupleId),
      all<{ title: string }>(env, "SELECT title FROM life_projects WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND visibility='shared' ORDER BY updated_at DESC LIMIT 3", coupleId),
      first<{ title: string }>(env, "SELECT title FROM trips WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status<>'cancelled' AND start_date>=? ORDER BY start_date LIMIT 1", coupleId, today),
      all<{ title: string; type: string; event_date: string }>(env, "SELECT title,type,event_date FROM celebrations WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND surprise=0 AND event_date IS NOT NULL AND event_date>=? AND event_date<=? ORDER BY event_date LIMIT 3", coupleId, today, addDaysIso(today, 14)),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM household_responsibilities WHERE couple_id=? AND deleted_at IS NULL AND status='active'", coupleId),
      inboxDerivedAndStored(env, coupleId, userId, partnerId, now),
      first<{ season: string }>(env, 'SELECT season FROM user_preferences WHERE user_id=?', userId),
    ]);
    const celebrationSoon = celebrations.find((cel) => cel.type === 'anniversary')
      ? `An anniversary is coming up in ${Math.max(0, Math.round((Date.parse(`${celebrations[0]!.event_date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000))} days.`
      : celebrations.length ? 'A shared celebration is coming up soon.' : null;
    const season = userPrefs?.season === 'ramadan' ? 'ramadan' as const : userPrefs?.season === 'eid' ? 'eid' as const : null;
    const result = generateRecommendations({
      now, preferences: prefs, limit: 8,
      signals: {
        upcomingEventCount: events.filter((e) => !e.masked && e.visibility === 'shared').length,
        activeProjectTitles: projects.map((p) => p.title),
        pendingTaskCount: tasks?.n ?? 0,
        mealPlanEmpty: (mealCount?.n ?? 0) === 0,
        shoppingListActive: (shoppingCount?.n ?? 0) > 0,
        hasSharedBudget: (budgets?.n ?? 0) > 0,
        hasSavingsGoals: (savings?.n ?? 0) > 0,
        birthdayOrAnniversarySoon: celebrationSoon,
        upcomingTripTitle: trips?.title ?? null,
        householdRoutinesCount: routines?.n ?? 0,
        activeSeason: season,
        pendingInboxCount: inbox.items.filter((i) => i.category === 'attention').length,
      },
    });
    void day;
    return c.json(result);
  });

  register(app, { method: 'get', path: '/life/recommendations/preferences', summary: 'Your recommendation preference controls', auth: 'user' }, requireUser, async (c) => {
    return c.json(await loadRecommendationPrefs(c.env, c.get('userId')));
  });

  register(app, { method: 'put', path: '/life/recommendations/preferences', summary: 'Set explicit priority categories, hide more or fewer suggestions, disable categories or reset', auth: 'user', body: lifeRecommendationPreferencesSchema }, requireUser, async (c) => {
    const input = await readBody(c, lifeRecommendationPreferencesSchema);
    const current = await loadRecommendationPrefs(c.env, c.get('userId'));
    const next: RecommendationPreference = {
      disabledCategories: (input.disabledCategories ?? current.disabledCategories) as RecommendationPreference['disabledCategories'],
      lessCategories: (input.lessCategories ?? current.lessCategories) as RecommendationPreference['lessCategories'],
      hiddenKeys: current.hiddenKeys, moreKeys: current.moreKeys,
      explicitPriorities: input.explicitPriorities ?? current.explicitPriorities,
      seasonalEnabled: input.seasonalEnabled ?? current.seasonalEnabled,
    };
    await saveRecommendationPrefs(c.env, c.get('userId'), next);
    return c.json(next);
  });

  register(app, { method: 'post', path: '/life/recommendations/feedback', summary: 'Show more like this, fewer, hide, disable category or reset recommendations', auth: 'couple', body: lifeRecommendationFeedbackSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeRecommendationFeedbackSchema);
    const current = await loadRecommendationPrefs(c.env, c.get('userId'));
    const targetType = input.targetType ?? (input.signal === 'disable_category' ? 'category' : 'item');
    const next = applyRecommendationFeedback(current, { targetType, targetId: input.targetId, signal: input.signal });
    await saveRecommendationPrefs(c.env, c.get('userId'), next);
    if (input.signal === 'hide' || input.signal === 'disable_category') {
      await run(c.env, 'INSERT INTO recommendation_dismissals (id,user_id,couple_id,recommendation_key,category,reason,dismissed_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id,recommendation_key) DO UPDATE SET dismissed_at=excluded.dismissed_at, reason=excluded.reason',
        uid(), c.get('userId'), c.get('coupleId'), input.targetId, targetType === 'category' ? input.targetId : null, input.signal, Date.now());
    }
    return c.json({ preferences: next, applied: input.signal });
  });

  register(app, { method: 'post', path: '/life/recommendations/reset', summary: 'Reset all recommendation preferences', auth: 'user', body: z.object({}).optional() }, requireUser, async (c) => {
    const next = { ...defaultRecommendationPreference, updatedAt: Date.now() };
    await saveRecommendationPrefs(c.env, c.get('userId'), next);
    await run(c.env, 'DELETE FROM recommendation_dismissals WHERE user_id=?', c.get('userId'));
    return c.json(next);
  });

  /* ---------------------------------------------------------------- Resource relationships ------ */
  register(app, { method: 'get', path: '/life/relationships', summary: 'Authorized cross-module relationships for a resource. Unauthorized linked titles are omitted.', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ sourceType: z.string().trim().min(1).max(40), sourceId: z.string().trim().min(1).max(100), relationshipType: z.string().max(40).optional() }), c.req.query());
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const source = await authorizeResource(env, coupleId, userId, partnerId, q.sourceType as LinkType, q.sourceId);
    if (!source.authorized) throw notFound();
    const rows = await all<Record<string, unknown>>(env, "SELECT * FROM resource_relationships WHERE couple_id=? AND deleted_at IS NULL AND ((source_type=? AND source_id=?) OR (target_type=? AND target_id=?))" + (q.relationshipType ? ' AND relationship_type=?' : '') + ' ORDER BY created_at DESC LIMIT 100',
      ...(q.relationshipType ? [coupleId, q.sourceType, q.sourceId, q.sourceType, q.sourceId, q.relationshipType] : [coupleId, q.sourceType, q.sourceId, q.sourceType, q.sourceId]));
    const links = []; let restrictedCount = 0;
    for (const row of rows) {
      const outgoing = row.source_type === q.sourceType && row.source_id === q.sourceId;
      const otherType = String(outgoing ? row.target_type : row.source_type);
      const otherId = String(outgoing ? row.target_id : row.source_id);
      const other = await authorizeResource(env, coupleId, userId, partnerId, otherType as LinkType, otherId);
      if (!other.authorized) { restrictedCount++; continue; }
      links.push({ id: row.id, direction: outgoing ? 'outgoing' : 'incoming', relationshipType: row.relationship_type, resourceType: otherType, resourceId: otherId, title: other.title, route: other.route, visibility: other.visibility });
    }
    return c.json({ source: { resourceType: q.sourceType, resourceId: q.sourceId, title: source.title, route: source.route }, links, restrictedCount, privacy: 'Each linked resource is authorized separately. Unauthorized titles are never revealed through relationship metadata.' });
  });

  register(app, { method: 'post', path: '/life/relationships', summary: 'Create an authorized link between two resources you can both access', auth: 'couple', body: lifeResourceRelationshipSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeResourceRelationshipSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const sourceType = mapRelationshipType(input.sourceType); const targetType = mapRelationshipType(input.targetType);
    const [source, target] = await Promise.all([
      authorizeResource(env, coupleId, userId, partnerId, sourceType, input.sourceId),
      authorizeResource(env, coupleId, userId, partnerId, targetType, input.targetId),
    ]);
    if (!source.authorized || !target.authorized) throw new ApiError(404, 'not_found', 'One of these resources is not available to you');
    if (input.sourceType === input.targetType && input.sourceId === input.targetId) throw new ApiError(400, 'validation_failed', 'A resource cannot be linked to itself');
    const existing = await first<{ id: string }>(env, 'SELECT id FROM resource_relationships WHERE couple_id=? AND source_type=? AND source_id=? AND target_type=? AND target_id=? AND relationship_type=? AND deleted_at IS NULL', coupleId, input.sourceType, input.sourceId, input.targetType, input.targetId, input.relationshipType ?? 'related');
    if (existing) return c.json({ id: existing.id, duplicate: true, source: { type: input.sourceType, id: input.sourceId, title: source.title }, target: { type: input.targetType, id: input.targetId, title: target.title } });
    const id = uid();
    await run(env, 'INSERT INTO resource_relationships (id,couple_id,source_type,source_id,target_type,target_id,relationship_type,owner_id,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      id, coupleId, input.sourceType, input.sourceId, input.targetType, input.targetId, input.relationshipType ?? 'related', userId, userId, Date.now());
    return c.json({ id, source: { type: input.sourceType, id: input.sourceId, title: source.title }, target: { type: input.targetType, id: input.targetId, title: target.title }, relationshipType: input.relationshipType ?? 'related' }, 201);
  });

  register(app, { method: 'delete', path: '/life/relationships/:id', summary: 'Remove a link without deleting either resource', auth: 'couple', body: z.object({}).optional() }, requireUser, requireCouple(), async (c) => {
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM resource_relationships WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    const source = await authorizeResource(c.env, c.get('coupleId'), c.get('userId'), c.get('partnerId'), mapRelationshipType(String(row.source_type)), String(row.source_id));
    const target = await authorizeResource(c.env, c.get('coupleId'), c.get('userId'), c.get('partnerId'), mapRelationshipType(String(row.target_type)), String(row.target_id));
    if (!source.authorized && !target.authorized) throw notFound();
    await run(c.env, 'UPDATE resource_relationships SET deleted_at=? WHERE id=?', Date.now(), row.id);
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Weekly Review 2.0 & Annual Planning ------ */
  register(app, { method: 'get', path: '/life/weekly-review/preferences', summary: 'Your custom Weekly Review section order and included sections', auth: 'user' }, requireUser, async (c) => {
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM review_preferences WHERE user_id=?', c.get('userId'));
    return c.json({ sectionOrder: parseJson<WeeklyReviewSectionKey[]>(row?.section_order as string, []), includedSections: parseJson<WeeklyReviewSectionKey[]>(row?.included_sections as string, []), includeReflection: row ? Boolean(row.include_reflection) : true });
  });

  register(app, { method: 'put', path: '/life/weekly-review/preferences', summary: 'Customize Weekly Review section order and visibility', auth: 'user', body: lifeWeeklyReviewPreferencesSchema }, requireUser, async (c) => {
    const input = await readBody(c, lifeWeeklyReviewPreferencesSchema);
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM review_preferences WHERE user_id=?', c.get('userId'));
    const order = input.sectionOrder ?? parseJson<WeeklyReviewSectionKey[]>(row?.section_order as string, []);
    const included = input.includedSections ?? parseJson<WeeklyReviewSectionKey[]>(row?.included_sections as string, []);
    await run(c.env, `INSERT INTO review_preferences (user_id,section_order,included_sections,include_reflection,updated_at) VALUES (?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET section_order=excluded.section_order, included_sections=excluded.included_sections, include_reflection=excluded.include_reflection, updated_at=excluded.updated_at`,
      c.get('userId'), JSON.stringify(order), JSON.stringify(included), (input.includeReflection ?? (row ? Boolean(row.include_reflection) : true)) ? 1 : 0, Date.now());
    return c.json({ sectionOrder: order, includedSections: included, includeReflection: input.includeReflection ?? (row ? Boolean(row.include_reflection) : true) });
  });

  register(app, { method: 'get', path: '/life/weekly-review/preview', summary: 'Guided Weekly Life Review 2.0 flow with authorized shared counts and customizable sections', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }), c.req.query());
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const { date: today } = await todayFor(env, userId);
    const week = weekRangeFor(q.weekStart ?? today);
    const prefs = await first<Record<string, unknown>>(env, 'SELECT * FROM review_preferences WHERE user_id=?', userId);
    const dayStart = dayRangeUtc(week.start, 'UTC'); const dayEnd = dayRangeUtc(addDaysIso(week.end, 1), 'UTC');
    const [events, responsibilities, meals, list, budgets, bills, projects, goals, dates] = await Promise.all([
      visibleEventsForUser(env, coupleId, userId, partnerId, dayStart.from, dayEnd.to),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM household_responsibilities WHERE couple_id=? AND deleted_at IS NULL AND status='active'", coupleId),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM meal_plan_entries WHERE couple_id=? AND visibility='shared' AND day>=? AND day<=?", coupleId, week.start, week.end),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM shopping_list_items i JOIN shopping_lists l ON l.id=i.list_id WHERE i.couple_id=? AND l.kind='shared' AND l.deleted_at IS NULL AND i.checked=0 AND i.deleted_at IS NULL", coupleId),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM budgets WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND period_start<=? AND period_end>=?", coupleId, week.end, week.start),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM recurring_expenses WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status='active' AND next_due_date>=? AND next_due_date<=?", coupleId, today, addDaysIso(today, 14)),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM life_projects WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status='active'", coupleId),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM shared_goals WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status='active'", coupleId),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM couple_date_ideas WHERE couple_id=? AND status IN ('accepted','planned','suggested')", coupleId),
    ]);
    const sharedEvents = events.filter((e) => !e.masked && e.visibility === 'shared');
    const flow = buildWeeklyReviewFlow({
      periodStart: week.start, periodEnd: week.end,
      sectionOrder: parseJson<WeeklyReviewSectionKey[]>(prefs?.section_order as string, []).filter((s) => weeklyReviewFlowSections.includes(s)),
      includedSections: parseJson<WeeklyReviewSectionKey[]>(prefs?.included_sections as string, []).filter((s) => weeklyReviewFlowSections.includes(s)),
      counts: { events: sharedEvents.length, household: responsibilities?.n ?? 0, meals: meals?.n ?? 0, shopping: list?.n ?? 0, budget: budgets?.n ?? 0, bills: bills?.n ?? 0, projects: projects?.n ?? 0, goals: goals?.n ?? 0, dates: dates?.n ?? 0, reflection: 1 },
      reflectionPrompt: prefs && !prefs.include_reflection ? null : undefined,
    });
    return c.json({
      ...flow, weekStart: week.start, weekEnd: week.end,
      data: {
        events: sharedEvents.slice(0, 20).map((e) => ({ id: e.id, title: e.title, startAt: e.occurrenceStart ?? e.startAt, allDay: e.allDay, category: e.category })),
        countsOnly: { household: responsibilities?.n ?? 0, meals: meals?.n ?? 0, shopping: list?.n ?? 0, sharedBudgets: budgets?.n ?? 0, upcomingSharedBills: bills?.n ?? 0, activeSharedProjects: projects?.n ?? 0, sharedGoals: goals?.n ?? 0, datePlans: dates?.n ?? 0 },
      },
      privacy: 'Built only from explicitly shared events, counts and shared plans. Private calendars, private finances, private goals and surprise plans are excluded. Nothing is assigned or changed automatically.',
      notice: 'Confirm your own priorities for next week. This preview never modifies tasks, budgets or appointments.',
    });
  });

  register(app, { method: 'get', path: '/life/annual-planning/options', summary: 'Authorized records you can explicitly choose to include in an Annual Life Planning book', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ year: z.coerce.number().int().min(2000).max(2200).optional() }), c.req.query());
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const year = q.year ?? Number((await todayFor(env, userId)).date.slice(0, 4));
    const [memories, goals, milestones, roadmap, trips, projects, boards, savings, occasions] = await Promise.all([
      all<Record<string, unknown>>(env, "SELECT id,title,happened_on FROM memories WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND visibility='shared' AND happened_on>=? AND happened_on<=? ORDER BY happened_on DESC LIMIT 30", coupleId, `${year}-01-01`, `${year}-12-31`),
      all<Record<string, unknown>>(env, "SELECT id,title,horizon,progress,target_date FROM shared_goals WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status='active' ORDER BY updated_at DESC LIMIT 20", coupleId),
      all<Record<string, unknown>>(env, "SELECT m.id,m.title,m.due_date,g.title AS goal_title FROM goal_milestones m JOIN shared_goals g ON g.id=m.goal_id WHERE g.couple_id=? AND g.visibility='shared' AND m.done_at IS NULL AND m.due_date IS NOT NULL AND m.due_date>=? ORDER BY m.due_date LIMIT 20", coupleId, `${year}-01-01`),
      all<Record<string, unknown>>(env, "SELECT id,title,horizon,target_on,status FROM life_roadmap_entries WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' ORDER BY position LIMIT 20", coupleId),
      all<Record<string, unknown>>(env, "SELECT id,title,destination,start_date,end_date FROM trips WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status<>'cancelled' ORDER BY COALESCE(start_date,'9999-12-31') LIMIT 15", coupleId),
      all<Record<string, unknown>>(env, "SELECT id,title,category,status,target_date FROM life_projects WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status<>'archived' ORDER BY updated_at DESC LIMIT 15", coupleId),
      all<Record<string, unknown>>(env, "SELECT id,title FROM dream_boards WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' ORDER BY updated_at DESC LIMIT 10", coupleId),
      all<Record<string, unknown>>(env, "SELECT id,name,target_date,saved_minor,target_minor,currency FROM savings_goals WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status='active' ORDER BY updated_at DESC LIMIT 20", coupleId),
      all<Record<string, unknown>>(env, "SELECT id,title,occasion_type,occasion_date,yearly FROM family_occasions WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' ORDER BY occasion_date LIMIT 20", coupleId),
    ]);
    return c.json({
      year,
      options: {
        memories: memories.map((r) => ({ id: r.id, title: r.title, date: r.happened_on })),
        goals: goals.map((r) => ({ id: r.id, title: r.title, horizon: r.horizon, progress: r.progress, targetDate: r.target_date })),
        milestones: milestones.map((r) => ({ id: r.id, title: r.title, dueDate: r.due_date, goalTitle: r.goal_title })),
        roadmap: roadmap.map((r) => ({ id: r.id, title: r.title, horizon: r.horizon, targetOn: r.target_on, status: r.status })),
        majorExpenses: savings.map((r) => ({ id: r.id, title: r.name, targetDate: r.target_date, progressBasisPoints: Number(r.target_minor) > 0 ? Math.round((Number(r.saved_minor) * 10_000) / Number(r.target_minor)) : 0, source: 'shared_savings_goal' })),
        travel: trips.map((r) => ({ id: r.id, title: r.title, destination: r.destination, startDate: r.start_date, endDate: r.end_date })),
        home: occasions.map((r) => ({ id: r.id, title: r.title, occasionType: r.occasion_type, date: r.occasion_date, yearly: Boolean(r.yearly) })),
        projects: projects.map((r) => ({ id: r.id, title: r.title, category: r.category, status: r.status, targetDate: r.target_date })),
        dreamBoard: boards.map((r) => ({ id: r.id, title: r.title })),
      },
      privacy: 'Only shared records are offered here. Private finances, private memories and private celebrations are never automatically offered or included.',
    });
  });

  register(app, { method: 'post', path: '/life/annual-planning/book', summary: 'Build an editorial Annual Life Planning book from records you explicitly selected', auth: 'couple', body: lifeAnnualPlanningSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeAnnualPlanningSchema);
    const selected: Partial<Record<'memories' | 'goals' | 'milestones' | 'roadmap' | 'majorExpenses' | 'travel' | 'home' | 'projects' | 'dreamBoard', Array<Record<string, unknown>>>> = {};
    // Sanitise selected items to bounded primitive metadata so no unexpected data is echoed or exported.
    const allowedKeys = ['id', 'title', 'date', 'happenedOn', 'horizon', 'progress', 'targetDate', 'dueDate', 'goalTitle', 'targetOn', 'status', 'destination', 'startDate', 'endDate', 'occasionType', 'category', 'source'];
    for (const [key, items] of Object.entries(input.selected ?? {})) {
      selected[key as keyof typeof selected] = (items ?? []).slice(0, 40).map((item) => {
        const clean: Record<string, unknown> = {};
        for (const k of allowedKeys) { const v = item[k]; if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null) clean[k] = typeof v === 'string' ? v.slice(0, 200) : v; }
        return clean;
      });
    }
    const book = buildAnnualPlanningBook({ year: input.year, title: input.title, selected, include: input.include });
    return c.json({ book, selectedCounts: Object.fromEntries(Object.entries(selected).map(([k, v]) => [k, v?.length ?? 0])), exportJsonAvailable: true, creativeStudioHint: 'Use Creative Studio Print Studio to lay out this selected summary as a printable planning book.' });
  });

  /* ---------------------------------------------------------------- Together Time planning sessions ------ */
  register(app, { method: 'get', path: '/life/plan-together/types', summary: 'Guided Together Time planning session types and steps', auth: 'couple' }, requireUser, requireCouple(), async (c) => c.json({ items: PLANNING_SESSION_TYPES, notice: 'Planning sessions reuse existing Together Time invitations and realtime sync. No private records are shared automatically.' }));

  register(app, { method: 'get', path: '/life/plan-together/sessions', summary: 'Your Together Time planning sessions', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, "SELECT s.id,s.kind,s.title,s.status,s.current_step,s.version,s.started_by,s.partner_id,s.started_at,s.accepted_at,s.completed_at,s.updated_at,p.session_type,p.summary FROM together_sessions s JOIN planning_session_states p ON p.session_id=s.id WHERE s.couple_id=? ORDER BY s.updated_at DESC LIMIT 40", c.get('coupleId'));
    return c.json({ items: rows.map(planningSessionDto) });
  });

  register(app, { method: 'post', path: '/life/plan-together/sessions', summary: 'Invite your spouse to a guided shared planning session (reuses Together Time realtime channel)', auth: 'couple', body: lifePlanningSessionCreateSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, lifePlanningSessionCreateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId')!;
    const def = PLANNING_SESSION_TYPES.find((t) => t.key === input.sessionType);
    if (!def) throw new ApiError(400, 'validation_failed', 'Unknown planning session type');
    const id = uid(); const now = Date.now();
    const title = input.title?.trim() || def.title;
    const steps = def.steps.map((s) => ({ ...s, done: false }));
    await run(env, `INSERT INTO together_sessions (id,couple_id,kind,title,steps,current_step,status,started_by,partner_id,version,started_at,updated_at)
      VALUES (?,?,'planning',?,?,0,'invited',?,?,0,?,?)`, id, coupleId, title.slice(0, 180), JSON.stringify(steps), userId, partnerId, now, now);
    await run(env, `INSERT INTO planning_session_states (session_id,couple_id,session_type,guide_steps,current_step,skipped_steps,shared_state,version,created_at,updated_at)
      VALUES (?,?,?,?,0,'[]',?,1,?,?)`, id, coupleId, input.sessionType, JSON.stringify(steps), JSON.stringify({ topic: input.topic ?? null, notes: {} }), now, now);
    await addActivity(env, { coupleId, recipientId: partnerId, actorId: userId, kind: 'planning_session_invitation', title: `Together Time planning invitation: ${def.title}`, route: '/future/plan-together', sourceType: 'planning_session', sourceId: id, notifyCategory: 'life_review', publishType: 'planning.session.updated' });
    await publish(env, coupleId, 'planning.session.updated', userId, { sessionId: id, status: 'invited' });
    const detail = await planningSessionDetail(env, id, coupleId, userId);
    return c.json(detail, 201);
  });

  register(app, { method: 'get', path: '/life/plan-together/sessions/:id', summary: 'Shared planning session state snapshot for reconnection', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    return c.json(await planningSessionDetail(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId')));
  });

  register(app, { method: 'post', path: '/life/plan-together/sessions/:id/respond', summary: 'Accept or decline a Together Time planning invitation', auth: 'couple', body: lifePlanningSessionActionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifePlanningSessionActionSchema);
    if (!input.response) throw new ApiError(400, 'validation_failed', 'Provide accepted or declined');
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const session = await first<Record<string, unknown>>(env, 'SELECT * FROM together_sessions WHERE id=? AND couple_id=?', id, c.get('coupleId'));
    if (!session) throw notFound();
    if (session.partner_id !== userId && session.started_by !== userId) throw notFound();
    if (session.status !== 'invited') throw new ApiError(409, 'invalid_state', 'This invitation is no longer pending');
    const now = Date.now();
    const status = input.response === 'accepted' ? 'active' : 'declined';
    await run(env, 'UPDATE together_sessions SET status=?, accepted_at=CASE WHEN ?=\'active\' THEN ? ELSE accepted_at END, version=version+1, updated_at=? WHERE id=?', status, status, now, now, id);
    await addActivity(env, { coupleId: c.get('coupleId'), recipientId: session.started_by as string | null, actorId: userId, kind: 'planning_session_response', title: `Planning session ${input.response}`, route: '/future/plan-together', sourceType: 'planning_session', sourceId: id, publishType: 'planning.session.updated' });
    await publish(env, c.get('coupleId'), 'planning.session.updated', userId, { sessionId: id, status });
    return c.json(await planningSessionDetail(env, id, c.get('coupleId'), userId));
  });

  register(app, { method: 'post', path: '/life/plan-together/sessions/:id/step', summary: 'Advance, skip, pause, resume or update shared planning session state with optimistic versioning', auth: 'couple', body: lifePlanningSessionActionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifePlanningSessionActionSchema);
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const session = await first<Record<string, unknown>>(env, 'SELECT * FROM together_sessions WHERE id=? AND couple_id=?', id, c.get('coupleId'));
    const state = await first<Record<string, unknown>>(env, 'SELECT * FROM planning_session_states WHERE session_id=? AND couple_id=?', id, c.get('coupleId'));
    if (!session || !state) throw notFound();
    if (session.status !== 'active') throw new ApiError(409, 'session_not_active', 'The session needs to be active before editing');
    if (input.baseVersion !== undefined && input.baseVersion !== state.version) throw new ApiError(409, 'version_conflict', 'The shared session changed on another device. Reconnect to refresh the snapshot.');
    const steps = parseJson<Array<Record<string, unknown>>>(state.guide_steps as string, []);
    const skipped = parseJson<number[]>(state.skipped_steps as string, []);
    let current = Number(state.current_step ?? 0);
    let pausedAt = state.paused_at as number | null;
    let completedAt = state.completed_at as number | null;
    let summary = state.summary as string | null;
    let sharedState = parseJson<Record<string, unknown>>(state.shared_state as string, {});
    const now = Date.now();
    const action = input.action ?? 'update';
    if (action === 'next' || action === 'skip') {
      if (action === 'skip' && !skipped.includes(current)) skipped.push(current);
      current = Math.min(steps.length - 1, current + 1);
    } else if (action === 'previous') current = Math.max(0, current - 1);
    else if (action === 'pause') pausedAt = now;
    else if (action === 'resume') pausedAt = null;
    else if (action === 'update') {
      if (input.sharedState) {
        const serialized = JSON.stringify(input.sharedState);
        if (serialized.length > 12_000) throw new ApiError(413, 'payload_too_large', 'Shared planning notes are limited to a short summary');
        sharedState = { ...sharedState, ...input.sharedState };
      }
    } else if (action === 'complete') {
      completedAt = now; pausedAt = null;
      summary = input.summary ?? (typeof sharedState.summary === 'string' ? sharedState.summary : null);
      await run(env, "UPDATE together_sessions SET status='completed', completed_at=?, ended_at=?, current_step=?, updated_at=?, version=version+1 WHERE id=?", now, now, current, now, id);
    }
    if (action !== 'complete') await run(env, 'UPDATE together_sessions SET current_step=?, updated_at=?, version=version+1 WHERE id=?', current, now, id);
    await run(env, 'UPDATE planning_session_states SET current_step=?, skipped_steps=?, shared_state=?, summary=?, paused_at=?, completed_at=?, updated_at=?, version=version+1 WHERE session_id=?',
      current, JSON.stringify(skipped), JSON.stringify(sharedState), summary, pausedAt, completedAt, now, id);
    await publish(env, c.get('coupleId'), 'planning.session.updated', userId, { sessionId: id, action });
    void steps;
    return c.json(await planningSessionDetail(env, id, c.get('coupleId'), userId));
  });

  register(app, { method: 'post', path: '/life/plan-together/sessions/:id/reconnect', summary: 'Fetch the current planning session snapshot and version for reconnection', auth: 'couple', body: z.object({}).optional() }, requireUser, requireCouple(), async (c) => {
    const detail = await planningSessionDetail(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json({ reconnected: true, snapshot: detail, serverVersion: detail.version });
  });

  /* ---------------------------------------------------------------- Planning Room 2.0 ------ */
  register(app, { method: 'get', path: '/life/planning-room', summary: 'Life Planning Room 2.0: customizable original scene, interactive objects, optional daily effects and privacy-safe displays', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const prefs = await ensureRoomPrefs(env, coupleId, userId);
    const { date: today } = await todayFor(env, userId);
    const objectLayout = parseJson<Record<string, unknown>>(prefs.object_layout as string, {});
    const enabledEffects = parseJson<string[]>(prefs.enabled_effects as string, []);
    const enabledSet = new Set(enabledEffects);
    const effectKeys = new Set<string>(planningRoomV2DailyEffects.map((e) => e.key));
    const [sharedSavings, sharedCelebrations, sharedTrips, sharedShopping, sharedMeals, sharedProjects] = await Promise.all([
      all<{ id: string; name: string | null; target_minor: number; saved_minor: number }>(env, "SELECT id,name,target_minor,saved_minor FROM savings_goals WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status='active'", coupleId),
      all<{ id: string; type: string; event_date: string | null }>(env, "SELECT id,type,event_date FROM celebrations WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND surprise=0 AND event_date IS NOT NULL AND event_date>=? AND event_date<=?", coupleId, today, addDaysIso(today, 14)),
      all<{ id: string }>(env, "SELECT id FROM trips WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status='confirmed_by_user' AND start_date IS NOT NULL AND start_date>=? AND start_date<=?", coupleId, today, addDaysIso(today, 14)),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM shopping_list_items i JOIN shopping_lists l ON l.id=i.list_id WHERE i.couple_id=? AND l.kind='shared' AND l.deleted_at IS NULL AND i.checked=0 AND i.deleted_at IS NULL", coupleId),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM meal_plan_entries WHERE couple_id=? AND visibility='shared' AND day=? AND status<>'skipped'", coupleId, today),
      first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM life_projects WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status='active'", coupleId),
    ]);
    const seasonRow = await first<{ season: string }>(env, 'SELECT season FROM user_preferences WHERE user_id=?', userId);
    const availableEffects = [
      { key: 'celebration_decor', title: 'Celebration decoration', active: sharedCelebrations.length > 0, description: 'A shared celebration is coming up within 14 days.' },
      { key: 'travel_suitcase', title: 'Travel suitcase', active: sharedTrips.length > 0, description: 'A confirmed shared trip is coming up within 14 days.' },
      { key: 'shopping_basket', title: 'Grocery basket', active: (sharedShopping?.n ?? 0) > 0, description: 'A shared shopping list has unchecked items.' },
      { key: 'meal_prep_scene', title: 'Meal preparation scene', active: (sharedMeals?.n ?? 0) > 0, description: 'A shared meal is planned today.' },
      { key: 'planning_notebook', title: 'Planning notebook', active: (sharedProjects?.n ?? 0) > 0, description: 'A shared project is active.' },
      { key: 'seasonal_decor', title: 'Seasonal decoration', active: seasonRow?.season === 'ramadan' || seasonRow?.season === 'eid', description: 'Matches the seasonal theme you chose in preferences.' },
    ].filter((e) => effectKeys.has(e.key)).map((e) => ({ ...e, enabled: enabledSet.has(e.key), shown: enabledSet.has(e.key) && e.active }));
    let selectedSavings = null;
    const selectedGoalId = typeof objectLayout.selectedSavingsGoalId === 'string' ? objectLayout.selectedSavingsGoalId : null;
    if (selectedGoalId) {
      const goal = sharedSavings.find((g) => g.id === selectedGoalId);
      if (goal) selectedSavings = { goalId: goal.id, name: goal.name ?? 'Shared savings goal', progressBasisPoints: Number(goal.target_minor) > 0 ? Math.round((Number(goal.saved_minor) * 10_000) / Number(goal.target_minor)) : 0, note: 'Shared goal progress only. No private balances are displayed.' };
    }
    const noticeboard: Array<{ id: string; title: string }> = [];
    const reminderIds = Array.isArray(objectLayout.noticeboardReminderIds) ? objectLayout.noticeboardReminderIds.map(String).slice(0, 5) : [];
    for (const reminderId of reminderIds) {
      const rem = await first<{ id: string; title: string; owner_id: string }>(env, 'SELECT id,title,owner_id FROM life_reminders WHERE id=? AND couple_id=? AND status=\'active\'', reminderId, coupleId);
      if (rem && rem.owner_id === userId) noticeboard.push({ id: rem.id, title: rem.title });
    }
    return c.json({
      objects: planningRoomV2Objects,
      preferences: { lighting: prefs.lighting, theme: prefs.theme, objectLayout, enabledEffects },
      displays: { noticeboard, selectedSavingsGoal: selectedSavings },
      dailyEffects: availableEffects,
      privacy: 'The shared scene never displays private financial amounts, private appointments, document contents or surprise plans. Noticeboard reminders are visible only to their owner.',
      note: 'All essential modules remain directly accessible from the dashboard without visiting the room.',
    });
  });

  register(app, { method: 'put', path: '/life/planning-room', summary: 'Customize lighting, theme, object layout, optional daily effects and privacy-safe displays', auth: 'couple', body: lifePlanningRoomSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifePlanningRoomSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const current = await ensureRoomPrefs(env, coupleId, userId);
    const objectLayout = input.objectLayout ?? parseJson<Record<string, unknown>>(current.object_layout as string, {});
    if (typeof objectLayout.selectedSavingsGoalId === 'string' && objectLayout.selectedSavingsGoalId) {
      const goal = await first<{ id: string }>(env, "SELECT id FROM savings_goals WHERE id=? AND couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status='active'", objectLayout.selectedSavingsGoalId, coupleId);
      if (!goal) throw new ApiError(400, 'validation_failed', 'Only an active shared savings goal can be shown in the shared room');
    }
    if (Array.isArray(objectLayout.noticeboardReminderIds)) {
      for (const id of objectLayout.noticeboardReminderIds.slice(0, 5)) {
        const rem = await first<{ id: string }>(env, 'SELECT id FROM life_reminders WHERE id=? AND couple_id=? AND owner_id=?', String(id), coupleId, userId);
        if (!rem) throw new ApiError(400, 'validation_failed', 'Noticeboard can only show your own reminders');
      }
    }
    const allowedEffects = new Set<string>(planningRoomV2DailyEffects.map((e) => e.key));
    const effects = (input.enabledEffects ?? parseJson<string[]>(current.enabled_effects as string, [])).filter((e) => allowedEffects.has(e));
    await run(env, `INSERT INTO planning_room_preferences (id,couple_id,user_id,lighting,theme,object_layout,daily_effects,enabled_effects,updated_at) VALUES (?,?,?,?,?,?,?,?,?)
      ON CONFLICT(couple_id,user_id) DO UPDATE SET lighting=excluded.lighting, theme=excluded.theme, object_layout=excluded.object_layout, daily_effects=excluded.daily_effects, enabled_effects=excluded.enabled_effects, updated_at=excluded.updated_at`,
      uid(), coupleId, userId, input.lighting ?? current.lighting, input.theme ?? current.theme, JSON.stringify(objectLayout), JSON.stringify({}), JSON.stringify(effects), Date.now());
    await publish(env, coupleId, 'planner.updated', userId, { roomUpdated: true });
    return c.json({ lighting: input.lighting ?? current.lighting, theme: input.theme ?? current.theme, objectLayout, enabledEffects: effects });
  });

  /* ---------------------------------------------------------------- Family Command Center ------ */
  register(app, { method: 'get', path: '/life/command-center', summary: 'Personalized Family Command Center prioritizing Today together, upcoming events, reminders, needs, meals, bills, projects, goals, celebrations, suggestions and weekly planning', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const now = Date.now(); const { date: today, timeZone } = await todayFor(env, userId, now);
    const prefs = await first<{ hidden_sections: string; section_order: string; compact_mode: number }>(env, 'SELECT hidden_sections,section_order,compact_mode FROM life_dashboard_preferences WHERE user_id=?', userId);
    const hidden = new Set(parseJson<string[]>(prefs?.hidden_sections, []));
    const order = parseJson<string[]>(prefs?.section_order, []);
    const day = dayRangeUtc(today, timeZone); const week = dayRangeUtc(addDaysIso(today, 7), timeZone);
    const hour = utcHour(now, timeZone);
    const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    const [events, weekEvents, reminders, meals, tasks, priorities, projectRows, goals, celebrations, bills, responsibilities, list, inbox] = await Promise.all([
      visibleEventsForUser(env, coupleId, userId, partnerId, day.from, day.to),
      visibleEventsForUser(env, coupleId, userId, partnerId, now, week.to),
      all<{ id: string; title: string; due_at: number; category: string }>(env, "SELECT id,title,COALESCE(next_trigger_at,due_at) AS due_at,category FROM life_reminders WHERE owner_id=? AND couple_id=? AND status='active' AND COALESCE(next_trigger_at,due_at)>=? ORDER BY COALESCE(next_trigger_at,due_at) LIMIT 6", userId, coupleId, now - 12 * 3600_000),
      all<Record<string, unknown>>(env, "SELECT id,meal,title,recipe_id,servings,visibility,created_by FROM meal_plan_entries WHERE couple_id=? AND day=? AND (visibility='shared' OR created_by=?) ORDER BY CASE meal WHEN 'breakfast' THEN 0 WHEN 'suhoor' THEN 1 WHEN 'lunch' THEN 2 WHEN 'dinner' THEN 3 ELSE 4 END LIMIT 5", coupleId, today, userId),
      all<Record<string, unknown>>(env, "SELECT id,title,status,priority,due_date,assignee_id,scope,visibility FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND status NOT IN ('done','cancelled') AND ((scope='shared' AND visibility='shared') OR assignee_id=?) ORDER BY CASE priority WHEN 'high' THEN 0 WHEN 'normal' THEN 1 ELSE 2 END, COALESCE(due_date,'9999-12-31') LIMIT 20", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT id,title,status,due_date,priority FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND status NOT IN ('done','cancelled') AND scope='shared' AND visibility='shared' AND (priority='high' OR due_date<=?) ORDER BY COALESCE(due_date,'9999-12-31') LIMIT 6", coupleId, addDaysIso(today, 3)),
      all<Record<string, unknown>>(env, "SELECT id,title,category,status,target_date FROM life_projects WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND (visibility='shared' OR owner_id=?) ORDER BY updated_at DESC LIMIT 5", coupleId, userId),
      all<Record<string, unknown>>(env, "SELECT id,title,progress,target_date,horizon FROM shared_goals WHERE couple_id=? AND deleted_at IS NULL AND visibility='shared' AND status='active' ORDER BY sort_order, updated_at DESC LIMIT 5", coupleId),
      all<Record<string, unknown>>(env, "SELECT id,title,type,event_date,owner_id,surprise,visibility FROM celebrations WHERE couple_id=? AND deleted_at IS NULL AND ((surprise=1 AND owner_id=?) OR (visibility='shared' AND surprise=0)) AND event_date IS NOT NULL AND event_date>=? AND event_date<=? ORDER BY event_date LIMIT 5", coupleId, userId, today, addDaysIso(today, 45)),
      all<Record<string, unknown>>(env, "SELECT id,title,amount_minor,currency,next_due_date,category FROM recurring_expenses WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND visibility='shared' AND next_due_date>=? AND next_due_date<=? ORDER BY next_due_date LIMIT 5", coupleId, today, addDaysIso(today, 14)),
      all<Record<string, unknown>>(env, "SELECT id,title,cadence,next_due_date,assigned_to FROM household_responsibilities WHERE couple_id=? AND deleted_at IS NULL AND status='active' ORDER BY COALESCE(next_due_date,'9999-12-31') LIMIT 6", coupleId),
      ensureDefaultShoppingList(env, coupleId, timeZone),
      inboxDerivedAndStored(env, coupleId, userId, partnerId, now),
    ]);
    const prefsRec = await loadRecommendationPrefs(env, userId);
    const season = (await first<{ season: string }>(env, 'SELECT season FROM user_preferences WHERE user_id=?', userId))?.season;
    const recs = generateRecommendations({ now, preferences: prefsRec, limit: 4, signals: {
      upcomingEventCount: weekEvents.filter((e) => !e.masked && e.visibility === 'shared').length,
      activeProjectTitles: projectRows.slice(0, 2).map((p) => String(p.title)),
      pendingTaskCount: tasks.length, mealPlanEmpty: meals.length === 0, shoppingListActive: true,
      hasSavingsGoals: false, hasSharedBudget: bills.length > 0, birthdayOrAnniversarySoon: celebrations.length ? 'A celebration is coming up.' : null,
      householdRoutinesCount: responsibilities.length, activeSeason: season === 'ramadan' ? 'ramadan' : season === 'eid' ? 'eid' : null,
      pendingInboxCount: inbox.items.filter((i) => i.category === 'attention').length,
    } });
    const shopping = await first<{ n: number }>(env, 'SELECT COUNT(*) AS n FROM shopping_list_items WHERE list_id=? AND couple_id=? AND checked=0 AND deleted_at IS NULL', list.id, coupleId);
    const shoppingItems = await all<{ id: string; name: string; quantity: number | null; unit: string | null; category: string }>(env, 'SELECT id,name,quantity,unit,category FROM shopping_list_items WHERE list_id=? AND couple_id=? AND checked=0 AND deleted_at IS NULL ORDER BY category, position LIMIT 6', list.id, coupleId);
    const pantryLow = await all<Record<string, unknown>>(env, "SELECT id,title FROM (SELECT id,name AS title FROM pantry_items WHERE couple_id=? AND deleted_at IS NULL AND minimum_quantity IS NOT NULL AND quantity IS NOT NULL AND quantity<=minimum_quantity LIMIT 5)", coupleId);
    const visibleMeal = meals.find((m) => m.visibility === 'shared' || m.created_by === userId) ?? null;
    const weekRange = weekRangeFor(today);
    const sections = [
      { key: 'todayTogether', title: 'Today together', priority: hour < 12 ? 100 : 70, count: events.filter((e) => !e.masked).length + tasks.filter((t) => t.due_date === today).length, data: { date: today, greeting, events: events.map((e) => ({ id: e.id, title: e.masked ? 'Busy' : e.title, masked: e.masked, startAt: e.occurrenceStart ?? e.startAt, endAt: e.occurrenceEnd ?? e.endAt, allDay: e.allDay, category: e.masked ? null : e.category, visibility: e.masked ? 'busy' : e.visibility })), tasksDueToday: tasks.filter((t) => t.due_date === today).map((t) => ({ id: t.id, title: t.title, priority: t.priority, status: t.status })) } },
      { key: 'upcomingEvents', title: 'Upcoming events', priority: 82, count: weekEvents.filter((e) => !e.masked).length, data: { items: weekEvents.filter((e) => !e.masked && (e.occurrenceStart ?? e.startAt) > now).slice(0, 6).map((e) => ({ id: e.id, title: e.title, startAt: e.occurrenceStart ?? e.startAt, allDay: e.allDay, category: e.category, visibility: e.visibility })) } },
      { key: 'importantReminders', title: 'Important reminders', priority: 80, count: reminders.length, data: { items: reminders.map((r) => ({ id: r.id, title: r.title, dueAt: r.due_at, category: r.category })) } },
      { key: 'sharedPriorities', title: 'Shared priorities', priority: hour < 12 ? 92 : 60, count: priorities.length, data: { items: priorities.map((t) => ({ id: t.id, title: t.title, dueDate: t.due_date, priority: t.priority, status: t.status })) } },
      { key: 'householdNeeds', title: 'Household needs', priority: 66, count: responsibilities.length + pantryLow.length, data: { responsibilities: responsibilities.map((r) => ({ id: r.id, title: r.title, cadence: r.cadence, nextDueDate: r.next_due_date, assignedTo: r.assigned_to })), lowPantry: pantryLow.map((p) => ({ id: p.id, title: p.title })) } },
      { key: 'todaysMeals', title: "Today's meals", priority: hour >= 15 ? 86 : 64, count: visibleMeal ? 1 : 0, data: { meal: visibleMeal ? { id: visibleMeal.id, meal: visibleMeal.meal, title: visibleMeal.title, recipeId: visibleMeal.recipe_id, servings: visibleMeal.servings } : null } },
      { key: 'shoppingRequirements', title: 'Shopping requirements', priority: 62, count: shopping?.n ?? 0, data: { listId: list.id, listName: list.name, remainingCount: shopping?.n ?? 0, items: shoppingItems } },
      { key: 'upcomingBills', title: 'Upcoming shared bills', priority: 74, count: bills.length, data: { items: bills.map((b) => ({ id: b.id, title: b.title, amountMinor: b.amount_minor, currency: b.currency, dueDate: b.next_due_date, category: b.category })) } },
      { key: 'activeProjects', title: 'Active projects', priority: 58, count: projectRows.length, data: { items: projectRows.map((p) => ({ id: p.id, title: p.title, category: p.category, status: p.status, targetDate: p.target_date })) } },
      { key: 'sharedGoals', title: 'Shared goals', priority: 56, count: goals.length, data: { items: goals.map((g) => ({ id: g.id, title: g.title, progress: g.progress, targetDate: g.target_date, horizon: g.horizon })) } },
      { key: 'upcomingCelebrations', title: 'Upcoming celebrations', priority: 78, count: celebrations.length, data: { items: celebrations.map((q) => ({ id: q.id, title: q.title, type: q.type, eventDate: q.event_date, surprise: Boolean(q.surprise), daysUntil: Math.max(0, Math.round((Date.parse(`${String(q.event_date)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)) })) } },
      { key: 'suggestedActions', title: 'Suggested actions', priority: 54, count: recs.items.length, data: { items: recs.items.map((r) => ({ key: r.key, category: r.category, title: r.title, body: r.body, route: r.route, whyShown: r.whyShown })) } },
      { key: 'weeklyPlanning', title: 'Weekly planning', priority: hour >= 17 ? 90 : 50, count: 1, data: { weekStart: weekRange.start, weekEnd: weekRange.end, reviewAvailable: true, route: '/future/weekly-review' } },
    ].filter((s) => !hidden.has(s.key)).map((s, index) => ({ ...s, defaultOrder: index })).sort((a, b) => {
      const ai = order.indexOf(a.key); const bi = order.indexOf(b.key);
      if (ai >= 0 || bi >= 0) return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
      return b.priority - a.priority;
    }).map((s, index) => ({ ...s, order: index }));
    return c.json({
      greeting, localDate: today, timeZone, compact: Boolean(prefs?.compact_mode), sections,
      quickCapture: { enabled: true, examples: ['Add milk and eggs to groceries', 'Remind me to pay electricity on Friday', 'Add dinner together on Saturday at 7 PM', 'Record 150 AED for groceries', 'Create a task to service the car next month'], route: '/future/quick-capture' },
      inbox: { unread: inbox.items.filter((i) => i.category === 'attention' || i.status === 'unread').length, attention: inbox.counts.attention ?? 0, route: '/future/inbox' },
      weeklyPlanning: { weekStart: weekRange.start, weekEnd: weekRange.end, reviewAvailable: true },
      quickShortcuts: [
        { key: 'planner', title: 'Daily Planner', route: '/future/planner' }, { key: 'briefing', title: 'Morning Briefing', route: '/future/morning-briefing' },
        { key: 'automation', title: 'Automation', route: '/future/automation' }, { key: 'projects', title: 'Projects', route: '/future/projects' },
        { key: 'finances', title: 'Financial Dashboard', route: '/future/financial-dashboard' }, { key: 'templates', title: 'Templates', route: '/future/templates' },
      ],
      privacy: 'Sections are built from authorized shared records and your own private records. Your spouse’s private calendar events, private financial records and surprise plans are never included.',
      customization: { hiddenSections: [...hidden], sectionOrder: order },
    });
  });
}

function utcHour(ms: number, tz: string): number {
  try { return Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(new Date(ms))); } catch { return new Date(ms).getUTCHours(); }
}

function mapRelationshipType(type: string): LinkableResourceType {
  if (type === 'expense') return 'expense';
  if (type === 'inventory_item') return 'inventory_item';
  return type as LinkableResourceType;
}

function planningSessionDto(r: Record<string, unknown>) {
  return {
    id: r.id, kind: r.kind, sessionType: r.session_type, title: r.title, status: r.status, currentStep: r.current_step,
    version: r.version, startedBy: r.started_by, partnerId: r.partner_id, summary: r.summary, startedAt: r.started_at,
    acceptedAt: r.accepted_at, completedAt: r.completed_at, updatedAt: r.updated_at,
  };
}

async function planningSessionDetail(env: Env, id: string, coupleId: string, userId: string) {
  const row = await first<Record<string, unknown>>(env, 'SELECT s.*, p.session_type AS state_type,p.guide_steps,p.current_step AS state_step,p.skipped_steps,p.shared_state,p.paused_at,p.completed_at AS state_completed_at,p.summary AS state_summary,p.version AS state_version FROM together_sessions s JOIN planning_session_states p ON p.session_id=s.id WHERE s.id=? AND s.couple_id=?', id, coupleId);
  if (!row) throw notFound();
  const members = await all<{ user_id: string }>(env, "SELECT user_id FROM couple_members WHERE couple_id=? AND status='active'", coupleId);
  if (!members.some((m) => m.user_id === userId)) throw notFound();
  const steps = parseJson<Array<Record<string, unknown>>>(row.guide_steps as string, []);
  const skipped = parseJson<number[]>(row.skipped_steps as string, []);
  return {
    id: row.id, kind: row.kind, sessionType: row.state_type, title: row.title, status: row.status,
    currentStep: Number(row.state_step ?? row.current_step ?? 0), steps: steps.map((s, index) => ({ ...s, index, skipped: skipped.includes(index), done: index < Number(row.state_step ?? 0) || skipped.includes(index) })),
    skippedSteps: skipped, sharedState: parseJson<Record<string, unknown>>(row.shared_state as string, {}), summary: row.state_summary ?? null,
    pausedAt: row.paused_at ?? null, startedBy: row.started_by, partnerId: row.partner_id, startedAt: row.started_at, acceptedAt: row.accepted_at,
    completedAt: row.state_completed_at ?? row.completed_at ?? null, version: Number(row.state_version ?? 1), updatedAt: row.updated_at,
    realtime: 'Uses the existing couple realtime channel (planning.session.updated). Reconnect fetches this snapshot with its version.',
    privacy: 'Only content entered in this shared session is stored. Private financial, calendar and religious records are never read into the session automatically.',
  };
}

async function loadRecommendationPrefs(env: Env, userId: string): Promise<RecommendationPreference> {
  const row = await first<Record<string, unknown>>(env, 'SELECT * FROM recommendation_preferences WHERE user_id=?', userId);
  if (!row) return { ...defaultRecommendationPreference };
  return {
    disabledCategories: parseJson(row.disabled_categories as string, []), lessCategories: parseJson(row.less_categories as string, []),
    hiddenKeys: parseJson(row.hidden_keys as string, []), moreKeys: parseJson(row.more_keys as string, []),
    explicitPriorities: parseJson(row.explicit_priorities as string, []), seasonalEnabled: Boolean(row.seasonal_enabled), updatedAt: Number(row.updated_at ?? 0),
  };
}

async function saveRecommendationPrefs(env: Env, userId: string, prefs: RecommendationPreference): Promise<void> {
  await run(env, `INSERT INTO recommendation_preferences (user_id,disabled_categories,less_categories,hidden_keys,more_keys,explicit_priorities,seasonal_enabled,updated_at) VALUES (?,?,?,?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET disabled_categories=excluded.disabled_categories, less_categories=excluded.less_categories, hidden_keys=excluded.hidden_keys, more_keys=excluded.more_keys, explicit_priorities=excluded.explicit_priorities, seasonal_enabled=excluded.seasonal_enabled, updated_at=excluded.updated_at`,
    userId, JSON.stringify(prefs.disabledCategories), JSON.stringify(prefs.lessCategories), JSON.stringify(prefs.hiddenKeys),
    JSON.stringify(prefs.moreKeys), JSON.stringify(prefs.explicitPriorities), prefs.seasonalEnabled ? 1 : 0, Date.now());
}

async function ensureDigestPrefs(env: Env, userId: string) {
  let row = await first<Record<string, unknown>>(env, 'SELECT * FROM notification_digest_preferences WHERE user_id=?', userId);
  if (!row) {
    const tz = await timeZoneOf(env, userId);
    await run(env, 'INSERT OR IGNORE INTO notification_digest_preferences (user_id,time_zone,updated_at) VALUES (?,?,?)', userId, tz, Date.now());
    row = await first<Record<string, unknown>>(env, 'SELECT * FROM notification_digest_preferences WHERE user_id=?', userId);
  }
  return {
    dailyEnabled: Boolean(row?.daily_enabled), dailyTime: String(row?.daily_time ?? '08:00'), weeklyEnabled: Boolean(row?.weekly_enabled),
    weeklyDay: Number(row?.weekly_day ?? 0), weeklyTime: String(row?.weekly_time ?? '10:00'), timeZone: String(row?.time_zone ?? 'UTC'),
    categories: parseJson<string[]>(row?.categories as string, ['calendar', 'task', 'household', 'meal', 'shopping', 'family', 'review']),
    includePlanning: row?.include_planning === undefined ? true : Boolean(row.include_planning), updatedAt: Number(row?.updated_at ?? 0),
  };
}

async function buildDigestSummary(env: Env, coupleId: string, userId: string, partnerId: string | null, kind: 'daily' | 'weekly') {
  const { date: today, timeZone } = await todayFor(env, userId);
  const now = Date.now();
  const to = kind === 'daily' ? today : addDaysIso(today, 7);
  const range = dayRangeUtc(to, timeZone);
  const start = kind === 'daily' ? dayRangeUtc(today, timeZone).from : dayRangeUtc(today, timeZone).from;
  const [events, tasks, meals, list, reminders] = await Promise.all([
    visibleEventsForUser(env, coupleId, userId, partnerId, start, range.to),
    first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND status NOT IN ('done','cancelled') AND ((scope='shared' AND visibility='shared') OR assignee_id=?)", coupleId, userId),
    first<{ n: number }>(env, 'SELECT COUNT(*) AS n FROM meal_plan_entries WHERE couple_id=? AND visibility=\'shared\' AND day>=? AND day<=?', coupleId, kind === 'daily' ? today : today, addDaysIso(today, kind === 'daily' ? 0 : 6)),
    first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM shopping_list_items i JOIN shopping_lists l ON l.id=i.list_id WHERE i.couple_id=? AND l.kind='shared' AND l.deleted_at IS NULL AND i.checked=0 AND i.deleted_at IS NULL", coupleId),
    first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM life_reminders WHERE owner_id=? AND couple_id=? AND status='active' AND COALESCE(next_trigger_at,due_at)>=? AND COALESCE(next_trigger_at,due_at)<=?", userId, coupleId, now, range.to),
  ]);
  const sharedUpcomingEvents = events.filter((e) => !e.masked && e.visibility === 'shared').length;
  const counts = { upcomingSharedEvents: sharedUpcomingEvents, openSharedTasks: tasks?.n ?? 0, plannedSharedMeals: meals?.n ?? 0, shoppingItemsRemaining: list?.n ?? 0, activeReminders: reminders?.n ?? 0 };
  const parts = [`${counts.upcomingSharedEvents} shared event${counts.upcomingSharedEvents === 1 ? '' : 's'}`, `${counts.openSharedTasks} open task${counts.openSharedTasks === 1 ? '' : 's'}`, `${counts.plannedSharedMeals} planned meal${counts.plannedSharedMeals === 1 ? '' : 's'}`, `${counts.shoppingItemsRemaining} shopping item${counts.shoppingItemsRemaining === 1 ? '' : 's'}`];
  return { localDate: today, counts, summaryText: `Your ${kind} digest: ${parts.join(', ')}. Open NOOR Together when you are ready.`, bodiesummary: `${kind === 'daily' ? 'Daily' : 'Weekly'} summary ready`, privacySafe: true as const };
}

async function ensureRoomPrefs(env: Env, coupleId: string, userId: string) {
  let row = await first<Record<string, unknown>>(env, 'SELECT * FROM planning_room_preferences WHERE couple_id=? AND user_id=?', coupleId, userId);
  if (!row) {
    await run(env, 'INSERT OR IGNORE INTO planning_room_preferences (id,couple_id,user_id,lighting,theme,object_layout,daily_effects,enabled_effects,updated_at) VALUES (?,?,?,?,?,?,?,?,?)', uid(), coupleId, userId, 'warm', 'ivory', '{}', '{}', '["celebration_decor","shopping_basket"]', Date.now());
    row = await first<Record<string, unknown>>(env, 'SELECT * FROM planning_room_preferences WHERE couple_id=? AND user_id=?', coupleId, userId);
  }
  return row!;
}

void planningRoomV2Objects; void automationTemplateByKey; void celebrationTemplates; void projectTemplates; void domainEventCatalog; void ensureFinancePrefs; void buildTemplateApplication;
