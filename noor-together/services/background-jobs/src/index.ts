/** Scheduled housekeeping, future-letter delivery and optional gentle reminders. Run by Cron Triggers. */
import { DAY_MS, dateInZone } from '@noor-together/shared-utils';

export interface JobEnv {
  DB: D1Database;
  MEDIA: R2Bucket;
  PUSH_QUEUE?: Queue<{ notificationId: string }>;
  COUPLE_CHANNEL?: { getByName(id: string): { publish(type: string, actorId: string | null, data?: Record<string, string | number | boolean>): Promise<void> } };
}

/** Delivers due time capsules only while the couple space and author membership are still active. */
export async function deliverDueFutureLetters(env: JobEnv, now = Date.now()): Promise<{ delivered: number; cancelled: number }> {
  const due = await env.DB.prepare(
    `SELECT f.id, f.couple_id, f.author_id, c.status AS couple_status,
       EXISTS (SELECT 1 FROM couple_members m WHERE m.couple_id=f.couple_id AND m.user_id=f.author_id AND m.status='active') AS author_active,
       (SELECT m.user_id FROM couple_members m WHERE m.couple_id=f.couple_id AND m.status='active' AND m.user_id<>f.author_id LIMIT 1) AS recipient_id
     FROM future_letters f JOIN couples c ON c.id=f.couple_id
     WHERE f.status='scheduled' AND f.deliver_at<=? AND f.delivered_at IS NULL LIMIT 100`,
  ).bind(now).all<{ id: string; couple_id: string; author_id: string; couple_status: string; author_active: number; recipient_id: string | null }>();
  let delivered = 0;
  let cancelled = 0;
  for (const row of due.results) {
    if (row.couple_status !== 'active' || !row.author_active) {
      const res = await env.DB.prepare(
        "UPDATE future_letters SET status='cancelled', cancelled_at=?, updated_at=? WHERE id=? AND status='scheduled' AND delivered_at IS NULL",
      ).bind(now, now, row.id).run();
      if (res.meta.changes) {
        cancelled++;
        await env.DB.prepare(
          "INSERT INTO future_letter_delivery_events (id,future_letter_id,status,detail,created_at) VALUES (?,?,'cancelled','couple_inactive',?)",
        ).bind(crypto.randomUUID(), row.id, now).run();
      }
      continue;
    }
    // Conditional update makes duplicate delivery impossible even if two cron invocations overlap.
    const res = await env.DB.prepare(
      "UPDATE future_letters SET status='delivered', delivered_at=?, updated_at=? WHERE id=? AND status='scheduled' AND delivered_at IS NULL AND deliver_at<=?",
    ).bind(now, now, row.id, now).run();
    if (!res.meta.changes) continue;
    delivered++;
    await env.DB.prepare(
      "INSERT INTO future_letter_delivery_events (id,future_letter_id,status,created_at) VALUES (?,?,'delivered',?)",
    ).bind(crypto.randomUUID(), row.id, now).run();
    await env.DB.prepare(
      "INSERT INTO connection_events (id,couple_id,actor_id,kind,ref_id,title,visibility,created_at) VALUES (?,?,?,'future_letter_delivered',?,?, 'shared', ?)",
    ).bind(crypto.randomUUID(), row.couple_id, row.author_id, row.id, 'A scheduled letter arrived', now).run();
    if (row.recipient_id) {
      const id = crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO notifications (id,user_id,couple_id,category,route,created_at) VALUES (?,?,?,'future_letter',?,?)",
      ).bind(id, row.recipient_id, row.couple_id, `/connect/received-letter?letter=${row.id}`, now).run();
      await env.PUSH_QUEUE?.send({ notificationId: id });
    }
    await env.COUPLE_CHANNEL?.getByName(row.couple_id).publish('future_letter.delivered', row.author_id, { letterId: row.id });
  }
  return { delivered, cancelled };
}

/**
 * Hourly, time-zone aware optional reminders. Only sends when the recipient has the category enabled.
 * Uses (user, category, route) once per local calendar day to prevent duplicates.
 */
export async function sendConnectionReminders(env: JobEnv, now = Date.now()): Promise<{ sent: number }> {
  let sent = 0;
  const prefs = await env.DB.prepare(
    `SELECT p.user_id, p.time_zone, m.couple_id
     FROM user_profiles p
     JOIN couple_members m ON m.user_id=p.user_id AND m.status='active'
     JOIN couples c ON c.id=m.couple_id AND c.status='active'`,
  ).all<{ user_id: string; time_zone: string; couple_id: string }>();
  // Scheduled reminders are opt-in. A user must explicitly enable the category.
  const explicit = await env.DB.prepare('SELECT user_id, category, enabled FROM notification_preferences')
    .all<{ user_id: string; category: string; enabled: number }>();
  const enabled = new Set(explicit.results.filter((r) => r.enabled).map((r) => `${r.user_id}:${r.category}`));
  const blocked = new Set(explicit.results.filter((r) => !r.enabled).map((r) => `${r.user_id}:${r.category}`));
  const muted = await env.DB.prepare('SELECT user_id, muted_categories FROM user_preferences')
    .all<{ user_id: string; muted_categories: string }>();
  const mutedMap = new Map(muted.results.map((r) => [r.user_id, new Set(JSON.parse(r.muted_categories) as string[])]));

  for (const row of prefs.results) {
    const tz = row.time_zone || 'UTC';
    const localDate = dateInZone(now, tz);
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).formatToParts(now);
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
    const candidates: { category: string; route: string }[] = [];
    if (hour === 8 && enabled.has(`${row.user_id}:daily_question`) && !blocked.has(`${row.user_id}:daily_question`) && !mutedMap.get(row.user_id)?.has('daily_question')) {
      candidates.push({ category: 'daily_question', route: '/connect/question' });
    }
    if (hour === 8 && enabled.has(`${row.user_id}:ritual`) && !blocked.has(`${row.user_id}:ritual`) && !mutedMap.get(row.user_id)?.has('ritual')) {
      const rituals = await env.DB.prepare(
        `SELECT s.ritual_key FROM user_ritual_settings s JOIN ritual_definitions r ON r.key=s.ritual_key
         WHERE s.user_id=? AND s.enabled=1 AND s.reminder_minute IS NOT NULL AND s.reminder_minute/60=?`,
      ).bind(row.user_id, hour).all<{ ritual_key: string }>();
      if (rituals.results.length) candidates.push({ category: 'ritual', route: '/connect/rituals' });
    }
    for (const c of candidates) {
      // One reminder per local day for this user and category.
      const since = now - 20 * 3_600_000;
      const existing = await env.DB.prepare(
        'SELECT 1 AS ok FROM notifications WHERE user_id=? AND category=? AND created_at>? LIMIT 1',
      ).bind(row.user_id, c.category, since).first<{ ok: number }>();
      if (existing) continue;
      if (localDate && hour === 8) {
        const id = crypto.randomUUID();
        await env.DB.prepare('INSERT INTO notifications (id,user_id,couple_id,category,route,created_at) VALUES (?,?,?,?,?,?)')
          .bind(id, row.user_id, row.couple_id, c.category, c.route, now).run();
        await env.PUSH_QUEUE?.send({ notificationId: id });
        sent++;
      }
    }
  }
  return { sent };
}

export async function runHousekeeping(env: JobEnv, now = Date.now()): Promise<{ couplesPurged: number; lettersDelivered: number; lettersCancelled: number }> {
  const due = await env.DB.prepare("SELECT id FROM couples WHERE status='dissolved' AND purge_after <= ? LIMIT 100")
    .bind(now).all<{ id: string }>();
  for (const { id } of due.results) {
    const [media, variants, uploads] = await Promise.all([
      env.DB.prepare('SELECT r2_key FROM media_assets WHERE couple_id=?').bind(id).all<{ r2_key: string }>(),
      env.DB.prepare('SELECT v.r2_key FROM media_variants v JOIN media_assets a ON a.id=v.media_id WHERE a.couple_id=?').bind(id).all<{ r2_key: string }>(),
      env.DB.prepare("SELECT r2_key_temp AS r2_key FROM media_upload_sessions WHERE couple_id=? AND r2_key_temp IS NOT NULL").bind(id).all<{ r2_key: string }>(),
    ]);
    const keys = [...new Set([...media.results, ...variants.results, ...uploads.results].map((m) => m.r2_key))];
    if (keys.length) await env.MEDIA.delete(keys);
    await env.DB.prepare('DELETE FROM couples WHERE id=?').bind(id).run();
  }
  await env.DB.batch([
    env.DB.prepare("UPDATE couple_invitations SET status='expired' WHERE status IN ('pending','requested') AND expires_at <= ?").bind(now),
    env.DB.prepare('DELETE FROM user_sessions WHERE refresh_expires_at <= ?').bind(now),
    env.DB.prepare('DELETE FROM one_time_codes WHERE expires_at <= ?').bind(now),
    env.DB.prepare('DELETE FROM oauth_attempts WHERE expires_at <= ?').bind(now),
    env.DB.prepare('DELETE FROM realtime_tickets WHERE expires_at <= ?').bind(now),
    env.DB.prepare('DELETE FROM dev_outbox WHERE created_at <= ?').bind(now - DAY_MS),
    env.DB.prepare('DELETE FROM idempotency_keys WHERE created_at <= ?').bind(now - DAY_MS),
    env.DB.prepare('DELETE FROM product_events WHERE created_at <= ?').bind(now - 395 * DAY_MS),
    env.DB.prepare('DELETE FROM question_drafts WHERE updated_at <= ?').bind(now - 180 * DAY_MS),
  ]);
  const letters = await deliverDueFutureLetters(env, now);
  return { couplesPurged: due.results.length, lettersDelivered: letters.delivered, lettersCancelled: letters.cancelled };
}
