import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePremium } from './billing';
import type { StringKey } from './i18n';
import { DARK_INK } from './kit';
import { premiumOffered, usePremiumPrompt, type PromptReason } from './premium-prompt';
import { useT } from './store';
import { Button, T, goldBackground, heroBackground, softShadow, usePalette, type IconName } from './ui';

const copy: Record<PromptReason, { title: StringKey; body: StringKey }> = {
  auto: { title: 'premiumPromptTitle', body: 'premiumPromptBody' },
  ads: { title: 'premiumPromptAdsTitle', body: 'premiumPromptAdsBody' },
  ai: { title: 'premiumPromptAiTitle', body: 'premiumPromptAiBody' },
  welcome: { title: 'premiumWelcomeTitle', body: 'premiumWelcomeBody' },
};

const perks: { icon: IconName; key: StringKey }[] = [
  { icon: 'ban-outline', key: 'premiumBenefitAdsTitle' },
  { icon: 'sparkles-outline', key: 'premiumBenefitAiTitle' },
  { icon: 'phone-portrait-outline', key: 'premiumBenefitSyncTitle' },
];

/** The gold medal used on the paywall, the sheet and the promo card. */
export function PremiumMedal({ size = 64 }: { size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundImage: goldBackground,
        boxShadow: '0px 10px 26px rgba(198, 156, 88, 0.45)',
        borderWidth: 2,
        borderColor: 'rgba(255, 244, 222, 0.7)',
      }}
    >
      <Ionicons name="diamond" size={size * 0.46} color={DARK_INK} />
    </View>
  );
}

/** The bottom sheet that offers Premium, or thanks someone who just bought it. Mounted once in the root layout. */
export function PremiumSheet() {
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const reason = usePremiumPrompt((s) => s.reason);
  const close = usePremiumPrompt((s) => s.close);
  const premium = usePremium();
  const path = usePathname();

  // An offer has no place once Premium is active or the paywall itself is open.
  const stale = reason !== null && reason !== 'welcome' && (premium || path === '/subscription');
  useEffect(() => {
    if (stale) close();
  }, [stale, close]);

  if (!reason || stale) return null;
  const welcome = reason === 'welcome';
  const text = copy[reason];
  const seePlans = () => {
    close();
    router.push('/subscription');
  };

  return (
    <Modal transparent animationType="slide" visible onRequestClose={close} statusBarTranslucent>
      <Pressable style={styles.scrim} onPress={close} accessibilityLabel={t('premiumClose')} />
      <View style={[styles.sheet, { backgroundColor: p.surface, paddingBottom: insets.bottom + spacing.md, boxShadow: softShadow(p) }]}>
        <View style={[styles.hero, { backgroundImage: heroBackground(p) }]}>
          <View style={[styles.ring, { width: 220, height: 220, borderRadius: 110 }]} />
          <View style={[styles.ring, { width: 300, height: 300, borderRadius: 150 }]} />
          <Pressable onPress={close} accessibilityRole="button" accessibilityLabel={t('premiumClose')} hitSlop={12} style={styles.close}>
            <Ionicons name="close" size={20} color={p.onHero} />
          </Pressable>
          <PremiumMedal size={72} />
          <T variant="eyebrow" color={p.accentSoft} style={{ textTransform: 'uppercase', marginTop: spacing.sm }}>
            {t('subscriptionTitle')}
          </T>
          <T variant="headline" color={p.onHero} style={{ textAlign: 'center' }}>
            {t(text.title)}
          </T>
        </View>
        <View style={styles.body}>
          <T secondary style={{ textAlign: 'center' }}>
            {t(text.body)}
          </T>
          {welcome ? null : (
            <View style={{ gap: 10, marginTop: spacing.xs }}>
              {perks.map((perk) => (
                <View key={perk.key} style={styles.perk}>
                  <View style={[styles.perkIcon, { backgroundColor: p.surfaceMuted }]}>
                    <Ionicons name={perk.icon} size={17} color={p.accent} />
                  </View>
                  <T variant="label" style={{ flex: 1 }}>
                    {t(perk.key)}
                  </T>
                  <Ionicons name="checkmark-circle" size={20} color={p.primary} />
                </View>
              ))}
            </View>
          )}
          <View style={{ gap: 4, marginTop: spacing.sm }}>
            {welcome ? (
              <Button tone="gold" label={t('premiumContinue')} onPress={close} />
            ) : (
              <>
                <Button tone="gold" icon="arrow-forward" label={t('premiumSeePlans')} onPress={seePlans} />
                <Button quiet label={t('premiumNotNow')} onPress={close} />
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** A promo card for free readers that opens the paywall. Renders nothing for Premium members. */
export function PremiumCard() {
  const t = useT();
  const p = usePalette();
  const premium = usePremium();
  if (!premiumOffered || premium) return null;
  return (
    <Pressable
      onPress={() => router.push('/subscription')}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, { backgroundImage: heroBackground(p), boxShadow: softShadow(p) }, pressed && { opacity: 0.9 }]}
    >
      <View style={[styles.ring, { width: 180, height: 180, borderRadius: 90, right: -50, top: -60 }]} />
      <PremiumMedal size={48} />
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="title" color={p.onHero} style={{ fontFamily: fonts.extrabold }}>
          {t('premiumCardTitle')}
        </T>
        <T variant="caption" color={p.onHeroSecondary}>
          {t('premiumCardBody')}
        </T>
      </View>
      <View style={[styles.cardGo, { backgroundImage: goldBackground }]}>
        <Ionicons name="chevron-forward" size={18} color={DARK_INK} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(8, 20, 15, 0.55)' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  hero: {
    alignItems: 'center',
    gap: 4,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
    overflow: 'hidden',
  },
  ring: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(229, 208, 172, 0.16)' },
  close: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(249, 244, 236, 0.12)',
  },
  body: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  perkIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: spacing.md,
    borderRadius: 22,
    overflow: 'hidden',
  },
  cardGo: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
