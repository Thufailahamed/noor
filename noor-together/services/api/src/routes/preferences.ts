import type { PreferenceCategory, PreferenceDefinition, PreferenceProfile, PreferenceQuestion, UserRelationshipPreference } from '@noor-together/types';
import { preferenceResponseSchema, userPreferenceSchema, userPreferenceUpdateSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { recordConnectionEvent } from '../lib/connection';
import { all, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody } from '../lib/http';
import { register } from '../lib/router';

interface PrefRow {
  id: string; category_key: string; preference_key: string | null; title: string; description: string | null;
  importance: number; shared: number; created_at: number; updated_at: number;
}
const toPref = (r: PrefRow): UserRelationshipPreference => ({
  id: r.id, categoryKey: r.category_key, preferenceKey: r.preference_key, title: r.title, description: r.description,
  importance: r.importance, shared: Boolean(r.shared), createdAt: r.created_at, updatedAt: r.updated_at,
});

const suggestedActivities: Record<string, string[]> = {
  words: ['Leave a short note of encouragement', 'Name one specific quality you appreciate', 'Send a kind message during the day'],
  time: ['Plan a 20-minute screen-free talk', 'Share tea or coffee without distractions', 'Take a slow walk together'],
  gifts: ['Bring a small favourite treat', 'Save a photo or memory as a little surprise', 'Pick a small token tied to a shared memory'],
  support: ['Offer help with one task before being asked', 'Ask what would lighten their day', 'Share a chore together'],
  affection: ['Offer a long, warm hug', 'Hold hands during a walk', 'Sit close during a quiet evening'],
  activities: ['Try a short shared hobby', 'Cook or prepare a meal together', 'Do a puzzle or play a quiet game'],
  reassurance: ['Listen without rushing to fix', 'Say clearly that you are there for them', 'Check in gently during a busy week'],
  space: ['Offer unhurried quiet time', 'Support a personal hobby without pressure', 'Check in softly rather than asking repeatedly'],
};

async function profileFor(env: Env, userId: string, coupleId: string, partnerId: string | null): Promise<PreferenceProfile> {
  const [categories, definitions, questions, responses, own, sharedPartner] = await Promise.all([
    all<{ key: string; title: string; description: string }>(env, 'SELECT key,title,description FROM preference_categories ORDER BY position'),
    all<{ key: string; category_key: string; title: string; description: string; prompt: string | null }>(env, 'SELECT key,category_key,title,description,prompt FROM relationship_preference_definitions WHERE active=1 ORDER BY position'),
    all<{ key: string; category_key: string; text: string; options: string }>(env, 'SELECT key,category_key,text,options FROM preference_questions WHERE active=1 ORDER BY position'),
    all<{ question_key: string; response: string }>(env, 'SELECT question_key,response FROM preference_discovery_responses WHERE user_id=?', userId),
    all<PrefRow>(env, 'SELECT id,category_key,preference_key,title,description,importance,shared,created_at,updated_at FROM user_relationship_preferences WHERE user_id=? ORDER BY created_at', userId),
    partnerId
      ? all<PrefRow>(env, 'SELECT id,category_key,preference_key,title,description,importance,shared,created_at,updated_at FROM user_relationship_preferences WHERE user_id=? AND shared=1 ORDER BY created_at', partnerId)
      : Promise.resolve([]),
  ]);
  return {
    categories: categories.map((c): PreferenceCategory => ({ key: c.key, title: c.title, description: c.description })),
    definitions: definitions.map((d): PreferenceDefinition => ({ key: d.key, categoryKey: d.category_key, title: d.title, description: d.description, prompt: d.prompt })),
    questions: questions.map((q): PreferenceQuestion => ({ key: q.key, categoryKey: q.category_key, text: q.text, options: JSON.parse(q.options) as string[] })),
    responses: responses.map((r) => ({ questionKey: r.question_key, response: r.response })),
    preferences: own.map(toPref),
    shared: sharedPartner.map(toPref),
  };
}

export function preferenceRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/relationship-preferences', summary: 'Preference catalog, discovery questions, own and shared preferences', auth: 'couple' }, requireUser, requireCouple(), async (c) =>
    c.json(await profileFor(c.env, c.get('userId'), c.get('coupleId'), c.get('partnerId'))));

  register(app, { method: 'get', path: '/relationship-preferences/shared', summary: "Preferences your spouse chose to share", auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const partnerId = c.get('partnerId');
    if (!partnerId) return c.json({ items: [] });
    const rows = await all<PrefRow>(c.env, 'SELECT id,category_key,preference_key,title,description,importance,shared,created_at,updated_at FROM user_relationship_preferences WHERE user_id=? AND shared=1 ORDER BY created_at', partnerId);
    return c.json({ items: rows.map(toPref) });
  });

  register(app, { method: 'post', path: '/relationship-preferences/responses', summary: 'Answer a preference discovery question', auth: 'couple', body: preferenceResponseSchema }, requireUser, requireCouple(), async (c) => {
    const { questionKey, response } = await readBody(c, preferenceResponseSchema);
    if (!(await first(c.env, 'SELECT 1 AS ok FROM preference_questions WHERE key=? AND active=1', questionKey))) throw notFound();
    const now = Date.now();
    await run(c.env,
      `INSERT INTO preference_discovery_responses (id,user_id,question_key,response,created_at,updated_at) VALUES (?,?,?,?,?,?)
       ON CONFLICT (user_id,question_key) DO UPDATE SET response=excluded.response, updated_at=excluded.updated_at`,
      uid(), c.get('userId'), questionKey, response, now, now);
    return c.json({ questionKey, response }, 201);
  });

  register(app, { method: 'get', path: '/relationship-preferences/suggestions', summary: 'Activity ideas based on stated preferences (no scoring)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const profile = await profileFor(c.env, c.get('userId'), c.get('coupleId'), c.get('partnerId'));
    const seen = new Set<string>();
    const items: { categoryKey: string; title: string; suggestions: string[] }[] = [];
    for (const p of [...profile.preferences, ...profile.shared]) {
      if (seen.has(p.categoryKey)) continue;
      seen.add(p.categoryKey);
      const cat = profile.categories.find((x) => x.key === p.categoryKey);
      items.push({ categoryKey: p.categoryKey, title: cat?.title ?? p.categoryKey, suggestions: suggestedActivities[p.categoryKey] ?? [] });
    }
    return c.json({ items });
  });

  register(app, { method: 'post', path: '/relationship-preferences', summary: 'Add a personal relationship preference', auth: 'couple', body: userPreferenceSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, userPreferenceSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const cat = await first<{ key: string; title: string }>(c.env, 'SELECT key,title FROM preference_categories WHERE key=?', input.categoryKey);
    if (!cat) throw new ApiError(400, 'validation_failed', 'Unknown preference category');
    let title = input.title?.trim();
    let description = input.description ?? null;
    if (input.preferenceKey) {
      const def = await first<{ title: string; description: string; category_key: string }>(c.env, 'SELECT title,description,category_key FROM relationship_preference_definitions WHERE key=? AND active=1', input.preferenceKey);
      if (!def || def.category_key !== input.categoryKey) throw new ApiError(400, 'validation_failed', 'Unknown preference');
      title ||= def.title;
      if (description === null) description = def.description || null;
    }
    if (!title) throw new ApiError(400, 'validation_failed', 'Describe your preference in your own words');
    const id = uid();
    const now = Date.now();
    const shared = input.shared ?? false;
    await run(c.env,
      'INSERT INTO user_relationship_preferences (id,user_id,category_key,preference_key,title,description,importance,shared,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      id, userId, input.categoryKey, input.preferenceKey ?? null, title, description, input.importance ?? 3, shared ? 1 : 0, now, now);
    const snapshot = JSON.stringify({ categoryKey: input.categoryKey, preferenceKey: input.preferenceKey ?? null, title, description, importance: input.importance ?? 3, shared });
    await run(c.env, 'INSERT INTO user_relationship_preference_history (id,user_id,preference_id,action,snapshot,created_at) VALUES (?,?,?,?,?,?)', uid(), userId, id, 'created', snapshot, now);
    if (shared) {
      await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'preference_shared', refId: id, title: 'Shared a relationship preference' });
      await publish(c.env, coupleId, 'preference.updated', userId, { preferenceId: id });
    }
    const row = (await first<PrefRow>(c.env, 'SELECT id,category_key,preference_key,title,description,importance,shared,created_at,updated_at FROM user_relationship_preferences WHERE id=?', id))!;
    return c.json(toPref(row), 201);
  });

  register(app, { method: 'patch', path: '/relationship-preferences/:id', summary: 'Edit your own preference (keeps history)', auth: 'couple', body: userPreferenceUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, userPreferenceUpdateSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const row = await first<PrefRow>(c.env, 'SELECT id,category_key,preference_key,title,description,importance,shared,created_at,updated_at FROM user_relationship_preferences WHERE id=? AND user_id=?', id, userId);
    if (!row) throw notFound();
    if (row.preference_key && input.title !== undefined && !input.title.trim()) throw new ApiError(400, 'validation_failed', 'Describe your preference in your own words');
    const next = {
      categoryKey: input.categoryKey ?? row.category_key, preferenceKey: input.preferenceKey !== undefined ? input.preferenceKey : row.preference_key,
      title: input.title?.trim() || row.title, description: input.description !== undefined ? input.description : row.description,
      importance: input.importance ?? row.importance, shared: input.shared !== undefined ? input.shared : Boolean(row.shared),
    };
    const now = Date.now();
    await run(c.env, 'UPDATE user_relationship_preferences SET category_key=?, preference_key=?, title=?, description=?, importance=?, shared=?, updated_at=? WHERE id=?',
      next.categoryKey, next.preferenceKey, next.title, next.description, next.importance, next.shared ? 1 : 0, now, id);
    await run(c.env, 'INSERT INTO user_relationship_preference_history (id,user_id,preference_id,action,snapshot,created_at) VALUES (?,?,?,?,?,?)', uid(), userId, id, 'updated', JSON.stringify(next), now);
    if (next.shared) await publish(c.env, coupleId, 'preference.updated', userId, { preferenceId: id });
    else await run(c.env, "DELETE FROM connection_events WHERE couple_id=? AND kind='preference_shared' AND ref_id=?", coupleId, id);
    const fresh = (await first<PrefRow>(c.env, 'SELECT id,category_key,preference_key,title,description,importance,shared,created_at,updated_at FROM user_relationship_preferences WHERE id=?', id))!;
    return c.json(toPref(fresh));
  });

  register(app, { method: 'delete', path: '/relationship-preferences/:id', summary: 'Remove your own preference', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const id = c.req.param('id')!;
    const row = await first<PrefRow>(c.env, 'SELECT id,category_key,preference_key,title,description,importance,shared,created_at,updated_at FROM user_relationship_preferences WHERE id=? AND user_id=?', id, userId);
    if (!row) throw notFound();
    await run(c.env, 'DELETE FROM user_relationship_preferences WHERE id=? AND user_id=?', id, userId);
    await run(c.env, 'INSERT INTO user_relationship_preference_history (id,user_id,preference_id,action,snapshot,created_at) VALUES (?,?,?,?,?,?)', uid(), userId, id, 'deleted', JSON.stringify(toPref(row)), Date.now());
    await run(c.env, "DELETE FROM connection_events WHERE couple_id=? AND kind='preference_shared' AND ref_id=?", c.get('coupleId'), id);
    await publish(c.env, c.get('coupleId'), 'preference.updated', userId, { preferenceId: id });
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/relationship-preferences/history', summary: 'Your preference change history', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ id: string; preference_id: string | null; action: string; snapshot: string; created_at: number }>(c.env,
      'SELECT id,preference_id,action,snapshot,created_at FROM user_relationship_preference_history WHERE user_id=? ORDER BY created_at DESC LIMIT 100', c.get('userId'));
    return c.json({ items: rows.map((r) => ({ id: r.id, preferenceId: r.preference_id, action: r.action, snapshot: JSON.parse(r.snapshot), createdAt: r.created_at })) });
  });
}
