import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { api } from './api';

/** Asks permission, then registers if this build has a push project. Returns what actually happened. */
export async function enablePush(): Promise<'registered' | 'denied' | 'unavailable'> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'NOOR Together', importance: Notifications.AndroidImportance.DEFAULT,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    });
  }
  const permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return 'denied';
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  if (!projectId) return 'unavailable';
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api.notifications.registerDevice(data, Platform.OS === 'ios' ? 'ios' : 'android');
    return 'registered';
  } catch {
    return 'unavailable';
  }
}
