/**
 * Progress sync: Hifz, khatam plans, daily activity, ayahs read, fasts, milestones and goals.
 * The app does the merging. The server keeps one version counter per user and refuses a write whose base
 * is not the record's current version, answering with the current record so the app can merge and retry.
 */
import { progressPullQuerySchema, progressPushSchema, type ProgressRecord } from '@noor/validation';
import { Hono } from 'hono';
import { requireUser } from '../auth/session';
import type { AppEnv } from '../env';
import { readBody, readQuery } from '../http';

export const progress = new Hono<AppEnv>();
progress.use('*', requireUser);

interface Row {
  kind: ProgressRecord['kind'];
  key: string;
  data: string | null;
  version: number;
}
const toRecord = (r: Row): ProgressRecord => ({
  kind: r.kind,
  key: r.key,
  data: r.data === null ? null : (JSON.parse(r.data) as unknown),
  version: r.version,
});

progress.get('/', async (c) => {
  const { since, limit } = readQuery(c, progressPullQuerySchema);
  const { results } = await c.env.DB.prepare(
    'SELECT kind, key, data, version FROM progress_records WHERE user_id = ? AND version > ? ORDER BY version LIMIT ?',
  )
    .bind(c.get('userId'), since, limit + 1)
    .all<Row>();
  const page = results.slice(0, limit);
  return c.json({
    records: page.map(toRecord),
    cursor: page.at(-1)?.version ?? since,
    more: results.length > limit,
  });
});

// Writes only when `base` is the record's current version (0: no record yet), with the user's next version.
const WRITE = `
INSERT INTO progress_records (user_id, kind, key, data, version, updated_at)
SELECT ?1, ?2, ?3, ?4, COALESCE((SELECT MAX(version) FROM progress_records WHERE user_id = ?1), 0) + 1, ?5
WHERE ?6 = COALESCE((SELECT version FROM progress_records WHERE user_id = ?1 AND kind = ?2 AND key = ?3), 0)
ON CONFLICT (user_id, kind, key) DO UPDATE SET data = excluded.data, version = excluded.version, updated_at = excluded.updated_at
RETURNING version`;

progress.post('/', async (c) => {
  const { changes } = await readBody(c, progressPushSchema);
  const userId = c.get('userId');
  const now = Date.now();
  // One transaction: versions stay unique and in order even with two devices writing at once.
  const results = await c.env.DB.batch<{ version: number }>(
    changes.map((ch) =>
      c.env.DB.prepare(WRITE).bind(userId, ch.kind, ch.key, ch.data === null ? null : JSON.stringify(ch.data), now, ch.base),
    ),
  );
  const applied: { kind: string; key: string; version: number }[] = [];
  const stale: typeof changes = [];
  changes.forEach((ch, i) => {
    const version = results[i]?.results[0]?.version;
    if (version === undefined) stale.push(ch);
    else applied.push({ kind: ch.kind, key: ch.key, version });
  });
  const conflicts: ProgressRecord[] = [];
  for (const ch of stale) {
    const row = await c.env.DB.prepare(
      'SELECT kind, key, data, version FROM progress_records WHERE user_id = ? AND kind = ? AND key = ?',
    )
      .bind(userId, ch.kind, ch.key)
      .first<Row>();
    if (row) conflicts.push(toRecord(row));
  }
  return c.json({ applied, conflicts });
});
