/**
 * Anonymous participation identity.
 *
 * A device gets a long-lived *credential* once (a random secret kept in the Keychain or Keystore; only its hash is
 * stored). It trades the credential for a short-lived *participation token* whenever it needs one. Tokens are signed
 * with HMAC, so the presence objects can check them without a database read, and expire after 15 minutes, so a
 * revoked device stops being able to act within that time.
 *
 * A token carries two opaque references and nothing else:
 * - `p`, the participant (one per install), which owns sessions;
 * - `k`, the counting key, which decides what counts as one person. For a signed-in account it is a keyed hash of
 *   the account, so two phones on one account count once; for a guest it is the participant itself.
 * Neither is ever sent to anyone but the device that holds the token.
 */
import { newToken, sha256 } from '../auth/crypto';

export const TOKEN_TTL_MS = 15 * 60_000;
const PREFIX = 'wpt1';
const encoder = new TextEncoder();

export interface ParticipationClaims {
  /** Participant id. */
  p: string;
  /** Counting key. */
  k: string;
  /** Expiry, epoch ms. */
  e: number;
  /** Synthetic load-test client. Refused in production. */
  s?: 1;
}

const b64 = (bytes: ArrayBuffer | Uint8Array) => Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).toString('base64url');

const keys = new Map<string, Promise<CryptoKey>>();
function key(secret: string): Promise<CryptoKey> {
  let k = keys.get(secret);
  if (!k) {
    k = crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
    keys.set(secret, k);
  }
  return k;
}

export async function signToken(claims: ParticipationClaims, secret: string): Promise<string> {
  const body = b64(encoder.encode(JSON.stringify(claims)));
  const signature = await crypto.subtle.sign('HMAC', await key(secret), encoder.encode(`${PREFIX}.${body}`));
  return `${PREFIX}.${body}.${b64(signature)}`;
}

/** The claims of a valid, unexpired token, or null. Constant-time signature check through WebCrypto verify. */
export async function verifyToken(token: string | undefined | null, secret: string, now = Date.now()): Promise<ParticipationClaims | null> {
  if (!token || token.length > 600) return null;
  const [prefix, body, signature] = token.split('.');
  if (prefix !== PREFIX || !body || !signature) return null;
  let valid: boolean;
  try {
    valid = await crypto.subtle.verify('HMAC', await key(secret), Buffer.from(signature, 'base64url'), encoder.encode(`${PREFIX}.${body}`));
  } catch {
    return null;
  }
  if (!valid) return null;
  try {
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as ParticipationClaims;
    if (typeof claims.p !== 'string' || typeof claims.k !== 'string' || typeof claims.e !== 'number') return null;
    return claims.e > now ? claims : null;
  } catch {
    return null;
  }
}

/** A guest counts as their own install; an account counts once however many devices it uses. */
export async function countingKey(participantId: string, userId: string | null, secret: string): Promise<string> {
  if (!userId) return `d:${participantId}`;
  return `a:${(await sha256(`${secret}:${userId}`)).slice(0, 24)}`;
}

/** A device credential: `wpc1.<participant>.<secret>`. Only the hash of the whole string is stored. */
export function newCredential(participantId: string): string {
  return `wpc1.${participantId}.${newToken()}`;
}
export function credentialParticipant(credential: string): string | null {
  const [prefix, id, secret] = credential.split('.');
  return prefix === 'wpc1' && id && /^[0-9a-f-]{36}$/.test(id) && secret ? id : null;
}

/** Secrets are configured per environment. Local development and tests use a fixed value that production refuses. */
export const DEVELOPMENT_SECRET = 'noor-wave-local-development-only';
export function tokenSecret(env: { ENVIRONMENT: string; WAVE_TOKEN_SECRET?: string }): string | null {
  if (env.WAVE_TOKEN_SECRET && env.WAVE_TOKEN_SECRET.length >= 32) return env.WAVE_TOKEN_SECRET;
  return env.ENVIRONMENT === 'local' || env.ENVIRONMENT === 'test' ? DEVELOPMENT_SECRET : null;
}
