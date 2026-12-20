import React, { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { BellRing, Settings, ShieldCheck } from 'lucide-react-native';
import type { NotificationPermissionStatus } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { syncPreferencesSection } from '@/services/syncService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { ToggleSwitch } from '@/components/forms/ToggleSwitch';

const ROWS = [
  { key: 'workoutReminders', label: 'Workout reminders', description: 'Gentle nudges for planned sessions.' },
  { key: 'mealReminders', label: 'Meal reminders', description: 'Prompts to log meals, Suhoor and Iftar.' },
  { key: 'hydrationReminders', label: 'Hydration reminders', description: 'A few water check-ins through the day.' },
  { key: 'prayerReminders', label: 'Prayer reminders', description: 'Optional sample prayer-time alerts.' },
  { key: 'ramadanReminders', label: 'Ramadan reminders', description: 'Suhoor and iftar countdown reminders.' },
  { key: 'weeklyReport', label: 'Weekly summary', description: 'A private weekly progress recap.' },
] as const;

export default function NotificationSettingsScreen() {
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const preferences = useAppStore((state) => state.preferences);
  const updatePreferences = useAppStore((state) => state.updatePreferences);
  const updateOnboardingData = useAppStore((state) => state.updateOnboardingData);
  const [requesting, setRequesting] = useState(false);
  const [permissionStatus, setPermissionStatus] = useState<NotificationPermissionStatus>(
    Platform.OS === 'web' ? 'unavailable' : 'undetermined',
  );

  useEffect(() => {
    if (Platform.OS === 'web') {
      setPermissionStatus('unavailable');
      return;
    }
    Notifications.getPermissionsAsync()
      .then((permission) => {
        const status: NotificationPermissionStatus = permission.granted
          ? 'granted'
          : permission.canAskAgain === false
            ? 'previously_denied'
            : permission.status === 'denied'
              ? 'denied'
              : 'undetermined';
        setPermissionStatus(status);
      })
      .catch(() => setPermissionStatus('unavailable'));
  }, []);

  const syncNotificationPrefs = async (
    categories: typeof preferences.notificationPrefs,
    enabled = preferences.notificationsEnabled,
    status = permissionStatus,
  ) => {
    updateOnboardingData({ notificationPrefs: categories });
    await syncPreferencesSection('notifications', {
      categories,
      permissionStatus: status,
      enabled,
    });
  };

  const toggleMaster = async (value: boolean) => {
    if (!value) {
      updatePreferences({ notificationsEnabled: false });
      await syncPreferencesSection('global', { notificationsEnabled: false });
      await syncNotificationPrefs(preferences.notificationPrefs, false);
      return;
    }
    setRequesting(true);
    try {
      let status = permissionStatus;
      if (Platform.OS !== 'web') {
        const permission = await Notifications.getPermissionsAsync();
        if (!permission.granted && permission.canAskAgain !== false) {
          const requested = await Notifications.requestPermissionsAsync();
          status = requested.granted
            ? 'granted'
            : requested.canAskAgain === false
              ? 'previously_denied'
              : 'denied';
        } else if (permission.granted) {
          status = 'granted';
        } else if (permission.canAskAgain === false) {
          status = 'previously_denied';
        }
        setPermissionStatus(status);
        if (status !== 'granted') {
          const askedAt = new Date().toISOString();
          updateOnboardingData({
            notificationPermissionStatus: status,
            notificationPermissionAskedAt: askedAt,
          });
          await syncNotificationPrefs(preferences.notificationPrefs, false, status);
          toast.showToast(
            status === 'previously_denied'
              ? 'Notifications are blocked in device settings. You can enable them there anytime.'
              : 'Notification permission was not granted. Categories are still saved.',
            { variant: 'info', durationMs: 3800 },
          );
          setRequesting(false);
          return;
        }
      }
      updatePreferences({ notificationsEnabled: true });
      await syncPreferencesSection('global', { notificationsEnabled: true });
      await syncNotificationPrefs(preferences.notificationPrefs, true, status);
      haptics.success();
      toast.showToast('Notification preferences saved. Scheduling arrives in a future update.', { variant: 'success' });
    } catch {
      toast.showToast('Could not request notification permission on this device.', { variant: 'info' });
    } finally {
      setRequesting(false);
    }
  };

  const statusLabel =
    permissionStatus === 'granted'
      ? 'Allowed on this device'
      : permissionStatus === 'denied'
        ? 'Denied — you can ask again when enabling'
        : permissionStatus === 'previously_denied'
          ? 'Blocked in device settings'
          : permissionStatus === 'unavailable'
            ? 'Unavailable on this device'
            : 'Not requested yet';

  return (
    <AppScreen scroll>
      <AppHeader back title="Notifications" subtitle="Your reminders, your control" />

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <ToggleSwitch
          label="Enable notifications"
          description="OS permission is requested only when you switch this on. Denying never blocks the app."
          value={preferences.notificationsEnabled}
          onValueChange={(value) => void toggleMaster(value)}
          disabled={requesting}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing[2] }}>
          <AppText variant="caption" tone="secondary">
            Device permission: {statusLabel}
          </AppText>
          {permissionStatus === 'previously_denied' ? (
            <AppButton
              label="Open settings"
              icon={Settings}
              size="sm"
              variant="ghost"
              onPress={() => void Linking.openSettings()}
            />
          ) : null}
        </View>
      </AppCard>

      <AppText variant="cardTitle" style={{ marginBottom: spacing[2] }}>
        Reminder types
      </AppText>
      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        {ROWS.map((row) => (
          <ToggleSwitch
            key={row.key}
            label={row.label}
            description={row.description}
            value={preferences.notificationPrefs[row.key]}
            onValueChange={(value) => {
              const next = { ...preferences.notificationPrefs, [row.key]: value };
              updatePreferences({ notificationPrefs: next });
              void syncNotificationPrefs(next);
            }}
          />
        ))}
      </AppCard>

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] }}>
          <ShieldCheck size={18} color={colors.primaryDark} />
          <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
            Reminder preferences are stored separately from the operating-system permission. Remote push delivery and scheduled local reminders are not connected yet; we never request permission at launch.
          </AppText>
        </View>
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[6] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
          <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <BellRing size={18} color={colors.primaryDark} />
          </View>
          <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
            You can revisit these switches any time. Turning notifications off does not delete your local data.
          </AppText>
        </View>
      </AppCard>
    </AppScreen>
  );
}
