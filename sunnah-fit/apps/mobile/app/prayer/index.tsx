import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { MapPin, Settings2 } from 'lucide-react-native';
import { PRAYER_SAMPLE_DISCLAIMER } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useDashboard, todayISO } from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { PrayerTimeCard } from '@/components/cards/PrayerTimeCard';
import { LoadingSpinner } from '@/components/feedback';

export default function PrayerScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const today = todayISO();
  const onboarding = useAppStore((state) => state.onboarding);
  const { data: dashboard } = useDashboard(today);

  return (
    <AppScreen>
      <AppHeader back title="Prayer times" subtitle="Sample schedule · confirm locally" right={<Badge label="Sample" tone="demo" />} />
      {!dashboard?.prayerSchedule ? (
        <LoadingSpinner label="Loading sample prayer schedule…" />
      ) : (
        <>
          <View style={{ marginBottom: spacing[4] }}>
            <PrayerTimeCard schedule={dashboard.prayerSchedule} initiallyExpanded />
          </View>
          <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
            <AppText variant="cardTitle" style={{ fontSize: 16, marginBottom: spacing[3] }}>
              Current preferences
            </AppText>
            {[
              { label: 'Calculation method', value: onboarding.data.prayerCalculationMethod ?? 'Muslim World League (sample)' },
              { label: 'Location label', value: onboarding.data.prayerLocationName ?? 'Not set' },
              { label: 'Hijri date adjustment', value: `${useAppStore.getState().profile.hijriOffsetDays} day(s)` },
              { label: 'Dashboard prayer card', value: onboarding.data.prayerVisibility === false ? 'Hidden' : 'Visible' },
            ].map((row, index) => (
              <View
                key={row.label}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  gap: spacing[3],
                  paddingVertical: 10,
                  borderTopWidth: index === 0 ? 0 : 1,
                  borderTopColor: colors.border,
                }}
              >
                <AppText variant="supporting" tone="secondary">
                  {row.label}
                </AppText>
                <AppText variant="supporting" weight="semibold" style={{ flex: 1, textAlign: 'right' }}>
                  {row.value}
                </AppText>
              </View>
            ))}
            <AppButton
              label="Prayer & Islamic preferences"
              icon={Settings2}
              variant="secondary"
              size="sm"
              onPress={() => router.push('/settings/islamic')}
              style={{ marginTop: spacing[3] }}
            />
          </AppCard>
          <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[6] }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] }}>
              <AppIcon icon={MapPin} size={18} color={colors.primaryDark} />
              <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
                {PRAYER_SAMPLE_DISCLAIMER} This phase does not request location permission. Accurate calculation methods, timezones and local adjustments are prepared for a future prayer engine.
              </AppText>
            </View>
          </AppCard>
        </>
      )}
    </AppScreen>
  );
}
