import { asset } from '@noor-together/types';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { bodyLimit } from 'hono/body-limit';
import type { Hono, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv } from '../env';
import { requireCouple } from '../lib/couple';
import { all, audit, first, stmt, uid } from '../lib/db';
import { ApiError, readBody, notFound } from '../lib/http';
import { register } from '../lib/router';

const title = z.string().trim().min(1).max(60);
const span = z.int().min(1).max(10);
const draft = z.strictObject({
  name: title,
  category: title,
  collection: title,
  width: span,
  depth: span,
  rotatable: z.boolean(),
  premium: z.boolean(),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
});
const state = z.strictObject({ status: z.enum(['published', 'retired', 'draft']) });
const quantity = z.strictObject({ count: z.int().min(1).max(5) });
const prefix = 'furniture/v1/';
export function studio(app: Hono<AppEnv>, manage: MiddlewareHandler<AppEnv>) {
  const auth = [requireUser, manage] as const;
 const event=z.strictObject({name:title,starts:z.iso.date(),ends:z.iso.date(),version:z.int().nonnegative(),status:z.enum(['draft','published','retired'])})
 register(app,{method:'put',path:'/admin/garden-events',auth:'admin',summary:'Schedule a garden event',body:event},...auth,async c=>{
 const e=await readBody(c,event)
 if(e.starts>e.ends)throw new ApiError(400,'dates','Check the date range')
 const result=await c.env.DB.batch([
 stmt(c.env,'UPDATE garden_events SET starts=?,ends=?,status=?,version=version+1 WHERE name=? AND version=?',e.starts,e.ends,e.status,e.name,e.version),
 audit(c.env,c.get('userId'),'schedule.attempt.'+e.status,'garden_event',e.name)])
 if(!result[0]!.meta.changes)throw new ApiError(409,'stale','Reload schedules')
 return c.body(null,204)
 })
 
  register(
    app,
    {
      method: 'put',
      path: '/admin/starter/:key',
      auth: 'admin',
      body: quantity,
      summary: 'Starter quantity for future homes',
    },
    ...auth,
    async (c) => {
      const key = c.req.param('key')!;
      if (!asset(key)) throw notFound();
      const { count } = await readBody(c, quantity);
      await c.env.DB.batch([
        stmt(
          c.env,
          "UPDATE item_catalog SET starter_count=?,updated_at=? WHERE id=? AND collection_id='hearth'",
          count,
          Date.now(),
          key,
        ),
        audit(c.env, c.get('userId'), 'starter.count.' + count, 'item', key),
      ]);
      return c.body(null, 204);
    },
  );
  register(
    app,
    {
      method: 'post',
      path: '/admin/furniture/image',
      auth: 'admin',
      summary: 'Upload immutable PNG for a catalog preview',
    },
    ...auth,
    bodyLimit({ maxSize: 1048576 }),
    async (c) => {
      const bytes = Buffer.from(await c.req.arrayBuffer());
      if (
        c.req.header('content-type') !== 'image/png' ||
        bytes.length < 67 ||
        bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
        bytes.toString('ascii', 12, 16) !== 'IHDR' ||
        bytes[25] !== 6 ||
        ![16, 20].every((i) => bytes.readUInt32BE(i) >= 1 && bytes.readUInt32BE(i) <= 1536) ||
        bytes.subarray(-8).toString('hex') !== '49454e44ae426082'
      )
        throw new ApiError(400, 'invalid_image', 'Use an RGBA PNG up to 1536 px');
      const hash = createHash('sha256').update(bytes).digest('hex');
      await c.env.MEDIA.put(prefix + hash, bytes, { httpMetadata: { contentType: 'image/png' } });
      await audit(c.env, c.get('userId'), 'catalog.upload', 'asset', hash).run();
      return c.json({ hash });
    },
  );
  register(
    app,
    { method: 'post', path: '/admin/furniture', auth: 'admin', summary: 'Create preview draft', body: draft },
    ...auth,
    async (c) => {
      const a = await readBody(c, draft),
        id = uid();
      if (!(await c.env.MEDIA.head(prefix + a.hash))) throw notFound();
      await c.env.DB.batch([
        stmt(
          c.env,
          'INSERT INTO furniture_previews(id,name,category,collection,width,depth,rotatable,premium,hash,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
          id,
          a.name,
          a.category,
          a.collection,
          a.width,
          a.depth,
          +a.rotatable,
          +a.premium,
          a.hash,
          Date.now(),
          Date.now(),
        ),
        audit(c.env, c.get('userId'), 'catalog.create', 'preview', id),
      ]);
      return c.json({ id }, 201);
    },
  );
  register(
    app,
    {
      method: 'put',
      path: '/admin/furniture/:id',
      auth: 'admin',
      summary: 'Publish or withdraw a preview',
      body: state,
    },
    ...auth,
    async (c) => {
      const { status } = await readBody(c, state),
        id = c.req.param('id')!;
      if (!(await first(c.env, 'SELECT id FROM furniture_previews WHERE id=?', id))) throw notFound();
      await c.env.DB.batch([
        stmt(c.env, 'UPDATE furniture_previews SET status=?,updated_at=? WHERE id=?', status, Date.now(), id),
        audit(c.env, c.get('userId'), 'catalog.' + status, 'preview', id),
      ]);
      return c.body(null, 204);
    },
  );
  for (const admin of [true, false]) {
    const path = admin ? '/admin/furniture' : '/home/previews',
      guard = admin ? manage : requireCouple(),
      scope = admin ? '' : " AND status='published'";
    register(
      app,
      { method: 'get', path, auth: admin ? 'admin' : 'couple', summary: 'Preview catalog' },
      requireUser,
      guard,
      async (c) =>
        c.json(
          await all(c.env, 'SELECT * FROM furniture_previews WHERE 1=1' + scope + ' ORDER BY updated_at DESC LIMIT 50'),
        ),
    );
    register(
      app,
      {
        method: 'get',
        path: path + '/:id/image',
        auth: admin ? 'admin' : 'couple',
        summary: 'Validated preview image',
      },
      requireUser,
      guard,
      async (c) => {
        const row = await first<{ hash: string }>(
          c.env,
          'SELECT hash FROM furniture_previews WHERE id=?' + scope,
          c.req.param('id'),
        );
        if (!row) throw notFound();
        const obj = await c.env.MEDIA.get(prefix + row.hash);
        if (!obj) throw notFound();
        const bytes = Buffer.from(await obj.arrayBuffer());
        if (createHash('sha256').update(bytes).digest('hex') !== row.hash)
          throw new ApiError(502, 'bad_asset', 'Damaged preview');
        return c.json({ uri: 'data:image/png;base64,' + bytes.toString('base64') });
      },
    );
  }
}
