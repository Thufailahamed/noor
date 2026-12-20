/** Registers a route and records it for the OpenAPI document, so the two cannot drift apart. */
import type { Handler, Hono, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';

export interface RouteDoc {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path: string;
  summary: string;
  auth?: 'public' | 'user' | 'couple' | 'paired' | 'admin' | 'webhook';
  body?: z.ZodType;
  planned?: string;
}

export const docs: RouteDoc[] = [];
export const PREFIX = '/api/v1';

export function register(app: Hono<AppEnv>, doc: RouteDoc, ...handlers: (Handler<AppEnv> | MiddlewareHandler<AppEnv>)[]) {
  docs.push(doc);
  app.on(doc.method.toUpperCase(), PREFIX + doc.path, ...(handlers as [Handler<AppEnv>]));
}

export function openApi() {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const d of docs) {
    const path = PREFIX + d.path.replace(/:(\w+)/g, '{$1}');
    const params = [...d.path.matchAll(/:(\w+)/g)].map((m) => ({ name: m[1], in: 'path', required: true, schema: { type: 'string' } }));
    (paths[path] ??= {})[d.method] = {
      summary: d.planned ? `[Planned: ${d.planned}] ${d.summary}` : d.summary,
      ...(params.length ? { parameters: params } : null),
      ...(d.auth && d.auth !== 'public' && d.auth !== 'webhook' ? { security: [{ bearer: [] }] } : null),
      ...(d.body ? { requestBody: { required: true, content: { 'application/json': { schema: z.toJSONSchema(d.body, { io: 'input', unrepresentable: 'any' }) } } } } : null),
      responses: d.planned
        ? { '501': { description: 'Not implemented yet' } }
        : { '2XX': { description: 'Success' }, '4XX': { description: 'Error', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } } },
    };
  }
  return {
    openapi: '3.1.0',
    info: { title: 'NOOR Together API', version: '1.0.0' },
    components: {
      securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } },
      schemas: { Error: { type: 'object', properties: { error: { type: 'object', properties: { code: { type: 'string' }, message: { type: 'string' }, requestId: { type: 'string' } } } } } },
    },
    paths,
  };
}
