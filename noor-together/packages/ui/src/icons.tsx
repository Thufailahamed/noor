/**
 * Icon system. Ionicons is the one general icon library; NOOR-specific marks (tab bar, logo) are original SVG drawn
 * on a 24 pt grid with a 1.75 stroke, round caps and joins, so they sit optically with Ionicons outline glyphs.
 */
import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { useTheme } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export function Icon({ name, size = 22, color }: { name: IconName | (string & {}); size?: number; color?: string }) {
  const { colors } = useTheme();
  return <Ionicons name={name as IconName} size={size} color={color ?? colors.text} accessibilityElementsHidden importantForAccessibility="no" />;
}

export type BrandIconName = 'home' | 'connect' | 'play' | 'journey' | 'profile';
const stroke = { strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** Tab bar icons. `filled` is the selected variant. */
export function BrandIcon({ name, size = 24, color, filled = false, cutout }: { name: BrandIconName; size?: number; color: string; filled?: boolean; cutout?: string }) {
  const fill = filled ? color : 'none';
  const inner = filled ? (cutout ?? '#fff') : color;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      {name === 'home' ? (
        <G>
          <Path d="M4 10.4 12 4l8 6.4V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z" stroke={color} fill={fill} {...stroke} />
          <Path d="M10 20.5v-3.6a2 2 0 0 1 4 0v3.6" stroke={inner} fill="none" {...stroke} />
        </G>
      ) : name === 'connect' ? (
        <G>
          <Path d="M5.2 4.8h13.6a1.7 1.7 0 0 1 1.7 1.7v9a1.7 1.7 0 0 1-1.7 1.7h-8.4L6 20.4v-3.2h-.8a1.7 1.7 0 0 1-1.7-1.7v-9a1.7 1.7 0 0 1 1.7-1.7z" stroke={color} fill={fill} {...stroke} />
          <Path d="M12 14c-1.9-1.2-3-2.2-3-3.4a1.5 1.5 0 0 1 3-.5 1.5 1.5 0 0 1 3 .5c0 1.2-1.1 2.2-3 3.4z" stroke={inner} fill={filled ? inner : 'none'} strokeWidth={1.5} strokeLinejoin="round" />
        </G>
      ) : name === 'play' ? (
        <G>
          <Path d="M11 3.8 12.9 9l5.2 1.9-5.2 1.9L11 18l-1.9-5.2L3.9 10.9 9.1 9z" stroke={color} fill={fill} {...stroke} />
          <Path d="M18 15.2l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" stroke={color} fill={color} strokeWidth={1.2} strokeLinejoin="round" />
        </G>
      ) : name === 'journey' ? (
        <G>
          <Path d="M5.5 20.5V10.8a6.5 6.5 0 0 1 13 0v9.7z" stroke={color} fill={fill} {...stroke} />
          <Path d="M13.6 9.4a2.6 2.6 0 1 1-2.9-2.6 2.1 2.1 0 0 0 2.9 2.6z" stroke={inner} fill={filled ? inner : 'none'} strokeWidth={1.4} strokeLinejoin="round" />
          <Path d="M3.5 20.5h17" stroke={color} {...stroke} />
        </G>
      ) : (
        <G>
          <Circle cx={12} cy={8.2} r={3.7} stroke={color} fill={fill} {...stroke} />
          <Path d="M4.8 20.2a7.2 7.2 0 0 1 14.4 0" stroke={color} fill={fill} {...stroke} />
        </G>
      )}
    </Svg>
  );
}

/**
 * The NOOR Together mark: an arched doorway (the shared home, and the mihrab), two overlapping circles (two people,
 * one home) and a point of light above them (noor).
 */
export function LogoMark({ size = 64, color, second, light }: { size?: number; color?: string; second?: string; light?: string }) {
  const { colors } = useTheme();
  const a = color ?? colors.primary;
  const b = second ?? colors.secondary;
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityElementsHidden importantForAccessibility="no">
      <Path d="M14 55V30a18 18 0 0 1 36 0v25" stroke={a} strokeWidth={3.4} fill="none" strokeLinecap="round" />
      <Path d="M9 55h46" stroke={a} strokeWidth={3.4} strokeLinecap="round" />
      <Circle cx={27.5} cy={40} r={8.5} stroke={a} strokeWidth={3} fill="none" />
      <Circle cx={36.5} cy={40} r={8.5} stroke={b} strokeWidth={3} fill="none" />
      <Path d="M32 17.5l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z" fill={light ?? colors.reward} />
    </Svg>
  );
}
