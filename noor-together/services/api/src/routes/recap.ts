/** Optional monthly connection recap with explicit user selection. No scores, rankings or private entries. */
import type { ConnectionRecap, RecapCandidate } from '@noor-together/types';
import { recapSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { recordConnectionEvent } from '../lib/connection';
import { all, first, run, track, uid } from '../lib/db';
import { notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';

function monthRange(month: string) {
  const start = Date.parse(`${month}-01T00:00:00Z`);
  const [y, m] = month.split('-').map(Number);
  const end = Date.UTC(y!, m!, 1);
  return { start, end };
}

async function candidatesFor(env: Env, coupleId: string, month: string): Promise<RecapCandidate[]> {
  const { start, end } = monthRange(month);
  const [questions, memories, appreciations, letters, journeys, dates, interactions, milestones, photos] = await Promise.all([
    all<{ id: string; text: string; revealed_at: number }>(env, `SELECT d.id,q.text,d.revealed_at FROM daily_questions d JOIN questions q ON q.id=d.question_id WHERE d.couple_id=? AND d.revealed_at>=? AND d.revealed_at<? ORDER BY d.revealed_at DESC LIMIT 20`, coupleId, start, end),
    all<{ id: string; title: string; created_at: number }>(env, 'SELECT id,title,created_at FROM connection_memories WHERE couple_id=? AND created_at>=? AND created_at<? ORDER BY created_at DESC LIMIT 20', coupleId, start, end),
    all<{ id: string; body: string; created_at: number }>(env, 'SELECT id,substr(body,1,80) AS body,created_at FROM appreciations WHERE couple_id=? AND created_at>=? AND created_at<? ORDER BY created_at DESC LIMIT 20', coupleId, start, end),
    all<{ id: string; title: string | null; created_at: number }>(env, `SELECT id,title,created_at FROM love_notes WHERE couple_id=? AND status IN ('sent','delivered') AND deleted_at IS NULL AND created_at>=? AND created_at<? ORDER BY created_at DESC LIMIT 20`, coupleId, start, end),
    all<{ id: string; title: string; completed_at: number }>(env, 'SELECT id,title,completed_at FROM journey_keepsakes WHERE couple_id=? AND completed_at>=? AND completed_at<? ORDER BY completed_at DESC LIMIT 20', coupleId, start, end),
    all<{ idea_id: string; title: string; updated_at: number }>(env, `SELECT c.idea_id,d.title,c.updated_at FROM couple_date_ideas c JOIN date_ideas d ON d.id=c.idea_id WHERE c.couple_id=? AND c.status='completed' AND c.updated_at>=? AND c.updated_at<? ORDER BY c.updated_at DESC LIMIT 20`, coupleId, start, end),
    all<{ id: string; interaction_key: string; created_at: number }>(env, 'SELECT id,interaction_key,created_at FROM emotional_interactions WHERE couple_id=? AND created_at>=? AND created_at<? ORDER BY created_at DESC LIMIT 20', coupleId, start, end),
    all<{ id: string; title: string; happened_on: string }>(env, `SELECT id,title,happened_on FROM couple_milestones WHERE couple_id=? AND happened_on>=? AND happened_on<? LIMIT 20`, coupleId, `${month}-01`, `${month}-31`),
    all<{ id: string; created_at: number }>(env, `SELECT m.id,m.created_at FROM messages m JOIN message_attachments a ON a.message_id=m.id WHERE m.couple_id=? AND a.kind='photo' AND m.deleted_at IS NULL AND m.created_at>=? AND m.created_at<? GROUP BY m.id ORDER BY m.created_at DESC LIMIT 12`, coupleId, start, end),
  ]);
  const list: RecapCandidate[] = [];
  questions.forEach((q) => list.push({ id: `question:${q.id}`, type: 'question', title: q.text.slice(0, 100), subtitle: 'A question you both answered', createdAt: q.revealed_at, sourceId: q.id, sensitive: false }));
  memories.forEach((m) => list.push({ id: `memory:${m.id}`, type: 'memory', title: m.title, subtitle: 'Saved memory', createdAt: m.created_at, sourceId: m.id }));
  appreciations.forEach((a) => list.push({ id: `appreciation:${a.id}`, type: 'appreciation', title: a.body, subtitle: 'Appreciation shared', createdAt: a.created_at, sourceId: a.id }));
  letters.forEach((l) => list.push({ id: `letter:${l.id}`, type: 'letter', title: l.title || 'A letter you shared', subtitle: 'Love letter', createdAt: l.created_at, sourceId: l.id }));
  journeys.forEach((j) => list.push({ id: `journey:${j.id}`, type: 'journey', title: j.title, subtitle: 'Journey completed', createdAt: j.completed_at, sourceId: j.id }));
  dates.forEach((d) => list.push({ id: `date_idea:${d.idea_id}`, type: 'date_idea', title: d.title, subtitle: 'Date idea completed', createdAt: d.updated_at, sourceId: d.idea_id }));
  interactions.forEach((i) => list.push({ id: `interaction:${i.id}`, type: 'interaction', title: String(i.interaction_key).replaceAll('-', ' '), subtitle: 'A gesture shared', createdAt: i.created_at, sourceId: i.id }));
  milestones.forEach((m) => list.push({ id: `milestone:${m.id}`, type: 'milestone', title: m.title, subtitle: 'Milestone', createdAt: Date.parse(`${m.happened_on}T00:00:00Z`), sourceId: m.id }));
  photos.forEach((p) => list.push({ id: `photo:${p.id}`, type: 'photo', title: 'A photo you shared', subtitle: 'Shared photo', createdAt: p.created_at, sourceId: p.id }));
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

const toRecap = (r: Record<string, unknown>): ConnectionRecap => ({
  id: String(r.id), month: String(r.month), title: String(r.title), note: r.note ? String(r.note) : null,
  items: JSON.parse(String(r.items ?? '[]')), createdAt: Number(r.created_at), updatedAt: Number(r.updated_at),
});

export function recapRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/connection/recap/candidates', summary: 'Selectable moments from a month for your recap', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const { month } = validate(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }), c.req.query());
    return c.json({ month, items: await candidatesFor(c.env, c.get('coupleId'), month) });
  });

  register(app, { method: 'get', path: '/connection/recap', summary: 'Your saved monthly recap', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const { month } = validate(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }), c.req.query());
    const row = await first<Record<string, unknown>>(c.env, 'SELECT id,month,title,note,items,created_at,updated_at FROM connection_recaps WHERE couple_id=? AND month=?', c.get('coupleId'), month);
    return c.json({ recap: row ? toRecap(row) : null });
  });

  register(app, { method: 'get', path: '/connection/recaps', summary: 'Your recent monthly recaps', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT id,month,title,note,items,created_at,updated_at FROM connection_recaps WHERE couple_id=? ORDER BY month DESC LIMIT 12', c.get('coupleId'));
    return c.json({ items: rows.map(toRecap) });
  });

  register(app, { method: 'put', path: '/connection/recap', summary: 'Save or update a monthly recap with your selected items', auth: 'couple', body: recapSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, recapSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const allowed = new Set(['question', 'memory', 'appreciation', 'letter', 'journey', 'date_idea', 'interaction', 'milestone', 'photo']);
    const clean = input.items.filter((i) => allowed.has(i.type)).slice(0, 40);
    const now = Date.now();
    const existing = await first<{ id: string }>(c.env, 'SELECT id FROM connection_recaps WHERE couple_id=? AND month=?', coupleId, input.month);
    const id = existing?.id ?? uid();
    await run(c.env,
      `INSERT INTO connection_recaps (id,couple_id,month,title,note,items,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)
       ON CONFLICT (couple_id,month) DO UPDATE SET title=excluded.title, note=excluded.note, items=excluded.items, updated_at=excluded.updated_at`,
      id, coupleId, input.month, input.title, input.note ?? null, JSON.stringify(clean), userId, now, now);
    await run(c.env, "INSERT INTO connection_events (id,couple_id,actor_id,kind,ref_id,title,visibility,created_at) VALUES (?,?,?,'recap_saved',?,?,'shared',?)", uid(), coupleId, userId, id, `Saved our ${input.month} recap`, now);
    await track(c.env, 'connection_recap_saved', userId, coupleId);
    await publish(c.env, coupleId, 'recap.updated', userId, { month: input.month });
    return c.json(toRecap((await first<Record<string, unknown>>(c.env, 'SELECT id,month,title,note,items,created_at,updated_at FROM connection_recaps WHERE id=?', id))!), 201);
  });

  register(app, { method: 'delete', path: '/connection/recaps/:id', summary: 'Remove a saved recap', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'DELETE FROM connection_recaps WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });
}
