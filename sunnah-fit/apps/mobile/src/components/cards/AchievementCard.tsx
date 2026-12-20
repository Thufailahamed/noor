import React from 'react';
import { View } from 'react-native';
import { Lock } from 'lucide-react-native';
import type { Achievement, UserAchievement } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { AchievementBadgeArt } from '@/components/illustrations/Illustrations';
import { ACHIEVEMENT_ICONS } from '@/constants';

export interface AchievementCardProps {
  achievement: Achievement;
  progress: UserAchievement;
  onPress?: () => void;
}

/** Tasteful achievement card. Locked badges show gentle progress, never pressure. */
export function AchievementCard({ achievement, progress, onPress }: AchievementCardProps) {
  const { colors, spacing, radii } = useTheme();
  const unlocked = Boolean(progress.unlockedAt);
  const Icon = ACHIEVEMENT_ICONS[achievement.icon] ?? ACHIEVEMENT_ICONS.trophy!;
  const percent = progress.target > 0 ? Math.min(100, (progress.progress / progress.target) * 100) : 0;

  return (
    <AppCard variant="default" padding={spacing[3]} onPress={onPress} style={{ width: '48%', flexGrow: 1 }}>
      <View style={{ alignItems: 'center', gap: spacing[2] }}>
        <AchievementBadgeArt icon={unlocked ? Icon : Lock} unlocked={unlocked} size={64} />
        <AppText variant="body" weight="bold" align="center" numberOfLines={1}>
          {achievement.title}
        </AppText>
        <AppText variant="caption" tone="secondary" align="center" numberOfLines={2} style={{ minHeight: 32 }}>
          {achievement.description}
        </AppText>
        {unlocked ? (
          <AppText variant="caption" weight="semibold" color={colors.primaryDark}>
            Unlocked
          </AppText>
        ) : (
          <View style={{ width: '100%', gap: 4 }}>
            <View style={{ height: 5, borderRadius: 3, backgroundColor: colors.surfaceSecondary, overflow: 'hidden' }}>
              <View style={{ width: `${percent}%`, height: '100%', backgroundColor: colors.primary, borderRadius: 3 }} />
            </View>
            <AppText variant="caption" tone="muted" align="center">
              {progress.progress} / {progress.target}
            </AppText>
          </View>
        )}
      </View>
    </AppCard>
  );
}
