import { radius, spacing } from '@noor/design-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Image, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import {
  AdsConsent,
  AdsConsentPrivacyOptionsRequirementStatus,
  BannerAd,
  BannerAdSize,
  NativeAd,
  NativeAdView,
  NativeAsset,
  NativeAdEventType,
  NativeAssetType,
  NativeMediaView,
} from 'react-native-google-mobile-ads';
import { useFocusEffect } from 'expo-router';
import { useSuppressSubscriptionAds } from '../billing';
import { LinkRow } from '../kit';
import { offerPremium, premiumOffered } from '../premium-prompt';
import { useStore, useT } from '../store';
import { Button, Card, T, usePalette } from '../ui';
import { AD_UNITS } from './config';
import { markAdActivity, useInlineAds, watchForAdFree } from './service';
import { useAdState } from './state';

/**
 * A native ad styled as one of the app's own cards, labelled "Sponsored", for list style screens (Home, Learn,
 * Journey). Takes no space until an ad has loaded, so a failed request leaves no gap. Never place it on a screen
 * that shows Quran text or plays audio. Development builds skip the first-day grace so the slot can be seen;
 * they only ever serve Google's test ads.
 *
 * `unit`: which native ad unit to request; a page's second card uses its own so each can be measured.
 * `refreshAfterMs`: when the screen is shown again (tab focus or the app returning to the foreground) and the ad
 * on it is at least this old, a fresh one is fetched. The old ad stays on screen until the new one arrives, so
 * the card never blinks or jumps, and a hidden screen never fetches.
 */
export function AdSlot({
  refreshAfterMs,
  unit = 'native',
}: { refreshAfterMs?: number; unit?: 'native' | 'nativeHomeLower' } = {}) {
  const t = useT();
  const p = usePalette();
  const premium = useSuppressSubscriptionAds();
  const allowed = useInlineAds() || (__DEV__ && !premium);
  const [ad, setAd] = useState<NativeAd | null>(null);
  const [round, setRound] = useState(0);
  const loadedAt = useRef(0);
  const shown = useRef<NativeAd | null>(null);
  const focused = useRef(false);

  useEffect(() => {
    if (!allowed) {
      setAd(null);
      return;
    }
    let live = true;
    NativeAd.createForAdRequest(AD_UNITS[unit])
      .then((next) => {
        if (!live) return next.destroy();
        loadedAt.current = Date.now();
        next.addAdEventListener(NativeAdEventType.CLICKED, markAdActivity);
        setAd(next);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [allowed, round, unit]);

  // Free the ad that was replaced only after its successor has rendered; free the last one on unmount.
  useEffect(() => {
    const previous = shown.current;
    shown.current = ad;
    if (previous && previous !== ad) previous.destroy();
  }, [ad]);
  useEffect(() => () => shown.current?.destroy(), []);

  const refreshIfStale = useCallback(() => {
    if (!refreshAfterMs || !loadedAt.current || !focused.current) return;
    if (Date.now() - loadedAt.current >= refreshAfterMs) {
      loadedAt.current = 0; // one request at a time
      setRound((n) => n + 1);
    }
  }, [refreshAfterMs]);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      refreshIfStale();
      return () => {
        focused.current = false;
      };
    }, [refreshIfStale]),
  );
  useEffect(() => {
    if (!refreshAfterMs) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshIfStale();
    });
    return () => sub.remove();
  }, [refreshAfterMs, refreshIfStale]);

  if (!allowed || !ad) return null;
  return (
    <NativeAdView nativeAd={ad} style={[styles.card, { backgroundColor: p.surface, borderColor: p.border }]}>
      <View style={styles.top}>
        <View style={[styles.badge, { backgroundColor: p.surfaceMuted }]}>
          <T variant="caption" secondary style={styles.badgeText}>
            {t('adLabel')}
          </T>
        </View>
        {ad.advertiser ? (
          <NativeAsset assetType={NativeAssetType.ADVERTISER}>
            <T variant="caption" secondary numberOfLines={1} style={{ flex: 1 }}>
              {ad.advertiser}
            </T>
          </NativeAsset>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {premiumOffered ? (
          <Pressable onPress={() => offerPremium('ads')} accessibilityRole="button" hitSlop={10}>
            <T variant="caption" color={p.accent} style={styles.removeAds}>
              {t('premiumRemoveAds')}
            </T>
          </Pressable>
        ) : null}
      </View>
      {ad.mediaContent?.hasVideoContent || ad.images?.length ? (
        <NativeMediaView resizeMode="cover" style={styles.media} />
      ) : null}
      <View style={styles.row}>
        {ad.icon ? (
          <NativeAsset assetType={NativeAssetType.ICON}>
            <Image source={{ uri: ad.icon.url }} style={styles.icon} />
          </NativeAsset>
        ) : null}
        <View style={{ flex: 1, gap: 2 }}>
          <NativeAsset assetType={NativeAssetType.HEADLINE}>
            <T variant="label" numberOfLines={2}>
              {ad.headline}
            </T>
          </NativeAsset>
          {ad.body ? (
            <NativeAsset assetType={NativeAssetType.BODY}>
              <T variant="caption" secondary numberOfLines={2}>
                {ad.body}
              </T>
            </NativeAsset>
          ) : null}
        </View>
      </View>
      {ad.callToAction ? (
        <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
          <View style={[styles.cta, { backgroundColor: p.primary }]}>
            <T variant="label" color={p.onPrimary}>
              {ad.callToAction}
            </T>
          </View>
        </NativeAsset>
      ) : null}
    </NativeAdView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, padding: spacing.md, gap: spacing.sm, overflow: 'hidden' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 11 },
  removeAds: { fontSize: 12, textDecorationLine: 'underline' },
  media: { width: '100%', aspectRatio: 1.91, borderRadius: radius.md, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 44, height: 44, borderRadius: 10 },
  cta: { borderRadius: radius.pill, paddingVertical: 12, alignItems: 'center' },
});

/** Rewarded opt in: one video for a few ad free hours. The reader's choice, so it can be offered openly. */
export function AdFreeCard() {
  const t = useT();
  const p = usePalette();
  const language = useStore((s) => s.language);
  const until = useAdState((s) => s.adFreeUntil);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const active = until > Date.now();
  const watch = async () => {
    setBusy(true);
    setNote(null);
    const result = await watchForAdFree();
    setBusy(false);
    if (result === 'rewarded') setNote(t('adFreeThanks'));
    else if (result === 'unavailable') setNote(t('adFreeUnavailable'));
  };
  return (
    <Card style={{ gap: spacing.sm }}>
      <T variant="label">{t('adFreeTitle')}</T>
      <T variant="caption" secondary>
        {active
          ? `${t('adFreeActive')} ${new Date(until).toLocaleTimeString(language === 'ar' ? 'ar' : 'en', { hour: 'numeric', minute: '2-digit' })}`
          : t('adFreeBody')}
      </T>
      <Button label={busy ? t('adFreeLoading') : t('adFreeButton')} onPress={() => (busy ? undefined : void watch())} />
      {note ? (
        <T variant="caption" secondary style={{ color: p.textSecondary }}>
          {note}
        </T>
      ) : null}
    </Card>
  );
}

/** Lets a reader reopen the consent form (required where consent rules apply). */
export function AdPrivacyRow() {
  const t = useT();
  const [note, setNote] = useState<string | null>(null);
  return (
    <LinkRow
      icon="shield-checkmark-outline"
      title={t('adPrivacy')}
      detail={note ?? undefined}
      onPress={async () => {
        try {
          const info = await AdsConsent.getConsentInfo();
          if (info.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED) {
            await AdsConsent.showPrivacyOptionsForm();
          } else setNote(t('adPrivacyUnavailable'));
        } catch {
          setNote(t('adPrivacyUnavailable'));
        }
      }}
    />
  );
}

/**
 * An anchored adaptive banner housed in the docked tab bar, on a rounded card inset from the edges. Collapses
 * to nothing until an ad loads, and again if one fails, so the bar never carries an empty strip. Development
 * builds skip the first-day grace so the slot can be seen; they only ever serve Google's test ads.
 */
export function DockedBanner() {
  const premium = useSuppressSubscriptionAds();
  const allowed = useInlineAds() || (__DEV__ && !premium);
  const { width } = useWindowDimensions();
  const [loaded, setLoaded] = useState(false);
  if (!allowed) return null;
  return (
    <View style={[bannerStyles.wrap, !loaded && bannerStyles.hidden]}>
      <View style={bannerStyles.card}>
        <BannerAd
          unitId={AD_UNITS.banner}
          size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
          width={width - 24}
          onAdLoaded={() => setLoaded(true)}
          onAdFailedToLoad={() => setLoaded(false)}
          onAdClicked={markAdActivity}
        />
      </View>
    </View>
  );
}

const bannerStyles = StyleSheet.create({
  wrap: { paddingHorizontal: 12, paddingTop: 12 },
  card: {
    alignItems: 'center',
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(229, 208, 172, 0.35)',
  },
  hidden: { height: 0, paddingTop: 0, overflow: 'hidden' },
});
