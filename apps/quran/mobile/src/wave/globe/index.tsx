import { useLowPowerMode } from 'expo-battery';
import { waveEnabled } from '../flags';
import { Camera } from './camera';
import { gestures } from './gestures';
import { atlas, cityIndex, type Place } from './places';
import { GlobeLabels, type LabelHandle } from './labels';
import { distance, project, pick, type Geo } from './geo';
import type { Tier } from './quality';
import type { SurfaceProps } from './surface';
import { cluster, type Cluster } from './layers';
import { REGION_LABEL, regionOf } from '../regions';
import { RegionPresence } from '../presence/components';
import { useWave } from '../store';
import { daylight, solarEvents } from './sun';
import { W, Row, WaveButton } from '../ui';
import { Sheet } from '../../reader-ui';
import { PlaceDetails, ProfileLine } from '../prayer/components';
import { useGlobalProfile } from '../prayer/engine';
import { placeReport } from '../prayer/place';
import { DEFAULT_PRAYER_SETTINGS } from '@noor/lifestyle';

import { router, useIsFocused } from 'expo-router';
import {
  lazy,
  memo,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useRef,
  useImperativeHandle,
  Component,
  type ReactNode,
  type Ref,
} from 'react';
import { Animated, AppState, Image, StyleSheet, View, Pressable, TextInput } from 'react-native';
import { useReduceMotion } from '../../immersive/backdrop';
import { useStore, useT } from '../../store';
import { themeById } from '../themes';
import type { GlobeTheme, RenderingPreferences } from '../types';
import type { GlobeData, GlobeHandle } from './contract';

import { starField } from './stars';

const Renderer = lazy(() => import('./surface'));
// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro resolves bundled media through require.
const STILL = require('../../../assets/wave/earth.webp') as number;

export function useForeground() {
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setForeground(state === 'active'));
    return () => sub.remove();
  }, []);
  return foreground;
}

export const Stars = memo(function Stars({
  width,
  height,
  theme,
  low,
}: {
  width: number;
  height: number;
  low?: boolean;
  theme: GlobeTheme;
}) {
  const stars = useMemo(
    () => starField(width, height, theme.stars.density * (low ? 0.4 : 1)),
    [width, height, theme.stars.density, low],
  );
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      {stars.map((s, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: s.x,
            top: s.y,
            width: s.size,
            height: s.size,
            borderRadius: s.size,
            backgroundColor: theme.stars.color,
            opacity: s.opacity,
          }}
        />
      ))}
    </View>
  );
});

class Boundary extends Component<{ children: ReactNode; fail: () => void }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch() {
    this.props.fail();
  }
  render() {
    return this.state.error ? null : this.props.children;
  }
}
const neutral = { latitude: 18, longitude: 39.8 };
const noop = () => {};
export const LivingGlobe = memo(function LivingGlobe({
  ref,
  size,
  prefs,
  still = false,
  data,
  lock = noop,
  control,
  debug,
  viewport,
  hidden = false,
  onMode,
  clock: time,
  focusTo,
}: {
  ref?: Ref<GlobeHandle>;
  size: number;
  prefs: RenderingPreferences;
  still?: boolean;
  data?: GlobeData;
  viewport?: { width: number; height: number };
  control?: Camera;
  lock?: (value: boolean) => void;
  debug?: SurfaceProps['debug'];
  hidden?: boolean;
  onMode?: (gpu: boolean) => void;
  /** Explored time for the globe and its sheet. Live time when absent. */
  clock?: SurfaceProps['clock'];
  /** A place to turn to and open, such as a city chosen elsewhere. */
  focusTo?: { latitude: number; longitude: number; name: string; tz?: string; country?: string; key: number } | null;
}) {
  const t = useT(),
    focused = useIsFocused(),
    foreground = useForeground(),
    power = useLowPowerMode();
  const selected = useStore((s) => s.place);
  const language = useStore((s) => s.language);
  const reduced = useReduceMotion() || prefs.reduceMotion === 'always' || power;
  const local = useMemo(
    () =>
      selected
        ? {
            latitude: Math.round(selected.latitude),
            longitude: Math.round(selected.longitude),
            ...(selected.source === 'city' ? cityIndex.get(selected.name) : undefined),
            name: selected.source === 'city' ? selected.name : t('waveRegion'),
            tz: selected.tz,
            country: selected.country,
            local: true,
          }
        : null,
    [selected, language],
  );
  const [own] = useState(() => new Camera(local ?? neutral));
  const c = control ?? own;
  useEffect(() => {
    c.home = local ?? neutral;
  }, [local, c]);
  const [suspended, suspend] = useState(false),
    [attempt, retry] = useState(0),
    [cap, setCap] = useState<Tier>(2);
  const [ready, setReady] = useState(false);
  const [selection, select] = useState<Place | null>(null);
  const [query, search] = useState('');

  const groups = useRef<Cluster[]>([]);
  const names = useRef<LabelHandle>(null);
  const theme = themeById(prefs.theme);
  const active = focused && foreground && !hidden && !suspended;
  // Keep the GPU surface (and its decoded textures) for a while after the globe leaves view: switching tabs or
  // scrolling back then shows the Earth at once instead of reloading every texture. In the background, or when
  // suspended, it goes right away.
  const [warm, setWarm] = useState(active);
  useEffect(() => {
    if (active) {
      setWarm(true);
      return;
    }
    const timer = setTimeout(() => setWarm(false), 20000);
    return () => clearTimeout(timer);
  }, [active]);
  const gpu = !still && waveEnabled('advancedGlobe') && attempt < 2 && prefs.quality !== 'still';
  const width = viewport?.width ?? size,
    height = viewport?.height ?? size,
    offsetX = (width - size) / 2,
    offsetY = (height - size) / 2;
  const mounted = gpu && foreground && !suspended && (active || warm);
  const key = [size, width, height, prefs.quality, attempt, power, cap].join('-');
  useEffect(() => {
    setReady(false);
  }, [key, mounted]);
  useEffect(() => onMode?.(gpu && ready), [gpu, ready, onMode]);
  useEffect(() => {
    const sub = AppState.addEventListener('memoryWarning', () => {
      if (cap === 0) retry(2);
      else setCap(0);
    });
    return () => sub.remove();
  }, [cap]);
  const [reason, setReason] = useState('');
  const fail = useCallback((message?: string) => {
    if (__DEV__) setReason(message ?? 'GL surface unavailable');
    setReady(false);
    setCap(0);
    retry((n) => n + 1);
  }, []);
  useImperativeHandle(
    ref,
    () => ({
      recenter: () => c.focus(c.home),
      reset: () => c.focus(neutral),
      focus: (g, z) => c.focus(g, z),
      camera: () => ({ ...c.view }),
      suspend: () => suspend(true),
      resume: () => suspend(false),
    }),
    [c],
  );
  const places = useMemo(() => [...(local ? [local] : []), ...atlas.filter((city) => city.name !== local?.name)], [local]);
  const matches = useMemo(
    () => places.filter((p) => (p.name + ' ' + (p.country ?? '')).toLowerCase().includes(query.toLowerCase().trim())).slice(0, 17),
    [query, places],
  );
  const onPick = useCallback(
    (p: Geo, x: number, y: number) => {
      const group = groups.current.find((g) => {
        const a = project(g, c.view, size);
        return a.visible && Math.hypot(a.x - x, a.y - y) < 21;
      });
      const nearest = places.reduce((a, b) => (distance(p, a) < distance(p, b) ? a : b));
      const place = group
        ? { ...group, region: group.beacon.region, name: group.name === group.beacon.region ? t(REGION_LABEL[group.beacon.region]) : group.name }
        : distance(p, nearest) < 750 / c.view.zoom
          ? nearest
          : { ...p, name: `${p.latitude.toFixed(1)}°, ${p.longitude.toFixed(1)}°` };
      select(place);
      c.focus(place, Math.max(c.view.zoom, 1.35));
    },
    [places, c, size, language],
  );
  const input = useMemo(
    () => gestures(c, size, reduced, lock, onPick, offsetX, offsetY),
    [c, size, reduced, lock, onPick, offsetX, offsetY],
  );
  useEffect(() => () => input.dispose(), [input]);
  const utc = debug?.utc ?? time?.now() ?? Date.now();
  const prayerOn = waveEnabled('globalPrayer');
  const { profile, custom } = useGlobalProfile();
  // The sheet's times use the globe's own method, so they agree with the picture behind it.
  // Recomputed once a minute of globe time, not on every clock tick.
  const minute = Math.floor(utc / 60_000);
  const report = useMemo(
    () => (prayerOn && selection ? placeReport(selection, minute * 60_000, { ...DEFAULT_PRAYER_SETTINGS, ...profile, custom }) : null),
    [prayerOn, selection, profile, custom, minute],
  );
  useEffect(() => {
    if (!focusTo) return;
    const place = { latitude: focusTo.latitude, longitude: focusTo.longitude, name: focusTo.name, tz: focusTo.tz, country: focusTo.country };
    select(place);
    c.focus(place, Math.max(c.view.zoom, 2));
  }, [focusTo, c]);
  // Called by the renderer on every frame. It must stay cheap and must not set React state.
  const update = (g: Cluster[]) => {
    groups.current = g;
    names.current?.show(c.view);
  };
  const events = useMemo(() => (selection?.tz ? solarEvents(selection, debug?.utc ?? Date.now()) : null), [selection, debug?.utc]);
  const clock = useMemo(() => {
    if (!selection?.tz) return null;
    try {
      return new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit', timeZone: selection.tz });
    } catch {
      return null;
    }
  }, [selection, language]);
  const visible = gpu && ready;
  const fallback = { ...neutral, zoom: 1 };
  const staticGroups = useMemo(() => (!gpu && data?.beacons ? cluster(data, 1) : []), [gpu, data]);
  const fallbackDots =
    !gpu && data
      ? [
          ...staticGroups
            .filter(() => utc < (data.expiresAt ?? 0))
            .map((g) => ({ ...g, color: g.beacon.color ?? theme.beacon.prayer })),
          ...(data.overlays ?? [])
            .filter((o) => utc >= (o.start ?? 0) && utc < (o.end ?? Infinity))
            .flatMap((o) => o.path.slice(0, 40).map((p) => ({ ...p, color: o.color ?? theme.accent }))),
        ]
      : [];
  const labelled = useMemo(() => (selection ? [{ ...selection, local: true }, ...places] : places), [selection, places]);
  useEffect(() => {
    if (!visible) names.current?.show(fallback);
  });
  return (
    <View style={{ width, height }}>
      {!visible && (
        <View
          style={{
            position: 'absolute',
            left: offsetX + size * 0.038,
            top: offsetY + size * 0.038,
            width: size * 0.924,
            height: size * 0.924,
            borderRadius: size,
            overflow: 'hidden',
            opacity: theme.light.exposure,
          }}
        >
          <Image source={STILL} style={{ width: '100%', height: '100%' }} fadeDuration={0} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.surfaceTint }]} />
        </View>
      )}
      {mounted && (
        <Boundary key={key} fail={fail}>
          <Suspense fallback={null}>
            <Renderer
              viewport={viewport}
              control={c}
              prefs={prefs}
              size={size}
              theme={theme}
              quality={prefs.quality}
              cap={cap}
              rotating={!reduced && prefs.autoRotate && !selection}
              active={active}
              reduced={reduced}
              power={power}
              data={data}
              debug={debug}
              clock={time}
              onReady={() => setReady(true)}
              onFail={fail}
              downgrade={(tier) => (tier === 0 ? retry(2) : setCap((tier - 1) as Tier))}
              update={update}
            />
          </Suspense>
        </Boundary>
      )}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', left: offsetX, top: offsetY, width: size, height: size, overflow: 'hidden', direction: 'ltr' }}
      >
        {fallbackDots.slice(0, 80).map((p, i) => {
          const a = project(p, fallback, size);
          return a.visible ? (
            <View
              key={i}
              style={{
                position: 'absolute',
                left: a.x - 3,
                top: a.y - 3,
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: p.color,
              }}
            />
          ) : null;
        })}
        {prefs.labels !== false && <GlobeLabels ref={names} places={labelled} size={size} theme={theme} />}
      </View>
      {visible ? (
        <View
          style={StyleSheet.absoluteFill}
          {...input.handlers}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t('waveGlobeA11y')}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate', label: t('waveExploreEarth') }]}
          onAccessibilityAction={(e) => {
            const a = e.nativeEvent.actionName;
            if (a === 'activate') select(local ?? atlas[0]!);
            else c.focus(c.view, c.view.zoom + (a === 'increment' ? 0.5 : -0.5));
          }}
        />
      ) : (
        <Pressable
          accessibilityLabel={t('waveStill')}
          style={StyleSheet.absoluteFill}
          onPress={({ nativeEvent: e }) => {
            const point = pick(e.locationX - offsetX, e.locationY - offsetY, size, fallback);
            select(point ? places.reduce((a, b) => (distance(point, a) < distance(point, b) ? a : b)) : (local ?? atlas[0]!));
          }}
        />
      )}
      {!gpu && !still && (
        <View style={{ position: 'absolute', bottom: 6, alignSelf: 'center' }}>
          <WaveButton
            kind="secondary"
            label={__DEV__ && reason ? t('waveRetry3D') + ' · ' + reason : t('waveRetry3D')}
            onPress={() => {
              retry(0);
              setCap(1);
              useWave.getState().setRendering({ quality: 'auto' });
            }}
          />
        </View>
      )}
      <Sheet
        visible={!!selection}
        title={selection?.name}
        onClose={() => {
          select(null);
          search('');
        }}
      >
        {selection && (
          <View style={{ gap: 12 }}>
            <W as="card">
              {[selection.country, clock?.format(utc), t(daylight(selection, utc) ? 'waveDaylit' : 'waveCategoryNight')]
                .filter(Boolean)
                .join(' · ')}
            </W>
            {clock && events?.rise && events.set && (
              <W as="support">
                {t('waveSunTimes')} ↑ {clock.format(events.rise)} ↓ {clock.format(events.set)}
              </W>
            )}
            {report ? (
              <View style={{ gap: 8 }}>
                <W as="card">{t('gpThisPlace')}</W>
                <PlaceDetails report={report} utc={utc} />
                <ProfileLine />
                <W as="meta" color="#8794A6">
                  {t('gpNoPresence')}
                </W>
              </View>
            ) : null}
            {!time && (selection.region ?? regionOf(selection.cc)) ? (
              <RegionPresence
                region={selection.region ?? regionOf(selection.cc)}
                onFind={() => {
                  select(null);
                  router.push('/wave/waves');
                }}
              />
            ) : null}
            {gpu && (
              <WaveButton
                label={t('waveFocus')}
                onPress={() => {
                  c.focus(selection, 3);
                  select(null);
                  search('');
                }}
              />
            )}
            <TextInput
              value={query}
              onChangeText={search}
              placeholder={t('waveExploreEarth')}
              accessibilityLabel={t('waveExploreEarth')}
              placeholderTextColor="#b1bdd1"
              style={{ borderWidth: 1, borderColor: '#ffffff25', borderRadius: 12, padding: 12, color: 'white' }}
            />
            <Row style={{ flexWrap: 'wrap' }}>
              {matches.map((p, i) => (
                <Pressable
                  accessibilityRole="button"
                  key={p.name + i}
                  style={{ padding: 10 }}
                  onPress={() => {
                    select(p);
                    if (gpu) c.focus(p, 2.5);
                  }}
                >
                  <W as="support">{p.name}</W>
                </Pressable>
              ))}
            </Row>
          </View>
        )}
      </Sheet>
    </View>
  );
});

export function SkyTransition({ sky, reduced }: { sky: string; reduced: boolean }) {
  const previous = useRef(sky);
  const [outgoing, setOutgoing] = useState<string>();
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const old = previous.current;
    previous.current = sky;
    if (reduced || old === sky) {
      setOutgoing(undefined);
      return;
    }
    opacity.setValue(1);
    setOutgoing(old);
    const animation = Animated.timing(opacity, { toValue: 0, duration: 460, useNativeDriver: true });
    animation.start(({ finished }) => {
      if (finished) setOutgoing(undefined);
    });
    return () => animation.stop();
  }, [sky, reduced, opacity]);
  return outgoing ? (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity, backgroundImage: outgoing }]} />
  ) : null;
}
