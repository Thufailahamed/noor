import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { hasAdminPermission, type AdminPermission, type AdminRole } from '@sunnahfit/config';

export const ADMIN_SESSION_COOKIE = 'sf_admin_session';
const SESSION_TTL_SECONDS = 60 * 60 * 8;

export interface AdminSession {
  email: string;
  name: string;
  role: AdminRole;
  isDemo: boolean;
}

function secret(): string | null {
  const configured = process.env.ADMIN_SESSION_SECRET;
  if (configured && configured.length >= 16) return configured;
  if (process.env.NODE_ENV !== 'production') return 'sunnah-fit-local-admin-session-secret';
  return null;
}

export function isLocalDemoMode(): boolean {
  return process.env.NODE_ENV !== 'production' && process.env.ADMIN_DEMO_MODE !== 'false';
}

function sign(payload: string): string | null {
  const key = secret();
  if (!key) return null;
  return createHmac('sha256', key).update(payload).digest('base64url');
}

export function createSessionToken(session: AdminSession, nowSeconds = Math.floor(Date.now() / 1000)): string | null {
  const payload = Buffer.from(
    JSON.stringify({
      email: session.email,
      name: session.name,
      role: session.role,
      isDemo: session.isDemo,
      exp: nowSeconds + SESSION_TTL_SECONDS,
    }),
  ).toString('base64url');
  const signature = sign(payload);
  return signature ? `${payload}.${signature}` : null;
}

export function verifySessionToken(token: string | undefined, nowSeconds = Math.floor(Date.now() / 1000)): AdminSession | null {
  if (!token) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = sign(payload);
  if (!expected) return null;
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email?: string;
      name?: string;
      role?: AdminRole;
      isDemo?: boolean;
      exp?: number;
    };
    if (!data.email || !data.name || !data.role || !data.exp) return null;
    if (data.exp < nowSeconds) return null;
    return { email: data.email, name: data.name, role: data.role, isDemo: data.isDemo === true };
  } catch {
    return null;
  }
}

/** Server-side session resolution. Never trusts client-side flags or headers. */
export async function getAdminSession(): Promise<AdminSession | null> {
  const store = await cookies();
  const token = store.get(ADMIN_SESSION_COOKIE)?.value;
  const verified = verifySessionToken(token);
  if (verified) return verified;
  if (isLocalDemoMode()) {
    return { email: 'demo@synapx.example', name: 'Demo Admin', role: 'super_admin', isDemo: true };
  }
  return null;
}

/** Returns the session only when its server-verified role grants the permission. */
export async function requireAdmin(permission: AdminPermission): Promise<AdminSession | null> {
  const session = await getAdminSession();
  if (!session) return null;
  return hasAdminPermission(session.role, permission) ? session : null;
}

export async function getAdminSessionWithRole(): Promise<AdminSession | null> {
  return getAdminSession();
}

export { SESSION_TTL_SECONDS };
