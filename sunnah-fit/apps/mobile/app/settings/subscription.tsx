import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Crown, RotateCcw, Settings2, Sparkles } from 'lucide-react-native';
import { MEMBERSHIP_LABELS, SUBSCRIPTION_PLANS, formatCurrency } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { mobileConfig } from '@/config';
import { useAppStore } from '@/stores/useAppStore';
import { createPreviewSubscriptionService } from '@/services/subscriptionService';
import { resolveUiTier } from '@/services/devTools';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { AlertDialog } from '@/components/feedback/Modals';
import { PremiumGate } from '@/components/feedback/PremiumGate';

export default function SubscriptionSettingsScreen() {
  const router = useRouter();
  const { colors, spacing, isDark } = useTheme();
  const simulatedTier = useAppStore((state) => state.simulatedMembership);
  const [dialog, setDialog] = useState<{ title: string; message: string } | null>(null);

  const service = createPreviewSubscriptionService({
    devToolsEnabled: mobileConfig.devToolsEnabled,
    simulatedTier,
  });
  const tier = resolveUiTier('free', simulatedTier, mobileConfig.devToolsEnabled);
  const plan = SUBSCRIPTION_PLANS.find((item) => item.id === tier) ?? SUBSCRIPTION_PLANS[0]!;

  const handleRestore = async () => {
    const result = await service.restore();
    setDialog({
      title: 'Nothing to restore',
      message: 'message' in result ? result.message : 'No purchases were found.',
    });
  };

  return (
    <AppScreen>
      <AppHeader back title="Subscription" subtitle="Plan, benefits and store status" />

      <AppCard variant="feature" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
          <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: isDark ? '#2B2416' : '#FBF1D9', alignItems: 'center', justifyContent: 'center' }}>
            <AppIcon icon={Crown} size={23} color={colors.gold} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="caption" tone="secondary" weight="semibold" style={{ textTransform: 'uppercase', letterSpacing: 0.7 }}>
              Current plan
            </AppText>
            <AppText variant="section">{MEMBERSHIP_LABELS[tier]}</AppText>
          </View>
          {mobileConfig.devToolsEnabled && tier !== 'free' ? <Badge label="Simulated (dev only)" tone="premium" /> : <Badge label="Demo account" tone="demo" />}
        </View>
        <AppText variant="supporting" tone="secondary" style={{ marginTop: spacing[3] }}>
          {tier === 'free'
            ? 'You are on the Free demonstration plan. Upgrade to preview Premium benefits and plans.'
            : `Simulated ${plan.name} preview (${formatCurrency(plan.priceCents, plan.currency)}). This is a local UI state only and never grants production premium access.`}
        </AppText>
        <AppButton label="View plans & upgrade" icon={Crown} variant="gold" onPress={() => router.push('/subscription')} style={{ marginTop: spacing[4] }} />
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <AppText variant="cardTitle" style={{ fontSize: 16, marginBottom: spacing[2] }}>
          Store billing status
        </AppText>
        <AppText variant="supporting" tone="secondary">
          Store purchases, subscriptions, renewals and restore are not connected yet. No payment can be taken and no purchase success is simulated. Production prices must come from validated store products, and entitlements must be verified server-side.
        </AppText>
        <View style={{ gap: spacing[2], marginTop: spacing[4] }}>
          <AppButton
            label="Manage subscription"
            icon={Settings2}
            variant="secondary"
            onPress={() =>
              setDialog({
                title: 'Store management not connected',
                message: 'Store subscription management is not connected yet. In production, this opens the App Store or Google Play subscription management screen.',
              })
            }
          />
          <AppButton label="Restore purchases" icon={RotateCcw} variant="outline" onPress={() => void handleRestore()} />
        </View>
      </AppCard>

      <PremiumGate title="Premium preview" description="Simulate a Premium tier from Developer tools to preview gated UI in development builds only.">
        <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
            <AppIcon icon={Sparkles} size={18} color={colors.gold} />
            <AppText variant="cardTitle" style={{ fontSize: 16 }}>
              Premium preview active
            </AppText>
          </View>
          <AppText variant="supporting" tone="secondary" style={{ marginTop: 4 }}>
            This simulated state is excluded from production builds and is never sent to the API as an entitlement.
          </AppText>
        </AppCard>
      </PremiumGate>

      <AppText variant="caption" tone="muted" style={{ marginBottom: spacing[6] }}>
        Need help? Visit Support in Settings for contact information and FAQs.
      </AppText>

      <AlertDialog
        visible={Boolean(dialog)}
        title={dialog?.title ?? ''}
        message={dialog?.message ?? ''}
        confirmLabel="Got it"
        cancelLabel="Close"
        onConfirm={() => setDialog(null)}
        onCancel={() => setDialog(null)}
      />
    </AppScreen>
  );
}
