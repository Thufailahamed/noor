/** The global prayer explorer: the Earth with its calculated prayer times, and time to move through. */
import { worldCityById } from '@noor/lifestyle';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, useWindowDimensions, View } from 'react-native';
import { fill } from '../../../src/i18n-life';
import { useStore, useT } from '../../../src/store';
import { LivingGlobe } from '../../../src/wave/globe';
import { Camera } from '../../../src/wave/globe/camera';
import { useRendering, useStillness } from '../../../src/wave/hooks';
import { LayerChips, Legend, LocalPrayerCard, ProfileLine, TimeBar } from '../../../src/wave/prayer/components';
import { useGlobalPrayerScene } from '../../../src/wave/prayer/engine';
import { resolveLayer } from '../../../src/wave/prayer/scene';
import { exploredAt, useExploredTime, useGlobeTime } from '../../../src/wave/prayer/time';
import { waveScreen } from '../../../src/wave/screen';
import { useWave } from '../../../src/wave/store';
import { wave } from '../../../src/wave/tokens';
import { NavRow, Row, SectionTitle, W, WavePage } from '../../../src/wave/ui';

function Explorer() {
  const t = useT();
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
    <WavePage title={t('gpExplorer')} lead={t('gpExplorerLead')} bindLock={scrollLock}>
      <View style={{ alignItems: 'center' }}>
        <LivingGlobe size={size} prefs={prefs} control={control} data={data} clock={clock} focusTo={focusTo} lock={lock} />
      </View>
      <Row style={{ justifyContent: 'space-between' }}>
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
      <LayerChips value={settings.layer} onChange={(next) => useWave.getState().setGlobalPrayer({ layer: next })} />
      {counts && layer !== 'none' ? (
        <W as="support" color={wave.secondary} accessibilityLiveRegion="polite">
          {layer === 'all'
            ? fill(t('gpCountFresh'), { n: counts.inside, total: counts.total })
            : fill(t('gpCountInside'), { n: counts.inside, total: counts.total }) +
              (view.upcoming && counts.approaching ? ' ' + fill(t('gpCountApproach'), { n: counts.approaching, m: view.approachMinutes }) : '')}
        </W>
      ) : null}
      <TimeBar utc={utc} exploring={exploring} playing={playing} lock={lock} />
      <Legend layer={settings.layer} />
      {place ? (
        <View style={{ borderTopWidth: 1, borderTopColor: wave.border, paddingTop: 12 }}>
          <LocalPrayerCard />
        </View>
      ) : null}
      <View>
        <SectionTitle>{t('waveExplore')}</SectionTitle>
        <NavRow icon="search-outline" title={t('gpCities')} detail={t('gpCitiesDetail')} onPress={() => router.push('/wave/prayer/cities')} />
        <NavRow icon="moon-outline" title={t('gpTahajjud')} detail={t('gpTahajjudDetail')} onPress={() => router.push('/wave/prayer/tahajjud')} />
        <NavRow icon="help-circle-outline" title={t('gpAbout')} detail={t('gpAboutDetail')} onPress={() => router.push('/wave/prayer/about')} />
        <NavRow icon="options-outline" title={t('gpSettings')} detail={t('gpSettingsDetail')} onPress={() => router.push('/wave/prayer/settings')} last />
      </View>
    </WavePage>
  );
}

export default waveScreen(Explorer, 'globalPrayer');
