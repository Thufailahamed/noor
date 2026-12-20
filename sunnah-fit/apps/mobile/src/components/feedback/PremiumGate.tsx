import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Crown, LockKeyhole } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { mobileConfig } from '@/config';
import { resolveUiTier, isPremiumTier } from '@/services/devTools';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';

export interface PremiumGateProps {
  children: React.ReactNode;
  title?: string;
  description?: string;
  compact?: boolean;
}

/**
 * Premium preview gate. In Phase 2 the base tier is Free; a simulated tier
 * only unlocks content in development builds and never represents a purchase.
 */
export function PremiumGate({ children, title, description, compact = false }: PremiumGateProps) {
  const { colors, spacing, radii, isDark } = useTheme();
  const router = useRouter();
  const simulatedTier = useAppStore((state) => state.simulatedMembership);
  const devToolsEnabled = mobileConfig.devToolsEnabled;
  const effectiveTier = resolveUiTier('free', simulatedTier, devToolsEnabled);
  const premium = isPremiumTier(effectiveTier);

  if (premium) {
    return (
      <View style={{ gap: spacing[2] }}>
        {devToolsEnabled ? (
          <Badge label="Simulated Premium (dev only)" tone="premium" icon={Crown} style={{ alignSelf: 'flex-start' }} />
        ) : null}
        {children}
      </View>
    );
  }

  return (
    <AppCard variant="default" padding={compact ? spacing[4] : spacing[6]} style={{ overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginBottom: spacing[3] }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: radii.md,
            backgroundColor: isDark ? '#2B2416' : '#FBF1D9',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppIcon icon={LockKeyhole} size={20} color={colors.gold} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="cardTitle">{title ?? 'Premium preview'}</AppText>
          <AppText variant="supporting" tone="secondary">
            {description ?? 'Unlock advanced personalisation and deeper insights with Premium.'}
          </AppText>
        </View>
      </View>
      <AppButton
        label="View Premium plans"
        icon={Crown}
        variant="gold"
        size="sm"
        onPress={() => router.push('/subscription')}
      />
    </AppCard>
  );
}

const styles = StyleSheet.create({});
