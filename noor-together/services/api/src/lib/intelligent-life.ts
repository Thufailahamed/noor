/**
 * Intelligent Life Engine runtime (Phase 8.1): outbox dispatch, bounded/idempotent automation
 * execution, confirmations, undo, scheduled event generation, autopilot runs and digest jobs.
 * All queries are scoped by couple membership derived from the session; private spouse data is
 * never included in shared events or actions.
 */
import {
  addRecurringPeriod, automationActionByType, automationTemplateByKey, automationTriggerByEvent, automationTriggers,
  classifyProduct, createDomainEvent, defaultExecutionPolicy, describeAutomationRule, domainEventByType, evaluateAutomationRule,
  instantiateAutomationTemplate, isDomainEvent, localDateString, normalizeItemName, utcToZonedParts, validateAutomationRule,
  zonedTimeToUtc, type ActionSpec, type AutomationActionType, type AutomationPermission, type AutomationRuleDefinition, type DomainEvent,
  type DomainEventType, type EvaluationContext, type ExecutionPolicy, type PlannedAction,
} from '@noor-together/life';
import type { ServerEventType } from '@noor-together/types';
import type { Env } from '../env';
import { notifySafe } from './connection';
import { publish } from './couple';
import { all, first, run, uid } from './db';
import { ApiError } from './http';
import { addActivity, ensureDefaultCalendar, ensureDefaultShoppingList, parseJson, timeZoneOf } from './life';

const REMINDER_CATEGORIES = new Set(['calendar', 'task', 'household', 'shopping', 'meal', 'bill', 'savings', 'maintenance', 'document', 'travel', 'date', 'family', 'review']);
const SHARED_SENSITIVE_PERMISSIONS: AutomationPermission[] = ['write:shared_tasks', 'write:calendar_draft', 'write:project', 'write:financial_draft'];

export interface RuleRow {
  id: string; couple_id: string; owner_id: string; scope: string; name: string; description: string | null;
  trigger_type: string; trigger_config: string; conditions: string | null; actions: string; execution_policy: string;
  time_zone: string; enabled: number; confirmation_required: number; template_key: string | null; version: number;
  deleted_at: number | null; created_at: number; updated_at: number;
}

export function ruleFromRow(row: RuleRow): AutomationRuleDefinition {
  const policyRaw = parseJson<Partial<ExecutionPolicy>>(row.execution_policy, {});
  const policy: ExecutionPolicy = { ...defaultExecutionPolicy, ...policyRaw };
  return {
    id: row.id, ownerId: row.owner_id, scope: row.scope === 'shared' ? 'shared' : 'personal', name: row.name, description: row.description,
    trigger: { type: row.trigger_type, config: parseJson<Record<string, unknown>>(row.trigger_config, {}) },
    conditions: parseJson<AutomationRuleDefinition['conditions']>(row.conditions, null),
    actions: parseJson<ActionSpec[]>(row.actions, []), executionPolicy: policy, timeZone: row.time_zone,
    enabled: Boolean(row.enabled), confirmationRequired: Boolean(row.confirmation_required), version: row.version,
    templateKey: row.template_key, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

async function partnerOf(env: Env, coupleId: string, userId: string): Promise<string | null> {
  const row = await first<{ user_id: string }>(env, "SELECT user_id FROM couple_members WHERE couple_id=? AND user_id<>? AND status='active' LIMIT 1", coupleId, userId);
  return row?.user_id ?? null;
}

/* ---------------------------------------------------------------- Permissions --------------------------------- */

export interface RulePermissionRow {
  permission_key: string; status: string; revoked_at: number | null; granted_by: string | null; approved_by: string | null;
  approved_at: number | null; granted_at: number;
}

export async function listRulePermissions(env: Env, ruleId: string): Promise<RulePermissionRow[]> {
  return all<RulePermissionRow>(env, 'SELECT permission_key,status,revoked_at,granted_by,approved_by,approved_at,granted_at FROM automation_permissions WHERE rule_id=? ORDER BY permission_key', ruleId);
}

/** Creates/updates permission grants. Sensitive shared-scope permissions stay pending until the spouse approves. */
export async function syncRulePermissions(env: Env, rule: AutomationRuleDefinition, options: { resetSensitive?: boolean; now?: number } = {}): Promise<{ granted: string[]; pending: string[] }> {
  const validation = validateAutomationRule(rule);
  const now = options.now ?? Date.now();
  const unique = [...new Set(validation.requiredPermissions)];
  const granted: string[] = []; const pending: string[] = [];
  for (const permission of unique) {
    const sensitiveShared = rule.scope === 'shared' && SHARED_SENSITIVE_PERMISSIONS.includes(permission);
    const existing = await first<RulePermissionRow>(env, 'SELECT permission_key,status,revoked_at,granted_by,approved_by,approved_at,granted_at FROM automation_permissions WHERE rule_id=? AND permission_key=?', rule.id, permission);
    if (sensitiveShared) {
      if (existing && existing.status === 'granted' && !existing.revoked_at && !options.resetSensitive) { granted.push(permission); continue; }
      await run(env, `INSERT INTO automation_permissions (id,rule_id,permission_key,status,requested_by,granted_by,approved_by,granted_at,approved_at,revoked_at) VALUES (?,?,?,'pending',?,?,NULL,?,NULL,NULL)
        ON CONFLICT(rule_id,permission_key) DO UPDATE SET status='pending', requested_by=excluded.requested_by, granted_by=excluded.granted_by, approved_by=NULL, approved_at=NULL, granted_at=excluded.granted_at, revoked_at=NULL`,
        uid(), rule.id, permission, rule.ownerId, rule.ownerId, now);
      pending.push(permission);
    } else {
      await run(env, `INSERT INTO automation_permissions (id,rule_id,permission_key,status,requested_by,granted_by,approved_by,granted_at,approved_at,revoked_at) VALUES (?,?,?,'granted',?,?,?,?,?,NULL)
        ON CONFLICT(rule_id,permission_key) DO UPDATE SET status='granted', granted_by=excluded.granted_by, approved_by=COALESCE(automation_permissions.approved_by, excluded.approved_by), approved_at=COALESCE(automation_permissions.approved_at, excluded.approved_at), granted_at=excluded.granted_at, revoked_at=NULL`,
        uid(), rule.id, permission, rule.ownerId, rule.ownerId, rule.ownerId, now, now);
      granted.push(permission);
    }
  }
  // Revoke any permission no longer required by the current definition.
  for (const existing of await listRulePermissions(env, rule.id)) {
    if (!unique.includes(existing.permission_key as AutomationPermission) && existing.status !== 'revoked') {
      await run(env, "UPDATE automation_permissions SET status='revoked', revoked_at=? WHERE rule_id=? AND permission_key=?", now, rule.id, existing.permission_key);
    }
  }
  return { granted, pending };
}

/** Approves pending sensitive permissions for a shared rule. Only the spouse (not the owner) can approve. */
export async function approveRulePermissions(env: Env, input: { coupleId: string; ruleId: string; approverId: string; now?: number }): Promise<{ approved: string[]; ruleOwnerId: string }> {
  const row = await first<RuleRow>(env, 'SELECT * FROM automation_rules WHERE id=? AND couple_id=? AND deleted_at IS NULL', input.ruleId, input.coupleId);
  if (!row) throw new ApiError(404, 'not_found', 'Rule not found');
  if (row.owner_id === input.approverId) throw new ApiError(403, 'owner_cannot_self_approve', 'Your spouse needs to approve this shared rule permission');
  const member = await first<{ ok: number }>(env, "SELECT 1 AS ok FROM couple_members WHERE couple_id=? AND user_id=? AND status='active'", input.coupleId, input.approverId);
  if (!member) throw new ApiError(403, 'forbidden', 'Not a member of this couple space');
  const pending = await all<{ permission_key: string }>(env, "SELECT permission_key FROM automation_permissions WHERE rule_id=? AND status='pending' AND revoked_at IS NULL", input.ruleId);
  const now = input.now ?? Date.now();
  for (const p of pending) {
    await run(env, "UPDATE automation_permissions SET status='granted', approved_by=?, approved_at=? WHERE rule_id=? AND permission_key=?", input.approverId, now, input.ruleId, p.permission_key);
  }
  return { approved: pending.map((p) => p.permission_key), ruleOwnerId: row.owner_id };
}

/* ---------------------------------------------------------------- Outbox ------------------------------------ */

export interface EmitEventInput {
  type: DomainEventType; coupleId: string; aggregateId: string; aggregateType?: string;
  actorId?: string | null; ownerId?: string | null; scope?: 'personal' | 'shared'; visibility?: 'private' | 'shared';
  payload?: Record<string, unknown>; occurredAt?: number; id?: string; depth?: number; causationId?: string | null;
  correlationId?: string | null; causationChain?: string[]; dispatch?: boolean;
}

export async function enqueueLifeEvent(env: Env, input: EmitEventInput): Promise<{ event: DomainEvent; inserted: boolean }> {
  const event = createDomainEvent({
    id: input.id, type: input.type, coupleId: input.coupleId, aggregateId: input.aggregateId, aggregateType: input.aggregateType,
    actorId: input.actorId ?? null, ownerId: input.ownerId ?? input.actorId ?? null, scope: input.scope ?? 'shared',
    visibility: input.visibility ?? (input.scope === 'personal' ? 'private' : 'shared'), payload: input.payload ?? {},
    occurredAt: input.occurredAt ?? Date.now(), depth: input.depth ?? 0, causationId: input.causationId ?? null,
    correlationId: input.correlationId ?? input.id ?? null, causationChain: input.causationChain ?? [],
  });
  const res = await run(env, `INSERT OR IGNORE INTO domain_event_outbox
    (id,couple_id,event_type,event_version,occurred_at,actor_id,owner_id,scope,visibility,aggregate_type,aggregate_id,payload,depth,causation_id,correlation_id,causation_chain,status,attempts,available_at,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pending',0,?,?)`,
    event.id, event.coupleId, event.type, event.v, event.occurredAt, event.actorId, event.ownerId, event.scope, event.visibility,
    event.aggregateType, event.aggregateId, JSON.stringify(event.payload), event.depth, event.causationId, event.correlationId,
    JSON.stringify(event.causationChain), event.occurredAt, event.occurredAt);
  return { event, inserted: Boolean(res.meta.changes) };
}

/**
 * Emits a domain event and, when enabled rules listen for it, processes the couple's outbox
 * synchronously (bounded). Failures never break the originating user action. Cron also drains
 * pending events for reliability.
 */
export async function emitLifeEvent(env: Env, input: EmitEventInput): Promise<{ event: DomainEvent; inserted: boolean; dispatched: { processed: number; executed: number } }> {
  const enqueued = await enqueueLifeEvent(env, input);
  let dispatched = { processed: 0, executed: 0 };
  if (enqueued.inserted && input.dispatch !== false) {
    const triggers = automationTriggers.filter((t) => t.eventType === input.type).map((t) => t.key);
    if (triggers.length) {
      const listeners = await first<{ n: number }>(env, `SELECT COUNT(*) AS n FROM automation_rules WHERE couple_id=? AND enabled=1 AND deleted_at IS NULL AND trigger_type IN (${triggers.map(() => '?').join(',')})`, input.coupleId, ...triggers);
      if ((listeners?.n ?? 0) > 0) {
        try { dispatched = await processEventOutbox(env, { coupleId: input.coupleId, eventId: enqueued.event.id, now: input.occurredAt ?? Date.now(), limit: 1 }); }
        catch (error) { console.error(JSON.stringify({ job: 'life_automation_dispatch', error: error instanceof Error ? error.name : 'unknown' })); }
      }
    }
  }
  return { ...enqueued, dispatched };
}

interface OutboxRow {
  id: string; couple_id: string; event_type: string; occurred_at: number; actor_id: string | null; owner_id: string | null;
  scope: string; visibility: string; aggregate_type: string; aggregate_id: string; payload: string; depth: number;
  causation_id: string | null; correlation_id: string | null; causation_chain: string; status: string; attempts: number; available_at: number;
}

function eventFromOutbox(row: OutboxRow): DomainEvent {
  return {
    id: row.id, v: 1, type: row.event_type as DomainEventType, occurredAt: row.occurred_at, coupleId: row.couple_id,
    actorId: row.actor_id, ownerId: row.owner_id, scope: row.scope === 'personal' ? 'personal' : 'shared',
    visibility: row.visibility === 'private' ? 'private' : 'shared', aggregateType: row.aggregate_type,
    aggregateId: row.aggregate_id, payload: parseJson<Record<string, unknown>>(row.payload, {}), depth: row.depth,
    causationId: row.causation_id, correlationId: row.correlation_id, causationChain: parseJson<string[]>(row.causation_chain, []),
  };
}

function localDayBoundsIso(now: number, timeZone: string): { date: string; startMs: number } {
  const parts = utcToZonedParts(now, timeZone);
  const date = `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
  const startMs = zonedTimeToUtc(parts.year, parts.month, parts.day, 0, 0, timeZone);
  return { date, startMs };
}

export interface ProcessOutboxOptions { coupleId?: string; eventId?: string; now?: number; limit?: number }
export interface ProcessOutboxResult { processed: number; executed: number }

/**
 * Drains pending outbox events in bounded batches. Each event is claimed atomically, evaluated
 * against enabled rules with execution-time permission checks, and actions are idempotent.
 */
export async function processEventOutbox(env: Env, options: ProcessOutboxOptions = {}): Promise<ProcessOutboxResult> {
  const now = options.now ?? Date.now();
  const limit = Math.min(Math.max(options.limit ?? 25, 1), 100);
  const where = ["status='pending'", 'available_at<=?']; const args: unknown[] = [now];
  if (options.coupleId) { where.push('couple_id=?'); args.push(options.coupleId); }
  if (options.eventId) { where.push('id=?'); args.push(options.eventId); }
  const rows = await all<OutboxRow>(env, `SELECT * FROM domain_event_outbox WHERE ${where.join(' AND ')} ORDER BY occurred_at, id LIMIT ?`, ...args, limit);
  let processed = 0; let executed = 0;
  for (const row of rows) {
    const claim = await run(env, "UPDATE domain_event_outbox SET status='processing', locked_at=?, attempts=attempts+1 WHERE id=? AND status='pending'", now, row.id);
    if (!claim.meta.changes) continue;
    try {
      const couple = await first<{ status: string }>(env, 'SELECT status FROM couples WHERE id=?', row.couple_id);
      if (!couple || couple.status !== 'active') {
        await run(env, "UPDATE domain_event_outbox SET status='cancelled', processed_at=?, last_error='couple_inactive' WHERE id=?", now, row.id);
        continue;
      }
      const event = eventFromOutbox(row);
      if (!isDomainEvent(event)) {
        await run(env, "UPDATE domain_event_outbox SET status='failed', last_error='invalid_event' WHERE id=?", row.id);
        continue;
      }
      const rules = await all<RuleRow>(env, 'SELECT * FROM automation_rules WHERE couple_id=? AND enabled=1 AND deleted_at IS NULL ORDER BY created_at', row.couple_id);
      let matchedAny = false;
      for (const ruleRow of rules) {
        const isOwner = ruleRow.owner_id === event.actorId || ruleRow.owner_id === event.ownerId;
        if (!isOwner && ruleRow.scope !== 'shared') continue;
        if (ruleRow.scope === 'shared' && (event.scope !== 'shared' || event.visibility !== 'shared')) continue;
        const trigger = automationTriggerByEvent[event.type];
        if (!trigger || ruleRow.trigger_type !== trigger.key) continue;
        if (trigger.ownerOnlyPrivate && ruleRow.scope === 'shared' && !isOwner) continue;
        try {
          const executionId = await evaluateRuleForEvent(env, ruleRow, event, now);
          if (executionId) { matchedAny = true; const ex = await first<{ status: string; actions_executed: number }>(env, 'SELECT status,actions_executed FROM automation_executions WHERE id=?', executionId); if (ex && ex.actions_executed > 0) executed++; }
        } catch (error) {
          console.error(JSON.stringify({ job: 'life_automation_rule', ruleId: ruleRow.id, error: error instanceof Error ? error.name : 'unknown' }));
        }
      }
      await run(env, "UPDATE domain_event_outbox SET status='processed', processed_at=?, last_error=NULL WHERE id=?", now, row.id);
      processed++;
      void matchedAny;
    } catch (error) {
      const attempts = row.attempts + 1;
      const message = error instanceof Error ? error.name : 'dispatch_error';
      if (attempts >= 3) await run(env, "UPDATE domain_event_outbox SET status='dead_letter', last_error=? WHERE id=?", message, row.id);
      else await run(env, "UPDATE domain_event_outbox SET status='pending', available_at=?, last_error=? WHERE id=?", now + attempts * 60_000, message, row.id);
      console.error(JSON.stringify({ job: 'life_outbox_event', eventId: row.id, error: message }));
    }
  }
  return { processed, executed };
}

async function evaluateRuleForEvent(env: Env, ruleRow: RuleRow, event: DomainEvent, now: number): Promise<string | null> {
  const rule = ruleFromRow(ruleRow);
  const validation = validateAutomationRule(rule);
  if (!validation.valid) return null;
  const ownerActive = await first<{ ok: number }>(env, "SELECT 1 AS ok FROM couple_members WHERE couple_id=? AND user_id=? AND status='active'", ruleRow.couple_id, ruleRow.owner_id);
  const permissions = await listRulePermissions(env, rule.id);
  const grantedPermissions = permissions.filter((p) => p.status === 'granted' && !p.revoked_at).map((p) => p.permission_key);
  const { startMs } = localDayBoundsIso(now, rule.timeZone || 'UTC');
  const runs = await first<{ n: number }>(env, 'SELECT COUNT(*) AS n FROM automation_executions WHERE rule_id=? AND matched=1 AND created_at>=?', rule.id, startMs);
  const last = await first<{ last_run: number | null }>(env, 'SELECT MAX(completed_at) AS last_run FROM automation_executions WHERE rule_id=? AND matched=1 AND status IN (\'completed\',\'undone\')', rule.id);
  const parts = utcToZonedParts(event.occurredAt, rule.timeZone || 'UTC');
  const dayOfWeek = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
  const fields: Record<string, unknown> = {
    ...event.payload,
    dayOfWeek, localHour: parts.hour,
    sharedVisibility: event.scope === 'shared' && event.visibility === 'shared',
    relatedRecordExists: event.payload.relatedRecordExists ?? false,
  };
  const ctx = {
    fields, enabled: rule.enabled, runsToday: runs?.n ?? 0, workflowDepth: event.depth,
    chainRuleIds: event.causationChain, lastRunAt: last?.last_run ?? null, now,
    grantedPermissions, ownerActive: Boolean(ownerActive?.ok),
  };
  const evaluation = evaluateAutomationRule(rule, event, ctx);
  if (evaluation.skippedReason === 'trigger_mismatch') return null;
  const executionId = uid();
  const chain = [...new Set([...event.causationChain, rule.id])];
  const requiresConfirmation = evaluation.matched && evaluation.actions.some((a) => a.requiresConfirmation);
  const status = !evaluation.matched ? 'skipped' : requiresConfirmation ? 'pending_confirmation' : 'running';
  const inserted = await run(env, `INSERT OR IGNORE INTO automation_executions
    (id,couple_id,rule_id,rule_version,owner_id,event_id,event_type,event_scope,status,skip_reason,matched,actions_planned,actions_executed,actions_failed,confirmation_required,depth,correlation_id,causation_chain,started_at,completed_at,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0,0,?,?,?,?,?,?,?,?)`,
    executionId, ruleRow.couple_id, rule.id, rule.version, rule.ownerId, event.id, event.type, event.scope, status,
    evaluation.skippedReason ?? null, evaluation.matched ? 1 : 0, evaluation.actions.length, requiresConfirmation ? 1 : 0,
    event.depth, event.correlationId, JSON.stringify(chain), evaluation.matched ? now : null,
    evaluation.matched ? null : now, now, now);
  if (!inserted.meta.changes) return null;
  if (!evaluation.matched) {
    await publish(env, ruleRow.couple_id, 'automation.execution.completed', rule.ownerId, { executionId, skipped: true });
    return executionId;
  }
  if (requiresConfirmation) {
    await insertPendingSteps(env, executionId, evaluation.actions, now);
    await addAutomationInboxItem(env, {
      coupleId: ruleRow.couple_id, recipientId: rule.ownerId, kind: 'automation_confirmation',
      title: `Confirm automation: ${rule.name.slice(0, 100)}`, route: '/future/automation',
      sourceType: 'automation_execution', sourceId: executionId, metadata: { ruleId: rule.id, executionId },
    });
    await publish(env, ruleRow.couple_id, 'automation.execution.confirmation', rule.ownerId, { executionId, ruleId: rule.id });
    return executionId;
  }
  await run(env, "UPDATE automation_executions SET status='running', started_at=? WHERE id=?", now, executionId);
  const result = await executePlannedActions(env, { executionId, rule, event, actions: evaluation.actions, chain, now });
  await publish(env, ruleRow.couple_id, result.failed > 0 && result.executed === 0 ? 'automation.execution.failed' : 'automation.execution.completed', rule.ownerId, { executionId, ruleId: rule.id, executed: result.executed, failed: result.failed });
  return executionId;
}

async function insertPendingSteps(env: Env, executionId: string, actions: PlannedAction[], now: number): Promise<void> {
  for (const [index, action] of actions.entries()) {
    await run(env, `INSERT INTO automation_execution_steps (id,execution_id,position,action_type,status,requires_confirmation,undo_supported,undo_data,created_at)
      VALUES (?,?,?,?,'pending',?,?, '{}',?)`, uid(), executionId, index, action.type, action.requiresConfirmation ? 1 : 0, action.reversible ? 1 : 0, now);
  }
}

async function addAutomationInboxItem(env: Env, input: {
  coupleId: string; recipientId: string; kind: string; title: string; body?: string | null; route?: string | null;
  sourceType?: string | null; sourceId?: string | null; metadata?: Record<string, unknown>; priority?: string;
}): Promise<string> {
  const id = uid();
  await run(env, `INSERT INTO life_activity_items (id,couple_id,recipient_id,actor_id,kind,title,route,source_type,source_id,status,priority,metadata,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,'unread',?,?,?)`,
    id, input.coupleId, input.recipientId, null, input.kind, input.title.slice(0, 200), input.route ?? null, input.sourceType ?? 'automation', input.sourceId ?? null, input.priority ?? 'normal', JSON.stringify(input.metadata ?? {}), Date.now());
  return id;
}

interface ActionExecutionResult { executed: number; failed: number; skipped: number }

function ruleDate(rule: AutomationRuleDefinition, offsetDays: number): string {
  const today = localDateString(Date.now(), rule.timeZone || 'UTC');
  return offsetDays ? addRecurringPeriod(today, 'custom_days', 1, offsetDays) : today;
}

function localDateTime(rule: AutomationRuleDefinition, dateIso: string, timeOfDay: string | undefined, fallback: string): number {
  const [y, m, d] = dateIso.split('-').map(Number) as [number, number, number];
  const [h, min] = (timeOfDay && /^\d{2}:\d{2}$/.test(timeOfDay) ? timeOfDay : fallback).split(':').map(Number) as [number, number];
  return zonedTimeToUtc(y, m, d, Math.min(23, Math.max(0, h ?? fallback.split(':').map(Number)[0] ?? 9)), min ?? 0, rule.timeZone || 'UTC');
}

interface ExecuteContext {
  executionId: string; rule: AutomationRuleDefinition; event: DomainEvent; chain: string[]; now: number;
}

/** Executes a planned action list, records each step, and applies bounded safety checks. */
async function executePlannedActions(env: Env, ctx: ExecuteContext & { actions: PlannedAction[] }): Promise<ActionExecutionResult> {
  const { executionId, rule, event, actions, now } = ctx;
  const coupleId = event.coupleId;
  const partnerId = rule.scope === 'shared' ? await partnerOf(env, coupleId, rule.ownerId) : null;
  const permissions = await listRulePermissions(env, rule.id);
  const granted = new Set(permissions.filter((p) => p.status === 'granted' && !p.revoked_at).map((p) => p.permission_key));
  let executed = 0; let failed = 0; let skipped = 0;
  // Existing steps may have been created for pending confirmation; align by position.
  const existingSteps = await all<{ id: string; position: number; status: string }>(env, 'SELECT id,position,status FROM automation_execution_steps WHERE execution_id=? ORDER BY position', executionId);
  for (const [index, action] of actions.entries()) {
    const step = existingSteps.find((s) => s.position === index);
    const stepId = step?.id ?? uid();
    if (!step) {
      await run(env, 'INSERT INTO automation_execution_steps (id,execution_id,position,action_type,status,requires_confirmation,undo_supported,undo_data,created_at) VALUES (?,?,?,?,\'pending\',?,?, \'{}\',?)',
        stepId, executionId, index, action.type, action.requiresConfirmation ? 1 : 0, action.reversible ? 1 : 0, now);
    }
    if (!granted.has(action.permission)) {
      await run(env, "UPDATE automation_execution_steps SET status='skipped', result_summary=?, error_code='permission_revoked' WHERE id=?", 'Permission not granted at execution time', stepId);
      skipped++;
      continue;
    }
    try {
      const outcome = await executeSingleAction(env, { ...ctx, action, partnerId });
      if (outcome.skipped) {
        await run(env, "UPDATE automation_execution_steps SET status='skipped', target_type=?, target_id=?, result_summary=?, undo_supported=?, undo_data=?, executed_at=? WHERE id=?",
          outcome.targetType ?? null, outcome.targetId ?? null, outcome.summary, outcome.undoSupported ? 1 : 0, JSON.stringify(outcome.undoData ?? {}), now, stepId);
        skipped++;
      } else {
        await run(env, "UPDATE automation_execution_steps SET status='executed', target_type=?, target_id=?, result_summary=?, undo_supported=?, undo_data=?, executed_at=? WHERE id=?",
          outcome.targetType ?? null, outcome.targetId ?? null, outcome.summary, outcome.undoSupported ? 1 : 0, JSON.stringify(outcome.undoData ?? {}), now, stepId);
        executed++;
      }
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'action_failed';
      await run(env, "UPDATE automation_execution_steps SET status='failed', error_code=?, result_summary=?, executed_at=? WHERE id=?", code, error instanceof Error ? error.message.slice(0, 200) : 'Action failed', now, stepId);
      failed++;
    }
  }
  const status = failed > 0 && executed === 0 ? 'failed' : 'completed';
  await run(env, 'UPDATE automation_executions SET status=?, actions_executed=?, actions_failed=?, actions_planned=?, completed_at=?, updated_at=?, error_code=? WHERE id=?',
    status, executed, failed, actions.length, now, now, failed > 0 ? 'partial_failure' : null, executionId);
  void skipped;
  return { executed, failed, skipped };
}

interface ActionResult { skipped?: boolean; targetType?: string | null; targetId?: string | null; summary: string; undoSupported: boolean; undoData?: Record<string, unknown> }

async function executeSingleAction(env: Env, input: ExecuteContext & { action: PlannedAction; partnerId: string | null }): Promise<ActionResult> {
  const { action, rule, event, now, partnerId, executionId } = input;
  const cfg = action.config as Record<string, unknown>;
  const coupleId = event.coupleId; const ownerId = rule.ownerId;
  const personal = rule.scope === 'personal';
  const scope = personal ? 'personal' : 'shared';
  const visibility = personal ? 'private' : 'shared';
  switch (action.type) {
    case 'create_task': {
      const id = uid();
      const dueDate = cfg.dueInDays !== undefined && cfg.dueInDays !== null ? ruleDate(rule, Number(cfg.dueInDays)) : null;
      await run(env, `INSERT INTO shared_tasks (id,couple_id,title,description,notes,created_at,updated_at,category,priority,scope,visibility,created_by,updated_by,status,due_date,position,version)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'open',?,0,1)`,
        id, coupleId, String(cfg.title ?? rule.name).slice(0, 160), `Created by automation: ${rule.name}`.slice(0, 300), null, now, now,
        String(cfg.category ?? 'general').slice(0, 40), ['low', 'normal', 'high'].includes(String(cfg.priority)) ? String(cfg.priority) : 'normal', scope, visibility, ownerId, ownerId, dueDate);
      if (cfg.assignTo === 'partner_request' && partnerId) {
        await run(env, "INSERT INTO task_assignments (id,task_id,couple_id,from_user_id,to_user_id,status,note,created_at,updated_at) VALUES (?,?,?,?,?,'requested',?,?,?)",
          uid(), id, coupleId, ownerId, partnerId, `Suggested by automation: ${rule.name}`.slice(0, 200), now, now);
        await addActivity(env, {
          coupleId, recipientId: partnerId, actorId: ownerId, kind: 'task_assigned', title: `A task was suggested for you: ${String(cfg.title ?? '').slice(0, 100)}`,
          route: '/future/tasks', sourceType: 'task_assignment', sourceId: id, notifyCategory: 'life_task', publishType: 'task.assignment.requested',
        });
      }
      if (visibility === 'shared') await publish(env, coupleId, 'task.created', ownerId, { taskId: id });
      return { targetType: 'task', targetId: id, summary: `Created task “${String(cfg.title ?? '').slice(0, 80)}”`, undoSupported: true, undoData: { taskId: id } };
    }
    case 'create_draft_event': {
      const tz = rule.timeZone || 'UTC';
      const calendarId = await ensureDefaultCalendar(env, coupleId, ownerId, tz);
      const id = uid();
      const date = ruleDate(rule, Number(cfg.startsInDays ?? 1));
      const startAt = localDateTime(rule, date, typeof cfg.timeOfDay === 'string' ? cfg.timeOfDay : undefined, '10:00');
      const endAt = startAt + Math.max(15, Math.min(1440, Number(cfg.durationMinutes ?? 60))) * 60_000;
      await run(env, `INSERT INTO calendar_events (id,couple_id,calendar_id,owner_id,created_by,updated_by,title,description,starts_at,ends_at,all_day,time_zone,location,category,custom_category,color,visibility,source,status,version,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,0,?,NULL,?,NULL,NULL,'private','noor','tentative',1,?,?)`,
        id, coupleId, calendarId, ownerId, ownerId, ownerId, String(cfg.title ?? rule.name).slice(0, 160),
        'Draft created by an automation rule. Confirm details before sharing with your spouse.', startAt, endAt, tz,
        String(cfg.category ?? 'shared').slice(0, 40), now, now);
      return { targetType: 'calendar_draft', targetId: id, summary: `Created a private draft event “${String(cfg.title ?? '').slice(0, 80)}” (unconfirmed)`, undoSupported: true, undoData: { eventId: id } };
    }
    case 'create_reminder': {
      const id = uid();
      const category = REMINDER_CATEGORIES.has(String(cfg.category)) ? String(cfg.category) : 'task';
      const date = ruleDate(rule, Number(cfg.offsetDays ?? 0));
      const dueAt = localDateTime(rule, date, typeof cfg.timeOfDay === 'string' ? cfg.timeOfDay : undefined, '09:00');
      await run(env, `INSERT INTO life_reminders (id,couple_id,owner_id,created_by,title,body,category,source_type,source_id,kind,due_at,time_zone,status,next_trigger_at,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,'automation',?,'one_time',?,?,'active',?,?,?)`,
        id, coupleId, ownerId, ownerId, String(cfg.title ?? rule.name).slice(0, 160), cfg.body ? String(cfg.body).slice(0, 500) : `Created by automation: ${rule.name}`.slice(0, 500),
        category, executionId, dueAt, rule.timeZone || 'UTC', Math.max(now, dueAt), now, now);
      return { targetType: 'reminder', targetId: id, summary: `Created reminder “${String(cfg.title ?? '').slice(0, 80)}”`, undoSupported: true, undoData: { reminderId: id } };
    }
    case 'add_shopping_item': {
      const list = await ensureDefaultShoppingList(env, coupleId, rule.timeZone || 'UTC');
      const name = String(cfg.name ?? '').trim();
      if (!name) return { skipped: true, summary: 'Shopping item name was empty', undoSupported: false };
      const normalized = normalizeItemName(name);
      const existing = await first<{ id: string }>(env, 'SELECT id FROM shopping_list_items WHERE list_id=? AND couple_id=? AND normalized_name=? AND checked=0 AND deleted_at IS NULL LIMIT 1', list.id, coupleId, normalized);
      if (existing) return { skipped: true, targetType: 'shopping_item', targetId: existing.id, summary: `Skipped duplicate shopping item “${name.slice(0, 80)}” already on the list`, undoSupported: false };
      const maxPos = await first<{ p: number | null }>(env, 'SELECT MAX(position) AS p FROM shopping_list_items WHERE list_id=?', list.id);
      const id = uid();
      await run(env, `INSERT INTO shopping_list_items (id,list_id,couple_id,name,normalized_name,category,quantity,unit,position,source,source_ref,created_by,updated_by,created_at,updated_at,version)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`,
        id, list.id, coupleId, name, normalized, classifyProduct(name), cfg.quantity !== undefined ? Number(cfg.quantity) : null,
        cfg.unit ? String(cfg.unit).slice(0, 30) : null, (maxPos?.p ?? -1) + 1, 'template', `automation:${executionId}`, ownerId, ownerId, now, now);
      await publish(env, coupleId, 'shopping.item.added', ownerId, { itemId: id, listId: list.id });
      return { targetType: 'shopping_item', targetId: id, summary: `Added “${name.slice(0, 80)}” to ${list.name}`, undoSupported: true, undoData: { itemId: id, listId: list.id } };
    }
    case 'create_checklist': {
      const taskId = uid();
      const items = Array.isArray(cfg.items) ? cfg.items.map(String).slice(0, 30) : [];
      await run(env, `INSERT INTO shared_tasks (id,couple_id,title,description,notes,created_at,updated_at,category,priority,scope,visibility,created_by,updated_by,status,position,version)
        VALUES (?,?,?,?,?,?,?,'checklist','normal',?,?,?,?,'open',0,1)`,
        taskId, coupleId, String(cfg.title ?? 'Checklist').slice(0, 160), `Checklist created by automation: ${rule.name}`.slice(0, 300), null, now, now, scope, visibility, ownerId, ownerId);
      for (const [i, item] of items.entries()) {
        await run(env, 'INSERT INTO task_checklist_items (id,task_id,couple_id,title,done,position,created_at,updated_at) VALUES (?,?,?,?,0,?,?,?)', uid(), taskId, coupleId, item.slice(0, 200), i, now, now);
      }
      if (visibility === 'shared') await publish(env, coupleId, 'task.created', ownerId, { taskId });
      return { targetType: 'task', targetId: taskId, summary: `Created checklist “${String(cfg.title ?? '').slice(0, 80)}” with ${items.length} item${items.length === 1 ? '' : 's'}`, undoSupported: true, undoData: { taskId } };
    }
    case 'update_project_milestone': {
      const projectId = String(cfg.projectId ?? event.payload.projectId ?? '');
      const project = projectId ? await first<{ id: string; title: string; visibility: string; owner_id: string | null }>(env, 'SELECT id,title,visibility,owner_id FROM life_projects WHERE id=? AND couple_id=? AND deleted_at IS NULL', projectId, coupleId) : null;
      if (!project || (project.visibility === 'private' && project.owner_id !== ownerId)) return { skipped: true, summary: 'No authorized shared project matched — nothing updated', undoSupported: false };
      if (String(cfg.mode ?? (cfg.title ? 'create' : 'mark_ready')) === 'create') {
        const msId = uid();
        await run(env, 'INSERT INTO project_milestones (id,project_id,couple_id,title,due_date,status,position,created_at,updated_at,version) VALUES (?,?,?,?,NULL,\'pending\',(SELECT COALESCE(MAX(position),-1)+1 FROM project_milestones WHERE project_id=?),?,?,1)',
          msId, project.id, coupleId, String(cfg.title ?? 'Next milestone').slice(0, 200), project.id, now, now);
        await run(env, 'INSERT INTO project_history (id,project_id,couple_id,actor_id,event_type,summary,created_at) VALUES (?,?,?,?,?,?,?)', uid(), project.id, coupleId, ownerId, 'milestone.created_by_automation', `Automation added milestone: ${String(cfg.title ?? '').slice(0, 100)}`, now);
        return { targetType: 'project_milestone', targetId: msId, summary: `Added milestone to “${project.title.slice(0, 80)}”`, undoSupported: true, undoData: { projectId: project.id, milestoneId: msId, mode: 'create' } };
      }
      const ms = await first<{ id: string; title: string; status: string }>(env, "SELECT id,title,status FROM project_milestones WHERE project_id=? AND status IN ('pending','blocked') AND deleted_at IS NULL ORDER BY position LIMIT 1", project.id);
      if (!ms) return { skipped: true, summary: 'No open milestone to mark ready', undoSupported: false };
      await run(env, "UPDATE project_milestones SET status='in_progress', updated_at=?, version=version+1 WHERE id=?", now, ms.id);
      await run(env, 'INSERT INTO project_history (id,project_id,couple_id,actor_id,event_type,summary,created_at) VALUES (?,?,?,?,?,?,?)', uid(), project.id, coupleId, ownerId, 'milestone.updated_by_automation', `Automation marked milestone ready: ${ms.title.slice(0, 100)}`, now);
      return { targetType: 'project_milestone', targetId: ms.id, summary: `Marked “${ms.title.slice(0, 80)}” as in progress`, undoSupported: true, undoData: { projectId: project.id, milestoneId: ms.id, previousStatus: ms.status, mode: 'update' } };
    }
    case 'generate_meal_plan_suggestion': {
      const inboxId = await addAutomationInboxItem(env, { coupleId, recipientId: ownerId, kind: 'meal_suggestion', title: 'Meal plan suggestion is ready', body: `Suggested ${Number(cfg.days ?? 7)} day plan — review before adding anything.`, route: '/future/meal-recommendations', sourceType: 'automation', sourceId: executionId, metadata: { ruleId: rule.id, days: Number(cfg.days ?? 7) } });
      return { targetType: 'activity_item', targetId: inboxId, summary: 'Added a meal plan suggestion to your inbox (nothing was booked or overwritten)', undoSupported: true, undoData: { activityId: inboxId } };
    }
    case 'generate_planning_summary': {
      const scopeName = ['daily', 'weekly', 'monthly'].includes(String(cfg.scope)) ? String(cfg.scope) : 'weekly';
      const routeMap: Record<string, string> = { daily: '/future/planner', weekly: '/future/weekly-review', monthly: '/future/review' };
      const inboxId = await addAutomationInboxItem(env, { coupleId, recipientId: ownerId, kind: 'planning_summary', title: `Your ${scopeName} planning summary is ready`, route: routeMap[scopeName], sourceType: 'automation', sourceId: executionId, metadata: { ruleId: rule.id, scope: scopeName } });
      return { targetType: 'activity_item', targetId: inboxId, summary: `Added a ${scopeName} planning summary link to your inbox`, undoSupported: true, undoData: { activityId: inboxId } };
    }
    case 'add_to_activity_inbox': {
      const inboxId = await addAutomationInboxItem(env, { coupleId, recipientId: ownerId, kind: 'automation_suggestion', title: String(cfg.title ?? rule.name).slice(0, 180), body: cfg.body ? String(cfg.body).slice(0, 500) : null, route: typeof cfg.route === 'string' ? cfg.route : '/future/overview', sourceType: 'automation', sourceId: executionId, metadata: { ruleId: rule.id } });
      return { targetType: 'activity_item', targetId: inboxId, summary: `Added “${String(cfg.title ?? '').slice(0, 80)}” to your inbox`, undoSupported: true, undoData: { activityId: inboxId } };
    }
    case 'suggest_shared_activity': {
      const ids: string[] = [];
      const inboxId = await addAutomationInboxItem(env, { coupleId, recipientId: ownerId, kind: 'shared_activity_suggestion', title: String(cfg.title ?? 'A shared activity idea').slice(0, 180), body: `${Number(cfg.durationMinutes ?? 60)} minutes${cfg.withinDays ? ` · within ${Number(cfg.withinDays)} days` : ''} — suggestion only, nothing was booked.`, route: '/future/plan-together', sourceType: 'automation', sourceId: executionId, metadata: { ruleId: rule.id, durationMinutes: Number(cfg.durationMinutes ?? 60), withinDays: Number(cfg.withinDays ?? 7) } });
      ids.push(inboxId);
      if (rule.scope === 'shared' && partnerId && partnerId !== ownerId) {
        const partnerInboxId = await addAutomationInboxItem(env, { coupleId, recipientId: partnerId, kind: 'shared_activity_suggestion', title: 'A shared activity idea is ready to review', body: 'Open Together Time to see the suggestion. Nothing has been booked automatically.', route: '/future/plan-together', sourceType: 'automation', sourceId: executionId, metadata: { ruleId: rule.id, sourceExecutionId: executionId } });
        ids.push(partnerInboxId);
      }
      return { targetType: 'activity_item', targetId: inboxId, summary: `Suggested shared activity “${String(cfg.title ?? '').slice(0, 80)}” (not booked)`, undoSupported: true, undoData: { activityIds: ids } };
    }
    case 'create_draft_recurring_expense': {
      const id = uid();
      const amountMinor = Number(cfg.amountMinor ?? 0);
      if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new ApiError(400, 'validation_failed', 'Draft recurring expense amount must be positive minor units');
      const currency = typeof cfg.currency === 'string' && /^[A-Z]{3}$/.test(cfg.currency) ? cfg.currency : 'USD';
      const frequency = ['weekly', 'biweekly', 'monthly', 'quarterly', 'semiannual', 'annual'].includes(String(cfg.frequency)) ? String(cfg.frequency) : 'monthly';
      const dueDate = ruleDate(rule, Number(cfg.dueInDays ?? 7));
      await run(env, `INSERT INTO recurring_expenses (id,couple_id,owner_id,title,amount_minor,currency,frequency,next_due_date,category,visibility,reminder_enabled,notes,status,created_by,created_at,updated_at,version)
        VALUES (?,?,?,?,?,?,?,?,'other',?,0,?,'paused',?,?,?,1)`,
        id, coupleId, ownerId, String(cfg.title ?? 'Draft recurring expense').slice(0, 140), amountMinor, currency, frequency, dueDate,
        rule.scope === 'shared' && event.visibility === 'shared' ? 'shared' : 'private',
        `Draft created by automation “${rule.name}”. Review and activate it yourself — nothing is paid automatically.`.slice(0, 500), ownerId, now, now);
      return { targetType: 'recurring_expense_draft', targetId: id, summary: `Created paused draft recurring expense “${String(cfg.title ?? '').slice(0, 80)}” for review`, undoSupported: true, undoData: { recurringId: id } };
    }
    case 'open_planning_workflow': {
      const workflow = ['weekly_review', 'meal_plan', 'budget_review', 'trip_plan', 'ramadan_prep'].includes(String(cfg.workflow)) ? String(cfg.workflow) : 'weekly_review';
      const defaultRoutes: Record<string, string> = { weekly_review: '/future/weekly-review', meal_plan: '/future/meals', budget_review: '/future/budget-review', trip_plan: '/future/travel', ramadan_prep: '/future/autopilot' };
      const inboxId = await addAutomationInboxItem(env, { coupleId, recipientId: ownerId, kind: 'planning_workflow', title: `Open ${workflow.replaceAll('_', ' ')}`, route: typeof cfg.route === 'string' ? cfg.route : defaultRoutes[workflow]!, sourceType: 'automation', sourceId: executionId, metadata: { ruleId: rule.id, workflow } });
      return { targetType: 'activity_item', targetId: inboxId, summary: `Added shortcut to ${workflow.replaceAll('_', ' ')} workflow`, undoSupported: true, undoData: { activityId: inboxId } };
    }
    default: {
      const exhaustive: never = action.type;
      throw new ApiError(400, 'unsupported_action', `Unsupported action: ${String(exhaustive)}`);
    }
  }
}

/* ---------------------------------------------------------------- Confirm / cancel / undo --------------------- */

export async function confirmAutomationExecution(env: Env, input: { coupleId: string; userId: string; executionId: string; now?: number }): Promise<{ executionId: string; status: string; executed: number; failed: number }> {
  const now = input.now ?? Date.now();
  const ex = await first<{ id: string; couple_id: string; rule_id: string | null; rule_version: number; owner_id: string | null; event_id: string; status: string; actions_planned: number }>(env, 'SELECT * FROM automation_executions WHERE id=? AND couple_id=?', input.executionId, input.coupleId);
  if (!ex) throw new ApiError(404, 'not_found', 'Execution not found');
  if (ex.owner_id !== input.userId) throw new ApiError(403, 'forbidden', 'Only the rule owner can confirm this action');
  if (ex.status !== 'pending_confirmation') throw new ApiError(409, 'invalid_state', 'This automation is not waiting for confirmation');
  const ruleRow = ex.rule_id ? await first<RuleRow>(env, 'SELECT * FROM automation_rules WHERE id=? AND couple_id=?', ex.rule_id, ex.couple_id) : null;
  if (!ruleRow || ruleRow.deleted_at || !ruleRow.enabled) {
    await run(env, "UPDATE automation_executions SET status='cancelled', completed_at=?, updated_at=? WHERE id=?", now, now, ex.id);
    throw new ApiError(409, 'rule_inactive', 'The rule was paused or removed before confirmation');
  }
  if (ruleRow.version !== ex.rule_version) {
    await run(env, "UPDATE automation_executions SET status='cancelled', completed_at=?, updated_at=?, error_code='rule_version_changed' WHERE id=?", now, now, ex.id);
    throw new ApiError(409, 'rule_version_changed', 'The rule changed after this action was prepared. Please review and run it again.');
  }
  const rule = ruleFromRow(ruleRow);
  const ownerActive = await first<{ ok: number }>(env, "SELECT 1 AS ok FROM couple_members WHERE couple_id=? AND user_id=? AND status='active'", ex.couple_id, rule.ownerId);
  if (!ownerActive?.ok) throw new ApiError(409, 'owner_inactive', 'Rule owner is no longer active in this couple space');
  const validation = validateAutomationRule(rule);
  const permissions = await listRulePermissions(env, rule.id);
  const granted = new Set(permissions.filter((p) => p.status === 'granted' && !p.revoked_at).map((p) => p.permission_key));
  const missing = validation.requiredPermissions.filter((p) => !granted.has(p));
  if (missing.length) throw new ApiError(403, 'permission_revoked', `Required permission is not granted: ${missing.join(', ')}`);
  const outbox = await first<OutboxRow>(env, 'SELECT * FROM domain_event_outbox WHERE id=?', ex.event_id);
  if (!outbox) throw new ApiError(409, 'event_missing', 'The original event is no longer available; cancel this action instead');
  const event = eventFromOutbox(outbox);
  const planned: PlannedAction[] = rule.actions.slice(0, rule.executionPolicy.maxActionsPerRun).map((a) => {
    const def = automationActionByType[a.type]!;
    return { type: a.type, config: a.config, requiresConfirmation: true, permission: def.requiredPermission, reversible: def.reversible };
  });
  await run(env, "UPDATE automation_executions SET status='running', confirmed_at=?, confirmed_by=?, started_at=?, updated_at=? WHERE id=?", now, input.userId, now, now, ex.id);
  const result = await executePlannedActions(env, { executionId: ex.id, rule, event, actions: planned, chain: parseJson<string[]>(ex.event_id ? '[]' : '[]', []), now });
  await publish(env, ex.couple_id, result.failed > 0 && result.executed === 0 ? 'automation.execution.failed' : 'automation.execution.completed', input.userId, { executionId: ex.id, ruleId: rule.id });
  const fresh = await first<{ status: string }>(env, 'SELECT status FROM automation_executions WHERE id=?', ex.id);
  return { executionId: ex.id, status: fresh?.status ?? 'completed', executed: result.executed, failed: result.failed };
}

export async function cancelAutomationExecution(env: Env, input: { coupleId: string; userId: string; executionId: string; now?: number }): Promise<void> {
  const ex = await first<{ owner_id: string | null; status: string }>(env, 'SELECT owner_id,status FROM automation_executions WHERE id=? AND couple_id=?', input.executionId, input.coupleId);
  if (!ex) throw new ApiError(404, 'not_found', 'Execution not found');
  if (ex.owner_id !== input.userId) throw new ApiError(403, 'forbidden', 'Only the rule owner can cancel this action');
  if (!['pending_confirmation', 'queued'].includes(ex.status)) throw new ApiError(409, 'invalid_state', 'This automation cannot be cancelled now');
  const now = input.now ?? Date.now();
  await run(env, "UPDATE automation_executions SET status='cancelled', completed_at=?, updated_at=? WHERE id=?", now, now, input.executionId);
  await run(env, "UPDATE automation_execution_steps SET status='skipped', result_summary='Cancelled before execution' WHERE execution_id=? AND status='pending'", input.executionId);
}

export async function undoAutomationExecution(env: Env, input: { coupleId: string; userId: string; executionId: string; now?: number }): Promise<{ undone: number; skipped: string[]; executionId: string }> {
  const now = input.now ?? Date.now();
  const ex = await first<{ owner_id: string | null; status: string }>(env, 'SELECT owner_id,status FROM automation_executions WHERE id=? AND couple_id=?', input.executionId, input.coupleId);
  if (!ex) throw new ApiError(404, 'not_found', 'Execution not found');
  if (ex.owner_id !== input.userId) throw new ApiError(403, 'forbidden', 'Only the rule owner can undo this action');
  if (ex.status !== 'completed') throw new ApiError(409, 'invalid_state', 'Only completed executions can be undone');
  const steps = await all<{ id: string; action_type: string; status: string; target_type: string | null; target_id: string | null; undo_supported: number; undo_data: string }>(env, 'SELECT * FROM automation_execution_steps WHERE execution_id=? ORDER BY position', input.executionId);
  let undone = 0; const skipped: string[] = [];
  for (const step of steps) {
    if (step.status !== 'executed') continue;
    const data = parseJson<Record<string, unknown>>(step.undo_data, {});
    if (!step.undo_supported) { skipped.push(`${step.action_type}: not reversible automatically`); continue; }
    try {
      switch (step.target_type) {
        case 'task': {
          if (data.taskId) await run(env, "UPDATE shared_tasks SET deleted_at=?, status='cancelled', updated_at=?, version=version+1 WHERE id=? AND couple_id=?", now, now, String(data.taskId), input.coupleId);
          break;
        }
        case 'reminder': {
          if (data.reminderId) await run(env, "UPDATE life_reminders SET status='cancelled', next_trigger_at=NULL, updated_at=?, version=version+1 WHERE id=? AND couple_id=?", now, String(data.reminderId), input.coupleId);
          break;
        }
        case 'calendar_draft': {
          if (data.eventId) await run(env, "UPDATE calendar_events SET deleted_at=?, status='cancelled', updated_at=?, version=version+1 WHERE id=? AND couple_id=?", now, now, String(data.eventId), input.coupleId);
          break;
        }
        case 'shopping_item': {
          if (data.itemId) await run(env, 'UPDATE shopping_list_items SET deleted_at=?, updated_at=?, version=version+1 WHERE id=? AND couple_id=?', now, now, String(data.itemId), input.coupleId);
          break;
        }
        case 'project_milestone': {
          if (data.mode === 'create' && data.milestoneId) await run(env, 'DELETE FROM project_milestones WHERE id=? AND couple_id=?', String(data.milestoneId), input.coupleId);
          else if (data.milestoneId && data.previousStatus) await run(env, 'UPDATE project_milestones SET status=?, updated_at=?, version=version+1 WHERE id=? AND couple_id=?', String(data.previousStatus), now, String(data.milestoneId), input.coupleId);
          break;
        }
        case 'activity_item': {
          if (Array.isArray(data.activityIds)) {
            for (const id of data.activityIds) await run(env, "UPDATE life_activity_items SET status='archived', archived_at=? WHERE id=? AND couple_id=?", now, String(id), input.coupleId);
          } else if (data.activityId) await run(env, "UPDATE life_activity_items SET status='archived', archived_at=? WHERE id=? AND couple_id=?", now, String(data.activityId), input.coupleId);
          break;
        }
        case 'recurring_expense_draft': {
          if (data.recurringId) await run(env, "UPDATE recurring_expenses SET deleted_at=?, updated_at=?, version=version+1 WHERE id=? AND couple_id=? AND status='paused'", now, now, String(data.recurringId), input.coupleId);
          break;
        }
        default: skipped.push(`${step.action_type}: no automatic undo`);
      }
      await run(env, "UPDATE automation_execution_steps SET status='undone', undone_at=? WHERE id=?", now, step.id);
      undone++;
    } catch { skipped.push(`${step.action_type}: could not be undone`); }
  }
  await run(env, "UPDATE automation_executions SET status=?, updated_at=? WHERE id=?", undone > 0 ? 'undone' : 'completed', now, input.executionId);
  await publish(env, input.coupleId, 'automation.execution.completed', input.userId, { executionId: input.executionId, undone: true });
  return { undone, skipped, executionId: input.executionId };
}

/* ---------------------------------------------------------------- Autopilot --------------------------------- */

function nextRunDate(cadence: string, weekday: number | null, today: string): string {
  if (cadence === 'daily') return today;
  if (cadence === 'weekly' || cadence === 'biweekly') {
    const [y, m, d] = today.split('-').map(Number) as [number, number, number];
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const delta = ((weekday ?? dow) - dow + 7) % 7;
    const step = cadence === 'biweekly' && delta === 0 ? 14 : delta;
    return addRecurringPeriod(today, 'custom_days', 1, step);
  }
  if (cadence === 'monthly' || cadence === 'seasonal') return addRecurringPeriod(today, 'monthly', 1);
  return addRecurringPeriod(today, 'weekly', 1);
}

export interface AutopilotRow {
  id: string; couple_id: string; template_key: string | null; title: string; description: string | null; area: string;
  cadence: string; weekday: number | null; time_of_day: string; items: string; rotation_enabled: number; rotation_users: string;
  rotation_index: number; status: string; paused_until: string | null; seasonal: string | null; automation_template_keys: string;
  next_run_date: string | null; last_run_date: string | null; created_by: string | null; version: number; created_at: number; updated_at: number;
}

/** Runs one autopilot configuration for a date, creating an unassigned shared checklist task (voluntary ownership). Idempotent per day. */
export async function runAutopilotConfig(env: Env, row: AutopilotRow, runDate: string, now = Date.now()): Promise<{ ran: boolean; taskId?: string; reason?: string }> {
  if (row.status !== 'active') return { ran: false, reason: 'not_active' };
  if (row.paused_until && row.paused_until > runDate) return { ran: false, reason: 'paused_until' };
  const existing = await first<{ id: string }>(env, 'SELECT id FROM household_autopilot_runs WHERE autopilot_id=? AND run_date=?', row.id, runDate);
  if (existing) return { ran: false, reason: 'already_ran', taskId: undefined };
  const items = parseJson<Array<{ title: string; category?: string; minutes?: number }>>(row.items, []);
  const rotationUsers = parseJson<string[]>(row.rotation_users, []);
  // Workload-aware suggestion only from explicit rotation list; never auto-assigns without acceptance.
  let suggestedUserId: string | null = null;
  if (row.rotation_enabled && rotationUsers.length) suggestedUserId = rotationUsers[row.rotation_index % rotationUsers.length] ?? null;
  const taskId = uid();
  const ownerId = row.created_by ?? rotationUsers[0] ?? null;
  if (!ownerId) return { ran: false, reason: 'no_creator' };
  const title = `${row.title.slice(0, 120)}${runDate === localDateString(now, 'UTC') ? '' : ` · ${runDate}`}`.slice(0, 160);
  await run(env, `INSERT OR IGNORE INTO household_autopilot_runs (id,autopilot_id,couple_id,run_date,items_created,assigned_to,status,created_at) VALUES (?,?,?,?,?,?, 'completed', ?)`,
    uid(), row.id, row.couple_id, runDate, JSON.stringify(items.map((i) => i.title)), suggestedUserId, now);
  const runRow = await first<{ id: string }>(env, 'SELECT id FROM household_autopilot_runs WHERE autopilot_id=? AND run_date=?', row.id, runDate);
  if (!runRow) return { ran: false, reason: 'duplicate' };
  await run(env, `INSERT INTO shared_tasks (id,couple_id,title,description,notes,created_at,updated_at,category,priority,scope,visibility,created_by,updated_by,status,position,version)
    VALUES (?,?,?,?,?,?,?,'household','normal','shared','shared',?,?,'open',0,1)`,
    taskId, row.couple_id, title, `Household Autopilot checklist (${row.area}). Items are suggestions you can edit or skip.`, suggestedUserId ? 'Suggested volunteer: see task metadata; ownership is voluntary.' : null, now, now, ownerId, ownerId);
  for (const [i, item] of items.slice(0, 30).entries()) {
    await run(env, 'INSERT INTO task_checklist_items (id,task_id,couple_id,title,done,position,created_at,updated_at) VALUES (?,?,?,?,0,?,?,?)', uid(), taskId, row.couple_id, String(item.title).slice(0, 200), i, now, now);
  }
  await run(env, 'UPDATE household_autopilot_runs SET items_created=? WHERE id=?', JSON.stringify({ taskId, items: items.map((i) => i.title), suggestedUserId }), runRow.id);
  await run(env, 'UPDATE household_autopilot_configs SET last_run_date=?, next_run_date=?, rotation_index=CASE WHEN rotation_enabled=1 AND ? IS NOT NULL THEN (rotation_index+1) % MAX(1, json_array_length(rotation_users)) ELSE rotation_index END, updated_at=?, version=version+1 WHERE id=?',
    runDate, nextRunDate(row.cadence, row.weekday, runDate), suggestedUserId, now, row.id);
  await publish(env, row.couple_id, 'task.created', ownerId, { taskId });
  await publish(env, row.couple_id, 'household.task.updated', ownerId, { autopilotId: row.id });
  return { ran: true, taskId };
}

/** Runs all due autopilot configurations (status active, next_run_date <= today). */
export async function runDueAutopilot(env: Env, today: string, now = Date.now()): Promise<{ ran: number; skipped: number }> {
  const rows = await all<AutopilotRow>(env, "SELECT * FROM household_autopilot_configs WHERE status='active' AND next_run_date IS NOT NULL AND next_run_date<=? ORDER BY next_run_date LIMIT 200", today);
  let ran = 0; let skipped = 0;
  for (const row of rows) {
    if (row.paused_until && row.paused_until > today) { skipped++; continue; }
    try { const res = await runAutopilotConfig(env, row, today, now); if (res.ran) ran++; else skipped++; } catch { skipped++; }
  }
  return { ran, skipped };
}

/* ---------------------------------------------------------------- Scheduled scans -------------------------- */

/** Emits time-based domain events (idempotent deterministic ids) then processes them. Called from cron and API tick. */
export async function runIntelligentLifeTick(env: Env, now = Date.now()): Promise<{ emitted: number; processed: number; executed: number; autopilotRan: number }> {
  let emitted = 0;
  const add = async (input: EmitEventInput) => {
    try { const r = await enqueueLifeEvent(env, { ...input, occurredAt: input.occurredAt ?? now, dispatch: false }); if (r.inserted) emitted++; } catch { /* bounded best effort */ }
  };
  const today = localDateString(now, 'UTC');
  // Threshold-aware emission: one deterministic event per (record, rule threshold). A rule with
  // daysBefore=3 must first be evaluated when the record is 3 days out, not whenever it enters a
  // wide scan window. The `:t{T}` id is inserted once (INSERT OR IGNORE), so each threshold fires
  // exactly once even though the hourly tick re-scans. Records for couples with no enabled rule of
  // the trigger type emit nothing.
  const thresholdRows = await all<{ couple_id: string; trigger_type: string; trigger_config: string }>(env,
    "SELECT couple_id,trigger_type,trigger_config FROM automation_rules WHERE enabled=1 AND deleted_at IS NULL AND trigger_type IN ('bill_due_approaching','document_expiration_approaching','maintenance_date_approaching','celebration_approaching','calendar_event_approaching') LIMIT 2000");
  const thresholds = new Map<string, Set<number>>();
  for (const r of thresholdRows) {
    const cfg = parseJson<Record<string, unknown>>(r.trigger_config, {});
    const value = r.trigger_type === 'calendar_event_approaching' ? cfg.minutesBefore : cfg.daysBefore;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) continue;
    const key = `${r.couple_id}|${r.trigger_type}`;
    const set = thresholds.get(key) ?? new Set<number>();
    set.add(value);
    thresholds.set(key, set);
  }
  const thresholdsFor = (coupleId: string, triggerType: string): number[] => [...(thresholds.get(`${coupleId}|${triggerType}`) ?? [])];
  const maxThreshold = (triggerType: string, fallback: number): number => {
    let max = fallback;
    for (const [key, set] of thresholds) if (key.endsWith(`|${triggerType}`)) for (const v of set) max = Math.max(max, v);
    return max;
  };
  const daysBetween = (isoDate: string): number => Math.max(0, Math.round((Date.parse(`${isoDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000));
  // 1. Calendar events approaching — only details the actor could already see; masked never included.
  const calWindowMinutes = Math.min(20_165, maxThreshold('calendar_event_approaching', 60) + 5);
  const calRows = await all<{ id: string; couple_id: string; owner_id: string | null; title: string; starts_at: number; visibility: string; category: string; version: number }>(env,
    "SELECT id,couple_id,owner_id,title,starts_at,visibility,category FROM calendar_events WHERE deleted_at IS NULL AND status='confirmed' AND all_day=0 AND starts_at BETWEEN ? AND ? ORDER BY starts_at LIMIT 200", now + 5 * 60_000, now + calWindowMinutes * 60_000);
  for (const e of calRows) {
    const minutesUntil = Math.max(0, Math.round((e.starts_at - now) / 60_000));
    const shared = e.visibility === 'shared';
    for (const t of thresholdsFor(e.couple_id, 'calendar_event_approaching')) {
      if (minutesUntil > t) continue;
      const participants = await first<{ n: number }>(env, 'SELECT COUNT(*) AS n FROM calendar_event_participants WHERE event_id=?', e.id);
      await add({
        id: `cal-approach:${e.id}:${e.starts_at}:t${t}`, type: 'calendar.event.approaching', coupleId: e.couple_id, aggregateType: 'calendar_event', aggregateId: e.id,
        actorId: e.owner_id, ownerId: e.owner_id, scope: shared ? 'shared' : 'personal', visibility: shared ? 'shared' : 'private',
        payload: { eventId: e.id, title: e.title, category: e.category, minutesUntil, visibility: e.visibility, masked: false, participantCount: participants?.n ?? 0 },
        occurredAt: now,
      });
    }
  }
  // 2. Shared recurring bills due soon (window covers the largest configured threshold).
  const billWindow = Math.min(366, Math.max(30, maxThreshold('bill_due_approaching', 30)));
  const billRows = await all<{ id: string; couple_id: string; owner_id: string; title: string; amount_minor: number; currency: string; next_due_date: string; category: string }>(env,
    "SELECT id,couple_id,owner_id,title,amount_minor,currency,next_due_date,category FROM recurring_expenses WHERE deleted_at IS NULL AND status='active' AND visibility='shared' AND next_due_date IS NOT NULL AND next_due_date<=date(?, ?) ORDER BY next_due_date LIMIT 200", today, `+${billWindow} days`);
  for (const b of billRows) {
    const daysUntil = daysBetween(b.next_due_date);
    for (const t of thresholdsFor(b.couple_id, 'bill_due_approaching')) {
      if (daysUntil > t) continue;
      await add({
        id: `bill-due:${b.id}:${b.next_due_date}:t${t}`, type: 'bill.due.approaching', coupleId: b.couple_id, aggregateType: 'recurring_expense', aggregateId: b.id,
        actorId: b.owner_id, ownerId: b.owner_id, scope: 'shared', visibility: 'shared',
        payload: { recurringId: b.id, title: b.title, amountMinor: b.amount_minor, currency: b.currency, dueDate: b.next_due_date, daysUntil, category: b.category }, occurredAt: now,
      });
    }
  }
  // 3. Documents expiring soon (owner scoped, never shared event).
  const docWindow = Math.min(366, Math.max(30, maxThreshold('document_expiration_approaching', 30)));
  const docRows = await all<{ id: string; couple_id: string; owner_id: string; title: string; category: string; expires_on: string }>(env,
    "SELECT id,couple_id,owner_id,title,category,expires_on FROM vault_documents WHERE deleted_at IS NULL AND status='active' AND expires_on IS NOT NULL AND expires_on<=date(?, ?) ORDER BY expires_on LIMIT 200", today, `+${docWindow} days`);
  for (const d of docRows) {
    const daysUntil = daysBetween(d.expires_on);
    for (const t of thresholdsFor(d.couple_id, 'document_expiration_approaching')) {
      if (daysUntil > t) continue;
      await add({
        id: `doc-exp:${d.id}:${d.expires_on}:t${t}`, type: 'document.expiration.approaching', coupleId: d.couple_id, aggregateType: 'document', aggregateId: d.id,
        actorId: d.owner_id, ownerId: d.owner_id, scope: 'personal', visibility: 'private',
        payload: { documentId: d.id, title: d.title, category: d.category, expiresOn: d.expires_on, daysUntil }, occurredAt: now,
      });
    }
  }
  // 4. Maintenance approaching soon.
  const maintWindow = Math.min(366, Math.max(14, maxThreshold('maintenance_date_approaching', 14)));
  const maintRows = await all<{ id: string; couple_id: string; owner_id: string | null; created_by: string | null; title: string; category: string; next_service_date: string }>(env,
    "SELECT id,couple_id,owner_id,created_by,title,category,next_service_date FROM household_maintenance WHERE deleted_at IS NULL AND status='active' AND next_service_date IS NOT NULL AND next_service_date<=date(?, ?) ORDER BY next_service_date LIMIT 200", today, `+${maintWindow} days`);
  for (const m of maintRows) {
    const daysUntil = daysBetween(m.next_service_date);
    const actor = m.owner_id ?? m.created_by;
    for (const t of thresholdsFor(m.couple_id, 'maintenance_date_approaching')) {
      if (daysUntil > t) continue;
      await add({
        id: `maint-approach:${m.id}:${m.next_service_date}:t${t}`, type: 'maintenance.date.approaching', coupleId: m.couple_id, aggregateType: 'household_maintenance', aggregateId: m.id,
        actorId: actor, ownerId: actor, scope: 'shared', visibility: 'shared',
        payload: { maintenanceId: m.id, title: m.title, category: m.category, nextServiceDate: m.next_service_date, daysUntil }, occurredAt: now,
      });
    }
  }
  // 5. Shared non-surprise celebrations approaching soon. Surprise plans never emit events.
  const celWindow = Math.min(366, Math.max(30, maxThreshold('celebration_approaching', 30)));
  const celRows = await all<{ id: string; couple_id: string; owner_id: string | null; title: string; type: string; event_date: string }>(env,
    "SELECT id,couple_id,owner_id,title,type,event_date FROM celebrations WHERE deleted_at IS NULL AND status IN ('planning','confirmed') AND visibility='shared' AND surprise=0 AND event_date IS NOT NULL AND event_date<=date(?, ?) ORDER BY event_date LIMIT 200", today, `+${celWindow} days`);
  for (const cel of celRows) {
    const daysUntil = daysBetween(cel.event_date);
    for (const t of thresholdsFor(cel.couple_id, 'celebration_approaching')) {
      if (daysUntil > t) continue;
      await add({
        id: `celebration-approach:${cel.id}:${cel.event_date}:t${t}`, type: 'celebration.approaching', coupleId: cel.couple_id, aggregateType: 'celebration', aggregateId: cel.id,
        actorId: cel.owner_id, ownerId: cel.owner_id, scope: 'shared', visibility: 'shared',
        payload: { celebrationId: cel.id, title: cel.title, type: cel.type, date: cel.event_date, daysUntil }, occurredAt: now,
      });
    }
  }
  // 6. Scheduled automation rules (datetime and recurring) due in this hour.
  const scheduledRules = await all<RuleRow>(env, "SELECT * FROM automation_rules WHERE enabled=1 AND deleted_at IS NULL AND trigger_type IN ('scheduled_datetime','recurring_schedule') LIMIT 500");
  for (const row of scheduledRules) {
    const rule = ruleFromRow(row);
    const parts = utcToZonedParts(now, rule.timeZone || 'UTC');
    const dateIso = `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
    const cfg = rule.trigger.config ?? {};
    // Scheduled events carry the rule's own scope: shared rules can only ever run on shared events.
    const schedScope = row.scope === 'shared' ? 'shared' : 'personal';
    const schedVisibility = schedScope === 'shared' ? 'shared' : 'private';
    if (rule.trigger.type === 'scheduled_datetime') {
      const ms = Date.parse(String(cfg.scheduledFor ?? ''));
      if (Number.isNaN(ms) || ms > now || now - ms > 24 * 3600_000) continue;
      await add({ id: `sched:${rule.id}:${String(cfg.scheduledFor)}`, type: 'schedule.datetime', coupleId: row.couple_id, aggregateType: 'automation_rule', aggregateId: rule.id, actorId: rule.ownerId, ownerId: rule.ownerId, scope: schedScope, visibility: schedVisibility, payload: { ruleId: rule.id, scheduledFor: String(cfg.scheduledFor) }, occurredAt: now });
    } else {
      const time = String(cfg.timeOfDay ?? '09:00');
      const [th, tm] = time.split(':').map(Number) as [number, number];
      // Hourly tick: fire at the first tick at/after the configured local time (never before it).
      const dueNow = parts.hour > th || (parts.hour === th && parts.minute >= (tm ?? 0));
      if (!dueNow) continue;
      const cadence = String(cfg.cadence ?? 'daily');
      const weekday = Number.isInteger(cfg.weekday as number) ? Number(cfg.weekday) : null;
      const dayOfMonth = Number.isInteger(cfg.dayOfMonth as number) ? Number(cfg.dayOfMonth) : null;
      const dow = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
      if (cadence === 'weekly' && weekday !== null && dow !== weekday) continue;
      if (cadence === 'monthly' && dayOfMonth !== null && parts.day !== dayOfMonth) continue;
      await add({ id: `sched:${rule.id}:${dateIso}:${time}`, type: 'schedule.recurring', coupleId: row.couple_id, aggregateType: 'automation_rule', aggregateId: rule.id, actorId: rule.ownerId, ownerId: rule.ownerId, scope: schedScope, visibility: schedVisibility, payload: { ruleId: rule.id, cadence, timeOfDay: time, localDate: dateIso }, occurredAt: now });
    }
  }
  const processed = await processEventOutbox(env, { now, limit: 100 });
  const auto = await runDueAutopilot(env, today, now);
  return { emitted, processed: processed.processed, executed: processed.executed, autopilotRan: auto.ran };
}

/** Creates a rule from an automation template for a user (always paused until reviewed). */
export async function createRuleFromTemplate(env: Env, input: { coupleId: string; ownerId: string; templateKey: string; timeZone: string; scopeOverride?: 'personal' | 'shared'; enabled?: boolean; now?: number }): Promise<RuleRow> {
  const tpl = automationTemplateByKey[input.templateKey];
  if (!tpl) throw new ApiError(404, 'template_not_found', 'Automation template not found');
  const now = input.now ?? Date.now();
  const id = uid();
  const rule = instantiateAutomationTemplate(tpl, { id, ownerId: input.ownerId, timeZone: input.timeZone, scope: input.scopeOverride });
  rule.enabled = Boolean(input.enabled);
  rule.createdAt = now; rule.updatedAt = now;
  const validation = validateAutomationRule(rule);
  if (!validation.valid) throw new ApiError(400, 'validation_failed', validation.errors.join('; '));
  rule.confirmationRequired = validation.requiresConfirmation;
  await insertRuleRow(env, input.coupleId, rule, now);
  await syncRulePermissions(env, rule, { now });
  return (await first<RuleRow>(env, 'SELECT * FROM automation_rules WHERE id=?', id))!;
}

async function insertRuleRow(env: Env, coupleId: string, rule: AutomationRuleDefinition, now: number): Promise<void> {
  await run(env, `INSERT INTO automation_rules (id,couple_id,owner_id,scope,name,description,trigger_type,trigger_config,conditions,actions,execution_policy,time_zone,enabled,confirmation_required,template_key,version,created_by,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    rule.id, coupleId, rule.ownerId, rule.scope, rule.name, rule.description ?? null, rule.trigger.type, JSON.stringify(rule.trigger.config ?? {}),
    rule.conditions ? JSON.stringify(rule.conditions) : null, JSON.stringify(rule.actions), JSON.stringify(rule.executionPolicy),
    rule.timeZone, rule.enabled ? 1 : 0, rule.confirmationRequired ? 1 : 0, rule.templateKey ?? null, rule.version, rule.ownerId, rule.createdAt ?? now, rule.updatedAt ?? now);
}

/** Persists condition/action rows for admin/search provenance. */
export async function replaceRuleChildren(env: Env, rule: AutomationRuleDefinition, now: number): Promise<void> {
  await run(env, 'DELETE FROM automation_conditions WHERE rule_id=?', rule.id);
  await run(env, 'DELETE FROM automation_actions WHERE rule_id=?', rule.id);
  const walk = (group: AutomationRuleDefinition['conditions'], path: string) => {
    if (!group) return;
    group.items.forEach((item, index) => {
      if ('op' in item && 'items' in item) walk(item as typeof group, `${path}.${index}`);
      else { const leaf = item as { field: string; operator: string; value?: unknown }; void run(env, 'INSERT INTO automation_conditions (id,rule_id,group_path,field,operator,value,created_at) VALUES (?,?,?,?,?,?,?)', uid(), rule.id, path, leaf.field, leaf.operator, leaf.value === undefined ? null : JSON.stringify(leaf.value), now); }
    });
  };
  walk(rule.conditions, 'root');
  for (const [index, action] of rule.actions.entries()) {
    const def = automationActionByType[action.type];
    await run(env, 'INSERT INTO automation_actions (id,rule_id,position,action_type,config,requires_confirmation,created_at) VALUES (?,?,?,?,?,?,?)', uid(), rule.id, index, action.type, JSON.stringify(action.config ?? {}), def?.requiresConfirmation || action.requiresConfirmation ? 1 : 0, now);
  }
}

/** Builds a safe synthetic sample event for a rule for previews/tests (never executes). */
export function sampleEventForRule(rule: AutomationRuleDefinition, coupleId: string, actorId: string, options: { sampleEventType?: string; samplePayload?: Record<string, unknown>; sampleScope?: 'personal' | 'shared'; sampleVisibility?: 'private' | 'shared' } = {}): DomainEvent {
  const triggerDef = automationTriggers.find((t) => t.key === rule.trigger.type);
  const eventType = (options.sampleEventType ?? triggerDef?.eventType ?? 'task.created') as DomainEventType;
  const defaults: Record<string, unknown> = {
    'task.created': { taskId: 'sample-task', title: 'Sample task', category: rule.trigger.config.category ?? 'general', priority: 'high', scope: options.sampleScope ?? rule.scope, createdBy: actorId },
    'task.completed': { taskId: 'sample-task', title: 'Sample task', category: rule.trigger.config.category ?? 'general', completedBy: actorId, remainingOpenCount: 3 },
    'meal.plan.updated': { mealEntryId: 'sample-meal', day: localDateString(Date.now(), rule.timeZone), meal: rule.trigger.config.mealSlot ?? 'dinner', title: 'Sample meal', recipeId: 'sample-recipe', servings: 2, visibility: options.sampleVisibility ?? 'shared', ingredientCount: 4 },
    'shopping.item.completed': { listId: 'sample-list', listName: 'Shared list', itemId: 'sample-item', name: 'Milk', category: 'dairy', quantity: 1, remainingCount: 2 },
    'pantry.quantity.updated': { pantryItemId: 'sample-pantry', name: 'Rice', quantity: 0, unit: 'kg', minimumQuantity: 1, isLow: true },
    'bill.due.approaching': { recurringId: 'sample-bill', title: 'Sample bill', amountMinor: 25000, currency: 'USD', dueDate: localDateString(Date.now() + 2 * 86_400_000, rule.timeZone), daysUntil: 2, category: 'utilities' },
    'expense.shared.recorded': { transactionId: 'sample-tx', amountMinor: 60000, currency: 'USD', category: 'groceries', occurredOn: localDateString(Date.now(), rule.timeZone), budgetId: null },
    'savings.contribution.recorded': { goalId: 'sample-goal', goalName: 'Sample goal', amountMinor: 10000, currency: 'USD', savedMinor: 100000, targetMinor: 400000, progressBasisPoints: 2500 },
    'goal.milestone.completed': { goalId: 'sample-goal', goalTitle: 'Sample goal', milestoneId: 'sample-ms', milestoneTitle: 'First step', progress: 50 },
    'trip.confirmed': { tripId: 'sample-trip', title: 'Sample trip', destination: 'Istanbul', startDate: localDateString(Date.now() + 10 * 86_400_000, rule.timeZone), endDate: localDateString(Date.now() + 17 * 86_400_000, rule.timeZone), budgetMinor: 500000 },
    'document.expiration.approaching': { documentId: 'sample-doc', title: 'Passport', category: 'travel_document', expiresOn: localDateString(Date.now() + 20 * 86_400_000, rule.timeZone), daysUntil: 20 },
    'household.item.added': { itemId: 'sample-item', name: 'Washing machine', category: 'appliance', warrantyExpiresOn: localDateString(Date.now() + 365 * 86_400_000, rule.timeZone), purchaseDate: localDateString(Date.now(), rule.timeZone) },
    'maintenance.date.approaching': { maintenanceId: 'sample-maint', title: 'Boiler service', category: 'plumbing', nextServiceDate: localDateString(Date.now() + 3 * 86_400_000, rule.timeZone), daysUntil: 3 },
    'project.milestone.updated': { projectId: 'sample-project', projectTitle: 'Sample project', milestoneId: 'sample-ms', milestoneTitle: 'First stage', status: 'done', progress: 30 },
    'celebration.approaching': { celebrationId: 'sample-celebration', title: 'Our anniversary', type: 'anniversary', date: localDateString(Date.now() + 10 * 86_400_000, rule.timeZone), daysUntil: 10 },
    'calendar.event.approaching': { eventId: 'sample-event', title: 'Shared dinner', category: 'date', minutesUntil: 30, visibility: 'shared', masked: false, participantCount: 2 },
    'schedule.datetime': { scheduledFor: new Date().toISOString() }, 'schedule.recurring': { cadence: 'daily', timeOfDay: '09:00' },
  };
  const payload = { ...(defaults[eventType] ?? {}), ...(options.samplePayload ?? {}) };
  const created = triggerDef?.ownerOnlyPrivate ? 'personal' : (options.sampleScope ?? rule.scope);
  const visibility = created === 'personal' ? (options.sampleVisibility ?? 'private') : (options.sampleVisibility ?? 'shared');
  return createDomainEvent({
    id: `sim:${rule.id}:${Date.now()}`, type: eventType, coupleId, actorId, ownerId: actorId, scope: created === 'personal' ? 'personal' : 'shared',
    visibility: visibility === 'private' ? 'private' : 'shared', aggregateType: eventType.split('.')[0], aggregateId: `sample:${eventType}`, payload, occurredAt: Date.now(),
  });
}

export { describeAutomationRule, timeZoneOf };
