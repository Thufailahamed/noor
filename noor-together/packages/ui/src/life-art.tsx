/** Original procedural Our Life illustrations (Phase 8). Soft layered SVG scenes per module, no emoji or third-party art. */
import { radius } from '@noor-together/design-tokens';
import { useId } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

export type LifeArtCategory =
  | 'household' | 'shopping' | 'food' | 'finance' | 'savings' | 'dream' | 'travel'
  | 'date' | 'family' | 'maintenance' | 'room' | 'weekly_review' | 'calendar' | 'planning';

const palettes: Record<LifeArtCategory, { bg: [string, string]; a: string; b: string; c: string; ink: string }> = {
  household: { bg: ['#FAF5E9', '#EFE4CF'], a: '#91B6A0', b: '#C5A46D', c: '#FAF7EF', ink: '#3A3328' },
  shopping: { bg: ['#E9F5F0', '#D4EDE4'], a: '#286B68', b: '#70B7B2', c: '#FAF7EF', ink: '#263B40' },
  food: { bg: ['#FBEDE4', '#F6E1D2'], a: '#B86B4B', b: '#7C9A6D', c: '#FAF7EF', ink: '#3D2B23' },
  finance: { bg: ['#E6F2EE', '#D5EAE2'], a: '#1F6F5C', b: '#27415F', c: '#FAF7EF', ink: '#152B2A' },
  savings: { bg: ['#F8F1E3', '#EFE1C6'], a: '#8A6A3B', b: '#286B68', c: '#FAF7EF', ink: '#33291B' },
  dream: { bg: ['#F7EFF5', '#EFE1EC'], a: '#8E6C8A', b: '#C5A46D', c: '#FFFDF9', ink: '#34283A' },
  travel: { bg: ['#E8F2F7', '#D8E8F0'], a: '#2F6F8F', b: '#C1795A', c: '#FAF7EF', ink: '#1F3240' },
  date: { bg: ['#FBECEE', '#F8DDE1'], a: '#B45E68', b: '#E08A73', c: '#FFFDF9', ink: '#3C2529' },
  family: { bg: ['#F7EFE8', '#EFE2D6'], a: '#8A6B55', b: '#D4A373', c: '#FFFDF9', ink: '#342A22' },
  maintenance: { bg: ['#EEF1F4', '#E0E5EA'], a: '#4E5A68', b: '#C5A46D', c: '#FAF7EF', ink: '#252D36' },
  room: { bg: ['#FAF7EF', '#F0E8D8'], a: '#286B68', b: '#C5A46D', c: '#FFFDF9', ink: '#263B40' },
  weekly_review: { bg: ['#FAF7EF', '#F3EBDD'], a: '#286B68', b: '#C5A46D', c: '#FFFDF9', ink: '#263B40' },
  calendar: { bg: ['#ECEEFF', '#E0E4FB'], a: '#6C7BEA', b: '#B7A5E8', c: '#FFFFFF', ink: '#1E2850' },
  planning: { bg: ['#FAF7EF', '#EEE6D5'], a: '#286B68', b: '#C5A46D', c: '#FFFDF9', ink: '#263B40' },
};

function shapeFor(category: LifeArtCategory, v: number, p: { a: string; b: string; c: string; ink: string }) {
  const j = (v % 5) * 2;
  switch (category) {
    case 'household':
      return (
        <G>
          <Rect x={70 + j} y={100} width={100} height={72} rx={10} fill={p.c} />
          <Path d={`M58 ${104 + j / 3} L120 ${56 + j / 2} L182 ${104 + j / 3} Z`} fill={p.a} />
          <Rect x={104 + j / 2} y={128} width={32} height={44} rx={6} fill={p.b} />
          <Rect x={82} y={116} width={18} height={18} rx={4} fill={p.b} opacity={0.75} />
          <Circle cx={178} cy={164} r={16} fill={p.a} opacity={0.55} />
          <Line x1={178} y1={160} x2={178} y2={132} stroke={p.ink} strokeWidth={3} strokeLinecap="round" />
        </G>
      );
    case 'shopping':
      return (
        <G>
          <Path d={`M88 112 Q120 ${62 + j} 152 112`} stroke={p.a} strokeWidth={7} fill="none" strokeLinecap="round" />
          <Path d="M76 110 L164 110 L174 176 Q120 186 66 176 Z" fill={p.a} />
          <Circle cx={103} cy={100} r={14} fill={p.b} />
          <Circle cx={132} cy={96} r={11} fill={p.c} />
          <Rect x={88} y={128} width={64} height={8} rx={4} fill={p.c} opacity={0.8} />
        </G>
      );
    case 'food':
      return (
        <G>
          <Ellipse cx={120} cy={160} rx={64} ry={22} fill={p.a} opacity={0.25} />
          <Path d="M64 122 Q120 190 176 122 Z" fill={p.c} />
          <Ellipse cx={120} cy={122} rx={56} ry={16} fill={p.b} />
          <Circle cx={100} cy={118} r={10} fill={p.c} />
          <Circle cx={128} cy={112} r={12} fill={p.c} opacity={0.85} />
          <Circle cx={146} cy={120} r={8} fill={p.a} />
          <Path d={`M104 88 Q${100 + j} 76 108 66`} stroke={p.ink} strokeWidth={4} fill="none" strokeLinecap="round" opacity={0.5} />
          <Path d="M136 88 Q132 76 140 64" stroke={p.ink} strokeWidth={4} fill="none" strokeLinecap="round" opacity={0.4} />
        </G>
      );
    case 'finance':
      return (
        <G>
          <Rect x={66} y={116} width={108} height={64} rx={14} fill={p.a} />
          <Rect x={84} y={94} width={72} height={36} rx={10} fill={p.b} />
          <Circle cx={152} cy={148} r={9} fill={p.c} />
          <Rect x={74} y={160} width={58} height={8} rx={4} fill={p.c} opacity={0.55} />
          <Rect x={148} y={80} width={10} height={26} rx={4} fill={p.b} />
          <Rect x={162} y={66} width={10} height={40} rx={4} fill={p.a} />
        </G>
      );
    case 'savings': {
      const kind = v % 4;
      if (kind === 0) return (
        <G>
          <Rect x={74} y={112} width={92} height={66} rx={8} fill={p.c} />
          <Path d="M62 116 L120 68 L178 116 Z" fill={p.a} />
          <Rect x={106} y={136} width={28} height={42} rx={5} fill={p.b} />
          <Circle cx={146} cy={138} r={10} fill={p.b} opacity={0.7} />
        </G>
      );
      if (kind === 1) return (
        <G>
          <Path d="M86 76 Q120 100 154 76" stroke={p.ink} strokeWidth={5} fill="none" />
          <Rect x={78} y={86} width={84} height={90} rx={12} fill={p.a} />
          <Rect x={92} y={100} width={56} height={58} rx={8} fill={p.c} opacity={0.85} />
          <Circle cx={112} cy={128} r={12} fill={p.b} />
          <Circle cx={132} cy={148} r={8} fill={p.b} opacity={0.75} />
        </G>
      );
      if (kind === 2) return (
        <G>
          <Circle cx={120} cy={84} r={22} fill={p.b} />
          <Path d="M46 168 Q76 120 112 150 Q146 110 194 168 Z" fill={p.a} />
          <Path d="M60 172 Q120 146 180 172" stroke={p.ink} strokeWidth={4} fill="none" opacity={0.35} />
        </G>
      );
      return (
        <G>
          <Rect x={96} y={70} width={48} height={22} rx={8} fill={p.b} />
          <Path d="M88 94 L152 94 L164 172 Q120 182 76 172 Z" fill={p.c} stroke={p.a} strokeWidth={4} />
          <Circle cx={104} cy={152} r={10} fill={p.b} />
          <Circle cx={126} cy={158} r={9} fill={p.b} opacity={0.85} />
          <Circle cx={142} cy={146} r={8} fill={p.a} opacity={0.7} />
        </G>
      );
    }
    case 'dream':
      return (
        <G>
          <Rect x={58} y={70} width={124} height={92} rx={12} fill={p.c} stroke={p.b} strokeWidth={4} />
          <Rect x={72 + j / 3} y={84} width={36} height={32} rx={6} fill={p.a} opacity={0.8} />
          <Rect x={118} y={92 + j / 3} width={48} height={26} rx={6} fill={p.b} opacity={0.7} />
          <Rect x={82} y={128} width={76} height={10} rx={5} fill={p.ink} opacity={0.22} />
          <Circle cx={164} cy={70} r={8} fill={p.b} />
          <Path d="M104 176 Q120 158 136 176" stroke={p.a} strokeWidth={5} fill="none" strokeLinecap="round" />
        </G>
      );
    case 'travel':
      return (
        <G>
          <Circle cx={158} cy={76} r={18} fill={p.b} opacity={0.8} />
          <Path d="M42 168 Q72 108 104 144 Q136 100 198 168 Z" fill={p.a} />
          <Path d="M64 170 Q120 154 180 170" stroke={p.c} strokeWidth={5} fill="none" opacity={0.7} />
          <Path d="M84 92 Q120 72 158 86" stroke={p.ink} strokeWidth={3} fill="none" strokeDasharray="4 6" opacity={0.45} />
          <Rect x={96} y={126} width={32} height={24} rx={5} fill={p.c} opacity={0.9} />
        </G>
      );
    case 'date':
      return (
        <G>
          <Path d="M82 104 Q96 84 110 104 L110 150 Q96 164 82 150 Z" fill={p.c} />
          <Path d="M132 98 Q146 78 160 98 L160 146 Q146 160 132 146 Z" fill={p.c} opacity={0.9} />
          <Path d="M110 116 Q126 128 132 112" stroke={p.a} strokeWidth={5} fill="none" strokeLinecap="round" />
          <Path d="M92 116 Q72 96 82 84 Q96 78 100 96" fill={p.b} opacity={0.75} />
          <Path d="M150 112 Q164 90 154 78" stroke={p.a} strokeWidth={4} fill="none" opacity={0.6} />
          <Circle cx={96} cy={98} r={4} fill={p.a} opacity={0.6} />
        </G>
      );
    case 'family':
      return (
        <G>
          <Rect x={62} y={118} width={116} height={12} rx={6} fill={p.a} />
          <Rect x={74} y={130} width={10} height={44} rx={4} fill={p.a} opacity={0.8} />
          <Rect x={156} y={130} width={10} height={44} rx={4} fill={p.a} opacity={0.8} />
          <Circle cx={100} cy={96} r={18} fill={p.b} />
          <Circle cx={128} cy={102} r={14} fill={p.c} stroke={p.a} strokeWidth={3} />
          <Rect x={138} y={68} width={24} height={26} rx={5} fill={p.c} stroke={p.b} strokeWidth={3} />
        </G>
      );
    case 'maintenance':
      return (
        <G>
          <Rect x={70} y={104} width={100} height={64} rx={12} fill={p.a} />
          <Rect x={86} y={86} width={68} height={24} rx={8} fill={p.b} />
          <Rect x={72} y={128} width={96} height={6} fill={p.c} opacity={0.4} />
          <Circle cx={118} cy={128} r={8} fill={p.c} />
          <Path d="M160 82 L176 66 M168 58 L184 74" stroke={p.b} strokeWidth={6} strokeLinecap="round" />
        </G>
      );
    case 'room':
      return (
        <G>
          <Rect x={54} y={58} width={54} height={42} rx={6} fill={p.c} stroke={p.a} strokeWidth={3} />
          {[0, 1, 2, 3].map((i) => <Circle key={i} cx={68 + (i % 2) * 24} cy={72 + Math.floor(i / 2) * 14} r={3.5} fill={p.a} opacity={0.6} />)}
          <Rect x={64} y={124} width={112} height={42} rx={8} fill={p.a} />
          <Rect x={76} y={110} width={88} height={14} rx={5} fill={p.c} />
          <Circle cx={170} cy={84} r={16} fill={p.b} opacity={0.85} />
          <Rect x={160} y={152} width={8} height={20} rx={3} fill={p.a} opacity={0.8} />
        </G>
      );
    case 'weekly_review':
      return (
        <G>
          <Rect x={74} y={62} width={92} height={112} rx={10} fill={p.c} />
          <Rect x={88} y={80} width={64} height={7} rx={3} fill={p.a} opacity={0.8} />
          {[0, 1, 2, 3].map((i) => <Circle key={i} cx={92} cy={104 + i * 16} r={4} fill={i < v % 4 ? p.b : p.a} opacity={0.75} />)}
          {[0, 1, 2, 3].map((i) => <Rect key={i} x={102} y={101 + i * 16} width={48 - i * 6} height={5} rx={2} fill={p.ink} opacity={0.18} />)}
          <Circle cx={166} cy={146} r={16} fill={p.b} opacity={0.85} />
        </G>
      );
    case 'calendar':
      return (
        <G>
          <Rect x={70} y={76} width={100} height={92} rx={12} fill={p.c} />
          <Rect x={70} y={76} width={100} height={26} rx={12} fill={p.a} />
          {[0, 1, 2, 3, 4, 5].map((i) => <Rect key={i} x={82 + (i % 3) * 28} y={112 + Math.floor(i / 3) * 22} width={18} height={14} rx={4} fill={i === v % 6 ? p.b : p.a} opacity={i === v % 6 ? 0.95 : 0.28} />)}
          <Circle cx={86} cy={70} r={6} fill={p.b} />
          <Circle cx={154} cy={70} r={6} fill={p.b} />
        </G>
      );
    default:
      return (
        <G>
          <Rect x={70} y={78} width={100} height={82} rx={12} fill={p.c} />
          <Rect x={86} y={98} width={68} height={8} rx={4} fill={p.a} opacity={0.7} />
          <Rect x={86} y={116} width={44} height={7} rx={3} fill={p.b} opacity={0.65} />
          <Circle cx={158} cy={148} r={14} fill={p.b} opacity={0.8} />
        </G>
      );
  }
}

/** A soft, original procedural illustration. Deterministic for a given category + variant. */
export function OurLifeArt({ category, variant = 0, size = 120, width, height, rounded = radius.lg, style, accessibleLabel }: {
  category: LifeArtCategory; variant?: number; size?: number; width?: number | `${number}%`; height?: number | `${number}%`; rounded?: number;
  style?: StyleProp<ViewStyle>; accessibleLabel?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const p = palettes[category];
  const w = width ?? size; const h = height ?? size;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibleLabel ?? `${category.replace('_', ' ')} illustration`}
      style={[{ width: w, height: h, borderRadius: rounded, overflow: 'hidden' }, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 240 240">
        <Defs>
          <LinearGradient id={`bg${uid}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={p.bg[0]} />
            <Stop offset="1" stopColor={p.bg[1]} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={240} height={240} fill={`url(#bg${uid})`} />
        <Circle cx={196 - (variant % 4) * 8} cy={44 + (variant % 3) * 6} r={42} fill={p.b} opacity={0.12} />
        <Circle cx={40 + (variant % 5) * 5} cy={200} r={36} fill={p.a} opacity={0.1} />
        {shapeFor(category, variant, p)}
      </Svg>
    </View>
  );
}
