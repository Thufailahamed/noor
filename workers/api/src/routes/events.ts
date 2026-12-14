/**
 * Anonymous product analytics. No sign-in, no user ID and no IP address are stored: only the allow-listed
 * events in @noor/validation, keyed by a random install ID. The global API rate limit applies.
 */
import { analyticsEvents } from '@noor/database';
import { analyticsBatchSchema } from '@noor/validation';
import { lt } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { readBody } from '../http';

/** Events are kept 13 months, enough for a year-on-year Ramadan comparison. */
export const ANALYTICS_RETENTION_DAYS = 400;

export const events = new Hono<AppEnv>();

events.post('/', async (c) => {
  const batch = await readBody(c, analyticsBatchSchema);
  const db = drizzle(c.env.DB);
  const receivedAt = Date.now();
  // One statement per row: D1 caps bound parameters per statement. Duplicates (a retried batch) are skipped.
  const inserts = batch.events.map((e) =>
    db
      .insert(analyticsEvents)
      .values({
        id: e.id,
        installId: batch.installId,
        name: e.name,
        props: e.props ?? null,
        day: e.day,
        occurredAt: e.occurredAt,
        receivedAt,
        platform: batch.platform,
        appVersion: batch.appVersion,
        language: batch.language,
      })
      .onConflictDoNothing(),
  );
  const [first, ...rest] = inserts;
  if (first) await db.batch([first, ...rest]);
  return c.json({ accepted: inserts.length }, 202);
});

/** Deletes events past the retention period. Run daily by the cron trigger. */
export async function pruneAnalytics(d1: D1Database, now = Date.now()): Promise<void> {
  await drizzle(d1)
    .delete(analyticsEvents)
    .where(lt(analyticsEvents.receivedAt, now - ANALYTICS_RETENTION_DAYS * 86_400_000));
}
