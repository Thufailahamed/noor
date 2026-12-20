import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { Context } from 'hono';
import type { z } from 'zod';
import type { AppEnv } from './env';

export type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 413 | 422 | 429 | 500 | 501 | 503;

export class ApiError extends Error {
  readonly status: ErrorStatus;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: ErrorStatus, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function ok<T>(c: Context<AppEnv>, data: T, meta?: Record<string, unknown>) {
  return c.json(
    {
      success: true as const,
      data,
      ...(meta ? { meta: { requestId: c.get('requestId'), ...meta } } : {}),
    },
    200,
  );
}

export function created<T>(c: Context<AppEnv>, data: T) {
  return c.json(
    {
      success: true as const,
      data,
      meta: { requestId: c.get('requestId') },
    },
    201,
  );
}

export function fail(
  c: Context<AppEnv>,
  status: ErrorStatus,
  code: string,
  message: string,
  details?: unknown,
) {
  return c.json(
    {
      success: false as const,
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
        requestId: c.get('requestId'),
      },
    },
    status as ContentfulStatusCode,
  );
}

export function featureUnavailable(message: string, code = 'FEATURE_UNAVAILABLE'): never {
  throw new ApiError(501, code, message);
}

export async function parseJson<T extends z.ZodType>(
  c: Context<AppEnv>,
  schema: T,
): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new ApiError(400, 'INVALID_JSON', 'Request body must be valid JSON.');
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new ApiError(
      422,
      'VALIDATION_ERROR',
      'Please check the highlighted fields.',
      result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    );
  }
  return result.data;
}

export function parseQuery<T extends z.ZodType>(c: Context<AppEnv>, schema: T): z.infer<T> {
  const url = new URL(c.req.url);
  const raw: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    raw[key] = value;
  });
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new ApiError(
      422,
      'VALIDATION_ERROR',
      'Please check the query parameters.',
      result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    );
  }
  return result.data;
}

export function isoDateOrToday(value: string | undefined): string {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Date().toISOString().slice(0, 10);
}

export function paginationMeta(total: number, limit: number, offset: number) {
  return {
    page: Math.floor(offset / Math.max(1, limit)) + 1,
    limit,
    total,
    nextOffset: offset + limit < total ? offset + limit : null,
  };
}
