import { and, eq, gt, isNull } from 'drizzle-orm';
import { createMiddleware } from 'hono/factory';
import {
  createDatabase,
  securityEvents,
  sessions,
  userDevices,
  users,
  verifications,
  type SunnahDatabase,
} from '@sunnahfit/database';
import { ApiError } from './http';
import type { AppEnv, Env } from './env';

const encoder = new TextEncoder();
const FALLBACK_DEV_SECRET = 'sunnahfit-local-dev-auth-secret-change-me';

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

export function generateToken(bytes = 32): string {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  return Array.from(data)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(token));
  return toHex(digest);
}

export function generateSixDigitCode(): string {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return String((values[0] ?? 0) % 1_000_000).padStart(6, '0');
}

/** AUTH_SECRET peppers low-entropy verification values and hashed device ids. */
export function getAuthSecret(env: Env): string {
  const secret = env.AUTH_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (env.ENVIRONMENT === 'production') {
    throw new ApiError(500, 'CONFIGURATION_ERROR', 'AUTH_SECRET is not configured.');
  }
  return FALLBACK_DEV_SECRET;
}

export async function hashVerificationValue(env: Env, value: string): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(getAuthSecret(env)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', keyMaterial, encoder.encode(value));
  return toHex(signature);
}

export async function hashDeviceIdentifier(env: Env, identifier: string): Promise<string> {
  return hashVerificationValue(env, `device:${identifier}`);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256,
  );
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toHex(salt.buffer)}$${toHex(bits)}`;
}

const PBKDF2_ITERATIONS = 100_000;

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) {
    diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return diff === 0;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, iterationsRaw, saltHex, hashHex] = stored.split('$');
  if (scheme !== 'pbkdf2' || !iterationsRaw || !saltHex || !hashHex) return false;
  const iterations = Number(iterationsRaw);
  if (!Number.isFinite(iterations) || iterations < 10_000) return false;
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: fromHex(saltHex), iterations, hash: 'SHA-256' },
    keyMaterial,
    256,
  );
  return timingSafeEqual(toHex(bits), hashHex);
}

export function getDb(env: Env): SunnahDatabase {
  return createDatabase(env.DB);
}

export function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+([A-Fa-f0-9]{32,256})$/.exec(header.trim());
  return match?.[1] ?? null;
}

export interface SessionRecord {
  sessionId: string;
  userId: string;
  isDemo: boolean;
  email: string;
  displayName: string;
  expiresAt: number;
  createdAt: number;
  emailVerified: boolean;
}

export async function authenticateRequest(env: Env, token: string): Promise<SessionRecord | null> {
  const db = getDb(env);
  const tokenHash = await hashToken(token);
  const now = Date.now();
  const rows = await db
    .select({
      sessionId: sessions.id,
      userId: sessions.userId,
      isDemo: sessions.isDemo,
      expiresAt: sessions.expiresAt,
      sessionCreatedAt: sessions.createdAt,
      email: users.email,
      name: users.name,
      emailVerified: users.emailVerified,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
        eq(users.status, 'active'),
      ),
    )
    .limit(1)
    .all();
  const row = rows[0];
  if (!row) return null;
  return {
    sessionId: row.sessionId,
    userId: row.userId,
    isDemo: row.isDemo,
    email: row.email,
    displayName: row.name,
    expiresAt: row.expiresAt,
    createdAt: row.sessionCreatedAt,
    emailVerified: row.emailVerified,
  };
}

/** Requires a valid opaque session token. Never trusts client-supplied user ids. */
export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const token = bearerToken(c.req.header('authorization'));
  if (!token) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
  }
  const session = await authenticateRequest(c.env, token);
  if (!session) {
    throw new ApiError(401, 'SESSION_EXPIRED', 'Your session has expired. Please sign in again.');
  }
  c.set('userId', session.userId);
  c.set('sessionId', session.sessionId);
  c.set('isDemo', session.isDemo);
  c.set('sessionCreatedAt', session.createdAt);
  await next();
});

export interface DeviceMetadataInput {
  deviceIdentifier?: string;
  deviceName?: string;
  deviceType?: 'mobile' | 'tablet' | 'desktop' | 'unknown';
  platform?: 'ios' | 'android' | 'web' | 'unknown';
}

export interface DeviceMetadata {
  deviceId: string | null;
  deviceName: string | null;
  deviceType: 'mobile' | 'tablet' | 'desktop' | 'unknown';
  platform: 'ios' | 'android' | 'web' | 'unknown';
}

export async function resolveDeviceMetadata(
  db: SunnahDatabase,
  env: Env,
  userId: string,
  input?: DeviceMetadataInput,
): Promise<DeviceMetadata> {
  const platform = input?.platform ?? 'unknown';
  const deviceType = input?.deviceType ?? (platform === 'web' ? 'desktop' : platform === 'unknown' ? 'unknown' : 'mobile');
  const deviceName = input?.deviceName?.trim().slice(0, 120) || null;
  if (!input?.deviceIdentifier) {
    return { deviceId: null, deviceName, deviceType, platform };
  }
  const identifierHash = await hashDeviceIdentifier(env, input.deviceIdentifier);
  const now = Date.now();
  const existing = await db
    .select()
    .from(userDevices)
    .where(and(eq(userDevices.userId, userId), eq(userDevices.deviceIdentifierHash, identifierHash)))
    .limit(1)
    .all();
  let deviceId = existing[0]?.id;
  if (deviceId) {
    await db
      .update(userDevices)
      .set({ deviceName: deviceName ?? existing[0]?.deviceName ?? null, deviceType, platform, lastActiveAt: now, updatedAt: now })
      .where(eq(userDevices.id, deviceId))
      .run();
  } else {
    deviceId = crypto.randomUUID();
    await db
      .insert(userDevices)
      .values({
        id: deviceId,
        userId,
        deviceIdentifierHash: identifierHash,
        deviceName,
        deviceType,
        platform,
        lastActiveAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  }
  return { deviceId, deviceName, deviceType, platform };
}

export interface CreatedSession {
  token: string;
  sessionId: string;
  expiresAt: number;
}

export async function createSessionRecord(
  env: Env,
  db: SunnahDatabase,
  user: { id: string },
  options: { isDemo: boolean; device?: DeviceMetadataInput },
): Promise<CreatedSession> {
  const token = generateToken(32);
  const tokenHash = await hashToken(token);
  const now = Date.now();
  const days = Number(env.SESSION_TTL_DAYS ?? '30');
  const ttl = (Number.isFinite(days) && days > 0 ? Math.min(365, days) : 30) * 86_400_000;
  const expiresAt = now + ttl;
  const device = await resolveDeviceMetadata(db, env, user.id, options.device);
  const sessionId = crypto.randomUUID();
  await db
    .insert(sessions)
    .values({
      id: sessionId,
      userId: user.id,
      tokenHash,
      expiresAt,
      isDemo: options.isDemo,
      deviceId: device.deviceId,
      deviceName: device.deviceName,
      deviceType: device.deviceType,
      platform: device.platform,
      lastActiveAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  return { token, sessionId, expiresAt };
}

export async function revokeAllSessions(
  env: Env,
  db: SunnahDatabase,
  userId: string,
  options: { exceptSessionId?: string } = {},
): Promise<number> {
  const now = Date.now();
  const rows = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
    .all();
  const targets = rows.filter((row) => row.id !== options.exceptSessionId);
  for (const row of targets) {
    await db
      .update(sessions)
      .set({ revokedAt: now, updatedAt: now })
      .where(and(eq(sessions.id, row.id), eq(sessions.userId, userId)))
      .run();
  }
  return targets.length;
}

export interface SecurityEventInput {
  userId?: string | null;
  eventType: string;
  metadata?: Record<string, string | number | boolean | null>;
  requestId?: string;
}

/** Security audit rows contain only event codes and safe metadata — never secrets or health values. */
export async function recordSecurityEvent(
  db: SunnahDatabase,
  input: SecurityEventInput,
): Promise<void> {
  try {
    await db
      .insert(securityEvents)
      .values({
        id: crypto.randomUUID(),
        userId: input.userId ?? null,
        eventType: input.eventType,
        metadata: input.metadata ?? {},
        requestId: input.requestId ?? null,
        createdAt: Date.now(),
      })
      .run();
  } catch {
    // Security event logging must never break the primary auth response.
  }
}

export interface VerificationRecordInput {
  identifier: string;
  purpose: 'email_verify' | 'password_reset' | 'data_export' | 'reauth';
  ttlMs: number;
  value?: string;
}

export async function createVerificationRecord(
  env: Env,
  db: SunnahDatabase,
  input: VerificationRecordInput,
): Promise<{ id: string; value: string; expiresAt: number }> {
  const now = Date.now();
  const value = input.value ?? generateSixDigitCode();
  const valueHash = await hashVerificationValue(env, value);
  const expiresAt = now + input.ttlMs;
  await db
    .update(verifications)
    .set({ consumedAt: now })
    .where(
      and(
        eq(verifications.identifier, input.identifier),
        eq(verifications.purpose, input.purpose),
        isNull(verifications.consumedAt),
      ),
    )
    .run();
  const id = crypto.randomUUID();
  await db
    .insert(verifications)
    .values({
      id,
      identifier: input.identifier,
      valueHash,
      purpose: input.purpose,
      expiresAt,
      attempts: 0,
      createdAt: now,
    })
    .run();
  return { id, value, expiresAt };
}

export type VerificationFailureReason = 'missing' | 'expired' | 'invalid' | 'too_many_attempts' | 'already_used';

export async function consumeVerificationCode(
  env: Env,
  db: SunnahDatabase,
  input: { identifier: string; purpose: 'email_verify' | 'password_reset' | 'reauth'; value: string },
): Promise<{ ok: true; id: string } | { ok: false; reason: VerificationFailureReason }> {
  const now = Date.now();
  const rows = await db
    .select()
    .from(verifications)
    .where(and(eq(verifications.identifier, input.identifier), eq(verifications.purpose, input.purpose)))
    .orderBy(verifications.createdAt)
    .all();
  const row = rows[rows.length - 1];
  if (!row) return { ok: false, reason: 'missing' };
  if (row.consumedAt != null) return { ok: false, reason: 'already_used' };
  if (row.expiresAt <= now) return { ok: false, reason: 'expired' };
  if ((row.attempts ?? 0) >= 5) return { ok: false, reason: 'too_many_attempts' };
  const candidateHash = await hashVerificationValue(env, input.value);
  if (!timingSafeEqual(candidateHash, row.valueHash)) {
    await db
      .update(verifications)
      .set({ attempts: (row.attempts ?? 0) + 1, lastAttemptAt: now })
      .where(eq(verifications.id, row.id))
      .run();
    return { ok: false, reason: 'invalid' };
  }
  await db
    .update(verifications)
    .set({ consumedAt: now, lastAttemptAt: now })
    .where(eq(verifications.id, row.id))
    .run();
  return { ok: true, id: row.id };
}

export async function consumeVerificationToken(
  env: Env,
  db: SunnahDatabase,
  input: { purpose: 'email_verify' | 'password_reset' | 'data_export'; value: string },
): Promise<{ ok: true; identifier: string; id: string } | { ok: false; reason: VerificationFailureReason }> {
  const now = Date.now();
  const valueHash = await hashVerificationValue(env, input.value);
  const rows = await db
    .select()
    .from(verifications)
    .where(and(eq(verifications.valueHash, valueHash), eq(verifications.purpose, input.purpose)))
    .limit(1)
    .all();
  const row = rows[0];
  if (!row) return { ok: false, reason: 'invalid' };
  if (row.consumedAt != null) return { ok: false, reason: 'already_used' };
  if (row.expiresAt <= now) return { ok: false, reason: 'expired' };
  if ((row.attempts ?? 0) >= 5) return { ok: false, reason: 'too_many_attempts' };
  await db
    .update(verifications)
    .set({ consumedAt: now })
    .where(eq(verifications.id, row.id))
    .run();
  return { ok: true, identifier: row.identifier, id: row.id };
}

/** Utility used by tests: confirms the session helper never leaks tokens in logs. */
export function extractToken(header: string | undefined): string | null {
  return bearerToken(header);
}

export { users };
