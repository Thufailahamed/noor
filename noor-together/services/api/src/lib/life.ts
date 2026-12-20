/** Shared helpers for Phase 8 Our Life routes. Authorization always comes from the session and couple membership. */
import type { Category } from '@noor-together/notifications';
import type { LifeFinancialPreferencesDto } from '@noor-together/types';
import { dateInZone } from '@noor-together/shared-utils';
import type { Env } from '../env';
import { notifySafe } from './connection';
import { all, first, run, uid } from './db';
import { publish } from './couple';
import { ApiError } from './http';
import type { ServerEventType } from '@noor-together/types';

export const nowMs = () => Date.now();

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try { return JSON.parse(value) as T; } catch { return fallback; }
}

export function decimalRate(numerator: number, denominator: number): string {
  if (!denominator) return '0';
  const scaled = (BigInt(numerator) * 1_000_000n) / BigInt(denominator);
  const whole = scaled / 1_000_000n;
  const frac = scaled % 1_000_000n;
  const fracStr = String(frac).padStart(6, '0').replace(/0+$/, '');
  return fracStr ? `${whole}.${fracStr}` : String(whole);
}

export async function timeZoneOf(env: Env, userId: string): Promise<string> {
  const row = await first<{ time_zone: string | null }>(env, 'SELECT time_zone FROM user_profiles WHERE user_id=?', userId);
  return row?.time_zone || 'UTC';
}

export async function todayFor(env: Env, userId: string, now = Date.now()): Promise<{ date: string; timeZone: string }> {
  const timeZone = await timeZoneOf(env, userId);
  return { date: dateInZone(now, timeZone), timeZone };
}

export async function ensureFinancePrefs(env: Env, userId: string): Promise<LifeFinancialPreferencesDto> {
  let row = await first<{ display_currency: string; reporting_currency: string; locale: string; hide_amounts: number }>(env,
    'SELECT display_currency,reporting_currency,locale,hide_amounts FROM life_financial_preferences WHERE user_id=?', userId);
  if (!row) {
    const now = Date.now();
    await run(env, 'INSERT OR IGNORE INTO life_financial_preferences (user_id,display_currency,reporting_currency,locale,hide_amounts,updated_at) VALUES (?,?,?,?,0,?)', userId, 'USD', 'USD', 'en', now);
    row = { display_currency: 'USD', reporting_currency: 'USD', locale: 'en', hide_amounts: 0 };
  }
  return { displayCurrency: row.display_currency, reportingCurrency: row.reporting_currency, locale: row.locale, hideAmounts: Boolean(row.hide_amounts) };
}

export async function ensureDefaultCalendar(env: Env, coupleId: string, userId: string, timeZone = 'UTC'): Promise<string> {
  const existing = await first<{ id: string }>(env, 'SELECT id FROM calendars WHERE couple_id=? AND owner_id=? AND deleted_at IS NULL ORDER BY is_default DESC, created_at LIMIT 1', coupleId, userId);
  if (existing) return existing.id;
  const id = uid(); const now = Date.now();
  await run(env, 'INSERT INTO calendars (id,couple_id,owner_id,name,color,kind,default_sharing,shared_categories,time_zone,is_default,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,1,?,?)',
    id, coupleId, userId, 'Personal', '#6C7BEA', 'personal', 'none', '[]', timeZone, now, now);
  return id;
}

export async function ensureDefaultShoppingList(env: Env, coupleId: string, timeZone = 'UTC'): Promise<{ id: string; name: string }> {
  const existing = await first<{ id: string; name: string }>(env, "SELECT id,name FROM shopping_lists WHERE couple_id=? AND kind='shared' AND status='active' AND deleted_at IS NULL ORDER BY created_at LIMIT 1", coupleId);
  if (existing) return existing;
  const id = uid(); const now = Date.now();
  await run(env, 'INSERT INTO shopping_lists (id,couple_id,owner_id,name,kind,color,status,created_at,updated_at) VALUES (?,?,NULL,?,?,?,?,?,?)', id, coupleId, 'Shared list', 'shared', '#286B68', 'active', now, now);
  return { id, name: 'Shared list' };
}

export async function addActivity(env: Env, input: {
  coupleId: string; recipientId: string | null; actorId: string | null; kind: string; title: string;
  route?: string | null; sourceType?: string | null; sourceId?: string | null; metadata?: Record<string, unknown>;
  notifyCategory?: Category; publishType?: ServerEventType;
}): Promise<string | null> {
  if (!input.recipientId || input.recipientId === input.actorId) return null;
  // Verify recipient is still an active member of the same couple.
  const member = await first<{ ok: number }>(env, "SELECT 1 AS ok FROM couple_members WHERE couple_id=? AND user_id=? AND status='active'", input.coupleId, input.recipientId);
  if (!member) return null;
  const id = uid();
  await run(env, 'INSERT INTO life_activity_items (id,couple_id,recipient_id,actor_id,kind,title,route,source_type,source_id,status,metadata,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    id, input.coupleId, input.recipientId, input.actorId, input.kind, input.title.slice(0, 200), input.route ?? null, input.sourceType ?? null, input.sourceId ?? null, 'unread', JSON.stringify(input.metadata ?? {}), Date.now());
  if (input.notifyCategory) await notifySafe(env, { userId: input.recipientId, coupleId: input.coupleId, category: input.notifyCategory, route: input.route ?? undefined });
  if (input.publishType) await publish(env, input.coupleId, input.publishType, input.actorId, { activityId: id });
  return id;
}

export async function writeSyncReceipt(env: Env, coupleId: string, userId: string, clientMutationId: string, entity: string, entityId: string | null, resultStatus: string): Promise<void> {
  await run(env, 'INSERT OR IGNORE INTO life_sync_receipts (id,couple_id,user_id,client_mutation_id,entity,entity_id,result_status,created_at) VALUES (?,?,?,?,?,?,?,?)',
    uid(), coupleId, userId, clientMutationId, entity, entityId, resultStatus, Date.now());
}

export async function findSyncReceipt(env: Env, coupleId: string, clientMutationId: string): Promise<{ entity: string; entity_id: string | null; result_status: string } | null> {
  return first(env, 'SELECT entity,entity_id,result_status FROM life_sync_receipts WHERE couple_id=? AND client_mutation_id=?', coupleId, clientMutationId);
}

/** True when a row in a couple-scoped table is visible to the user. Private rows belong to their owner only. */
export function visibleToUser(row: { owner_id?: string | null; visibility?: string | null }, userId: string, partnerId: string | null): boolean {
  void partnerId;
  const visibility = row.visibility ?? 'shared';
  if (visibility === 'private' || visibility === 'personal') return row.owner_id === userId;
  return true;
}

export function assertOwner(ownerId: string | null | undefined, userId: string, message = 'Only the owner can change this'): void {
  if (ownerId !== userId) throw new ApiError(403, 'forbidden', message);
}

/** Loads a couple-scoped resource only if the viewer may see it. */
export async function loadVisible<T extends Record<string, unknown>>(env: Env, table: string, id: string, coupleId: string, userId: string, partnerId: string | null, options: { ownerColumn?: string } = {}): Promise<T | null> {
  const row = await first<T>(env, `SELECT * FROM ${table} WHERE id=? AND couple_id=? AND deleted_at IS NULL`, id, coupleId);
  if (!row) return null;
  const owner = (row[options.ownerColumn ?? 'owner_id'] as string | null | undefined) ?? null;
  const visibility = (row.visibility as string | null | undefined) ?? 'shared';
  if ((visibility === 'private' || visibility === 'personal') && owner !== userId) return null;
  void partnerId;
  return row;
}

export const lifeTables = {
  event: 'calendar_events', task: 'shared_tasks', list: 'shopping_lists', item: 'shopping_list_items',
  meal: 'meal_plan_entries', recipe: 'recipes', transaction: 'financial_transactions', budget: 'budgets',
  goal: 'shared_goals', savings: 'savings_goals', board: 'dream_boards', trip: 'trips', date: 'couple_date_ideas',
  decision: 'shared_decisions', review: 'life_review_sessions', reminder: 'life_reminders', document: 'vault_documents',
} as const;

export async function membersOf(env: Env, coupleId: string): Promise<string[]> {
  const rows = await all<{ user_id: string }>(env, "SELECT user_id FROM couple_members WHERE couple_id=? AND status='active' ORDER BY joined_at", coupleId);
  return rows.map((r) => r.user_id);
}
