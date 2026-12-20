import React from 'react';
import { View } from 'react-native';
import { Check, Moon, RotateCcw, Sparkles } from 'lucide-react-native';
import type { ISODate } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';

export interface RamadanDayCardProps {
  day: number;
  date: ISODate;
  status: 'fasted' | 'planned' | 'rest' | 'upcoming';
  isToday: boolean;
  onPress?: () => void;
}

/** Fasting calendar day tile. Rest days are shown neutrally with no penalty language. */
export function RamadanDayCard({ day, date, status, isToday, onPress }: RamadanDayCardProps) {
  const { colors, spacing, radii, isDark } = useTheme();
  const statusConfig = {
    fasted: { label: 'Fasted', color: colors.primary, bg: colors.primarySoft, icon: Check },
    planned: { label: 'Planned', color: colors.gold, bg: isDark ? '#2B2416' : '#FBF1D9', icon: Moon },
    rest: { label: 'Rest day', color: colors.textSecondary, bg: colors.surfaceSecondary, icon: RotateCcw },
    upcoming: { label: 'Upcoming', color: colors.textMuted, bg: colors.surfaceSecondary, icon: Sparkles },
  }[status];
  const Icon = statusConfig.icon;

  return (
    <PressableScale
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`Ramadan day ${day}, ${statusConfig.label}${isToday ? ', today' : ''}`}
      style={{
        width: '31.5%',
        minHeight: 112,
        borderRadius: radii.lg,
        padding: spacing[3],
        backgroundColor: colors.surface,
        borderWidth: isToday ? 2 : 1,
        borderColor: isToday ? colors.gold : colors.border,
        gap: 6,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText variant="cardTitle" weight="bold">
          {day}
        </AppText>
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: statusConfig.bg,
          }}
        >
          <AppIcon icon={Icon} size={13} color={statusConfig.color} />
        </View>
      </View>
      <AppText variant="caption" tone="muted" numberOfLines={1}>
        {date.slice(5)}
      </AppText>
      <AppText variant="caption" weight="semibold" color={statusConfig.color} numberOfLines={1}>
        {statusConfig.label}
      </AppText>
    </PressableScale>
  );
}
