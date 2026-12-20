/**
 * Secure local draft helpers. Drafts are stored keyed by user/couple id in SecureStore and their keys are
 * registered so `clearAccountLocalDrafts` can remove them on sign-out, account deletion or unlinking.
 * Binary media is never stored in these drafts — only structured JSON and private media references.
 */
import * as SecureStore from 'expo-secure-store';

const REGISTRY_KEY = 'noor.local.drafts';
const OPTIONS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

async function readRegistry(): Promise<string[]> {
  try {
    const raw = await SecureStore.getItemAsync(REGISTRY_KEY, OPTIONS);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string').slice(0, 200) : [];
  } catch { return []; }
}

async function writeRegistry(keys: string[]): Promise<void> {
  try {
    if (keys.length) await SecureStore.setItemAsync(REGISTRY_KEY, JSON.stringify([...new Set(keys)].slice(-200)), OPTIONS);
    else await SecureStore.deleteItemAsync(REGISTRY_KEY, OPTIONS);
  } catch { /* registry best effort */ }
}

export async function saveSecureDraft(key: string, value: unknown): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, JSON.stringify(value), OPTIONS);
    const keys = await readRegistry();
    if (!keys.includes(key)) await writeRegistry([...keys, key]);
  } catch { /* secure store may be unavailable */ }
}

export async function readSecureDraft<T>(key: string): Promise<T | null> {
  try {
    const raw = await SecureStore.getItemAsync(key, OPTIONS);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch { return null; }
}

export async function deleteSecureDraft(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key, OPTIONS);
    const keys = await readRegistry();
    if (keys.includes(key)) await writeRegistry(keys.filter((k) => k !== key));
  } catch { /* ignore */ }
}

/** Removes every registered account-specific draft. Call on sign-out, logout-everywhere and account deletion. */
export async function clearAccountLocalDrafts(): Promise<void> {
  const keys = await readRegistry();
  for (const key of keys) {
    try { await SecureStore.deleteItemAsync(key, OPTIONS); } catch { /* continue */ }
  }
  await writeRegistry([]);
}
