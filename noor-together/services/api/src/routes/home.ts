import {
  asset,
  furniture,
  invalid,
  roomKeys,
  starter,
  template,
  themes,
  times,
  weather,
  type Salon,
} from '@noor-together/types';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { requireCouple, publish } from '../lib/couple';
import { all, first, stmt } from '../lib/db';
import { ApiError, readBody, notFound } from '../lib/http';
import { register } from '../lib/router';

const key = z.enum(furniture.map((a) => a.id));
const name = z.string().trim().min(1).max(40);
const change = z.strictObject({
  baseVersion: z.int().nonnegative(),
  requestId: z.uuid(),
  layout: z.strictObject({
    name,
    room: name,
    wall: z.enum(['cream', 'sage', 'rose']),
    floor: z.enum(['oak', 'walnut']),
    time: z.enum(times),
    weather: z.enum(weather),
    wishlist: z.array(key).max(furniture.length),
    items: z
      .array(
        z.strictObject({ id: z.string().max(100), key, x: z.int(), y: z.int(), rotation: z.int(), on: z.boolean() }),
      )
      .max(64),
  }),
});

async function snapshot(env: Env, id: string): Promise<Salon> {
  const read = () =>
    first<{ scene: string; revision: number; owned: string }>(
      env,
      `SELECT scene,layout_version revision,
 (SELECT json_group_array(json_object('id',id,'key',item_id)) FROM owned_items WHERE couple_id=?1 AND item_id IN (SELECT id FROM item_catalog WHERE kind='furniture')) owned
 FROM home_rooms WHERE couple_id=?1 AND room_key='living'`,
      id,
    );
  let row = await read();
  if (!row) {
    const items = Object.entries(starter).map(([key, [x, y]]) => ({
      id: id + ':' + key + ':1',
      key,
      x,
      y,
      rotation: key === 'chair' ? 90 : 0,
      on: true,
    }));
    await env.DB.batch([
      stmt(env, "INSERT OR IGNORE INTO virtual_homes(couple_id,theme_id) VALUES(?,'hearth')", id),
      stmt(
        env,
        `INSERT OR IGNORE INTO owned_items(id,couple_id,item_id,source)
 SELECT ?1||':'||i.id||':'||n.value,?1,i.id,'free' FROM item_catalog i,json_each('[1,2,3,4,5]') n
 WHERE collection_id='hearth' AND status='published' AND premium=0 AND n.value<=starter_count
 AND NOT EXISTS(SELECT 1 FROM home_rooms WHERE couple_id=?1 AND room_key='living')`,
        id,
      ),
      stmt(env, "INSERT OR IGNORE INTO home_rooms(id,couple_id,room_key) VALUES(?,?,'living')", id + ':living', id),
      stmt(
        env,
        "UPDATE home_rooms SET scene=? WHERE couple_id=? AND room_key='living' AND scene IS NULL",
        JSON.stringify({ ...template, items }),
        id,
      ),
      stmt(
        env,
        "INSERT OR IGNORE INTO home_activity(couple_id,revision,request_id,digest) VALUES(?,0,'starter','v1')",
        id,
      ),
    ]);
    row = await read();
  }
  return { ...JSON.parse(row!.scene), revision: row!.revision, owned: JSON.parse(row!.owned) };
}

export function homeRoutes(app: Hono<AppEnv>) {
  for (const path of [
    '/home',
    '/rooms',
    '/rooms/:room/layout',
    '/inventory',
    '/store',
    '/home/themes',
    '/home/collections',
    '/home/activity',
    '/home/revision',
    '/store/:item',
  ]) {
    register(
      app,
      { method: 'get', path, summary: 'Shared home ' + path, auth: 'couple' },
      requireUser,
      requireCouple(),
      async (c) => {
        const id = c.get('coupleId');
        if (path === '/store') return c.json(furniture);
        if (path === '/store/:item') {
          const a = asset(c.req.param('item')!);
          if (!a) throw notFound();
          return c.json(a);
        }
        if (path === '/home/themes') return c.json(themes);
        if (path === '/home/collections')
          return c.json(await all(c.env, "SELECT key,name FROM item_collections WHERE status='published'"));
        if (path === '/rooms') return c.json(roomKeys.map((key) => ({ key, available: key === 'living' })));
        if (path === '/home/activity')
          return c.json(
            await all(
              c.env,
              'SELECT revision,actor,created_at FROM home_activity WHERE couple_id=? ORDER BY revision DESC LIMIT 50',
              id,
            ),
          );
        if (c.req.param('room') && c.req.param('room') !== 'living') throw notFound();
        const s = await snapshot(c.env, id);
        if (path === '/inventory')
          return c.json(s.owned.map((o) => ({ ...o, placed: s.items.some((p) => p.id === o.id) })));
        return c.json(path === '/home/revision' ? { revision: s.revision } : s);
      },
    );
  }
  register(
    app,
    {
      method: 'put',
      path: '/rooms/:room/layout',
      summary: 'Commit shared layout and settings',
      auth: 'couple',
      body: change,
    },
    requireUser,
    requireCouple(),
    async (c) => {
      if (c.req.param('room') !== 'living') throw notFound();
      const { baseVersion, layout, requestId } = await readBody(c, change);
      const id = c.get('coupleId'),
        actor = c.get('userId'),
        env = c.env;
      const s = await snapshot(env, id);
      const problem = invalid(layout.items, s.owned);
      if (problem || new Set(layout.wishlist).size !== layout.wishlist.length)
        throw new ApiError(400, 'invalid_layout', problem ?? 'Duplicate wishlist entry');
      const digest = Array.from(
        new Uint8Array(
          await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([actor, baseVersion, layout]))),
        ),
      ).join('-');
      const result = await env.DB.batch([
        stmt(
          env,
          `UPDATE home_rooms SET scene=?,layout_version=layout_version+1,updated_at=?
 WHERE couple_id=? AND room_key='living' AND layout_version=?
 AND EXISTS(SELECT 1 FROM couple_members WHERE couple_id=? AND user_id=? AND status='active')
 AND NOT EXISTS(SELECT 1 FROM home_activity WHERE couple_id=? AND request_id=?)`,
          JSON.stringify(layout),
          Date.now(),
          id,
          baseVersion,
          id,
          actor,
          id,
          requestId,
        ),
        stmt(
          env,
          'INSERT INTO home_activity(couple_id,revision,request_id,digest,actor) SELECT ?,?,?,?,? WHERE changes()=1',
          id,
          baseVersion + 1,
          requestId,
          digest,
          actor,
        ),
      ]);
      if (!result[0]!.meta.changes) {
        const prior = await first<{ digest: string }>(
          env,
          'SELECT digest FROM home_activity WHERE couple_id=? AND request_id=?',
          id,
          requestId,
        );
        if (prior?.digest !== digest)
          throw new ApiError(409, 'version_conflict', 'The home changed. Reload before editing again.');
      } else c.executionCtx.waitUntil(publish(env, id, 'home.changed', actor, { revision: baseVersion + 1 }));
      return c.json(await snapshot(env, id));
    },
  );
}
