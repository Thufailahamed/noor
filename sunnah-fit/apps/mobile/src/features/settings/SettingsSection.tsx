import React from 'react';
import { View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppCard } from '@/components/ui/AppCard';
import { AppIcon } from '@/components/ui/AppIcon';

export function SettingsSection({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  children: React.ReactNode;
}) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ marginBottom: spacing[5] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing[2], paddingHorizontal: 4 }}>
        {Icon ? <AppIcon icon={Icon} size={14} color={colors.primary} /> : null}
        <AppText variant="caption" weight="semibold" tone="secondary" style={{ textTransform: 'uppercase', letterSpacing: 0.9 }}>
          {title}
        </AppText>
      </View>
      <AppCard variant="default" padding={spacing[3]}>
        <View style={{ paddingHorizontal: spacing[1] }}>{children}</View>
      </AppCard>
    </View>
  );
}
