/**
 * Route boundaries for modules that are not built. Guards and request validation are real;
 * the handler answers 501 so nothing can mistake them for working features.
 */
import { featureById, type EntitlementCode, type FeatureId } from '@noor-together/types';
import { eventSchema, goalSchema, taskSchema } from '@noor-together/validation';
import type { Hono, MiddlewareHandler } from 'hono';
import type { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv } from '../env';
import { requireCouple } from '../lib/couple';
import { requireEntitlement } from '../lib/entitlements';
import { readBody } from '../lib/http';
import { register, type RouteDoc } from '../lib/router';

type Planned = [RouteDoc['method'], string, FeatureId, z.ZodType?, EntitlementCode?];

export const plannedRoutes: Planned[] = [
  // Our Memories is implemented in Phase 7 (see routes/memories*.ts).
  ['get', '/goals', 'future.goals'], ['post', '/goals', 'future.goals', goalSchema],
  ['get', '/tasks', 'future.goals'], ['post', '/tasks', 'future.goals', taskSchema],
  ['get', '/calendar', 'future.calendar'], ['post', '/calendar', 'future.calendar', eventSchema],
  ['get', '/learning', 'learn.courses'], ['get', '/ai', 'ai.assistant', undefined, 'ai.assistant'],
];

export function mountPlanned(app: Hono<AppEnv>) {
  for (const [method, path, featureId, schema, entitlement] of plannedRoutes) {
    const feature = featureById(featureId)!;
    const guards: MiddlewareHandler<AppEnv>[] = [requireUser, requireCouple(), ...(entitlement ? [requireEntitlement(entitlement)] : [])];
    register(app, { method, path, summary: feature.description, auth: 'couple', body: schema, planned: `phase ${feature.phase}` }, ...guards, async (c) => {
      if (schema) await readBody(c, schema);
      return c.json({ error: { code: 'not_implemented', message: 'This feature is not available yet', requestId: c.get('requestId') }, featureId, status: feature.status }, 501);
    });
  }
}
