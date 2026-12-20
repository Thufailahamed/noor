import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Bell,
  Droplets,
  Dumbbell,
  Moon,
  Settings,
  Utensils,
  type LucideIcon,
} from 'lucide-react-native';
import { formatDateMedium, type NotificationItem } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { useMarkNotificationsRead, useNotifications } from '@/hooks/queries';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';
import { EmptyState, LoadingSpinner } from '@/components/feedback';

const CATEGORY_ICONS: Record<NotificationItem['category'], LucideIcon> = {
  workout: Dumbbell,
  nutrition: Utensils,
  hydration: Droplets,
  prayer: Moon,
  ramadan: Moon,
  system: Bell,
};

const CATEGORY_ROUTES: Record<NotificationItem['category'], string> = {
  workout: '/fitness',
  nutrition: '/nutrition',
  hydration: '/nutrition',
  prayer: '/prayer',
  ramadan: '/ramadan',
  system: '/progress',
};

export default function NotificationsScreen() {
  const router = useRouter();
  const { colors, spacing, radii } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const { data: notifications, isLoading } = useNotifications();
  const markRead = useMarkNotificationsRead();
  const items = notifications ?? [];
  const unread = items.filter((item) => !item.readAt).length;

  const openItem = (item: NotificationItem) => {
    if (!item.readAt) {
      markRead.mutate([item.id]);
    }
    haptics.selection();
    router.push(CATEGORY_ROUTES[item.category] as never);
  };

  return (
    <AppScreen>
      <AppHeader
        back
        title="Notifications"
        subtitle={unread > 0 ? `${unread} unread · sample reminders` : 'You’re all caught up'}
        right={
          unread > 0 ? (
            <AppButton
              label="Mark all read"
              size="sm"
              variant="ghost"
              fullWidth={false}
              onPress={() =>
                markRead.mutate(undefined, {
                  onSuccess: () => {
                    haptics.success();
                    toast.showToast('All notifications marked read', { variant: 'success' });
                  },
                })
              }
            />
          ) : undefined
        }
      />
      {isLoading ? (
        <LoadingSpinner label="Loading notifications…" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="You’re all caught up"
          body="New reminders and updates will appear here."
          actionLabel="Back to dashboard"
          onAction={() => router.replace('/home')}
        />
      ) : (
        <View style={{ gap: spacing[3] }}>
          {items.map((item) => {
            const Icon = CATEGORY_ICONS[item.category];
            const isUnread = !item.readAt;
            return (
              <PressableScale
                key={item.id}
                onPress={() => openItem(item)}
                accessibilityRole="button"
                accessibilityLabel={`${isUnread ? 'Unread: ' : ''}${item.title}. ${item.body}`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: spacing[3],
                  padding: spacing[4],
                  borderRadius: radii.card,
                  borderWidth: 1,
                  borderColor: isUnread ? colors.primary : colors.border,
                  backgroundColor: isUnread ? colors.primarySoft : colors.surface,
                }}
              >
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 14,
                    backgroundColor: isUnread ? colors.surface : colors.surfaceSecondary,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppIcon icon={Icon} size={20} color={colors.primaryDark} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <AppText variant="body" weight={isUnread ? 'bold' : 'semibold'} style={{ flexShrink: 1 }}>
                      {item.title}
                    </AppText>
                    {isUnread ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }} /> : null}
                  </View>
                  <AppText variant="supporting" tone="secondary" style={{ marginTop: 2 }}>
                    {item.body}
                  </AppText>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing[2] }}>
                    <AppText variant="caption" tone="muted">
                      {formatDateMedium(item.createdAt.slice(0, 10))}
                    </AppText>
                    <Badge label="Sample" tone="demo" />
                  </View>
                </View>
              </PressableScale>
            );
          })}
        </View>
      )}
      <AppCard variant="inset" padding={spacing[4]} style={{ marginTop: spacing[4], marginBottom: spacing[6] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
          <AppIcon icon={Settings} size={16} color={colors.textSecondary} />
          <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
            Notification preferences are saved in Settings → Notifications. OS permission is only requested when you enable notifications.
          </AppText>
        </View>
        <AppButton label="Open notification settings" variant="secondary" size="sm" onPress={() => router.push('/settings/notifications')} style={{ marginTop: spacing[3] }} />
      </AppCard>
    </AppScreen>
  );
}
