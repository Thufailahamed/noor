import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Sparkles } from 'lucide-react-native';
import { RAMADAN_MEAL_PLAN } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { RamadanIllustration } from '@/components/illustrations/Illustrations';

export default function RamadanMealPlannerScreen() {
  const router = useRouter();
  const { colors, spacing, radii } = useTheme();
  return (
    <AppScreen>
      <AppHeader back title="Ramadan meal planner" subtitle="7-day Suhoor & Iftar framework · Sample" />
      <AppCard variant="ramadan" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
        <RamadanIllustration height={124} />
        <View style={{ paddingTop: spacing[4] }}>
          <View style={{ flexDirection: 'row', gap: 6, marginBottom: spacing[2] }}>
            <Badge label="Demonstration framework" tone="premium" />
            <Badge label="Preview" tone="premium" />
          </View>
          <AppText variant="cardTitle" color="#F7F4EA">
            Balanced suhoor and iftar structure
          </AppText>
          <AppText variant="supporting" color="#B9CEC4" style={{ marginTop: 4, marginBottom: spacing[4] }}>
            A simple seven-day framework built around familiar halal meals. Personalised portions, automatic grocery lists and target-aware planning are planned for a future update. This is not a personalised nutrition prescription.
          </AppText>
          <AppButton
            label="Ask Maryam to plan meals"
            icon={Sparkles}
            variant="gold"
            size="sm"
            onPress={() => router.push('/coach?prompt=Help%20me%20plan%20my%20meals' as never)}
          />
        </View>
      </AppCard>

      <View style={{ gap: spacing[3], marginBottom: spacing[5] }}>
        {RAMADAN_MEAL_PLAN.map((day) => (
          <AppCard key={day.day} variant="default" padding={spacing[4]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[3] }}>
              <AppText variant="cardTitle" style={{ fontSize: 16 }}>
                Day {day.day}
              </AppText>
              <Badge label="Sample" tone="demo" />
            </View>
            <View style={{ flexDirection: 'row', gap: spacing[3] }}>
              <View style={{ flex: 1, padding: spacing[3], borderRadius: radii.md, backgroundColor: colors.surfaceSecondary }}>
                <AppText variant="caption" weight="semibold" tone="secondary" style={{ marginBottom: 4 }}>
                  Suhoor
                </AppText>
                <AppText variant="caption" tone="secondary">
                  {day.suhoor.join(' · ')}
                </AppText>
              </View>
              <View style={{ flex: 1, padding: spacing[3], borderRadius: radii.md, backgroundColor: colors.surfaceSecondary }}>
                <AppText variant="caption" weight="semibold" tone="secondary" style={{ marginBottom: 4 }}>
                  Iftar
                </AppText>
                <AppText variant="caption" tone="secondary">
                  {day.iftar.join(' · ')}
                </AppText>
              </View>
            </View>
          </AppCard>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: spacing[3], marginBottom: spacing[6] }}>
        <AppButton label="Log Suhoor" variant="secondary" onPress={() => router.push('/ramadan/suhoor')} style={{ flex: 1 }} />
        <AppButton label="Log Iftar" onPress={() => router.push('/ramadan/iftar')} style={{ flex: 1 }} />
      </View>
    </AppScreen>
  );
}
