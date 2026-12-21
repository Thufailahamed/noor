/**
 * Accounts and sync of bookmarks, the reading position, reflections and progress. Session tokens are kept only in the
 * device's secure storage (Keychain, Keystore). Everything keeps working signed out.
 */
import { planBookmarks, planReflections, type Reflection, type RemoteNote } from '@noor/quran-content';
import { CryptoDigestAlgorithm, CryptoEncoding, digestStringAsync, getRandomBytesAsync, randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';
import type { ProgressRecord } from '@noor/validation';
import Storage from 'expo-sqlite/kv-store';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  applyRecords,
  chunk,
  planProgress,
  recordOf,
  splitId,
  toRecords,
  type BaseEntry,
  type Progress,
  type RecordId,
} from './progress-sync';
import { useStore, type Ref } from './store';
import { track } from './analytics/service';
import { API_URL } from './translations';

export type AccountFailure = 'not_configured' | 'offline' | 'wrong' | 'taken' | 'busy' | 'invalid' | 'expired' | 'failed';
export type GoogleFailure = 'google_unavailable' | 'google_invalid' | 'google_email_in_use' | 'google_email_mismatch';

export class AccountError extends Error {
  constructor(readonly reason: AccountFailure) {
    super(reason);
  }
}

export class GoogleError extends Error {
  constructor(readonly reason: GoogleFailure) {
    super(reason);
  }
}

interface Tokens {
  accessToken: string;
  refreshToken: string;
}

const KEY = 'noor.session';
// Not carried to another device by a backup.
const OPTIONS = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

async function readTokens(): Promise<Tokens | null> {
  const raw = await SecureStore.getItemAsync(KEY, OPTIONS);
  return raw ? (JSON.parse(raw) as Tokens) : null;
}
const writeTokens = ({ accessToken, refreshToken }: Tokens) =>
  SecureStore.setItemAsync(KEY, JSON.stringify({ accessToken, refreshToken }), OPTIONS);
const clearTokens = () => SecureStore.deleteItemAsync(KEY, OPTIONS);

async function call(method: string, path: string, body?: unknown, token?: string, timeout = 15_000): Promise<Response> {
  if (!API_URL) throw new AccountError('not_configured');
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout);
  try {
    return await fetch(`${API_URL}/api/v1${path}`, {
      method,
      signal: abort.signal,
      headers: {
        ...(body === undefined ? null : { 'content-type': 'application/json' }),
        ...(token ? { authorization: `Bearer ${token}` } : null),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new AccountError('offline');
  } finally {
    clearTimeout(timer);
  }
}

function failureFor(status: number): AccountFailure {
  if (status === 401 || status === 403) return 'wrong';
  if (status === 409) return 'taken';
  if (status === 429) return 'busy';
  if (status === 400) return 'invalid';
  return 'failed';
}

function expire(): never {
  void clearTokens();
  // Not for a request that was still running when the user signed out.
  if (useStore.getState().account) useSyncStatus.setState({ failure: 'expired' });
  // The sync base is kept: signing in to the same account again continues from it.
  useStore.setState({ account: null });
  throw new AccountError('expired');
}

// A refresh token works once; two refreshes at the same time would end every session.
let refreshing: Promise<Tokens> | null = null;

function refresh(refreshToken: string): Promise<Tokens> {
  refreshing ??= (async () => {
    const current = await readTokens();
    if (!current) expire();
    // Another request refreshed while this one was waiting: sending the used token would look like theft.
    if (current.refreshToken !== refreshToken) return current;
    const response = await call('POST', '/auth/refresh', { refreshToken });
    if (response.status === 401) expire();
    if (!response.ok) throw new AccountError(failureFor(response.status));
    const { tokens } = (await response.json()) as { tokens: Tokens };
    await writeTokens(tokens);
    return tokens;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** A request as the signed in user, refreshing the access token once if it has run out. */
export async function authed(method: string, path: string, body?: unknown, timeout?: number): Promise<Response> {
  const tokens = await readTokens();
  if (!tokens) expire();
  let response = await call(method, path, body, tokens.accessToken, timeout);
  if (response.status === 401) {
    const next = await refresh(tokens.refreshToken);
    response = await call(method, path, body, next.accessToken, timeout);
    if (response.status === 401) expire();
  }
  return response;
}

/** The stored access token, without refreshing it. For services that fall back to anonymous use when it is stale. */
export async function currentAccessToken(): Promise<string | undefined> {
  return (await readTokens().catch(() => null))?.accessToken;
}

async function ok(response: Response): Promise<Response> {
  if (!response.ok) throw new AccountError(failureFor(response.status));
  return response;
}

export async function signIn(mode: 'login' | 'register', email: string, password: string): Promise<void> {
  const response = await ok(await call('POST', `/auth/${mode}`, { email, password }));
  await finishSignIn(response, mode === 'register');
}

async function finishSignIn(response: Response, created: boolean): Promise<void> {
  const { user, tokens } = (await response.json()) as {
    user: { id: string; email: string; googleConnected?: boolean; passwordEnabled?: boolean };
    tokens: Tokens;
  };
  await writeTokens(tokens);
  if (created) track('account_created');
  useSyncStatus.setState({ failure: null });
  const { synced } = useStore.getState();
  // Another account's base would delete bookmarks that this one never had.
  useStore.setState({
    account: user,
    synced: synced?.email === user.email ? synced : null,
    lastSync: null,
  });
  void sync().catch(() => {});
}

async function checkGoogle(response: Response): Promise<Response> {
  if (response.ok) return response;
  const body = await response.json().catch(() => null) as { error?: { code?: string } } | null;
  const code = body?.error?.code;
  if (code === 'google_unavailable' || code === 'google_invalid' || code === 'google_email_in_use' || code === 'google_email_mismatch') {
    throw new GoogleError(code);
  }
  throw new AccountError(failureFor(response.status));
}

const googleReturn = 'noor://account';

async function googleAuthorization(): Promise<{ state: string; verifier: string } | null> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') throw new GoogleError('google_unavailable');
  const random = await getRandomBytesAsync(32);
  const verifier = Array.from(random, (byte) => byte.toString(16).padStart(2, '0')).join('');
  const digest = await digestStringAsync(CryptoDigestAlgorithm.SHA256, verifier, { encoding: CryptoEncoding.BASE64 });
  const challenge = digest.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const response = await checkGoogle(await call('POST', '/auth/google/start', { challenge }));
  const { url, state } = (await response.json()) as { url: string; state: string };
  const { openAuthSessionAsync } = await import('expo-web-browser');
  const result = await openAuthSessionAsync(url, googleReturn);
  if (result.type !== 'success') return null;
  const callback = new URL(result.url);
  if (callback.protocol !== 'noor:' || callback.hostname !== 'account' || callback.searchParams.get('googleState') !== state) {
    throw new GoogleError('google_invalid');
  }
  const outcome = callback.searchParams.get('googleResult');
  if (outcome === 'cancelled') return null;
  if (outcome !== 'complete') throw new GoogleError('google_invalid');
  return { state, verifier };
}

export async function signInWithGoogle(): Promise<void> {
  const proof = await googleAuthorization();
  if (!proof) return;
  const response = await checkGoogle(await call('POST', '/auth/google/finish', proof));
  await finishSignIn(response, response.status === 201);
}

export async function connectGoogle(): Promise<void> {
  const current = useStore.getState().account;
  if (!current) return;
  const proof = await googleAuthorization();
  if (!proof || useStore.getState().account?.email !== current.email) return;
  await checkGoogle(await authed('POST', '/auth/google/link', proof));
  useStore.setState((s) => s.account?.email === current.email
    ? { account: { ...s.account, googleConnected: true } }
    : s);
}

function forget(): void {
  void clearTokens();
  useProgressBase.setState({ email: null, cursor: 0, entries: {} });
  useStore.setState({ account: null, synced: null, lastSync: null });
  useSyncStatus.setState({ failure: null });
}

/** A copy of the signed-in account's server data, for the reader to keep or move. */
export async function exportAccountData(): Promise<unknown> {
  const response = await ok(await authed('GET', '/auth/me/export'));
  return (await response.json()) as unknown;
}

export async function signOut(): Promise<void> {
  // Signing out must work offline; the server session then ends when it expires.
  await authed('POST', '/auth/logout').catch(() => {});
  forget();
}

export async function deleteAccount(password: string): Promise<void> {
  const tokens = await readTokens();
  if (!tokens) expire();
  // Refresh first, so that a 403 here can only mean a wrong password.
  const next = await refresh(tokens.refreshToken);
  await ok(await call('DELETE', '/auth/me', { password }, next.accessToken));
  forget();
}

export async function deleteAccountWithGoogle(): Promise<void> {
  const proof = await googleAuthorization();
  if (!proof) return;
  // Refresh first, matching the password confirmation path.
  const tokens = await readTokens();
  if (!tokens) expire();
  const next = await refresh(tokens.refreshToken);
  await checkGoogle(await call('DELETE', '/auth/me', { google: proof }, next.accessToken));
  forget();
}

const keyOf = (ref: Ref) => `${ref.surah}:${ref.ayah}`;
const refOf = (key: string): Ref => {
  const [surah, ayah] = key.split(':').map(Number) as [number, number];
  return { surah, ayah };
};

interface RemoteBookmark {
  id: string;
  surahNumber: number;
  ayahNumber: number;
}

interface RemotePosition {
  surahNumber: number;
  ayahNumber: number;
  updatedAt: number;
}

async function syncBookmarks(email: string): Promise<void> {
  const remote = new Map<string, string>();
  for (let offset = 0; ; offset += 100) {
    const response = await ok(await authed('GET', `/reader/bookmarks?limit=100&offset=${offset}`));
    const { items } = (await response.json()) as { items: RemoteBookmark[] };
    for (const item of items) remote.set(`${item.surahNumber}:${item.ayahNumber}`, item.id);
    if (items.length < 100) break;
  }
  const { bookmarks, synced, account } = useStore.getState();
  if (account?.email !== email) return;
  const plan = planBookmarks(bookmarks.map(keyOf), [...remote.keys()], synced?.email === email ? synced.keys : []);

  // Every write can be repeated, so a sync that stops half way is finished by the next one.
  for (const key of plan.upload) await ok(await authed('POST', '/reader/bookmarks', refOf(key)));
  for (const key of plan.deleteRemote) {
    const response = await authed('DELETE', `/reader/bookmarks/${remote.get(key)}`);
    if (response.status !== 404) await ok(response);
  }

  useStore.setState((s) => {
    if (s.account?.email !== email) return s;
    // Applied as changes, so a bookmark made while syncing is not lost.
    const have = new Set(s.bookmarks.map(keyOf));
    const gone = new Set(plan.removeLocal);
    const added = plan.addLocal.filter((k) => !have.has(k)).map(refOf);
    const next = { synced: { email, keys: plan.merged } };
    // The list is replaced only when it changes, because a change starts another sync.
    return gone.size || added.length
      ? {
          ...next,
          bookmarks: [...s.bookmarks.filter((b) => !gone.has(keyOf(b))), ...added],
        }
      : next;
  });
}

async function syncPosition(email: string): Promise<void> {
  const { position, positionAt } = useStore.getState();
  // A position saved before timestamps existed is sent as the oldest possible one.
  const sentAt = positionAt ?? 1;
  const response = await ok(
    position
      ? await authed('PUT', '/reader/position', {
          ...position,
          updatedAt: sentAt,
        })
      : await authed('GET', '/reader/position'),
  );
  const { position: remote } = (await response.json()) as {
    position: RemotePosition | null;
  };
  if (!remote || (position && remote.updatedAt <= sentAt)) return;
  useStore.setState((s) =>
    // Reading that happened while syncing is newer than the answer.
    s.account?.email === email && s.positionAt === positionAt
      ? {
          position: { surah: remote.surahNumber, ayah: remote.ayahNumber },
          positionAt: remote.updatedAt,
        }
      : s,
  );
}

/** Reflections are the account's notes: one per id, tied to an ayah. */
async function syncReflections(email: string): Promise<void> {
  // Reflections synced with another account are new to this one.
  if (useStore.getState().reflectionsBase !== email) {
    useStore.setState((s) =>
      s.account?.email === email
        ? {
            reflections: s.reflections.map((r) => ({
              ...r,
              dirty: true,
              remoteAt: null,
            })),
            reflectionTombstones: [],
            reflectionsBase: email,
          }
        : s,
    );
  }
  const remote: RemoteNote[] = [];
  for (let offset = 0; ; offset += 100) {
    const response = await ok(await authed('GET', `/reader/notes?limit=100&offset=${offset}`));
    const { items } = (await response.json()) as { items: RemoteNote[] };
    remote.push(...items);
    if (items.length < 100) break;
  }
  const { reflections, reflectionTombstones, account } = useStore.getState();
  if (account?.email !== email) return;
  const plan = planReflections(reflections, remote, reflectionTombstones);

  // What the server now holds for each reflection sent, by local id (an id taken elsewhere gets a new one).
  const sent = new Map<string, { item: RemoteNote; text: string; updatedAt: number; newId?: string }>();
  const post = async (r: Reflection, id = r.id): Promise<RemoteNote> => {
    const response = await authed('POST', '/reader/notes', {
      id,
      surah: r.surah,
      ayah: r.ayah,
      note: r.text,
    });
    if (response.status === 409) return post(r, randomUUID());
    const { item } = (await (await ok(response)).json()) as {
      item: RemoteNote;
    };
    // The id was already there with older text, from a sync that stopped half way.
    if (item.note !== r.text) return put(r, item.id);
    return item;
  };
  const put = async (r: Reflection, id = r.id): Promise<RemoteNote> => {
    const response = await authed('PUT', `/reader/notes/${id}`, {
      note: r.text,
    });
    if (response.status === 404) return post(r, id);
    const { item } = (await (await ok(response)).json()) as {
      item: RemoteNote;
    };
    return item;
  };
  for (const r of plan.upload) {
    const item = await post(r);
    sent.set(r.id, {
      item,
      text: r.text,
      updatedAt: r.updatedAt,
      newId: item.id === r.id ? undefined : item.id,
    });
  }
  for (const r of plan.update)
    sent.set(r.id, {
      item: await put(r),
      text: r.text,
      updatedAt: r.updatedAt,
    });
  for (const id of plan.deleteRemote) {
    const response = await authed('DELETE', `/reader/notes/${id}`);
    if (response.status !== 404) await ok(response);
  }

  useStore.setState((s) => {
    if (s.account?.email !== email) return s;
    // The list is replaced only when something changed, because a change starts another sync.
    if (!sent.size && !plan.removeLocal.length && !plan.pull.length && !plan.deleteRemote.length)
      return s.reflectionsBase === email ? s : { reflectionsBase: email };
    const removed = new Set(plan.removeLocal);
    const pulled = new Map(plan.pull.map((r) => [r.id, r]));
    const next: Reflection[] = [];
    const seen = new Set<string>();
    for (const r of s.reflections) {
      seen.add(r.id);
      // Applied as changes: a reflection edited while syncing stays dirty for the next sync.
      const changed = !reflections.some((before) => before.id === r.id && before.updatedAt === r.updatedAt);
      const done = sent.get(r.id);
      if (done) {
        const settled = !changed && done.text === r.text;
        next.push({
          ...r,
          id: done.newId ?? r.id,
          remoteAt: done.item.updatedAt,
          dirty: settled ? false : true,
        });
      } else if (removed.has(r.id)) {
        if (changed) next.push(r);
      } else if (pulled.has(r.id) && !changed) {
        const item = pulled.get(r.id)!;
        next.push({
          ...r,
          surah: item.surahNumber,
          ayah: item.ayahNumber,
          text: item.note,
          updatedAt: item.updatedAt,
          dirty: false,
          remoteAt: item.updatedAt,
        });
      } else {
        next.push(r);
      }
    }
    for (const item of plan.pull) {
      if (seen.has(item.id) || s.reflectionTombstones.includes(item.id)) continue;
      next.push({
        id: item.id,
        surah: item.surahNumber,
        ayah: item.ayahNumber,
        text: item.note,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        dirty: false,
        remoteAt: item.updatedAt,
      });
    }
    next.sort((a, b) => b.updatedAt - a.updatedAt);
    return {
      reflections: next,
      reflectionTombstones: s.reflectionTombstones.filter((id) => !reflectionTombstones.includes(id)),
      reflectionsBase: email,
    };
  });
}

type StoreState = ReturnType<typeof useStore.getState>;

function progressOf(s: StoreState): Progress {
  return {
    hifz: s.hifz,
    plans: s.plans,
    dailyActivity: s.dailyActivity,
    readAyahs: s.readAyahs,
    fasts: s.fasts,
    milestonesAt: s.milestonesAt,
    habits: s.habits,
    habitLog: s.habitLog,
    goals: {
      goal: s.goal,
      dailyTarget: s.dailyTarget,
      listeningTarget: s.listeningTarget,
      streaksEnabled: s.streaksEnabled,
      qadaCarried: s.qadaCarried,
    },
  };
}

const progressChanged = (s: StoreState, b: StoreState) =>
  s.hifz !== b.hifz ||
  s.plans !== b.plans ||
  s.dailyActivity !== b.dailyActivity ||
  s.readAyahs !== b.readAyahs ||
  s.fasts !== b.fasts ||
  s.milestonesAt !== b.milestonesAt ||
  s.habits !== b.habits ||
  s.habitLog !== b.habitLog ||
  s.goal !== b.goal ||
  s.dailyTarget !== b.dailyTarget ||
  s.listeningTarget !== b.listeningTarget ||
  s.streaksEnabled !== b.streaksEnabled ||
  s.qadaCarried !== b.qadaCarried;

/** The progress both this device and the account last agreed on, and the newest version seen. */
const useProgressBase = create<{ email: string | null; cursor: number; entries: Record<RecordId, BaseEntry> }>()(
  persist(() => ({ email: null as string | null, cursor: 0, entries: {} as Record<RecordId, BaseEntry> }), {
    name: 'noor-progress-sync',
    storage: createJSONStorage(() => Storage),
  }),
);

/** Hifz, khatam plans, daily activity, ayahs read, fasts, milestones, habits and goals. See progress-sync.ts. */
async function syncProgress(email: string): Promise<void> {
  // The saved base is read from storage after launch; syncing before that would resend everything.
  if (!useProgressBase.persist.hasHydrated()) {
    await new Promise<void>((resolve) => {
      const done = useProgressBase.persist.onFinishHydration(() => {
        done();
        resolve();
      });
    });
  }
  // Progress agreed with another account is new to this one.
  if (useProgressBase.getState().email !== email) useProgressBase.setState({ email, cursor: 0, entries: {} });

  const remote = new Map<RecordId, BaseEntry>();
  let cursor = useProgressBase.getState().cursor;
  for (;;) {
    const response = await ok(await authed('GET', `/progress?since=${cursor}&limit=1000`));
    const page = (await response.json()) as { records: ProgressRecord[]; cursor: number; more: boolean };
    for (const record of page.records) remote.set(...recordOf(record));
    cursor = page.cursor;
    if (!page.more) break;
  }

  // Conflicts from a push are merged and sent again; two rounds settle all but a device writing in a loop.
  for (let round = 0; round < 3 && (round === 0 || remote.size); round++) {
    const before = useStore.getState();
    if (before.account?.email !== email) return;
    const local = toRecords(progressOf(before));
    const plan = planProgress(local, useProgressBase.getState().entries, remote);

    useStore.setState((s) => {
      if (s.account?.email !== email) return s;
      // Applied as changes: a record edited while syncing keeps the edit and is merged next time.
      const now = toRecords(progressOf(s));
      const apply = plan.apply.filter((a) => (now.get(a.id) ?? null) === (local.get(a.id) ?? null));
      const patch = applyRecords(progressOf(s), apply);
      if (!Object.keys(patch).length) return s;
      const { goals, ...rest } = patch;
      return { ...rest, ...(goals ?? null) } as Partial<StoreState>;
    });
    useProgressBase.setState((b) => ({ entries: { ...b.entries, ...plan.settle }, ...(round === 0 ? { cursor } : null) }));

    remote.clear();
    for (const part of chunk(plan.push)) {
      const response = await ok(
        await authed('POST', '/progress', {
          changes: part.map((c) => ({ ...splitId(c.id), data: c.json === null ? null : (JSON.parse(c.json) as unknown), base: c.base })),
        }),
      );
      const { applied, conflicts } = (await response.json()) as {
        applied: { kind: ProgressRecord['kind']; key: string; version: number }[];
        conflicts: ProgressRecord[];
      };
      const sent = new Map(part.map((c) => [c.id, c.json]));
      const settled: Record<RecordId, BaseEntry> = {};
      for (const a of applied) {
        const id = `${a.kind}/${a.key}`;
        settled[id] = { json: sent.get(id) ?? null, version: a.version };
      }
      useProgressBase.setState((b) => ({ entries: { ...b.entries, ...settled } }));
      for (const record of conflicts) remote.set(...recordOf(record));
    }
  }
}

/** What the last attempt ran into, shown on the account screen. */
export const useSyncStatus = create<{
  running: boolean;
  failure: AccountFailure | null;
}>(() => ({
  running: false,
  failure: null,
}));

let syncing: Promise<void> | null = null;

export function sync(): Promise<void> {
  const email = useStore.getState().account?.email;
  if (!email) return Promise.resolve();
  syncing ??= (async () => {
    useSyncStatus.setState({ running: true, failure: null });
    try {
      await syncBookmarks(email);
      await syncPosition(email);
      await syncReflections(email);
      await syncProgress(email);
      useStore.setState((s) => (s.account?.email === email ? { lastSync: Date.now() } : s));
    } catch (error) {
      if (useStore.getState().account?.email === email) {
        useSyncStatus.setState({
          failure: error instanceof AccountError ? error.reason : 'failed',
        });
      }
      throw error;
    } finally {
      useSyncStatus.setState({ running: false });
      syncing = null;
    }
  })();
  return syncing;
}

/** Syncs when the app opens or comes back, and shortly after a change. Returns the cleanup. */
export function watchSync(): () => void {
  // A change made while a sync is running is picked up by one more afterwards.
  const run = () => void (syncing ? syncing.then(sync) : sync()).catch(() => {});
  let timer: ReturnType<typeof setTimeout> | undefined;
  run();
  const app = AppState.addEventListener('change', (state) => {
    if (state === 'active') run();
  });
  let progressTimer: ReturnType<typeof setTimeout> | undefined;
  const unsubscribe = useStore.subscribe((s, before) => {
    if (
      s.bookmarks !== before.bookmarks ||
      s.position !== before.position ||
      s.reflections !== before.reflections ||
      s.reflectionTombstones !== before.reflectionTombstones
    ) {
      clearTimeout(timer);
      timer = setTimeout(run, 5000);
      return;
    }
    // Progress changes with every ayah read, so it waits for a quiet minute (or the next open).
    if (progressChanged(s, before)) {
      clearTimeout(progressTimer);
      progressTimer = setTimeout(run, 60_000);
    }
  });
  return () => {
    clearTimeout(timer);
    clearTimeout(progressTimer);
    app.remove();
    unsubscribe();
  };
}
