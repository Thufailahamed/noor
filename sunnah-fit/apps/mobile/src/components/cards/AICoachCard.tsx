import React from 'react';
import { View } from 'react-native';
import { ArrowRight, Sparkles } from 'lucide-react-native';
import { COACH_PERSONALITIES, type CoachPersonalityId } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { Badge } from '@/components/ui/Badge';
import { CoachAvatar } from '@/components/illustrations/Illustrations';

export interface AICoachCardProps {
  personalityId?: CoachPersonalityId;
  previewText: string;
  onPress: () => void;
}

/** Compact dashboard coaching recommendation with original avatar and demo label. */
export function AICoachCard({ personalityId = 'maryam', previewText, onPress }: AICoachCardProps) {
  const { colors, spacing, isRamadan } = useTheme();
  const coach = COACH_PERSONALITIES.find((item) => item.id === personalityId) ?? COACH_PERSONALITIES[0]!;
  const accentBg = isRamadan ? colors.accent : colors.accent;
  return (
    <AppCard
      variant="default"
      padding={spacing[4]}
      onPress={onPress}
      accessibilityLabel={`Open conversation with ${coach.name}, demo AI coach`}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
        <CoachAvatar personalityId={coach.id} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <AppText variant="caption" weight="medium" tone="secondary">
              AI coaching
            </AppText>
            <Badge label="Demo" tone="demo" />
          </View>
          <AppText variant="cardTitle" weight="bold" numberOfLines={1} style={{ fontSize: 16 }}>
            {coach.name} · {coach.tagline}
          </AppText>
        </View>
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: accentBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppIcon icon={ArrowRight} size={17} color={colors.onAccent} strokeWidth={2.2} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: spacing[3] }}>
        <AppIcon icon={Sparkles} size={15} color={colors.primary} style={{ marginTop: 2 }} />
        <AppText variant="supporting" tone="secondary" numberOfLines={3} style={{ flex: 1, fontSize: 13.5, lineHeight: 19 }}>
          {previewText}
        </AppText>
      </View>
    </AppCard>
  );
}
