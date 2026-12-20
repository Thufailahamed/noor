/** Hourly Our Life reminder dispatcher. Duplicate-safe, time-zone aware, quiet-hours aware and batched. */
import { addRecurringPeriod, localDateString, utcToZonedParts, zonedTimeToUtc, type RecurrenceRule } from '@noor-together/life';
import { inQuietHours, minuteInZone } from '@noor-together/shared-utils';
import type { Env } from '../env';
import { notifySafe } from './connection';
import { first, run, uid } from './db';
import { parseJson } from './life';

interface ReminderRow {
  id: string; couple_id: string; owner_id: string; title: string; body: string | null; category: string;
  kind: string; due_at: number; time_zone: string; recurrence: string | null; status: string; trigger_count: number;
}

function nextOccurrence(reminder: ReminderRow, now: number): number | null {
  const rule = parseJson<RecurrenceRule | null>(reminder.recurrence, null);
  if (reminder.kind !== 'recurring' || !rule) return null;
  if (rule.count && reminder.trigger_count + 1 >= rule.count) return null;
  const tz = reminder.time_zone || 'UTC';
  const local = localDateString(reminder.due_at, tz);
  const parts = utcToZonedParts(reminder.due_at, tz);
  let nextDate = local;
  if (rule.frequency === 'daily') nextDate = addRecurringPeriod(local, 'custom_days', 1, Math.max(1, rule.interval ?? 1));
  else if (rule.frequency === 'weekly') nextDate = addRecurringPeriod(local, 'custom_days', 1, 7 * Math.max(1, rule.interval ?? 1));
  else if (rule.frequency === 'monthly') nextDate = addRecurringPeriod(local, 'monthly', Math.max(1, rule.interval ?? 1));
  else nextDate = addRecurringPeriod(local, 'annual', Math.max(1, rule.interval ?? 1));
  const [y, m, d] = nextDate.split('-').map(Number) as [number, number, number];
  let next = zonedTimeToUtc(y, m, d, parts.hour, parts.minute, tz);
  let guard = 0;
  // Skip past occurrences after long offline periods, still bounded.
  while (next <= now && guard++ < 400) {
    const localNext = localDateString(next, tz);
    const p = utcToZonedParts(next, tz);
    if (rule.frequency === 'daily') next = zonedTimeToUtc(...(addRecurringPeriod(localNext, 'custom_days', 1, Math.max(1, rule.interval ?? 1)).split('-').map(Number) as [number, number, number]), p.hour, p.minute, tz);
    else if (rule.frequency === 'weekly') next = zonedTimeToUtc(...(addRecurringPeriod(localNext, 'custom_days', 1, 7 * Math.max(1, rule.interval ?? 1)).split('-').map(Number) as [number, number, number]), p.hour, p.minute, tz);
    else if (rule.frequency === 'monthly') next = zonedTimeToUtc(...(addRecurringPeriod(localNext, 'monthly', Math.max(1, rule.interval ?? 1)).split('-').map(Number) as [number, number, number]), p.hour, p.minute, tz);
    else next = zonedTimeToUtc(...(addRecurringPeriod(localNext, 'annual', Math.max(1, rule.interval ?? 1)).split('-').map(Number) as [number, number, number]), p.hour, p.minute, tz);
  }
  if (rule.until && next > rule.until) return null;
  return next;
}

/**
 * Runs from the hourly cron trigger. Uses an insert-or-ignore delivery ledger so overlapping cron
 * invocations can never send the same reminder twice. It never creates a process per user.
 */
export async function sendLifeReminders(env: Env, now = Date.now()): Promise<{ sent: number; skippedQuiet: number; skippedDisabled: number; cancelled: number }> {
  const result = { sent: 0, skippedQuiet: 0, skippedDisabled: 0, cancelled: 0 };
  const due = await env.DB.prepare(
    `SELECT r.id,r.couple_id,r.owner_id,r.title,r.body,r.category,r.kind,r.due_at,r.time_zone,r.recurrence,r.status,r.trigger_count,
       c.status AS couple_status,
       EXISTS (SELECT 1 FROM couple_members m WHERE m.couple_id=r.couple_id AND m.user_id=r.owner_id AND m.status='active') AS owner_active,
       p.time_zone AS profile_tz,
       (SELECT enabled FROM life_reminder_preferences rp WHERE rp.user_id=r.owner_id AND rp.category=r.category) AS category_enabled,
       (SELECT quiet_start FROM life_reminder_preferences rp WHERE rp.user_id=r.owner_id AND rp.category=r.category) AS category_quiet_start,
       (SELECT quiet_end FROM life_reminder_preferences rp WHERE rp.user_id=r.owner_id AND rp.category=r.category) AS category_quiet_end,
       up.quiet_start AS user_quiet_start, up.quiet_end AS user_quiet_end
     FROM life_reminders r
     LEFT JOIN couples c ON c.id=r.couple_id
     LEFT JOIN couple_members m ON m.couple_id=r.couple_id AND m.user_id=r.owner_id AND m.status='active'
     LEFT JOIN user_profiles p ON p.user_id=r.owner_id
     LEFT JOIN user_preferences up ON up.user_id=r.owner_id
     WHERE r.status='active' AND COALESCE(r.next_trigger_at,r.due_at) <= ? AND r.owner_id IN (
       SELECT user_id FROM couple_members WHERE status='active'
     ) ORDER BY COALESCE(r.next_trigger_at,r.due_at) LIMIT 250`
  ).bind(now).all<ReminderRow & { couple_status: string | null; owner_active: number | null; profile_tz: string | null; category_enabled: number | null; category_quiet_start: number | null; category_quiet_end: number | null; user_quiet_start: number | null; user_quiet_end: number | null }>();

  for (const row of due.results) {
    // Cancel reminders belonging to dissolved/inactive couples or inactive owners.
    if (row.couple_status !== 'active' || !row.owner_active) {
      await run(env, "UPDATE life_reminders SET status='cancelled', next_trigger_at=NULL, updated_at=? WHERE id=?", now, row.id);
      result.cancelled++;
      continue;
    }
    const scheduledFor = row.due_at ?? now;
    if (row.category_enabled === 0) {
      const inserted = await run(env, 'INSERT OR IGNORE INTO life_reminder_deliveries (id,reminder_id,user_id,scheduled_for,status,channel,created_at) VALUES (?,?,?,?,?,?,?)',
        uid(), row.id, row.owner_id, scheduledFor, 'skipped_disabled', 'in_app', now);
      if (inserted.meta.changes) result.skippedDisabled++;
      const next = nextOccurrence(row, now);
      await run(env, "UPDATE life_reminders SET next_trigger_at=?, status=CASE WHEN ? IS NULL THEN 'paused' ELSE status END, updated_at=?, version=version+1 WHERE id=?", next, next, now, row.id);
      continue;
    }
    const tz = row.profile_tz || row.time_zone || 'UTC';
    const minute = minuteInZone(now, tz);
    const quietStart = row.category_quiet_start ?? row.user_quiet_start;
    const quietEnd = row.category_quiet_end ?? row.user_quiet_end;
    if (quietStart !== null && quietEnd !== null && inQuietHours(minute, quietStart, quietEnd)) {
      // Defer to the end of quiet hours instead of sending. No notification is lost.
      const minutesUntilEnd = ((quietEnd - minute) + 1440) % 1440 || 1;
      const resumeAt = now + minutesUntilEnd * 60_000;
      await run(env, 'INSERT OR IGNORE INTO life_reminder_deliveries (id,reminder_id,user_id,scheduled_for,status,channel,created_at) VALUES (?,?,?,?,?,?,?)',
        uid(), row.id, row.owner_id, scheduledFor, 'skipped_quiet', 'in_app', now);
      await run(env, 'UPDATE life_reminders SET next_trigger_at=?, updated_at=?, version=version+1 WHERE id=?', resumeAt, now, row.id);
      result.skippedQuiet++;
      continue;
    }
    // Claim the delivery slot atomically; a second cron invocation sees changes=0.
    const claim = await run(env, "INSERT OR IGNORE INTO life_reminder_deliveries (id,reminder_id,user_id,scheduled_for,delivered_at,status,channel,created_at) VALUES (?,?,?,?,?,'sent','in_app',?)",
      uid(), row.id, row.owner_id, scheduledFor, now, now);
    if (!claim.meta.changes) continue;
    await notifySafe(env, { userId: row.owner_id, coupleId: row.couple_id, category: 'life_reminder', route: '/future/reminders' });
    result.sent++;
    const next = nextOccurrence({ ...row, trigger_count: row.trigger_count + 1 }, now);
    if (next === null) {
      await run(env, "UPDATE life_reminders SET last_triggered_at=?, next_trigger_at=NULL, trigger_count=trigger_count+1, status='completed', updated_at=?, version=version+1 WHERE id=?", now, now, row.id);
    } else {
      await run(env, 'UPDATE life_reminders SET last_triggered_at=?, next_trigger_at=?, trigger_count=trigger_count+1, updated_at=?, version=version+1 WHERE id=?', now, next, now, row.id);
    }
  }
  return result;
}

/** Creates missing one-time in-app reminders for expiring documents and maintenance due dates. Idempotent via source_type/source_id. */
export async function ensureLifeSystemReminders(env: Env, today: string): Promise<{ created: number }> {
  let created = 0;
  const docs = await env.DB.prepare(
    `SELECT d.id,d.couple_id,d.owner_id,d.title,d.expires_on,d.renewal_reminder_days,p.time_zone
     FROM vault_documents d JOIN user_profiles p ON p.user_id=d.owner_id
     WHERE d.deleted_at IS NULL AND d.status='active' AND d.renewal_reminder_enabled=1 AND d.expires_on IS NOT NULL
       AND d.expires_on <= date(?, '+' || d.renewal_reminder_days || ' days')
       AND NOT EXISTS (SELECT 1 FROM life_reminders r WHERE r.source_type='document' AND r.source_id=d.id AND r.category='document' AND r.status IN ('active','completed'))
     LIMIT 100`
  ).bind(today).all<{ id: string; couple_id: string; owner_id: string; title: string; expires_on: string; renewal_reminder_days: number; time_zone: string }>();
  for (const d of docs.results) {
    const dueAt = Math.max(Date.now(), Date.parse(`${d.expires_on}T09:00:00Z`));
    const res = await run(env, `INSERT INTO life_reminders (id,couple_id,owner_id,created_by,title,body,category,source_type,source_id,kind,due_at,time_zone,status,next_trigger_at,created_at,updated_at)
      VALUES (?,?,?,?,?,?,'document','document',?,'one_time',?,?,'active',?,?,?)`,
      uid(), d.couple_id, d.owner_id, d.owner_id, 'Review document renewal', 'A document you chose to track is approaching its renewal reminder date.', d.id, dueAt, d.time_zone || 'UTC', dueAt, Date.now(), Date.now());
    if (res.meta.changes) created++;
  }
  const maintenance = await env.DB.prepare(
    `SELECT m.id,m.couple_id,m.title,m.next_service_date,COALESCE(m.owner_id,m.created_by) AS owner_id,p.time_zone
     FROM household_maintenance m JOIN user_profiles p ON p.user_id=COALESCE(m.owner_id,m.created_by)
     WHERE m.deleted_at IS NULL AND m.status='active' AND m.reminder_enabled=1 AND m.next_service_date IS NOT NULL
       AND m.next_service_date <= date(?, '+7 days')
       AND NOT EXISTS (SELECT 1 FROM life_reminders r WHERE r.source_type='maintenance' AND r.source_id=m.id AND r.category='maintenance' AND r.status IN ('active','completed'))
     LIMIT 100`
  ).bind(today).all<{ id: string; couple_id: string; title: string; next_service_date: string; owner_id: string; time_zone: string }>();
  for (const m of maintenance.results) {
    const dueAt = Math.max(Date.now(), Date.parse(`${m.next_service_date}T09:00:00Z`));
    const res = await run(env, `INSERT INTO life_reminders (id,couple_id,owner_id,created_by,title,body,category,source_type,source_id,kind,due_at,time_zone,status,next_trigger_at,created_at,updated_at)
      VALUES (?,?,?,?,?,?,'maintenance','maintenance',?,'one_time',?,?,'active',?,?,?)`,
      uid(), m.couple_id, m.owner_id, m.owner_id, `Maintenance due: ${m.title}`, 'A home maintenance reminder you enabled is coming up.', m.id, dueAt, m.time_zone || 'UTC', dueAt, Date.now(), Date.now());
    if (res.meta.changes) created++;
  }
  return { created };
}
