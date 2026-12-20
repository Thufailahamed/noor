/** Curated date ideas discovery and shared couple plan state. */
import type { CoupleDateIdea, DateIdea } from '@noor-together/types';
import { dateIdeaActionSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { notifySafe, recordConnectionEvent } from '../lib/connection';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';

export const dateIdeaCategories = [
  { key: 'at_home', title: 'At-home dates' }, { key: 'outdoor', title: 'Outdoor activities' }, { key: 'budget', title: 'Budget-friendly dates' },
  { key: 'creative', title: 'Creative activities' }, { key: 'cooking', title: 'Cooking together' }, { key: 'long_distance', title: 'Long-distance dates' },
  { key: 'weekend', title: 'Weekend activities' }, { key: 'anniversary', title: 'Anniversary ideas' }, { key: 'family', title: 'Family-friendly activities' },
  { key: 'meaningful', title: 'Meaningful conversations' }, { key: 'kindness', title: 'Acts of kindness' },
];

export function dateIdeaRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/date-ideas', summary: 'Curated date idea catalog and your shared plan state', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ category: z.string().max(40).optional(), longDistance: z.enum(['1', '0']).optional() }), c.req.query());
    const where = ["status='published'", "review_status='approved'"];
    const args: unknown[] = [];
    if (q.category) { where.push('category=?'); args.push(q.category); }
    if (q.longDistance === '1') where.push('long_distance=1');
    const rows = await all<{ id: string; category: string; title: string; description: string; duration_minutes: number; cost_category: DateIdea['costCategory']; preparation: string; setting: DateIdea['setting']; long_distance: number; illustration_key: string | null }>(c.env,
      `SELECT id,category,title,description,duration_minutes,cost_category,preparation,setting,long_distance,illustration_key FROM date_ideas WHERE ${where.join(' AND ')} ORDER BY position`, ...args);
    const mine = await all<{ id: string; idea_id: string; status: CoupleDateIdea['status']; suggested_by: string | null; note: string | null; planned_for: string | null; updated_at: number }>(c.env,
      'SELECT id,idea_id,status,suggested_by,note,planned_for,updated_at FROM couple_date_ideas WHERE couple_id=? ORDER BY updated_at DESC', c.get('coupleId'));
    return c.json({
      categories: dateIdeaCategories,
      ideas: rows.map((r): DateIdea => ({ id: r.id, category: r.category, title: r.title, description: r.description, durationMinutes: r.duration_minutes, costCategory: r.cost_category, preparation: r.preparation, setting: r.setting, longDistance: Boolean(r.long_distance), illustrationKey: r.illustration_key })),
      mine: mine.map((m): CoupleDateIdea => ({ id: m.id, ideaId: m.idea_id, status: m.status, suggestedBy: m.suggested_by, note: m.note, plannedFor: m.planned_for, updatedAt: m.updated_at })),
    });
  });

  register(app, { method: 'post', path: '/date-ideas/:id/action', summary: 'Save, suggest, accept, decline, plan or complete a date idea', auth: 'paired', body: dateIdeaActionSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, dateIdeaActionSchema);
    const ideaId = c.req.param('id')!;
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const partnerId = c.get('partnerId')!;
    const idea = await first<{ id: string; title: string; long_distance: number }>(c.env, "SELECT id,title,long_distance FROM date_ideas WHERE id=? AND status='published' AND review_status='approved'", ideaId);
    if (!idea) throw notFound();
    const existing = await first<{ id: string; status: CoupleDateIdea['status']; suggested_by: string | null }>(c.env, 'SELECT id,status,suggested_by FROM couple_date_ideas WHERE couple_id=? AND idea_id=?', coupleId, ideaId);
    const now = Date.now();
    let next: { status: CoupleDateIdea['status']; suggestedBy: string | null; note: string | null; plannedFor: string | null } | null = existing ? { status: existing.status, suggestedBy: existing.suggested_by, note: null, plannedFor: null } : null;
    if (input.action === 'unsave' || input.action === 'reset') {
      if (existing) await run(c.env, 'DELETE FROM couple_date_ideas WHERE id=?', existing.id);
      await publish(c.env, coupleId, 'date_idea.updated', userId, { ideaId });
      return c.json({ ok: true, status: null });
    } else if (input.action === 'save') {
      next = { status: existing && existing.status !== 'saved' ? existing.status : 'saved', suggestedBy: existing?.suggested_by ?? null, note: input.note ?? null, plannedFor: null };
    } else if (input.action === 'suggest') {
      next = { status: 'suggested', suggestedBy: userId, note: input.note ?? null, plannedFor: input.plannedFor ?? null };
      await notifySafe(c.env, { userId: partnerId, coupleId, category: 'date_idea', route: '/connect/date-ideas' });
      await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'date_idea_suggested', refId: ideaId, title: `Suggested a date idea: ${idea.title}` });
      await track(c.env, 'date_idea_suggested', userId, coupleId);
    } else if (input.action === 'accept' || input.action === 'decline') {
      if (!existing || existing.status !== 'suggested') throw new ApiError(409, 'invalid_state', 'There is no suggestion to respond to');
      if (existing.suggested_by === userId) throw new ApiError(400, 'own_suggestion', 'Your spouse responds to a suggestion you shared');
      next = { status: input.action === 'accept' ? 'accepted' : 'declined', suggestedBy: existing.suggested_by, note: null, plannedFor: null };
      if (input.action === 'accept') await track(c.env, 'date_idea_accepted', userId, coupleId);
    } else if (input.action === 'plan') {
      if (!existing) throw new ApiError(409, 'invalid_state', 'Save or accept this idea before planning it');
      next = { status: 'planned', suggestedBy: existing.suggested_by, note: input.note ?? null, plannedFor: input.plannedFor ?? null };
    } else if (input.action === 'complete') {
      if (!existing) throw new ApiError(409, 'invalid_state', 'Save this idea before marking it complete');
      next = { status: 'completed', suggestedBy: existing.suggested_by, note: input.note ?? null, plannedFor: null };
      await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'date_idea_completed', refId: ideaId, title: `Completed a date idea: ${idea.title}` });
      await track(c.env, 'date_idea_completed', userId, coupleId);
    }
    if (next) {
      const id = existing?.id ?? uid();
      await run(c.env,
        `INSERT INTO couple_date_ideas (id,couple_id,idea_id,status,suggested_by,note,planned_for,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)
         ON CONFLICT (couple_id,idea_id) DO UPDATE SET status=excluded.status, suggested_by=excluded.suggested_by, note=excluded.note, planned_for=excluded.planned_for, updated_at=excluded.updated_at`,
        id, coupleId, ideaId, next.status, next.suggestedBy, next.note, next.plannedFor, now, now);
    }
    await publish(c.env, coupleId, 'date_idea.updated', userId, { ideaId, status: next?.status ?? '' });
    return c.json({ ok: true, status: next?.status ?? null, plannedFor: next?.plannedFor ?? null });
  });
}
