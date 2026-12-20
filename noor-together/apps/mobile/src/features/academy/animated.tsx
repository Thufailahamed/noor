/** Phase 10.2 character & scene animation.
 *  Layered SVG figures animated on-device with Reanimated shared values. Motion is a small
 *  state machine (idle / listening / speaking / thinking) with blended transitions rather
 *  than rigid loops. Reduced motion renders a still frame immediately; all timers clean up
 *  on unmount or prop changes. No network, no server rendering, no new native modules. */
import { useEffect, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { AcademyCharacter, AcademyEnvironment, CharacterExpression } from '@noor-together/types';

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (alive) setReduced(v); }).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { alive = false; sub.remove(); };
  }, []);
  return reduced;
}

const FALLBACK_PALETTE: AcademyCharacter['palette'] = { skin: '#E8B98A', hair: '#2B2118', clothing: '#327A62', accent: '#C5A46D' };

function mouthPath(expression: CharacterExpression, open: boolean): string {
  if (open) return 'M52 67 Q60 76 68 67 Q60 72 52 67';
  switch (expression) {
    case 'happy': return 'M42 66 Q60 80 78 66';
    case 'surprised': return 'M52 66 Q60 78 68 66 Q60 74 52 66';
    case 'concerned': return 'M44 72 Q60 62 76 72';
    case 'tired': return 'M46 72 Q60 68 74 72';
    case 'thoughtful': return 'M48 70 Q60 66 72 70';
    case 'reflective': return 'M50 70 Q60 74 70 70';
    default: return 'M48 68 Q60 74 72 68';
  }
}

function browPath(expression: CharacterExpression, left: boolean): string {
  switch (expression) {
    case 'concerned': return left ? 'M38 44 L54 50' : 'M66 50 L82 44';
    case 'surprised': return left ? 'M38 42 Q46 38 54 42' : 'M66 42 Q74 38 82 42';
    case 'thoughtful': return left ? 'M38 46 L54 48' : 'M66 48 L82 46';
    case 'tired': return left ? 'M38 48 L54 50' : 'M66 50 L82 48';
    default: return left ? 'M38 48 Q46 44 54 48' : 'M66 48 Q74 44 82 48';
  }
}

/** Deterministic, modest palette variant locked to the same character across every scene. */
function paletteOf(character: { palette?: AcademyCharacter['palette'] } | undefined, dimmed: boolean) {
  const base = character?.palette ?? FALLBACK_PALETTE;
  return dimmed ? { ...base, clothing: base.accent, accent: base.clothing } : base;
}

export function AnimatedCharacter({
  character, expression = 'neutral', pose = 'standing', speaking = false, listening = false,
  size = 150, reducedMotion = false, dimmed = false,
}: {
  character: AcademyCharacter | { palette: AcademyCharacter['palette'] } | undefined;
  expression?: CharacterExpression; pose?: 'standing' | 'sitting' | 'walking';
  speaking?: boolean; listening?: boolean; size?: number; reducedMotion?: boolean; dimmed?: boolean;
}) {
  const palette = paletteOf(character, dimmed);
  const breathe = useSharedValue(0);
  const tilt = useSharedValue(0);
  const [blink, setBlink] = useState(false);
  const [mouthOpen, setMouthOpen] = useState(false);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(breathe); cancelAnimation(tilt);
      breathe.value = 0; tilt.value = 0;
      return;
    }
    breathe.value = withRepeat(
      withSequence(
        withTiming(speaking ? -2.6 : listening ? -1.2 : -1.8, { duration: speaking ? 280 : 1400, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: speaking ? 280 : 1400, easing: Easing.inOut(Easing.sin) }),
      ),
      -1, false,
    );
    tilt.value = withSpring(listening ? 3.2 : speaking ? 1.4 : 0, { damping: 14, stiffness: 90 });
    return () => { cancelAnimation(breathe); cancelAnimation(tilt); };
  }, [reducedMotion, speaking, listening, breathe, tilt]);

  useEffect(() => {
    if (reducedMotion) { setBlink(false); setMouthOpen(false); return; }
    let alive = true;
    let closeBlink: ReturnType<typeof setTimeout> | undefined;
    const blinkLoop = setInterval(() => {
      if (!alive) return;
      setBlink(true);
      closeBlink = setTimeout(() => { if (alive) setBlink(false); }, 130);
    }, 3800);
    let mouthLoop: ReturnType<typeof setInterval> | undefined;
    if (speaking) {
      mouthLoop = setInterval(() => { if (alive) setMouthOpen((v) => !v); }, 190);
    } else {
      setMouthOpen(false);
    }
    return () => {
      alive = false;
      clearInterval(blinkLoop);
      if (closeBlink) clearTimeout(closeBlink);
      if (mouthLoop) clearInterval(mouthLoop);
    };
  }, [reducedMotion, speaking]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: breathe.value }, { rotate: `${tilt.value}deg` }],
    opacity: dimmed ? 0.68 : 1,
  }));

  const eyeY = blink ? 1.4 : 3.2;
  const seated = pose === 'sitting';
  const gid = `cloth-${palette.clothing.replace('#', '')}-${dimmed ? 'd' : 's'}`;
  return (
    <Animated.View style={[animStyle, { alignItems: 'center' }]} accessibilityRole="image" accessibilityLabel="Fictional educational character">
      <Svg width={size * 0.72} height={size} viewBox="0 0 120 176">
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={palette.clothing} />
            <Stop offset="1" stopColor={palette.clothing} stopOpacity={0.82} />
          </LinearGradient>
        </Defs>
        {seated ? (
          <G>
            <Rect x={28} y={128} width={64} height={14} rx={6} fill={palette.clothing} opacity={0.92} />
            <Rect x={20} y={142} width={14} height={24} rx={6} fill={palette.clothing} />
            <Rect x={86} y={142} width={14} height={24} rx={6} fill={palette.clothing} />
          </G>
        ) : pose === 'walking' ? (
          <G>
            <Path d="M42 124 L32 168 M78 124 L88 168" stroke={palette.clothing} strokeWidth={14} strokeLinecap="round" />
            <Path d="M36 164 L28 170 M84 164 L92 170" stroke={palette.hair} strokeWidth={7} strokeLinecap="round" />
          </G>
        ) : (
          <G>
            <Rect x={41} y={120} width={14} height={46} rx={7} fill={palette.clothing} />
            <Rect x={65} y={120} width={14} height={46} rx={7} fill={palette.clothing} />
            <Rect x={38} y={162} width={20} height={8} rx={4} fill={palette.hair} />
            <Rect x={62} y={162} width={20} height={8} rx={4} fill={palette.hair} />
          </G>
        )}
        <Path d={seated ? 'M32 82 Q22 102 32 118' : 'M32 82 Q25 104 34 122'} stroke={palette.clothing} strokeWidth={11} strokeLinecap="round" fill="none" />
        <Path d={listening ? 'M88 82 Q102 96 96 114' : 'M88 82 Q97 102 88 122'} stroke={palette.clothing} strokeWidth={11} strokeLinecap="round" fill="none" />
        <Ellipse cx={88} cy={122} rx={7} ry={7} fill={palette.skin} />
        <Rect x={34} y={74} width={52} height={52} rx={16} fill={`url(#${gid})`} />
        <Rect x={34} y={74} width={52} height={10} rx={5} fill={palette.accent} opacity={0.92} />
        {speaking || listening ? <Path d="M86 84 Q92 92 86 100" stroke={palette.accent} strokeWidth={2} strokeLinecap="round" fill="none" opacity={0.7} /> : null}
        <Circle cx={60} cy={46} r={30} fill={palette.skin} />
        {palette.hijab ? (
          <>
            <Path d="M30 48 Q30 12 60 12 Q90 12 90 48 Q92 72 78 78 L42 78 Q28 72 30 48" fill={palette.hijab} />
            <Path d="M37 44 Q40 24 60 22 Q80 24 83 44 Q70 34 60 36 Q48 34 37 44" fill={palette.hijab} opacity={0.85} />
            <Ellipse cx={60} cy={50} rx={21} ry={23} fill={palette.skin} />
          </>
        ) : (
          <>
            <Path d="M30 44 Q34 14 60 13 Q86 14 90 44 Q78 28 60 30 Q42 28 30 44" fill={palette.hair} />
            <Path d="M33 42 Q32 56 36 60" stroke={palette.hair} strokeWidth={5} strokeLinecap="round" fill="none" />
          </>
        )}
        <Path d={browPath(expression, true)} stroke={palette.hair} strokeWidth={2.6} strokeLinecap="round" fill="none" />
        <Path d={browPath(expression, false)} stroke={palette.hair} strokeWidth={2.6} strokeLinecap="round" fill="none" />
        <Ellipse cx={48} cy={55} rx={3.2} ry={eyeY} fill="#241A12" />
        <Ellipse cx={72} cy={55} rx={3.2} ry={eyeY} fill="#241A12" />
        {blink ? null : <Circle cx={49.2} cy={53.6} r={1} fill="#FFFFFF" opacity={0.85} />}
        {blink ? null : <Circle cx={73.2} cy={53.6} r={1} fill="#FFFFFF" opacity={0.85} />}
        <Path d={mouthPath(expression, mouthOpen && speaking)} stroke="#7A4A3A" strokeWidth={2.8} strokeLinecap="round" fill="none" />
        {expression === 'tired' ? <Path d="M44 84 Q48 88 52 84 M68 84 Q72 88 76 84" stroke={palette.hair} strokeWidth={1.6} fill="none" opacity={0.55} /> : null}
        {expression === 'thoughtful' || expression === 'reflective' ? <Circle cx={82} cy={68} r={2} fill={palette.accent} opacity={0.5} /> : null}
      </Svg>
    </Animated.View>
  );
}

/** A composed procedural scene keyed by the environment registry. Objects are positioned on a
 *  warm perspective stage rather than scattered randomly; camera framing shifts and scales. */
export function StorySceneBackground({ environment, night = false, camera = 'center', reducedMotion = false, children }: {
  environment: AcademyEnvironment | undefined; night?: boolean; camera?: 'left' | 'center' | 'right' | 'wide' | 'close';
  reducedMotion?: boolean; children?: React.ReactNode;
}) {
  const palette = environment ? (night ? environment.night : environment.day) : { skyTop: '#F3E9D2', skyBottom: '#FAF7EF', ground: '#D9C7A7', accent: '#80AC91' };
  const shift = useSharedValue(0);
  const scale = useSharedValue(1);
  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(shift); cancelAnimation(scale);
      shift.value = 0; scale.value = 1;
      return;
    }
    shift.value = withSpring(camera === 'left' ? 16 : camera === 'right' ? -16 : 0, { damping: 18, stiffness: 60 });
    scale.value = withSpring(camera === 'close' ? 1.06 : camera === 'wide' ? 0.94 : 1, { damping: 18, stiffness: 60 });
    return () => { cancelAnimation(shift); cancelAnimation(scale); };
  }, [camera, reducedMotion, shift, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: shift.value }, { scale: scale.value }] }));
  const objects = environment?.objects ?? [];
  const hasArch = objects.some((o) => /arch|window|door/.test(o));
  const hasLamp = objects.some((o) => /lamp|lantern|light|pendant/.test(o));
  const hasShelf = objects.some((o) => /shelf|book|photo|menu/.test(o));
  const hasTable = objects.some((o) => /table|desk|bench|counter|chair|sofa|seat/.test(o));
  const hasPlant = objects.some((o) => /plant|tree|flower|garden|fountain|lake/.test(o));
  const isOutdoor = /garden|park|courtyard|seaside|balcony/.test(environment?.key ?? '');
  return (
    <View style={{ overflow: 'hidden', borderRadius: 22, backgroundColor: palette.skyTop }}>
      <Animated.View style={style}>
        <Svg width="100%" height={252} viewBox="0 0 360 252" preserveAspectRatio="xMidYMid slice" accessibilityRole="image" accessibilityLabel={environment ? `Illustrated ${environment.title} scene` : 'Illustrated scene'}>
          <Defs>
            <LinearGradient id="scene-sky" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={palette.skyTop} />
              <Stop offset="1" stopColor={palette.skyBottom} />
            </LinearGradient>
            <LinearGradient id="scene-floor" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={palette.ground} />
              <Stop offset="1" stopColor={night ? '#1C242B' : '#B9A685'} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={360} height={252} fill="url(#scene-sky)" />
          {night ? (
            <G>
              <Circle cx={298} cy={46} r={21} fill="#FAF7EF" opacity={0.94} />
              <Circle cx={290} cy={42} r={18} fill={palette.skyTop} opacity={0.92} />
              <Circle cx={54} cy={48} r={2.2} fill="#FAF7EF" /><Circle cx={112} cy={28} r={1.8} fill="#FAF7EF" />
              <Circle cx={198} cy={42} r={2} fill="#FAF7EF" /><Circle cx={252} cy={24} r={1.6} fill="#FAF7EF" />
            </G>
          ) : (
            <G>
              <Circle cx={300} cy={46} r={26} fill="#F0D28B" opacity={0.9} />
              <Circle cx={300} cy={46} r={36} fill="#F0D28B" opacity={0.18} />
            </G>
          )}
          {isOutdoor ? (
            <G>
              <Path d="M0 164 Q70 128 140 156 Q220 132 360 162 L360 210 L0 210 Z" fill={palette.accent} opacity={0.42} />
              {hasPlant ? (
                <G>
                  <Rect x={48} y={138} width={10} height={46} rx={5} fill={night ? '#3B2E22' : '#7B5C3B'} />
                  <Circle cx={53} cy={124} r={32} fill={palette.accent} opacity={0.88} />
                  <Circle cx={292} cy={136} r={26} fill={palette.accent} opacity={0.72} />
                  <Circle cx={240} cy={118} r={20} fill={palette.accent} opacity={0.6} />
                </G>
              ) : null}
            </G>
          ) : null}
          {hasArch ? (
            <G>
              <Rect x={22} y={54} width={92} height={116} rx={10} fill={palette.accent} opacity={0.26} />
              <Path d="M38 170 V98 Q38 68 68 68 Q98 68 98 98 V170 Z" fill={night ? '#27354B' : '#D7E6F3'} opacity={0.85} />
              <Rect x={64} y={72} width={8} height={98} fill={palette.accent} opacity={0.45} />
              <Rect x={38} y={116} width={60} height={6} fill={palette.accent} opacity={0.4} />
              <Rect x={16} y={166} width={104} height={8} rx={4} fill={palette.ground} />
            </G>
          ) : null}
          {hasShelf ? (
            <G>
              <Rect x={248} y={68} width={88} height={102} rx={6} fill={night ? '#1E2A36' : '#E3D6BF'} opacity={0.92} />
              <Rect x={254} y={104} width={76} height={4} fill={palette.accent} opacity={0.6} />
              <Rect x={254} y={136} width={76} height={4} fill={palette.accent} opacity={0.6} />
              {[0, 1, 2, 3, 4].map((i) => (
                <Rect key={`b1-${i}`} x={260 + i * 12} y={84 + (i % 2) * 4} width={8} height={18} rx={1.5} fill={i % 2 ? palette.accent : '#C5A46D'} opacity={0.85} />
              ))}
              {[0, 1, 2, 3].map((i) => (
                <Rect key={`b2-${i}`} x={262 + i * 14} y={116} width={10} height={18} rx={1.5} fill={i % 2 ? '#B77D79' : palette.accent} opacity={0.8} />
              ))}
              <Circle cx={284} cy={150} r={7} fill={palette.accent} opacity={0.75} />
              <Rect x={300} y={146} width={12} height={10} rx={2} fill="#C5A46D" opacity={0.8} />
            </G>
          ) : null}
          {hasLamp ? (
            <G>
              <Path d="M132 54 V76" stroke={palette.accent} strokeWidth={2} />
              <Path d="M116 88 L148 88 L142 68 Q132 62 122 68 Z" fill={night ? '#F0D28B' : palette.accent} opacity={0.9} />
              <Ellipse cx={132} cy={92} rx={22} ry={6} fill="#F0D28B" opacity={night ? 0.32 : 0.18} />
            </G>
          ) : null}
          <Rect x={0} y={178} width={360} height={74} fill="url(#scene-floor)" />
          <Ellipse cx={180} cy={232} rx={150} ry={20} fill={night ? '#12181D' : '#7B5C3B'} opacity={0.22} />
          {hasTable ? (
            <G>
              <Rect x={74} y={168} width={212} height={11} rx={5} fill={night ? '#4A3524' : '#8C6742'} />
              <Rect x={94} y={176} width={10} height={42} rx={4} fill={night ? '#3B2B1D' : '#6F5134'} />
              <Rect x={256} y={176} width={10} height={42} rx={4} fill={night ? '#3B2B1D' : '#6F5134'} />
              <Ellipse cx={142} cy={164} rx={13} ry={4} fill={palette.accent} opacity={0.7} />
              <Rect x={188} y={152} width={12} height={16} rx={3} fill="#C5A46D" opacity={0.8} />
              <Path d="M118 151 Q134 142 150 151 Q134 158 118 151" fill="#327A62" opacity={0.8} />
            </G>
          ) : null}
          {!isOutdoor && hasPlant ? (
            <G>
              <Path d="M314 164 Q302 136 316 124 Q330 140 318 164" fill={palette.accent} opacity={0.85} />
              <Path d="M322 164 Q338 142 342 132 Q326 128 322 164" fill={palette.accent} opacity={0.68} />
              <Rect x={310} y={162} width={20} height={16} rx={4} fill={night ? '#4A3A2C' : '#A98054'} />
            </G>
          ) : null}
          {objects.slice(0, 4).map((o, i) => (
            <Circle key={`${o}-${i}`} cx={30 + i * 22} cy={196} r={2.4} fill={palette.accent} opacity={0.5} />
          ))}
        </Svg>
      </Animated.View>
      {children}
    </View>
  );
}
