import React from 'react';
import { View } from 'react-native';
import { Check, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { Badge } from '@/components/ui/Badge';
import { AppButton } from '@/components/ui/AppButton';

export interface PhaseTwoPreviewProps {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  description: string;
  bullets?: string[];
  note?: string;
  primaryLabel?: string;
  primaryHref?: string;
  badgeLabel?: string;
}

/** Preview screen used for destinations whose full workflow arrives later. */
export function PhaseTwoPreview({
  icon,
  title,
  subtitle,
  description,
  bullets,
  note,
  primaryLabel,
  primaryHref,
  badgeLabel = 'Planned',
}: PhaseTwoPreviewProps) {
  const { colors, spacing, radii } = useTheme();
  const router = useRouter();
  return (
    <AppScreen>
      <AppHeader back title={title} subtitle={subtitle} />
      <AppCard variant="feature" padding={spacing[6]}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: radii.card,
            backgroundColor: colors.primarySoft,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: spacing[4],
          }}
        >
          <AppIcon icon={icon} size={28} color={colors.primaryDark} />
        </View>
        <Badge label={badgeLabel} tone="demo" />
        <AppText variant="section" style={{ marginTop: spacing[3] }}>
          {title}
        </AppText>
        <AppText variant="body" tone="secondary" style={{ marginTop: spacing[2] }}>
          {description}
        </AppText>
      </AppCard>

      {bullets && bullets.length > 0 ? (
        <AppCard variant="default" padding={spacing[5]} style={{ marginTop: spacing[4] }}>
          <AppText variant="cardTitle" style={{ marginBottom: spacing[3] }}>
            What’s planned
          </AppText>
          <View style={{ gap: spacing[3] }}>
            {bullets.map((bullet) => (
              <View key={bullet} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] }}>
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    backgroundColor: colors.primarySoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginTop: 1,
                  }}
                >
                  <AppIcon icon={Check} size={13} color={colors.primaryDark} strokeWidth={2.6} />
                </View>
                <AppText variant="supporting" tone="secondary" style={{ flex: 1 }}>
                  {bullet}
                </AppText>
              </View>
            ))}
          </View>
        </AppCard>
      ) : null}

      {note ? (
        <View
          style={{
            marginTop: spacing[4],
            padding: spacing[4],
            borderRadius: radii.lg,
            backgroundColor: colors.surfaceSecondary,
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: spacing[2],
          }}
        >
          <AppText variant="supporting" tone="secondary" style={{ flex: 1 }}>
            {note}
          </AppText>
        </View>
      ) : null}

      <View style={{ marginTop: spacing[5], gap: spacing[2] }}>
        {primaryLabel && primaryHref ? (
          <AppButton label={primaryLabel} icon={ChevronRight} iconPosition="right" onPress={() => router.replace(primaryHref as never)} />
        ) : null}
        <AppButton label="Go back" variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />
      </View>
    </AppScreen>
  );
}
