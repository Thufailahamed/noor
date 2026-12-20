/** Phase 8.1 — Life Automation Studio, Household Autopilot and voluntary responsibility coordination. */
import {
  AUTOMATION_LIMITS, automationActions, automationPermissionByKey, automationPermissions, automationTemplateByKey,
  automationTemplateCategories, automationTemplates, automationTriggerByKey, automationTriggers, conditionFieldsByEvent, conditionOperators,
  defaultExecutionPolicy, describeAutomationRule, domainEventCatalog, evaluateAutomationRule,
  instantiateAutomationTemplate, simulateAutomationRule, validateAutomationRule,
  addDaysIso, localDateString, type AutomationPermission, type AutomationRuleDefinition, type ExecutionPolicy,
} from '@noor-together/life';
import {
  automationOperationSchema, automationProcessSchema, automationRuleCreateSchema, automationRuleUpdateSchema,
  automationSimulateSchema, autopilotCreateSchema, autopilotUpdateSchema, responsibilityAvailabilitySchema,
  responsibilityOfferSchema, responsibilityPoolRespondSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import {
  approveRulePermissions, cancelAutomationExecution, confirmAutomationExecution, processEventOutbox, replaceRuleChildren,
  ruleFromRow, runAutopilotConfig, sampleEventForRule, syncRulePermissions, undoAutomationExecution,
  type AutopilotRow, type RuleRow,
} from '../lib/intelligent-life';
import { addActivity, parseJson, timeZoneOf } from '../lib/life';
import { register } from '../lib/router';

function ruleDto(row: RuleRow, permissions?: Array<Record<string, unknown>>) {
  const rule = ruleFromRow(row);
  const validation = validateAutomationRule(rule);
  return {
    id: row.id, ownerId: row.owner_id, scope: rule.scope, name: rule.name, description: rule.description,
    trigger: rule.trigger, conditions: rule.conditions, actions: rule.actions, executionPolicy: rule.executionPolicy,
    timeZone: rule.timeZone, enabled: rule.enabled, confirmationRequired: rule.confirmationRequired,
    templateKey: rule.templateKey, version: rule.version, createdAt: rule.createdAt, updatedAt: rule.updatedAt,
    requiredPermissions: validation.requiredPermissions, validationErrors: validation.errors, warnings: validation.warnings,
    humanReadable: describeAutomationRule(rule),
    permissions: permissions?.map((p) => ({ key: p.permission_key, status: p.status, grantedBy: p.granted_by, approvedBy: p.approved_by, approvedAt: p.approved_at, revokedAt: p.revoked_at, label: automationPermissionByKey[String(p.permission_key)]?.label ?? p.permission_key })),
    requiresSpouseApproval: rule.scope === 'shared' && validation.requiredPermissions.some((p) => ['write:shared_tasks', 'write:calendar_draft', 'write:project', 'write:financial_draft'].includes(p)),
  };
}

async function loadRuleRow(env: Env, id: string, coupleId: string): Promise<RuleRow> {
  const row = await first<RuleRow>(env, 'SELECT * FROM automation_rules WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
  if (!row) throw notFound();
  return row;
}

async function permissionsFor(env: Env, ruleId: string) {
  return all<Record<string, unknown>>(env, 'SELECT permission_key,status,granted_by,approved_by,approved_at,revoked_at FROM automation_permissions WHERE rule_id=? ORDER BY permission_key', ruleId);
}

async function snapshotRule(env: Env, ruleId: string, version: number, definition: AutomationRuleDefinition, userId: string | null, note: string) {
  await run(env, 'INSERT OR IGNORE INTO automation_rule_versions (id,rule_id,version,definition,change_note,created_by,created_at) VALUES (?,?,?,?,?,?,?)',
    uid(), ruleId, version, JSON.stringify(definition), note, userId, Date.now());
}

function buildRuleFromInput(input: z.infer<typeof automationRuleCreateSchema>, ownerId: string, timeZone: string, existing?: AutomationRuleDefinition): AutomationRuleDefinition {
  const now = Date.now();
  const policyInput = input.executionPolicy ?? {};
  const policy: ExecutionPolicy = {
    ...defaultExecutionPolicy, ...(existing?.executionPolicy ?? {}),
    ...Object.fromEntries(Object.entries(policyInput).filter(([, v]) => v !== undefined)),
  } as ExecutionPolicy;
  return {
    id: existing?.id ?? uid(), ownerId, scope: input.scope ?? existing?.scope ?? 'personal', name: input.name,
    description: input.description ?? null, trigger: { type: input.trigger.type, config: input.trigger.config ?? {} },
    conditions: input.conditions === undefined ? null : input.conditions as AutomationRuleDefinition['conditions'],
    actions: input.actions.map((a) => ({ type: a.type, config: a.config ?? {}, requiresConfirmation: a.requiresConfirmation })),
    executionPolicy: policy, timeZone: input.timeZone ?? timeZone, enabled: input.enabled ?? existing?.enabled ?? false,
    confirmationRequired: false, version: existing?.version ?? 1, templateKey: input.templateKey ?? existing?.templateKey ?? null,
    createdAt: existing?.createdAt ?? now, updatedAt: now,
  } as AutomationRuleDefinition;
}

function nextAutopilotDate(cadence: string, weekday: number | null, today: string): string {
  if (cadence === 'daily') return today;
  if (cadence === 'weekly' || cadence === 'biweekly') {
    const [y, m, d] = today.split('-').map(Number) as [number, number, number];
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const delta = ((weekday ?? dow) - dow + 7) % 7;
    return addDaysIso(today, cadence === 'biweekly' && delta === 0 ? 14 : delta);
  }
  if (cadence === 'monthly' || cadence === 'seasonal') {
    const [y, m, d] = today.split('-').map(Number) as [number, number, number];
    const nm = m === 12 ? 1 : m + 1; const ny = m === 12 ? y + 1 : y;
    const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    return `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
  }
  return addDaysIso(today, 7);
}

function autopilotDto(row: AutopilotRow) {
  return {
    id: row.id, templateKey: row.template_key, title: row.title, description: row.description, area: row.area,
    cadence: row.cadence, weekday: row.weekday, timeOfDay: row.time_of_day, items: parseJson(row.items, []),
    rotationEnabled: Boolean(row.rotation_enabled), rotationUsers: parseJson<string[]>(row.rotation_users, []),
    rotationIndex: row.rotation_index, status: row.status, pausedUntil: row.paused_until, seasonal: row.seasonal,
    automationTemplateKeys: parseJson<string[]>(row.automation_template_keys, []), nextRunDate: row.next_run_date,
    lastRunDate: row.last_run_date, version: row.version, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

export function lifeAutomationRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Registry & templates ------ */
  register(app, { method: 'get', path: '/life/automation/taxonomy', summary: 'Supported automation triggers, safe actions, condition fields, permissions and limits', auth: 'user' }, requireUser, async (c) => {
    return c.json({
      triggers: automationTriggers, actions: automationActions, conditionFields: conditionFieldsByEvent, conditionOperators,
      permissions: automationPermissions, limits: AUTOMATION_LIMITS, eventCatalog: domainEventCatalog,
      templateCategories: automationTemplateCategories, defaultPolicy: defaultExecutionPolicy,
      notice: 'Automation runs deterministic WHEN / IF / THEN rules. Arbitrary code, payments, purchases, bookings and external messages are never supported. Sensitive shared actions require your spouse’s approval.',
    });
  });

  register(app, { method: 'get', path: '/life/automation/templates', summary: 'Original automation template library with categories and counts', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ category: z.string().max(60).optional(), q: z.string().max(100).optional() }), c.req.query());
    const where = ["status='published'"]; const args: unknown[] = [];
    if (q.category) { where.push('category=?'); args.push(q.category); }
    if (q.q) { where.push('(title LIKE ? OR description LIKE ?)'); args.push(`%${q.q}%`, `%${q.q}%`); }
    const rows = await all<Record<string, unknown>>(c.env, `SELECT * FROM automation_templates WHERE ${where.join(' AND ')} ORDER BY category, key LIMIT 200`, ...args);
    const counts: Record<string, number> = {};
    for (const r of rows) counts[String(r.category)] = (counts[String(r.category)] ?? 0) + 1;
    return c.json({
      items: rows.map((r) => ({
        key: r.key, category: r.category, title: r.title, description: r.description, scopeSuggestion: r.scope_suggestion,
        trigger: { type: r.trigger_type, config: parseJson(r.trigger_config as string, {}) },
        conditions: parseJson(r.conditions as string | null, null), actions: parseJson(r.actions as string, []),
        executionPolicy: parseJson(r.execution_policy as string, {}), artKey: r.art_key, version: r.version,
        provenance: r.provenance, license: r.license,
      })),
      counts, total: rows.length, categories: automationTemplateCategories,
    });
  });

  register(app, { method: 'get', path: '/life/automation/templates/:key', summary: 'One automation template with a human-readable description', auth: 'user' }, requireUser, async (c) => {
    const r = await first<Record<string, unknown>>(c.env, "SELECT * FROM automation_templates WHERE key=? AND status='published'", c.req.param('key')!);
    if (!r) throw notFound();
    const trigger = { type: String(r.trigger_type), config: parseJson(r.trigger_config as string, {}) };
    const conditions = parseJson<AutomationRuleDefinition['conditions']>(r.conditions as string | null, null);
    const actions = parseJson<AutomationRuleDefinition['actions']>(r.actions as string, []);
    const policy = { ...defaultExecutionPolicy, ...parseJson<Partial<ExecutionPolicy>>(r.execution_policy as string, {}) };
    return c.json({
      key: r.key, category: r.category, title: r.title, description: r.description, scopeSuggestion: r.scope_suggestion,
      trigger, conditions, actions, executionPolicy: policy, artKey: r.art_key, version: r.version,
      humanReadable: describeAutomationRule({ trigger, conditions, actions, scope: r.scope_suggestion === 'shared' ? 'shared' : 'personal', timeZone: 'UTC' }),
      provenance: r.provenance, license: r.license,
    });
  });

  register(app, { method: 'post', path: '/life/automation/templates/:key/install', summary: 'Install a template as a paused draft rule that you review before enabling', auth: 'couple', body: z.object({ scope: z.enum(['personal', 'shared']).optional(), timeZone: z.string().max(64).optional(), enabled: z.boolean().optional() }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ scope: z.enum(['personal', 'shared']).optional(), timeZone: z.string().max(64).optional(), enabled: z.boolean().optional() }));
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const tplRow = await first<Record<string, unknown>>(env, "SELECT * FROM automation_templates WHERE key=? AND status='published'", c.req.param('key')!);
    if (!tplRow) throw notFound();
    const tz = input.timeZone ?? await timeZoneOf(env, userId);
    const template = automationTemplateByKey[String(tplRow.key)];
    if (!template) throw new ApiError(400, 'validation_failed', 'This template is not supported by this build');
    const id = uid(); const now = Date.now();
    const rule = instantiateAutomationTemplate(template, { id, ownerId: userId, timeZone: tz, scope: input.scope });
    rule.enabled = Boolean(input.enabled); rule.createdAt = now; rule.updatedAt = now;
    const validation = validateAutomationRule(rule);
    if (!validation.valid) throw new ApiError(400, 'validation_failed', validation.errors.join('; '));
    rule.confirmationRequired = validation.requiresConfirmation;
    await run(env, `INSERT INTO automation_rules (id,couple_id,owner_id,scope,name,description,trigger_type,trigger_config,conditions,actions,execution_policy,time_zone,enabled,confirmation_required,template_key,version,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      rule.id, coupleId, userId, rule.scope, rule.name, rule.description ?? null, rule.trigger.type, JSON.stringify(rule.trigger.config),
      rule.conditions ? JSON.stringify(rule.conditions) : null, JSON.stringify(rule.actions), JSON.stringify(rule.executionPolicy), rule.timeZone,
      rule.enabled ? 1 : 0, rule.confirmationRequired ? 1 : 0, rule.templateKey ?? null, 1, userId, now, now);
    await snapshotRule(env, rule.id, 1, rule, userId, 'Created from template');
    await replaceRuleChildren(env, rule, now);
    const perm = await syncRulePermissions(env, rule, { now });
    await publish(env, coupleId, 'automation.rule.created', userId, { ruleId: rule.id });
    const fresh = await loadRuleRow(env, rule.id, coupleId);
    return c.json({ ...ruleDto(fresh, await permissionsFor(env, rule.id)), pendingApprovals: perm.pending }, 201);
  });

  /* ---------------------------------------------------------------- Rules CRUD ------ */
  register(app, { method: 'get', path: '/life/automation/rules', summary: 'Your personal rules and shared household rules with permission state', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ scope: z.enum(['personal', 'shared']).optional(), enabled: z.coerce.number().int().min(0).max(1).optional(), limit: z.coerce.number().int().min(1).max(100).default(50) }), c.req.query());
    const where = ['couple_id=?', 'deleted_at IS NULL', "(scope='shared' OR owner_id=?)"]; const args: unknown[] = [c.get('coupleId'), c.get('userId')];
    if (q.scope) { where.push('scope=?'); args.push(q.scope); }
    if (q.enabled !== undefined) { where.push('enabled=?'); args.push(q.enabled); }
    const rows = await all<RuleRow>(c.env, `SELECT * FROM automation_rules WHERE ${where.join(' AND ')} ORDER BY updated_at DESC LIMIT ?`, ...args, q.limit);
    const items = [];
    for (const row of rows) items.push(ruleDto(row, await permissionsFor(c.env, row.id)));
    return c.json({ items, total: items.length });
  });

  register(app, { method: 'post', path: '/life/automation/rules', summary: 'Create an automation rule with validation, bounded complexity, version snapshot and permission grants', auth: 'couple', body: automationRuleCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, automationRuleCreateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const tz = input.timeZone ?? await timeZoneOf(env, userId);
    const rule = buildRuleFromInput(input, userId, tz);
    const validation = validateAutomationRule(rule);
    if (!validation.valid) throw new ApiError(400, 'validation_failed', validation.errors.join('; '), validation.errors.map((message) => ({ path: 'rule', message })));
    rule.confirmationRequired = validation.requiresConfirmation;
    const now = Date.now(); rule.createdAt = now; rule.updatedAt = now;
    await run(env, `INSERT INTO automation_rules (id,couple_id,owner_id,scope,name,description,trigger_type,trigger_config,conditions,actions,execution_policy,time_zone,enabled,confirmation_required,template_key,version,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      rule.id, coupleId, userId, rule.scope, rule.name, rule.description ?? null, rule.trigger.type, JSON.stringify(rule.trigger.config),
      rule.conditions ? JSON.stringify(rule.conditions) : null, JSON.stringify(rule.actions), JSON.stringify(rule.executionPolicy),
      rule.timeZone, rule.enabled ? 1 : 0, rule.confirmationRequired ? 1 : 0, rule.templateKey ?? null, 1, userId, now, now);
    await snapshotRule(env, rule.id, 1, rule, userId, 'Initial version');
    await replaceRuleChildren(env, rule, now);
    const perm = await syncRulePermissions(env, rule, { now });
    await publish(env, coupleId, 'automation.rule.created', userId, { ruleId: rule.id });
    const fresh = await loadRuleRow(env, rule.id, coupleId);
    return c.json({ ...ruleDto(fresh, await permissionsFor(env, rule.id)), pendingApprovals: perm.pending }, 201);
  });

  register(app, { method: 'get', path: '/life/automation/rules/:id', summary: 'One automation rule with version history, permissions and recent executions', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadRuleRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (row.scope !== 'shared' && row.owner_id !== c.get('userId')) throw notFound();
    const versions = await all<{ version: number; change_note: string | null; created_at: number; created_by: string | null }>(c.env, 'SELECT version,change_note,created_at,created_by FROM automation_rule_versions WHERE rule_id=? ORDER BY version DESC LIMIT 20', row.id);
    const executions = await all<Record<string, unknown>>(c.env, 'SELECT id,status,matched,skip_reason,event_type,actions_planned,actions_executed,actions_failed,confirmation_required,created_at,completed_at FROM automation_executions WHERE rule_id=? ORDER BY created_at DESC LIMIT 10', row.id);
    return c.json({ ...ruleDto(row, await permissionsFor(c.env, row.id)), versions, recentExecutions: executions });
  });

  register(app, { method: 'patch', path: '/life/automation/rules/:id', summary: 'Edit your automation rule. Creates a new version snapshot and re-checks permission approval for sensitive shared changes.', auth: 'couple', body: automationRuleUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, automationRuleUpdateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const row = await loadRuleRow(env, c.req.param('id')!, coupleId);
    if (row.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the rule owner can edit this automation');
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This rule changed on another device');
    const existing = ruleFromRow(row);
    const merged = buildRuleFromInput({
      name: input.name ?? existing.name, description: input.description !== undefined ? input.description : existing.description,
      scope: input.scope ?? existing.scope, trigger: input.trigger ?? existing.trigger,
      conditions: input.conditions !== undefined ? input.conditions as z.infer<typeof automationRuleCreateSchema>['conditions'] : existing.conditions as z.infer<typeof automationRuleCreateSchema>['conditions'],
      actions: input.actions ?? existing.actions, executionPolicy: input.executionPolicy ?? existing.executionPolicy,
      timeZone: input.timeZone ?? existing.timeZone, enabled: input.enabled ?? existing.enabled, templateKey: existing.templateKey,
    }, userId, existing.timeZone, existing);
    const validation = validateAutomationRule(merged);
    if (!validation.valid) throw new ApiError(400, 'validation_failed', validation.errors.join('; '), validation.errors.map((message) => ({ path: 'rule', message })));
    merged.confirmationRequired = validation.requiresConfirmation;
    const now = Date.now(); merged.version = existing.version + 1; merged.updatedAt = now;
    await snapshotRule(env, merged.id, existing.version, existing, userId, 'Before update');
    await snapshotRule(env, merged.id, merged.version, merged, userId, 'Updated in Life Automation Studio');
    await run(env, `UPDATE automation_rules SET scope=?, name=?, description=?, trigger_type=?, trigger_config=?, conditions=?, actions=?, execution_policy=?, time_zone=?, enabled=?, confirmation_required=?, version=?, updated_at=? WHERE id=?`,
      merged.scope, merged.name, merged.description ?? null, merged.trigger.type, JSON.stringify(merged.trigger.config), merged.conditions ? JSON.stringify(merged.conditions) : null,
      JSON.stringify(merged.actions), JSON.stringify(merged.executionPolicy), merged.timeZone, merged.enabled ? 1 : 0, merged.confirmationRequired ? 1 : 0, merged.version, now, merged.id);
    await replaceRuleChildren(env, merged, now);
    // Sensitive shared permissions must be re-approved when the rule changes.
    const perm = await syncRulePermissions(env, merged, { resetSensitive: merged.scope === 'shared', now });
    // Cancel pending confirmations prepared from older versions to avoid stale actions.
    await run(env, "UPDATE automation_executions SET status='cancelled', completed_at=?, updated_at=? WHERE rule_id=? AND status='pending_confirmation'", now, now, merged.id);
    await publish(env, coupleId, 'automation.rule.updated', userId, { ruleId: merged.id });
    const fresh = await loadRuleRow(env, merged.id, coupleId);
    return c.json({ ...ruleDto(fresh, await permissionsFor(env, merged.id)), pendingApprovals: perm.pending });
  });

  register(app, { method: 'post', path: '/life/automation/rules/:id/pause', summary: 'Pause an automation rule and cancel its pending confirmations', auth: 'couple', body: automationOperationSchema }, requireUser, requireCouple(), async (c) => {
    await readBody(c, automationOperationSchema).catch(() => ({}));
    const row = await loadRuleRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the rule owner can pause this automation');
    const now = Date.now();
    await run(c.env, 'UPDATE automation_rules SET enabled=0, updated_at=?, version=version+1 WHERE id=?', now, row.id);
    await run(c.env, "UPDATE automation_executions SET status='cancelled', updated_at=? WHERE rule_id=? AND status IN ('pending_confirmation','queued')", now, row.id);
    await publish(c.env, c.get('coupleId'), 'automation.rule.updated', c.get('userId'), { ruleId: row.id, enabled: false });
    return c.json({ ruleId: row.id, enabled: false });
  });

  register(app, { method: 'post', path: '/life/automation/rules/:id/resume', summary: 'Resume an automation rule after re-validating permissions', auth: 'couple', body: automationOperationSchema }, requireUser, requireCouple(), async (c) => {
    await readBody(c, automationOperationSchema).catch(() => ({}));
    const row = await loadRuleRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the rule owner can resume this automation');
    const rule = ruleFromRow(row);
    const validation = validateAutomationRule(rule);
    if (!validation.valid) throw new ApiError(400, 'validation_failed', validation.errors.join('; '));
    const now = Date.now();
    await run(c.env, 'UPDATE automation_rules SET enabled=1, updated_at=?, version=version+1 WHERE id=?', now, row.id);
    const ownerActive = await first<{ ok: number }>(c.env, "SELECT 1 AS ok FROM couple_members WHERE couple_id=? AND user_id=? AND status='active'", c.get('coupleId'), c.get('userId'));
    if (!ownerActive?.ok) throw new ApiError(403, 'forbidden', 'Not an active couple member');
    const permissions = await permissionsFor(c.env, row.id);
    await publish(c.env, c.get('coupleId'), 'automation.rule.updated', c.get('userId'), { ruleId: row.id, enabled: true });
    return c.json({ ruleId: row.id, enabled: true, pendingApprovals: permissions.filter((p) => p.status === 'pending').map((p) => p.permission_key) });
  });

  register(app, { method: 'post', path: '/life/automation/rules/:id/duplicate', summary: 'Duplicate a rule as a paused personal copy', auth: 'couple', body: automationOperationSchema }, requireUser, requireCouple(), async (c) => {
    await readBody(c, automationOperationSchema).catch(() => ({}));
    const row = await loadRuleRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (row.scope !== 'shared' && row.owner_id !== c.get('userId')) throw notFound();
    const source = ruleFromRow(row); const now = Date.now();
    const copy: AutomationRuleDefinition = {
      ...source, id: uid(), ownerId: c.get('userId'), scope: 'personal', name: `${source.name} (copy)`.slice(0, 160),
      enabled: false, version: 1, templateKey: source.templateKey, createdAt: now, updatedAt: now,
    };
    const validation = validateAutomationRule(copy);
    if (!validation.valid) throw new ApiError(400, 'validation_failed', validation.errors.join('; '));
    copy.confirmationRequired = validation.requiresConfirmation;
    await run(c.env, `INSERT INTO automation_rules (id,couple_id,owner_id,scope,name,description,trigger_type,trigger_config,conditions,actions,execution_policy,time_zone,enabled,confirmation_required,template_key,version,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,1,?,?,?)`,
      copy.id, c.get('coupleId'), c.get('userId'), copy.scope, copy.name, copy.description ?? null, copy.trigger.type, JSON.stringify(copy.trigger.config),
      copy.conditions ? JSON.stringify(copy.conditions) : null, JSON.stringify(copy.actions), JSON.stringify(copy.executionPolicy), copy.timeZone,
      copy.confirmationRequired ? 1 : 0, copy.templateKey ?? null, c.get('userId'), now, now);
    await snapshotRule(c.env, copy.id, 1, copy, c.get('userId'), 'Duplicated from another rule');
    await replaceRuleChildren(c.env, copy, now);
    await syncRulePermissions(c.env, copy, { now });
    await publish(c.env, c.get('coupleId'), 'automation.rule.created', c.get('userId'), { ruleId: copy.id });
    return c.json(ruleDto(await loadRuleRow(c.env, copy.id, c.get('coupleId')), await permissionsFor(c.env, copy.id)), 201);
  });

  register(app, { method: 'delete', path: '/life/automation/rules/:id', summary: 'Delete (soft) your automation rule and cancel pending executions', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadRuleRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the rule owner can delete this automation');
    const now = Date.now();
    await run(c.env, "UPDATE automation_rules SET enabled=0, deleted_at=?, updated_at=?, version=version+1 WHERE id=?", now, now, row.id);
    await run(c.env, "UPDATE automation_executions SET status='cancelled', updated_at=? WHERE rule_id=? AND status IN ('pending_confirmation','queued')", now, row.id);
    await run(c.env, "UPDATE automation_permissions SET status='revoked', revoked_at=? WHERE rule_id=?", now, row.id);
    await publish(c.env, c.get('coupleId'), 'automation.rule.updated', c.get('userId'), { ruleId: row.id, deleted: true });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/automation/rules/:id/permissions/approve', summary: 'Spouse approval for sensitive shared-rule permissions', auth: 'couple', body: z.object({ note: z.string().max(300).optional() }) }, requireUser, requireCouple(), async (c) => {
    await readBody(c, z.object({ note: z.string().max(300).optional() })).catch(() => ({}));
    const result = await approveRulePermissions(c.env, { coupleId: c.get('coupleId'), ruleId: c.req.param('id')!, approverId: c.get('userId') });
    await addActivity(c.env, { coupleId: c.get('coupleId'), recipientId: result.ruleOwnerId, actorId: c.get('userId'), kind: 'automation_permission_approved', title: 'Your spouse approved a shared automation permission', route: '/future/automation', sourceType: 'automation_rule', sourceId: c.req.param('id')!, publishType: 'automation.rule.updated' });
    return c.json(result);
  });

  register(app, { method: 'post', path: '/life/automation/rules/:id/simulate', summary: 'Preview a rule with a synthetic or supplied sample event. Performs no real actions.', auth: 'couple', body: automationSimulateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, automationSimulateSchema);
    const row = await loadRuleRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (row.scope !== 'shared' && row.owner_id !== c.get('userId')) throw notFound();
    const rule = ruleFromRow(row);
    const sample = sampleEventForRule(rule, c.get('coupleId'), c.get('userId'), { sampleEventType: input.sampleEventType, samplePayload: input.samplePayload, sampleScope: input.sampleScope, sampleVisibility: input.sampleVisibility });
    const perms = await permissionsFor(c.env, row.id);
    const granted = perms.filter((p) => p.status === 'granted' && !p.revoked_at).map((p) => String(p.permission_key));
    const simulation = simulateAutomationRule(rule, sample, {
      fields: { ...sample.payload, sharedVisibility: sample.scope === 'shared' && sample.visibility === 'shared' }, enabled: true,
      grantedPermissions: granted, ownerActive: true, runsToday: 0, workflowDepth: sample.depth, chainRuleIds: [], now: sample.occurredAt,
    });
    return c.json({ simulation, rule: ruleDto(row, perms), sampleEvent: { type: sample.type, payload: sample.payload }, note: 'Simulation mode performs no real actions and changes no records.' });
  });

  register(app, { method: 'post', path: '/life/automation/rules/:id/test', summary: 'Alias of simulation test mode using synthetic data only', auth: 'couple', body: automationSimulateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, automationSimulateSchema);
    const row = await loadRuleRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (row.scope !== 'shared' && row.owner_id !== c.get('userId')) throw notFound();
    const rule = ruleFromRow(row);
    const sample = sampleEventForRule(rule, c.get('coupleId'), c.get('userId'), { samplePayload: input.samplePayload });
    const simulation = simulateAutomationRule(rule, sample, { enabled: true, grantedPermissions: validateAutomationRule(rule).requiredPermissions, ownerActive: true });
    return c.json({ simulation, simulated: true, realActionsPerformed: 0 });
  });

  register(app, { method: 'get', path: '/life/automation/executions', summary: 'Human-readable automation execution history for rules you own or shared rules', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ ruleId: z.string().max(80).optional(), status: z.string().max(30).optional(), limit: z.coerce.number().int().min(1).max(100).default(30), cursor: z.coerce.number().int().min(0).default(0) }), c.req.query());
    const where = ['e.couple_id=?', "(e.owner_id=? OR r.scope='shared')"]; const args: unknown[] = [c.get('coupleId'), c.get('userId')];
    if (q.ruleId) { where.push('e.rule_id=?'); args.push(q.ruleId); }
    if (q.status) { where.push('e.status=?'); args.push(q.status); }
    const rows = await all<Record<string, unknown>>(c.env, `SELECT e.*, r.name AS rule_name, r.scope AS rule_scope FROM automation_executions e LEFT JOIN automation_rules r ON r.id=e.rule_id WHERE ${where.join(' AND ')} ORDER BY e.created_at DESC LIMIT ? OFFSET ?`, ...args, q.limit, q.cursor);
    const items = [];
    for (const r of rows) {
      const steps = await all<Record<string, unknown>>(c.env, 'SELECT position,action_type,status,requires_confirmation,target_type,target_id,result_summary,error_code,undo_supported,executed_at,undone_at FROM automation_execution_steps WHERE execution_id=? ORDER BY position', r.id);
      items.push({
        id: r.id, ruleId: r.rule_id, ruleName: r.rule_name ?? 'Deleted rule', ruleScope: r.rule_scope ?? 'personal', ruleVersion: r.rule_version,
        eventId: r.event_id, eventType: r.event_type, eventScope: r.event_scope, status: r.status, matched: Boolean(r.matched),
        skipReason: r.skip_reason, actionsPlanned: r.actions_planned, actionsExecuted: r.actions_executed, actionsFailed: r.actions_failed,
        confirmationRequired: Boolean(r.confirmation_required), confirmedAt: r.confirmed_at, errorCode: r.error_code,
        createdAt: r.created_at, completedAt: r.completed_at,
        summary: r.status === 'completed' ? `${r.actions_executed} action${r.actions_executed === 1 ? '' : 's'} completed` : r.status === 'pending_confirmation' ? 'Waiting for your confirmation' : r.status === 'skipped' ? `Skipped: ${String(r.skip_reason ?? 'not matched').replaceAll('_', ' ')}` : r.status === 'undone' ? 'Undone' : r.status === 'failed' ? 'Action failed' : r.status,
        steps: steps.map((s) => ({ position: s.position, actionType: s.action_type, status: s.status, requiresConfirmation: Boolean(s.requires_confirmation), targetType: s.target_type, targetId: s.target_id, resultSummary: s.result_summary, errorCode: s.error_code, undoSupported: Boolean(s.undo_supported), executedAt: s.executed_at, undoneAt: s.undone_at })),
      });
    }
    return c.json({ items, nextCursor: rows.length === q.limit ? String(q.cursor + q.limit) : null });
  });

  register(app, { method: 'post', path: '/life/automation/executions/:id/confirm', summary: 'Confirm a pending automation action after re-checking permissions and rule version', auth: 'couple', body: z.object({}).optional() }, requireUser, requireCouple(), async (c) => {
    const result = await confirmAutomationExecution(c.env, { coupleId: c.get('coupleId'), userId: c.get('userId'), executionId: c.req.param('id')! });
    return c.json(result);
  });

  register(app, { method: 'post', path: '/life/automation/executions/:id/cancel', summary: 'Cancel a pending automation action', auth: 'couple', body: z.object({}).optional() }, requireUser, requireCouple(), async (c) => {
    await cancelAutomationExecution(c.env, { coupleId: c.get('coupleId'), userId: c.get('userId'), executionId: c.req.param('id')! });
    return c.json({ executionId: c.req.param('id'), status: 'cancelled' });
  });

  register(app, { method: 'post', path: '/life/automation/executions/:id/undo', summary: 'Undo supported automation-generated changes. Clearly reports steps that cannot be reversed automatically.', auth: 'couple', body: z.object({}).optional() }, requireUser, requireCouple(), async (c) => {
    const result = await undoAutomationExecution(c.env, { coupleId: c.get('coupleId'), userId: c.get('userId'), executionId: c.req.param('id')! });
    return c.json({ ...result, notice: result.skipped.length ? 'Some steps cannot be undone automatically and were left unchanged.' : 'All supported actions were undone.' });
  });

  register(app, { method: 'post', path: '/life/automation/process', summary: 'Drain pending automation events for your couple (bounded, idempotent, cron also runs this)', auth: 'couple', body: automationProcessSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, automationProcessSchema);
    const result = await processEventOutbox(c.env, { coupleId: c.get('coupleId'), now: input.now, limit: input.limit ?? 25 });
    return c.json(result);
  });

  /* ---------------------------------------------------------------- Household Autopilot ------ */
  register(app, { method: 'get', path: '/life/autopilot/templates', summary: 'Household Autopilot templates: cleaning, laundry, groceries, meal prep, maintenance, bills, pets, garden, family visits and weekend rhythm', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, "SELECT key,title,description,area,cadence,weekday,suggested_time,items,automation_template_keys,seasonal,version FROM household_routine_templates WHERE status='published' ORDER BY area,suggested_time");
    return c.json({ items: rows.map((r) => ({ key: r.key, title: r.title, description: r.description, area: r.area, cadence: r.cadence, weekday: r.weekday, suggestedTime: r.suggested_time, items: parseJson(r.items as string, []), automationTemplateKeys: parseJson(r.automation_template_keys as string, []), seasonal: r.seasonal, version: r.version })) });
  });

  register(app, { method: 'get', path: '/life/autopilot', summary: 'Your Household Autopilot configurations', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<AutopilotRow>(c.env, 'SELECT * FROM household_autopilot_configs WHERE couple_id=? AND status<>\'archived\' ORDER BY status, next_run_date LIMIT 100', c.get('coupleId'));
    return c.json({ items: rows.map(autopilotDto), notice: 'Autopilot suggests shared checklists and tasks. Nothing is assigned automatically; rotating suggestions remain voluntary.' });
  });

  register(app, { method: 'post', path: '/life/autopilot', summary: 'Create a Household Autopilot from a template or custom routine. Included automation rules are created paused for review.', auth: 'couple', body: autopilotCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, autopilotCreateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const tpl = input.templateKey ? await first<Record<string, unknown>>(env, 'SELECT * FROM household_routine_templates WHERE key=?', input.templateKey) : null;
    if (input.templateKey && !tpl) throw new ApiError(404, 'template_not_found', 'Autopilot template not found');
    const title = input.title?.trim() || String(tpl?.title ?? 'Household rhythm');
    const tz = await timeZoneOf(env, userId);
    const today = localDateString(Date.now(), tz);
    const cadence = input.cadence ?? (tpl?.cadence as string | undefined) ?? 'weekly';
    const weekday = input.weekday !== undefined ? input.weekday : (tpl?.weekday as number | null | undefined) ?? null;
    const items = input.items ?? parseJson<Array<Record<string, unknown>>>(tpl?.items as string, []);
    if (!items.length) throw new ApiError(400, 'validation_failed', 'Add at least one checklist item to the autopilot');
    const automationKeys = input.automationTemplateKeys ?? parseJson<string[]>(tpl?.automation_template_keys as string, []);
    for (const key of automationKeys) if (!automationTemplateByKey[key]) throw new ApiError(400, 'validation_failed', `Unknown automation template: ${key}`);
    const rotationUsers = input.rotationUsers ?? [];
    for (const uidValue of rotationUsers) if (uidValue !== userId && uidValue !== c.get('partnerId')) throw new ApiError(400, 'validation_failed', 'Rotation users must be in your couple space');
    const id = uid(); const now = Date.now();
    const nextRun = nextAutopilotDate(cadence, weekday, today);
    await run(env, `INSERT INTO household_autopilot_configs (id,couple_id,template_key,title,description,area,cadence,weekday,time_of_day,items,rotation_enabled,rotation_users,rotation_index,status,seasonal,automation_template_keys,next_run_date,created_by,version,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0,'active',?,?,?,?,1,?,?)`,
      id, coupleId, input.templateKey ?? null, title, input.description ?? tpl?.description ?? null, input.area ?? tpl?.area ?? 'cleaning', cadence, weekday,
      input.timeOfDay ?? tpl?.suggested_time ?? '09:00', JSON.stringify(items), input.rotationEnabled ? 1 : 0, JSON.stringify(rotationUsers),
      input.seasonal ?? (tpl?.seasonal as string | null) ?? null, JSON.stringify(automationKeys), input.nextRunDate ?? nextRun, userId, now, now);
    const createdRuleIds: string[] = [];
    let sequence = 0;
    for (const key of automationKeys) {
      const tplRow = await first<Record<string, unknown>>(env, "SELECT * FROM automation_templates WHERE key=? AND status='published'", key);
      const template = automationTemplateByKey[key];
      if (!tplRow || !template) continue;
      const rule = instantiateAutomationTemplate(template, { id: uid(), ownerId: userId, timeZone: tz });
      rule.enabled = false; rule.createdAt = now; rule.updatedAt = now;
      const validation = validateAutomationRule(rule);
      if (!validation.valid) continue;
      rule.confirmationRequired = validation.requiresConfirmation;
      await run(env, `INSERT INTO automation_rules (id,couple_id,owner_id,scope,name,description,trigger_type,trigger_config,conditions,actions,execution_policy,time_zone,enabled,confirmation_required,template_key,version,created_by,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,1,?,?,?)`,
        rule.id, coupleId, userId, rule.scope, rule.name, rule.description ?? null, rule.trigger.type, JSON.stringify(rule.trigger.config),
        rule.conditions ? JSON.stringify(rule.conditions) : null, JSON.stringify(rule.actions), JSON.stringify(rule.executionPolicy), rule.timeZone,
        rule.confirmationRequired ? 1 : 0, rule.templateKey ?? null, userId, now, now);
      await snapshotRule(env, rule.id, 1, rule, userId, 'Created paused from Household Autopilot');
      await replaceRuleChildren(env, rule, now);
      await syncRulePermissions(env, rule, { now });
      createdRuleIds.push(rule.id);
      sequence++;
    }
    await publish(env, coupleId, 'household.task.updated', userId, { autopilotId: id });
    const fresh = await first<AutopilotRow>(env, 'SELECT * FROM household_autopilot_configs WHERE id=?', id);
    return c.json({ ...autopilotDto(fresh!), linkedRuleIds: createdRuleIds, rulesPausedNotice: createdRuleIds.length ? 'Included automation rules were created paused. Review and enable them yourself.' : null }, 201);
  });

  register(app, { method: 'patch', path: '/life/autopilot/:id', summary: 'Customize cadence, items, vacation pause, temporary changes or rotation', auth: 'couple', body: autopilotUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, autopilotUpdateSchema);
    const row = await first<AutopilotRow>(c.env, 'SELECT * FROM household_autopilot_configs WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This autopilot changed on another device');
    const cadence = input.cadence ?? row.cadence;
    const weekday = input.weekday !== undefined ? input.weekday : row.weekday;
    const today = localDateString(Date.now(), await timeZoneOf(c.env, c.get('userId')));
    const nextRun = input.nextRunDate !== undefined ? input.nextRunDate : input.status === 'active' && row.status !== 'active' ? nextAutopilotDate(cadence, weekday, today) : row.next_run_date;
    const rotationUsers = input.rotationUsers ?? parseJson<string[]>(row.rotation_users, []);
    for (const value of rotationUsers) if (value !== c.get('userId') && value !== c.get('partnerId')) throw new ApiError(400, 'validation_failed', 'Rotation users must be in your couple space');
    if (input.automationTemplateKeys) for (const key of input.automationTemplateKeys) if (!automationTemplateByKey[key]) throw new ApiError(400, 'validation_failed', `Unknown automation template: ${key}`);
    await run(c.env, `UPDATE household_autopilot_configs SET title=?, description=?, area=?, cadence=?, weekday=?, time_of_day=?, items=?, rotation_enabled=?, rotation_users=?, status=?, paused_until=?, seasonal=?, automation_template_keys=?, next_run_date=?, updated_at=?, version=version+1 WHERE id=?`,
      input.title ?? row.title, input.description !== undefined ? input.description : row.description, input.area ?? row.area, cadence, weekday,
      input.timeOfDay ?? row.time_of_day, input.items ? JSON.stringify(input.items) : row.items,
      input.rotationEnabled === undefined ? row.rotation_enabled : input.rotationEnabled ? 1 : 0, JSON.stringify(rotationUsers),
      input.status ?? row.status, input.pausedUntil !== undefined ? input.pausedUntil : row.paused_until,
      input.seasonal !== undefined ? input.seasonal : row.seasonal,
      input.automationTemplateKeys ? JSON.stringify(input.automationTemplateKeys) : row.automation_template_keys, nextRun, Date.now(), row.id);
    await publish(c.env, c.get('coupleId'), 'household.task.updated', c.get('userId'), { autopilotId: row.id });
    const fresh = await first<AutopilotRow>(c.env, 'SELECT * FROM household_autopilot_configs WHERE id=?', row.id);
    return c.json(autopilotDto(fresh!));
  });

  register(app, { method: 'post', path: '/life/autopilot/:id/run', summary: 'Run an autopilot configuration now (idempotent per day). Creates an unassigned shared checklist task.', auth: 'couple', body: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).optional() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() })).catch(() => ({ date: undefined }));
    const row = await first<AutopilotRow>(c.env, 'SELECT * FROM household_autopilot_configs WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.status === 'vacation') throw new ApiError(409, 'autopilot_on_vacation', 'This autopilot is paused for vacation. Resume it before running.');
    if (row.status !== 'active') throw new ApiError(409, 'autopilot_paused', 'Resume this autopilot before running it');
    const date = input.date ?? localDateString(Date.now(), await timeZoneOf(c.env, c.get('userId')));
    const result = await runAutopilotConfig(c.env, row, date);
    if (!result.ran && result.reason === 'already_ran') return c.json({ ran: false, duplicate: true, reason: 'already_ran', date });
    return c.json({ ...result, date }, result.ran ? 201 : 200);
  });

  register(app, { method: 'get', path: '/life/autopilot/:id/history', summary: 'Autopilot run history', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<AutopilotRow>(c.env, 'SELECT * FROM household_autopilot_configs WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    const runs = await all<Record<string, unknown>>(c.env, 'SELECT id,run_date,items_created,assigned_to,status,created_at FROM household_autopilot_runs WHERE autopilot_id=? ORDER BY run_date DESC LIMIT 50', row.id);
    return c.json({ items: runs });
  });

  register(app, { method: 'delete', path: '/life/autopilot/:id', summary: 'Archive an autopilot configuration', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, "UPDATE household_autopilot_configs SET status='archived', updated_at=?, version=version+1 WHERE id=? AND couple_id=?", Date.now(), c.req.param('id')!, c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Responsibility coordination ------ */
  register(app, { method: 'get', path: '/life/responsibility-pool', summary: 'Unassigned household responsibilities and pending offers. No contribution scores are calculated.', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const pool = await all<Record<string, unknown>>(c.env, "SELECT id,title,category,cadence,next_due_date,estimated_minutes,rotation_mode FROM household_responsibilities WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND assigned_to IS NULL ORDER BY COALESCE(next_due_date,'9999-12-31') LIMIT 100", c.get('coupleId'));
    const claims = await all<Record<string, unknown>>(c.env, "SELECT c.*, r.title,r.category,r.next_due_date FROM responsibility_pool_claims c JOIN household_responsibilities r ON r.id=c.responsibility_id WHERE c.couple_id=? AND c.status IN ('offered','accepted') AND (c.user_id=? OR c.offered_by=?) ORDER BY c.created_at DESC LIMIT 100", c.get('coupleId'), c.get('userId'), c.get('userId'));
    return c.json({ pool, claims, notice: 'Ownership is voluntary. Nothing is assigned automatically and no spouse contribution score is calculated.' });
  });

  register(app, { method: 'post', path: '/life/responsibility-pool/:id/claim', summary: 'Voluntarily claim an unassigned household responsibility', auth: 'couple', body: z.object({ note: z.string().max(500).optional() }).optional() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ note: z.string().max(500).optional() })).catch(() => ({ note: undefined }));
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await first<Record<string, unknown>>(env, "SELECT * FROM household_responsibilities WHERE id=? AND couple_id=? AND deleted_at IS NULL AND status='active'", id, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.assigned_to && row.assigned_to !== userId) throw new ApiError(409, 'already_owned', 'This responsibility is already owned by your spouse');
    const now = Date.now();
    await run(env, 'UPDATE household_responsibilities SET assigned_to=?, updated_at=?, version=version+1 WHERE id=?', userId, now, id);
    const claimId = uid();
    await run(env, "INSERT INTO responsibility_pool_claims (id,couple_id,responsibility_id,user_id,status,offered_by,note,created_at,responded_at) VALUES (?,?,?,?,'accepted',?,?,?,?)", claimId, c.get('coupleId'), id, userId, userId, input.note ?? null, now, now);
    await publish(env, c.get('coupleId'), 'household.task.updated', userId, { responsibilityId: id });
    return c.json({ responsibilityId: id, assignedTo: userId, claimId }, 201);
  });

  register(app, { method: 'post', path: '/life/responsibilities/:id/offer', summary: 'Offer or temporarily reassign a responsibility to your spouse. They must accept first.', auth: 'couple', body: responsibilityOfferSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, responsibilityOfferSchema);
    const env = c.env; const userId = c.get('userId'); const id = c.req.param('id')!;
    const row = await first<Record<string, unknown>>(env, 'SELECT * FROM household_responsibilities WHERE id=? AND couple_id=? AND deleted_at IS NULL AND status=\'active\'', id, c.get('coupleId'));
    if (!row) throw notFound();
    if (!c.get('partnerId') || input.toUserId !== c.get('partnerId')) throw new ApiError(400, 'validation_failed', 'You can only offer a responsibility to your spouse');
    const claimId = uid(); const now = Date.now();
    await run(env, "INSERT INTO responsibility_pool_claims (id,couple_id,responsibility_id,user_id,status,offered_by,note,created_at) VALUES (?,?,?,?,'offered',?,?,?)", claimId, c.get('coupleId'), id, input.toUserId, userId, input.note ?? null, now);
    await addActivity(env, { coupleId: c.get('coupleId'), recipientId: input.toUserId, actorId: userId, kind: 'responsibility_offered', title: 'A household responsibility was offered to you', route: '/future/household', sourceType: 'responsibility_claim', sourceId: claimId, notifyCategory: 'life_task', publishType: 'household.task.updated' });
    return c.json({ claimId, responsibilityId: id, toUserId: input.toUserId, status: 'offered' }, 201);
  });

  register(app, { method: 'get', path: '/life/responsibility-claims', summary: 'Responsibility offers made to you or by you', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, "SELECT c.*, r.title,r.category,r.next_due_date FROM responsibility_pool_claims c JOIN household_responsibilities r ON r.id=c.responsibility_id WHERE c.couple_id=? AND (c.user_id=? OR c.offered_by=?) ORDER BY c.created_at DESC LIMIT 100", c.get('coupleId'), c.get('userId'), c.get('userId'));
    return c.json({ items: rows });
  });

  register(app, { method: 'post', path: '/life/responsibility-claims/:id/respond', summary: 'Accept or decline a responsibility offered to you', auth: 'couple', body: responsibilityPoolRespondSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, responsibilityPoolRespondSchema);
    const env = c.env; const userId = c.get('userId'); const now = Date.now();
    const claim = await first<Record<string, unknown>>(env, 'SELECT * FROM responsibility_pool_claims WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!claim) throw notFound();
    if (claim.user_id !== userId) throw new ApiError(403, 'forbidden', 'Only the person offered the responsibility can respond');
    if (claim.status !== 'offered') throw new ApiError(409, 'invalid_state', 'This offer is no longer open');
    await run(env, 'UPDATE responsibility_pool_claims SET status=?, note=COALESCE(?,note), responded_at=? WHERE id=?', input.response === 'accepted' ? 'accepted' : 'declined', input.note ?? null, now, claim.id);
    if (input.response === 'accepted') {
      await run(env, 'UPDATE household_responsibilities SET assigned_to=?, updated_at=?, version=version+1 WHERE id=? AND couple_id=?', userId, now, claim.responsibility_id, c.get('coupleId'));
    }
    await addActivity(env, { coupleId: c.get('coupleId'), recipientId: claim.offered_by as string | null, actorId: userId, kind: 'responsibility_offer_responded', title: `A responsibility offer was ${input.response}`, route: '/future/household', sourceType: 'responsibility_claim', sourceId: String(claim.id), publishType: 'household.task.updated' });
    await publish(env, c.get('coupleId'), 'household.task.updated', userId, { responsibilityId: String(claim.responsibility_id) });
    return c.json({ claimId: claim.id, status: input.response, responsibilityId: claim.responsibility_id });
  });

  register(app, { method: 'get', path: '/life/responsibility-availability', summary: 'Times you explicitly marked yourself unavailable (never inferred from private activity)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT id,user_id,starts_at,ends_at,note,created_at FROM responsibility_availability WHERE couple_id=? AND user_id=? ORDER BY starts_at DESC LIMIT 100', c.get('coupleId'), c.get('userId'));
    return c.json({ items: rows.map((r) => ({ id: r.id, userId: r.user_id, startsAt: r.starts_at, endsAt: r.ends_at, note: r.note, createdAt: r.created_at })) });
  });

  register(app, { method: 'post', path: '/life/responsibility-availability', summary: 'Mark yourself unavailable for household responsibilities during a time window', auth: 'couple', body: responsibilityAvailabilitySchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, responsibilityAvailabilitySchema);
    const id = uid();
    await run(c.env, 'INSERT INTO responsibility_availability (id,couple_id,user_id,starts_at,ends_at,note,created_at) VALUES (?,?,?,?,?,?,?)', id, c.get('coupleId'), c.get('userId'), input.startsAt, input.endsAt, input.note ?? null, Date.now());
    return c.json({ id, startsAt: input.startsAt, endsAt: input.endsAt, note: input.note ?? null }, 201);
  });

  register(app, { method: 'get', path: '/life/responsibility-suggestions', summary: 'Availability-aware, voluntary suggestions for household responsibilities without contribution scores', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const [responsibilities, availability, members] = await Promise.all([
      all<Record<string, unknown>>(env, "SELECT id,title,category,next_due_date,assigned_to,estimated_minutes FROM household_responsibilities WHERE couple_id=? AND deleted_at IS NULL AND status='active' ORDER BY COALESCE(next_due_date,'9999-12-31') LIMIT 100", coupleId),
      all<Record<string, unknown>>(env, 'SELECT user_id,starts_at,ends_at,note FROM responsibility_availability WHERE couple_id=? AND ends_at>? ORDER BY starts_at LIMIT 200', coupleId, Date.now()),
      all<{ user_id: string }>(env, "SELECT user_id FROM couple_members WHERE couple_id=? AND status='active'", coupleId),
    ]);
    const workload = [];
    for (const member of members) {
      const open = await first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM shared_tasks WHERE couple_id=? AND deleted_at IS NULL AND status NOT IN ('done','cancelled') AND scope='shared' AND visibility='shared' AND (assignee_id=? OR assignee_id IS NULL) AND created_by IS NOT NULL", coupleId, member.user_id);
      workload.push({ userId: member.user_id, openSharedTasksIncludingUnassigned: open?.n ?? 0 });
    }
    const suggestions: Array<Record<string, unknown>> = [];
    for (const r of responsibilities) {
      if (!r.next_due_date) continue;
      const dueMs = Date.parse(`${String(r.next_due_date)}T00:00:00Z`);
      const owner = (r.assigned_to as string | null) ?? null;
      const ownerUnavailable = owner ? availability.some((a) => a.user_id === owner && dueMs >= Number(a.starts_at) && dueMs <= Number(a.ends_at)) : false;
      if (ownerUnavailable) {
        const alternative = partnerId && partnerId !== owner ? partnerId : null;
        const alternativeAvailable = alternative ? !availability.some((a) => a.user_id === alternative && dueMs >= Number(a.starts_at) && dueMs <= Number(a.ends_at)) : false;
        suggestions.push({ responsibilityId: r.id, title: r.title, reason: 'current_owner_marked_unavailable', nextDueDate: r.next_due_date, suggestedVolunteerId: alternativeAvailable ? alternative : null, autoAssigned: false, note: 'This is a suggestion only. Send a voluntary offer if it feels right.' });
      }
    }
    return c.json({ suggestions, workload, noScores: true, notice: 'Suggestions use only availability you explicitly entered and shared task counts. No spouse is ranked and no contribution score is calculated.' });
  });
}
void automationTemplates;
