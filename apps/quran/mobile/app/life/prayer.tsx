import { withJourneyTheme, JourneyCard, JourneyPage } from '../../src/journey-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { track } from '../../src/analytics/service';
import { fonts, spacing } from '@noor/design-system';
import { addDays, METHOD_INFO, SALAH } from '@noor/lifestyle';
import { adjustedNames } from '../../src/wave/prayer/place';
import { router } from 'expo-router';
import { useState, useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { fill } from '../../src/i18n-life';
import { formatDay } from '../../src/journey';
import { LinkRow, Note, useDirection } from '../../src/kit';
import {
  hijriLabel,
  placeDay,
  PRAYER_LABEL,
  useFormatTime,
  useHijri,
  useHijriToday,
  useNow,
  usePrayerDay,
  usePrayerWindow,
} from '../../src/life';
import { NextPrayerHero, NoPlace, PrayerRows, usePlaceName } from '../../src/life-ui';
import { useStore, useT } from '../../src/store';
import { Card, T, usePalette } from '../../src/ui';

const DEVICE_ZONE = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
})();

export default withJourneyTheme(Prayer);
function Prayer() {
  useEffect(() => track('prayer_times_opened'), []);
  const t = useT();
  const p = usePalette();
  const { row, rtl, align } = useDirection();
  const now = useNow(1000);
  const place = useStore((s) => s.place);
  const prayer = useStore((s) => s.prayer);
  const language = useStore((s) => s.language);
  const adhan = useStore((s) => s.adhan);
  const convert = useHijri();
  const format = useFormatTime();
  const today = placeDay(place, now);
  const [offset, setOffset] = useState(0);
  const day = addDays(today, offset);
  // Today's Hijri date turns over at Maghrib; other days are shown by their daytime date.
  const hijriToday = useHijriToday(now);
  const times = usePrayerDay(day);
  const window = usePrayerWindow(now);
  const placeName = usePlaceName();
  const notifying = SALAH.filter((n) => adhan.prayers[n].style !== 'off').length;

  if (!place) {
    return (
      <JourneyPage illustration="business" eyebrow={t('lifeSubtitle')} title={t('prayerTimes')} fallback="/life">
        <NoPlace />
      </JourneyPage>
    );
  }

  const nav = (icon: 'chevron-back' | 'chevron-forward', delta: number, label: string) => (
    <Pressable
      onPress={() => setOffset((o) => o + delta)}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={10}
      style={{ padding: 6 }}
    >
      <Ionicons name={icon} size={22} color={p.accent} />
    </Pressable>
  );

  return (
    <JourneyPage illustration="business" eyebrow={placeName} title={t('prayerTimes')} fallback="/life">
      {offset === 0 && window ? <NextPrayerHero now={now} next={window.next} current={window.current} /> : null}

      <View
        style={{
          flexDirection: row,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        {nav(rtl ? 'chevron-forward' : 'chevron-back', -1, t('yesterday'))}
        <Pressable
          onPress={() => setOffset(0)}
          accessibilityRole="button"
          style={{ alignItems: 'center', flex: 1 }}
        >
          <T variant="label">
            {offset === 0
              ? t('today')
              : formatDay(day, language, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
          </T>
          <T variant="caption" secondary>
            {hijriLabel(convert, offset === 0 ? hijriToday : day, language)}
          </T>
        </Pressable>
        {nav(rtl ? 'chevron-back' : 'chevron-forward', 1, t('tomorrow'))}
      </View>

      {times ? (
        <>
          <PrayerRows
            times={times}
            highlight={offset === 0 && window?.next.day === day ? window.next.name : null}
          />
          <Card style={{ gap: 10 }}>
            {[
              [t('prayerMidnight'), times.middleOfNight] as const,
              [t('prayerLastThird'), times.lastThird] as const,
            ].map(([label, time]) => (
              <View key={label} style={{ flexDirection: row, justifyContent: 'space-between' }}>
                <T secondary>{label}</T>
                <T
                  style={{
                    fontFamily: fonts.bold,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {format(time)}
                </T>
              </View>
            ))}
          </Card>
        </>
      ) : (
        <Card>
          <T secondary>{t('prayerLocationFailed')}</T>
        </Card>
      )}

      <JourneyCard title={t('prayerSettings')}>
        <LinkRow
          icon="location-outline"
          title={t('prayerLocation')}
          detail={placeName}
          onPress={() => router.push('/life/settings')}
        />
        <LinkRow
          icon="options-outline"
          title={t('prayerMethod')}
          detail={`${METHOD_INFO[prayer.method].name} · ${prayer.madhab === 'hanafi' ? t('prayerAsrHanafi') : t('prayerAsrStandard')}`}
          onPress={() => router.push('/life/settings')}
        />
        <LinkRow
          icon="volume-high-outline"
          title={t('adhanShort')}
          detail={notifying > 0 ? fill(t('adhanSummary'), { n: notifying }) : t('remindersSummaryOff')}
          onPress={() => router.push('/life/alerts')}
        />
      </JourneyCard>

      {place.tz && DEVICE_ZONE && place.tz !== DEVICE_ZONE ? (
        <Note icon="globe-outline">{fill(t('prayerZoneNote'), { zone: place.tz })}</Note>
      ) : null}
      {times?.polar ? (
        <Note icon="sunny-outline">{t('gpBasisPolar')}</Note>
      ) : adjustedNames(times).length ? (
        <Note icon="compass-outline">{fill(t('gpBasisNotice'), { names: adjustedNames(times).map((n) => t(PRAYER_LABEL[n])).join(', ') })}</Note>
      ) : null}
      {prayer.manual?.enabled ? <Note icon="business-outline">{t('gpManualOn')}</Note> : null}
      <Note>{t('prayerNote')}</Note>
      <T variant="caption" secondary style={{ textAlign: align }}>
        {METHOD_INFO[prayer.method].detail}
      </T>
      <View style={{ height: spacing.sm }} />
    </JourneyPage>
  );
}
