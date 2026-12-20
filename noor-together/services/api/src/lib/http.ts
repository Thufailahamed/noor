import type { Context, MiddlewareHandler } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { z } from 'zod';
import type { AppEnv, RateLimiter } from '../env';

export class ApiError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
    readonly details?: { path: string; message: string }[],
  ) {
    super(message);
  }
}

export const notFound = () => new ApiError(404, 'not_found', 'Not found');

export function validate<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ApiError(400, 'validation_failed', 'The request is invalid',
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  }
  return result.data;
}

export async function readBody<T extends z.ZodType>(c: Context<AppEnv>, schema: T): Promise<z.output<T>> {
  if (!c.req.header('content-type')?.includes('application/json')) {
    throw new ApiError(415, 'unsupported_media_type', 'Send application/json');
  }
  const body: unknown = await c.req.json().catch(() => {
    throw new ApiError(400, 'invalid_json', 'The request body is not valid JSON');
  });
  return validate(schema, body);
}

export const clientIp = (c: Context<AppEnv>) => c.req.header('cf-connecting-ip') ?? 'unknown';

export async function limit(limiter: RateLimiter, key: string): Promise<void> {
  if (!(await limiter.limit({ key })).success) {
    throw new ApiError(429, 'rate_limited', 'Too many requests. Try again shortly.');
  }
}

export const limitByIp: MiddlewareHandler<AppEnv> = async (c, next) => {
  await limit(c.env.AUTH_LIMITER, `${c.req.path}:${clientIp(c)}`);
  await next();
};
