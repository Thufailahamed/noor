// Companion-only routes, mounted on the shared Worker app.
import { Hono } from 'hono';
import { app } from '../../../workers/api/src/index';
import { requireUser } from '../../../workers/api/src/auth/session';
import { readBody, ApiError } from '../../../workers/api/src/http';
import { z } from 'zod';

const flags = z.object({ stage: z.boolean(), voice: z.boolean() });
const companion = new Hono();
async function settings(env) {
  const value = await env.CACHE.get('companion:features:v1', 'json');
  return flags.parse(value ?? { stage: true, voice: true });
}
companion.get('/features', async (c) => c.json(await settings(c.env)));
// Roles come exclusively from private Worker bindings, never request parameters.
const member = (csv, id) =>
  !!id &&
  (csv ?? '')
    .split(',')
    .map((v) => v.trim())
    .includes(id);
const roles = (c) => ({
  admin: member(c.env.COMPANION_ADMINS, c.get('userId')),
  reviewer: member(c.env.COMPANION_REVIEWERS, c.get('userId')),
});
const denied = () => {
  throw new ApiError(403, 'forbidden', 'Access denied');
};
companion.get('/manage', requireUser, async (c) => {
  const access = roles(c);
  if (!access.admin && !access.reviewer) return denied();
  const queue = await c.env.DB.prepare(
    "SELECT item_id, version, category, source, content, submitted_by = ? AS own FROM companion_reviews WHERE status='draft' ORDER BY updated_at LIMIT 20",
  )
    .bind(c.get('userId'))
    .all();
  return c.json({ ...access, features: await settings(c.env), queue: queue.results });
});
companion.put('/manage/features', requireUser, async (c) => {
  if (!roles(c).admin) return denied();
  const update = await readBody(c, flags);
  await c.env.DB.prepare(
    "INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,metadata,created_at) VALUES(?,?,'settings_requested','companion','lulu',?,?)",
  )
    .bind(c.get('requestId'), c.get('userId'), JSON.stringify(update), Date.now())
    .run();
  await c.env.CACHE.put('companion:features:v1', JSON.stringify(update));
  return c.json(update);
});
companion.post('/manage/review', requireUser, async (c) => {
  if (!roles(c).reviewer) return denied();
  const { id, version, status } = await readBody(
    c,
    z.strictObject({
      id: z.string().trim().min(1).max(128),
      version: z.number().int().positive(),
      status: z.enum(['reviewed', 'withdrawn']),
    }),
  );
  const db = c.env.DB,
    user = c.get('userId');
  const record = await db
    .prepare(
      "SELECT * FROM companion_reviews WHERE item_id=? AND version=? AND status='draft' AND submitted_by IS NOT NULL AND submitted_by!=?",
    )
    .bind(id, version, user)
    .first();
  if (!record) return denied();
  if (status === 'reviewed') {
    const content = JSON.parse(record.content);
    if (!content.arabic?.trim() && !content.translation?.trim())
      throw new ApiError(422, 'missing_text', 'Missing text');
    if (record.category === 'hadith' && !content.grade?.trim())
      throw new ApiError(422, 'missing_grade', 'Missing hadith grade');
  }
  const result = await db
    .prepare(
      "UPDATE companion_reviews SET status=?,reviewer_id=?,updated_at=? WHERE item_id=? AND version=? AND status='draft' AND content=? AND source=? AND submitted_by=? AND category=?",
    )
    .bind(status, user, Date.now(), id, version, record.content, record.source, record.submitted_by, record.category)
    .run();
  if (!result.meta.changes) throw new ApiError(409, 'changed', 'Reload the queue');
  return c.json({ status });
});

app.route('/api/v1/companion', companion);
