import React from 'react';
import { View } from 'react-native';
import { Clock, Moon } from 'lucide-react-native';
import { formatMinutes, formatTimeLabel } from '@sunnahfit/shared';
import { getFastingClock } from '@sunnahfit/islamic';
import { ramadanPalette } from '@sunnahfit/design-tokens';
import { useTheme } from '@/theme';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { CircularProgressRing } from '@/components/charts/CircularProgressRing';
import { useNow } from '@/hooks/useNow';

export interface FastingCountdownCardProps {
  suhoorEndTime: string;
  iftarTime: string;
  compact?: boolean;
  onPress?: () => void;
}

/** Deep emerald + gold fasting countdown with a progress ring (sample times). */
export function FastingCountdownCard({ suhoorEndTime, iftarTime, compact = false }: FastingCountdownCardProps) {
  const { spacing, radii } = useTheme();
  const nowMs = useNow(30_000);
  const clock = getFastingClock(new Date(nowMs), suhoorEndTime, iftarTime);
  const isSuhoor = clock.nextEvent === 'suhoor';
  const accent = isSuhoor ? ramadanPalette.cream : ramadanPalette.gold;

  return (
    <AppCard variant="ramadan" padding={compact ? spacing[4] : spacing[5]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[4] }}>
        <CircularProgressRing
          progress={clock.progress * 100}
          size={compact ? 76 : 92}
          strokeWidth={8}
          color={ramadanPalette.gold}
          trackColor="#173A32"
          accessibilityLabel={`Fasting progress ${Math.round(clock.progress * 100)} percent`}
        >
          <AppIcon icon={Moon} size={compact ? 21 : 25} color={ramadanPalette.cream} />
        </CircularProgressRing>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <AppText variant="caption" color={ramadanPalette.textSecondary} weight="semibold" style={{ textTransform: 'uppercase', letterSpacing: 0.7 }}>
              {isSuhoor ? 'Until Suhoor' : 'Until Iftar'}
            </AppText>
            <View style={{ backgroundColor: 'rgba(221,181,105,0.18)', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 }}>
              <AppText variant="caption" weight="semibold" color={ramadanPalette.gold} style={{ fontSize: 10 }}>
                Sample
              </AppText>
            </View>
          </View>
          <AppText variant="title" weight="extrabold" color={ramadanPalette.cream} tabular style={{ fontSize: compact ? 24 : 28, lineHeight: compact ? 29 : 34 }}>
            {formatMinutes(clock.remainingMinutes)}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
            <AppIcon icon={Clock} size={14} color={accent} />
            <AppText variant="supporting" color={ramadanPalette.textSecondary} style={{ fontSize: 13 }}>
              {isSuhoor ? 'Suhoor ends' : 'Iftar'} at {formatTimeLabel(clock.nextEventTime)}
            </AppText>
          </View>
        </View>
      </View>
      {!compact ? (
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            marginTop: spacing[4],
            paddingTop: spacing[3],
            borderTopWidth: 1,
            borderTopColor: ramadanPalette.border,
          }}
        >
          <View>
            <AppText variant="caption" color={ramadanPalette.textMuted}>
              Suhoor ends
            </AppText>
            <AppText variant="dataLabel" weight="semibold" color={ramadanPalette.cream} tabular>
              {formatTimeLabel(suhoorEndTime)}
            </AppText>
          </View>
          <View style={{ alignItems: 'center' }}>
            <AppText variant="caption" color={ramadanPalette.textMuted}>
              Iftar
            </AppText>
            <AppText variant="dataLabel" weight="semibold" color={ramadanPalette.gold} tabular>
              {formatTimeLabel(iftarTime)}
            </AppText>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <AppText variant="caption" color={ramadanPalette.textMuted}>
              Eating window
            </AppText>
            <AppText variant="dataLabel" weight="semibold" color={ramadanPalette.cream} tabular>
              {clock.eatingWindow}
            </AppText>
          </View>
        </View>
      ) : null}
    </AppCard>
  );
}
