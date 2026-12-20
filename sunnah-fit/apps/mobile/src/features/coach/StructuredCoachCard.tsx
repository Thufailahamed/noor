import React from 'react';
import { View } from 'react-native';
import { Check, ShoppingBasket } from 'lucide-react-native';
import {
  formatMinutes,
  formatVolume,
  type AiCard,
} from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppIcon } from '@/components/ui/AppIcon';
import { Badge } from '@/components/ui/Badge';
import { FoodPhoto, WorkoutPhoto } from '@/components/ui/Photo';
import { NutritionBreakdown } from '@/components/charts/MacroProgressBar';

export interface StructuredCoachCardProps {
  card: AiCard;
  onAction?: (card: AiCard) => void;
  onDismissAction?: (card: AiCard) => void;
}

/** Renders every structured coach response kind as a reusable rich card. */
export function StructuredCoachCard({ card, onAction, onDismissAction }: StructuredCoachCardProps) {
  const { colors, spacing, radii } = useTheme();

  if (card.kind === 'meal_recommendation') {
    const foodId = /suhoor/i.test(card.title) ? 'food_oats_dates' : /chicken|grill/i.test(card.title) ? 'food_grilled_chicken' : /salmon/i.test(card.title) ? 'food_grilled_salmon' : 'food_oats_dates';
    return (
      <View style={{ marginTop: spacing[3], padding: spacing[3], borderRadius: 16, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <FoodPhoto foodId={foodId} size={52} radius={14} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <AppText variant="cardTitle" weight="bold" style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>
                {card.title}
              </AppText>
              <Badge label="Sample" tone="lime" />
            </View>
            <AppText variant="caption" tone="secondary" numberOfLines={2} style={{ marginTop: 2 }}>
              {card.summary}
            </AppText>
          </View>
        </View>
        <View style={{ gap: spacing[2], marginTop: spacing[3] }}>
          {card.items.map((item) => (
            <View key={item.name} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing[2] }}>
              <View style={{ flex: 1 }}>
                <AppText variant="supporting" weight="semibold">
                  {item.name}
                </AppText>
                <AppText variant="caption" tone="secondary">
                  {item.portion}
                </AppText>
              </View>
              <AppText variant="caption" tone="secondary">
                {item.calories} kcal · {item.proteinG} g P
              </AppText>
            </View>
          ))}
        </View>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            marginTop: spacing[3],
            paddingTop: spacing[3],
            borderTopWidth: 1,
            borderTopColor: colors.border,
          }}
        >
          <AppText variant="label" weight="semibold">
            Total
          </AppText>
          <AppText variant="label" weight="bold">
            {card.totalCalories} kcal
          </AppText>
        </View>
        {card.actionLabel && onAction ? (
          <AppButton label={card.actionLabel} size="sm" onPress={() => onAction(card)} style={{ marginTop: spacing[3] }} />
        ) : null}
      </View>
    );
  }

  if (card.kind === 'workout_recommendation') {
    return (
      <View style={{ marginTop: spacing[3], padding: spacing[3], borderRadius: 16, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <WorkoutPhoto photoKey="workoutUpper" width={72} height={56} radius={14} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <AppText variant="cardTitle" weight="bold" style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>
                {card.title}
              </AppText>
              <Badge label="Sample plan" tone="lime" />
            </View>
            <AppText variant="caption" tone="secondary" numberOfLines={2} style={{ marginTop: 2 }}>
              {card.summary}
            </AppText>
          </View>
        </View>
        <View style={{ gap: 8, marginTop: spacing[3] }}>
          {card.exercises.map((exercise) => (
            <View key={exercise.name} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing[2] }}>
              <AppText variant="supporting" weight="medium" style={{ flex: 1 }}>
                {exercise.name}
              </AppText>
              <AppText variant="supporting" tone="secondary">
                {exercise.prescription}
              </AppText>
            </View>
          ))}
        </View>
        {card.actionLabel && onAction ? (
          <AppButton label={card.actionLabel} size="sm" variant="secondary" onPress={() => onAction(card)} style={{ marginTop: spacing[3] }} />
        ) : null}
      </View>
    );
  }

  if (card.kind === 'nutrition_summary') {
    return (
      <View style={{ marginTop: spacing[3], padding: spacing[3], borderRadius: 16, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border }}>
        <AppText variant="cardTitle">{card.title}</AppText>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: spacing[2], marginBottom: spacing[3] }}>
          <AppText variant="section">{card.caloriesConsumed}</AppText>
          <AppText variant="supporting" tone="secondary">
            / {card.calorieTarget} kcal
          </AppText>
        </View>
        <NutritionBreakdown
          totals={{ calories: card.caloriesConsumed, proteinG: card.proteinG, carbsG: card.carbsG, fatG: card.fatG }}
          targets={{ proteinTargetG: card.proteinTargetG, carbTargetG: card.carbsTargetG, fatTargetG: card.fatTargetG }}
        />
        <AppText variant="caption" tone="muted" style={{ marginTop: spacing[3] }}>
          {card.note}
        </AppText>
      </View>
    );
  }

  if (card.kind === 'weekly_report') {
    const metrics = [
      { label: 'Workouts', value: `${card.workoutsCompleted} / ${card.workoutsTarget}` },
      { label: 'Hydration avg', value: formatVolume(card.hydrationAverageMl, 'metric') },
      { label: 'Consistency', value: `${card.nutritionConsistencyPercent}%` },
      { label: 'Weight trend', value: `${card.weightChangeKg > 0 ? '+' : ''}${card.weightChangeKg} kg` },
    ];
    return (
      <View style={{ marginTop: spacing[3], padding: spacing[3], borderRadius: 16, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border }}>
        <AppText variant="cardTitle">{card.title}</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[3] }}>
          {metrics.map((metric) => (
            <View
              key={metric.label}
              style={{
                width: '48%',
                flexGrow: 1,
                padding: spacing[3],
                borderRadius: radii.lg,
                backgroundColor: colors.surfaceSecondary,
              }}
            >
              <AppText variant="cardTitle" weight="bold">
                {metric.value}
              </AppText>
              <AppText variant="caption" tone="secondary">
                {metric.label}
              </AppText>
            </View>
          ))}
        </View>
        <View style={{ gap: 6, marginTop: spacing[3] }}>
          {card.highlights.map((highlight) => (
            <View key={highlight} style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
              <AppIcon icon={Check} size={14} color={colors.primaryDark} />
              <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
                {highlight}
              </AppText>
            </View>
          ))}
        </View>
      </View>
    );
  }

  if (card.kind === 'suggested_schedule') {
    return (
      <View style={{ marginTop: spacing[3], padding: spacing[3], borderRadius: 16, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border }}>
        <AppText variant="cardTitle">{card.title}</AppText>
        <View style={{ gap: spacing[2], marginTop: spacing[3] }}>
          {card.days.map((day) => (
            <View
              key={day.day}
              style={{
                padding: spacing[3],
                borderRadius: radii.md,
                backgroundColor: colors.surfaceSecondary,
              }}
            >
              <AppText variant="label" weight="semibold">
                {day.day}
              </AppText>
              <AppText variant="caption" tone="secondary" style={{ marginTop: 2 }}>
                {day.focus}
              </AppText>
            </View>
          ))}
        </View>
        <AppText variant="caption" tone="muted" style={{ marginTop: spacing[3] }}>
          Demonstration framework only — not a personalised nutrition prescription.
        </AppText>
      </View>
    );
  }

  if (card.kind === 'shopping_list') {
    return (
      <View style={{ marginTop: spacing[3], padding: spacing[3], borderRadius: 16, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
          <AppIcon icon={ShoppingBasket} size={18} color={colors.primaryDark} />
          <AppText variant="cardTitle">{card.title}</AppText>
        </View>
        <View style={{ gap: spacing[3], marginTop: spacing[3] }}>
          {card.sections.map((section) => (
            <View key={section.heading}>
              <AppText variant="label" weight="semibold" tone="secondary">
                {section.heading}
              </AppText>
              <AppText variant="supporting" style={{ marginTop: 2 }}>
                {section.items.join(' · ')}
              </AppText>
            </View>
          ))}
        </View>
      </View>
    );
  }

  // confirmation_request
  return (
    <View style={{ marginTop: spacing[3], padding: spacing[3], borderRadius: 16, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border }}>
      <AppText variant="cardTitle">{card.title}</AppText>
      <AppText variant="supporting" tone="secondary" style={{ marginTop: spacing[2] }}>
        {card.message}
      </AppText>
      <View style={{ flexDirection: 'row', gap: spacing[2], marginTop: spacing[4] }}>
        <AppButton label={card.dismissLabel} variant="secondary" size="sm" onPress={() => onDismissAction?.(card)} style={{ flex: 1 }} />
        <AppButton label={card.confirmLabel} size="sm" onPress={() => onAction?.(card)} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

export { formatMinutes };
