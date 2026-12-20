/**
 * Original NOOR Together illustrations. One style throughout: soft geometric shapes, arched doorways, lantern
 * light, two overlapping forms for the couple. Drawn in SVG from theme tokens so every piece follows the user's
 * palette and scheme, scales without loss and adds nothing to the download. Registry: docs/ILLUSTRATION_GUIDE.md.
 */
import type { Colors } from '@noor-together/design-tokens';
import type { ReactNode } from 'react';
import { covers } from './artwork';
import { Image, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Icon } from './icons';
import { useTheme } from './theme';

export const illustrationNames = [
  'together', 'discover', 'play', 'grow', 'pairing', 'waiting', 'memories', 'goals', 'deen', 'premium', 'mail',
  'offline', 'error', 'empty', 'calendar', 'celebrate', 'notifications', 'secure', 'learn', 'pets',
] as const;
export type IllustrationName = (typeof illustrationNames)[number];

const Sparkle = ({ x, y, s = 1, color }: { x: number; y: number; s?: number; color: string }) => (
  <Path d={`M${x} ${y - 7 * s}l${1.8 * s} ${5.2 * s} ${5.2 * s} ${1.8 * s}-${5.2 * s} ${1.8 * s}L${x} ${y + 7 * s}l-${1.8 * s}-${5.2 * s}-${5.2 * s}-${1.8 * s} ${5.2 * s}-${1.8 * s}z`} fill={color} />
);
const Heart = ({ x, y, s = 1, color }: { x: number; y: number; s?: number; color: string }) => (
  <Path d={`M${x} ${y + 8 * s}c-${6 * s}-${4 * s}-${10 * s}-${7.4 * s}-${10 * s}-${11.4 * s}a${5 * s} ${5 * s} 0 0 1 ${10 * s}-${1.6 * s} ${5 * s} ${5 * s} 0 0 1 ${10 * s} ${1.6 * s}c0 ${4 * s}-${4 * s} ${7.4 * s}-${10 * s} ${11.4 * s}z`} fill={color} />
);
const Ground = ({ c }: { c: Colors }) => <Ellipse cx={120} cy={164} rx={92} ry={7} fill={c.border} opacity={0.7} />;
const Backdrop = ({ c, r = 76 }: { c: Colors; r?: number }) => (
  <G>
    <Circle cx={120} cy={94} r={r} fill={c.primarySoft} />
    <Circle cx={182} cy={46} r={16} fill={c.accentSoft} />
    <Circle cx={54} cy={136} r={10} fill={c.accentSoft} />
  </G>
);
const Person = ({ x, y, r, fill, line }: { x: number; y: number; r: number; fill: string; line: string }) => (
  <G>
    <Circle cx={x} cy={y} r={r} fill={fill} />
    <Circle cx={x} cy={y - r * 0.22} r={r * 0.3} fill={line} />
    <Path d={`M${x - r * 0.52} ${y + r * 0.6}a${r * 0.52} ${r * 0.46} 0 0 1 ${r * 1.04} 0`} fill={line} />
  </G>
);

function draw(name: IllustrationName, c: Colors): ReactNode {
  const ink = c.primary;
  const light = c.reward;
  switch (name) {
    case 'together':
      return (
        <G>
          <Backdrop c={c} />
          <Path d="M72 160V92a48 48 0 0 1 96 0v68z" fill={c.surface} stroke={ink} strokeWidth={3} />
          <Circle cx={107} cy={122} r={21} fill={c.husband} opacity={0.88} />
          <Circle cx={133} cy={122} r={21} fill={c.wife} opacity={0.88} />
          <Path d="M120 105.5a21 21 0 0 1 0 33 21 21 0 0 1 0-33z" fill={c.surface} opacity={0.55} />
          <Sparkle x={120} y={70} s={1.3} color={light} />
          <Sparkle x={60} y={58} s={0.7} color={c.secondary} />
          <Sparkle x={186} y={110} s={0.6} color={light} />
          <Ground c={c} />
        </G>
      );
    case 'discover':
      return (
        <G>
          <Backdrop c={c} />
          <Path d="M50 66a16 16 0 0 1 16-16h66a16 16 0 0 1 16 16v30a16 16 0 0 1-16 16H82l-18 14v-14h0a16 16 0 0 1-14-16z" fill={c.surface} stroke={ink} strokeWidth={3} />
          <Line x1={70} y1={72} x2={128} y2={72} stroke={c.borderStrong} strokeWidth={5} strokeLinecap="round" />
          <Line x1={70} y1={88} x2={110} y2={88} stroke={c.borderStrong} strokeWidth={5} strokeLinecap="round" />
          <Path d="M104 104a16 16 0 0 1 16-16h56a16 16 0 0 1 16 16v26a16 16 0 0 1-16 16h-4v14l-18-14h-34a16 16 0 0 1-16-16z" fill={ink} />
          <Heart x={148} y={110} s={1.2} color={c.textOnPrimary} />
          <Sparkle x={196} y={70} s={0.9} color={light} />
          <Ground c={c} />
        </G>
      );
    case 'play':
      return (
        <G>
          <Backdrop c={c} />
          <G rotation={-12} origin="96, 110">
            <Rect x={58} y={62} width={74} height={98} rx={14} fill={c.surface} stroke={ink} strokeWidth={3} />
            <Heart x={95} y={106} s={1.4} color={c.wife} />
          </G>
          <G rotation={10} origin="148, 106">
            <Rect x={112} y={56} width={74} height={98} rx={14} fill={ink} />
            <Sparkle x={149} y={105} s={2} color={light} />
          </G>
          <Sparkle x={54} y={52} s={0.8} color={light} />
          <Ground c={c} />
        </G>
      );
    case 'grow':
      return (
        <G>
          <Backdrop c={c} />
          <Path d="M150 40a40 40 0 1 0 30 66 34 34 0 1 1-30-66z" fill={light} opacity={0.9} />
          <Path d="M120 162v-46" stroke={c.success} strokeWidth={4} strokeLinecap="round" />
          <Path d="M120 130c-18 0-28-10-30-26 18 0 28 10 30 26z" fill={c.success} opacity={0.85} />
          <Path d="M120 118c14 0 24-8 26-22-14 0-24 8-26 22z" fill={c.success} />
          <Path d="M96 162h48l-6-20h-36z" fill={ink} />
          <Sparkle x={70} y={64} s={0.8} color={c.secondary} />
          <Ground c={c} />
        </G>
      );
    case 'pairing':
      return (
        <G>
          <Circle cx={120} cy={96} r={70} fill={c.primarySoft} opacity={0.7} />
          <Path d="M92 100c18-28 38-28 56 0" stroke={ink} strokeWidth={2.5} strokeDasharray="5 7" fill="none" strokeLinecap="round" />
          <Person x={70} y={104} r={30} fill={c.husbandSoft} line={c.husband} />
          <Person x={170} y={104} r={30} fill={c.wifeSoft} line={c.wife} />
          <Circle cx={120} cy={80} r={16} fill={c.surface} />
          <Heart x={120} y={80} s={1} color={ink} />
          <Ground c={c} />
        </G>
      );
    case 'waiting':
      return (
        <G>
          <Backdrop c={c} />
          <Line x1={120} y1={20} x2={120} y2={46} stroke={c.borderStrong} strokeWidth={2.5} />
          <Path d="M104 46h32l6 12H98z" fill={ink} />
          <Path d="M96 58h48v74a12 12 0 0 1-12 12h-24a12 12 0 0 1-12-12z" fill={c.surface} stroke={ink} strokeWidth={3} />
          <Path d="M108 136v-40a12 12 0 0 1 24 0v40z" fill={light} opacity={0.85} />
          <Path d="M104 144h32l-4 10h-24z" fill={ink} />
          <Sparkle x={168} y={84} s={0.8} color={light} />
          <Sparkle x={72} y={110} s={0.6} color={c.secondary} />
          <Ground c={c} />
        </G>
      );
    case 'memories':
      return (
        <G>
          <Backdrop c={c} />
          <G rotation={-9} origin="104, 104">
            <Rect x={58} y={56} width={92} height={100} rx={8} fill={c.surface} stroke={c.border} strokeWidth={2} />
            <Rect x={66} y={64} width={76} height={64} rx={4} fill={c.accentSoft} />
          </G>
          <G rotation={7} origin="140, 100">
            <Rect x={96} y={48} width={92} height={104} rx={8} fill={c.surface} stroke={c.borderStrong} strokeWidth={2} />
            <Rect x={104} y={56} width={76} height={68} rx={4} fill={c.primarySoft} />
            <Circle cx={162} cy={74} r={8} fill={light} />
            <Path d="M104 124l22-26 18 18 12-10 24 18z" fill={ink} opacity={0.85} />
            <Rect x={128} y={40} width={28} height={12} rx={2} fill={c.secondary} opacity={0.6} />
          </G>
          <Ground c={c} />
        </G>
      );
    case 'goals':
      return (
        <G>
          <Backdrop c={c} />
          <Path d="M40 160c30-50 60-80 100-82s46 30 60 82z" fill={c.surface} stroke={c.border} strokeWidth={2} />
          <Path d="M70 160c10-20 30-30 50-36s30-20 34-40" stroke={ink} strokeWidth={3} strokeDasharray="4 8" fill="none" strokeLinecap="round" />
          <Line x1={154} y1={84} x2={154} y2={40} stroke={ink} strokeWidth={3} strokeLinecap="round" />
          <Path d="M154 40h30l-8 9 8 9h-30z" fill={c.wife} />
          <Sparkle x={196} y={30} s={0.9} color={light} />
          <Ground c={c} />
        </G>
      );
    case 'deen':
      return (
        <G>
          <Backdrop c={c} r={80} />
          <Path d="M66 162V90a54 54 0 0 1 108 0v72z" fill={c.surface} stroke={ink} strokeWidth={3} />
          <Path d="M82 162V96a38 38 0 0 1 76 0v66z" fill={c.primarySoft} />
          <G origin="120, 112">
            <Rect x={102} y={94} width={36} height={36} fill="none" stroke={light} strokeWidth={3} />
            <Rect x={102} y={94} width={36} height={36} fill="none" stroke={light} strokeWidth={3} rotation={45} origin="120, 112" />
          </G>
          <Circle cx={120} cy={112} r={6} fill={light} />
          <Path d="M128 30a14 14 0 1 0 10 24 12 12 0 1 1-10-24z" fill={light} />
          <Ground c={c} />
        </G>
      );
    case 'premium':
      return (
        <G>
          <Backdrop c={c} />
          <Path d="M58 160V96a62 62 0 0 1 124 0v64z" fill={c.surface} stroke={ink} strokeWidth={3} />
          <Rect x={82} y={118} width={76} height={26} rx={10} fill={ink} />
          <Rect x={88} y={100} width={64} height={26} rx={10} fill={c.secondary} />
          <Rect x={76} y={112} width={14} height={34} rx={7} fill={ink} />
          <Rect x={150} y={112} width={14} height={34} rx={7} fill={ink} />
          <Sparkle x={120} y={68} s={1.4} color={light} />
          <Ground c={c} />
        </G>
      );
    case 'mail':
      return (
        <G>
          <Backdrop c={c} />
          <Rect x={58} y={66} width={124} height={84} rx={12} fill={c.surface} stroke={ink} strokeWidth={3} />
          <Path d="M60 72l60 44 60-44" stroke={ink} strokeWidth={3} fill="none" strokeLinejoin="round" />
          <Circle cx={120} cy={114} r={14} fill={c.wife} />
          <Heart x={120} y={113} s={0.8} color={c.surface} />
          <Sparkle x={190} y={58} s={0.8} color={light} />
          <Ground c={c} />
        </G>
      );
    case 'offline':
    case 'error':
      return (
        <G>
          <Backdrop c={c} />
          <Path d="M80 132a24 24 0 0 1 2-48 34 34 0 0 1 64-6 26 26 0 0 1 14 54z" fill={c.surface} stroke={ink} strokeWidth={3} strokeLinejoin="round" />
          {name === 'offline'
            ? <Line x1={88} y1={70} x2={160} y2={142} stroke={c.danger} strokeWidth={4} strokeLinecap="round" />
            : <G><Line x1={120} y1={92} x2={120} y2={112} stroke={c.danger} strokeWidth={5} strokeLinecap="round" /><Circle cx={120} cy={123} r={3.5} fill={c.danger} /></G>}
          <Ground c={c} />
        </G>
      );
    case 'calendar':
      return (
        <G>
          <Backdrop c={c} />
          <Rect x={62} y={52} width={116} height={104} rx={16} fill={c.surface} stroke={ink} strokeWidth={3} />
          <Path d="M62 68a16 16 0 0 1 16-16h84a16 16 0 0 1 16 16v12H62z" fill={ink} />
          <Line x1={92} y1={42} x2={92} y2={60} stroke={c.text} strokeWidth={4} strokeLinecap="round" />
          <Line x1={148} y1={42} x2={148} y2={60} stroke={c.text} strokeWidth={4} strokeLinecap="round" />
          {[0, 1, 2, 3].map((i) => [0, 1].map((j) => <Circle key={`${i}${j}`} cx={84 + i * 24} cy={102 + j * 26} r={5} fill={c.border} />))}
          <Circle cx={132} cy={128} r={12} fill={c.wife} />
          <Heart x={132} y={127} s={0.6} color={c.surface} />
          <Ground c={c} />
        </G>
      );
    case 'celebrate':
      return (
        <G>
          <Circle cx={102} cy={100} r={30} fill="none" stroke={c.husband} strokeWidth={6} />
          <Circle cx={138} cy={100} r={30} fill="none" stroke={c.wife} strokeWidth={6} />
          <Heart x={70} y={46} s={0.8} color={c.wife} />
          <Heart x={178} y={60} s={0.6} color={c.husband} />
          <Sparkle x={120} y={36} s={1.4} color={light} />
          <Sparkle x={52} y={110} s={0.7} color={light} />
          <Sparkle x={192} y={128} s={0.8} color={light} />
          {[[60, 150], [90, 160], [160, 158], [184, 96], [44, 76]].map(([x, y], i) => (
            <Rect key={i} x={x} y={y} width={8} height={4} rx={2} fill={i % 2 ? c.secondary : light} rotation={i * 37} origin={`${x}, ${y}`} />
          ))}
        </G>
      );
    case 'notifications':
      return (
        <G>
          <Backdrop c={c} />
          <Path d="M120 44a30 30 0 0 1 30 30v26l12 18H78l12-18V74a30 30 0 0 1 30-30z" fill={c.surface} stroke={ink} strokeWidth={3} strokeLinejoin="round" />
          <Path d="M108 124a12 12 0 0 0 24 0" fill={ink} />
          <Heart x={120} y={80} s={0.9} color={c.wife} />
          <Sparkle x={176} y={56} s={0.8} color={light} />
          <Ground c={c} />
        </G>
      );
    case 'secure':
      return (
        <G>
          <Backdrop c={c} />
          <Path d="M120 40l46 16v34c0 32-20 54-46 64-26-10-46-32-46-64V56z" fill={c.surface} stroke={ink} strokeWidth={3} strokeLinejoin="round" />
          <Heart x={120} y={96} s={1.4} color={ink} />
          <Sparkle x={182} y={130} s={0.7} color={light} />
          <Ground c={c} />
        </G>
      );
    case 'learn':
      return (
        <G>
          <Backdrop c={c} />
          <Path d="M120 72c-20-12-44-12-60-6v80c16-6 40-6 60 6 20-12 44-12 60-6V66c-16-6-40-6-60 6z" fill={c.surface} stroke={ink} strokeWidth={3} strokeLinejoin="round" />
          <Line x1={120} y1={72} x2={120} y2={152} stroke={ink} strokeWidth={3} />
          <Line x1={74} y1={90} x2={106} y2={94} stroke={c.borderStrong} strokeWidth={4} strokeLinecap="round" />
          <Line x1={74} y1={106} x2={100} y2={109} stroke={c.borderStrong} strokeWidth={4} strokeLinecap="round" />
          <Sparkle x={150} y={100} s={1} color={light} />
          <Ground c={c} />
        </G>
      );
    case 'pets':
      return (
        <G>
          <Backdrop c={c} />
          <Ellipse cx={120} cy={128} rx={40} ry={30} fill={c.secondary} />
          <Circle cx={120} cy={92} r={26} fill={c.secondary} />
          <Path d="M98 76l-6-20 18 12zM142 76l6-20-18 12z" fill={c.secondary} />
          <Circle cx={111} cy={90} r={3.5} fill={c.text} />
          <Circle cx={129} cy={90} r={3.5} fill={c.text} />
          <Path d="M115 101q5 4 10 0" stroke={c.text} strokeWidth={2.5} fill="none" strokeLinecap="round" />
          <Heart x={168} y={64} s={0.7} color={c.wife} />
          <Ground c={c} />
        </G>
      );
    case 'empty':
    default:
      return (
        <G>
          <Backdrop c={c} />
          <Path d="M70 100l50-18 50 18v48l-50 16-50-16z" fill={c.surface} stroke={ink} strokeWidth={3} strokeLinejoin="round" />
          <Path d="M70 100l50 16 50-16M120 116v48" stroke={ink} strokeWidth={3} fill="none" strokeLinejoin="round" />
          <Path d="M70 100l-14 18 50 16 14-18z" fill={c.primarySoft} stroke={ink} strokeWidth={3} strokeLinejoin="round" />
          <Sparkle x={120} y={60} s={1.2} color={light} />
          <Sparkle x={160} y={70} s={0.6} color={c.secondary} />
          <Ground c={c} />
        </G>
      );
  }
}

/** An illustration from the registry. Decorative unless given a label. */
export function Illustration({ name, width = 240, height, label }: { name: IllustrationName; width?: number; height?: number; label?: string }) {
  const { colors } = useTheme();
  const h = height ?? (width * 180) / 240;
  return (
    <View accessible={Boolean(label)} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'} style={{ width, height: h, alignSelf: 'center' }}>
      <Svg width={width} height={h} viewBox="0 0 240 180">{draw(name, colors)}</Svg>
    </View>
  );
}

/* Moods ------------------------------------------------------------------------------------------------------ */

export const moodKeys = ['happy', 'peaceful', 'excited', 'grateful', 'thoughtful', 'missing', 'tired', 'stressed', 'sad'] as const;
export type MoodKey = (typeof moodKeys)[number];
/** Moods from before Phase 2.1 are drawn with their closest current face. */
const legacy: Record<string, MoodKey> = { joyful: 'happy', calm: 'peaceful', loved: 'grateful', worried: 'stressed', frustrated: 'stressed' };
export const moodFace = (mood: string): MoodKey => (moodKeys as readonly string[]).includes(mood) ? (mood as MoodKey) : legacy[mood] ?? 'thoughtful';
export const moodHues: Record<MoodKey, string> = {
  happy: '#F4C152', peaceful: '#8CC5AE', excited: '#F49A6C', grateful: '#EDA9C6', thoughtful: '#9DB5F0',
  missing: '#C8A6E6', tired: '#AEB8C8', stressed: '#E8A385', sad: '#8EA9D6',
};

/** An abstract illustrated expression: a soft orb with a face. Not a diagnosis, just a word with a picture. */
export function MoodFace({ mood, size = 56 }: { mood: string; size?: number }) {
  const key = moodFace(mood);
  const ink = '#3A2A33';
  const s = { stroke: ink, strokeWidth: 2.6, strokeLinecap: 'round', fill: 'none' } as const;
  const eyesOpen = <G><Circle cx={22} cy={27} r={2.6} fill={ink} /><Circle cx={38} cy={27} r={2.6} fill={ink} /></G>;
  const eyesClosed = <G><Path d="M18 27q4 3.5 8 0" {...s} /><Path d="M34 27q4 3.5 8 0" {...s} /></G>;
  const eyesHappy = <G><Path d="M18 28q4-4.5 8 0" {...s} /><Path d="M34 28q4-4.5 8 0" {...s} /></G>;
  const faces: Record<MoodKey, ReactNode> = {
    happy: <G>{eyesOpen}<Path d="M21 36q9 9 18 0" {...s} /></G>,
    peaceful: <G>{eyesClosed}<Path d="M24 38q6 4 12 0" {...s} /></G>,
    excited: <G>{eyesHappy}<Path d="M20 35h20q-1 10-10 10t-10-10z" fill={ink} /><Path d="M49 9l1.2 3.4 3.4 1.2-3.4 1.2L49 18.2l-1.2-3.4-3.4-1.2 3.4-1.2z" fill="#fff" /></G>,
    grateful: <G>{eyesHappy}<Path d="M24 37q6 5 12 0" {...s} /><Circle cx={15} cy={34} r={3.5} fill="#F28FB0" opacity={0.7} /><Circle cx={45} cy={34} r={3.5} fill="#F28FB0" opacity={0.7} /></G>,
    thoughtful: <G><Circle cx={24} cy={25} r={2.6} fill={ink} /><Circle cx={40} cy={25} r={2.6} fill={ink} /><Path d="M24 39q6-2 12 1" {...s} /></G>,
    missing: <G>{eyesClosed}<Path d="M25 38q5 2.5 10 0" {...s} /><Path d="M47 13c-2.4-1.6-4-3-4-4.6a2 2 0 0 1 4-.6 2 2 0 0 1 4 .6c0 1.6-1.6 3-4 4.6z" fill="#fff" /></G>,
    tired: <G><Path d="M18 28h8M34 28h8" {...s} /><Ellipse cx={30} cy={39} rx={3.5} ry={2.5} fill={ink} /><Path d="M45 11h5l-5 5h5" stroke="#fff" strokeWidth={1.8} fill="none" strokeLinejoin="round" /></G>,
    stressed: <G><Path d="M17 22l7 3M43 22l-7 3" {...s} />{eyesOpen}<Path d="M20 39q2.5-3 5 0t5 0 5 0 5 0" {...s} /></G>,
    sad: <G>{eyesOpen}<Path d="M22 41q8-7 16 0" {...s} /><Path d="M41 31q2 4 0 5.5-2-1.5 0-5.5z" fill="#fff" /></G>,
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 60 60" accessibilityElementsHidden importantForAccessibility="no">
      <Defs>
        <LinearGradient id={`m-${key}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#fff" stopOpacity={0.45} />
          <Stop offset="1" stopColor="#fff" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Circle cx={30} cy={30} r={28} fill={moodHues[key]} />
      <Circle cx={30} cy={30} r={28} fill={`url(#m-${key})`} />
      {faces[key]}
    </Svg>
  );
}

/* Game covers ------------------------------------------------------------------------------------------------ */

export type CoverPattern = 'arches' | 'dots' | 'waves' | 'rings';
/** Cover art for a game: its own two-colour palette, a pattern and its glyph. */
export function GameCover({ id, colors: [from, to], pattern, icon, height = 140, glyph = 44, radius: r = 20 }: {
  id: string; colors: readonly [string, string]; pattern: CoverPattern; icon: string; height?: number; glyph?: number; radius?: number;
}) {
  const source = Object.hasOwn(covers, id) ? covers[id] : undefined;
  if (source) return <Image accessible={false} source={source} style={{ width: '100%', height: undefined, aspectRatio: 1, borderRadius: r }} />;
  const w = 300;
  const h = (w * height) / 160;
  const shapes: Record<CoverPattern, ReactNode> = {
    arches: <G opacity={0.22}>{[0, 1, 2, 3].map((i) => <Path key={i} d={`M${i * 80 - 10} ${h}v-60a40 40 0 0 1 80 0v60`} stroke="#fff" strokeWidth={10} fill="none" />)}</G>,
    dots: <G opacity={0.2}>{Array.from({ length: 24 }, (_, i) => <Circle key={i} cx={(i % 8) * 40 + 20} cy={Math.floor(i / 8) * 48 + 30} r={8} fill="#fff" />)}</G>,
    waves: <G opacity={0.22}>{[0, 1, 2].map((i) => <Path key={i} d={`M-10 ${60 + i * 50}q40-30 80 0t80 0 80 0 80 0`} stroke="#fff" strokeWidth={10} fill="none" />)}</G>,
    rings: <G opacity={0.22}><Circle cx={w - 40} cy={30} r={70} stroke="#fff" strokeWidth={10} fill="none" /><Circle cx={w - 40} cy={30} r={110} stroke="#fff" strokeWidth={10} fill="none" /><Circle cx={40} cy={h} r={50} stroke="#fff" strokeWidth={10} fill="none" /></G>,
  };
  return (
    <View style={{ height, borderRadius: r, overflow: 'hidden' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id={`g-${id}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} fill={`url(#g-${id})`} />
        {shapes[pattern]}
      </Svg>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: glyph * 1.7, height: glyph * 1.7, borderRadius: glyph, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={glyph} color="#FFFFFF" />
        </View>
      </View>
    </View>
  );
}

/** A soft eight-point geometric band for Deen screens. */
export function GeometricBand({ height = 120, color }: { height?: number; color?: string }) {
  const { colors } = useTheme();
  const stroke = color ?? colors.primary;
  return (
    <Svg width="100%" height={height} viewBox="0 0 320 120" preserveAspectRatio="xMidYMid slice" accessibilityElementsHidden importantForAccessibility="no">
      {Array.from({ length: 6 }, (_, i) => {
        const cx = 26 + i * 54;
        const cy = 60;
        return (
          <G key={i} opacity={0.35}>
            <Rect x={cx - 18} y={cy - 18} width={36} height={36} stroke={stroke} strokeWidth={1.5} fill="none" />
            <Rect x={cx - 18} y={cy - 18} width={36} height={36} stroke={stroke} strokeWidth={1.5} fill="none" rotation={45} origin={`${cx}, ${cy}`} />
            <Circle cx={cx} cy={cy} r={6} stroke={stroke} strokeWidth={1.5} fill="none" />
          </G>
        );
      })}
    </Svg>
  );
}
