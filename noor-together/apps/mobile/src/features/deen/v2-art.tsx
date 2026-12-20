/**
 * Phase 6.1 original artwork system for Our Deen: layered procedural 2.5D-feel SVG environments,
 * Dua Letter stationery, Dua Garden plots, Eid cards and reflection card backgrounds.
 *
 * All scenes are original vector compositions generated in code. Verified Arabic text is only
 * rendered by the typography components (never warped, clipped or used as decoration), and no
 * depiction of Allah or Prophets, and no generated Arabic calligraphy, appears here.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, AppState, Easing, Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Line, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { radius, space } from '@noor-together/design-tokens';
import { seasonalArt, Text, useTheme } from '@noor-together/ui';

export const DEEN_V2_COLORS = {
  deep: '#25463C', emerald: '#327A62', sage: '#80AC91', gold: '#C5A46D', ivory: '#FAF7EF', midnight: '#142C26',
  ramadanNavy: '#142039', ramadanEmerald: '#245447', lantern: '#D6B477', cream: '#F8EDDA', lavender: '#B8B4D5',
} as const;

/** Deterministic pseudo-random from a string (stable per scene/marker). */
/** Suspends ambient loops when a screen loses focus or the app moves to the background. */
function useSceneActive(): boolean {
  const [active, setActive] = useState(true);
  useFocusEffect(useCallback(() => {
    setActive(AppState.currentState === 'active');
    const sub = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => { setActive(false); sub.remove(); };
  }, []));
  return active;
}

function Motion({ active, children, style, loop = 4200, opacity = [0.55, 1], translateY = [0, -6] }: {
  active: boolean; children: ReactNode; style?: StyleProp<ViewStyle>; loop?: number; opacity?: [number, number]; translateY?: [number, number];
}) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active) return;
    const run = Animated.loop(Animated.sequence([
      Animated.timing(anim, { toValue: 1, duration: loop / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(anim, { toValue: 0, duration: loop / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    run.start();
    return () => run.stop();
  }, [active, anim, loop]);
  if (!active) return <View style={style} pointerEvents="none">{children}</View>;
  return (
    <Animated.View pointerEvents="none" style={[style, { opacity: anim.interpolate({ inputRange: [0, 1], outputRange: opacity }), transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: translateY }) }] }]}>
      {children}
    </Animated.View>
  );
}

function Stars({ count = 26, seed = 3 }: { count?: number; seed?: number }) {
  return (
    <G>
      {Array.from({ length: count }, (_, i) => {
        const x = ((i * 97 + seed * 41) % 390) + 5;
        const y = ((i * 53 + seed * 29) % 230) + 8;
        return <Circle key={i} cx={x} cy={y} r={i % 5 === 0 ? 2.2 : i % 3 === 0 ? 1.5 : 1} fill="#FDF4D9" opacity={i % 4 === 0 ? 0.9 : 0.5} />;
      })}
    </G>
  );
}

function Lantern({ x, y, s = 1, gold = '#D6B477', cord = 22 }: { x: number; y: number; s?: number; gold?: string; cord?: number }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${s})`}>
      <Line x1={0} y1={-cord} x2={0} y2={0} stroke={gold} strokeWidth={1.2} opacity={0.75} />
      <Path d="M-8 -2h16l-3 6h-10z" fill={gold} />
      <Path d="M-13 4h26l4 16-7 15h-20l-7-15z" fill={gold} opacity={0.95} />
      <Path d="M-7 6h14l2 12-3 10h-12l-3-10z" fill="#FFF1C9" opacity={0.9} />
      <Path d="M-10 35h20l-3 6h-14z" fill={gold} />
      <Circle cx={0} cy={18} r={30} fill="#FFD98A" opacity={0.13} />
    </G>
  );
}

function ArchPath(x: number, y: number, w: number, h: number): string {
  return `M${x} ${y + h}V${y + w * 0.6}a${w / 2} ${w / 2} 0 0 1 ${w} 0V${y + h}z`;
}

/** Compact illustrated scene for the 10 Ramadan Journey environments and daily cards. */
export function JourneyScene({ envKey, height = 188, rounded = radius.xl, children }: { envKey: string; height?: number; rounded?: number; children?: ReactNode }) {
  const inner = useMemo(() => {
    const lantern = (x: number, y: number, s = 0.9, cord = 18) => <Lantern x={x} y={y} s={s} cord={s === 0.5 ? 6 : cord} />;
    switch (envKey) {
      case 'lantern-market':
        return (
          <>
            <Rect width={360} height={180} fill="url(#g-market)" />
            <Stars count={14} seed={8} />
            <Path d="M0 102c28-14 48-12 70 6l22 36H0zM360 96c-30-12-56-10-78 8l-20 42h98z" fill="#241827" opacity={0.9} />
            <Rect x={92} y={92} width={176} height={70} fill="#3A2730" />
            {[0, 1, 2, 3, 4].map((i) => <Path key={i} d={`M${102 + i * 34} 96v58M${102 + i * 34} 96l17-12 17 12`} stroke="#D6B477" strokeWidth={1} fill="none" opacity={0.5} />)}
            <Path d="M34 40c84 20 176 20 292 2" stroke="#D6B477" strokeWidth={1.3} fill="none" />
            {[52, 96, 140, 184, 228, 272, 312].map((x, i) => lantern(x, 36 + (i % 2) * 6, 0.52, 10))}
            <Rect y={162} width={360} height={18} fill="#120C17" opacity={0.8} />
            <G opacity={0.75}>{[40, 64, 300, 322].map((x, i) => <Circle key={x} cx={x} cy={i % 2 ? 140 : 128} r={7} fill={i % 2 ? '#E7B66B' : '#C5A46D'} />)}</G>
            <Defs><LinearGradient id="g-market" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#2B1F2E" /><Stop offset="0.6" stopColor="#55333A" /><Stop offset="1" stopColor="#1B1320" /></LinearGradient></Defs>
          </>
        );
      case 'peaceful-garden':
        return (
          <>
            <Defs><LinearGradient id="g-garden" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#143B33" /><Stop offset="0.55" stopColor="#2E6B55" /><Stop offset="1" stopColor="#122A23" /></LinearGradient></Defs>
            <Rect width={360} height={180} fill="url(#g-garden)" />
            <Stars count={10} seed={4} />
            <Ellipse cx={180} cy={158} rx={172} ry={42} fill="#1D4B3D" />
            <Ellipse cx={180} cy={166} rx={138} ry={28} fill="#2D6E59" />
            <Path d="M172 118h16l8 42h-32z" fill="#E9D3A7" opacity={0.85} />
            <Ellipse cx={180} cy={120} rx={28} ry={9} fill="#E9D3A7" opacity={0.9} />
            <Ellipse cx={180} cy={120} rx={18} ry={5} fill="#8CBBD1" opacity={0.9} />
            {[22, 64, 298, 336].map((x, i) => (
              <G key={x} transform={`translate(${x} 148) scale(${i % 2 ? 0.9 : 1.1})`}>
                <Path d="M0 4V-48" stroke="#C5A46D" strokeWidth={2} />
                {[-1, 1].map((side) => [0, 1, 2, 3].map((j) => <Ellipse key={`${side}-${j}`} cx={side * (10 + j * 3)} cy={-46 + j * 10} rx={15} ry={4.5} fill="#4F8F6F" opacity={0.85} transform={`rotate(${side * 28} 0 ${-46 + j * 10})`} />))}
              </G>
            ))}
            {[[110, 138], [138, 150], [226, 148], [252, 136], [86, 164]].map(([x, y], i) => (
              <G key={i} transform={`translate(${x} ${y})`}>
                {[0, 72, 144, 216, 288].map((deg) => <Ellipse key={deg} cx={0} cy={0} rx={3.4} ry={7} fill={i % 2 ? '#F3DCE4' : '#F8EDDA'} opacity={0.9} transform={`rotate(${deg}) translate(0 -6)`} />)}
                <Circle cx={0} cy={0} r={3} fill="#E7C27D" />
              </G>
            ))}
            <Path d={ArchPath(146, 26, 68, 90)} fill="none" />
            <Path d={ArchPath(146, 26, 68, 90)} fill="none" stroke="#D6B477" strokeWidth={1.4} opacity={0.4} />
          </>
        );
      case 'quiet-library':
        return (
          <>
            <Defs><LinearGradient id="g-lib" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#213128" /><Stop offset="1" stopColor="#0F1A21" /></LinearGradient></Defs>
            <Rect width={360} height={180} fill="url(#g-lib)" />
            <Path d={ArchPath(132, 18, 96, 128)} fill="none" />
            <Path d={ArchPath(132, 18, 96, 128)} fill="#16272A" stroke="#C5A46D" strokeWidth={1.4} opacity={0.9} />
            <G opacity={0.85}>{[0, 1, 2].map((row) => [0, 1, 2, 3, 4, 5].map((i) => <Rect key={`${row}-${i}`} x={146 + i * 12} y={56 + row * 24} width={8} height={17} rx={1.4} fill={['#C5A46D', '#D9A6B6', '#80AC91', '#F1DFC0', '#9AB7C9', '#E7C27D'][(i + row) % 6]} opacity={0.9} />))}</G>
            <Rect x={70} y={122} width={76} height={44} rx={4} fill="#3A2E23" />
            <Rect x={214} y={122} width={76} height={44} rx={4} fill="#3A2E23" />
            <Path d="M84 122l22-26 22 26z" fill="#F4EBDD" opacity={0.9} />
            <Path d="M228 122l22-26 22 26z" fill="#F4EBDD" opacity={0.9} />
            {lantern(60, 30, 0.75, 18)}
            {lantern(304, 34, 0.7, 20)}
            <Rect y={164} width={360} height={16} fill="#0D1519" opacity={0.8} />
          </>
        );
      case 'desert-sunrise':
        return (
          <>
            <Defs>
              <LinearGradient id="g-desert" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#2F2947" /><Stop offset="0.45" stopColor="#9A5E60" /><Stop offset="0.72" stopColor="#EEB67C" /><Stop offset="1" stopColor="#F6D9A7" /></LinearGradient>
            </Defs>
            <Rect width={360} height={180} fill="url(#g-desert)" />
            <Stars count={12} seed={5} />
            <Circle cx={204} cy={104} r={34} fill="#FBE4B4" opacity={0.92} />
            <Circle cx={204} cy={104} r={52} fill="#F7D59B" opacity={0.16} />
            <Path d="M0 128c42-22 84-18 128-2 44 16 88 14 132-2 36-12 72-10 100 2v54H0z" fill="#A9664D" opacity={0.85} />
            <Path d="M0 150c58-14 112-12 176 2 60 14 122 12 184-2v30H0z" fill="#6E3E3D" />
            <Path d="M0 166c70-10 142-8 216 2 54 6 102 4 144-2v14H0z" fill="#3B2530" />
            <G opacity={0.35} stroke="#FBE4B4" strokeWidth={1}><Line x1={40} y1={116} x2={98} y2={116} /><Line x1={252} y1={110} x2={316} y2={110} /></G>
          </>
        );
      case 'mountain-dawn':
        return (
          <>
            <Defs><LinearGradient id="g-mtn" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#1B2E40" /><Stop offset="0.5" stopColor="#456E78" /><Stop offset="1" stopColor="#E7D2A8" /></LinearGradient></Defs>
            <Rect width={360} height={180} fill="url(#g-mtn)" />
            <Stars count={12} seed={6} />
            <Circle cx={278} cy={62} r={22} fill="#F5E4BF" opacity={0.85} />
            <Path d="M0 142l64-68 36 34 42-50 44 58 38-28 58 38 38-24 40 42v36H0z" fill="#223C4A" />
            <Path d="M0 160l54-36 48 22 40-38 54 38 46-22 58 30 60-26v52H0z" fill="#172B35" />
            <Path d="M142 58l12-14 12 14-12 18zM184 76l10-12 11 13-10 12z" fill="#D8E7EA" opacity={0.7} />
            <Path d="M0 178c74-14 148-12 222 0 50 8 96 8 138 0v2H0z" fill="#EFE1C4" opacity={0.5} />
          </>
        );
      case 'evening-village':
        return (
          <>
            <Defs><LinearGradient id="g-village" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#16203A" /><Stop offset="0.55" stopColor="#3B4C61" /><Stop offset="1" stopColor="#B47A68" /></LinearGradient></Defs>
            <Rect width={360} height={180} fill="url(#g-village)" />
            <Stars count={18} seed={9} />
            <G fill="#0E1725">
              <Rect x={26} y={96} width={48} height={62} /><Rect x={82} y={76} width={54} height={82} /><Rect x={146} y={102} width={44} height={56} />
              <Rect x={198} y={66} width={58} height={92} /><Rect x={262} y={90} width={42} height={68} /><Rect x={310} y={110} width={40} height={48} />
              <Polygon points="20,96 50,74 80,96" /><Polygon points="76,76 109,52 142,76" /><Polygon points="192,66 227,42 262,66" />
              <Rect x={222} y={26} width={5} height={28} /><Circle cx={224} cy={26} r={4} />
            </G>
            {[[36, 112], [60, 112], [96, 92], [122, 92], [162, 118], [212, 86], [240, 110], [276, 106], [304, 122], [326, 126]].map(([x, y], i) => (
              <Rect key={i} x={x} y={y} width={12} height={14} rx={2} fill={i % 3 === 0 ? '#F2C97D' : '#E7B66B'} opacity={0.92} />
            ))}
            <Rect y={158} width={360} height={22} fill="#101827" />
            <Path d="M0 164c80-8 150-8 220 2 50 6 94 4 140-2v16H0z" fill="#23303C" />
          </>
        );
      case 'moonlit-arches':
        return (
          <>
            <Defs><LinearGradient id="g-arches" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#0E1A31" /><Stop offset="0.65" stopColor="#1E334C" /><Stop offset="1" stopColor="#0A1420" /></LinearGradient></Defs>
            <Rect width={360} height={180} fill="url(#g-arches)" />
            <Stars count={24} seed={11} />
            <Path d="M270 30a30 30 0 1 0 22 48 24 24 0 1 1-22-48z" fill="#F2E3BA" />
            <Rect y={142} width={360} height={38} fill="#0C1722" />
            {[22, 94, 166, 238, 310].map((x, i) => (
              <G key={x}>
                <Path d={ArchPath(x, 60, 58, 90)} fill="#102131" stroke="#C5A46D" strokeWidth={1.2} opacity={0.85} />
                <Path d="M0 150h360" stroke="#D6B477" strokeWidth={1} opacity={0.3} />
                {i % 2 === 0 ? lantern(x + 29, 76, 0.5, 10) : null}
              </G>
            ))}
            <Ellipse cx={180} cy={166} rx={112} ry={9} fill="#D6B477" opacity={0.14} />
          </>
        );
      case 'eid-courtyard':
        return (
          <>
            <Defs><LinearGradient id="g-eid" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#1D4E40" /><Stop offset="0.55" stopColor="#3B7C63" /><Stop offset="1" stopColor="#16333B" /></LinearGradient></Defs>
            <Rect width={360} height={180} fill="url(#g-eid)" />
            <Circle cx={290} cy={44} r={34} fill="#F8EDDA" opacity={0.15} />
            <Path d="M18 32c96 24 190 24 322 4" stroke="#E7C27D" strokeWidth={1.5} fill="none" />
            {[44, 76, 108, 140, 172, 204, 236, 268, 300].map((x, i) => <Path key={x} d={`M${x} ${38 + (i % 2) * 6}l11 22-22 2z`} fill={['#E7C27D', '#F3C7D5', '#F8EDDA', '#80AC91'][i % 4]} opacity={0.92} />)}
            <Path d={ArchPath(130, 66, 100, 96)} fill="none" />
            <Path d={ArchPath(130, 66, 100, 96)} fill="#14342E" stroke="#E7C27D" strokeWidth={1.6} />
            <Ellipse cx={180} cy={166} rx={154} ry={22} fill="#173C34" />
            <G>{[52, 86, 274, 308].map((x, i) => (
              <G key={x} transform={`translate(${x} 148)`}>
                <Rect x={-12} y={0} width={24} height={18} rx={4} fill={i % 2 ? '#D45D8C' : '#E7C27D'} />
                <Rect x={-4} y={-6} width={8} height={20} fill="#F8EDDA" opacity={0.8} />
              </G>
            ))}</G>
            <G transform="translate(180 148)"><Ellipse cx={0} cy={0} rx={26} ry={9} fill="#F8EDDA" opacity={0.85} /><Ellipse cx={0} cy={-3} rx={14} ry={5} fill="#E7C27D" /></G>
          </>
        );
      case 'river-lanterns':
        return (
          <>
            <Defs><LinearGradient id="g-river" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#0D2332" /><Stop offset="0.5" stopColor="#245266" /><Stop offset="1" stopColor="#0A1A24" /></LinearGradient></Defs>
            <Rect width={360} height={180} fill="url(#g-river)" />
            <Stars count={20} seed={13} />
            <Path d="M0 92c60-16 120-14 180-2 60 12 120 10 180-4v94H0z" fill="#163C4C" />
            <Path d="M0 112c58-10 118-8 180 4 60 12 120 10 180-2v20c-60 10-120 12-180 0-62-12-122-14-180-4z" fill="#2C6474" opacity={0.65} />
            {[[52, 122, 0.5], [118, 136, 0.4], [196, 118, 0.55], [268, 140, 0.45], [314, 116, 0.5], [158, 152, 0.35], [236, 158, 0.38]].map(([x, y, s], i) => (
              <G key={i} transform={`translate(${x} ${y}) scale(${s})`}>
                <Rect x={-14} y={4} width={28} height={8} rx={4} fill="#0B1B25" opacity={0.8} />
                <Path d="M-8 4l4-15h8l4 15z" fill="#E7C27D" />
                <Circle cx={0} cy={-2} r={14} fill="#FFD98A" opacity={0.2} />
              </G>
            ))}
            <Ellipse cx={180} cy={168} rx={120} ry={7} fill="#D6B477" opacity={0.1} />
          </>
        );
      default:
        return (
          <>
            <Defs><LinearGradient id="g-court" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#142039" /><Stop offset="0.72" stopColor="#1E3A46" /><Stop offset="1" stopColor="#0E1D2A" /></LinearGradient></Defs>
            <Rect width={360} height={180} fill="url(#g-court)" />
            <Stars count={26} seed={2} />
            <Path d="M270 26a34 34 0 1 0 26 56 27 27 0 1 1-26-56z" fill="#F1DFAE" />
            <Path d={ArchPath(98, 28, 164, 138)} fill="none" />
            <Path d={ArchPath(98, 28, 164, 138)} fill="#10242E" stroke="#D6B477" strokeWidth={1.7} />
            <Path d={ArchPath(120, 56, 120, 112)} fill="none" stroke="#80AC91" strokeWidth={1} opacity={0.45} />
            {lantern(56, 34, 0.9, 18)}
            {lantern(306, 48, 0.75, 26)}
            <Rect y={154} width={360} height={26} fill="#0A151D" />
            <Ellipse cx={180} cy={166} rx={98} ry={10} fill="#D6B477" opacity={0.15} />
          </>
        );
    }
  }, [envKey]);
  return (
    <View style={[styles.sceneWrap, { height, borderRadius: rounded }]} accessible={false} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 360 180" preserveAspectRatio="xMidYMid slice">{inner}</Svg>
      {children ? <View style={StyleSheet.absoluteFill}>{children}</View> : null}
    </View>
  );
}

/** Full layered, gently animated Quran Immersion backdrop. Static and reduced-motion safe. */
export function ImmersionBackdrop({ ambient, staticMode, reducedMotion, style, children }: {
  ambient: string; artKey?: string; staticMode?: boolean; reducedMotion?: boolean; style?: StyleProp<ViewStyle>; children?: ReactNode;
}) {
  const theme = useTheme();
  const sceneActive = useSceneActive();
  const still = staticMode || reducedMotion || theme.reduceMotion || !sceneActive;
  const scene = useMemo(() => {
    const a = ambient;
    switch (a) {
      case 'ocean':
        return (
          <>
            <Defs>
              <LinearGradient id="im-ocean" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#0E2B44" /><Stop offset="0.46" stopColor="#437A93" /><Stop offset="0.62" stopColor="#D4A98A" /><Stop offset="1" stopColor="#163A4B" /></LinearGradient>
              <RadialGradient id="im-ocean-glow" cx="70%" cy="42%"><Stop offset="0" stopColor="#FFE2B8" stopOpacity=".8" /><Stop offset="1" stopColor="#FFE2B8" stopOpacity="0" /></RadialGradient>
            </Defs>
            <Rect width={400} height={700} fill="url(#im-ocean)" />
            <Rect width={400} height={400} fill="url(#im-ocean-glow)" />
            <Circle cx={285} cy={295} r={38} fill="#FFE8C2" opacity={0.85} />
            <Path d="M0 370c62-18 118-16 200-2s138 14 200-2v340H0z" fill="#17465B" opacity={0.92} />
            {[402, 446, 494, 546, 602, 656].map((y, i) => <Path key={y} d={`M0 ${y}c70 ${i % 2 ? -14 : 12} 134 ${i % 2 ? -12 : 18} 204 0s132 ${i % 2 ? 14 : -10} 196-2`} stroke="#BFE3E6" strokeWidth={i % 2 ? 1.2 : 1.8} opacity={0.2 + i * 0.05} fill="none" />)}
            {[80, 150, 300].map((x) => <Path key={x} d={`M${x} 170q10-9 20 0q10-8 18 1`} stroke="#F4E2C7" strokeWidth={1.6} fill="none" opacity={0.6} />)}
          </>
        );
      case 'rain':
        return (
          <>
            <Defs><LinearGradient id="im-rain" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#0F2024" /><Stop offset="0.55" stopColor="#21433E" /><Stop offset="1" stopColor="#0C1917" /></LinearGradient></Defs>
            <Rect width={400} height={700} fill="url(#im-rain)" />
            <Ellipse cx={110} cy={160} rx={140} ry={90} fill="#3B6B58" opacity={0.45} />
            <Ellipse cx={310} cy={200} rx={150} ry={100} fill="#2C5448" opacity={0.5} />
            {[60, 140, 230, 320, 370].map((x, i) => (
              <G key={x}>
                <Rect x={x} y={250 + (i % 2) * 30} width={16} height={350} fill="#162B26" />
                <Path d={`M${x - 52} ${280 + (i % 2) * 30}c30-40 74-40 104 0l18 40h-140z`} fill="#22463A" opacity={0.7} />
                <Rect x={x} y={270 + (i % 2) * 30} width={16} height={310} fill="#0F211C" />
              </G>
            ))}
            {Array.from({ length: 34 }, (_, i) => <Line key={i} x1={(i * 47) % 420} y1={(i * 83) % 650} x2={((i * 47) % 420) - 16} y2={((i * 83) % 650) + 46} stroke="#CFE7E1" strokeWidth={1.2} opacity={0.22} />)}
            <Ellipse cx={200} cy={640} rx={180} ry={50} fill="#1B3A34" opacity={0.7} />
          </>
        );
      case 'sunrise':
        return (
          <>
            <Defs><LinearGradient id="im-sunrise" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#1D2C47" /><Stop offset="0.4" stopColor="#6A6783" /><Stop offset="0.68" stopColor="#E8A98D" /><Stop offset="1" stopColor="#F6D5A8" /></LinearGradient></Defs>
            <Rect width={400} height={700} fill="url(#im-sunrise)" />
            <Circle cx={270} cy={330} r={52} fill="#FBE4BE" opacity={0.9} />
            <Circle cx={270} cy={330} r={96} fill="#F8D2AC" opacity={0.16} />
            <Path d="M0 420l82-96 54 48 56-86 62 92 56-42 90 104v260H0z" fill="#2B3C57" />
            <Path d="M0 490l88-58 68 34 70-54 80 62 94-40v266H0z" fill="#1B2A3F" />
            <Path d="M138 284l24-26 26 28-25 24zM210 290l20-22 23 24-22 22z" fill="#F2E6E0" opacity={0.55} />
            <Path d="M0 560c90-20 160-18 240 2 58 14 110 12 160 0v138H0z" fill="#162235" />
            <Path d="M72 610c54-22 120-20 180-2s100 20 148 2" stroke="#E9CBA4" strokeWidth={1.4} fill="none" opacity={0.35} />
          </>
        );
      case 'desert':
        return (
          <>
            <Defs><LinearGradient id="im-desert" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#2E2648" /><Stop offset="0.42" stopColor="#8A535E" /><Stop offset="0.64" stopColor="#E5A26E" /><Stop offset="0.8" stopColor="#F6D7A5" /><Stop offset="1" stopColor="#7A4437" /></LinearGradient></Defs>
            <Rect width={400} height={700} fill="url(#im-desert)" />
            <Circle cx={286} cy={390} r={58} fill="#FBE3B0" opacity={0.92} />
            <Circle cx={286} cy={390} r={108} fill="#F7CF95" opacity={0.16} />
            <Path d="M0 486c84-38 142-30 220-6 66 20 124 18 180-4v224H0z" fill="#A9664D" />
            <Path d="M0 546c72-24 152-20 230 6 62 22 112 20 170 2v146H0z" fill="#7A463D" />
            <Path d="M0 612c92-18 162-14 244 4 60 12 104 10 156 0v84H0z" fill="#4B2E34" />
            <Path d="M132 474q50-42 102 0" stroke="#F8D8A8" strokeWidth={1.2} fill="none" opacity={0.4} />
          </>
        );
      case 'moon':
        return (
          <>
            <Defs><LinearGradient id="im-moon" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#0D1830" /><Stop offset="0.62" stopColor="#1D334C" /><Stop offset="1" stopColor="#0B1724" /></LinearGradient></Defs>
            <Rect width={400} height={700} fill="url(#im-moon)" />
            <Stars count={66} seed={3} />
            <Path d="M286 92a58 58 0 1 0 44 96 46 46 0 1 1-44-96z" fill="#F3E4BC" />
            <Circle cx={286} cy={140} r={110} fill="#F4E5BF" opacity={0.08} />
            {[24, 114, 204, 294].map((x) => (
              <G key={x}>
                <Path d={ArchPath(x, 300, 82, 310)} fill="#102131" stroke="#C5A46D" strokeWidth={1.5} opacity={0.9} />
                <Path d={ArchPath(x + 12, 322, 58, 288)} fill="none" stroke="#80AC91" strokeWidth={1} opacity={0.35} />
                <Lantern x={x + 41} y={330} s={0.9} cord={30} />
              </G>
            ))}
            <Rect y={594} width={400} height={106} fill="#0B1723" />
            <Ellipse cx={200} cy={640} rx={178} ry={28} fill="#D6B477" opacity={0.12} />
            <Ellipse cx={200} cy={654} rx={110} ry={18} fill="#8AB7B0" opacity={0.15} />
          </>
        );
      case 'garden':
        return (
          <>
            <Defs><LinearGradient id="im-garden" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#173F36" /><Stop offset="0.48" stopColor="#3C7C63" /><Stop offset="1" stopColor="#0F2A22" /></LinearGradient></Defs>
            <Rect width={400} height={700} fill="url(#im-garden)" />
            <Circle cx={310} cy={110} r={48} fill="#FBEFD2" opacity={0.7} />
            <Circle cx={310} cy={110} r={96} fill="#FBEFD2" opacity={0.1} />
            <Path d={ArchPath(130, 150, 140, 230)} fill="#173D34" stroke="#E7D3A8" strokeWidth={1.8} opacity={0.8} />
            <Ellipse cx={200} cy={610} rx={230} ry={130} fill="#163D32" />
            <Ellipse cx={200} cy={664} rx={200} ry={100} fill="#27604D" />
            {[26, 82, 318, 370].map((x, i) => (
              <G key={x} transform={`translate(${x} ${590 + (i % 2) * 30})`}>
                <Path d="M0 20V-150" stroke="#C5A46D" strokeWidth={3} />
                {[-1, 1].map((s) => [0, 1, 2, 3, 4].map((j) => <Ellipse key={`${s}-${j}`} cx={s * (26 + j * 6)} cy={-140 + j * 24} rx={42} ry={10} fill={i % 2 ? '#4E916F' : '#3E7C5F'} opacity={0.85} transform={`rotate(${s * 24} 0 ${-140 + j * 24})`} />))}
              </G>
            ))}
            {Array.from({ length: 16 }, (_, i) => {
              const x = 40 + ((i * 73) % 330); const y = 520 + ((i * 47) % 140);
              return (
                <G key={i} transform={`translate(${x} ${y}) scale(${0.7 + (i % 3) * 0.22})`}>
                  <Path d="M0 18V-2" stroke="#80AC91" strokeWidth={2} />
                  {[0, 72, 144, 216, 288].map((deg) => <Ellipse key={deg} cx={0} cy={0} rx={7} ry={13} fill={i % 3 === 0 ? '#F6DDE6' : i % 3 === 1 ? '#F8EDDA' : '#EFD3A2'} opacity={0.92} transform={`rotate(${deg}) translate(0 -11)`} />)}
                  <Circle cx={0} cy={0} r={5} fill="#E7C27D" />
                </G>
              );
            })}
          </>
        );
      case 'waterfall':
        return (
          <>
            <Defs><LinearGradient id="im-water" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#14313A" /><Stop offset="0.5" stopColor="#2D6169" /><Stop offset="1" stopColor="#0D2429" /></LinearGradient></Defs>
            <Rect width={400} height={700} fill="url(#im-water)" />
            <Ellipse cx={70} cy={240} rx={130} ry={190} fill="#1D4642" />
            <Ellipse cx={340} cy={260} rx={140} ry={200} fill="#183D3A" />
            <Path d="M150 90h100l-14 360h-72z" fill="#BFE3E4" opacity={0.32} />
            <Path d="M170 90h60l-8 350h-44z" fill="#E4F5F2" opacity={0.28} />
            {Array.from({ length: 14 }, (_, i) => <Line key={i} x1={156 + (i * 7) % 92} y1={100 + (i % 3) * 40} x2={154 + (i * 7) % 92} y2={430} stroke="#F2FCFA" strokeWidth={1.4} opacity={0.25} />)}
            <Ellipse cx={200} cy={492} rx={156} ry={50} fill="#1D4A50" />
            <Ellipse cx={200} cy={488} rx={124} ry={34} fill="#4C8589" opacity={0.65} />
            <Ellipse cx={200} cy={486} rx={64} ry={16} fill="#D7EFEB" opacity={0.35} />
            <Path d="M0 610c64-20 128-16 200 0s136 16 200-4v94H0z" fill="#0D262B" />
            <Circle cx={200} cy={470} r={58} fill="#D9F3EF" opacity={0.1} />
          </>
        );
      case 'clouds':
        return (
          <>
            <Defs><LinearGradient id="im-clouds" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#0B1530" /><Stop offset="0.6" stopColor="#27395B" /><Stop offset="1" stopColor="#0D1426" /></LinearGradient></Defs>
            <Rect width={400} height={700} fill="url(#im-clouds)" />
            <Stars count={42} seed={7} />
            <Circle cx={292} cy={142} r={44} fill="#F4E8CC" opacity={0.9} />
            <Circle cx={292} cy={142} r={88} fill="#F4E8CC" opacity={0.08} />
            {[[70, 220, 130, 42, 0.26], [300, 310, 160, 48, 0.2], [140, 410, 190, 54, 0.18], [310, 500, 150, 46, 0.16], [90, 590, 170, 52, 0.13]].map(([cx, cy, rx, ry, o], i) => (
              <Ellipse key={i} cx={cx} cy={cy} rx={rx} ry={ry} fill="#DCE6F8" opacity={o} />
            ))}
            <Ellipse cx={200} cy={700} rx={240} ry={90} fill="#0A1324" />
          </>
        );
      case 'room':
        return (
          <>
            <Defs><LinearGradient id="im-room" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#2B241B" /><Stop offset="0.55" stopColor="#1F2923" /><Stop offset="1" stopColor="#111914" /></LinearGradient></Defs>
            <Rect width={400} height={700} fill="url(#im-room)" />
            <Path d={ArchPath(120, 80, 160, 270)} fill="none" />
            <Path d={ArchPath(120, 80, 160, 270)} fill="#17272C" stroke="#C5A46D" strokeWidth={1.8} />
            <G opacity={0.85}>{[0, 1, 2, 3].map((row) => [0, 1, 2, 3, 4, 5, 6].map((i) => <Rect key={`${row}-${i}`} x={140 + i * 17} y={200 + row * 34} width={11} height={25} rx={2} fill={['#C5A46D', '#D9A6B6', '#80AC91', '#F1DFC0', '#9AB7C9', '#E7C27D', '#B58F6B'][(i + row) % 7]} opacity={0.9} />))}</G>
            <Rect x={30} y={470} width={340} height={32} rx={6} fill="#3C2E21" />
            <Rect x={70} y={502} width={30} height={150} fill="#2C2118" />
            <Rect x={300} y={502} width={30} height={150} fill="#2C2118" />
            <Ellipse cx={200} cy={452} rx={86} ry={16} fill="#F4E3B8" opacity={0.2} />
            <Path d="M184 450c0-26 12-42 18-52 6 10 18 26 18 52z" fill="#F8EDDA" />
            <Rect x={194} y={450} width={16} height={5} rx={2} fill="#C5A46D" />
            <Circle cx={202} cy={400} r={74} fill="#F6D68F" opacity={0.1} />
            <Rect y={650} width={400} height={50} fill="#0E1511" />
          </>
        );
      case 'snow':
        return (
          <>
            <Defs><LinearGradient id="im-snow" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#122138" /><Stop offset="0.55" stopColor="#4D6F8E" /><Stop offset="1" stopColor="#BFD7E8" /></LinearGradient></Defs>
            <Rect width={400} height={700} fill="url(#im-snow)" />
            <Stars count={24} seed={9} />
            <Path d="M0 420l112-190 68 110 64-148 94 180 62-64v300H0z" fill="#3A5874" />
            <Path d="M180 192l64-100 94 180-58 32-38-70-30 26zM0 420l112-190 40 70-74 96-78 56z" fill="#DDEBF3" opacity={0.75} />
            <Path d="M0 520c86-34 166-30 240-4 58 20 108 20 160 2v182H0z" fill="#C7DCEC" />
            <Path d="M0 590c92-22 176-18 250 2 56 14 100 12 150 0v108H0z" fill="#E6F1F8" />
            {Array.from({ length: 22 }, (_, i) => <Circle key={i} cx={(i * 83) % 400} cy={(i * 61) % 640 + 20} r={i % 4 === 0 ? 2.6 : 1.7} fill="#FFFFFF" opacity={0.55} />)}
            {[56, 334].map((x, i) => (
              <G key={x} transform={`translate(${x} 540) scale(${i ? 1.2 : 1})`}><Path d="M0 40V-50" stroke="#1E342F" strokeWidth={4} /><Path d="M-30-10l30-48 30 48zM-24 4l24-42 24 42z" fill="#25483F" /></G>
            ))}
          </>
        );
      case 'lanterns':
        return (
          <>
            <Defs><LinearGradient id="im-lantern" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#142039" /><Stop offset="0.6" stopColor="#1E3F3A" /><Stop offset="1" stopColor="#0B1622" /></LinearGradient></Defs>
            <Rect width={400} height={700} fill="url(#im-lantern)" />
            <Stars count={46} seed={11} />
            <Path d="M292 70a52 52 0 1 0 40 86 41 41 0 1 1-40-86z" fill="#F3E4BC" />
            <Path d="M28 58c100 30 244 30 350 2" stroke="#D6B477" strokeWidth={1.6} fill="none" />
            {[54, 120, 188, 254, 322, 370].map((x, i) => <Lantern key={x} x={x} y={86 + (i % 3) * 24} s={i % 2 ? 0.95 : 1.25} cord={20 + (i % 3) * 12} />)}
            {[36, 122, 208, 294].map((x) => (
              <G key={x}>
                <Path d={ArchPath(x, 380, 68, 250)} fill="#0F2230" stroke="#D6B477" strokeWidth={1.4} opacity={0.8} />
              </G>
            ))}
            <Rect y={632} width={400} height={68} fill="#0A141E" />
            <Ellipse cx={200} cy={672} rx={180} ry={24} fill="#D6B477" opacity={0.12} />
            <G transform="translate(200 610)"><Ellipse cx={0} cy={0} rx={84} ry={18} fill="#2A5146" /><Ellipse cx={0} cy={-5} rx={62} ry={11} fill="#D6B477" opacity={0.5} /><Ellipse cx={0} cy={-13} rx={42} ry={9} fill="#F8EDDA" opacity={0.7} /></G>
          </>
        );
      default:
        return (
          <>
            <Defs>
              <LinearGradient id="im-stars" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#070D26" /><Stop offset="0.55" stopColor="#18264C" /><Stop offset="1" stopColor="#2D3B66" /></LinearGradient>
              <RadialGradient id="im-stars-neb" cx="30%" cy="34%"><Stop offset="0" stopColor="#6E7BC4" stopOpacity=".4" /><Stop offset="1" stopColor="#6E7BC4" stopOpacity="0" /></RadialGradient>
            </Defs>
            <Rect width={400} height={700} fill="url(#im-stars)" />
            <Rect width={400} height={500} fill="url(#im-stars-neb)" />
            <Stars count={80} seed={2} />
            <Path d="M0 520c120-50 250-44 400 4v176H0z" fill="#0B1428" />
            <Path d="M0 548c116-34 252-26 400 10" stroke="#4D5F99" strokeWidth={1.3} fill="none" opacity={0.5} />
            <Path d="M62 180l8 20 21 2-16 14 5 21-18-11-19 11 5-21-16-14 21-2z" fill="#F8EDDA" opacity={0.55} />
            <Path d="M334 228l6 15 16 1-12 11 4 16-14-9-14 9 4-16-12-11 16-1z" fill="#F8EDDA" opacity={0.45} />
          </>
        );
    }
  }, [ambient]);
  const overlay = useMemo(() => {
    if (still) return null;
    switch (ambient) {
      case 'stars':
      case 'clouds':
        return (
          <>
            <Motion active loop={5200} opacity={[0.25, 0.9]} translateY={[0, 0]} style={[StyleSheet.absoluteFill]}>
              {Array.from({ length: 12 }, (_, i) => <View key={i} style={[styles.starDot, { left: `${(i * 29) % 92}%`, top: `${(i * 37) % 62}%`, width: i % 3 === 0 ? 4 : 2.5, height: i % 3 === 0 ? 4 : 2.5 }]} />)}
            </Motion>
            {ambient === 'clouds' ? <Motion active loop={16000} opacity={[0.7, 1]} translateY={[0, 0]} style={StyleSheet.absoluteFill}><Animated.View style={styles.cloudBand} /></Motion> : null}
          </>
        );
      case 'rain':
        return (
          <Motion active loop={1400} opacity={[0.25, 0.55]} translateY={[0, 160]} style={StyleSheet.absoluteFill}>
            {Array.from({ length: 26 }, (_, i) => <View key={i} style={[styles.rainLine, { left: `${(i * 17) % 98}%`, top: -80 - (i % 5) * 30 }]} />)}
          </Motion>
        );
      case 'lanterns':
      case 'moon':
        return <Motion active loop={3800} opacity={[0.18, 0.48]} translateY={[0, 0]} style={[StyleSheet.absoluteFill, { backgroundColor: '#D6B477' }]}><View /></Motion>;
      case 'garden':
        return (
          <Motion active loop={9000} opacity={[0.35, 0.8]} translateY={[0, 34]} style={StyleSheet.absoluteFill}>
            {Array.from({ length: 12 }, (_, i) => <View key={i} style={[styles.petal, { left: `${(i * 23) % 94}%`, top: `${(i * 19) % 50}%` }]} />)}
          </Motion>
        );
      case 'snow':
        return (
          <Motion active loop={11000} opacity={[0.35, 0.85]} translateY={[0, 60]} style={StyleSheet.absoluteFill}>
            {Array.from({ length: 16 }, (_, i) => <View key={i} style={[styles.snowDot, { left: `${(i * 31) % 94}%`, top: `${(i * 17) % 50}%` }]} />)}
          </Motion>
        );
      case 'waterfall':
      case 'ocean':
        return <Motion active loop={5000} opacity={[0.15, 0.34]} translateY={[0, 18]} style={[styles.waterShimmer, { top: '62%' }]}><View /></Motion>;
      default:
        return null;
    }
  }, [ambient, still]);
  return (
    <View style={[styles.immersion, style]} accessibilityLabel={`${ambient} immersive environment`} accessibilityRole="image">
      <Svg width="100%" height="100%" viewBox="0 0 400 700" preserveAspectRatio="xMidYMid slice" style={StyleSheet.absoluteFill}>{scene}</Svg>
      {overlay}
      <View style={styles.immersionShade} pointerEvents="none" />
      {children ? <View style={styles.immersionContent}>{children}</View> : null}
    </View>
  );
}

// ---- Dua Letter stationery -------------------------------------------------------------------------------------
const FALLBACK_PALETTE = ['#FBF8F1', '#3D3A33', '#C5A46D'];

function Motif({ motif, palette }: { motif: string; palette: string[] }) {
  const [, accent, gold] = [palette[0] ?? FALLBACK_PALETTE[0], palette[1] ?? FALLBACK_PALETTE[1], palette[2] ?? FALLBACK_PALETTE[2]];
  switch (motif) {
    case 'crescent': return <><Path d="M286 58a30 30 0 1 0 24 48 24 24 0 1 1-24-48z" fill={gold} opacity={0.85} /><Stars count={14} seed={3} /></>;
    case 'stars': return <Stars count={26} seed={6} />;
    case 'geo': return <G stroke={gold} fill="none" opacity={0.65}><Path d="M258 150l26 26-26 26-26-26z" /><Path d="M258 132l44 44-44 44-44-44z" opacity={0.5} /><Rect x={264} y={156} width={44} height={44} transform="rotate(45 286 178)" opacity={0.55} /></G>;
    case 'rose':
      return <G transform="translate(286 126)">{[0, 60, 120, 180, 240, 300].map((r) => <Ellipse key={r} cx={0} cy={0} rx={13} ry={27} fill={accent} opacity={0.55} transform={`rotate(${r}) translate(0 -18)`} />)}<Circle r={11} fill={gold} opacity={0.85} /><Path d="M0 26c4 30-8 46-2 66" stroke="#557C60" strokeWidth={2} fill="none" /></G>;
    case 'botanical':
      return <G stroke={accent} strokeWidth={2} fill="none" opacity={0.8}><Path d="M286 64c4 40-2 70 0 104" /><Path d="M286 96c-22-14-28-4-32 6 14 6 26 4 32-6zM286 118c22-14 28-4 32 6-14 6-26 4-32-6zM286 142c-18-10-24-2-28 8 12 4 22 2 28-8z" fill={accent} stroke="none" opacity={0.5} /></G>;
    case 'lanterns':
      return <><Path d="M0 34c98 26 264 26 360 0" stroke={gold} strokeWidth={1.6} fill="none" /><Lantern x={62} y={52} s={0.85} gold={gold} cord={16} /><Lantern x={120} y={38} s={0.62} gold={gold} cord={10} /><Lantern x={300} y={54} s={0.78} gold={gold} cord={18} /></>;
    case 'waves':
      return <G fill="none" stroke={gold} strokeWidth={1.5} opacity={0.7}><Path d="M0 46c42 16 80 16 124 0s84-16 126 0 72 14 110 2" /><Path d="M0 64c42 16 80 16 124 0s84-16 126 0 72 14 110 2" opacity={0.55} /><Path d="M0 82c42 16 80 16 124 0s84-16 126 0 72 14 110 2" opacity={0.35} /></G>;
    case 'shell':
      return <G transform="translate(286 130)"><Path d="M0 38C-44 18-46-22-20-44 0-58 8-44 0-30 8-44 20-58 20-44 46-22 44 18 0 38z" fill={gold} opacity={0.4} /><Path d="M0 34V-30M0 34L-26-10M0 34L26-10M0 34L-34 14M0 34L34 14" stroke={gold} strokeWidth={1.1} opacity={0.6} /></G>;
    case 'petals':
      return (
        <G opacity={0.75}>
          {[[54, 54, 20], [300, 84, 24], [320, 40, 14], [36, 130, 16]].map(([x, y, r], i) => {
            const rr = r ?? 16;
            const xx = x ?? 0;
            const yy = y ?? 0;
            return (
              <G key={i} transform={`translate(${xx} ${yy})`}>
                {[0, 72, 144, 216, 288].map((deg) => <Ellipse key={deg} cx={0} cy={0} rx={rr * 0.36} ry={rr * 0.7} fill={accent} opacity={0.45} transform={`rotate(${deg}) translate(0 -${rr * 0.5})`} />)}
                <Circle r={rr * 0.25} fill={gold} opacity={0.8} />
              </G>
            );
          })}
        </G>
      );
    case 'frame':
      return <G fill="none" stroke={gold} opacity={0.6}><Rect x={16} y={16} width={328} height={148} rx={12} /><Rect x={24} y={24} width={312} height={132} rx={9} opacity={0.6} /><Path d="M170 74l10 10-10 10-10-10z" fill={gold} /></G>;
    case 'arch':
      return <><Path d={ArchPath(236, 34, 96, 132)} fill="none" stroke={gold} strokeWidth={2} opacity={0.7} /><Path d={ArchPath(250, 56, 68, 110)} fill="none" stroke={accent} strokeWidth={1} opacity={0.45} />{[264, 286, 308].map((x) => <Path key={x} d={`M${x} 178V92m-5 8l5-8 5 8`} stroke={gold} strokeWidth={1} fill="none" opacity={0.5} />)}</>;
    case 'palm':
      return <G transform="translate(286 158)"><Path d="M0 18C-4-26-12-56-20-78" stroke={gold} strokeWidth={3} fill="none" /><G fill={accent} opacity={0.75}>{[-60, -30, 0, 30, 60].map((deg) => <Ellipse key={deg} cx={-16} cy={-72} rx={34} ry={7} transform={`rotate(${deg} -16 -72)`} />)}</G></G>;
    case 'tile':
      return <G stroke={gold} fill="none" opacity={0.55}>{[0, 90, 45].map((r) => <Rect key={r} x={20} y={20} width={320} height={140} rx={8} transform={`rotate(${r === 45 ? 0 : 0} 180 90)`} />)}<Path d="M16 16h40v10H26v30H16zM344 164h-40v-10h30v-30h10z" fill={gold} opacity={0.35} stroke="none" /><Path d="M300 146l8 8-8 8-8-8z" fill={gold} /></G>;
    case 'rule':
      return <G stroke={gold} opacity={0.8}><Line x1={50} y1={34} x2={310} y2={34} strokeWidth={1.2} /><Line x1={50} y1={166} x2={310} y2={166} strokeWidth={0.8} opacity={0.5} /><Circle cx={330} cy={34} r={2.4} fill={gold} /></G>;
    case 'sprig':
      return <G transform="translate(296 146)" stroke={accent} fill="none" opacity={0.8}><Path d="M0 24C-6-18-2-48-12-78" strokeWidth={2} /><Ellipse cx={-18} cy={-36} rx={12} ry={5} fill={accent} opacity={0.5} transform="rotate(-30 -18 -36)" /><Ellipse cx={-2} cy={-52} rx={12} ry={5} fill={accent} opacity={0.5} transform="rotate(35 -2 -52)" /><Ellipse cx={-20} cy={-10} rx={11} ry={5} fill={accent} opacity={0.45} transform="rotate(-20 -20 -10)" /></G>;
    case 'eid':
      return <><Stars count={22} seed={4} /><Path d="M286 44a26 26 0 1 0 20 42 21 21 0 1 1-20-42z" fill={gold} />{[50, 80, 310].map((x) => <Path key={x} d={`M${x} 28l10 20-20 1z`} fill={gold} opacity={0.8} />)}</>;
    case 'bunting':
      return <><Path d="M0 28c90 24 250 24 360 0" stroke={gold} strokeWidth={1.4} fill="none" />{[36, 70, 104, 138, 172, 206, 240, 274, 308].map((x, i) => <Path key={x} d={`M${x} ${34 + (i % 2) * 5}l10 22-20 2z`} fill={[gold, accent, '#F8EDDA', '#80AC91'][i % 4]} opacity={0.85} />)}</>;
    case 'garden':
      return <G>{[54, 300, 326].map((x, i) => <G key={x} transform={`translate(${x} ${60 + i * 36})`}>{[0, 72, 144, 216, 288].map((deg) => <Ellipse key={deg} cx={0} cy={0} rx={7} ry={13} fill={i % 2 ? accent : gold} opacity={0.5} transform={`rotate(${deg}) translate(0 -11)`} />)}<Circle r={5} fill={gold} /></G>)}</G>;
    default: return <Stars count={16} seed={8} />;
  }
}

/** Stationery design with original decorative border. Children render above the design (use for letter previews). */
export function StationeryCard({ palette, motif, style, children, rounded = radius.xl }: {
  palette?: string[]; motif?: string; style?: StyleProp<ViewStyle>; children?: ReactNode; rounded?: number;
}) {
  const p = palette && palette.length >= 3 ? palette : FALLBACK_PALETTE;
  const [bg, , gold] = [p[0]!, p[1]!, p[2]!];
  return (
    <View style={[{ backgroundColor: bg, borderRadius: rounded, overflow: 'hidden', borderWidth: 1, borderColor: gold + '77' }, style]}>
      <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 360 180" preserveAspectRatio="xMidYMid slice">
        <Defs><LinearGradient id="st-paper" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={bg} /><Stop offset="1" stopColor={bg} stopOpacity={0.88} /></LinearGradient></Defs>
        <Rect width={360} height={180} fill="url(#st-paper)" />
        <Motif motif={motif ?? 'rule'} palette={p} />
      </Svg>
      <View style={children ? { padding: space.lg, gap: space.xs } : { height: 180 }}>{children}</View>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 1, borderColor: gold + '44', borderRadius: rounded }]} />
    </View>
  );
}

/** Animated letter opening: envelope flap lifts and the letter card rises. Respects reduced motion. */
export function LetterReveal({ visible, children, onOpenComplete }: { visible: boolean; children: ReactNode; onOpenComplete?: () => void }) {
  const { reduceMotion } = useTheme();
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible) { anim.setValue(0); return; }
    if (reduceMotion) { anim.setValue(1); onOpenComplete?.(); return; }
    Animated.timing(anim, { toValue: 1, duration: 850, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => onOpenComplete?.());
  }, [visible, anim, reduceMotion, onOpenComplete]);
  const { width } = { width: 300 };
  void width;
  return (
    <View style={{ alignItems: 'center', gap: space.md }}>
      <View style={{ width: 120, height: 86, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={120} height={86} viewBox="0 0 120 86">
          <Rect x={6} y={28} width={108} height={54} rx={8} fill="#E7D9BE" stroke="#C5A46D" strokeWidth={1.5} />
          <Path d="M6 30l54 34 54-34" fill="none" stroke="#C5A46D" strokeWidth={1.4} />
          <Path d="M60 22a12 12 0 1 0 9 19 9 9 0 1 1-9-19z" fill="#C5A46D" />
        </Svg>
      </View>
      <Animated.View style={{ width: '100%', opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }), transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [46, 0] }) }, { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] }}>
        {children}
      </Animated.View>
    </View>
  );
}

// ---- Dua Garden ------------------------------------------------------------------------------------------------
export function GardenFlower({ flower, colors, size = 44 }: { flower: string; colors?: string[]; size?: number }) {
  const meta: Record<string, [string, string, string]> = {
    jasmine: ['#FBF8F0', '#F3E8C8', '#5D8C6B'], rose: ['#E6A0B9', '#C27090', '#5D8C6B'], daisy: ['#FFFDF7', '#E8C56B', '#6A9573'],
    lavender: ['#B8B4D5', '#8F8CC0', '#6A9573'], tulip: ['#E7A3B5', '#D45D8C', '#6A9573'], olive: ['#A9BE93', '#6F8F65', '#7B5B3A'],
    bluebell: ['#9FB8E8', '#6D8FD0', '#6A9573'], lotus: ['#F4C5D6', '#E7C27D', '#6A9573'], marigold: ['#F0B25B', '#D98B2B', '#6A9573'], iris: ['#C3ADD9', '#9577BB', '#6A9573'],
  };
  const [petal, center, stem] = colors ?? meta[flower] ?? meta.jasmine!;
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Path d="M32 62V34" stroke={stem} strokeWidth={3} strokeLinecap="round" />
      <Path d="M32 46c-10-2-14-8-16-14 8 0 14 4 16 10zM32 52c10-2 14-7 16-13-8 0-14 4-16 9z" fill={stem} opacity={0.75} />
      {[0, 60, 120, 180, 240, 300].map((deg) => <Ellipse key={deg} cx={32} cy={32} rx={7} ry={15} fill={petal} opacity={0.95} transform={`rotate(${deg} 32 32) translate(0 -12)`} />)}
      <Circle cx={32} cy={32} r={8} fill={center} />
      <Circle cx={30} cy={30} r={3} fill="#FFFFFF" opacity={0.35} />
    </Svg>
  );
}

// ---- Eid greeting cards ----------------------------------------------------------------------------------------
export function EidCardArt({ cardKey, height = 160, children }: { cardKey: string; height?: number; children?: ReactNode }) {
  const themes: Record<string, { bg: [string, string]; accent: string; motif: 'lantern' | 'crescent' | 'garden' | 'stars' | 'bunting' | 'rose' | 'ivory' | 'emerald' }> = {
    'eid-lantern': { bg: ['#142039', '#245447'], accent: '#D6B477', motif: 'lantern' },
    'eid-crescent': { bg: ['#1B2B4A', '#4A3B61'], accent: '#F3D9A6', motif: 'crescent' },
    'eid-garden': { bg: ['#224C3D', '#4F8A6B'], accent: '#F7D4E1', motif: 'garden' },
    'eid-stars': { bg: ['#101C31', '#2F4B66'], accent: '#EAD6A4', motif: 'stars' },
    'eid-bunting': { bg: ['#4B2A38', '#7A4A52'], accent: '#F5DFC2', motif: 'bunting' },
    'eid-rose': { bg: ['#5B2A45', '#B85A7E'], accent: '#FBE2E9', motif: 'rose' },
    'eid-ivory': { bg: ['#FBF4E6', '#F1E3C8'], accent: '#9B7A3C', motif: 'ivory' },
    'eid-emerald': { bg: ['#173E35', '#2F7B60'], accent: '#E7C27D', motif: 'emerald' },
  };
  const t = themes[cardKey] ?? themes['eid-lantern']!;
  return (
    <View style={{ height, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: t.bg[0] }}>
      <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 360 170" preserveAspectRatio="xMidYMid slice">
        <Defs><LinearGradient id={`eid-${cardKey}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={t.bg[0]} /><Stop offset="1" stopColor={t.bg[1]} /></LinearGradient></Defs>
        <Rect width={360} height={170} fill={`url(#eid-${cardKey})`} />
        {t.motif === 'lantern' || t.motif === 'emerald' ? <><Stars count={18} seed={4} /><Lantern x={54} y={30} s={0.9} gold={t.accent} cord={16} /><Lantern x={308} y={38} s={0.75} gold={t.accent} cord={20} /><Path d={ArchPath(128, 42, 104, 118)} fill="none" stroke={t.accent} strokeWidth={1.5} opacity={0.45} /></> : null}
        {t.motif === 'crescent' ? <><Stars count={22} seed={6} /><Path d="M276 26a38 38 0 1 0 28 62 29 29 0 1 1-28-62z" fill={t.accent} opacity={0.95} /><Circle cx={276} cy={58} r={58} fill={t.accent} opacity={0.08} /></> : null}
        {t.motif === 'garden' ? <><Circle cx={304} cy={34} r={24} fill={t.accent} opacity={0.3} /><G>{Array.from({ length: 9 }, (_, i) => <G key={i} transform={`translate(${28 + (i * 39) % 310} ${120 + (i % 3) * 16})`}>{[0, 72, 144, 216, 288].map((deg) => <Ellipse key={deg} cx={0} cy={0} rx={5} ry={10} fill={t.accent} opacity={0.55} transform={`rotate(${deg}) translate(0 -9)`} />)}<Circle r={4} fill="#E7C27D" /></G>)}</G></> : null}
        {t.motif === 'stars' ? <Stars count={40} seed={8} /> : null}
        {t.motif === 'bunting' ? <><Path d="M0 24c90 24 250 24 360 0" stroke={t.accent} strokeWidth={1.5} fill="none" />{[34, 68, 102, 136, 170, 204, 238, 272, 306, 336].map((x, i) => <Path key={x} d={`M${x} ${30 + (i % 2) * 6}l10 24-20 2z`} fill={[t.accent, '#F3C7D5', '#80AC91', '#F8EDDA'][i % 4]} opacity={0.9} />)}</> : null}
        {t.motif === 'rose' ? <><G>{[44, 316].map((x) => <G key={x} transform={`translate(${x} 116)`}>{[0, 60, 120, 180, 240, 300].map((deg) => <Ellipse key={deg} cx={0} cy={0} rx={10} ry={22} fill={t.accent} opacity={0.5} transform={`rotate(${deg}) translate(0 -14)`} />)}<Circle r={8} fill="#F3D9A6" /></G>)}</G><Stars count={12} seed={3} /></> : null}
        {t.motif === 'ivory' ? <><G stroke={t.accent} fill="none" opacity={0.6}><Rect x={14} y={14} width={332} height={142} rx={14} /><Rect x={22} y={22} width={316} height={126} rx={10} /><Path d="M180 70l14 14-14 14-14-14z" fill={t.accent} /></G></> : null}
      </Svg>
      {children ? <View style={{ flex: 1, padding: space.lg, justifyContent: 'flex-end' }}>{children}</View> : null}
    </View>
  );
}

// ---- Discovery illustrations ------------------------------------------------------------------------------------
export function DiscoveryArt({ artKey, height = 140 }: { artKey: string; height?: number }) {
  const palette = ['#173D34', '#2C6A56', '#C5A46D', '#F8EDDA'];
  const art = useMemo(() => {
    switch (artKey) {
      case 'quran': return <><Path d="M110 108c22-12 42-12 70 0 28-12 48-12 70 0V62c-22-10-42-10-70 2-28-12-48-12-70-2z" fill="#F8EDDA" stroke="#C5A46D" strokeWidth={2} /><Path d="M180 64v44" stroke="#C5A46D" strokeWidth={2} /><Path d="M128 78c18-6 30-6 42 0M190 78c12-6 24-6 42 0M128 88c18-6 30-6 42 0M190 88c12-6 24-6 42 0" stroke="#8B6D3A" strokeWidth={1.2} fill="none" opacity={0.7} /></>;
      case 'kaaba': return <><Rect y={92} width={360} height={48} fill="#0B1A17" opacity={0.7} /><Rect x={142} y={48} width={76} height={72} fill="#151515" /><Rect x={142} y={60} width={76} height={8} fill="#C5A46D" /><Rect x={148} y={54} width={64} height={4} fill="#C5A46D" opacity={0.7} /><Circle cx={180} cy={44} r={42} fill="none" stroke="#C5A46D" strokeWidth={1.2} opacity={0.4} /></>;
      case 'madinah':
      case 'mosque': return <><Rect y={116} width={360} height={24} fill="#0E201B" /><Rect x={120} y={76} width={120} height={44} fill="#F1E5CD" /><Path d="M120 78c20-30 40-42 60-52 20 10 40 22 60 52z" fill="#2F7A60" /><Rect x={156} y={46} width={48} height={68} rx={24} fill="#173D34" /><Path d="M180 22v20" stroke="#C5A46D" strokeWidth={2} /><Path d="M172 32a9 9 0 1 0 14 12 7 7 0 1 1-14-12z" fill="#C5A46D" /><Rect x={70} y={50} width={14} height={70} fill="#F1E5CD" /><Rect x={276} y={50} width={14} height={70} fill="#F1E5CD" /></>;
      case 'library': return <><Rect x={86} y={40} width={188} height={112} fill="#F4E9D4" opacity={0.15} /><Rect x={86} y={40} width={188} height={112} fill="none" stroke="#C5A46D" strokeWidth={1.2} />{[0, 1, 2].map((r) => [0, 1, 2, 3, 4, 5, 6].map((i) => <Rect key={`${r}-${i}`} x={102 + i * 22} y={62 + r * 28} width={14} height={20} rx={2} fill={['#C5A46D', '#80AC91', '#D9A6B6', '#F8EDDA'][(i + r) % 4]} opacity={0.85} />))}<Path d={ArchPath(152, 30, 56, 120)} fill="none" stroke="#C5A46D" strokeWidth={1.3} opacity={0.6} /></>;
      case 'stars': return <><Stars count={20} seed={2} /><Circle cx={180} cy={86} r={46} fill="none" stroke="#C5A46D" strokeWidth={1.4} opacity={0.8} /><Path d="M180 40v92M134 86h92" stroke="#C5A46D" strokeWidth={0.8} opacity={0.4} /><Path d="M164 92a17 17 0 1 0 24 18 13 13 0 1 1-24-18z" fill="#F3DFB2" /></>;
      case 'paper': return <><Rect x={120} y={40} width={120} height={104} rx={4} fill="#F8EDDA" transform="rotate(-6 180 92)" /><Rect x={132} y={34} width={120} height={104} rx={4} fill="#FFF8EA" transform="rotate(4 192 86)" stroke="#C5A46D" strokeWidth={1.2} />{[0, 1, 2, 3].map((i) => <Line key={i} x1={150} y1={62 + i * 16} x2={236} y2={62 + i * 16} stroke="#9B8155" strokeWidth={1.4} opacity={0.55} />)}</>;
      case 'calligraphy': return <><Circle cx={180} cy={88} r={48} fill="none" stroke="#C5A46D" strokeWidth={1.4} /><Path d="M156 104c14-30 24-42 30-42 8 0 2 24 12 24 10 0 14-14 20-22" stroke="#F8EDDA" strokeWidth={3.5} fill="none" strokeLinecap="round" opacity={0.9} /><Path d="M150 118h62" stroke="#C5A46D" strokeWidth={2} opacity={0.7} /></>;
      default: return <><Path d={ArchPath(136, 32, 88, 114)} fill="none" /><Path d={ArchPath(136, 32, 88, 114)} fill="#173D34" stroke="#C5A46D" strokeWidth={1.6} /><Path d="M180 58l16 20-16 20-16-20z" fill="none" stroke={palette[2]!} strokeWidth={1.2} /><Stars count={12} seed={5} /></>;
    }
  }, [artKey, palette]);
  return (
    <View style={{ height, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#173D34' }} accessible={false}>
      <Svg width="100%" height="100%" viewBox="0 0 360 170" preserveAspectRatio="xMidYMid slice">{art}</Svg>
    </View>
  );
}

// ---- Reflection card backgrounds --------------------------------------------------------------------------------
export function ReflectionCardBackdrop({ styleKey, children, style }: { styleKey: string; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const themes: Record<string, { bg: [string, string]; accent: string }> = {
    'emerald-arch': { bg: ['#173D34', '#245447'], accent: '#D6B477' },
    'midnight-gold': { bg: ['#142039', '#1E3354'], accent: '#E7C27D' },
    'sage-botanical': { bg: ['#EEF5EF', '#DCEADF'], accent: '#54806A' },
    'desert-dawn': { bg: ['#4B2E38', '#B66C4A'], accent: '#FBE2B8' },
    'blossom-silk': { bg: ['#FCECF2', '#F6D5E2'], accent: '#B85A7E' },
    'lantern-night': { bg: ['#111D31', '#245447'], accent: '#D6B477' },
    'ocean-mist': { bg: ['#12314A', '#2D657C'], accent: '#CFE6ED' },
    'rose-garden': { bg: ['#FFF5F7', '#F8E3E8'], accent: '#C06A84' },
  };
  const t = themes[styleKey] ?? themes['emerald-arch']!;
  return (
    <View style={[{ borderRadius: radius.xl, overflow: 'hidden', backgroundColor: t.bg[0] }, style]}>
      <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 360 220" preserveAspectRatio="xMidYMid slice">
        <Defs><LinearGradient id={`rc-${styleKey}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={t.bg[0]} /><Stop offset="1" stopColor={t.bg[1]} /></LinearGradient></Defs>
        <Rect width={360} height={220} fill={`url(#rc-${styleKey})`} />
        <Path d={ArchPath(110, 18, 140, 220)} fill="none" stroke={t.accent} strokeWidth={1.2} opacity={0.28} />
        <Path d={ArchPath(128, 40, 104, 220)} fill="none" stroke={t.accent} strokeWidth={0.8} opacity={0.22} />
        <Circle cx={306} cy={40} r={30} fill={t.accent} opacity={0.12} />
        <Path d={`M0 196c70-18 126-14 184-2s116 14 176-4v30H0z`} fill={t.accent} opacity={0.1} />
        <Stars count={12} seed={4} />
      </Svg>
      <View style={{ padding: space.lg, gap: space.sm }}>{children}</View>
    </View>
  );
}

// ---- Seasonal home overlay (used inside the virtual home and preview screen) ------------------------------------
export function SeasonalDecorLayer({ items, minHeight = 0, opacity = 1 }: { items: { key: string; artKey: string; slot: string }[]; minHeight?: number; opacity?: number }) {
  const positions: Record<string, { top?: number | `${number}%`; bottom?: number; left?: number | `${number}%`; right?: number | `${number}%`; width: number }> = {
    ceiling: { top: -6, left: '8%', width: 70 }, lamp: { top: '6%', right: '10%', width: 72 }, wall: { top: '16%', left: '6%', width: 68 },
    window: { top: '4%', left: '32%', width: 86 }, table: { top: '46%', right: '12%', width: 76 }, seating: { top: '42%', left: '8%', width: 74 },
    floor: { bottom: 8, right: '22%', width: 72 }, rug: { bottom: 0, left: '18%', width: 120 },
  };
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity, minHeight }]}>
      {items.slice(0, 8).map((item, i) => {
        const pos = positions[item.slot] ?? { top: `${12 + (i % 4) * 18}%` as const, left: `${8 + (i % 3) * 30}%` as const, width: 64 };
        const { width, ...rest } = pos;
        const src = seasonalArt[item.artKey];
        if (!src) return null;
        return <Image key={item.key} source={src} accessible={false} style={{ position: 'absolute', ...rest, width, height: width }} resizeMode="contain" />;
      })}
    </View>
  );
}

// ---- Countdown crescent -----------------------------------------------------------------------------------------
export function CrescentCountdown({ days, label, reducedMotion }: { days: number; label?: string; reducedMotion?: boolean }) {
  const theme = useTheme();
  const sceneActive = useSceneActive();
  const still = reducedMotion || theme.reduceMotion || !sceneActive;
  return (
    <View style={{ alignItems: 'center', gap: space.xs }}>
      <Motion active={!still} loop={4200} opacity={[0.82, 1]} translateY={[0, -4]}>
        <Svg width={132} height={132} viewBox="0 0 132 132">
          <Defs><RadialGradient id="cres-glow"><Stop offset="0" stopColor="#F6E3B4" stopOpacity=".45" /><Stop offset="1" stopColor="#F6E3B4" stopOpacity="0" /></RadialGradient></Defs>
          <Circle cx={66} cy={66} r={62} fill="url(#cres-glow)" />
          <Stars count={18} seed={5} />
          <Path d="M86 32a38 38 0 1 0 26 64 30 30 0 1 1-26-64z" fill="#F3E1B3" />
          <Circle cx={98} cy={48} r={3} fill="#FFF6D9" />
        </Svg>
      </Motion>
      <Text variant="display" color="#F8EDDA" style={{ fontSize: 40, lineHeight: 44 }}>{days}</Text>
      {label ? <Text variant="small" color="#E7D6B8" center>{label}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sceneWrap: { overflow: 'hidden', backgroundColor: '#142039' },
  immersion: { flex: 1, overflow: 'hidden', backgroundColor: '#0B1224' },
  immersionShade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(7,12,24,0.18)' },
  immersionContent: { flex: 1, width: '100%' },
  starDot: { position: 'absolute', borderRadius: 3, backgroundColor: '#FFF6DA' },
  cloudBand: { position: 'absolute', left: '-20%', top: '24%', width: '80%', height: 90, borderRadius: 60, backgroundColor: 'rgba(219,230,248,0.16)' },
  rainLine: { position: 'absolute', width: 1.4, height: 46, backgroundColor: 'rgba(210,235,232,0.45)', transform: [{ rotate: '14deg' }] },
  petal: { position: 'absolute', width: 7, height: 11, borderRadius: 6, backgroundColor: 'rgba(248,214,227,0.7)' },
  snowDot: { position: 'absolute', width: 4, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.8)' },
  waterShimmer: { position: 'absolute', left: 0, right: 0, height: 120, backgroundColor: 'rgba(200,238,240,0.24)', borderRadius: 90 },
});
