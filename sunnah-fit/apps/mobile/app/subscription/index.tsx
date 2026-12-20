import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown } from 'react-native-reanimated';
import {
  ChartNoAxesColumnIncreasing,
  Check,
  Crown,
  Dumbbell,
  Moon,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  ShoppingBasket,
  Sparkles,
  Utensils,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import {
  PREMIUM_FEATURES,
  SUBSCRIPTION_PLANS,
  formatCurrency,
  type MembershipTier,
  type SubscriptionPlan,
} from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { photos } from '@/assets/registry';
import { mobileConfig } from '@/config';
import { useAppStore } from '@/stores/useAppStore';
import { useHaptics } from '@/hooks/useHaptics';
import { useToast } from '@/providers/ToastProvider';
import { trackEvent } from '@/services/analytics';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import {
  annualSavingsPercent,
  createPreviewSubscriptionService,
} from '@/services/subscriptionService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard, SectionHeader } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppImage } from '@/components/ui/AppImage';
import { PressableScale } from '@/components/ui/PressableScale';
import { SubscriptionCard } from '@/components/cards/SubscriptionCard';
import { AlertDialog } from '@/components/feedback/Modals';

const FEATURE_ICONS: Record<string, LucideIcon> = {
  ai_food_analysis: ScanLine,
  personalized_meal_plans: Utensils,
  adaptive_workouts: Dumbbell,
  advanced_ai_coaching: Sparkles,
  advanced_ramadan_programs: Moon,
  detailed_analytics: ChartNoAxesColumnIncreasing,
  grocery_planning: ShoppingBasket,
};

const COMPARISON = [
  { feature: 'Manual meal logging', free: true },
  { feature: 'Basic workout library', free: true },
  { feature: 'Hydration & weight tracking', free: true },
  { feature: 'Sample prayer schedule', free: true },
  { feature: 'AI food analysis', free: false },
  { feature: 'Personalized meal plans', free: false },
  { feature: 'Adaptive workouts', free: false },
  { feature: 'Advanced AI coaching', free: false },
  { feature: 'Advanced Ramadan programs', free: false },
  { feature: 'Detailed analytics', free: false },
  { feature: 'Grocery planning', free: false },
];

export default function SubscriptionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, spacing, radii } = useTheme();
  const haptics = useHaptics();
  const toast = useToast();
  const reducedMotion = useReducedMotion();
  const simulatedTier = useAppStore((state) => state.simulatedMembership);
  const [selected, setSelected] = useState<MembershipTier>('annual');
  const [dialog, setDialog] = useState<{ title: string; message: string } | null>(null);

  useEffect(() => {
    trackEvent('subscription_offer_viewed', { surface: 'paywall' });
  }, []);

  const plans = SUBSCRIPTION_PLANS;
  const selectedPlan = plans.find((plan) => plan.id === selected) ?? plans[0]!;
  const monthly = plans.find((plan) => plan.id === 'monthly');
  const annual = plans.find((plan) => plan.id === 'annual');
  const savings = useMemo(
    () => (monthly && annual ? annualSavingsPercent(monthly.priceCents, annual.priceCents) : 0),
    [annual, monthly],
  );
  const service = createPreviewSubscriptionService({
    devToolsEnabled: mobileConfig.devToolsEnabled,
    simulatedTier,
  });

  const choosePlan = (plan: SubscriptionPlan) => {
    haptics.selection();
    setSelected(plan.id);
  };

  const continueWithPlan = () => {
    if (selected === 'free') {
      router.back();
      return;
    }
    setDialog({
      title: 'Store purchases aren’t connected yet',
      message:
        'This is a preview. No payment was taken and no premium entitlement was granted. In development builds you can simulate membership from Developer tools.',
    });
  };

  const restore = async () => {
    const result = await service.restore();
    setDialog({
      title: 'Nothing to restore',
      message: 'message' in result ? result.message : 'Store billing is not connected yet, so there are no purchases to restore.',
    });
  };

  const selectedPrice = selected === 'free' ? 'Free' : formatCurrency(selectedPlan.priceCents, selectedPlan.currency);

  return (
    <AppScreen
      padded={false}
      edges={[]}
      background={colors.background}
      contentContainerStyle={{ paddingBottom: 24 }}
      footer={
        <View style={{ gap: 4 }}>
          <AppButton
            label={selected === 'free' ? 'Continue with Free' : `Continue with ${selectedPlan.name.replace(' Premium', '')} · ${selectedPrice}`}
            icon={selected === 'free' ? undefined : Crown}
            variant={selected === 'free' ? 'secondary' : 'accent'}
            size="lg"
            onPress={continueWithPlan}
          />
          <AppButton label="Restore purchases" icon={RotateCcw} variant="ghost" size="sm" onPress={() => void restore()} />
        </View>
      }
    >
      <View style={{ height: 316, backgroundColor: colors.featureDark }}>
        <AppImage
          source={photos.fitnessPaywall}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition="center"
          transition={240}
          priority="high"
          accessibilityLabel="Athlete in a hijab strength training with dumbbells"
        />
        <LinearGradient
          colors={['rgba(4, 22, 18, 0.68)', 'rgba(4, 22, 18, 0.12)', 'rgba(4, 22, 18, 0.95)']}
          locations={[0, 0.38, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <PressableScale
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Close premium plans"
            pressedScale={0.92}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: 'rgba(255,255,255,0.94)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppIcon icon={X} size={20} color="#101512" strokeWidth={2.2} />
          </PressableScale>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {mobileConfig.devToolsEnabled && simulatedTier !== 'free' ? (
              <Badge label={`Simulated: ${simulatedTier.replace('_', ' ')}`} tone="lime" />
            ) : null}
            <Badge label="Preview" tone="lime" />
          </View>
        </View>
        <View style={{ position: 'absolute', left: 20, right: 20, bottom: 42 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <View style={{ width: 26, height: 26, borderRadius: 9, backgroundColor: 'rgba(221,181,105,0.2)', alignItems: 'center', justifyContent: 'center' }}>
              <AppIcon icon={Crown} size={15} color="#DDB569" />
            </View>
            <AppText variant="dataLabel" weight="bold" color="#DDB569" style={{ letterSpacing: 0.4 }}>
              SUNNAH FIT PREMIUM
            </AppText>
          </View>
          <AppText variant="displayCompact" weight="extrabold" color="#F5F8F6" style={{ fontSize: 32, lineHeight: 37, letterSpacing: -1 }}>
            Unlock your personal fitness coach.
          </AppText>
          <AppText variant="supporting" color="rgba(245,248,246,0.84)" style={{ marginTop: 8, maxWidth: 330, fontSize: 13.5, lineHeight: 19 }}>
            Deeper personalisation across nutrition, training, Ramadan and analytics — built around your life and values.
          </AppText>
        </View>
      </View>

      <View
        style={{
          marginTop: -26,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          backgroundColor: colors.background,
          paddingHorizontal: 20,
          paddingTop: 20,
          paddingBottom: 8,
        }}
      >
        <AppText variant="section" weight="bold" style={{ fontSize: 19, lineHeight: 25 }}>
          Premium benefits
        </AppText>
        <View style={{ marginTop: 10, marginBottom: 20 }}>
          {PREMIUM_FEATURES.map((benefit, index) => {
            const Icon = FEATURE_ICONS[benefit.feature] ?? Sparkles;
            return (
              <View
                key={benefit.feature}
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  gap: 11,
                  paddingVertical: 9,
                  borderBottomWidth: index === PREMIUM_FEATURES.length - 1 ? 0 : StyleSheet.hairlineWidth,
                  borderBottomColor: colors.border,
                }}
              >
                <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                  <AppIcon icon={Icon} size={17} color={colors.primary} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="dataLabel" weight="semibold">
                    {benefit.title}
                  </AppText>
                  <AppText variant="caption" tone="secondary" numberOfLines={2} style={{ fontSize: 11.5, lineHeight: 16, marginTop: 1 }}>
                    {benefit.description}
                  </AppText>
                </View>
                <AppIcon icon={Check} size={16} color={colors.primary} strokeWidth={2.4} style={{ marginTop: 2 }} />
              </View>
            );
          })}
        </View>

        <SectionHeader
          title="Choose your plan"
          subtitle="Demonstration prices · no payment is processed"
          style={{ marginBottom: spacing[3] }}
        />
        <View style={{ gap: 10, marginBottom: spacing[4] }}>
          {plans.map((plan) => (
            <SubscriptionCard
              key={plan.id}
              plan={plan}
              selected={selected === plan.id}
              onPress={() => choosePlan(plan)}
              savingsLabel={plan.id === 'annual' && savings > 0 ? `Save ${savings}% vs monthly` : undefined}
            />
          ))}
        </View>

        <Animated.View key={selected} entering={reducedMotion ? undefined : FadeInDown.duration(200)}>
          <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2], gap: 8 }}>
              <AppText variant="dataLabel" weight="semibold">
                Selected: {selectedPlan.name}
              </AppText>
              <AppText variant="dataLabel" weight="bold" tabular>
                {selectedPrice}
                {selectedPlan.interval === 'month' ? ' / month' : selectedPlan.interval === 'year' ? ' / year' : selectedPlan.interval === 'one_time' ? ' one-time' : ''}
              </AppText>
            </View>
            <AppText variant="caption" tone="secondary" style={{ lineHeight: 17 }}>
              {selected === 'free'
                ? 'Free includes core tracking, the basic workout library, hydration and weight logging.'
                : selectedPlan.id === 'ramadan_pass'
                  ? 'One-time Ramadan Pass for seasonal tools. Renewal does not apply to this demonstration plan.'
                  : 'Subscriptions renew automatically unless cancelled at least 24 hours before the period ends. Manage in your store account.'}
            </AppText>
          </AppCard>
        </Animated.View>

        <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing[3] }}>
            <AppIcon icon={ShieldCheck} size={17} color={colors.primary} />
            <AppText variant="cardTitle" weight="bold" style={{ fontSize: 16 }}>
              Compare plans
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing[2] }}>
            <AppText variant="caption" weight="semibold" tone="muted" style={{ flex: 1 }}>
              Feature
            </AppText>
            <AppText variant="caption" weight="semibold" tone="muted" style={{ width: 54, textAlign: 'center' }}>
              Free
            </AppText>
            <AppText variant="caption" weight="semibold" tone="muted" style={{ width: 64, textAlign: 'center' }}>
              Premium
            </AppText>
          </View>
          {COMPARISON.map((row, index) => (
            <View
              key={row.feature}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingVertical: 8,
                borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                borderTopColor: colors.border,
              }}
            >
              <AppText variant="supporting" tone="secondary" style={{ flex: 1, fontSize: 13 }}>
                {row.feature}
              </AppText>
              <View style={{ width: 54, alignItems: 'center' }}>
                {row.free ? <AppIcon icon={Check} size={16} color={colors.primary} /> : <AppIcon icon={X} size={14} color={colors.textMuted} />}
              </View>
              <View style={{ width: 64, alignItems: 'center' }}>
                <AppIcon icon={Check} size={16} color={colors.primary} />
              </View>
            </View>
          ))}
        </AppCard>

        <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
          <AppText variant="dataLabel" weight="semibold" style={{ marginBottom: spacing[2] }}>
            Renewal & trial information
          </AppText>
          <AppText variant="caption" tone="secondary" style={{ marginBottom: spacing[2], lineHeight: 17 }}>
            Trial eligibility is determined by the store at purchase. No trial is activated in this demonstration. Subscriptions renew automatically unless cancelled at least 24 hours before the period ends. Manage or cancel in your store account after purchase.
          </AppText>
          <AppText variant="caption" tone="secondary" style={{ lineHeight: 17 }}>
            Demonstration prices in USD. Production prices come from validated store products and are localised at checkout. This screen does not process payments and never grants a premium entitlement from local state.
          </AppText>
        </AppCard>

        {mobileConfig.devToolsEnabled ? (
          <PressableScale
            onPress={() =>
              toast.showToast('Simulate Free, Monthly, Annual or Ramadan Pass from Settings → Development tools (development builds only).', {
                variant: 'info',
                durationMs: 3600,
              })
            }
            accessibilityRole="button"
            accessibilityLabel="About simulated membership"
            style={{ padding: spacing[3], borderRadius: 14, backgroundColor: colors.surfaceSecondary, marginBottom: spacing[4] }}
          >
            <AppText variant="caption" tone="secondary" align="center" style={{ fontSize: 11.5 }}>
              Development builds can simulate membership from Developer tools for UI testing only. Simulated state never grants production access.
            </AppText>
          </PressableScale>
        ) : null}

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18, marginBottom: spacing[4] }}>
          <PressableScale onPress={() => router.push('/legal/terms')} accessibilityRole="link" accessibilityLabel="Terms of service">
            <AppText variant="caption" weight="semibold" color={colors.primary}>
              Terms of service
            </AppText>
          </PressableScale>
          <PressableScale onPress={() => router.push('/legal/privacy')} accessibilityRole="link" accessibilityLabel="Privacy policy">
            <AppText variant="caption" weight="semibold" color={colors.primary}>
              Privacy policy
            </AppText>
          </PressableScale>
        </View>
      </View>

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

const styles = StyleSheet.create({});
