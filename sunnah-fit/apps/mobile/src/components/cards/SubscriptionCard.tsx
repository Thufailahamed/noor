import React from 'react';
import { View } from 'react-native';
import { Check } from 'lucide-react-native';
import { formatCurrency, type SubscriptionPlan } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { Badge } from '@/components/ui/Badge';
import { PressableScale } from '@/components/ui/PressableScale';

export interface SubscriptionCardProps {
  plan: SubscriptionPlan;
  selected: boolean;
  onPress: () => void;
  locale?: string;
  savingsLabel?: string;
}

/** Selectable plan row with radio indicator, price and truthful savings pill. */
export function SubscriptionCard({ plan, selected, onPress, locale = 'en-US', savingsLabel }: SubscriptionCardProps) {
  const { colors, spacing, radii } = useTheme();
  const isFree = plan.id === 'free';
  const price = isFree ? 'Free' : formatCurrency(plan.priceCents, plan.currency, locale);
  const interval = plan.interval === 'month' ? '/ month' : plan.interval === 'year' ? '/ year' : plan.interval === 'one_time' ? 'one-time' : '';

  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${plan.name}, ${price} ${interval}`}
      style={{
        borderRadius: 18,
        borderWidth: selected ? 1.5 : 1,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primarySoft : colors.surface,
        padding: spacing[4],
        gap: spacing[2],
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            borderWidth: selected ? 0 : 1.5,
            borderColor: colors.borderStrong,
            backgroundColor: selected ? colors.primary : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {selected ? <AppIcon icon={Check} size={14} color={colors.onPrimary} strokeWidth={2.8} /> : null}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <AppText variant="cardTitle" weight="bold" style={{ fontSize: 16, lineHeight: 21 }}>
              {plan.name}
            </AppText>
            {plan.badge ? <Badge label={plan.badge} tone="lime" /> : null}
          </View>
          <AppText variant="caption" tone="secondary" numberOfLines={2} style={{ marginTop: 1 }}>
            {plan.description}
          </AppText>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <AppText variant="cardTitle" weight="bold" tabular style={{ fontSize: 17, lineHeight: 22 }}>
            {price}
          </AppText>
          {interval ? (
            <AppText variant="caption" tone="muted" style={{ fontSize: 11 }}>
              {interval}
            </AppText>
          ) : null}
        </View>
      </View>
      {savingsLabel ? (
        <View style={{ alignSelf: 'flex-start', backgroundColor: colors.accent, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
          <AppText variant="caption" weight="bold" color={colors.onAccent} style={{ fontSize: 10.5 }}>
            {savingsLabel}
          </AppText>
        </View>
      ) : null}
    </PressableScale>
  );
}
