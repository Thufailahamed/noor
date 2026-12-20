import { getGame } from '@noor-together/game-engine';
import { adminContentRoutes } from './admin-content';
import { adminDeenRoutes } from './deen-admin';
import { adminMemoriesRoutes } from './memories-admin';
import { adminCreativeRoutes } from './creative-admin';
import { adminLifeRoutes } from './life-admin';
import { adminAcademyRoutes } from './academy-admin';
import {studio} from './studio';
/**
 * Role based administration. No route here returns messages, answers, moods, journals, photos or any other
 * private couple content. Every change and every account listing is audited.
 */
import { flagSchema, pageSchema, reviewSchema } from '@noor-together/validation';
import type { Hono, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { requireUser, revokeAll } from '../auth/session';
import type { AppEnv } from '../env';
import { all, audit, first, run, stmt, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';

export const permit = (permission: string): MiddlewareHandler<AppEnv> => async (c, next) => {
  const row = await first(c.env,
    'SELECT 1 AS ok FROM admin_users a JOIN admin_permissions p ON p.role_key=a.role_key WHERE a.user_id=? AND p.permission=?', c.get('userId'), permission);
  if (!row) throw new ApiError(403, 'forbidden', 'You do not have access to this');
  await next();
};

export function adminRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/admin/me', summary: 'Role and permissions', auth: 'admin' }, requireUser, async (c) => {
    const rows = await all<{ role_key: string; permission: string }>(c.env,
      'SELECT a.role_key,p.permission FROM admin_users a JOIN admin_permissions p ON p.role_key=a.role_key WHERE a.user_id=?', c.get('userId'));
    if (!rows.length) throw new ApiError(403, 'forbidden', 'You do not have access to this');
    return c.json({ role: rows[0]!.role_key, permissions: rows.map((r) => r.permission) });
  });

  const get = (path: string, permission: string, summary: string, sql: string, audited = false) =>
    register(app, { method: 'get', path: `/admin/${path}`, summary, auth: 'admin' }, requireUser, permit(permission), async (c) => {
      const { limit, cursor } = validate(pageSchema, c.req.query());
      const items = await all(c.env, `${sql} LIMIT ?1 OFFSET ?2`, limit, cursor ?? 0);
      if (audited) await audit(c.env, c.get('userId'), `admin.list.${path}`, path, '*').run();
      return c.json({ items, nextCursor: items.length === limit ? String((cursor ?? 0) + limit) : null });
    });

  get('garden-events','catalog.manage','Garden schedule','SELECT * FROM garden_events ORDER BY name');
  studio(app,permit('catalog.manage'));
  adminContentRoutes(app, permit);
  adminDeenRoutes(app, permit);
  adminMemoriesRoutes(app, permit);
  adminCreativeRoutes(app, permit);
  adminLifeRoutes(app, permit);
  adminAcademyRoutes(app, permit);
  get('starter','catalog.manage','Starter inventory',"SELECT id,starter_count,status FROM item_catalog WHERE collection_id='hearth' ORDER BY id");
  get('users', 'users.read', 'Accounts (no private content)', "SELECT id, substr(email,1,2)||'***'||substr(email,instr(email,'@')) AS email, status, email_verified, created_at FROM users ORDER BY created_at DESC", true);
  get('couples', 'couples.read', 'Couple spaces (counts only)', "SELECT c.id, c.status, (SELECT COUNT(*) FROM couple_members m WHERE m.couple_id=c.id AND m.status='active') AS members, c.created_at FROM couples c ORDER BY c.created_at DESC", true);
  get('flags', 'overview.read', 'Feature flags', 'SELECT key, enabled, description FROM feature_flags ORDER BY key');
  get('audit', 'audit.read', 'Audit log', 'SELECT actor_id, action, target_type, target_id, created_at FROM audit_logs ORDER BY created_at DESC');
  get('questions', 'content.read', 'Question library', 'SELECT id, category_key AS category, text, status, review_status, sensitivity, premium, version FROM questions ORDER BY category_key, id');
  get('categories', 'content.read', 'Question categories', 'SELECT key, position, (SELECT COUNT(*) FROM questions q WHERE q.category_key=key) AS questions FROM question_categories ORDER BY position');
  register(app, { method: 'get', path: '/admin/games', summary: 'Game catalog and aggregate game counters', auth: 'admin' }, requireUser, permit('content.read'), async c => {
    const {limit,cursor}=validate(pageSchema,c.req.query());
    const rows=await all<{key:string;status:string;premium:number;coins:number|null;daily_limit:number|null;completed:number;active:number}>(c.env,
      `SELECT g.key,g.status,g.premium,r.amount AS coins,r.daily_limit,
       (SELECT COUNT(*) FROM game_sessions s WHERE s.game_key=g.key AND s.status='completed') AS completed,
       (SELECT COUNT(*) FROM game_sessions s WHERE s.game_key=g.key AND s.status='active' AND s.expires_at>unixepoch()*1000) AS active
       FROM game_definitions g LEFT JOIN reward_definitions r ON r.key='game.'||g.key||'.complete' AND r.currency='coins' ORDER BY g.key LIMIT ? OFFSET ?`,limit,cursor??0);
    const items=rows.map(row=>{const game=getGame(row.key);return {...row,title:game?.info.title??row.key,version:game?.info.version??null,coins:row.coins??game?.info.reward.coins??0,daily_limit:row.daily_limit??5};});
    return c.json({items,nextCursor:items.length===limit?String((cursor??0)+limit):null});
  });

  const gameSettings=z.object({status:z.enum(['planned','beta','live']),coins:z.number().int().min(0).max(100),dailyLimit:z.number().int().min(0).max(20)});
  register(app,{method:'put',path:'/admin/games/:key',summary:'Update game publication and bounded completion reward',auth:'admin',body:gameSettings},requireUser,permit('catalog.manage'),async c=>{
    const key=c.req.param('key')!;
    if(!getGame(key)||!await first(c.env,'SELECT key FROM game_definitions WHERE key=?',key))throw notFound();
    const value=await readBody(c,gameSettings);
    await c.env.DB.batch([
      stmt(c.env,'UPDATE game_definitions SET status=? WHERE key=?',value.status,key),
      stmt(c.env,"INSERT INTO reward_definitions(key,currency,amount,daily_limit) VALUES (?,'coins',?,?) ON CONFLICT(key) DO UPDATE SET currency='coins',amount=excluded.amount,daily_limit=excluded.daily_limit",`game.${key}.complete`,value.coins,value.dailyLimit),
      audit(c.env,c.get('userId'),'game.settings','game',key),
    ]);
    return c.body(null,204);
  });
  get('content', 'content.read', 'Islamic content and review state', 'SELECT i.id, i.classification, i.title, i.version, i.review_status, i.publication_status, s.reference AS source FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id ORDER BY i.updated_at DESC');
  get('reports', 'support.manage', 'Content reports', 'SELECT id, target_type, target_id, reason, status, created_at FROM content_reports ORDER BY created_at DESC');
  get('support', 'support.manage', 'Support requests', 'SELECT id, subject, status, created_at FROM support_requests ORDER BY created_at DESC');

  register(app, { method: 'get', path: '/admin/overview', summary: 'Aggregate metrics', auth: 'admin' }, requireUser, permit('overview.read'), async (c) => {
    const day = 86_400_000;
    const now = Date.now();
    const metrics = await first(c.env,
      `SELECT (SELECT COUNT(*) FROM users) AS users,
        (SELECT COUNT(*) FROM couples WHERE status='active') AS couple_spaces,
        (SELECT COUNT(*) FROM (SELECT couple_id FROM couple_members WHERE status='active' GROUP BY couple_id HAVING COUNT(*)=2)) AS paired_couples,
        (SELECT COUNT(DISTINCT couple_id) FROM product_events WHERE couple_id IS NOT NULL AND created_at>?1) AS daily_active_couples,
        (SELECT COUNT(DISTINCT couple_id) FROM product_events WHERE couple_id IS NOT NULL AND created_at>?2) AS weekly_active_couples,
        (SELECT COUNT(DISTINCT couple_id) FROM product_events WHERE couple_id IS NOT NULL AND created_at>?3) AS monthly_active_couples,
        (SELECT COUNT(*) FROM product_events WHERE name='daily_activity_completed' AND created_at>?1) AS daily_activities,
        (SELECT COUNT(*) FROM product_events WHERE name='mutual_reveal_completed') AS mutual_reveals,
        (SELECT COUNT(*) FROM product_events WHERE name='daily_question_opened' AND created_at>?1) AS daily_questions_opened,
        (SELECT COUNT(*) FROM product_events WHERE name='question_answered' AND created_at>?1) AS questions_answered,
        (SELECT COUNT(*) FROM product_events WHERE name='mood_checkin_completed' AND created_at>?2) AS mood_checkins_7d,
        (SELECT COUNT(*) FROM product_events WHERE name='love_note_sent' AND created_at>?2) AS love_notes_7d,
        (SELECT COUNT(*) FROM product_events WHERE name='emotional_interaction_sent' AND created_at>?2) AS interactions_7d,
        (SELECT COUNT(*) FROM product_events WHERE name='journey_started' AND created_at>?2) AS journeys_started_7d,
        (SELECT COUNT(*) FROM product_events WHERE name='journey_completed' AND created_at>?2) AS journeys_completed_7d,
        (SELECT COUNT(*) FROM product_events WHERE name='message_sent' AND created_at>?2) AS messages_7d,
        (SELECT COUNT(*) FROM product_events WHERE name='notification_opened' AND created_at>?2) AS notifications_opened_7d,
        (SELECT ROUND(1.0 * (SELECT COUNT(*) FROM daily_questions WHERE revealed_at IS NOT NULL) / NULLIF((SELECT COUNT(*) FROM daily_questions),0), 3)) AS question_reveal_rate,
        (SELECT ROUND(1.0 * (SELECT COUNT(DISTINCT CASE WHEN created_at <= ?4 THEN id END) FROM couples) * 0, 3)) AS _unused,
        (SELECT ROUND(1.0 * COUNT(DISTINCT CASE WHEN EXISTS (SELECT 1 FROM product_events e WHERE e.couple_id=c.id AND e.created_at >= c.created_at + 6*86400000) THEN c.id END) / NULLIF(COUNT(CASE WHEN c.created_at <= ?4 THEN 1 END),0), 3) FROM couples c) AS retention_d7_rate,
        (SELECT COUNT(*) FROM subscriptions WHERE status IN ('active','grace') AND period_end>?5) AS active_subscriptions`,
      now - day, now - 7 * day, now - 30 * day, now - 7 * day, now);
    return c.json({ metrics });
  });

  register(app, { method: 'put', path: '/admin/flags/:key', summary: 'Toggle a flag', auth: 'admin', body: flagSchema }, requireUser, permit('flags.manage'), async (c) => {
    const { enabled } = await readBody(c, flagSchema);
    const key = c.req.param('key')!;
    const res = await run(c.env, 'UPDATE feature_flags SET enabled=?, updated_at=? WHERE key=?', Number(enabled), Date.now(), key);
    if (!res.meta.changes) throw notFound();
    await audit(c.env, c.get('userId'), `flag.${enabled ? 'enabled' : 'disabled'}`, 'flag', key).run();
    return c.body(null, 204);
  });

  const statusSchema = z.object({ status: z.enum(['active', 'suspended']) });
  register(app, { method: 'put', path: '/admin/users/:id/status', summary: 'Suspend or restore', auth: 'admin', body: statusSchema }, requireUser, permit('users.manage'), async (c) => {
    const { status } = await readBody(c, statusSchema);
    const id = c.req.param('id')!;
    const res = await run(c.env, 'UPDATE users SET status=?, updated_at=? WHERE id=?', status, Date.now(), id);
    if (!res.meta.changes) throw notFound();
    if (status === 'suspended') {
      await revokeAll(c.env, id);
      await run(c.env, 'DELETE FROM push_tokens WHERE user_id=?', id);
    }
    await audit(c.env, c.get('userId'), `user.${status}`, 'user', id).run();
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/admin/content/:id/review', summary: 'Record a religious content review', auth: 'admin', body: reviewSchema }, requireUser, permit('content.review'), async (c) => {
    const { status, notes } = await readBody(c, reviewSchema);
    const id = c.req.param('id')!;
    const content = await first<{ version: number }>(c.env, 'SELECT version FROM islamic_content WHERE id=?', id);
    if (!content) throw notFound();
    await c.env.DB.batch([
      stmt(c.env, 'INSERT INTO content_reviews (id,content_id,content_version,reviewer_id,status,notes,created_at) VALUES (?,?,?,?,?,?,?)', uid(), id, content.version, c.get('userId'), status, notes, Date.now()),
      // Anything not approved is withdrawn at once.
      stmt(c.env, "UPDATE islamic_content SET review_status=?1, publication_status=CASE WHEN ?1='approved' THEN publication_status WHEN publication_status='published' THEN 'withdrawn' ELSE publication_status END, updated_at=?2 WHERE id=?3", status, Date.now(), id),
      audit(c.env, c.get('userId'), `content.${status}`, 'islamic_content', id),
    ]);
    return c.body(null, 204);
  });
}
