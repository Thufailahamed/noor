/**
 * Phase 4 original illustration system. SVG-drawn from theme tokens so every artwork follows the user's palette
 * (ocean/rose, light/dark), scales cleanly and ships no external assets. Same soft geometric language as the core
 * NOOR Together illustrations: arches, lantern light, rounded forms, two overlapping shapes for the couple.
 */
import { useEffect, useId, useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Icon } from './icons';
import { useTheme } from './theme';

interface ArtProps { size?: number; width?: number; height?: number; label?: string; rounded?: boolean }

function Frame({ width, height, label, radius = 20, children }: { width: number; height: number; label?: string; radius?: number; children: ReactNode }) {
  return (
    <View accessible={Boolean(label)} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label} importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      style={{ width, height, borderRadius: radius, overflow: 'hidden' }}>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>{children}</Svg>
    </View>
  );
}

const sparkle = (x: number, y: number, s: number, color: string) =>
  `M${x} ${y - 6 * s}l${1.6 * s} ${4.4 * s} ${4.4 * s} ${1.6 * s}-${4.4 * s} ${1.6 * s}L${x} ${y + 6 * s}l-${1.6 * s}-${4.4 * s}-${4.4 * s}-${1.6 * s} ${4.4 * s}-${1.6 * s}z`;

const categoryPatterns: Record<string, 'arch' | 'petal' | 'wave' | 'orbit' | 'star' | 'leaf' | 'lantern' | 'moon' | 'grid' | 'heart' | 'path' | 'bloom' | 'dune' | 'window' | 'sun' | 'note' | 'circle' | 'prism'> = {
  love: 'heart', communication: 'window', emotional: 'bloom', marriage: 'arch', gratitude: 'sun', memories: 'bloom',
  fun: 'circle', future: 'star', family: 'window', growth: 'leaf', trust: 'arch', conflict: 'path', distance: 'orbit',
  newlywed: 'heart', finances: 'grid', faith: 'lantern', everyday: 'sun', deep: 'moon',
};

/** Cover illustration for a question category, conversation pack or library card. */
export function CategoryCover({ category, accent, width = 160, height = 112, label, rounded = true }: ArtProps & { category: string; accent?: string }) {
  const { colors, scheme } = useTheme();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const a = accent ?? colors.primary;
  const soft = scheme === 'light' ? '#FFFFFF' : colors.surfaceRaised;
  const pattern = categoryPatterns[category] ?? 'circle';
  const bg1 = colors.feature.connect;
  const bg2 = scheme === 'light' ? colors.primarySoft : colors.surfaceMuted;
  const ink = colors.primaryText;
  const frameRadius = rounded === false ? 0 : 20;
  /* Arch radius is height-based so the arch stays whole on wide banners, where a width-based radius clips its crown. */
  const archR = Math.min(width * 0.18, height * 0.38);
  const archBottom = height * 0.88;
  return (
    <Frame width={width} height={height} label={label} radius={frameRadius}>
      <Defs>
        <LinearGradient id={`cg${uid}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={bg1} />
          <Stop offset="1" stopColor={bg2} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} rx={frameRadius} fill={`url(#cg${uid})`} />
      <Circle cx={width * 0.86} cy={height * 0.2} r={height * 0.28} fill={a} opacity={0.16} />
      <Circle cx={width * 0.1} cy={height * 0.94} r={height * 0.3} fill={a} opacity={0.12} />
      {pattern === 'heart' && <G><Path d={`M${width / 2} ${height * 0.72}c-${width * 0.16} ${-height * 0.16}-${width * 0.2} ${-height * 0.3}-${width * 0.2} ${-height * 0.42}a${height * 0.16} ${height * 0.16} 0 0 1 ${width * 0.2} ${-height * 0.06} ${height * 0.16} ${height * 0.16} 0 0 1 ${width * 0.2} ${height * 0.06}c0 ${height * 0.12}-${width * 0.04} ${height * 0.26}-${width * 0.2} ${height * 0.42}z`} fill={a} opacity={0.85} /><Circle cx={width * 0.3} cy={height * 0.3} r={height * 0.1} fill={soft} opacity={0.8} /><Circle cx={width * 0.66} cy={height * 0.44} r={height * 0.08} fill={colors.wife} opacity={0.55} /></G>}
      {pattern === 'arch' && <G><Path d={`M${width / 2 - archR} ${archBottom}V${archBottom - archR}a${archR} ${archR} 0 0 1 ${archR * 2} 0v${archR}z`} fill={soft} opacity={0.85} stroke={ink} strokeWidth={2} /><Circle cx={width / 2 - archR * 0.22} cy={archBottom - archR} r={height * 0.1} fill={colors.husband} opacity={0.8} /><Circle cx={width / 2 + archR * 0.22} cy={archBottom - archR} r={height * 0.1} fill={colors.wife} opacity={0.8} /></G>}
      {pattern === 'window' && <G><Rect x={width * 0.3} y={height * 0.18} width={width * 0.4} height={height * 0.58} rx={14} fill={soft} opacity={0.88} stroke={ink} strokeWidth={2} /><Path d={`M${width * 0.5} ${height * 0.18}v${height * 0.58}M${width * 0.3} ${height * 0.47}h${width * 0.4}`} stroke={a} strokeWidth={2} opacity={0.6} /><Circle cx={width * 0.5} cy={height * 0.38} r={height * 0.07} fill={a} opacity={0.7} /></G>}
      {pattern === 'bloom' && <G>{[0, 1, 2, 3, 4, 5].map((i) => <Ellipse key={i} cx={width * 0.5} cy={height * 0.44} rx={height * 0.09} ry={height * 0.2} fill={a} opacity={0.5} rotation={i * 60} origin={`${width * 0.5}, ${height * 0.44}`} />)}<Circle cx={width * 0.5} cy={height * 0.44} r={height * 0.1} fill={soft} /><Path d={`M${width * 0.5} ${height * 0.56}v${height * 0.34}`} stroke={colors.success} strokeWidth={3} strokeLinecap="round" /></G>}
      {pattern === 'sun' && <G><Circle cx={width * 0.5} cy={height * 0.48} r={height * 0.2} fill={a} opacity={0.85} />{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <Path key={i} d={`M${width * 0.5} ${height * 0.12}L${width * 0.5} ${height * 0.2}`} stroke={a} strokeWidth={3} strokeLinecap="round" rotation={(i * 45)} origin={`${width * 0.5}, ${height * 0.48}`} />)}<Path d={`M${width * 0.16} ${height * 0.84}q${width * 0.34} ${-height * 0.16} ${width * 0.68} 0`} stroke={ink} strokeWidth={2.5} strokeLinecap="round" fill="none" /></G>}
      {pattern === 'orbit' && <G><Circle cx={width * 0.5} cy={height * 0.5} r={height * 0.28} stroke={a} strokeWidth={2} fill="none" opacity={0.6} /><Ellipse cx={width * 0.5} cy={height * 0.5} rx={width * 0.26} ry={height * 0.12} stroke={ink} strokeWidth={2} fill="none" opacity={0.5} rotation={-24} origin={`${width * 0.5}, ${height * 0.5}`} /><Circle cx={width * 0.5} cy={height * 0.5} r={height * 0.1} fill={a} /><Circle cx={width * 0.74} cy={height * 0.34} r={height * 0.05} fill={colors.wife} /></G>}
      {pattern === 'star' && <G><Path d={sparkle(width * 0.5, height * 0.44, 2.4, a)} fill={a} /><Path d={sparkle(width * 0.25, height * 0.3, 1, colors.wife)} fill={colors.wife} opacity={0.8} /><Path d={sparkle(width * 0.78, height * 0.66, 1.2, ink)} fill={ink} opacity={0.5} /><Path d={`M${width * 0.12} ${height * 0.86}q${width * 0.38} ${-height * 0.24} ${width * 0.76} 0`} stroke={a} strokeWidth={2} fill="none" opacity={0.5} /></G>}
      {pattern === 'leaf' && <G><Path d={`M${width * 0.5} ${height * 0.86}V${height * 0.36}`} stroke={colors.success} strokeWidth={3} strokeLinecap="round" /><Path d={`M${width * 0.5} ${height * 0.58}c-${width * 0.16} 0-${width * 0.22}-${height * 0.1}-${width * 0.24}-${height * 0.22} ${width * 0.16} 0 ${width * 0.22} ${height * 0.1} ${width * 0.24} ${height * 0.22}z`} fill={colors.success} opacity={0.8} /><Path d={`M${width * 0.5} ${height * 0.48}c${width * 0.14} 0 ${width * 0.2}-${height * 0.08} ${width * 0.22}-${height * 0.2}-${width * 0.14} 0-${width * 0.2} ${height * 0.08}-${width * 0.22} ${height * 0.2}z`} fill={a} opacity={0.8} /></G>}
      {pattern === 'lantern' && <G><Path d={`M${width * 0.5} ${height * 0.12}v${height * 0.14}`} stroke={ink} strokeWidth={2} /><Path d={`M${width * 0.38} ${height * 0.26}h${width * 0.24}l${width * 0.06} ${height * 0.14}v${height * 0.26}a${height * 0.08} ${height * 0.08} 0 0 1-${height * 0.08} ${height * 0.08}h-${height * 0.2}a${height * 0.08} ${height * 0.08} 0 0 1-${height * 0.08}-${height * 0.08}V${height * 0.4}z`} fill={soft} stroke={ink} strokeWidth={2} /><Path d={`M${width * 0.42} ${height * 0.68}V${height * 0.46}a${width * 0.08} ${height * 0.1} 0 0 1 ${width * 0.16} 0v${height * 0.22}z`} fill={a} opacity={0.85} /></G>}
      {pattern === 'moon' && <G><Path d={`M${width * 0.62} ${height * 0.18}a${height * 0.26} ${height * 0.26} 0 1 0 ${height * 0.2} ${height * 0.44} ${height * 0.22} ${height * 0.22} 0 1 1-${height * 0.2}-${height * 0.44}z`} fill={a} opacity={0.85} /><Path d={sparkle(width * 0.72, height * 0.3, 1, soft)} fill={soft} /><Path d={sparkle(width * 0.3, height * 0.66, 0.8, ink)} fill={ink} opacity={0.5} /><Circle cx={width * 0.2} cy={height * 0.26} r={2.5} fill={a} /><Circle cx={width * 0.78} cy={height * 0.72} r={2} fill={a} /></G>}
      {pattern === 'grid' && <G>{[0, 1, 2].map((r) => [0, 1, 2].map((c) => <Rect key={`${r}-${c}`} x={width * 0.32 + c * width * 0.14} y={height * 0.24 + r * height * 0.18} width={width * 0.09} height={height * 0.11} rx={6} fill={r === 1 && c === 1 ? a : soft} opacity={r === 1 && c === 1 ? 0.9 : 0.75} />))}<Path d={`M${width * 0.22} ${height * 0.84}h${width * 0.56}`} stroke={ink} strokeWidth={2} strokeLinecap="round" opacity={0.5} /></G>}
      {pattern === 'path' && <G><Path d={`M${width * 0.16} ${height * 0.78}C${width * 0.36} ${height * 0.78} ${width * 0.34} ${height * 0.38} ${width * 0.5} ${height * 0.48}S${width * 0.68} ${height * 0.68} ${width * 0.84} ${height * 0.32}`} stroke={a} strokeWidth={4} fill="none" strokeLinecap="round" /><Circle cx={width * 0.16} cy={height * 0.78} r={6} fill={ink} opacity={0.5} /><Circle cx={width * 0.84} cy={height * 0.32} r={7} fill={a} /><Path d={sparkle(width * 0.5, height * 0.48, 1, ink)} fill={ink} opacity={0.4} /></G>}
      {pattern === 'circle' && <G><Circle cx={width * 0.42} cy={height * 0.52} r={height * 0.26} fill={a} opacity={0.75} /><Circle cx={width * 0.58} cy={height * 0.52} r={height * 0.26} fill={colors.wife} opacity={0.6} /><Circle cx={width * 0.5} cy={height * 0.52} r={height * 0.1} fill={soft} opacity={0.8} /><Circle cx={width * 0.76} cy={height * 0.24} r={height * 0.07} fill={ink} opacity={0.25} /></G>}
      {pattern === 'note' && <G><Path d={`M${width * 0.36} ${height * 0.66}V${height * 0.3}l${width * 0.24}-${height * 0.06}v${height * 0.3}`} stroke={ink} strokeWidth={3} fill="none" strokeLinecap="round" /><Ellipse cx={width * 0.32} cy={height * 0.68} rx={height * 0.09} ry={height * 0.07} fill={a} /><Ellipse cx={width * 0.56} cy={height * 0.62} rx={height * 0.09} ry={height * 0.07} fill={a} /></G>}
      {pattern === 'dune' && <G><Path d={`M0 ${height * 0.78}q${width * 0.25} ${-height * 0.22} ${width * 0.5} 0t${width * 0.5} 0V${height}h-${width}z`} fill={a} opacity={0.55} /><Circle cx={width * 0.72} cy={height * 0.3} r={height * 0.12} fill={soft} opacity={0.85} /><Circle cx={width * 0.45} cy={height * 0.3} r={height * 0.08} fill={a} opacity={0.6} /></G>}
      {pattern === 'prism' && <G><Path d={`M${width * 0.5} ${height * 0.2}L${width * 0.72} ${height * 0.74}H${width * 0.28}z`} fill={a} opacity={0.5} stroke={ink} strokeWidth={2} /><Circle cx={width * 0.5} cy={height * 0.5} r={height * 0.1} fill={soft} opacity={0.85} /></G>}
      <Path d={sparkle(width * 0.86, height * 0.78, 0.8, a)} fill={a} opacity={0.7} />
    </Frame>
  );
}

/* Moods ------------------------------------------------------------------------------------------------------ */

const moodColors: Record<string, string> = {
  happy: '#F4C152', peaceful: '#8CC5AE', excited: '#F49A6C', loved: '#EFA6C4', grateful: '#E8B66C', hopeful: '#8FBFD9',
  relaxed: '#9CCBB5', tired: '#AEB8C8', stressed: '#E8A385', worried: '#C8A3D6', sad: '#8EA9D6', lonely: '#A6A3CF',
  overwhelmed: '#D99A9A', missing: '#E3A4BF', thoughtful: '#9DB5F0', space: '#A9B8AE',
  joyful: '#F4C152', calm: '#8CC5AE', frustrated: '#E0937A',
};
const moodAlias: Record<string, string> = { joyful: 'happy', calm: 'peaceful' };

/** Original expressive mood illustration (soft form + visual motif), never a generic emoji. */
export function MoodArt({ mood, size = 72, label }: { mood: string; size?: number; label?: string }) {
  const key = moodAlias[mood] ?? mood;
  const hue = moodColors[key] ?? '#9DB5F0';
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const ink = '#382A33';
  const s = { stroke: ink, strokeWidth: 2.4, strokeLinecap: 'round' as const, fill: 'none' as const };
  const eyes = key === 'relaxed' || key === 'peaceful' || key === 'tired' || key === 'missing'
    ? <G><Path d="M20 28q4 3.5 8 0" {...s} /><Path d="M35 28q4 3.5 8 0" {...s} /></G>
    : key === 'happy' || key === 'excited' || key === 'loved' || key === 'grateful'
      ? <G><Path d="M20 29q4-4.5 8 0" {...s} /><Path d="M35 29q4-4.5 8 0" {...s} /></G>
      : <G><Circle cx={24} cy={28} r={2.4} fill={ink} /><Circle cx={39} cy={28} r={2.4} fill={ink} /></G>;
  const mouth: Record<string, ReactNode> = {
    happy: <Path d="M22 38q9 8 18 0" {...s} />, peaceful: <Path d="M25 39q6 4 12 0" {...s} />, excited: <Path d="M21 37h20q-1 10-10 10t-10-10z" fill={ink} />,
    loved: <Path d="M25 38q6 6 12 0" {...s} />, grateful: <Path d="M24 38q7 5 13 0" {...s} />, hopeful: <Path d="M24 39q7 4 13-1" {...s} />,
    relaxed: <Path d="M25 39q6 3 12 0" {...s} />, tired: <Ellipse cx={31} cy={40} rx={3.6} ry={2.6} fill={ink} />, stressed: <Path d="M21 40q3-3 6 0t6 0 4 0" {...s} />,
    worried: <Path d="M24 41q7-5 14 0" {...s} />, sad: <Path d="M23 42q8-6 16 0" {...s} />, lonely: <Path d="M26 40h11" {...s} />,
    overwhelmed: <Path d="M22 41q4-3 8 0t8 0" {...s} />, missing: <Path d="M26 39q5 3 10 0" {...s} />, thoughtful: <Path d="M25 40q6-2 12 1" {...s} />, space: <Path d="M25 39h12" {...s} />, frustrated: <Path d="M22 41q3-3 6 0t6 0 5 0" {...s} />,
  };
  const motif = (() => {
    switch (key) {
      case 'happy': return <Circle cx={47} cy={14} r={7} fill="#FFF3C4" opacity={0.9} />;
      case 'peaceful': return <Path d="M43 14q6-5 10 0" stroke="#FFFFFF" strokeWidth={2.4} fill="none" strokeLinecap="round" />;
      case 'excited': return <Path d={sparkle(48, 12, 1.2, '#FFFFFF')} fill="#FFFFFF" />;
      case 'loved': return <Path d="M47 15c-4-2.6-6-4.8-6-7a3.2 3.2 0 0 1 6-1.2 3.2 3.2 0 0 1 6 1.2c0 2.2-2 4.4-6 7z" fill="#FFFFFF" />;
      case 'grateful': return <G>{[0, 1, 2, 3, 4].map((i) => <Ellipse key={i} cx={47} cy={13} rx={2.4} ry={5.4} fill="#FFF3D0" rotation={i * 72} origin="47, 13" />)}</G>;
      case 'hopeful': return <Path d={sparkle(48, 13, 1.2, '#FFFFFF')} fill="#FFFFFF" />;
      case 'relaxed': return <Path d="M40 14q8 4 15 0" stroke="#FFFFFF" strokeWidth={2.4} fill="none" strokeLinecap="round" />;
      case 'tired': return <Path d="M44 11h6l-6 5h6" stroke="#FFFFFF" strokeWidth={2} fill="none" strokeLinejoin="round" />;
      case 'stressed': return <Path d="M41 12l5 2M51 12l-5 2" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" />;
      case 'worried': return <Path d="M42 14q4-4 8 0M46 18q3 2 4 4" stroke="#FFFFFF" strokeWidth={2} fill="none" strokeLinecap="round" />;
      case 'sad': return <Path d="M47 12q3 5 0 7-3-2 0-7z" fill="#FFFFFF" />;
      case 'lonely': return <Circle cx={47} cy={14} r={6} stroke="#FFFFFF" strokeWidth={2} fill="none" />;
      case 'overwhelmed': return <G><Path d="M42 15q5-4 10 0" stroke="#FFFFFF" strokeWidth={2.2} fill="none" strokeLinecap="round" /><Path d="M42 20q5-3 10 0" stroke="#FFFFFF" strokeWidth={2.2} fill="none" strokeLinecap="round" /></G>;
      case 'missing': return <Path d="M47 13c-2.4-1.6-4-3-4-4.6a2.1 2.1 0 0 1 4-.7 2.1 2.1 0 0 1 4 .7c0 1.6-1.6 3-4 4.6z" fill="#FFFFFF" />;
      case 'thoughtful': return <G><Circle cx={46} cy={12} r={2} fill="#FFFFFF" /><Circle cx={51} cy={9} r={1.4} fill="#FFFFFF" /></G>;
      case 'space': return <Path d="M46 10v9M41 17l5 4 5-4" stroke="#FFFFFF" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      default: return null;
    }
  })();
  return (
    <View accessible={Boolean(label)} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label} importantForAccessibility={label ? 'yes' : 'no-hide-descendants'} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Defs>
          <LinearGradient id={`mg${uid}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.5} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.02} />
          </LinearGradient>
        </Defs>
        <Ellipse cx={32} cy={56} rx={19} ry={4} fill={ink} opacity={0.1} />
        <Path d="M32 8c14 0 24 10 24 23S46 56 32 56 8 44 8 31 18 8 32 8z" fill={hue} />
        <Path d="M32 8c14 0 24 10 24 23S46 56 32 56 8 44 8 31 18 8 32 8z" fill={`url(#mg${uid})`} />
        {eyes}
        {mouth[key] ?? mouth.thoughtful}
        {motif}
      </Svg>
    </View>
  );
}

/* Love letter stationery and envelopes ----------------------------------------------------------------------- */

const stationeryArt: Record<string, { bg: string; accent: string; ink: string; motif: 'petal' | 'wave' | 'star' | 'arch' | 'leaf' | 'ribbon' | 'crescent' | 'lantern' | 'heart' | 'dots' | 'glow' }> = {
  'classic-romance': { bg: '#FFF6EE', accent: '#C26A7D', ink: '#4A2B31', motif: 'heart' },
  'soft-blossom': { bg: '#FFF1F5', accent: '#E08AA8', ink: '#4B2535', motif: 'petal' },
  'ocean-breeze': { bg: '#EEF7FA', accent: '#6B9EB8', ink: '#1F3745', motif: 'wave' },
  'golden-memories': { bg: '#FBF4E4', accent: '#C69A4B', ink: '#43351D', motif: 'glow' },
  'botanical-garden': { bg: '#F3F7EE', accent: '#7FA07A', ink: '#2E3F2C', motif: 'leaf' },
  'moonlit-evening': { bg: '#EEF0FA', accent: '#8A90CC', ink: '#252A4A', motif: 'star' },
  'arabian-elegance': { bg: '#F8F0E6', accent: '#B88A4D', ink: '#3C2B1C', motif: 'arch' },
  'minimalist-love': { bg: '#FAF8F4', accent: '#B86A7A', ink: '#2F2A2A', motif: 'dots' },
  anniversary: { bg: '#FFF3E8', accent: '#C58A52', ink: '#4A2E1E', motif: 'ribbon' },
  'eid-wishes': { bg: '#F2F8F3', accent: '#5E9C7E', ink: '#20372A', motif: 'crescent' },
  'ramadan-reflections': { bg: '#F4F1FA', accent: '#7A6FB0', ink: '#282345', motif: 'lantern' },
};

function StationeryMotif({ motif, accent, ink, width, height }: { motif: string; accent: string; ink: string; width: number; height: number }) {
  switch (motif) {
    case 'petal': return <G>{[0, 1, 2, 3, 4].map((i) => <Ellipse key={i} cx={width * 0.82} cy={height * 0.22} rx={width * 0.06} ry={height * 0.13} fill={accent} opacity={0.5} rotation={i * 72} origin={`${width * 0.82}, ${height * 0.22}`} />)}<Circle cx={width * 0.82} cy={height * 0.22} r={width * 0.035} fill={ink} opacity={0.35} /></G>;
    case 'wave': return <G>{[0, 1, 2].map((i) => <Path key={i} d={`M-10 ${height * 0.78 + i * 14}q${width * 0.25} -16 ${width * 0.5} 0t${width * 0.5} 0`} stroke={accent} strokeWidth={2} fill="none" opacity={0.4} />)}</G>;
    case 'star': return <G><Path d={sparkle(width * 0.8, height * 0.2, 1.4, accent)} fill={accent} /><Path d={sparkle(width * 0.15, height * 0.3, 0.8, accent)} fill={accent} opacity={0.6} /><Circle cx={width * 0.68} cy={height * 0.16} r={2} fill={accent} /></G>;
    case 'arch': return <G><Path d={`M${width * 0.7} ${height * 0.44}V${height * 0.2}a${width * 0.1} ${width * 0.1} 0 0 1 ${width * 0.2} 0v${height * 0.24}z`} stroke={accent} strokeWidth={2} fill="none" opacity={0.6} /><Path d={`M${width * 0.76} ${height * 0.44}V${height * 0.25}a${width * 0.04} ${width * 0.04} 0 0 1 ${width * 0.08} 0v${height * 0.19}z`} fill={accent} opacity={0.3} /></G>;
    case 'leaf': return <G><Path d={`M${width * 0.78} ${height * 0.34}c-14-6-22-18-18-28 12 2 22 14 18 28z`} fill={accent} opacity={0.4} /><Path d={`M${width * 0.86} ${height * 0.28}c8-10 18-12 24-8-4 10-14 14-24 8z`} fill={accent} opacity={0.3} /><Path d={`M${width * 0.78} ${height * 0.36}v18`} stroke={accent} strokeWidth={2} opacity={0.5} /></G>;
    case 'ribbon': return <G><Path d={`M${width * 0.72} ${height * 0.16}c12-10 28-2 24 10-4 12-20 10-24-2s-14-10-22-4c-8 6-6 20 6 22 10 2 18-8 18-20`} stroke={accent} strokeWidth={2.4} fill="none" opacity={0.45} /></G>;
    case 'crescent': return <G><Path d={`M${width * 0.84} ${height * 0.12}a${height * 0.14} ${height * 0.14} 0 1 0 ${height * 0.12} ${height * 0.26} ${height * 0.11} ${height * 0.11} 0 1 1-${height * 0.12}-${height * 0.26}z`} fill={accent} opacity={0.55} /><Path d={sparkle(width * 0.7, height * 0.34, 0.8, accent)} fill={accent} opacity={0.7} /></G>;
    case 'lantern': return <G><Path d={`M${width * 0.82} ${height * 0.1}v${height * 0.06}`} stroke={ink} strokeWidth={1.5} opacity={0.4} /><Path d={`M${width * 0.76} ${height * 0.16}h${width * 0.12}l${width * 0.03} ${height * 0.1}v${height * 0.13}a${height * 0.05} ${height * 0.05} 0 0 1-${height * 0.05} ${height * 0.05}h-${height * 0.08}a${height * 0.05} ${height * 0.05} 0 0 1-${height * 0.05}-${height * 0.05}V${height * 0.26}z`} stroke={accent} strokeWidth={2} fill={accent} fillOpacity={0.14} /></G>;
    case 'glow': return <G><Circle cx={width * 0.82} cy={height * 0.22} r={height * 0.16} fill={accent} opacity={0.2} /><Circle cx={width * 0.82} cy={height * 0.22} r={height * 0.09} fill={accent} opacity={0.35} /><Path d={sparkle(width * 0.14, height * 0.3, 0.9, accent)} fill={accent} opacity={0.7} /></G>;
    case 'heart': return <G><Path d={`M${width * 0.82} ${height * 0.34}c-10-7-15-12-15-18a8 8 0 0 1 15-3 8 8 0 0 1 15 3c0 6-5 11-15 18z`} fill={accent} opacity={0.3} /></G>;
    default: return <G>{Array.from({ length: 9 }, (_, i) => <Circle key={i} cx={width * 0.12 + (i % 3) * width * 0.07} cy={height * 0.16 + Math.floor(i / 3) * height * 0.07} r={2} fill={accent} opacity={0.35} />)}</G>;
  }
}

/** Stationery paper or envelope art. Uses the definition palette; falls back gracefully. */
export function StationeryArt({ stationeryKey, variant = 'paper', width = 280, height = 180, label, customization }: ArtProps & { stationeryKey: string | null | undefined; variant?: 'paper' | 'envelope'; customization?: { paperColor?: string | null; borderKey?: string | null; stickerKey?: string | null; floralKey?: string | null } | null }) {
  const { colors } = useTheme();
  const baseArt = (stationeryKey && stationeryArt[stationeryKey]) || stationeryArt['classic-romance']!;
  const art = customization?.paperColor ? { ...baseArt, bg: customization.paperColor } : baseArt;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  if (variant === 'envelope') {
    return (
      <Frame width={width} height={height * 0.66} label={label}>
        <Defs>
          <LinearGradient id={`env${uid}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={art.bg} />
            <Stop offset="1" stopColor={art.accent} stopOpacity={0.25} />
          </LinearGradient>
        </Defs>
        <Rect width={width} height={height * 0.66} fill={art.bg} />
        <Rect width={width} height={height * 0.66} fill={`url(#env${uid})`} />
        <Path d={`M0 0L${width / 2} ${height * 0.42}L${width} 0`} fill={art.accent} opacity={0.22} />
        <Path d={`M0 ${height * 0.66}L${width * 0.36} ${height * 0.3}M${width} ${height * 0.66}L${width * 0.64} ${height * 0.3}`} stroke={art.accent} strokeWidth={1.5} opacity={0.3} />
        <Circle cx={width / 2} cy={height * 0.4} r={height * 0.09} fill={art.bg} stroke={art.accent} strokeWidth={2} />
        <Path d={`M${width / 2} ${height * 0.455}c-${height * 0.05}-${height * 0.032}-${height * 0.07}-${height * 0.06}-${height * 0.07}-${height * 0.088}a${height * 0.04} ${height * 0.04} 0 0 1 ${height * 0.07} ${-0.016} ${height * 0.04} ${height * 0.04} 0 0 1 ${height * 0.07} 0.016c0 ${0.028}-${0.02} ${0.056}-${height * 0.07} ${0.088}z`} fill={art.accent} />
        <StationeryMotif motif={art.motif} accent={art.accent} ink={art.ink} width={width} height={height * 0.66} />
      </Frame>
    );
  }
  return (
    <Frame width={width} height={height} label={label}>
      <Defs>
        <LinearGradient id={`stat${uid}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={art.bg} />
          <Stop offset="1" stopColor={art.accent} stopOpacity={0.12} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} fill={art.bg} />
      <Rect width={width} height={height} fill={`url(#stat${uid})`} />
      <Rect x={8} y={8} width={width - 16} height={height - 16} rx={12} fill="none" stroke={art.accent} strokeWidth={1} opacity={0.4} />
      <StationeryMotif motif={art.motif} accent={art.accent} ink={art.ink} width={width} height={height} />
      {customization?.borderKey ? <Rect x={12} y={12} width={width - 24} height={height - 24} rx={10} fill="none" stroke={art.accent} strokeWidth={1.2} strokeDasharray={customization.borderKey === 'double-rule' ? '0' : '4 6'} opacity={0.45} /> : null}
      {customization?.stickerKey ? <G><Circle cx={width - 34} cy={height - 32} r={15} fill={art.accent} opacity={0.82} /><Path d={`M${width - 34} ${height - 24}c-5-3-7.5-5.4-7.5-8a3.8 3.8 0 0 1 7.5-1.4 3.8 3.8 0 0 1 7.5 1.4c0 2.6-2.5 5-7.5 8z`} fill="#FFFFFF" opacity={0.92} /></G> : null}
      {customization?.floralKey ? <G opacity={0.5}>{[0, 1, 2, 3, 4].map((i) => <Ellipse key={i} cx={width - 34} cy={height - 64} rx={4} ry={9} fill={art.accent} rotation={i * 72} origin={`${width - 34}, ${height - 64}`} />)}<Circle cx={width - 34} cy={height - 64} r={4} fill="#FFFFFF" /></G> : null}
      <Path d={`M${width * 0.08} ${height * 0.86}q${width * 0.16} ${-height * 0.1} ${width * 0.3} 0`} stroke={art.accent} strokeWidth={1.5} fill="none" opacity={0.35} />
    </Frame>
  );
}

/* Hugs & interactions ---------------------------------------------------------------------------------------- */

const hugPalettes: Record<string, [string, string, string]> = {
  'hug-comfort': ['#F6C9B8', '#F2A7B8', '#F7E6D8'], 'hug-missing': ['#F1B7CE', '#E39AB8', '#FBE3EC'], 'hug-morning': ['#F8D29B', '#F4B77A', '#FFF0D8'],
  'hug-night': ['#B9BCEB', '#9C9EDB', '#ECEAFB'], 'hug-celebrate': ['#F4D17E', '#E7B45C', '#FFF4D6'], default: ['#F6C9B8', '#E39AB8', '#FBEAF0'],
};

/** Two abstract soft forms sharing a warm embrace. The screen adds the motion. */
export function HugArt({ variant = 'hug-comfort', size = 200, label }: { variant?: string; size?: number; label?: string }) {
  const { colors } = useTheme();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [a, b, soft] = hugPalettes[variant] ?? hugPalettes['hug-comfort']!;
  return (
    <View accessible={Boolean(label)} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label} importantForAccessibility={label ? 'yes' : 'no-hide-descendants'} style={{ width: size, height: size * 0.78 }}>
      <Svg width={size} height={size * 0.78} viewBox="0 0 220 172">
        <Defs>
          <LinearGradient id={`hg${uid}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={soft} />
            <Stop offset="1" stopColor={colors.primarySoft} />
          </LinearGradient>
        </Defs>
        <Ellipse cx={110} cy={156} rx={78} ry={10} fill={colors.shadow} opacity={0.08} />
        <Circle cx={110} cy={82} r={66} fill={`url(#hg${uid})`} />
        <Path d={sparkle(44, 42, 1.2, colors.reward)} fill={colors.reward} opacity={0.8} />
        <Path d={sparkle(180, 62, 0.9, b)} fill={b} opacity={0.8} />
        <Circle cx={78} cy={96} r={36} fill={a} />
        <Circle cx={78} cy={68} r={22} fill={a} />
        <Path d="M62 66q6 5 12 0" stroke="#4A3540" strokeWidth={2.4} fill="none" strokeLinecap="round" />
        <Path d="M78 78q6 5 12 0" stroke="#4A3540" strokeWidth={2.2} fill="none" strokeLinecap="round" />
        <Circle cx={144} cy={96} r={36} fill={b} />
        <Circle cx={144} cy={70} r={22} fill={b} />
        <Path d="M132 72q5 4 10 0" stroke="#4A3540" strokeWidth={2.4} fill="none" strokeLinecap="round" />
        <Path d="M140 82q5 4 10 0" stroke="#4A3540" strokeWidth={2.2} fill="none" strokeLinecap="round" />
        {/* Arms wrapping around each other */}
        <Path d="M100 90q34 24 68 4" stroke={a} strokeWidth={16} strokeLinecap="round" fill="none" />
        <Path d="M122 96q-36 22-70 0" stroke={b} strokeWidth={16} strokeLinecap="round" fill="none" />
        <Path d="M110 122c-8-5-12-9-12-14a6.5 6.5 0 0 1 12-2.4 6.5 6.5 0 0 1 12 2.4c0 5-4 9-12 14z" fill={colors.surface} opacity={0.9} />
      </Svg>
    </View>
  );
}

/** Distinct art for every emotional interaction. */
export function InteractionArt({ interactionKey, size = 120, label }: { interactionKey: string; size?: number; label?: string }) {
  const { colors } = useTheme();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  if (interactionKey.startsWith('hug-')) return <HugArt variant={interactionKey} size={size} label={label} />;
  const meta: Record<string, { bg: string; accent: string; glyph: 'thought' | 'miss' | 'smile' | 'sun' | 'moon' | 'star' | 'thanks' | 'spark' | 'flower' | 'tea' | 'heart' | 'leaf' }> = {
    'thinking-of-you': { bg: '#EFE6FA', accent: '#9A7FCC', glyph: 'thought' }, 'missing-you': { bg: '#FBE6EF', accent: '#D2789B', glyph: 'miss' },
    smile: { bg: '#FFF4D8', accent: '#E3A93F', glyph: 'smile' }, 'good-morning': { bg: '#FFF0DC', accent: '#E09A4E', glyph: 'sun' },
    'good-night': { bg: '#E8E9FA', accent: '#7C82CC', glyph: 'moon' }, 'proud-of-you': { bg: '#FBF0DA', accent: '#C9933E', glyph: 'star' },
    'thank-you': { bg: '#E6F3EC', accent: '#5B9C7C', glyph: 'thanks' }, 'made-my-day': { bg: '#FCE8F0', accent: '#D06B93', glyph: 'spark' },
    flower: { bg: '#FCECF1', accent: '#D6759A', glyph: 'flower' }, tea: { bg: '#F7EEE2', accent: '#B4854E', glyph: 'tea' },
    heart: { bg: '#FCE7EE', accent: '#D4628B', glyph: 'heart' }, 'peaceful-day': { bg: '#E8F4F2', accent: '#5FA6A0', glyph: 'leaf' },
    'just-because': { bg: '#FDEAF0', accent: '#D46A94', glyph: 'heart' }, encouragement: { bg: '#FBF1DC', accent: '#C9963C', glyph: 'star' },
    'handwritten-heart': { bg: '#FCEDF3', accent: '#C25A84', glyph: 'heart' }, 'gentle-reminder': { bg: '#EAF1FB', accent: '#6087C4', glyph: 'spark' },
    congratulations: { bg: '#FCF2D8', accent: '#C58F2F', glyph: 'star' }, 'happy-anniversary': { bg: '#FBEAF3', accent: '#BE6A99', glyph: 'flower' },
    'comforting-moment': { bg: '#EFE8FA', accent: '#8A6EC2', glyph: 'leaf' }, 'beautiful-memory': { bg: '#F4EBFA', accent: '#9B6AB5', glyph: 'spark' },
    'cant-wait-to-see-you': { bg: '#EAF3FB', accent: '#5E8DC4', glyph: 'sun' }, 'sending-peace': { bg: '#E8F5F1', accent: '#5B9E91', glyph: 'leaf' },
    'made-me-smile': { bg: '#FFF3DE', accent: '#DA9B45', glyph: 'smile' },
  };
  const m = meta[interactionKey] ?? { bg: colors.primarySoft, accent: colors.primary, glyph: 'heart' as const };
  const glyph = (() => {
    switch (m.glyph) {
      case 'thought': return <G><Ellipse cx={60} cy={62} rx={28} ry={20} fill="#FFFFFF" opacity={0.75} /><Circle cx={44} cy={40} r={7} fill="#FFFFFF" opacity={0.7} /><Circle cx={34} cy={29} r={4} fill="#FFFFFF" opacity={0.65} /><Path d="M50 62q10 8 20 0" stroke={m.accent} strokeWidth={2.6} fill="none" strokeLinecap="round" /><Circle cx={51} cy={54} r={2.5} fill={m.accent} /><Circle cx={69} cy={54} r={2.5} fill={m.accent} /></G>;
      case 'miss': return <G><Path d="M60 78c-14-9-22-16-22-26a11 11 0 0 1 22-4 11 11 0 0 1 22 4c0 10-8 17-22 26z" fill={m.accent} opacity={0.85} /><Path d="M60 62c-4-3-6-5-6-8a3.4 3.4 0 0 1 6-1.2 3.4 3.4 0 0 1 6 1.2c0 3-2 5-6 8z" fill="#FFFFFF" opacity={0.85} /></G>;
      case 'smile': return <G><Circle cx={60} cy={58} r={24} fill={m.accent} /><Path d="M46 56q5-5 10 0M64 56q5-5 10 0" stroke="#FFFFFF" strokeWidth={2.6} fill="none" strokeLinecap="round" /><Path d="M48 66q12 10 24 0" stroke="#FFFFFF" strokeWidth={2.6} fill="none" strokeLinecap="round" /></G>;
      case 'sun': return <G><Circle cx={60} cy={60} r={16} fill={m.accent} />{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <Path key={i} d="M60 36V28" stroke={m.accent} strokeWidth={3} strokeLinecap="round" rotation={i * 45} origin="60, 60" />)}<Path d="M34 88q26-10 52 0" stroke={m.accent} strokeWidth={2.4} fill="none" opacity={0.5} strokeLinecap="round" /></G>;
      case 'moon': return <G><Path d="M68 36a24 24 0 1 0 18 36 20 20 0 1 1-18-36z" fill={m.accent} /><Path d={sparkle(78, 42, 1, '#FFFFFF')} fill="#FFFFFF" /><Circle cx={44} cy={44} r={2.4} fill="#FFFFFF" opacity={0.8} /></G>;
      case 'star': return <G><Path d={sparkle(60, 58, 3.2, m.accent)} fill={m.accent} /><Path d={sparkle(38, 38, 1.2, m.accent)} fill={m.accent} opacity={0.60} /><Path d={sparkle(84, 80, 1.1, m.accent)} fill={m.accent} opacity={0.6} /></G>;
      case 'thanks': return <G><Path d="M34 54l18-18 26 0 16 18-16 18-26 0z" fill={m.accent} opacity={0.8} /><Path d="M46 54l10 10 20-20" stroke="#FFFFFF" strokeWidth={3.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /></G>;
      case 'spark': return <G><Path d={sparkle(60, 58, 3, m.accent)} fill={m.accent} /><Circle cx={38} cy={42} r={5} fill={m.accent} opacity={0.5} /><Circle cx={84} cy={74} r={4} fill={m.accent} opacity={0.5} /><Circle cx={80} cy={38} r={3} fill={m.accent} opacity={0.4} /></G>;
      case 'flower': return <G><Path d="M60 94V62" stroke={colors.success} strokeWidth={3} strokeLinecap="round" />{[0, 1, 2, 3, 4].map((i) => <Ellipse key={i} cx={60} cy={50} rx={10} ry={18} fill={m.accent} opacity={0.75} rotation={i * 72} origin="60, 58" />)}<Circle cx={60} cy={58} r={8} fill="#FFF3D8" /><Path d="M60 78c-12 0-18-6-20-14 12 0 18 6 20 14z" fill={colors.success} opacity={0.7} /></G>;
      case 'tea': return <G><Path d="M38 56h42v18a16 16 0 0 1-16 16h-10a16 16 0 0 1-16-16z" fill={m.accent} opacity={0.85} /><Path d="M80 60q14 2 12 14-2 8-14 6" stroke={m.accent} strokeWidth={4} fill="none" /><Path d="M48 50q2-8-2-12M60 50q2-8-2-12M72 50q2-8-2-12" stroke={m.accent} strokeWidth={2.4} fill="none" strokeLinecap="round" opacity={0.6} /><Path d="M34 94h52" stroke={m.accent} strokeWidth={3} strokeLinecap="round" opacity={0.4} /></G>;
      case 'leaf': return <G><Path d="M60 92V58" stroke={m.accent} strokeWidth={3} strokeLinecap="round" /><Path d="M60 72c-14 0-22-8-24-20 14 0 22 8 24 20z" fill={m.accent} opacity={0.8} /><Path d="M60 62c12 0 20-8 22-18-12 0-20 8-22 18z" fill={m.accent} opacity={0.55} /></G>;
      default: return <G><Path d="M60 80c-16-11-25-19-25-30a12.5 12.5 0 0 1 25-4.5 12.5 12.5 0 0 1 25 4.5c0 11-9 19-25 30z" fill={m.accent} opacity={0.85} /><Circle cx={46} cy={48} r={4} fill="#FFFFFF" opacity={0.4} /></G>;
    }
  })();
  return (
    <View accessible={Boolean(label)} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label} importantForAccessibility={label ? 'yes' : 'no-hide-descendants'} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Defs>
          <LinearGradient id={`ia${uid}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={m.bg} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.25} />
          </LinearGradient>
        </Defs>
        <Circle cx={60} cy={58} r={46} fill={`url(#ia${uid})`} />
        <Circle cx={98} cy={26} r={7} fill={m.accent} opacity={0.18} />
        <Circle cx={22} cy={92} r={9} fill={m.accent} opacity={0.14} />
        {glyph}
      </Svg>
    </View>
  );
}

/* Journey covers --------------------------------------------------------------------------------------------- */

const journeyThemes: Record<string, { bg: string; mid: string; accent: string; motif: 'path' | 'sun' | 'wave' | 'arch' | 'star' | 'bloom' | 'heart' | 'moon' | 'hands' | 'album' }> = {
  'journey-appreciation': { bg: '#FBF2E2', mid: '#F2D9A8', accent: '#C6923F', motif: 'bloom' },
  'journey-conversation': { bg: '#EAF0FC', mid: '#C9D8F4', accent: '#5B7EC9', motif: 'wave' },
  'journey-know': { bg: '#F1ECFA', mid: '#D9C9F0', accent: '#8768C2', motif: 'star' },
  'journey-time': { bg: '#EEF7F1', mid: '#C8E5D4', accent: '#5B9C7C', motif: 'sun' },
  'journey-newlywed': { bg: '#FCEAF0', mid: '#F3C7D8', accent: '#C9688D', motif: 'heart' },
  'journey-distance': { bg: '#EAF4FA', mid: '#C4DEF0', accent: '#5B8FBF', motif: 'path' },
  'journey-kindness': { bg: '#FBF3E6', mid: '#F1DEBC', accent: '#B98A4D', motif: 'hands' },
  'journey-future': { bg: '#EAF6F7', mid: '#C4E4E8', accent: '#4F98A3', motif: 'sun' },
  'journey-understanding': { bg: '#EEF1FA', mid: '#D2D9F0', accent: '#6C78BF', motif: 'arch' },
  'journey-memories': { bg: '#F7EFF8', mid: '#E6D0EA', accent: '#9B6AA8', motif: 'album' },
};

export function JourneyCover({ coverKey, width = 280, height = 140, label }: ArtProps & { coverKey: string | null | undefined }) {
  const { colors } = useTheme();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const t = (coverKey && journeyThemes[coverKey]) || { bg: colors.feature.connect, mid: colors.primarySoft, accent: colors.primary, motif: 'path' as const };
  return (
    <Frame width={width} height={height} label={label}>
      <Defs>
        <LinearGradient id={`jc${uid}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={t.bg} />
          <Stop offset="1" stopColor={t.mid} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} fill={`url(#jc${uid})`} />
      <Circle cx={width * 0.84} cy={height * 0.24} r={height * 0.22} fill={t.accent} opacity={0.18} />
      <Path d={`M0 ${height * 0.82}q${width * 0.2} ${-height * 0.2} ${width * 0.42} 0t${width * 0.42} 0T${width} ${height * 0.8}V${height}H0z`} fill={t.accent} opacity={0.16} />
      {t.motif === 'path' && <Path d={`M${width * 0.14} ${height * 0.82}C${width * 0.34} ${height * 0.78} ${width * 0.28} ${height * 0.4} ${width * 0.5} ${height * 0.52}S${width * 0.7} ${height * 0.72} ${width * 0.86} ${height * 0.28}`} stroke={t.accent} strokeWidth={4} fill="none" strokeLinecap="round" />}
      {t.motif === 'sun' && <G><Circle cx={width * 0.72} cy={height * 0.38} r={height * 0.18} fill={t.accent} opacity={0.75} />{[...Array(8)].map((_, i) => <Path key={i} d={`M${width * 0.72} ${height * 0.1}V${height * 0.02}`} stroke={t.accent} strokeWidth={2.4} strokeLinecap="round" rotation={i * 45} origin={`${width * 0.72}, ${height * 0.38}`} />)}</G>}
      {t.motif === 'wave' && <G>{[0, 1, 2].map((i) => <Path key={i} d={`M-10 ${height * 0.52 + i * 15}q${width * 0.25} -18 ${width * 0.5} 0t${width * 0.5} 0`} stroke={t.accent} strokeWidth={3} fill="none" opacity={0.55 - i * 0.12} />)}</G>}
      {t.motif === 'arch' && <G><Path d={`M${width * 0.38} ${height * 0.82}V${height * 0.42}a${width * 0.12} ${width * 0.12} 0 0 1 ${width * 0.24} 0v${height * 0.4}z`} fill="#FFFFFF" opacity={0.5} stroke={t.accent} strokeWidth={2.5} /><Circle cx={width * 0.48} cy={height * 0.54} r={height * 0.09} fill={t.accent} opacity={0.7} /><Circle cx={width * 0.54} cy={height * 0.54} r={height * 0.09} fill={colors.wife} opacity={0.55} /></G>}
      {t.motif === 'star' && <G><Path d={sparkle(width * 0.5, height * 0.42, 2.2, t.accent)} fill={t.accent} /><Path d={sparkle(width * 0.24, height * 0.3, 1, t.accent)} fill={t.accent} opacity={0.65} /><Path d={sparkle(width * 0.76, height * 0.62, 1.2, t.accent)} fill={t.accent} opacity={0.65} /></G>}
      {t.motif === 'bloom' && <G>{[0, 1, 2, 3, 4, 5].map((i) => <Ellipse key={i} cx={width * 0.5} cy={height * 0.42} rx={height * 0.07} ry={height * 0.2} fill={t.accent} opacity={0.5} rotation={i * 60} origin={`${width * 0.5}, ${height * 0.42}`} />)}<Circle cx={width * 0.5} cy={height * 0.42} r={height * 0.09} fill="#FFFFFF" /></G>}
      {t.motif === 'heart' && <G><Path d={`M${width * 0.5} ${height * 0.68}c-${width * 0.12}-${height * 0.12}-${width * 0.16}-${height * 0.24}-${width * 0.16}-${height * 0.34}a${height * 0.14} ${height * 0.14} 0 0 1 ${width * 0.16} ${-height * 0.05} ${height * 0.14} ${height * 0.14} 0 0 1 ${width * 0.16} ${height * 0.05}c0 ${height * 0.1}-${width * 0.04} ${height * 0.22}-${width * 0.16} ${height * 0.34}z`} fill={t.accent} opacity={0.8} /><Path d={sparkle(width * 0.76, height * 0.26, 1, t.accent)} fill={t.accent} /></G>}
      {t.motif === 'hands' && <G><Circle cx={width * 0.42} cy={height * 0.48} r={height * 0.15} fill={t.accent} opacity={0.65} /><Circle cx={width * 0.58} cy={height * 0.48} r={height * 0.15} fill={colors.wife} opacity={0.5} /><Path d="M32 54q18 14 36 0" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" fill="none" transform={`translate(${width * 0.36} ${height * 0.36}) scale(1.1)`} /></G>}
      {t.motif === 'album' && <G><Rect x={width * 0.32} y={height * 0.2} width={width * 0.32} height={height * 0.5} rx={8} fill="#FFFFFF" opacity={0.8} stroke={t.accent} strokeWidth={2.5} rotation={-6} origin={`${width * 0.48}, ${height * 0.45}`} /><Rect x={width * 0.44} y={height * 0.16} width={width * 0.32} height={height * 0.5} rx={8} fill="#FFFFFF" opacity={0.9} stroke={t.accent} strokeWidth={2.5} rotation={6} origin={`${width * 0.6}, ${height * 0.42}`} /><Circle cx={width * 0.6} cy={height * 0.38} r={height * 0.1} fill={t.accent} opacity={0.6} /></G>}
      {t.motif === 'moon' && <G><Path d={`M${width * 0.64} ${height * 0.14}a${height * 0.24} ${height * 0.24} 0 1 0 ${height * 0.16} ${height * 0.4} ${height * 0.2} ${height * 0.2} 0 1 1-${height * 0.16}-${height * 0.4}z`} fill={t.accent} opacity={0.8} /></G>}
      <Path d={sparkle(width * 0.14, height * 0.22, 0.9, t.accent)} fill={t.accent} opacity={0.7} />
      <Path d={sparkle(width * 0.88, height * 0.72, 0.7, t.accent)} fill={t.accent} opacity={0.6} />
    </Frame>
  );
}

/** Floral accent used on appreciation cards and send-love surfaces. */
export function AppreciationArt({ width = 280, height = 110, accent }: ArtProps & { accent?: string }) {
  const { colors } = useTheme();
  const a = accent ?? colors.reward;
  return (
    <View accessible={Boolean(false)} importantForAccessibility="no-hide-descendants" style={{ width, height }}>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <Rect width={width} height={height} rx={18} fill={colors.rewardSoft} />
        <Circle cx={width * 0.86} cy={height * 0.28} r={height * 0.4} fill={a} opacity={0.12} />
        {[0, 1, 2, 3, 4].map((i) => <Ellipse key={i} cx={width * 0.14} cy={height * 0.7} rx={8} ry={20} fill={a} opacity={0.35} rotation={i * 72} origin={`${width * 0.14}, ${height * 0.7}`} />)}
        <Path d={`M${width * 0.14} ${height * 0.86}v-${height * 0.1}`} stroke={colors.success} strokeWidth={2.5} strokeLinecap="round" />
        {[0, 1, 2, 3].map((i) => <Path key={i} d={sparkle(width * (0.68 + i * 0.07), height * (0.28 + (i % 2) * 0.24), 0.5, a)} fill={a} opacity={0.4} />)}
      </Svg>
    </View>
  );
}

/** Soft decorative header band for messaging/chat screens. */
export function ConnectionBand({ height = 96, variant = 'chat' }: { height?: number; variant?: 'chat' | 'mood' | 'letters' | 'journey' | 'appreciate' }) {
  const { colors } = useTheme();
  const palettes: Record<string, [string, string]> = {
    chat: [colors.feature.connect, colors.primarySoft], mood: [colors.accentSoft, colors.primarySoft], letters: [colors.rewardSoft, colors.feature.connect],
    journey: [colors.feature.learn, colors.feature.connect], appreciate: [colors.rewardSoft, colors.accentSoft],
  };
  const [a, b] = palettes[variant] ?? palettes.chat!;
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: '100%', height, borderRadius: 20, overflow: 'hidden' }}>
      <Svg width="100%" height={height} viewBox="0 0 320 96" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id={`band-${variant}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={a} />
            <Stop offset="1" stopColor={b} />
          </LinearGradient>
        </Defs>
        <Rect width={320} height={96} fill={`url(#band-${variant})`} />
        <Circle cx={280} cy={20} r={46} fill={colors.primary} opacity={0.1} />
        <Circle cx={40} cy={90} r={38} fill={colors.accent} opacity={0.12} />
        <Path d="M-10 76q40-26 80 0t80 0 80 0 80 0 80 0" stroke={colors.primary} strokeWidth={2} fill="none" opacity={0.16} />
        <Path d={sparkle(258, 44, 1.1, colors.reward)} fill={colors.reward} opacity={0.55} />
        <Path d={sparkle(196, 22, 0.7, colors.primary)} fill={colors.primary} opacity={0.4} />
      </Svg>
    </View>
  );
}


/* Phase 4.1 additions -------------------------------------------------------------------------------------- */

const postcardPalettes: Record<string, [string, string]> = {
  thinking: ['#FFF4E8', '#D9945A'], cloud: ['#EEF5FB', '#7BA7C7'], map: ['#EFF4EC', '#6F9A83'], sky: ['#EAF2FC', '#6D8CC7'],
  peaks: ['#F5EFE2', '#B98A4C'], road: ['#F8F0E5', '#C27B57'], sunrise: ['#FFF6DF', '#E3A948'], tea: ['#FBF2E6', '#C58C5A'],
  moon: ['#ECEFFA', '#858CC9'], lantern: ['#F6EFE2', '#C0915A'], flowers: ['#FFF0F4', '#D984A2'], gold: ['#FBF3DF', '#BF924A'],
  crescent: ['#EEF8F2', '#5D9C7E'], eid: ['#F4F0FB', '#7A6FB5'], heart: ['#FCEBF0', '#D77898'], bloom: ['#F4F8EF', '#83A47D'],
};

/** Original illustrated postcard art with a decorative stamp frame. */
export function PostcardArt({ artworkKey, templateKey, background, accent, ink, width = 280, height = 170, label }: ArtProps & { artworkKey?: string | null; templateKey?: string; background?: string; accent?: string; ink?: string }) {
  const { colors, scheme } = useTheme();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const raw = `${artworkKey ?? ''} ${templateKey ?? ''}`.toLowerCase();
  const kind = Object.keys(postcardPalettes).find((k) => raw.includes(k)) ?? 'thought';
  const [bgDef, accentDef] = postcardPalettes[kind] ?? postcardPalettes.thought!;
  const bg = background ?? bgDef;
  const acc = accent ?? accentDef;
  const dark = ink ?? (scheme === 'dark' ? colors.text : '#3D2B20');
  const w = width; const h = height;
  const art = (() => {
    switch (kind) {
      case 'sun': case 'sunrise': case 'morning': return <G><Circle cx={w * 0.68} cy={h * 0.42} r={h * 0.2} fill={acc} opacity={0.8} /><Path d={`M0 ${h * 0.78}q${w * 0.24} ${-h * 0.12} ${w * 0.48} 0t${w * 0.52} 0V${h}H0z`} fill={acc} opacity={0.25} />{[0, 1, 2, 3, 4, 5].map((i) => <Path key={i} d={`M${w * 0.68} ${h * 0.12}V${h * 0.06}`} stroke={acc} strokeWidth={2.5} strokeLinecap="round" rotation={i * 30 - 75} origin={`${w * 0.68}, ${h * 0.42}`} />)}</G>;
      case 'cloud': return <G><Ellipse cx={w * 0.55} cy={h * 0.42} rx={h * 0.22} ry={h * 0.13} fill="#FFFFFF" opacity={0.85} /><Ellipse cx={w * 0.66} cy={h * 0.36} rx={h * 0.16} ry={h * 0.11} fill="#FFFFFF" opacity={0.85} /><Path d={`M0 ${h * 0.82}q${w * 0.35} ${-h * 0.1} ${w} 0V${h}H0z`} fill={acc} opacity={0.25} /></G>;
      case 'map': case 'sky': case 'road': return <G><Path d={`M${w * 0.08} ${h * 0.72}C${w * 0.3} ${h * 0.5} ${w * 0.5} ${h * 0.9} ${w * 0.9} ${h * 0.3}`} stroke={acc} strokeWidth={4} fill="none" strokeLinecap="round" strokeDasharray="2 10" /><Circle cx={w * 0.9} cy={h * 0.3} r={7} fill={acc} /><Path d={sparkle(w * 0.75, h * 0.16, 1, acc)} fill={acc} opacity={0.7} /><Path d={`M0 ${h * 0.86}q${w * 0.3} ${-h * 0.1} ${w * 0.6} 0t${w * 0.45} 0V${h}H0z`} fill={acc} opacity={0.18} /></G>;
      case 'peaks': return <G><Path d={`M0 ${h * 0.78}L${w * 0.28} ${h * 0.34}L${w * 0.5} ${h * 0.62}L${w * 0.68} ${h * 0.28}L${w} ${h * 0.78}z`} fill={acc} opacity={0.45} /><Path d={`M${w * 0.18} ${h * 0.5}L${w * 0.28} ${h * 0.34}L${w * 0.38} ${h * 0.48}L${w * 0.33} ${h * 0.46}L${w * 0.28} ${h * 0.5}L${w * 0.23} ${h * 0.46}z`} fill="#FFFFFF" opacity={0.75} /><Circle cx={w * 0.8} cy={h * 0.24} r={h * 0.1} fill="#FFFFFF" opacity={0.7} /></G>;
      case 'tea': case 'lantern': case 'gold': return <G><Rect x={w * 0.34} y={h * 0.44} width={w * 0.26} height={h * 0.24} rx={10} fill={acc} opacity={0.75} /><Path d={`M${w * 0.6} ${h * 0.5}q${w * 0.1} ${h * 0.02} ${w * 0.08} ${h * 0.1}-${w * 0.02} ${h * 0.06}-${w * 0.1} ${h * 0.04}`} stroke={acc} strokeWidth={3} fill="none" /><Path d={`M${w * 0.4} ${h * 0.36}q${w * 0.02} ${-h * 0.08} ${-w * 0.01} ${-h * 0.12}M${w * 0.47} ${h * 0.36}q${w * 0.02} ${-h * 0.08} ${-w * 0.01} ${-h * 0.12}M${w * 0.54} ${h * 0.36}q${w * 0.02} ${-h * 0.08} ${-w * 0.01} ${-h * 0.12}`} stroke={acc} strokeWidth={2.5} fill="none" strokeLinecap="round" opacity={0.6} /></G>;
      case 'moon': return <G><Path d={`M${w * 0.7} ${h * 0.14}a${h * 0.22} ${h * 0.22} 0 1 0 ${h * 0.16} ${h * 0.36} ${h * 0.18} ${h * 0.18} 0 1 1-${h * 0.16}-${h * 0.36}z`} fill={acc} opacity={0.8} /><Path d={sparkle(w * 0.25, h * 0.28, 1.1, acc)} fill={acc} /><Path d={sparkle(w * 0.42, h * 0.5, 0.7, acc)} fill={acc} opacity={0.6} /><Circle cx={w * 0.15} cy={h * 0.62} r={2.5} fill={acc} opacity={0.5} /></G>;
      case 'flowers': case 'bloom': case 'heart': return <G><Path d={`M${w * 0.5} ${h * 0.86}V${h * 0.54}`} stroke={acc} strokeWidth={3} strokeLinecap="round" />{[0, 1, 2, 3, 4, 5].map((i) => <Ellipse key={i} cx={w * 0.5} cy={h * 0.42} rx={h * 0.07} ry={h * 0.16} fill={acc} opacity={0.5} rotation={i * 60} origin={`${w * 0.5}, ${h * 0.42}`} />)}<Circle cx={w * 0.5} cy={h * 0.42} r={h * 0.08} fill="#FFFFFF" opacity={0.9} /><Path d={`M${w * 0.5} ${h * 0.72}c-${w * 0.08} 0-${w * 0.12}-${h * 0.04}-${w * 0.14}-${h * 0.1} ${w * 0.08} 0 ${w * 0.12} ${h * 0.04} ${w * 0.14} ${h * 0.1}z`} fill={colors.success} opacity={0.6} /></G>;
      case 'crescent': case 'eid': return <G><Path d={`M${w * 0.68} ${h * 0.16}a${h * 0.2} ${h * 0.2} 0 1 0 ${h * 0.14} ${h * 0.32} ${h * 0.16} ${h * 0.16} 0 1 1-${h * 0.14}-${h * 0.32}z`} fill={acc} opacity={0.8} /><Path d={`M${w * 0.16} ${h * 0.74}V${h * 0.34}`} stroke={acc} strokeWidth={2} opacity={0.5} /><Rect x={w * 0.12} y={h * 0.4} width={w * 0.08} height={h * 0.16} rx={6} fill={acc} opacity={0.5} /><Path d={sparkle(w * 0.82, h * 0.62, 0.8, acc)} fill={acc} opacity={0.7} /></G>;
      default: return <G><Circle cx={w * 0.3} cy={h * 0.34} r={h * 0.2} fill={acc} opacity={0.35} /><Circle cx={w * 0.44} cy={h * 0.42} r={h * 0.2} fill={acc} opacity={0.22} /><Path d={`M0 ${h * 0.82}q${w * 0.28} ${-h * 0.12} ${w * 0.56} 0t${w * 0.48} 0V${h}H0z`} fill={acc} opacity={0.2} /></G>;
    }
  })();
  return (
    <Frame width={width} height={height} label={label}>
      <Defs>
        <LinearGradient id={`pc${uid}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={bg} />
          <Stop offset="1" stopColor={acc} stopOpacity={0.18} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} fill={`url(#pc${uid})`} />
      {art}
      <Rect x={8} y={8} width={width - 16} height={height - 16} rx={12} fill="none" stroke={acc} strokeWidth={1} strokeDasharray="5 5" opacity={0.45} />
      <G>
        <Rect x={width - 52} y={14} width={34} height={40} rx={4} fill="#FFFFFF" opacity={0.85} stroke={acc} strokeWidth={1.2} />
        <Path d={sparkle(width - 35, 34, 0.9, acc)} fill={acc} opacity={0.8} />
      </G>
      <Circle cx={width * 0.84} cy={height * 0.72} r={14} fill={acc} opacity={0.14} />
      <Path d={`M${width * 0.08} ${height * 0.9}q${width * 0.12} ${-height * 0.04} ${width * 0.24} 0`} stroke={dark} strokeWidth={1.2} fill="none" opacity={0.25} />
    </Frame>
  );
}

/** Decorative cover art for voice letters. */
export function VoiceCoverArt({ coverKey = 'voice-cover-1', size = 120, label }: { coverKey?: string; size?: number; label?: string }) {
  const { colors } = useTheme();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const idx = Number(coverKey.replace(/\D/g, '')) || 1;
  const sets: [string, string, string][] = [['#FBE7EF', '#D97EA2', '#FFF8FB'], ['#EAF2FC', '#6D8CC7', '#F5F9FF'], ['#FBF2DE', '#C9963C', '#FFFBF2'], ['#EFE9FA', '#8A6EC2', '#F8F5FE'], ['#E9F5EF', '#5E9C7E', '#F5FBF8'], ['#FCEAE3', '#D58262', '#FFF8F5']];
  const [bg, accent, light] = sets[(idx - 1) % sets.length]!;
  const s = size;
  return (
    <View accessible={Boolean(label)} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label} importantForAccessibility={label ? 'yes' : 'no-hide-descendants'} style={{ width: s, height: s }}>
      <Svg width={s} height={s} viewBox="0 0 120 120">
        <Defs>
          <LinearGradient id={`vc${uid}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={bg} />
            <Stop offset="1" stopColor={accent} stopOpacity={0.35} />
          </LinearGradient>
        </Defs>
        <Rect width={120} height={120} rx={26} fill={`url(#vc${uid})`} />
        <Circle cx={94} cy={24} r={22} fill={accent} opacity={0.18} />
        <Circle cx={22} cy={100} r={26} fill={accent} opacity={0.12} />
        <Path d={sparkle(92, 78, 1, light)} fill={light} opacity={0.8} />
        <Circle cx={60} cy={58} r={24} fill={light} opacity={0.85} />
        <Rect x={53} y={44} width={14} height={23} rx={7} fill={accent} />
        <Path d="M48 58a12 12 0 0 0 24 0M60 70v9M52 80h16" stroke={accent} strokeWidth={3} fill="none" strokeLinecap="round" />
        {[0, 1, 2, 3, 4].map((i) => <Rect key={i} x={28 + i * 14} y={102 - (i % 2 ? 6 : 0)} width={5} height={i % 2 ? 12 : 8} rx={2.5} fill={accent} opacity={0.4} />)}
      </Svg>
    </View>
  );
}

/** Renders vector drawing strokes (authorized content only). */
export function DrawingPreview({ strokes, background = 'cream', width = 280, height = 360, label }: { strokes: { color: string; width: number; points: { x: number; y: number }[]; erase?: boolean }[]; background?: string; width?: number; height?: number; label?: string }) {
  const { colors, scheme } = useTheme();
  const bgs: Record<string, string> = { cream: '#FFF8EC', white: '#FFFFFF', blush: '#FFF0F5', mint: '#EEF8F1', sky: '#EEF5FC', night: scheme === 'dark' ? '#1A2238' : '#EAEAF6' };
  const bg = bgs[background] ?? background;
  return (
    <View accessible={Boolean(label)} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label} importantForAccessibility={label ? 'yes' : 'no-hide-descendants'} style={{ width, height, borderRadius: 20, overflow: 'hidden', backgroundColor: bg }}>
      <Svg width={width} height={height} viewBox={`0 0 1 1`} preserveAspectRatio="none">
        <Rect width={1} height={1} fill={bg} />
        {strokes.map((stroke, idx) => {
          const color = stroke.erase ? bg : stroke.color;
          const d = stroke.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
          return <Path key={idx} d={d} stroke={color} strokeWidth={Math.max(0.003, stroke.width / 320)} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
        })}
      </Svg>
    </View>
  );
}

/* Animated artwork helpers ----------------------------------------------------------------------------------- */

/** Slow cinematic zoom for banner artwork. Still when reduced motion is on. */
export function KenBurns({ children, duration = 7000 }: { children: ReactNode; duration?: number }) {
  const { reduceMotion } = useTheme();
  const scale = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) {
      scale.value = 1.06;
      return;
    }
    scale.value = withRepeat(withTiming(1.08, { duration, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [reduceMotion, scale, duration]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <Animated.View style={[StyleSheet.absoluteFill, style]}>{children}</Animated.View>;
}

/** A gentle bob for small artwork (a mood face, a keepsake thumb). Still when reduced motion is on. */
export function GentleFloat({ children, amplitude = 3, duration = 1900 }: { children: ReactNode; amplitude?: number; duration?: number }) {
  const { reduceMotion } = useTheme();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    y.value = withRepeat(withTiming(-amplitude, { duration, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [reduceMotion, y, amplitude, duration]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const sparkleField = [
  { x: 7, y: 16, size: 15, delay: 0, duration: 2200, icon: 'sparkles' },
  { x: 19, y: 58, size: 11, delay: 500, duration: 2800, icon: 'star' },
  { x: 33, y: 24, size: 10, delay: 900, duration: 2400, icon: 'sparkles' },
  { x: 52, y: 66, size: 12, delay: 300, duration: 3000, icon: 'star' },
  { x: 68, y: 18, size: 14, delay: 700, duration: 2600, icon: 'sparkles' },
  { x: 82, y: 52, size: 11, delay: 1200, duration: 2300, icon: 'heart' },
  { x: 91, y: 22, size: 10, delay: 150, duration: 2700, icon: 'star' },
  { x: 45, y: 38, size: 9, delay: 1600, duration: 2100, icon: 'sparkles' },
] as const;

function SparkleDot({ x, y, size, delay, duration, icon, color }: { x: number; y: number; size: number; delay: number; duration: number; icon: string; color: string }) {
  const { reduceMotion } = useTheme();
  const lift = useSharedValue(0);
  const glow = useSharedValue(0.45);
  useEffect(() => {
    if (reduceMotion) return;
    lift.value = withRepeat(withDelay(delay, withTiming(-7, { duration, easing: Easing.inOut(Easing.sin) })), -1, true);
    glow.value = withRepeat(withDelay(delay, withTiming(1, { duration: duration * 0.7, easing: Easing.inOut(Easing.sin) })), -1, true);
  }, [reduceMotion, lift, glow, duration, delay]);
  const style = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ translateY: lift.value }, { scale: 0.75 + glow.value * 0.35 }] }));
  return (
    <Animated.View style={[styles.sparkleDot, { left: `${x}%`, top: `${y}%` }, style]}>
      <Icon name={icon} size={size} color={color} />
    </Animated.View>
  );
}

/** Twinkling sparkles that drift over artwork. Pure decoration: hidden from assistive tech, still for reduced motion. */
export function SparkleField({ count = 6 }: { count?: number }) {
  const { colors } = useTheme();
  const sparks = useMemo(() => sparkleField.slice(0, Math.max(1, Math.min(count, sparkleField.length))), [count]);
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      {sparks.map((s, i) => (
        <SparkleDot key={i} {...s} color={i % 2 ? '#FFF6E0' : colors.reward} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  sparkleDot: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
});
