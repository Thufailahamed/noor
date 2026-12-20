import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { STORAGE_KEYS } from '@/constants';
import type { DeviceInfoInput } from '@sunnahfit/api-client';

function randomIdentifier(prefix: string): string {
  try {
    return `${prefix}_${Crypto.randomUUID()}`;
  } catch {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  }
}

export async function getDeviceInfo(): Promise<DeviceInfoInput> {
  let deviceIdentifier: string | undefined;
  try {
    const existing = await SecureStore.getItemAsync(STORAGE_KEYS.deviceId);
    if (existing) {
      deviceIdentifier = existing;
    } else {
      const created = await randomIdentifier('device');
      await SecureStore.setItemAsync(STORAGE_KEYS.deviceId, created, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
      deviceIdentifier = created;
    }
  } catch {
    deviceIdentifier = undefined;
  }
  const platform: DeviceInfoInput['platform'] =
    Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : Platform.OS === 'web' ? 'web' : 'unknown';
  const isTablet = Platform.OS === 'ios' && Boolean((Platform as { isPad?: boolean }).isPad);
  return {
    deviceIdentifier,
    deviceName: Platform.OS === 'ios' ? (isTablet ? 'iPad' : 'iPhone') : Platform.OS === 'android' ? 'Android device' : 'Web browser',
    deviceType: platform === 'web' ? 'desktop' : isTablet ? 'tablet' : 'mobile',
    platform,
  };
}

export async function createClientNonce(): Promise<string> {
  return randomIdentifier('nonce').replace(/^nonce_/, '');
}

export { randomIdentifier };
