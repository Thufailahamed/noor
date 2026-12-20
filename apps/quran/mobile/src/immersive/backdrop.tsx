import { requireOptionalNativeModule } from 'expo';
import { lazy, memo, Suspense, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { API_URL } from '../config';
import { useStore } from '../store';
import { useConnectionQuality } from './device';
import { usePremium } from '../billing';
import { assetPath, localAsset, usePremiumLoop } from './media';
import type { Theme } from './themes';

const hasVideoModule = Boolean(requireOptionalNativeModule('ExpoVideo'));
const SilentLoop = lazy(() => import('./silent-loop'));

export function useReduceMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (alive) setReduced(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { alive = false; subscription.remove(); };
  }, []);
  return reduced;
}

export const Backdrop = memo(function Backdrop({ theme, brightness = 0.6, dimming = 0.32, motion = 'still', active = true, video = true }: {
  theme: Theme; brightness?: number; dimming?: number; motion?: 'still' | 'slow' | 'normal'; active?: boolean; video?: boolean;
}) {
  const previous = useRef(theme);
  const fade = useRef(new Animated.Value(1)).current;
  const drift = useRef(new Animated.Value(0)).current;
  const reduced = useReduceMotion();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => setForeground(next === 'active'));
    return () => subscription.remove();
  }, []);
  const animated = active && foreground && motion !== 'still' && !reduced;
  const [outgoing, setOutgoing] = useState<Theme | null>(null);

  useEffect(() => {
    if (previous.current.id === theme.id) return;
    const old = previous.current;
    previous.current = theme;
    if (reduced) { fade.setValue(1); setOutgoing(null); return; }
    setOutgoing(old);
    fade.setValue(0);
    const transition = Animated.timing(fade, { toValue: 1, duration: 520, useNativeDriver: true });
    transition.start(({ finished }) => { if (finished) setOutgoing(null); });
    return () => transition.stop();
  }, [theme.id, theme, fade, reduced]);

  useEffect(() => {
    if (!animated) { drift.setValue(0); return; }
    const duration = motion === 'slow' ? 22_000 : 14_000;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(drift, { toValue: 1, duration, useNativeDriver: true, isInteraction: false }),
      Animated.timing(drift, { toValue: 0, duration, useNativeDriver: true, isInteraction: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [animated, motion, drift]);

  const dataSaver = useStore((state) => state.immersiveDataSaver);
  const premium = usePremium();
  const { width, scale } = useWindowDimensions();
  const connection = useConnectionQuality();
  const smallLoop = theme.remote?.assets.find((asset) => asset.kind === 'loop-720');
  const largeLoop = theme.remote?.assets.find((asset) => asset.kind === 'loop-1080');
  const variant = !dataSaver && connection === 'wifi' && width * scale >= 1000 ? largeLoop ?? smallLoop : smallLoop ?? largeLoop;
  const paid = Boolean(theme.remote?.premium);
  const premiumLoop = usePremiumLoop(variant, animated && video && !dataSaver && paid && premium && connection !== 'offline');
  // A bundled loop needs no network, so data saver and connection quality do not apply to it.
  const loop = theme.video ?? (variant && (paid
    ? premium ? premiumLoop.data : undefined
    : localAsset(variant) ?? localAsset(smallLoop) ?? (!dataSaver && connection !== 'offline' && API_URL ? `${API_URL}/api/v1${assetPath(variant.id)}` : undefined)));
  const particles = theme.id === 'violet-nebula' || theme.id === 'aurora';
  const shift = drift.interpolate({ inputRange: [0, 1], outputRange: [0, 12] });
  const glow = drift.interpolate({ inputRange: [0, 1], outputRange: [0.28, 0.55] });
  const zoom = drift.interpolate({ inputRange: [0, 1], outputRange: [1.02, 1.14] });

  return (
    <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { backgroundColor: theme.tone, overflow: 'hidden' }]}>
      {outgoing ? <Poster theme={outgoing} /> : null}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade, transform: [{ scale: animated ? zoom : 1 }] }]}>
        <Poster theme={theme} />
        {hasVideoModule && animated && video && loop
          ? <Suspense fallback={null}><SilentLoop key={loop} uri={loop} /></Suspense> : null}
      </Animated.View>
      {animated && particles ? <Animated.View style={[StyleSheet.absoluteFill, { opacity: glow, transform: [{ translateY: shift }] }]}>
        {spotPositions.map(([top, left], index) => <View key={index}
          style={{ position: 'absolute', top, left, width: index % 3 ? 2 : 3, height: index % 3 ? 2 : 3, backgroundColor: '#eee7ed', borderRadius: 2 }} />)}
      </Animated.View> : null}
      <View style={[StyleSheet.absoluteFill, { backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,0.66), rgba(0,0,0,0.18) 25%, rgba(0,0,0,0.48) 48%, rgba(0,0,0,0.44) 67%, rgba(0,0,0,0.92))' }]} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'black', opacity: Math.max(0.23, Math.min(0.92, dimming + (1 - brightness) * 0.55)) }]} />
    </View>
  );
});

export function Poster({ theme }: { theme: Theme }) {
  const poster = theme.remote?.assets.find((asset) => asset.kind === 'poster');
  const uri = localAsset(poster) ?? (poster && API_URL ? `${API_URL}/api/v1${assetPath(poster.id)}` : undefined);
  const source = theme.image ?? (uri ? { uri } : undefined);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.tone }]}>
      {source ? <Image source={source} resizeMode="cover" style={fill} /> : null}
      {theme.id === 'soft-light' ? <View style={[StyleSheet.absoluteFill, { backgroundImage: 'linear-gradient(155deg, #251710, #78463a 64%, #171017)' }]} /> : null}
    </View>
  );
}

// Explicit size: an Image positioned only by insets falls back to its intrinsic bitmap size on Android.
export const fill = { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' } as const;

const spotPositions = [
  ['13%', '10%'], ['28%', '15%'], ['23%', '44%'], ['5%', '85%'],
  ['19%', '75%'], ['35%', '19%'], ['31%', '86%'], ['16%', '61%'],
] as const;
