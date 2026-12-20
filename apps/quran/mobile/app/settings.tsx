import { router } from 'expo-router';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { LinkRow, Toggle, useDirection } from '../src/kit';
import { useStore, useT } from '../src/store';
import { AdFreeCard, AdPrivacyRow } from '../src/ads/components';
import { setAnalyticsEnabled } from '../src/analytics/service';
import { useAnalytics } from '../src/analytics/state';
import { Children, type ReactNode } from 'react';
import { JourneyPage, withJourneyTheme } from '../src/journey-ui';
import { Card, T, usePalette } from '../src/ui';
import { usePremium } from '../src/billing';
import { premiumOffered } from '../src/premium-prompt';
import { PremiumCard } from '../src/premium-sheet';

/** Everything that changes how the app behaves, in one place. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  const p = usePalette();
  const { row, align, rtl } = useDirection();
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: row, alignItems: 'center', gap: 10, paddingHorizontal: 6 }}>
        <View style={{ height: 8, width: 8, backgroundColor: '#CEA35B', transform: [{ rotate: '45deg' }] }} />
        <T
          variant="title"
          color={p.primary}
          style={{
            textAlign: align,
            ...(!rtl && { fontFamily: 'CormorantGaramond_700Bold', fontSize: 24, lineHeight: 29 }),
          }}
        >
          {title}
        </T>
        <View style={{ height: 1, flex: 1, backgroundColor: p.border }} />
      </View>
      <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
        {Children.toArray(children).map((child, index) => (
          <View key={index}>
            {index > 0 && (
              <View
                style={{ height: StyleSheet.hairlineWidth, backgroundColor: p.border, marginHorizontal: 16 }}
              />
            )}
            {child}
          </View>
        ))}
      </Card>
    </View>
  );
}

function Settings() {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const language = useStore((s) => s.language);
  const account = useStore((s) => s.account);
  const premium = usePremium();
  const place = useStore((s) => s.place);
  const streaksEnabled = useStore((s) => s.streaksEnabled);
  const update = useStore((s) => s.update);
  const analyticsEnabled = useAnalytics((s) => s.enabled);

  const chooseLanguage = (next: 'en' | 'ar') => {
    if (next === language) return;
    update({ language: next });
    I18nManager.allowRTL(next === 'ar');
    I18nManager.forceRTL(next === 'ar');
  };

  return (
    <JourneyPage illustration="settings" fallback="/home" eyebrow={t('settingsSubtitle')} title={t('settings')}>
      <View style={{ gap: 10 }}>
        <LinkRow
          icon="person-circle-outline"
          title={t('account')}
          detail={account ? account.email : t('accountSubtitle')}
          onPress={() => router.push('/account')}
        />
        {premiumOffered && premium ? (
          <LinkRow
            icon="diamond-outline"
            title={t('subscriptionTitle')}
            detail={t('subscriptionActive')}
            onPress={() => router.push('/subscription')}
          />
        ) : (
          <PremiumCard />
        )}
      </View>
      <Card style={{ gap: 8, paddingVertical: 12 }}>
        <View
          style={{
            flexDirection: row,
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <T variant="label" style={{ textAlign: align }}>
            {t('language')}
          </T>
          <View
            accessibilityRole="radiogroup"
            style={{ flexDirection: row, backgroundColor: p.surfaceMuted, padding: 3, borderRadius: 28 }}
          >
            {(['en', 'ar'] as const).map((code) => {
              const selected = language === code;
              return (
                <Pressable
                  key={code}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => chooseLanguage(code)}
                  style={({ pressed }) => ({
                    minWidth: 80,
                    minHeight: 44,
                    paddingHorizontal: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 24,
                    backgroundColor: selected ? p.primary : 'transparent',
                    opacity: pressed ? 0.75 : 1,
                  })}
                >
                  <T variant="label" color={selected ? p.onPrimary : p.text}>
                    {code === 'en' ? 'English' : 'العربية'}
                  </T>
                </Pressable>
              );
            })}
          </View>
        </View>
        <T variant="caption" secondary style={{ textAlign: align }}>
          {t('languageNote')}
        </T>
      </Card>
      <Group title={t('quran')}>
        <LinkRow
          grouped
          icon="book-outline"
          title={t('readerSettings')}
          detail={t('readerSettingsBody')}
          onPress={() => router.push('/reader-settings')}
        />
        <LinkRow
          grouped
          icon="albums-outline"
          title={t('library')}
          detail={t('librarySubtitle')}
          onPress={() => router.push('/library')}
        />
        <LinkRow
          grouped
          icon="language-outline"
          title={t('translations')}
          detail={t('translationsSubtitle')}
          onPress={() => router.push('/translations')}
        />
        <LinkRow
          grouped
          icon="mic-outline"
          title={t('reciters')}
          detail={t('recitersSubtitle')}
          onPress={() => router.push('/reciters')}
        />
      </Group>
      <Group title={t('settingsDaily')}>
        <LinkRow
          grouped
          icon="location-outline"
          title={t('prayerTimes')}
          detail={place ? place.name : t('prayerSettingsShort')}
          onPress={() => router.push('/life/settings')}
        />
        <LinkRow
          grouped
          icon="notifications-outline"
          title={t('reminders')}
          onPress={() => router.push('/journey/reminders')}
        />
        <View style={{ padding: 16 }}>
          <Toggle
            icon="flame-outline"
            label={t('streaksShow')}
            body={t('streaksBody')}
            value={streaksEnabled}
            onChange={(v) => update({ streaksEnabled: v })}
          />
        </View>
      </Group>
      <Group title={t('settingsPrivacy')}>
        <View style={{ padding: 16 }}>
          <Toggle
            icon="stats-chart-outline"
            label={t('analyticsShare')}
            body={t('analyticsBody')}
            value={analyticsEnabled}
            onChange={setAnalyticsEnabled}
          />
        </View>
      </Group>

      {premium ? null : <AdFreeCard />}
      <AdPrivacyRow />
    </JourneyPage>
  );
}

export default withJourneyTheme(Settings);
