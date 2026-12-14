import { googleAuthAttempts, profiles, userPreferences, users } from '@noor/database';
import { and, eq, gt, isNotNull, isNull, lte, or } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { z } from 'zod';
import { newToken, NO_PASSWORD, sha256 } from '../auth/crypto';
import { createSession, requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { ApiError, clientIp, rateLimit, readBody } from '../http';

const token = z.string().regex(/^[a-zA-Z0-9_-]{43}$/);
export const googleProof = z.object({ state: token, verifier: z.string().regex(/^[a-f0-9]{64}$/) });
const googleIdentity = z.object({
  sub: z.string().min(1).max(255),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  email_verified: z.literal(true),
});
const invalidGoogle = () => new ApiError(403, 'google_invalid', 'Google sign-in expired or could not be verified');
const emailInUse = () => new ApiError(409, 'google_email_in_use', 'Sign in with email first to connect Google');
const appReturn = 'noor://account';
const attemptTtl = 10 * 60 * 1000;

function config(env: Env) {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: secret, GOOGLE_REDIRECT_URI: uri } = env;
  if (!clientId || !secret || !uri) {
    throw new ApiError(503, 'google_unavailable', 'Google sign-in is unavailable');
  }
  return { clientId, secret, uri };
}

// The browser returns only the attempt ID. The device must prove it started that attempt.
export async function redeemGoogle(db: ReturnType<typeof drizzle>, { state, verifier }: z.infer<typeof googleProof>) {
  const identity = await db
    .delete(googleAuthAttempts)
    .where(and(
      eq(googleAuthAttempts.state, state),
      eq(googleAuthAttempts.appChallenge, await sha256(verifier)),
      gt(googleAuthAttempts.expiresAt, Date.now()),
      isNotNull(googleAuthAttempts.subject),
    ))
    .returning({ subject: googleAuthAttempts.subject, email: googleAuthAttempts.email })
    .get();
  if (!identity?.subject || !identity.email) throw invalidGoogle();
  return { subject: identity.subject, email: identity.email };
}

export const googleAuth = new Hono<AppEnv>();
googleAuth.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  c.header('Referrer-Policy', 'no-referrer');
  await next();
});
googleAuth.use('*', rateLimit((c) => c.env.AUTH_LIMITER, (c) => `${c.req.path}:${clientIp(c)}`));

googleAuth.post('/start', async (c) => {
  const { clientId, uri } = config(c.env);
  const { challenge } = await readBody(c, z.object({ challenge: token }));
  const db = drizzle(c.env.DB);
  const state = newToken();
  const googleVerifier = newToken();
  const now = Date.now();
  await db.batch([
    db.delete(googleAuthAttempts).where(lte(googleAuthAttempts.expiresAt, now)),
    db.insert(googleAuthAttempts).values({ state, appChallenge: challenge, googleVerifier, expiresAt: now + attemptTtl }),
  ]);
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: uri,
    response_type: 'code',
    scope: 'openid email',
    state,
    code_challenge: await sha256(googleVerifier),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  return c.json({ url: url.href, state });
});

googleAuth.get('/callback', async (c) => {
  const { clientId, secret, uri } = config(c.env);
  const state = token.safeParse(c.req.query('state'));
  if (!state.success) throw invalidGoogle();

  const db = drizzle(c.env.DB);
  const pending = and(
    eq(googleAuthAttempts.state, state.data),
    gt(googleAuthAttempts.expiresAt, Date.now()),
    isNotNull(googleAuthAttempts.googleVerifier),
  );
  const attempt = await db.select({ verifier: googleAuthAttempts.googleVerifier }).from(googleAuthAttempts).where(pending).get();
  if (!attempt?.verifier) throw invalidGoogle();
  const claimed = await db.update(googleAuthAttempts).set({ googleVerifier: null }).where(pending).run();
  if (claimed.meta.changes !== 1) throw invalidGoogle();

  const code = c.req.query('code');
  let status = c.req.query('error') === 'access_denied' ? 'cancelled' : 'failed';
  if (code && code.length <= 2048 && !c.req.query('error')) {
    try {
      const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: secret,
          redirect_uri: uri,
          grant_type: 'authorization_code',
          code,
          code_verifier: attempt.verifier,
        }),
        signal: AbortSignal.timeout(10000),
      });
      const access = response.ok ? z.object({ access_token: z.string().min(1) }).safeParse(await response.json()) : null;
      if (access?.success) {
        const info = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
          headers: { authorization: `Bearer ${access.data.access_token}` },
          signal: AbortSignal.timeout(10000),
        });
        const identity = info.ok ? googleIdentity.safeParse(await info.json()) : null;
        if (identity?.success) {
          await db.update(googleAuthAttempts)
            .set({ subject: identity.data.sub, email: identity.data.email })
            .where(eq(googleAuthAttempts.state, state.data));
          status = 'complete';
        }
      }
    } catch {
      // Provider or network failures return to the account screen so the user can retry.
    }
  }

  const result = `${appReturn}?googleState=${state.data}&amp;googleResult=${status}`;
  // Android browsers can require a tap before opening an app link from a web redirect.
  if (/Android/i.test(c.req.header('user-agent') ?? '')) {
    return c.html(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Return to Noor</title><body style="font:1rem system-ui;background:#f6f2e9;color:#143329;padding:2rem"><main><h1>Return to Noor</h1><p><a href="${result}">Continue in Noor</a></p></main></body></html>`);
  }
  return c.redirect(result.replace('&amp;', '&'));
});

googleAuth.post('/finish', async (c) => {
  const db = drizzle(c.env.DB);
  const identity = await redeemGoogle(db, await readBody(c, googleProof));
  const lookup = () => db.select().from(users).where(eq(users.googleSubject, identity.subject)).get();
  let user = await lookup();
  let created = false;

  if (!user) {
    const id = crypto.randomUUID();
    const now = Date.now();
    try {
      const [inserted] = await db.batch([
        db.insert(users).values({
          id,
          email: identity.email,
          googleSubject: identity.subject,
          emailVerified: true,
          passwordHash: NO_PASSWORD,
          createdAt: now,
          updatedAt: now,
        }).returning(),
        db.insert(profiles).values({ id: crypto.randomUUID(), userId: id, createdAt: now }),
        db.insert(userPreferences).values({ userId: id, updatedAt: now }),
      ]);
      user = inserted[0];
      created = true;
    } catch (error) {
      const detail = `${error} ${(error as Error).cause}`;
      if (!detail.includes('UNIQUE constraint failed: users.')) throw error;
      // A concurrent first login may already have created this exact Google identity.
      user = await lookup();
      if (!user) throw emailInUse();
    }
  }

  if (!user || user.accountStatus !== 'active') throw invalidGoogle();
  return c.json({
    user: { id: user.id, email: user.email, googleConnected: true, passwordEnabled: user.passwordHash !== NO_PASSWORD },
    tokens: await createSession(c.env.DB, user.id),
  }, created ? 201 : 200);
});

googleAuth.post('/link', requireUser, async (c) => {
  const db = drizzle(c.env.DB);
  const identity = await redeemGoogle(db, await readBody(c, googleProof));
  const currentId = c.get('userId');
  try {
    const linked = await db.update(users)
      .set({ googleSubject: identity.subject, emailVerified: true, updatedAt: Date.now() })
      .where(and(
        eq(users.id, currentId),
        eq(users.email, identity.email),
        eq(users.accountStatus, 'active'),
        or(isNull(users.googleSubject), eq(users.googleSubject, identity.subject)),
      ))
      .run();
    if (linked.meta.changes !== 1) {
      throw new ApiError(403, 'google_email_mismatch', 'Choose the Google account with your Noor email');
    }
  } catch (error) {
    if (`${error} ${(error as Error).cause}`.includes('UNIQUE constraint failed: users.google_subject')) throw emailInUse();
    throw error;
  }
  return c.body(null, 204);
});
