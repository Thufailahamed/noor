/** The global prayer explorer: the Earth with its calculated prayer times, and time to move through. */
import { spacing } from '@noor/design-system';
import { worldCityById } from '@noor/lifestyle';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, useWindowDimensions, View } from 'react-native';
import { fill } from '../../../src/i18n-life';
import { useStore, useT } from '../../../src/store';
import { LivingGlobe } from '../../../src/wave/globe';
import { Camera } from '../../../src/wave/globe/camera';
import { digits, useRendering, useStillness } from '../../../src/wave/hooks';
import { LayerChips, Legend, LocalPrayerCard, ProfileLine, TimeBar } from '../../../src/wave/prayer/components';
import { useGlobalPrayerScene } from '../../../src/wave/prayer/engine';
import { resolveLayer } from '../../../src/wave/prayer/scene';
import { exploredAt, useExploredTime, useGlobeTime } from '../../../src/wave/prayer/time';
import { waveScreen } from '../../../src/wave/screen';
import { useWave } from '../../../src/wave/store';
import { wave } from '../../../src/wave/tokens';
import { NavRow, Row, useArabic, W, WavePage } from '../../../src/wave/ui';
import { Eyebrow, IconTile, Panel, PanelHeader, PRAYER_TONE } from '../../../src/wave/prayer/surfaces';

const HALO = 'radial-gradient(circle at 50% 50%, #D9B97826 0%, #7774D914 42%, #05081000 70%)';

function Explorer() {
  const t = useT();
  const arabic = useArabic();
  const locale = useStore((s) => (s.language === 'ar' ? 'ar-EG' : 'en-GB'));
  const { width } = useWindowDimensions();
  const { prefs } = useRendering();
  const reduced = useStillness();
  const place = useStore((s) => s.place);
  const settings = useWave((s) => s.globalPrayer);
  const { city } = useLocalSearchParams<{ city?: string }>();
  const { utc, exploring, playing } = useGlobeTime(15_000);
  const [control] = useState(
    () => new Camera(settings.autoFocus && place ? { latitude: Math.round(place.latitude), longitude: Math.round(place.longitude) } : { latitude: 18, longitude: 39.8 }),
  );
  const { data, scene, computing, view } = useGlobalPrayerScene({ utc, playing, reduced, low: prefs.quality === 'low', busy: () => control.touching || !!control.target || Math.abs(control.vx) + Math.abs(control.vy) > 0.15 });
  const anchor = useExploredTime((s) => s.anchor);
  const clock = useMemo(() => ({ now: () => exploredAt(useExploredTime.getState()), running: playing }), [playing, anchor]);
  // Leaving the explorer returns the globe everywhere to live time.
  useEffect(() => () => useExploredTime.getState().live(), []);
  const focusTo = useMemo(() => {
    const c = city ? worldCityById(city) : undefined;
    return c ? { latitude: c.lat, longitude: c.lng, name: c.name, tz: c.tz, country: c.country, key: Date.now() } : null;
  }, [city]);
  const size = Math.min(width * 0.92, 440);
  const scrollLock = useRef<(value: boolean) => void>(() => {});
  const lock = useCallback((value: boolean) => scrollLock.current(value), []);
  const layer = resolveLayer(settings.layer);
  const counts = scene?.cities;
  return (
    <WavePage title={t('gpExplorer')} lead={t('gpExplorerLead')} identity="salah" bindLock={scrollLock}>
      <View style={{ alignItems: 'center', marginTop: -spacing.md }}>
        <View pointerEvents="none" style={{ position: 'absolute', width: size * 1.3, height: size * 1.3, top: -size * 0.15, borderRadius: size, backgroundImage: HALO }} />
        <LivingGlobe size={size} prefs={prefs} control={control} data={data} clock={clock} focusTo={focusTo} lock={lock} />
        <Row gap={8} style={{ marginTop: spacing.sm, flexWrap: 'wrap', justifyContent: 'center' }}>
          <ProfileLine />
          {computing ? (
            <Row gap={6}>
              <ActivityIndicator size="small" color={wave.secondary} />
              <W as="meta" color={wave.muted}>
                {t('gpComputing')}
              </W>
            </Row>
          ) : null}
        </Row>
      </View>
      <Panel>
        <PanelHeader icon="layers-outline" title={t('gpLayerPanel')} />
        <LayerChips value={settings.layer} onChange={(next) => useWave.getState().setGlobalPrayer({ layer: next })} />
        {counts && layer !== 'none' ? (
          <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
            <Row gap={6} style={{ alignItems: 'flex-end' }}>
              <W as="counter" color={wave.goldLight} style={{ fontSize: 34, lineHeight: 40 }}>
                {digits(counts.inside.toLocaleString(locale), arabic)}
              </W>
              <W as="support" color={wave.muted} style={{ marginBottom: 6 }}>
                {`/ ${digits(counts.total.toLocaleString(locale), arabic)}`}
              </W>
            </Row>
            <W as="support" color={wave.secondary}>
              {layer === 'all'
                ? fill(t('gpCountFresh'), { n: counts.inside, total: counts.total })
                : fill(t('gpCountInside'), { n: counts.inside, total: counts.total }) +
                  (view.upcoming && counts.approaching ? ' ' + fill(t('gpCountApproach'), { n: counts.approaching, m: view.approachMinutes }) : '')}
            </W>
          </View>
        ) : null}
      </Panel>
      <TimeBar utc={utc} exploring={exploring} playing={playing} lock={lock} />
      <Legend layer={settings.layer} />
      {place ? <LocalPrayerCard /> : null}
      <View style={{ gap: spacing.sm }}>
        <Eyebrow icon="compass-outline">{t('waveExplore')}</Eyebrow>
        <Panel padding={6} gap={0} style={{ paddingHorizontal: 14 }}>
          <NavRow lead={<IconTile icon="search-outline" />} title={t('gpCities')} detail={t('gpCitiesDetail')} onPress={() => router.push('/wave/prayer/cities')} />
          <NavRow lead={<IconTile icon="moon-outline" color={PRAYER_TONE.lastThird} />} title={t('gpTahajjud')} detail={t('gpTahajjudDetail')} onPress={() => router.push('/wave/prayer/tahajjud')} />
          <NavRow lead={<IconTile icon="help-circle-outline" color={wave.emerald} />} title={t('gpAbout')} detail={t('gpAboutDetail')} onPress={() => router.push('/wave/prayer/about')} />
          <NavRow lead={<IconTile icon="options-outline" color={wave.secondary} />} title={t('gpSettings')} detail={t('gpSettingsDetail')} onPress={() => router.push('/wave/prayer/settings')} last />
        </Panel>
      </View>
    </WavePage>
  );
}

export default waveScreen(Explorer, 'globalPrayer');
