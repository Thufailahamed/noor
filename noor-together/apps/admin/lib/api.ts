'use client';
import { createClient } from '@noor-together/api-client';
import type { Tokens } from '@noor-together/types';

// sessionStorage: cleared when the tab closes. A production console should move to httpOnly cookies.
const KEY = 'noor-together.admin';
export const listeners = new Set<() => void>();
export const api = createClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL,
  tokens: {
    get: async () => JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Tokens | null,
    set: async (t) => sessionStorage.setItem(KEY, JSON.stringify(t)),
    clear: async () => sessionStorage.removeItem(KEY),
  },
  onSignedOut: () => listeners.forEach((l) => l()),
});
