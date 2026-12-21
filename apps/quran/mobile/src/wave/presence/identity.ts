/**
 * This install's anonymous participation identity.
 *
 * The credential is made only when the person first joins a public session, never on install or app start. It is
 * kept in the Keychain or Keystore, is not carried to another device by backups, and is traded for a participation
 * token that lasts 15 minutes. "Forget this device" deletes it on both sides.
 */
import type { Result } from '../services/contracts';
import { failure } from '../services/remote';
import type { PresenceApi } from './api';

export interface SecretStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

const KEY = 'noor.wave.participation';
/** Renew a token this long before it runs out. */
const MARGIN_MS = 60_000;

export function createIdentity(deps: {
  api: PresenceApi;
  store: SecretStore;
  /** The signed-in account's access token, when there is one, so an account's devices count as one person. */
  account: () => Promise<string | undefined>;
  now?: () => number;
}) {
  const now = deps.now ?? Date.now;
  let token: { value: string; expiresAt: number } | null = null;
  let pending: Promise<Result<string>> | null = null;

  async function obtain(): Promise<Result<string>> {
    const account = await deps.account().catch(() => undefined);
    const credential = await deps.store.get(KEY).catch(() => null);
    if (credential) {
      const renewed = await deps.api.token(credential, account);
      if (renewed.ok) {
        token = { value: renewed.data.token, expiresAt: renewed.data.tokenExpiresAt };
        return { ok: true, data: token.value };
      }
      // A revoked or unknown credential is replaced; anything else is passing trouble.
      if (renewed.code !== 'invalid_credential') return renewed;
      await deps.store.remove(KEY).catch(() => undefined);
    }
    let made = await deps.api.createIdentity(account);
    // An expired account token is no reason to stop: the identity is made anonymous and linked later.
    if (!made.ok && account && made.reason === 'signed-out') made = await deps.api.createIdentity(undefined);
    if (!made.ok) return made;
    await deps.store.set(KEY, made.data.credential);
    token = { value: made.data.token, expiresAt: made.data.tokenExpiresAt };
    return { ok: true, data: token.value };
  }

  return {
    /** A valid participation token, made or renewed as needed. Concurrent callers share one request. */
    async token(): Promise<Result<string>> {
      if (token && token.expiresAt - now() > MARGIN_MS) return { ok: true, data: token.value };
      pending ??= obtain().finally(() => {
        pending = null;
      });
      return pending;
    },
    /** Forces a new token on the next call, after the server refused the current one. */
    invalidate() {
      token = null;
    },
    /** Revokes this install's identity on the server and deletes it here. Sessions end with it. */
    async forget(): Promise<Result<null>> {
      const current = token && token.expiresAt > now() ? token.value : null;
      token = null;
      const credential = await deps.store.get(KEY).catch(() => null);
      if (!credential) return { ok: true, data: null };
      const answer = current ? await deps.api.forget(current) : failure('signed-out');
      // Delete locally whatever the server said: the credential is useless without its owner wanting it.
      await deps.store.remove(KEY).catch(() => undefined);
      return answer.ok || answer.reason === 'signed-out' ? { ok: true, data: null } : answer;
    },
    async exists() {
      return Boolean(await deps.store.get(KEY).catch(() => null));
    },
  };
}

export type ParticipationIdentity = ReturnType<typeof createIdentity>;
