import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowDown, ArrowUp, RotateCcw } from 'lucide-react-native';
import { dashboardCardMeta } from '@sunnahfit/design-tokens';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useHaptics } from '@/hooks/useHaptics';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { AppButton, IconButton } from '@/components/ui/AppButton';
import { ToggleSwitch } from '@/components/forms/ToggleSwitch';

/** Dashboard customization: hide cards and reorder them. Changes persist immediately. */
export default function DashboardCustomizeScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const layout = useAppStore((state) => state.preferences.dashboardLayout);
  const toggleDashboardCard = useAppStore((state) => state.toggleDashboardCard);
  const moveDashboardCard = useAppStore((state) => state.moveDashboardCard);
  const resetDashboardLayout = useAppStore((state) => state.resetDashboardLayout);
  const haptics = useHaptics();

  return (
    <AppScreen
      footer={<AppButton label="Done" onPress={() => router.back()} size="lg" />}
    >
      <AppHeader
        back
        title="Customize dashboard"
        subtitle="Hide cards or change their order. Your layout is saved on this device."
      />
      <View style={{ gap: spacing[3] }}>
        {layout.map((card, index) => {
          const meta = dashboardCardMeta[card.id];
          return (
            <AppCard key={card.id} variant="default" padding={spacing[4]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
                <View style={{ flex: 1 }}>
                  <AppText variant="cardTitle" style={{ fontSize: 16 }} tone={card.visible ? 'primary' : 'muted'}>
                    {meta.title}
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    {meta.description}
                  </AppText>
                </View>
                <IconButton
                  icon={ArrowUp}
                  accessibilityLabel={`Move ${meta.title} up`}
                  variant="ghost"
                  size={36}
                  iconSize={17}
                  disabled={index === 0}
                  onPress={() => {
                    haptics.selection();
                    moveDashboardCard(card.id, 'up');
                  }}
                />
                <IconButton
                  icon={ArrowDown}
                  accessibilityLabel={`Move ${meta.title} down`}
                  variant="ghost"
                  size={36}
                  iconSize={17}
                  disabled={index === layout.length - 1}
                  onPress={() => {
                    haptics.selection();
                    moveDashboardCard(card.id, 'down');
                  }}
                />
              </View>
              <View style={{ height: 1, backgroundColor: colors.border, marginVertical: spacing[3] }} />
              <ToggleSwitch
                label={card.visible ? 'Visible on dashboard' : 'Hidden'}
                value={card.visible}
                onValueChange={() => {
                  haptics.selection();
                  toggleDashboardCard(card.id);
                }}
              />
            </AppCard>
          );
        })}
      </View>
      <AppButton
        label="Reset to default layout"
        icon={RotateCcw}
        variant="secondary"
        onPress={() => {
          haptics.light();
          resetDashboardLayout();
        }}
        style={{ marginTop: spacing[4] }}
      />
      <AppText variant="caption" tone="muted" style={{ marginTop: spacing[3], marginBottom: spacing[6] }}>
        Tip: keep Nutrition, Prayer and Today’s workout near the top for a focused daily routine.
      </AppText>
    </AppScreen>
  );
}
