import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env';
import { first, run } from './db';
import { ApiError } from './http';

/** Optional Idempotency-Key header: a repeated request replays the first successful answer. */
export const idempotent: MiddlewareHandler<AppEnv> = async (c, next) => {
  const key = c.req.header('idempotency-key');
  if (!key) return next();
  if (!/^[\w-]{8,64}$/.test(key)) throw new ApiError(400, 'validation_failed', 'Invalid Idempotency-Key');
  const scope = [key, c.get('userId'), `${c.req.method} ${c.req.path}`] as const;
  const where = 'WHERE key=? AND user_id=? AND route=?';
  const claim = await run(c.env, 'INSERT OR IGNORE INTO idempotency_keys (key,user_id,route,created_at) VALUES (?,?,?,?)', ...scope, Date.now());
  if (!claim.meta.changes) {
    const saved = await first<{ status: number | null; response: string | null }>(c.env, `SELECT status,response FROM idempotency_keys ${where}`, ...scope);
    if (!saved?.status) throw new ApiError(409, 'request_in_progress', 'This request is already being processed');
    return new Response(saved.response || null, { status: saved.status, headers: saved.response ? { 'content-type': 'application/json' } : {} });
  }
  await next();
  if (c.res.status < 300) {
    await run(c.env, `UPDATE idempotency_keys SET status=?, response=? ${where}`, c.res.status, await c.res.clone().text(), ...scope);
  } else {
    await run(c.env, `DELETE FROM idempotency_keys ${where}`, ...scope);
  }
};
