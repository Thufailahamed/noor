import type { D1Database } from '@cloudflare/workers-types';
import { drizzle } from 'drizzle-orm/d1';
import * as schema from './schema';

export * from './schema';

/** Creates a typed Drizzle client over a Cloudflare D1 binding. Server-side only. */
export function createDatabase(d1: D1Database) {
  return drizzle(d1, { schema });
}

export type SunnahDatabase = ReturnType<typeof createDatabase>;
