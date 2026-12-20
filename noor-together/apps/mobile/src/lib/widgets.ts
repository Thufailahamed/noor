/**
 * App-side widget orchestration (Phase 9).
 *
 * The app is the only place a full session lives. It (1) issues a scoped, revocable widget
 * credential for the native extension, (2) fetches authorized snapshots and hands them to the
 * shared store, (3) replays actions the extension could not deliver, and (4) wipes everything on
 * sign-out or account change. Widgets are refreshed on a best-effort basis: the OS decides when a
 * widget actually redraws, so nothing here promises real-time updates.
 */
import type { SnapshotBundle } from '@noor-together/widgets';
import { AppState, Platform } from 'react-native';
import { useEffect } from 'react';
import { widgetBridge } from '../../modules/noor-widgets';
import { api, API_BASE } from './api';

const ACTION_FIELDS = ['kind', 'configurationId', 'ref', 'idempotencyKey', 'createdAt', 'expectedRevision', 'params'] as const;
let credentialFor: string | null = null;
let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let currentUser: string | null = null;
let currentCouple: string | null = null;

export const widgetsSupported = () => widgetBridge.supported;

async function ensureCredential(userId: string, coupleId: string | null) {
  // Credentials are bound to the couple at issue time; pairing or unlinking needs a fresh one.
  const key = `${userId}:${coupleId ?? '-'}`;
  if (credentialFor === key) return;
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  const out = await api.request<{ token: string; expiresAt: number; accountScope: string }>('POST', '/widgets/credentials', { platform });
  widgetBridge.setCredential(out.token, API_BASE, out.accountScope);
  credentialFor = key;
}

/** Sends actions the extension queued while offline. Each carries its own idempotency key. */
async function drainPending() {
  for (const raw of widgetBridge.takePendingActions()) {
    if (!raw || typeof raw !== 'object') continue;
    const body = Object.fromEntries(ACTION_FIELDS.filter((k) => k in raw).map((k) => [k, (raw as Record<string, unknown>)[k]]));
    await api.request('POST', '/widgets/actions', body).catch(() => undefined);
  }
}

async function syncOnce(userId: string, coupleId: string | null) {
  await ensureCredential(userId, coupleId);
  await drainPending();
  const bundle = await api.request<SnapshotBundle>('GET', '/widgets/snapshots');
  widgetBridge.writeSnapshots(JSON.stringify(bundle));
}

/** Refreshes the shared snapshot store now. Concurrent calls coalesce into one follow-up run. */
export function syncWidgets(userId: string | null, coupleId: string | null = currentCouple): Promise<void> {
  if (!widgetBridge.supported || !userId) return Promise.resolve();
  if (running) { again = true; return running; }
  running = syncOnce(userId, coupleId)
    .catch(() => undefined)
    .finally(() => {
      running = null;
      if (again) { again = false; void syncWidgets(userId); }
    });
  return running;
}

/** Debounced refresh for realtime hints; bursts of events become one snapshot fetch. */
export function scheduleWidgetSync(delayMs = 2500) {
  if (!widgetBridge.supported || !currentUser) return;
  clearTimeout(timer);
  timer = setTimeout(() => void syncWidgets(currentUser), delayMs);
}

/** Removes the credential, snapshots and queued actions from the device (sign-out, account switch, unlink). */
export function clearWidgets() {
  clearTimeout(timer);
  credentialFor = null;
  widgetBridge.clearAll();
}

/** Keeps widgets in step with the signed-in account while the app runs. */
export function useWidgetSync(userId: string | null, coupleId: string | null) {
  useEffect(() => {
    if (!widgetBridge.supported) return;
    if (!userId) {
      // Signed out: tokenStore.clear already wiped the device store; forget the issued credential.
      currentUser = null; currentCouple = null; credentialFor = null;
      return;
    }
    // A different account on this device never sees the previous account's widget data.
    if (currentUser && currentUser !== userId) clearWidgets();
    // Unlinked: the server already revoked the couple-bound credential; drop shared content now.
    if (currentCouple && currentCouple !== coupleId) clearWidgets();
    currentUser = userId;
    currentCouple = coupleId;
    void syncWidgets(userId, coupleId);
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') void syncWidgets(userId, coupleId); });
    return () => sub.remove();
  }, [userId, coupleId]);
}
