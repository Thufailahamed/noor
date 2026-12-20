import React, { useState } from 'react';
import { View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import {
  PRAYER_SAMPLE_DISCLAIMER,
  formatTimeLabel,
  type PrayerSchedule,
  type PrayerTime,
} from '@sunnahfit/shared';
import { findNextPrayer } from '@sunnahfit/islamic';
import { useTheme } from '@/theme';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { MosqueIcon } from '@/components/ui/MosqueIcon';
import { PressableScale } from '@/components/ui/PressableScale';
import { useNow } from '@/hooks/useNow';
import { useHaptics } from '@/hooks/useHaptics';

export interface PrayerTimeCardProps {
  schedule: PrayerSchedule;
  visible?: boolean;
  initiallyExpanded?: boolean;
  onToggleVisibility?: () => void;
}

function compactCountdown(minutesRemaining: number): string {
  const safe = Math.max(0, Math.round(minutesRemaining));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  if (hours > 0) return `in ${hours}h ${minutes}m`;
  return `in ${minutes}m`;
}

/**
 * Compact prayer row: custom mosque icon, next prayer, lime countdown badge
 * and expandable sample daily schedule. Prayer times are sample data only.
 */
export function PrayerTimeCard({ schedule, visible = true, initiallyExpanded = false }: PrayerTimeCardProps) {
  const { colors, spacing, radii, isRamadan } = useTheme();
  const haptics = useHaptics();
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const nowMs = useNow(30_000);
  const now = new Date(nowMs);

  if (!visible) return null;

  const next = findNextPrayer(schedule, now);
  const nextPrayer: PrayerTime | undefined = next?.prayer;
  const countdown = next ? compactCountdown(next.minutesRemaining) : '—';
  const badgeBg = isRamadan ? colors.accent : colors.accent;
  const badgeFg = colors.onAccent;

  const toggle = () => {
    haptics.light();
    setExpanded((current) => !current);
  };

  return (
    <AppCard variant="default" padding={0} style={{ overflow: 'hidden' }}>
      <PressableScale
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`Next prayer ${nextPrayer?.label ?? 'unavailable'}, ${next ? countdown : ''}, sample schedule. ${expanded ? 'Hide' : 'Show'} daily prayer schedule`}
        pressedScale={0.99}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3], padding: spacing[4], minHeight: 72 }}
      >
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            backgroundColor: colors.surfaceSecondary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MosqueIcon size={26} color={isRamadan ? colors.accent : colors.primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <AppText variant="caption" weight="medium" tone="secondary">
              Next prayer
            </AppText>
            <AppText variant="caption" tone="muted" style={{ fontSize: 10.5 }}>
              · Sample
            </AppText>
          </View>
          {nextPrayer ? (
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 1 }}>
              <AppText variant="cardTitle" weight="bold" style={{ fontSize: 18, lineHeight: 23 }}>
                {nextPrayer.label}
              </AppText>
              <AppText variant="supporting" tone="secondary" tabular>
                {formatTimeLabel(nextPrayer.time)}
              </AppText>
            </View>
          ) : (
            <AppText variant="cardTitle">Schedule hidden</AppText>
          )}
        </View>
        {nextPrayer ? (
          <View
            style={{
              backgroundColor: badgeBg,
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: radii.pill,
            }}
          >
            <AppText variant="caption" weight="bold" color={badgeFg} tabular>
              {countdown}
            </AppText>
          </View>
        ) : null}
        <AppIcon icon={expanded ? ChevronUp : ChevronDown} size={18} color={colors.textSecondary} />
      </PressableScale>

      {expanded ? (
        <View style={{ paddingHorizontal: spacing[4], paddingBottom: spacing[4] }}>
          <View style={{ gap: 2, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing[2] }}>
            {schedule.times.map((prayer) => {
              const isNext = nextPrayer?.name === prayer.name;
              return (
                <View
                  key={prayer.name}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingVertical: 9,
                    paddingHorizontal: 12,
                    borderRadius: radii.md,
                    backgroundColor: isNext ? colors.primarySoft : 'transparent',
                  }}
                >
                  <AppText variant="body" weight={isNext ? 'bold' : 'medium'} tone={isNext ? 'primary' : 'secondary'}>
                    {prayer.label}
                  </AppText>
                  <AppText variant="body" weight={isNext ? 'bold' : 'medium'} tone={isNext ? 'primary' : 'secondary'} tabular>
                    {formatTimeLabel(prayer.time)}
                  </AppText>
                </View>
              );
            })}
          </View>
          <AppText variant="caption" tone="muted" style={{ marginTop: spacing[2] }}>
            {PRAYER_SAMPLE_DISCLAIMER}
          </AppText>
        </View>
      ) : null}
    </AppCard>
  );
}
