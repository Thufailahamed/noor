import Ionicons from '@expo/vector-icons/Ionicons';
import { dark, fonts, spacing, type Palette } from '@noor/design-system';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { PACKAGE_TYPE, type PurchasesPackage } from 'react-native-purchases';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { billingPrivacy, billingTerms, loadPackages, manageSubscription, purchase, restore, usePremium } from '../src/billing';
import type { StringKey } from '../src/i18n';
import { DARK_INK, Note } from '../src/kit';
import { yearlySaving } from '../src/premium-policy';
import { storeReady, usePremiumPrompt } from '../src/premium-prompt';
import { useStore, useT } from '../src/store';
import { Button, PaletteContext, T, goldBackground, type IconName } from '../src/ui';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles local assets through a static require.
const premiumPhoto = require('../assets/premium-hero.webp');

const paywallPalette: Palette = {
  ...dark,
  background: '#0A211A',
  surface: '#112C22',
  surfaceElevated: '#17372B',
  surfaceMuted: '#203B2F',
  border: '#3A5246',
  textSecondary: '#C6D2C9',
};

const messages: Partial<Record<Awaited<ReturnType<typeof purchase>>, StringKey>> = {
  active: 'subscriptionActive',
  syncPending: 'subscriptionSyncPending',
  pending: 'subscriptionPending',
  missing: 'subscriptionMissing',
};

const benefits: { icon: IconName; title: StringKey; body: StringKey }[] = [
  { icon: 'ban-outline', title: 'premiumBenefitAdsTitle', body: 'premiumBenefitAdsBody' },
  { icon: 'sparkles-outline', title: 'premiumBenefitAiTitle', body: 'premiumBenefitAiBody' },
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
    plans.push({ key: 'monthly', price: monthly.product.price, priceString: monthly.product.priceString, perMonth: null, pkg: monthly });
  }
  return plans;
}

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''));

export default function SubscriptionScreen() {
  const t = useT();
  const p = paywallPalette;
  const { width, height } = useWindowDimensions();
  const photoHeight = Math.min(380, width * 0.81, Math.max(215, height * 0.34));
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

  const close = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  const run = async (action: () => Promise<keyof typeof messages | 'cancelled' | void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const result = await action();
      if (result === 'active' || result === 'syncPending') {
        openPrompt('welcome');
        if (result === 'active') {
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
  const unavailable = !preview && (!storeReady || (Boolean(account) && !premium && !query.isFetching && plans.length === 0));
  const visibleNotice =
    notice && notice.account === account && !(premium && ['subscriptionActive', 'subscriptionPending', 'subscriptionMissing'].includes(notice.key))
      ? notice
      : null;

  return (
    <PaletteContext.Provider value={p}>
      <View style={[styles.screen, { backgroundColor: p.background }]}>
        <ScrollView
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}
        >
          <View
            style={{ height: photoHeight, marginTop: insets.top / 2 }}
            accessible={false}
            importantForAccessibility="no-hide-descendants"
          >
            <Image source={premiumPhoto} style={styles.photo} resizeMode="cover" />
            <View pointerEvents="none" style={styles.photoFade} />
          </View>

          <View style={styles.content}>
            <View style={styles.intro}>
              <View style={styles.brand}>
                <Ionicons name="diamond-outline" size={14} color={p.accentSoft} />
                <T variant="eyebrow" color={p.accentSoft} style={styles.brandText}>
                  {t('subscriptionTitle')}
                </T>
              </View>
              <T variant="display" accessibilityRole="header" style={styles.headline}>
                {premium ? t('premiumActiveTitle') : t('premiumHeadline')}
              </T>
              <T secondary style={styles.center}>
                {premium ? t('premiumActiveBody') : t('premiumSub')}
              </T>
            </View>

            {premium ? null : (
              <>
                {loadingPlans ? (
                  <ActivityIndicator color={p.accent} accessibilityLabel={t('loading')} style={{ paddingVertical: spacing.lg }} />
                ) : unavailable ? (
                  <View style={{ gap: spacing.xs }}>
                    <Note>{t('subscriptionUnavailable')}</Note>
                    {storeReady ? <Button quiet label={t('retry')} onPress={() => void query.refetch()} /> : null}
                  </View>
                ) : !account && !preview ? (
                  <Note icon="person-circle-outline">{t('premiumSignInNote')}</Note>
                ) : (
                  plans.map((plan) => {
                    const active = plan.key === chosen?.key;
                    const annual = plan.key === 'yearly';
                    return (
                      <Pressable
                        key={plan.key}
                        onPress={() => setSelected(plan.key)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: active }}
                        style={({ pressed }) => [
                          styles.plan,
                          {
                            backgroundColor: active ? p.surfaceElevated : p.surface,
                            borderColor: active ? p.accentSoft : p.border,
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={[styles.radio, { borderColor: active ? p.accentSoft : '#82998B' }]}>
                          {active ? <View style={styles.radioDot} /> : null}
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={styles.planTitle}>
                            <T variant="label">{annual ? t('premiumYearly') : t('premiumMonthly')}</T>
                            {annual && saving ? (
                              <View style={[styles.badge, { backgroundColor: p.accentSoft }]}>
                                <T variant="caption" color={DARK_INK} style={styles.badgeText}>
                                  {fill(t('premiumSave'), { n: saving })}
                                </T>
                              </View>
                            ) : null}
                          </View>
                          <T variant="caption" secondary>
                            {annual ? fill(t('premiumBilledYearly'), { price: plan.priceString }) : t('premiumBilledMonthly')}
                          </T>
                        </View>
                        <View style={{ alignItems: 'flex-end', maxWidth: '42%' }}>
                          <T variant="title" style={{ fontFamily: fonts.extrabold, textAlign: 'right' }}>
                            {annual && plan.perMonth ? plan.perMonth : plan.priceString}
                          </T>
                          <T variant="caption" secondary style={{ textAlign: 'right' }}>
                            {annual && !plan.perMonth ? t('subscriptionYearly') : t('subscriptionMonthly')}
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
              ) : unavailable ? null : !account ? (
                <Button tone="gold" icon="person-circle-outline" label={t('premiumSignInCta')} onPress={() => router.push('/account')} />
              ) : busy ? (
                <ActivityIndicator color={p.accent} accessibilityLabel={t('loading')} style={{ paddingVertical: 14 }} />
              ) : loadingPlans ? null : (
                <Button
                  tone="gold"
                  icon="arrow-forward"
                  label={chosen ? `${t('premiumContinue')} · ${chosen.priceString}` : t('premiumContinue')}
                  onPress={subscribe}
                />
              )}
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
                {premium ? null : <Button quiet label={t('subscriptionManage')} onPress={() => void run(manageSubscription)} />}
              </View>
            ) : null}
            {billingPrivacy && billingTerms ? (
              <View style={styles.legal}>
                <Pressable onPress={() => void Linking.openURL(billingTerms)} accessibilityRole="link" style={styles.legalLink}>
                  <T variant="caption" secondary style={{ textDecorationLine: 'underline' }}>
                    {t('subscriptionTerms')}
                  </T>
                </Pressable>
                <T variant="caption" secondary>
                  ·
                </T>
                <Pressable onPress={() => void Linking.openURL(billingPrivacy)} accessibilityRole="link" style={styles.legalLink}>
                  <T variant="caption" secondary style={{ textDecorationLine: 'underline' }}>
                    {t('subscriptionPrivacy')}
                  </T>
                </Pressable>
              </View>
            ) : null}

            <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.border }]}>
              {benefits.map((item) => (
                <View key={item.title} style={styles.benefit}>
                  <View style={[styles.benefitIcon, { backgroundColor: p.surfaceMuted }]}>
                    <Ionicons name={item.icon} size={20} color={p.accent} />
                  </View>
                  <View style={{ flex: 1, gap: 1 }}>
                    <T variant="label">{t(item.title)}</T>
                    <T variant="caption" secondary>
                      {t(item.body)}
                    </T>
                  </View>
                  {premium ? <Ionicons name="checkmark-circle" size={20} color={p.primary} /> : null}
                </View>
              ))}
            </View>

            {premium ? null : (
              <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.border, gap: 0, paddingVertical: 6 }]}>
                <View style={styles.compareRow}>
                  <T variant="label" style={{ flex: 1 }}>
                    {t('premiumCompareTitle')}
                  </T>
                  <T variant="caption" secondary style={styles.compareCell}>
                    {t('premiumCompareFree')}
                  </T>
                  <View style={[styles.compareCell, styles.compareTag, { backgroundImage: goldBackground }]}>
                    <T variant="caption" color={DARK_INK} style={{ fontFamily: fonts.extrabold }}>
                      {t('premiumComparePremium')}
                    </T>
                  </View>
                </View>
                {[
                  { label: t('premiumCompareAds'), free: t('premiumCompareAdsFree'), paid: t('premiumCompareAdsPremium') },
                  { label: t('premiumCompareAi'), free: '10', paid: '600' },
                ].map((row) => (
                  <View key={row.label} style={[styles.compareRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border }]}>
                    <T variant="caption" style={{ flex: 1 }}>
                      {row.label}
                    </T>
                    <T variant="caption" secondary style={styles.compareCell}>
                      {row.free}
                    </T>
                    <T variant="label" color={p.primary} style={styles.compareCell}>
                      {row.paid}
                    </T>
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>

        <View pointerEvents="none" style={[styles.statusStrip, { height: insets.top + 16 }]} />
        <Pressable
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel={t('premiumClose')}
          style={({ pressed }) => [styles.close, { top: insets.top + 6 }, pressed && styles.pressed]}
        >
          <Ionicons name="close" size={23} color={p.onHero} />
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
    backgroundImage: `linear-gradient(to bottom, rgba(10, 33, 26, 0) 65%, ${paywallPalette.background} 100%)`,
  },
  close: {
    position: 'absolute',
    end: spacing.md,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#142C25',
    borderWidth: 1,
    borderColor: '#53645A',
  },
  pressed: { opacity: 0.75 },
  content: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: 20,
    gap: 12,
    marginTop: -20,
  },
  intro: { alignItems: 'center', gap: 6, paddingHorizontal: spacing.xs, paddingBottom: spacing.sm },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 2 },
  brandText: { textTransform: 'uppercase' },
  headline: { maxWidth: 320, textAlign: 'center', fontSize: 35, lineHeight: 40, letterSpacing: -0.9 },
  center: { textAlign: 'center' },
  card: { borderRadius: 22, borderWidth: 1, padding: spacing.md, gap: 14 },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  benefitIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  compareRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 8 },
  compareCell: { width: 76, textAlign: 'center' },
  compareTag: { alignItems: 'center', borderRadius: 999, paddingVertical: 3 },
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
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#E5D0AC' },
  legal: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 12 },
  legalLink: { minHeight: 44, justifyContent: 'center' },
  statusStrip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundImage: `linear-gradient(to bottom, ${paywallPalette.background} 60%, rgba(10, 33, 26, 0) 100%)`,
  },
});
