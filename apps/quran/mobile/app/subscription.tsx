import Ionicons from '@expo/vector-icons/Ionicons';
import { paper, readingPalette } from '../src/reading-theme';
import { fonts, spacing } from '@noor/design-system';
import { useQuery } from '@tanstack/react-query';
import { Redirect, router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  BackHandler,
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { PACKAGE_TYPE, type PurchasesPackage } from 'react-native-purchases';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  billingPrivacy,
  billingTerms,
  loadPackages,
  manageSubscription,
  purchase,
  restore,
  usePremium,
} from '../src/billing';
import type { StringKey } from '../src/i18n';
import { DARK_INK, Note } from '../src/kit';
import { yearlySaving } from '../src/premium-policy';
import { storeReady, usePremiumPrompt } from '../src/premium-prompt';
import { useStore, useT } from '../src/store';
import { Button, PaletteContext, T, type IconName } from '../src/ui';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles local assets through a static require.
const premiumPhoto = require('../assets/premium-hero.webp');

const messages: Partial<Record<Awaited<ReturnType<typeof purchase>>, StringKey>> = {
  active: 'subscriptionActive',
  syncPending: 'subscriptionSyncPending',
  pending: 'subscriptionPending',
  missing: 'subscriptionMissing',
};

const benefits: { icon: IconName; title: StringKey; body: StringKey }[] = [
  { icon: 'book-outline', title: 'premiumBenefitAdsTitle', body: 'premiumBenefitAdsBody' },
  { icon: 'phone-portrait-outline', title: 'premiumBenefitSyncTitle', body: 'premiumBenefitSyncBody' },
  { icon: 'heart-outline', title: 'premiumBenefitSupportTitle', body: 'premiumBenefitSupportBody' },
];

type PlanKey = 'yearly' | 'monthly';
interface Plan {
  key: PlanKey;
  price: number;
  priceString: string;
  perMonth: string | null;
  pkg?: PurchasesPackage;
}

/** Shown only in development builds without store keys, so the paywall can be laid out and reviewed. */
const previewPlans: Plan[] = [
  { key: 'yearly', price: 29.99, priceString: '$29.99', perMonth: '$2.50' },
  { key: 'monthly', price: 4.99, priceString: '$4.99', perMonth: null },
];

function toPlans(packages: PurchasesPackage[]): Plan[] {
  const plans: Plan[] = [];
  const yearly = packages.find((pkg) => pkg.packageType === PACKAGE_TYPE.ANNUAL);
  const monthly = packages.find((pkg) => pkg.packageType === PACKAGE_TYPE.MONTHLY);
  if (yearly) {
    plans.push({
      key: 'yearly',
      price: yearly.product.price,
      priceString: yearly.product.priceString,
      perMonth: yearly.product.pricePerMonthString ?? null,
      pkg: yearly,
    });
  }
  if (monthly) {
    plans.push({
      key: 'monthly',
      price: monthly.product.price,
      priceString: monthly.product.priceString,
      perMonth: null,
      pkg: monthly,
    });
  }
  return plans;
}

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''));

export default function SubscriptionScreen() {
  const t = useT();
  const p = paper;
  const navigation = useNavigation();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const onboarding = from === 'onboarding';
  const rtl = useStore((s) => s.language === 'ar');
  const { width, height } = useWindowDimensions();
  const photoHeight = Math.min(360, width * 0.8, Math.max(205, height * 0.35));
  const insets = useSafeAreaInsets();
  const account = useStore((s) => s.account);
  const premium = usePremium();
  const openPrompt = usePremiumPrompt((s) => s.open);
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<PlanKey>('yearly');
  const [notice, setNotice] = useState<{ account: typeof account; key: StringKey } | null>(null);
  const preview = __DEV__ && !storeReady;
  const query = useQuery({
    queryKey: ['subscription-packages', account?.id ?? account?.email],
    queryFn: loadPackages,
    enabled: Boolean(account && storeReady && !premium),
    retry: false,
    gcTime: 0,
  });

  const plans = preview ? previewPlans : toPlans(query.data ?? []);
  const yearly = plans.find((plan) => plan.key === 'yearly');
  const monthly = plans.find((plan) => plan.key === 'monthly');
  const saving = yearly && monthly ? yearlySaving(monthly.price, yearly.price) : null;
  const chosen = plans.find((plan) => plan.key === selected) ?? plans[0];

  const close = useCallback(() => {
    if (onboarding || !router.canGoBack()) router.replace('/home');
    else router.back();
  }, [onboarding]);
  useFocusEffect(
    useCallback(() => {
      if (!onboarding) return;
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        close();
        return true;
      });
      return () => listener.remove();
    }, [close, onboarding]),
  );

  const run = async (action: () => Promise<keyof typeof messages | 'cancelled' | void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const result = await action();
      if (result === 'active' || result === 'syncPending') {
        openPrompt('welcome');
        if (result === 'active' && navigation.isFocused()) {
          close();
          return;
        }
      }
      const key = result && result !== 'cancelled' ? messages[result] : undefined;
      if (key) setNotice({ account, key });
    } catch {
      setNotice({ account, key: 'subscriptionFailed' });
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const subscribe = () => {
    if (preview || !chosen?.pkg) {
      setNotice({ account, key: 'premiumStoreUnconfigured' });
      return;
    }
    const pkg = chosen.pkg;
    void run(() => purchase(pkg));
  };

  const loadingPlans = !preview && Boolean(account) && storeReady && !premium && query.isFetching;
  const unavailable =
    !preview && (!storeReady || (Boolean(account) && !premium && !query.isFetching && plans.length === 0));
  const visibleNotice =
    notice &&
    notice.account === account &&
    !(premium && ['subscriptionActive', 'subscriptionPending', 'subscriptionMissing'].includes(notice.key))
      ? notice
      : null;

  if (!account) {
    return <Redirect href={onboarding ? '/account?from=onboarding' : '/account?from=subscription'} />;
  }
  if (onboarding && premium && !busy && !visibleNotice) return <Redirect href="/home" />;

  return (
    <PaletteContext.Provider value={p}>
      <View style={[styles.screen, { backgroundColor: p.background, direction: rtl ? 'rtl' : 'ltr' }]}>
        <ScrollView
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={{ paddingBottom: insets.bottom + spacing.md }}
        >
          <View style={[styles.hero, { paddingTop: insets.top + photoHeight - 120 }]}>
            <View
              style={[StyleSheet.absoluteFill, { top: insets.top * 0.55, height: photoHeight }]}
              pointerEvents="none"
            >
              <Image source={premiumPhoto} accessible={false} style={styles.photo} resizeMode="cover" />
              <View style={styles.photoFade} />
            </View>
            <View style={styles.brand}>
              <View style={styles.rule} />
              <Ionicons name="diamond-outline" size={17} color="#FFE2A8" />
              <T variant="eyebrow" color="#FFE2A8" style={styles.brandText}>
                {t('subscriptionTitle')}
              </T>
              <View style={styles.rule} />
            </View>
            <T color="#FFF9EA" accessibilityRole="header" style={styles.headline}>
              {premium ? t('premiumActiveTitle') : t('premiumHeadline')}
            </T>
          </View>
          <View style={styles.content}>
            {premium && (
              <T
                style={[
                  styles.center,
                  { color: paper.primary, backgroundColor: paper.surface, borderRadius: 16, padding: 14 },
                ]}
              >
                {t('premiumActiveBody')}
              </T>
            )}
            <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.border }]}>
              {benefits.map((item, index) => (
                <View key={item.title} style={[styles.benefit, index > 0 && styles.divider]}>
                  <View style={styles.benefitIcon}>
                    <Ionicons name={item.icon} size={21} color="#FFE2A8" />
                  </View>
                  <View style={{ flex: 1, gap: 1 }}>
                    <T variant="label" color={p.primary}>
                      {t(item.title)}
                    </T>
                    <T variant="caption" secondary>
                      {t(item.body)}
                    </T>
                  </View>
                  {premium ? <Ionicons name="checkmark-circle" size={20} color={p.primary} /> : null}
                </View>
              ))}
            </View>
            {premium ? null : (
              <>
                {loadingPlans ? (
                  <ActivityIndicator
                    color={p.accent}
                    accessibilityLabel={t('loading')}
                    style={{ paddingVertical: spacing.lg }}
                  />
                ) : unavailable ? (
                  <View style={{ gap: spacing.xs }}>
                    <Note>{t('subscriptionUnavailable')}</Note>
                    {storeReady ? <Button quiet label={t('retry')} onPress={() => void query.refetch()} /> : null}
                  </View>
                ) : (
                  plans.map((plan) => {
                    const active = plan.key === chosen?.key;
                    const annual = plan.key === 'yearly';
                    return (
                      <Pressable
                        key={plan.key}
                        onPress={() => setSelected(plan.key)}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: active }}
                        style={({ pressed }) => [
                          styles.plan,
                          {
                            backgroundColor: active ? '#E5F3E9' : p.surface,
                            borderColor: active ? p.primary : p.border,
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={[styles.radio, { borderColor: active ? p.primary : '#82998B' }]}>
                          {active ? <View style={styles.radioDot} /> : null}
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={styles.planTitle}>
                            <T variant="label">{annual ? t('premiumYearly') : t('premiumMonthly')}</T>
                            {annual && saving ? (
                              <View style={[styles.badge, { backgroundColor: '#F7DBA4' }]}>
                                <T variant="caption" color={DARK_INK} style={styles.badgeText}>
                                  {fill(t('premiumSave'), { n: saving })}
                                </T>
                              </View>
                            ) : null}
                          </View>
                          <T variant="caption" secondary>
                            {annual && plan.perMonth
                              ? fill(t('premiumPerMonth'), { price: plan.perMonth })
                              : annual
                                ? t('subscriptionYearly')
                                : t('premiumBilledMonthly')}
                          </T>
                        </View>
                        <View style={{ alignItems: 'flex-end', maxWidth: '42%' }}>
                          <T variant="title" style={{ fontFamily: fonts.extrabold, textAlign: 'right' }}>
                            {plan.priceString}
                          </T>
                          <T variant="caption" secondary style={{ textAlign: 'right' }}>
                            {annual ? t('subscriptionYearly') : t('subscriptionMonthly')}
                          </T>
                        </View>
                      </Pressable>
                    );
                  })
                )}
              </>
            )}

            <View style={{ gap: 4, marginTop: spacing.xs }}>
              {premium ? (
                <Button label={t('subscriptionManage')} onPress={() => void run(manageSubscription)} />
              ) : unavailable ? null : busy ? (
                <ActivityIndicator
                  color={p.accent}
                  accessibilityLabel={t('loading')}
                  style={{ paddingVertical: 14 }}
                />
              ) : loadingPlans ? null : (
                <Button
                  icon={rtl ? 'arrow-back' : 'arrow-forward'}
                  label={chosen ? `${t('premiumSubscribe')} · ${chosen.priceString}` : t('premiumSubscribe')}
                  onPress={subscribe}
                />
              )}
              {onboarding && <Button quiet label={t(premium ? 'premiumHome' : 'premiumFree')} onPress={close} />}
              {visibleNotice ? <Note>{t(visibleNotice.key)}</Note> : null}
              {preview ? <Note icon="construct-outline">{t('premiumPreview')}</Note> : null}
            </View>

            {premium ? null : (
              <T variant="caption" secondary style={styles.center}>
                {t('subscriptionRenewal')}
              </T>
            )}
            {storeReady && account ? (
              <View>
                <Button quiet label={t('subscriptionRestore')} onPress={() => void run(restore)} />
                {premium ? null : (
                  <Button quiet label={t('subscriptionManage')} onPress={() => void run(manageSubscription)} />
                )}
              </View>
            ) : null}
            {billingPrivacy && billingTerms ? (
              <View style={styles.legal}>
                <Pressable
                  onPress={() => void Linking.openURL(billingTerms)}
                  accessibilityRole="link"
                  style={styles.legalLink}
                >
                  <T variant="caption" secondary style={{ textDecorationLine: 'underline' }}>
                    {t('subscriptionTerms')}
                  </T>
                </Pressable>
                <T variant="caption" secondary>
                  ·
                </T>
                <Pressable
                  onPress={() => void Linking.openURL(billingPrivacy)}
                  accessibilityRole="link"
                  style={styles.legalLink}
                >
                  <T variant="caption" secondary style={{ textDecorationLine: 'underline' }}>
                    {t('subscriptionPrivacy')}
                  </T>
                </Pressable>
              </View>
            ) : null}
          </View>
        </ScrollView>

        <View pointerEvents="none" style={[styles.statusStrip, { height: insets.top + 16 }]} />
        <Pressable
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel={t('premiumClose')}
          style={({ pressed }) => [styles.close, { top: insets.top + 6 }, pressed && styles.pressed]}
        >
          <Ionicons name="close" size={23} color="#FFF7E3" />
        </Pressable>
      </View>
    </PaletteContext.Provider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  photo: { width: '100%', height: '100%' },
  photoFade: {
    ...StyleSheet.absoluteFill,
    backgroundImage: `linear-gradient(to bottom, rgba(6,31,36,0) 43%, rgba(6,31,36,0.45) 62%, #061F24 97%)`,
  },
  close: {
    position: 'absolute',
    end: spacing.md,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#061F24B3',
    borderWidth: 1,
    borderColor: '#FFE2A866',
  },
  pressed: { opacity: 0.75 },
  hero: {
    backgroundColor: readingPalette.background,
    paddingBottom: 62,
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 6,
  },
  content: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 18, gap: 10, marginTop: -42 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rule: { width: 32, height: 1, backgroundColor: '#FFE2A88C' },
  brandText: { textTransform: 'uppercase', letterSpacing: 2.2 },
  headline: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 34, lineHeight: 41, textAlign: 'center' },
  center: { textAlign: 'center', paddingHorizontal: 8 },
  card: {
    borderRadius: 26,
    borderWidth: 1,
    paddingHorizontal: 17,
    paddingVertical: 4,
    boxShadow: '0px 8px 22px rgba(78,53,16,0.09)',
    marginBottom: 6,
  },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  benefitIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: paper.primary,
    borderWidth: 1,
    borderColor: '#CDB27B',
  },
  divider: { borderTopWidth: 1, borderTopColor: paper.border },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 66,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  planTitle: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  badge: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  badgeText: { fontFamily: fonts.extrabold, fontSize: 11, lineHeight: 16 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: paper.primary },
  legal: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 12 },
  legalLink: { minHeight: 44, justifyContent: 'center' },
  statusStrip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundImage: `linear-gradient(to bottom, ${readingPalette.background} 60%, rgba(6, 31, 36, 0) 100%)`,
  },
});
