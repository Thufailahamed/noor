/** Tahajjud sanctuary: the night at your place, and where the last third of the night has begun on the Earth. */
import { fonts } from '@noor/design-system';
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
import { digits, useRendering, useStillness, useWaveDirection } from '../../../src/wave/hooks';
import { Legend } from '../../../src/wave/prayer/components';
import { useGlobalPrayerScene } from '../../../src/wave/prayer/engine';
import { LAYER_COLOR } from '../../../src/wave/prayer/scene';
import { waveScreen } from '../../../src/wave/screen';
import { wave } from '../../../src/wave/tokens';
import { NavRow, Row, SettingRow, useArabic, W, WaveButton, WavePage } from '../../../src/wave/ui';
import { Badge, Footnote, IconTile, Panel, PanelHeader, PRAYER_TONE } from '../../../src/wave/prayer/surfaces';
import type { StringKey } from '../../../src/i18n';

const HALO = 'radial-gradient(circle at 50% 50%, #9A7CFF2E 0%, #6E6BF214 42%, #05070F00 70%)';
const PHASE_LABEL = { day: 'gpNightDay', first: 'gpNightFirst', second: 'gpNightSecond', last: 'gpNightLast' } as const satisfies Record<string, StringKey>;

const OVERRIDE = { layer: 'lastThird' as const, upcoming: true, approachMinutes: 30 as const };

function Tahajjud() {
  const t = useT();
  const arabic = useArabic();
  const { width } = useWindowDimensions();
  const { row } = useWaveDirection();
  const size = Math.min(width * 0.86, 400);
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
  const pct = night ? Math.round(night.progress * 100) : 0;
  return (
    <WavePage title={t('gpTahajjud')} lead={t('gpTahajjudLead')} identity="tahajjud" fallback="/wave/prayer" bindLock={scrollLock}>
      <View style={{ alignItems: 'center' }}>
        <View pointerEvents="none" style={{ position: 'absolute', width: size * 1.35, height: size * 1.35, top: -size * 0.175, borderRadius: size, backgroundImage: HALO }} />
        <LivingGlobe size={size} prefs={{ ...prefs, autoRotate: false }} control={control} data={data} lock={lock} />
      </View>
      {share !== null ? (
        <Panel glow={LAYER_COLOR.lastThird}>
          <Row gap={14}>
            <W as="counter" color={PRAYER_TONE.lastThird} style={{ fontSize: 44, lineHeight: 50 }}>
              {digits(`${share}%`, arabic)}
            </W>
            <W as="support" color={wave.secondary} style={{ flex: 1 }} accessibilityLiveRegion="polite">
              {fill(t('gpLastThirdShare'), { p: share })}
            </W>
          </Row>
        </Panel>
      ) : null}
      {night ? (
        <Panel glow={LAYER_COLOR.lastThird} gap={16}>
          <PanelHeader icon="moon-outline" color={PRAYER_TONE.lastThird} title={t('gpNightArc')} trailing={<Badge label={t(PHASE_LABEL[night.phase])} color={PRAYER_TONE.lastThird} dot />} />
          {night.phase === 'last' ? (
            <W as="section" color={PRAYER_TONE.lastThird}>
              {t('gpLastThirdNow')}
            </W>
          ) : (
            <View style={{ gap: 2 }}>
              <W as="meta" color={wave.muted}>
                {fill(t('gpLastThirdIn'), { time: '' }).trim()}
              </W>
              <W as="counter" color={wave.text} style={{ fontSize: 46, lineHeight: 52 }} accessibilityLabel={fill(t('gpLastThirdIn'), { time: countdownText(now, night.night.lastThirdStart) })}>
                {digits(countdownText(now, night.night.lastThirdStart), arabic)}
              </W>
            </View>
          )}
          {night.phase !== 'day' ? (
            <View style={{ gap: 10 }}>
              <View
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={fill(t('gpNightProgress'), { p: pct })}
                accessibilityValue={{ min: 0, max: 100, now: pct }}
                style={{ height: 10, borderRadius: 5, backgroundColor: '#FFFFFF10', flexDirection: row, overflow: 'hidden' }}
              >
                <View style={{ position: 'absolute', [arabic ? 'right' : 'left']: '66.67%', [arabic ? 'left' : 'right']: 0, top: 0, bottom: 0, backgroundColor: `${LAYER_COLOR.lastThird}33` }} />
                <View style={{ width: `${pct}%`, height: '100%', borderRadius: 5, backgroundImage: `linear-gradient(${arabic ? 270 : 90}deg, #222448 0%, ${LAYER_COLOR.isha} 55%, ${LAYER_COLOR.lastThird} 100%)`, boxShadow: `0px 0px 12px ${LAYER_COLOR.lastThird}88` }} />
                <View style={{ position: 'absolute', [arabic ? 'right' : 'left']: '33.33%', width: 1, top: 0, bottom: 0, backgroundColor: '#FFFFFF33' }} />
                <View style={{ position: 'absolute', [arabic ? 'right' : 'left']: '66.67%', width: 1, top: 0, bottom: 0, backgroundColor: '#FFFFFF55' }} />
              </View>
              <W as="meta" color={wave.secondary}>
                {fill(t('gpNightProgress'), { p: pct })}
              </W>
            </View>
          ) : null}
          <View style={{ flexDirection: row, gap: 8 }}>
            {[
              { label: t('maghrib'), time: night.night.start, color: PRAYER_TONE.maghrib },
              { label: t('gpLayerLastThird'), time: night.night.lastThirdStart, color: PRAYER_TONE.lastThird },
              { label: t('fajr'), time: night.night.end, color: PRAYER_TONE.fajr },
            ].map((m) => (
              <View key={m.label} accessible accessibilityLabel={`${m.label} ${clock(m.time)}`} style={{ flex: 1, gap: 3, padding: 10, borderRadius: 14, backgroundColor: '#FFFFFF06', borderWidth: 1, borderColor: '#FFFFFF10' }}>
                <W as="meta" color={m.color} style={{ fontFamily: fonts.bold }} numberOfLines={1} adjustsFontSizeToFit>
                  {m.label}
                </W>
                <W as="card" style={{ fontVariant: ['tabular-nums'] }}>
                  {clock(m.time)}
                </W>
              </View>
            ))}
          </View>
          <Footnote icon="information-circle-outline">{t('gpNightConvention')}</Footnote>
        </Panel>
      ) : null}
      <Panel glow={LAYER_COLOR.lastThird} padding={22}>
        <W accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ fontFamily: fonts.displayItalic, fontSize: 64, lineHeight: 52, color: `${PRAYER_TONE.lastThird}88`, height: 36 }}>
          {arabic ? '\u201D' : '\u201C'}
        </W>
        <W color={wave.ivory} style={arabic ? { fontSize: 17, lineHeight: 30 } : { fontFamily: fonts.displayItalic, fontSize: 21, lineHeight: 29 }}>
          {t('gpTahajjudHadith')}
        </W>
      </Panel>
      <Panel glow={wave.indigo} padding={6} gap={0} style={{ paddingHorizontal: 16 }}>
        <SettingRow
          title={t('gpRemindMe')}
          body={t('gpLastThirdReminderBody')}
          value={reminder.enabled}
          onChange={(enabled) => {
            const { reminders, update } = useStore.getState();
            update({ reminders: { ...reminders, lastThird: { ...reminders.lastThird, enabled } } });
          }}
          last
        />
      </Panel>
      <WaveButton icon="moon-outline" label={t('gpBeginSanctuary')} onPress={() => router.push('/wave/waves/tahajjud')} />
      <Legend layer="lastThird" />
      <Panel padding={6} gap={0} style={{ paddingHorizontal: 14 }}>
        <NavRow lead={<IconTile icon="help-circle-outline" color={wave.emerald} />} title={t('gpAbout')} detail={t('gpAboutDetail')} onPress={() => router.push('/wave/prayer/about')} last />
      </Panel>
    </WavePage>
  );
}

export default waveScreen(Tahajjud, 'globalPrayer');
