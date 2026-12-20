/** Google sign-in with server-held client secret and PKCE, the flow the NOOR Quran API uses. */
import type { Hono } from 'hono';
import { z } from 'zod';
import { newToken, sha256 } from '../auth/crypto';
import type { AppEnv, Env } from '../env';
import { first, run } from '../lib/db';
import { ApiError, limitByIp, readBody } from '../lib/http';
import { register } from '../lib/router';
import { externalSignIn, oauthProofSchema } from './auth';

const APP_RETURN = 'noortogether://auth/google';
const identitySchema = z.object({ sub: z.string().min(1).max(255), email: z.string().trim().toLowerCase().pipe(z.email()), email_verified: z.literal(true) });
const invalid = () => new ApiError(403, 'google_invalid', 'Google sign-in expired or could not be verified');

function config(env: Env) {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: secret, GOOGLE_REDIRECT_URI: uri } = env;
  if (!clientId || !secret || !uri) throw new ApiError(503, 'google_unavailable', 'Google sign-in is not configured');
  return { clientId, secret, uri };
}

export function googleRoutes(app: Hono<AppEnv>) {
  const startSchema = z.object({ challenge: z.string().regex(/^[\w-]{43}$/) });

  register(app, { method: 'post', path: '/auth/google/start', summary: 'Begin Google sign-in', auth: 'public', body: startSchema }, limitByIp, async (c) => {
    const { clientId, uri } = config(c.env);
    const { challenge } = await readBody(c, startSchema);
    const state = newToken();
    const verifier = newToken();
    await run(c.env, 'INSERT INTO oauth_attempts (state,app_challenge,provider_verifier,expires_at) VALUES (?,?,?,?)', state, challenge, verifier, Date.now() + 10 * 60 * 1000);
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.search = new URLSearchParams({
      client_id: clientId, redirect_uri: uri, response_type: 'code', scope: 'openid email', state,
      code_challenge: await sha256(verifier), code_challenge_method: 'S256', prompt: 'select_account',
    }).toString();
    return c.json({ url: url.href, state });
  });

  register(app, { method: 'get', path: '/auth/google/callback', summary: 'Google redirect target', auth: 'public' }, limitByIp, async (c) => {
    const { clientId, secret, uri } = config(c.env);
    const state = c.req.query('state') ?? '';
    // Claim the attempt so a callback cannot be replayed.
    const attempt = await first<{ provider_verifier: string }>(c.env,
      'SELECT provider_verifier FROM oauth_attempts WHERE state=? AND expires_at>? AND provider_verifier IS NOT NULL', state, Date.now());
    if (!attempt) throw invalid();
    const claimed = await run(c.env, 'UPDATE oauth_attempts SET provider_verifier=NULL WHERE state=? AND provider_verifier=?', state, attempt.provider_verifier);
    if (!claimed.meta.changes) throw invalid();
    const code = c.req.query('code');
    let status = c.req.query('error') === 'access_denied' ? 'cancelled' : 'failed';
    if (code && code.length <= 2048) {
      try {
        const token = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ client_id: clientId, client_secret: secret, redirect_uri: uri, grant_type: 'authorization_code', code, code_verifier: attempt.provider_verifier }),
          signal: AbortSignal.timeout(10_000),
        });
        const access = z.object({ access_token: z.string() }).parse(await token.json());
        const info = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: `Bearer ${access.access_token}` }, signal: AbortSignal.timeout(10_000) });
        const identity = identitySchema.parse(await info.json());
        await run(c.env, 'UPDATE oauth_attempts SET subject=?, email=? WHERE state=?', identity.sub, identity.email, state);
        status = 'complete';
      } catch {
        // The app shows a retry.
      }
    }
    return c.redirect(`${APP_RETURN}?state=${encodeURIComponent(state)}&result=${status}`);
  });

  register(app, { method: 'post', path: '/auth/google/finish', summary: 'Exchange the proof for a session', auth: 'public', body: oauthProofSchema }, limitByIp, async (c) => {
    const { state, verifier } = await readBody(c, oauthProofSchema);
    // Only the device that started the attempt holds the verifier.
    const identity = await first<{ subject: string; email: string }>(c.env,
      'DELETE FROM oauth_attempts WHERE state=? AND app_challenge=? AND expires_at>? AND subject IS NOT NULL RETURNING subject,email',
      state, await sha256(verifier), Date.now());
    if (!identity) throw invalid();
    const { result, created } = await externalSignIn(c.env, 'google', identity.subject, identity.email, null);
    return c.json(result, created ? 201 : 200);
  });
}
