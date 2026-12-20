import React from 'react';
import { View } from 'react-native';
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { Badge } from '@/components/ui/Badge';

export interface RecommendationCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  badgeLabel?: string;
  meta?: string;
  actionLabel?: string;
  onPress?: () => void;
  tone?: 'default' | 'primary' | 'premium';
}

/** Reusable recommendation row for meal ideas, coach suggestions and insights. */
export function RecommendationCard({
  title,
  description,
  icon,
  badgeLabel,
  meta,
  actionLabel,
  onPress,
  tone = 'default',
}: RecommendationCardProps) {
  const { colors, spacing, radii, isDark } = useTheme();
  const iconBg = tone === 'premium' ? (isDark ? '#2B2416' : '#FBF1D9') : colors.primarySoft;
  const iconColor = tone === 'premium' ? colors.gold : colors.primaryDark;
  return (
    <AppCard variant="default" padding={spacing[4]} onPress={onPress}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] }}>
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: radii.md,
            backgroundColor: iconBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppIcon icon={icon} size={20} color={iconColor} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <AppText variant="cardTitle" style={{ fontSize: 16 }}>
              {title}
            </AppText>
            {badgeLabel ? <Badge label={badgeLabel} tone={tone === 'premium' ? 'premium' : 'demo'} /> : null}
          </View>
          <AppText variant="supporting" tone="secondary" style={{ marginTop: 2 }}>
            {description}
          </AppText>
          {meta || actionLabel ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing[2] }}>
              <AppText variant="caption" tone="muted">
                {meta ?? ''}
              </AppText>
              {actionLabel ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                  <AppText variant="label" weight="semibold" color={colors.primaryDark}>
                    {actionLabel}
                  </AppText>
                  <AppIcon icon={ChevronRight} size={15} color={colors.primaryDark} />
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </AppCard>
  );
}
