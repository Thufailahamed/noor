import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Moon, Sparkles } from 'lucide-react-native';
import { RAMADAN_MEAL_PLAN } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { FoodPhoto } from '@/components/ui/Photo';

export default function MealPlannerScreen() {
  const router = useRouter();
  const { colors, spacing, radii } = useTheme();
  return (
    <AppScreen>
      <AppHeader back title="Meal planner" subtitle="A 7-day halal framework · Preview" />
      <AppCard variant="feature" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <FoodPhoto foodId="food_oats_dates" width="100%" height={140} radius={18} />
        <View style={{ paddingTop: spacing[4] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing[2] }}>
            <Badge label="Preview" tone="demo" />
            <Badge label="Demonstration data" tone="demo" />
          </View>
          <AppText variant="cardTitle">A practical weekly rhythm</AppText>
          <AppText variant="supporting" tone="secondary" style={{ marginTop: 4, marginBottom: spacing[4] }}>
            Full personalised meal planning, automatic grocery lists and target-aware portions are not connected yet. For now, explore the planned structure below.
          </AppText>
          <View style={{ flexDirection: 'row', gap: spacing[2] }}>
            <AppButton
              label="Ask Maryam to plan meals"
              icon={Sparkles}
              size="sm"
              onPress={() => router.push('/coach?prompt=Help%20me%20plan%20my%20meals' as never)}
              style={{ flex: 1.4 }}
            />
            <AppButton label="Shopping list" size="sm" variant="outline" onPress={() => router.push('/nutrition/shopping-list')} style={{ flex: 1 }} />
          </View>
        </View>
      </AppCard>

      <View style={{ gap: spacing[3] }}>
        {RAMADAN_MEAL_PLAN.map((day) => (
          <AppCard key={day.day} variant="default" padding={spacing[4]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[3] }}>
              <AppText variant="cardTitle" style={{ fontSize: 16 }}>
                Day {day.day}
              </AppText>
              <Badge label="Sample day" tone="demo" />
            </View>
            <View style={{ flexDirection: 'row', gap: spacing[3] }}>
              <View style={{ flex: 1, borderRadius: radii.md, backgroundColor: colors.surfaceSecondary, padding: spacing[3] }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                  <AppIcon icon={Moon} size={13} color={colors.primaryDark} />
                  <AppText variant="caption" weight="semibold" tone="secondary">
                    Suhoor
                  </AppText>
                </View>
                <AppText variant="caption" tone="secondary">
                  {day.suhoor.join(' · ')}
                </AppText>
              </View>
              <View style={{ flex: 1, borderRadius: radii.md, backgroundColor: colors.surfaceSecondary, padding: spacing[3] }}>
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
      <AppButton
        label="Log Suhoor"
        variant="secondary"
        onPress={() => router.push('/ramadan/suhoor')}
        style={{ marginTop: spacing[4] }}
      />
      <AppButton
        label="Log Iftar"
        variant="secondary"
        onPress={() => router.push('/ramadan/iftar')}
        style={{ marginTop: spacing[2], marginBottom: spacing[6] }}
      />
    </AppScreen>
  );
}
