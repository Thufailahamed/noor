/** Keeps the open session in step with the app: its quiet end notification, its vibration, and time that passed away. */
import * as Notifications from 'expo-notifications';
import { AppState, Platform, Vibration } from 'react-native';
import { strings } from '../i18n';
import { useStore } from '../store';
import { waveEnabled } from './flags';
import { watchPresence } from './presence';
import { endsAt } from './session';
import { useWave } from './store';
import type { WaveSession } from './types';

/** The "keep-" prefix makes src/reminders.ts leave it alone when it replaces the reminders. */
export const SESSION_NOTIFICATION = 'keep-wave-session';

const CHANNEL = 'wave-session';

export function pulse() {
  if (useWave.getState().haptics) Vibration.vibrate(12);
}

let queue: Promise<unknown> = Promise.resolve();

/** One silent notification when a timed session ends. Never asks for permission by itself. */
function syncEndNotification(session: WaveSession | null, wanted: boolean) {
  queue = queue
    .then(async () => {
      await Notifications.cancelScheduledNotificationAsync(SESSION_NOTIFICATION);
      const at = session && wanted ? endsAt(session) : null;
      if (at === null || at <= Date.now() + 1000) return;
      const permission = await Notifications.getPermissionsAsync();
      if (!permission.granted) return;
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'NOOR Wave', importance: Notifications.AndroidImportance.DEFAULT, sound: null, vibrationPattern: [0] });
      }
      const text = strings[useStore.getState().language];
      await Notifications.scheduleNotificationAsync({
        identifier: SESSION_NOTIFICATION,
        content: { title: text.waveNotifEnd, body: text.waveNotifEndBody, data: { url: '/wave/session' }, sound: false, interruptionLevel: 'passive' },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: CHANNEL },
      });
    })
    .catch(() => undefined);
}

/** Started once by the root layout. Does nothing when Wave is off. */
export function watchWave(): () => void {
  if (!waveEnabled()) return () => undefined;
  const settle = () => useWave.getState().settle();
  const ready = () => {
    settle();
    const { session, notifications } = useWave.getState();
    syncEndNotification(session, notifications.sessionEnd);
  };
  const unsubscribe = useWave.subscribe((s, before) => {
    if (s.session === before.session && s.notifications.sessionEnd === before.notifications.sessionEnd) return;
    syncEndNotification(s.session, s.notifications.sessionEnd);
    const started = s.session && s.session.id !== before.session?.id && s.session.endedAt === null && useWave.persist.hasHydrated();
    const timeUp = s.session?.endedBy === 'time' && before.session?.id === s.session.id && before.session.endedAt === null;
    // Only for something happening now, not for a session that ended while the app was closed.
    if (started || (timeUp && Date.now() - s.session!.endedAt! < 5000)) pulse();
  });
  const hydrated = useWave.persist.hasHydrated();
  const stopHydration = useWave.persist.onFinishHydration(ready);
  if (hydrated) ready();
  const app = AppState.addEventListener('change', (state) => state === 'active' && settle());
  const stopPresence = watchPresence();
  return () => {
    stopPresence();
    unsubscribe();
    stopHydration();
    app.remove();
  };
}
