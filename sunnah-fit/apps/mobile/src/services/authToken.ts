import * as SecureStore from 'expo-secure-store';
import { STORAGE_KEYS } from '@/constants';

/** Session tokens live only in OS secure storage, never in SQLite or AsyncStorage. */
export async function saveSessionToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(STORAGE_KEYS.secureToken, token, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function getSessionToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(STORAGE_KEYS.secureToken);
  } catch {
    return null;
  }
}

export async function clearSessionToken(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(STORAGE_KEYS.secureToken);
  } catch {
    // Nothing to clear.
  }
}
