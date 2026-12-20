import { createClient, ApiFailure } from '@noor-together/api-client';
import { hasKey, t } from '@noor-together/localization';
import type { Tokens } from '@noor-together/types';
import { QueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { widgetBridge } from '../../modules/noor-widgets';
import { clearAccountLocalDrafts } from './local-drafts';
import { useSession } from './state';

const KEY = 'noor-together.session';
const OPTIONS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export const tokenStore = {
  get: async () => {
    const raw = await SecureStore.getItemAsync(KEY, OPTIONS);
    return raw ? (JSON.parse(raw) as Tokens) : null;
  },
  set: (tokens: Tokens) => SecureStore.setItemAsync(KEY, JSON.stringify(tokens), OPTIONS),
  clear: async () => {
    // Widget credential, snapshots and queued actions go with the session (sign-out, expiry, deletion).
    widgetBridge.clearAll();
    await Promise.allSettled([SecureStore.deleteItemAsync(KEY, OPTIONS), clearAccountLocalDrafts()]);
  },
};

// Held in memory only: shared content is never written to unencrypted device storage.
export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: (n, e) => n < 2 && (!(e instanceof ApiFailure) || e.status >= 500 || e.status === 0) } },
});

export const API_BASE = process.env.EXPO_PUBLIC_API_URL || '';
export const api = createClient({
  baseUrl: process.env.EXPO_PUBLIC_API_URL || undefined,
  tokens: tokenStore,
  onSignedOut: () => {
    queryClient.clear();
    useSession.setState({ status: 'out', presence: false });
  },
});

export const errorText = (error: unknown) => {
  const code = error instanceof ApiFailure ? error.code : 'generic';
  return t(hasKey(`errors.${code}`) ? `errors.${code}` : 'errors.generic');
};
