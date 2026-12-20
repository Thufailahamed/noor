import type { AuthResult, Providers } from '@noor-together/types';
import {
  appleSchema, deleteAccountSchema, forgotSchema, loginSchema, refreshSchema, registerSchema, resetSchema, verifyEmailSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { verifyAppleToken } from '../auth/apple';
import { hashPassword, newToken, NO_PASSWORD, oneTimeDigits, sha256, verifyPassword } from '../auth/crypto';
import { emailConfigured, sendCode } from '../auth/mailer';
import { createSession, requireUser, revokeAll, revokeFamily, rotateSession } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { dissolve, membershipOf } from '../lib/couple';
import { all, audit, first, isUnique, run, stmt, uid } from '../lib/db';
import { ApiError, limit, limitByIp, readBody } from '../lib/http';
import { register } from '../lib/router';

const CODE_TTL = 15 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;

export async function createUser(env: Env, email: string, passwordHash: string, displayName: string | null, verified = false,
  identity?: { provider: 'google' | 'apple'; subject: string }): Promise<string> {
  const id = uid();
  const now = Date.now();
  await env.DB.batch([
    stmt(env, 'INSERT INTO users (id,email,password_hash,email_verified,created_at,updated_at) VALUES (?,?,?,?,?,?)', id, email, passwordHash, verified ? 1 : 0, now, now),
    stmt(env, 'INSERT INTO user_profiles (user_id,display_name,created_at,updated_at) VALUES (?,?,?,?)', id, displayName, now, now),
    stmt(env, 'INSERT INTO user_preferences (user_id,updated_at) VALUES (?,?)', id, now),
    ...(identity ? [stmt(env, 'INSERT INTO auth_accounts (id,user_id,provider,subject,created_at) VALUES (?,?,?,?,?)', uid(), id, identity.provider, identity.subject, now)] : []),
  ]);
  return id;
}

export async function signedIn(env: Env, userId: string): Promise<AuthResult> {
  const u = await first<{ email: string; email_verified: number; status: string }>(env, 'SELECT email,email_verified,status FROM users WHERE id=?', userId);
  if (!u || u.status !== 'active') throw new ApiError(403, 'account_unavailable', 'This account cannot sign in');
  return { user: { id: userId, email: u.email, emailVerified: Boolean(u.email_verified) }, tokens: await createSession(env, userId) };
}

/** Finds or creates the account behind a verified external identity. Never merges into an existing email silently. */
export async function externalSignIn(env: Env, provider: 'google' | 'apple', subject: string, email: string | null, displayName: string | null) {
  const lookup = () => first<{ user_id: string }>(env, 'SELECT user_id FROM auth_accounts WHERE provider=? AND subject=?', provider, subject);
  const existing = await lookup();
  if (existing) return { result: await signedIn(env, existing.user_id), created: false };
  if (!email) throw new ApiError(403, `${provider}_invalid`, 'The provider did not share an email address');
  try {
    const id = await createUser(env, email, NO_PASSWORD, displayName, true, { provider, subject });
    return { result: await signedIn(env, id), created: true };
  } catch (error) {
    if (!isUnique(error, 'users.email') && !isUnique(error, 'auth_accounts')) throw error;
    const raced = await lookup();
    if (raced) return { result: await signedIn(env, raced.user_id), created: false };
    throw new ApiError(409, 'email_in_use', 'Sign in with your email and password first');
  }
}

async function issueCode(env: Env, userId: string, email: string, purpose: 'verify_email' | 'reset_password') {
  const code = oneTimeDigits();
  await run(env,
    `INSERT INTO one_time_codes (id,user_id,purpose,code_hash,expires_at,created_at) VALUES (?,?,?,?,?,?)
     ON CONFLICT (user_id,purpose) DO UPDATE SET code_hash=excluded.code_hash, attempts=0, expires_at=excluded.expires_at`,
    uid(), userId, purpose, await sha256(`${userId}:${code}`), Date.now() + CODE_TTL, Date.now());
  return sendCode(env, email, purpose, code);
}

async function useCode(env: Env, userId: string, purpose: 'verify_email' | 'reset_password', code: string) {
  const bad = new ApiError(400, 'invalid_code', 'That code is wrong or has expired');
  // Count the attempt first, so parallel guesses cannot exceed the limit.
  const row = await first<{ code_hash: string }>(env,
    'UPDATE one_time_codes SET attempts=attempts+1 WHERE user_id=? AND purpose=? AND attempts<? AND expires_at>? RETURNING code_hash',
    userId, purpose, MAX_CODE_ATTEMPTS, Date.now());
  if (!row || row.code_hash !== (await sha256(`${userId}:${code}`))) throw bad;
  const used = await run(env, 'DELETE FROM one_time_codes WHERE user_id=? AND purpose=?', userId, purpose);
  if (!used.meta.changes) throw bad;
}

// Unknown emails cost the same time as wrong passwords.
let decoy: Promise<string> | undefined;

export function authRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/auth/providers', summary: 'Which sign-in providers are configured', auth: 'public' }, (c) =>
    c.json<Providers>({
      google: Boolean(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET && c.env.GOOGLE_REDIRECT_URI),
      apple: Boolean(c.env.APPLE_BUNDLE_ID),
      emailDelivery: emailConfigured(c.env),
    }));

  register(app, { method: 'post', path: '/auth/register', summary: 'Create an account', auth: 'public', body: registerSchema }, limitByIp, async (c) => {
    const input = await readBody(c, registerSchema);
    let id: string;
    try {
      id = await createUser(c.env, input.email, await hashPassword(input.password), input.displayName);
    } catch (error) {
      if (isUnique(error, 'users.email')) throw new ApiError(409, 'email_taken', 'An account with this email already exists');
      throw error;
    }
    await issueCode(c.env, id, input.email, 'verify_email');
    return c.json(await signedIn(c.env, id), 201);
  });

  register(app, { method: 'post', path: '/auth/login', summary: 'Sign in with email', auth: 'public', body: loginSchema }, limitByIp, async (c) => {
    const input = await readBody(c, loginSchema);
    await limit(c.env.AUTH_LIMITER, `login:${input.email}`);
    const user = await first<{ id: string; password_hash: string; status: string }>(c.env, 'SELECT id,password_hash,status FROM users WHERE email=?', input.email);
    decoy ??= hashPassword(newToken());
    const enabled = user && user.password_hash !== NO_PASSWORD;
    const matches = await verifyPassword(input.password, enabled ? user.password_hash : await decoy);
    if (!enabled || !matches || user.status !== 'active') throw new ApiError(401, 'invalid_credentials', 'Email or password is incorrect');
    return c.json(await signedIn(c.env, user.id));
  });

  register(app, { method: 'post', path: '/auth/refresh', summary: 'Rotate the session', auth: 'public', body: refreshSchema }, limitByIp, async (c) => {
    const { refreshToken } = await readBody(c, refreshSchema);
    return c.json({ tokens: await rotateSession(c.env, refreshToken) });
  });

  register(app, { method: 'post', path: '/auth/logout', summary: 'End this session', auth: 'user' }, requireUser, async (c) => {
    await revokeFamily(c.env, c.get('familyId'));
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/auth/logout-all', summary: 'End every session', auth: 'user' }, requireUser, async (c) => {
    await revokeAll(c.env, c.get('userId'));
    // Revoking every session must also stop push delivery to this user's devices.
    await run(c.env, 'DELETE FROM push_tokens WHERE user_id=?', c.get('userId'));
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/auth/verify-email', summary: 'Confirm the emailed code', auth: 'user', body: verifyEmailSchema }, requireUser, limitByIp, async (c) => {
    const { code } = await readBody(c, verifyEmailSchema);
    await useCode(c.env, c.get('userId'), 'verify_email', code);
    await run(c.env, 'UPDATE users SET email_verified=1, updated_at=? WHERE id=?', Date.now(), c.get('userId'));
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/auth/verify-email/resend', summary: 'Send a new verification code', auth: 'user' }, requireUser, limitByIp, async (c) => {
    const user = await first<{ email: string }>(c.env, 'SELECT email FROM users WHERE id=?', c.get('userId'));
    if (!user || !(await issueCode(c.env, c.get('userId'), user.email, 'verify_email'))) {
      throw new ApiError(503, 'email_unavailable', 'Email delivery is not configured');
    }
    return c.body(null, 202);
  });

  register(app, { method: 'post', path: '/auth/forgot-password', summary: 'Email a reset code', auth: 'public', body: forgotSchema }, limitByIp, async (c) => {
    const { email } = await readBody(c, forgotSchema);
    if (!emailConfigured(c.env)) throw new ApiError(503, 'email_unavailable', 'Email delivery is not configured');
    const user = await first<{ id: string }>(c.env, "SELECT id FROM users WHERE email=? AND status='active'", email);
    if (user) await issueCode(c.env, user.id, email, 'reset_password');
    // Same answer either way, so this cannot be used to discover accounts.
    return c.body(null, 202);
  });

  register(app, { method: 'post', path: '/auth/reset-password', summary: 'Set a new password', auth: 'public', body: resetSchema }, limitByIp, async (c) => {
    const input = await readBody(c, resetSchema);
    const user = await first<{ id: string }>(c.env, "SELECT id FROM users WHERE email=? AND status='active'", input.email);
    if (!user) throw new ApiError(400, 'invalid_code', 'That code is wrong or has expired');
    await useCode(c.env, user.id, 'reset_password', input.code);
    await run(c.env, 'UPDATE users SET password_hash=?, email_verified=1, updated_at=? WHERE id=?', await hashPassword(input.password), Date.now(), user.id);
    await revokeAll(c.env, user.id);
    await run(c.env, 'DELETE FROM push_tokens WHERE user_id=?', user.id);
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/auth/apple', summary: 'Sign in with Apple', auth: 'public', body: appleSchema }, limitByIp, async (c) => {
    if (!c.env.APPLE_BUNDLE_ID) throw new ApiError(503, 'apple_unavailable', 'Apple sign-in is not configured');
    const input = await readBody(c, appleSchema);
    const identity = await verifyAppleToken(input.identityToken, c.env.APPLE_BUNDLE_ID, input.nonce);
    const email = identity.emailVerified ? identity.email : null;
    const { result, created } = await externalSignIn(c.env, 'apple', identity.subject, email, input.displayName ?? null);
    return c.json(result, created ? 201 : 200);
  });

  register(app, { method: 'delete', path: '/auth/account', summary: 'Delete the account and its data', auth: 'user', body: deleteAccountSchema }, requireUser, limitByIp, async (c) => {
    const input = await readBody(c, deleteAccountSchema);
    const userId = c.get('userId');
    const user = await first<{ password_hash: string }>(c.env, 'SELECT password_hash FROM users WHERE id=?', userId);
    if (!user) throw new ApiError(404, 'not_found', 'Not found');
    if (user.password_hash === NO_PASSWORD) {
      const recent = await first(c.env, 'SELECT 1 FROM user_sessions WHERE family_id=? GROUP BY family_id HAVING MIN(created_at)>?', c.get('familyId'), Date.now() - 10 * 60 * 1000);
      if (!recent) throw new ApiError(403, 'reauth_required', 'Sign in again, then delete your account');
    } else if (!input.password || !(await verifyPassword(input.password, user.password_hash))) {
      throw new ApiError(403, 'invalid_credentials', 'Password is incorrect');
    }
    const membership = await membershipOf(c.env, userId);
    if (membership) await dissolve(c.env, membership.coupleId);
    const media = await all<{ r2_key: string }>(c.env, 'SELECT r2_key FROM media_assets WHERE owner_id=?', userId);
    if (media.length) await c.env.MEDIA.delete(media.map((m) => m.r2_key));
    // Foreign keys remove this person's data only. The spouse's account is untouched.
    await c.env.DB.batch([
      stmt(c.env, 'DELETE FROM users WHERE id=?', userId),
      stmt(c.env, 'INSERT INTO account_deletion_requests (id,user_ref,created_at) VALUES (?,?,?)', uid(), userId, Date.now()),
      audit(c.env, userId, 'account.deleted', 'user', userId),
    ]);
    return c.body(null, 204);
  });
}

export const oauthProofSchema = z.object({ state: z.string().regex(/^[\w-]{43}$/), verifier: z.string().regex(/^[a-f0-9]{64}$/) });
