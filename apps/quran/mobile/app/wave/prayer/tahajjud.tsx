/** Tahajjud sanctuary: the night at your place, and where the last third of the night has begun on the Earth. */
import { formatTime, nightAt } from '@noor/lifestyle';
import { router } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { fill } from '../../../src/i18n-life';
import { placeDay, useNow } from '../../../src/life';
import { countdownText } from '../../../src/life-ui';
import { useStore, useT } from '../../../src/store';
import { LivingGlobe } from '../../../src/wave/globe';
import { Camera } from '../../../src/wave/globe/camera';
import { digits, useRendering, useStillness } from '../../../src/wave/hooks';
import { Legend } from '../../../src/wave/prayer/components';
import { useGlobalPrayerScene } from '../../../src/wave/prayer/engine';
import { LAYER_COLOR } from '../../../src/wave/prayer/scene';
import { waveScreen } from '../../../src/wave/screen';
import { wave } from '../../../src/wave/tokens';
import { NavRow, SettingRow, useArabic, W, WaveButton, WavePage } from '../../../src/wave/ui';

const OVERRIDE = { layer: 'lastThird' as const, upcoming: true, approachMinutes: 30 as const };

function Tahajjud() {
  const t = useT();
  const arabic = useArabic();
  const { width } = useWindowDimensions();
  const { prefs } = useRendering();
  const reduced = useStillness();
  const place = useStore((s) => s.place);
  const prayer = useStore((s) => s.prayer);
  const language = useStore((s) => s.language);
  const reminder = useStore((s) => s.reminders.lastThird);
  // Live time only, refreshed each second for the countdown; the globe's picture is redrawn every 20 seconds.
  const now = useNow(1000);
  const minute = Math.floor(now.getTime() / 60_000);
  const [control] = useState(() => new Camera(place ? { latitude: Math.round(place.latitude), longitude: Math.round(place.longitude) } : { latitude: 18, longitude: 39.8 }));
  const scrollLock = useRef<(value: boolean) => void>(() => {});
  const lock = useCallback((value: boolean) => scrollLock.current(value), []);
  const { data, scene } = useGlobalPrayerScene({ utc: minute * 60_000, reduced, override: OVERRIDE, low: prefs.quality === 'low', busy: () => control.touching || !!control.target });
  const night = useMemo(() => (place ? nightAt(place, new Date(minute * 60_000), prayer, (d) => placeDay(place, d)) : null), [place, prayer, minute]);
  const locale = language === 'ar' ? 'ar-EG' : 'en-GB';
  const clock = (d: Date) => digits(formatTime(d, locale, place?.tz), arabic);
  const share = scene ? Math.round((100 * scene.cities.inside) / Math.max(1, scene.cities.total)) : null;
  return (
    <WavePage title={t('gpTahajjud')} lead={t('gpTahajjudLead')} identity="tahajjud" fallback="/wave/prayer" bindLock={scrollLock}>
      <View style={{ alignItems: 'center' }}>
        <LivingGlobe size={Math.min(width * 0.86, 400)} prefs={{ ...prefs, autoRotate: false }} control={control} data={data} lock={lock} />
      </View>
      {share !== null ? (
        <W as="support" color={wave.secondary} accessibilityLiveRegion="polite">
          {fill(t('gpLastThirdShare'), { p: share })}
        </W>
      ) : null}
      {night ? (
        <View style={{ gap: 8 }}>
          {night.phase === 'day' ? (
            <W as="card">{fill(t('gpLastThirdIn'), { time: digits(countdownText(now, night.night.lastThirdStart), arabic) })}</W>
          ) : (
            <>
              <W as="card" color={night.phase === 'last' ? LAYER_COLOR.lastThird : wave.text}>
                {night.phase === 'last' ? t('gpLastThirdNow') : fill(t('gpLastThirdIn'), { time: digits(countdownText(now, night.night.lastThirdStart), arabic) })}
              </W>
              <View
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={fill(t('gpNightProgress'), { p: Math.round(night.progress * 100) })}
                accessibilityValue={{ min: 0, max: 100, now: Math.round(night.progress * 100) }}
                style={{ height: 8, borderRadius: 4, backgroundColor: wave.raised, overflow: 'hidden' }}
              >
                <View style={{ position: 'absolute', left: '66.67%', right: 0, top: 0, bottom: 0, backgroundColor: `${LAYER_COLOR.lastThird}44` }} />
                <View style={{ width: `${Math.round(night.progress * 100)}%`, height: '100%', backgroundColor: LAYER_COLOR.lastThird }} />
              </View>
              <W as="meta" color={wave.secondary}>
                {fill(t('gpNightProgress'), { p: Math.round(night.progress * 100) })}
              </W>
            </>
          )}
          <W as="support" color={wave.secondary}>
            {`${fill(t('gpNightFrom'), { time: clock(night.night.lastThirdStart) })} · ${fill(t('gpNightEnds'), { time: clock(night.night.end) })}`}
          </W>
          <W as="meta" color={wave.muted}>
            {t('gpNightConvention')}
          </W>
        </View>
      ) : null}
      <W color={wave.ivory}>{t('gpTahajjudHadith')}</W>
      <SettingRow
        title={t('gpRemindMe')}
        body={t('gpLastThirdReminderBody')}
        value={reminder.enabled}
        onChange={(enabled) => {
          const { reminders, update } = useStore.getState();
          update({ reminders: { ...reminders, lastThird: { ...reminders.lastThird, enabled } } });
        }}
      />
      <WaveButton icon="moon-outline" label={t('gpBeginSanctuary')} onPress={() => router.push('/wave/waves/tahajjud')} />
      <Legend layer="lastThird" />
      <NavRow icon="help-circle-outline" title={t('gpAbout')} detail={t('gpAboutDetail')} onPress={() => router.push('/wave/prayer/about')} last />
    </WavePage>
  );
}

export default waveScreen(Tahajjud, 'globalPrayer');
