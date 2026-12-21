/** The Living Globe: NOOR Wave's first screen. */
import { spacing } from '@noor/design-system';
import { router, type Href } from 'expo-router';
import { memo, useCallback, useRef, useState, useMemo, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { placeDay, prayerLabel, useFormatTime, useNow, usePrayerWindow } from '../../src/life';
import { countdownText } from '../../src/life-ui';
import { Sheet } from '../../src/reader-ui';
import { useStore, useT } from '../../src/store';
import { TAB_BAR_SPACE, type IconName } from '../../src/ui';
import { waveEnabled, flagState, type WaveFlag } from '../../src/wave/flags';
import { LivingGlobe, Stars, SkyTransition } from '../../src/wave/globe';
import type { GlobeHandle } from '../../src/wave/globe/contract';
import { useStillness, digits, useOffline, useRendering, useScheduler } from '../../src/wave/hooks';
import { FeaturedWave, Presence, SessionStrip, useBegin } from '../../src/wave/parts';
import { featuredWave } from '../../src/wave/schedule';
import { waveScreen } from '../../src/wave/screen';
import { useWave } from '../../src/wave/store';
import { wave } from '../../src/wave/tokens';
import {
  Glyph,
  NavRow,
  Notice,
  Row,
  SampleBanner,
  SectionTitle,
  SettingRow,
  useArabic,
  W,
  WaveButton,
  WaveIconButton,
} from '../../src/wave/ui';
import type { StringKey } from '../../src/i18n';

import { Camera } from '../../src/wave/globe/camera';
import type { Inspection } from '../../src/wave/dev/inspector';
import { GLOBE_THEMES } from '../../src/wave/themes';
import { Choices } from '../../src/wave/ui';
import { LayerChips, Legend, LocalPrayerCard } from '../../src/wave/prayer/components';
import { useGlobalPrayerScene } from '../../src/wave/prayer/engine';
import { useParticipation, usePresenceView, type Freshness } from '../../src/wave/presence';
import { PresenceLayerControls } from '../../src/wave/presence/components';
import type { Beacon, GlobeData } from '../../src/wave/globe/contract';

/**
 * Adds participation beacons to the globe's data. The renderer fades beacons out at `expiresAt`, so an outdated
 * picture disappears by itself at its maximum age even if nothing else changes.
 */
function withPresence(base: GlobeData | undefined, beacons: readonly Beacon[], freshness: Freshness | null, maxAgeMs = 10 * 60_000): GlobeData | undefined {
  if (!beacons.length) return base;
  const expiresAt = freshness === 'live' ? Date.now() + maxAgeMs : Date.now() + 60_000;
  return { ...base, beacons, threshold: 20, expiresAt };
}
const Inspector = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro strips the fixture module from release builds.
    (require('../../src/wave/dev/inspector') as typeof import('../../src/wave/dev/inspector')).Inspector
  : null;

const PLACES: readonly { flag: WaveFlag; icon: IconName; title: StringKey; detail: StringKey; href: Href }[] = [
  { flag: 'globalPrayer', icon: 'globe-outline', title: 'gpExplorer', detail: 'gpExplorerDetail', href: '/wave/prayer' },
  { flag: 'globalPrayer', icon: 'moon-outline', title: 'gpTahajjud', detail: 'gpTahajjudDetail', href: '/wave/prayer/tahajjud' },
  { flag: 'worshipWaves', icon: 'radio-outline', title: 'waveWaves', detail: 'waveWavesDetail', href: '/wave/waves' },
  { flag: 'lanternCircles', icon: 'bonfire-outline', title: 'waveCircles', detail: 'waveCirclesDetail', href: '/wave/circles' },
  { flag: 'duaRipples', icon: 'hand-left-outline', title: 'waveDuas', detail: 'waveDuasDetail', href: '/wave/duas' },
  { flag: 'seasons', icon: 'calendar-outline', title: 'waveSeasons', detail: 'waveSeasonsDetail', href: '/wave/seasons' },
  { flag: 'journey', icon: 'trail-sign-outline', title: 'waveJourney', detail: 'waveJourneyDetail', href: '/wave/journey' },
  { flag: 'wave', icon: 'settings-outline', title: 'waveSettings', detail: 'waveSettingsDetail', href: '/wave/settings' },
];

function Globe() {
  const t = useT();
  const arabic = useArabic();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // Seconds are only needed while a countdown is on screen.
  const now = useNow(1000);
  const minute = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
  const scheduler = useScheduler();
  const lead = featuredWave(scheduler, now);
  const place = useStore((s) => s.place);
  const next = usePrayerWindow(minute)?.next;
  const time = useFormatTime();
  const { prefs, theme } = useRendering();
  const reduced = useStillness();
  const [control] = useState(
    () =>
      new Camera(
        place ? { latitude: Math.round(place.latitude), longitude: Math.round(place.longitude) } : { latitude: 18, longitude: 39.8 },
      ),
  );
  // Touching the globe only has to stop the page scrolling. Keeping that state inside LockableScroll means a touch
  // no longer re-renders this whole screen (and the globe with it) just as the drag begins.
  const scrollLock = useRef<(value: boolean) => void>(() => {});
  const lock = useCallback((value: boolean) => scrollLock.current(value), []);
  const [offscreen, hide] = useState(false),
    [gpu, mode] = useState(false);
  const [inspection, inspect] = useState<Inspection>();
  const stats = useRef('');
  const debug = useMemo(
    () =>
      __DEV__
        ? {
            ...inspection,
            stats: (s: string) => {
              stats.current = s;
            },
          }
        : undefined,
    [inspection],
  );
  const renderPrefs = useMemo(() => ({ ...prefs, ...inspection?.prefs }), [prefs, inspection]);
  // The calculated prayer layer, from live time only. A developer sample replaces it while one is shown.
  const prayerOn = waveEnabled('globalPrayer');
  const layer = useWave((s) => s.globalPrayer.layer);
  const prayerScene = useGlobalPrayerScene({
    utc: Math.floor(now.getTime() / 20_000) * 20_000,
    reduced,
    busy: () => control.touching || !!control.target || Math.abs(control.vx) + Math.abs(control.vy) > 0.15,
    enabled: prayerOn && !inspection?.data && !offscreen,
    low: prefs.quality === 'low',
  });
  // Live participation: real, privacy-filtered regional aggregates, kept apart from the calculated prayer layer.
  const presence = usePresenceView({ live: !offscreen });
  const globeData = useMemo(
    () => inspection?.data ?? withPresence(presence.mode === 'presence' ? undefined : prayerScene.data, presence.beacons, presence.freshness, presence.config?.maxSnapshotAgeMs),
    [inspection, prayerScene.data, presence.mode, presence.beacons, presence.freshness, presence.config],
  );
  const participation = useParticipation();
  const counted = participation.state === 'active-foreground' || participation.state === 'active-screen-free' || participation.state === 'reconnecting';
  const [tools, showTools] = useState(false);
  // Stable, so the once-a-second clock on this screen does not re-render the globe.
  const shared = useMemo(
    () => ({ control, prefs: renderPrefs, debug, lock, data: globeData, onMode: mode }),
    [control, renderPrefs, debug, lock, globeData],
  );
  const globe = useRef<GlobeHandle>(null);
  const [full, setFull] = useState(false);
  const [layers, setLayers] = useState(false);
  const { begin, dialog } = useBegin();
  const offline = useOffline();

  // The Earth takes the larger part of the screen. It runs past the sides a little on a phone, and never crowds a tablet.
  const size = Math.min(width * 1.06, height * 0.47, 560);
  const stage = size + 12;
  const sky = `linear-gradient(180deg, ${theme.background[0]} 0%, ${theme.background[1]} 42%, ${theme.background[2]} 78%, ${theme.background[0]} 100%)`;

  const layerSheet = (
    <Sheet visible={layers} onClose={() => setLayers(false)} title={t(tools ? 'waveLayers' : 'waveThemes')}>
      <View style={{ gap: 6 }}>
        {!tools ? (
          <>
            <Choices
              label={t('waveThemes')}
              value={prefs.theme}
              options={GLOBE_THEMES.filter((t) => t.entitlement === 'free' || t.id === prefs.theme).map((g) => ({
                key: g.id,
                label: t(g.name),
              }))}
              onChange={(theme) => useWave.getState().setRendering({ theme })}
            />
            <WaveButton
              label={t('waveThemes')}
              kind="secondary"
              onPress={() => {
                setLayers(false);
                setFull(false);
                router.push('/wave/themes');
              }}
            />
          </>
        ) : (
          <>
            <PresenceLayerControls />
            {prayerOn && presence.mode !== 'presence' ? (
              <View style={{ gap: 10, paddingBottom: 8 }}>
                <LayerChips value={layer} onChange={(next) => useWave.getState().setGlobalPrayer({ layer: next })} />
                <Legend layer={layer} framed={false} />
                <WaveButton
                  kind="secondary"
                  label={t('gpSettings')}
                  onPress={() => {
                    setLayers(false);
                    setFull(false);
                    router.push('/wave/prayer/settings');
                  }}
                />
              </View>
            ) : null}
            <SettingRow
              title={t('waveLayerTurn')}
              value={prefs.autoRotate}
              onChange={(autoRotate) => useWave.getState().setRendering({ autoRotate })}
            />
            {prefs.autoRotate && (
              <Choices
                label={t('waveLayerTurn')}
                value={prefs.rotationSpeed ?? 0.65}
                options={[
                  { key: 0.25, label: '0.25°/s' },
                  { key: 0.65, label: '0.65°/s' },
                  { key: 1.5, label: '1.5°/s' },
                ]}
                onChange={(rotationSpeed) => useWave.getState().setRendering({ rotationSpeed })}
              />
            )}
            <SettingRow
              title={t('waveLayerAtmosphere')}
              value={prefs.atmosphere}
              onChange={(atmosphere) => useWave.getState().setRendering({ atmosphere })}
            />
            <SettingRow
              title={t('waveLayerStars')}
              value={prefs.stars}
              onChange={(stars) => useWave.getState().setRendering({ stars })}
            />
            <SettingRow
              title={t('waveClouds')}
              value={prefs.clouds !== false}
              onChange={(clouds) => useWave.getState().setRendering({ clouds })}
            />
            <SettingRow
              title={t('waveCloudMotion')}
              value={prefs.cloudMotion !== false}
              onChange={(cloudMotion) => useWave.getState().setRendering({ cloudMotion })}
            />
            <SettingRow
              title={t('waveCities')}
              value={prefs.cityLights !== false}
              onChange={(cityLights) => useWave.getState().setRendering({ cityLights })}
            />
            <SettingRow
              title={t('waveLabels')}
              value={prefs.labels !== false}
              onChange={(labels) => useWave.getState().setRendering({ labels })}
            />
            <WaveButton
              kind="secondary"
              label={t('waveResetView')}
              onPress={() => {
                globe.current?.reset?.();
                setLayers(false);
              }}
            />
            {Inspector && (
              <Inspector
                camera={control}
                stats={stats.current}
                apply={(v) => {
                  inspect(v);
                  setLayers(false);
                }}
              />
            )}
          </>
        )}
      </View>
    </Sheet>
  );
  const controls = (
    <Row gap={3} style={{ backgroundColor: '#ffffff08', borderRadius: 28, borderWidth: 1, borderColor: '#ffffff18', padding: 2 }}>
      <WaveIconButton
        icon="color-palette-outline"
        label={t('waveThemes')}
        onPress={() => {
          showTools(false);
          setLayers(true);
        }}
      />
      <WaveIconButton icon="locate-outline" label={t('waveRecenter')} onPress={() => globe.current?.recenter()} />
      <WaveIconButton
        icon="layers-outline"
        label={t('waveLayers')}
        onPress={() => {
          showTools(true);
          setLayers(true);
        }}
      />
      <WaveIconButton
        icon={full ? 'contract-outline' : 'expand-outline'}
        label={t(full ? 'waveFullViewClose' : 'waveFullView')}
        onPress={() => {
          mode(false);
          setFull(!full);
        }}
      />
    </Row>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.background[0] }}>
      <LockableScroll
        bind={scrollLock}
        scrollEventThrottle={160}
        onScroll={(e) => hide(e.nativeEvent.contentOffset.y > stage + insets.top + 100)}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: TAB_BAR_SPACE }}
      >
        <View style={{ backgroundImage: sky, overflow: 'hidden' }}>
          <SkyTransition sky={sky} reduced={reduced} />
          {prefs.stars ? <Stars width={width} height={stage + insets.top + 80} theme={theme} low={prefs.quality === 'low'} /> : null}
          <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: 2 }}>
                <W as="title" accessibilityRole="header">
                  {t('waveBrand')}
                </W>
                <W as="support" color={wave.ivory}>
                  {t('waveTagline')}
                </W>
              </View>
              <WaveIconButton icon="options-outline" label={t('waveSettings')} onPress={() => router.push('/wave/settings')} />
            </Row>
          </View>
          <View style={{ height: stage, alignItems: 'center', justifyContent: 'center' }}>
            {full ? null : <LivingGlobe ref={globe} size={size} {...shared} hidden={offscreen} />}
          </View>
          <View style={styles.width}>
            <Row style={{ justifyContent: 'space-between', paddingHorizontal: spacing.md, paddingBottom: 12 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Row gap={6}>
                  <Glyph name={offline ? 'cloud-offline-outline' : counted ? 'globe-outline' : 'lock-closed-outline'} size={13} color={counted ? wave.goldLight : wave.ivory} />
                  <W as="meta" color={wave.ivory} style={{ flexShrink: 1 }}>
                    {t(offline ? 'waveStatusOffline' : counted ? 'presenceCounted' : 'waveStatusPrivate')}
                  </W>
                </Row>
                <W as="meta" color={wave.secondary}>
                  {inspection ? 'DEV · Sample visualization' : t(gpu ? 'waveGlobeNote' : 'waveStill')}
                </W>
              </View>
              {controls}
            </Row>
          </View>
        </View>
        <SampleBanner />

        <View style={[styles.width, { paddingHorizontal: spacing.md, gap: spacing.md, paddingTop: spacing.md }]}>
          <SessionStrip />
          {offline ? <Notice icon="cloud-offline-outline">{t('waveOffline')}</Notice> : null}
          <FeaturedWave
            wave={lead.wave}
            availability={lead.availability}
            now={now}
            onJoin={() => begin(lead.wave, lead.wave.defaultDuration)}
          />
          {prayerOn && place && next ? (
            <Pressable accessibilityRole="button" accessibilityHint={t('gpOpenExplorer')} onPress={() => router.push('/wave/prayer')}>
              <LocalPrayerCard compact />
            </Pressable>
          ) : next ? (
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <W as="meta" color={wave.muted}>
                  {t('nextPrayer')}
                </W>
                <W as="card">{`${t(prayerLabel(next.name, placeDay(place, next.time)))} ${time(next.time)}`}</W>
              </View>
              <W as="card" color={wave.goldLight} style={{ fontVariant: ['tabular-nums'] }}>
                {digits(countdownText(now, next.time), arabic)}
              </W>
            </Row>
          ) : place ? null : (
            <Notice
              icon="location-outline"
              action={<WaveButton kind="secondary" label={t('waveChoosePlace')} onPress={() => router.push('/life/settings')} />}
            >
              {t('waveNeedsPlace')}
            </Notice>
          )}
          <Presence waveId={null} />
          <View>
            <SectionTitle>{t('waveExplore')}</SectionTitle>
            {PLACES.filter((p) => waveEnabled(p.flag)).map((p, i, all) => (
              <NavRow
                key={p.title}
                icon={p.icon}
                title={t(p.title)}
                detail={t(p.detail)}
                tag={flagState(p.flag) === 'preview' ? t('wavePreview') : undefined}
                onPress={() => router.push(p.href)}
                last={i === all.length - 1}
              />
            ))}
          </View>
        </View>
      </LockableScroll>

      <Modal
        visible={full}
        animationType={reduced ? 'none' : 'fade'}
        onRequestClose={() => setFull(false)}
        statusBarTranslucent
        supportedOrientations={['portrait', 'landscape']}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: theme.background[0],
            backgroundImage: sky,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <SkyTransition sky={sky} reduced={reduced} />
          {prefs.stars ? <Stars width={width} height={height} theme={theme} low={prefs.quality === 'low'} /> : null}
          {full ? <LivingGlobe ref={globe} viewport={{ width, height }} size={Math.min(width, height) * 1.04} {...shared} /> : null}
          <View
            style={{
              position: 'absolute',
              bottom: insets.bottom + spacing.md,
              alignItems: 'center',
              gap: 8,
              backgroundColor: '#05081099',
              borderRadius: 26,
            }}
          >
            {controls}
            <W as="meta" color={wave.secondary}>
              {inspection ? 'DEV · Sample visualization' : t(gpu ? 'waveGlobeNote' : 'waveStill')}
            </W>
          </View>
        </View>
        {full ? layerSheet : null}
      </Modal>
      {!full ? layerSheet : null}

      {dialog}
    </View>
  );
}

const LockableScroll = memo(function LockableScroll({
  bind,
  children,
  ...rest
}: ScrollViewProps & { bind: { current: (value: boolean) => void }; children: ReactNode }) {
  const [locked, setLocked] = useState(false);
  bind.current = setLocked;
  return (
    <ScrollView {...rest} scrollEnabled={!locked}>
      {children}
    </ScrollView>
  );
});

export default waveScreen(Globe);

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.md, width: '100%', maxWidth: 640, alignSelf: 'center', zIndex: 1 },
  width: { width: '100%', maxWidth: 640, alignSelf: 'center' },
});
