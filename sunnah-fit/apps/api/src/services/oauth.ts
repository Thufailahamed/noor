import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { Env } from '../env';
import { ApiError } from '../http';

const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const APPLE_JWKS = createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys'));

export interface VerifiedProviderIdentity {
  provider: 'google' | 'apple';
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
  isPrivateEmail?: boolean;
}

export function googleAudiences(env: Env): string[] {
  return [
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_IOS_CLIENT_ID,
    env.GOOGLE_ANDROID_CLIENT_ID,
    env.GOOGLE_WEB_CLIENT_ID,
  ].filter((value): value is string => Boolean(value && value.trim()));
}

export function isGoogleConfigured(env: Env): boolean {
  return googleAudiences(env).length > 0;
}

export function appleAudience(env: Env): string | null {
  const value = env.APPLE_CLIENT_ID || env.APPLE_BUNDLE_ID;
  return value && value.trim() ? value.trim() : null;
}

export function isAppleConfigured(env: Env): boolean {
  return Boolean(appleAudience(env));
}

function isEmailVerifiedClaim(value: unknown): boolean {
  return value === true || value === 'true';
}

/** Verifies a Google ID token against Google's published JWKS and configured audiences. */
export async function verifyGoogleIdToken(env: Env, idToken: string): Promise<VerifiedProviderIdentity> {
  const audiences = googleAudiences(env);
  if (audiences.length === 0) {
    throw new ApiError(501, 'OAUTH_NOT_CONFIGURED', 'Google sign-in is not configured on this server yet.');
  }
  try {
    const { payload } = await jwtVerify(idToken, GOOGLE_JWKS, {
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: audiences,
    });
    const sub = typeof payload.sub === 'string' ? payload.sub : null;
    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : null;
    if (!sub) throw new Error('missing subject');
    if (!email) throw new Error('missing email');
    return {
      provider: 'google',
      providerAccountId: sub,
      email,
      emailVerified: isEmailVerifiedClaim(payload.email_verified),
      name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim().slice(0, 80) : undefined,
      picture: typeof payload.picture === 'string' ? payload.picture : undefined,
    };
  } catch {
    throw new ApiError(401, 'INVALID_PROVIDER_TOKEN', 'Google sign-in could not be verified. Please try again.');
  }
}

/**
 * Exchanges a native authorization code (+ PKCE verifier) server-side so the
 * client secret never ships in the mobile bundle, then verifies the ID token.
 */
export async function exchangeGoogleCode(
  env: Env,
  input: { code: string; redirectUri: string; codeVerifier?: string },
): Promise<VerifiedProviderIdentity> {
  const clientId = env.GOOGLE_CLIENT_ID || env.GOOGLE_WEB_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new ApiError(501, 'OAUTH_NOT_CONFIGURED', 'Google sign-in is not configured on this server yet.');
  }
  const body = new URLSearchParams({
    code: input.code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: input.redirectUri,
    grant_type: 'authorization_code',
  });
  if (input.codeVerifier) body.set('code_verifier', input.codeVerifier);
  let idToken: string | undefined;
  try {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!response.ok) throw new Error('token exchange failed');
    const data = (await response.json()) as { id_token?: string };
    idToken = data.id_token;
  } catch {
    throw new ApiError(401, 'OAUTH_EXCHANGE_FAILED', 'Google sign-in could not be completed. Please try again.');
  }
  if (!idToken) {
    throw new ApiError(401, 'OAUTH_EXCHANGE_FAILED', 'Google did not return an identity token.');
  }
  return verifyGoogleIdToken(env, idToken);
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/** Verifies an Apple identity token against Apple's JWKS and validates the nonce hash. */
export async function verifyAppleIdentityToken(
  env: Env,
  identityToken: string,
  rawNonce?: string,
): Promise<VerifiedProviderIdentity> {
  const audience = appleAudience(env);
  if (!audience) {
    throw new ApiError(501, 'OAUTH_NOT_CONFIGURED', 'Apple sign-in is not configured on this server yet.');
  }
  try {
    const { payload } = await jwtVerify(identityToken, APPLE_JWKS, {
      issuer: 'https://appleid.apple.com',
      audience,
    });
    const sub = typeof payload.sub === 'string' ? payload.sub : null;
    if (!sub) throw new Error('missing subject');
    const tokenNonce = typeof payload.nonce === 'string' ? payload.nonce : null;
    if (tokenNonce) {
      if (!rawNonce) throw new Error('missing nonce');
      const expected = await sha256Hex(rawNonce);
      if (expected !== tokenNonce) throw new Error('nonce mismatch');
    }
    const email =
      typeof payload.email === 'string' && payload.email.trim()
        ? payload.email.trim().toLowerCase()
        : null;
    if (!email) throw new Error('missing email');
    return {
      provider: 'apple',
      providerAccountId: sub,
      email,
      emailVerified: isEmailVerifiedClaim(payload.email_verified),
      isPrivateEmail: isEmailVerifiedClaim(payload.is_private_email),
    };
  } catch {
    throw new ApiError(401, 'INVALID_PROVIDER_TOKEN', 'Apple sign-in could not be verified. Please try again.');
  }
}
