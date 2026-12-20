import * as SecureStore from 'expo-secure-store';
import { STORAGE_KEYS } from '@/constants';
import { randomIdentifier } from './deviceInfo';

export async function getStoredGuestId(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(STORAGE_KEYS.guestId);
  } catch {
    return null;
  }
}

export async function getOrCreateGuestId(): Promise<string> {
  const existing = await getStoredGuestId();
  if (existing) return existing;
  const guestId = await randomIdentifier('guest');
  await SecureStore.setItemAsync(STORAGE_KEYS.guestId, guestId, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  return guestId;
}

export async function clearGuestId(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(STORAGE_KEYS.guestId);
  } catch {
    // Nothing to clear.
  }
}
