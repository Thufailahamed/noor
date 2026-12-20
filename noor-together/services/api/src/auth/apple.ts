/** Verifies an Apple identity token: signature against Apple's keys, issuer, audience, expiry and nonce. */
import { z } from 'zod';
import { ApiError } from '../lib/http';
import { sha256 } from './crypto';

const claimsSchema = z.object({
  iss: z.literal('https://appleid.apple.com'),
  aud: z.string(),
  exp: z.number(),
  sub: z.string().min(1),
  nonce: z.string(),
  email: z.string().trim().toLowerCase().optional(),
  email_verified: z.union([z.boolean(), z.enum(['true', 'false'])]).optional(),
});

const invalid = () => new ApiError(403, 'apple_invalid', 'Apple sign-in could not be verified');
const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as unknown;

export async function verifyAppleToken(token: string, bundleId: string, rawNonce: string) {
  try {
    const [header, payload, signature] = token.split('.');
    if (!header || !payload || !signature) throw invalid();
    const { kid, alg } = z.object({ kid: z.string(), alg: z.literal('RS256') }).parse(decode(header));
    const response = await fetch('https://appleid.apple.com/auth/keys', { signal: AbortSignal.timeout(8000) });
    const { keys } = (await response.json()) as { keys: (JsonWebKey & { kid: string })[] };
    const jwk = keys.find((k) => k.kid === kid);
    if (!jwk || alg !== 'RS256') throw invalid();
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, Buffer.from(signature, 'base64url'), new TextEncoder().encode(`${header}.${payload}`));
    if (!ok) throw invalid();
    const claims = claimsSchema.parse(decode(payload));
    if (claims.aud !== bundleId || claims.exp * 1000 <= Date.now() || claims.nonce !== (await sha256(rawNonce, 'hex'))) throw invalid();
    return { subject: claims.sub, email: claims.email ?? null, emailVerified: claims.email_verified === true || claims.email_verified === 'true' };
  } catch {
    throw invalid();
  }
}
