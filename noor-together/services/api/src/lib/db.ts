import type { Env } from '../env';

export const first = <T>(env: Env, sql: string, ...args: unknown[]) => env.DB.prepare(sql).bind(...args).first<T>();
export const all = async <T>(env: Env, sql: string, ...args: unknown[]) =>
  (await env.DB.prepare(sql).bind(...args).all<T>()).results;
export const run = (env: Env, sql: string, ...args: unknown[]) => env.DB.prepare(sql).bind(...args).run();
export const stmt = (env: Env, sql: string, ...args: unknown[]) => env.DB.prepare(sql).bind(...args);
export const uid = () => crypto.randomUUID();

export const isUnique = (error: unknown, column: string) =>
  `${error} ${(error as Error).cause ?? ''}`.includes(`UNIQUE constraint failed: ${column}`);

export const audit = (env: Env, actorId: string | null, action: string, targetType: string, targetId: string) =>
  stmt(env, 'INSERT INTO audit_logs (id,actor_id,action,target_type,target_id,created_at) VALUES (?,?,?,?,?,?)',
    uid(), actorId, action, targetType, targetId, Date.now());

/** Product events carry a name and ids only. Never content. */
export const track = (env: Env, name: string, userId: string | null, coupleId: string | null = null) =>
  run(env, 'INSERT INTO product_events (id,name,user_id,couple_id,created_at) VALUES (?,?,?,?,?)',
    uid(), name, userId, coupleId, Date.now());
