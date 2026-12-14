import { router } from 'expo-router';
import { I18nManager, View } from 'react-native';
import { Chips, LinkRow, Note, SectionCard, SubScreen, Toggle } from '../src/kit';
import { useStore, useT } from '../src/store';
import { AdFreeCard, AdPrivacyRow } from '../src/ads/components';
import { setAnalyticsEnabled } from '../src/analytics/service';
import { useAnalytics } from '../src/analytics/state';
import { Card } from '../src/ui';
import { usePremium } from '../src/billing';
import { premiumOffered } from '../src/premium-prompt';
import { PremiumCard } from '../src/premium-sheet';

/** Everything that changes how the app behaves, in one place. */
export default function Settings() {
  const t = useT();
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
    <SubScreen eyebrow={t('settingsSubtitle')} title={t('settings')}>
      <SectionCard title={t('language')}>
        <Chips
          options={[
            { key: 'en' as const, label: 'English' },
            { key: 'ar' as const, label: 'العربية' },
          ]}
          value={language}
          onChange={chooseLanguage}
        />
        <Note>{t('languageNote')}</Note>
      </SectionCard>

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
        <LinkRow icon="book-outline" title={t('readerSettings')} detail={t('readerSettingsBody')} onPress={() => router.push('/reader-settings')} />
        <LinkRow icon="albums-outline" title={t('library')} detail={t('librarySubtitle')} onPress={() => router.push('/library')} />
        <LinkRow icon="language-outline" title={t('translations')} detail={t('translationsSubtitle')} onPress={() => router.push('/translations')} />
        <LinkRow icon="mic-outline" title={t('reciters')} detail={t('recitersSubtitle')} onPress={() => router.push('/reciters')} />
        <LinkRow
          icon="location-outline"
          title={t('prayerTimes')}
          detail={place ? place.name : t('prayerSettingsShort')}
          onPress={() => router.push('/life/settings')}
        />
        <LinkRow icon="notifications-outline" title={t('reminders')} onPress={() => router.push('/journey/reminders')} />
      </View>

      <Card>
        <Toggle
          icon="flame-outline"
          label={t('streaksShow')}
          body={t('streaksBody')}
          value={streaksEnabled}
          onChange={(v) => update({ streaksEnabled: v })}
        />
      </Card>

      <Card>
        <Toggle
          icon="stats-chart-outline"
          label={t('analyticsShare')}
          body={t('analyticsBody')}
          value={analyticsEnabled}
          onChange={setAnalyticsEnabled}
        />
      </Card>

      {premium ? null : <AdFreeCard />}
      <AdPrivacyRow />
    </SubScreen>
  );
}
