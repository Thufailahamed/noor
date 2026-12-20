import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';

export interface BrandMarkProps {
  size?: number;
  /**
   * `default` = standalone theme-aware glyph, `light` = light glyph for dark surfaces,
   * `dark` = deep glyph for light surfaces, `tile` = rounded emerald tile (splash/store),
   * `mono` = single-colour glyph.
   */
  variant?: 'default' | 'light' | 'dark' | 'tile' | 'mono';
  monoColor?: string;
  accessibilityLabel?: string;
}

/**
 * Original Sunnah Fit symbol: a balanced geometric diamond framing an upward
 * athletic peak — strength, consistency and a subtle nod to Islamic geometry.
 */
export function BrandMark({ size = 48, variant = 'default', monoColor, accessibilityLabel }: BrandMarkProps) {
  const { colors, isDark, isRamadan } = useTheme();

  let diamond = colors.primary;
  let peak = isDark ? colors.accent : colors.deepEmerald;
  let dot = colors.accent;
  let tileFill: string | null = null;

  if (variant === 'light') {
    diamond = '#F5F8F6';
    peak = '#C7F76A';
    dot = '#34D399';
  } else if (variant === 'dark') {
    diamond = '#007A50';
    peak = '#073D32';
    dot = '#C7F76A';
  } else if (variant === 'tile') {
    tileFill = '#073D32';
    diamond = '#F5F8F6';
    peak = '#C7F76A';
    dot = '#34D399';
  } else if (variant === 'mono') {
    diamond = monoColor ?? colors.textPrimary;
    peak = monoColor ?? colors.textPrimary;
    dot = monoColor ?? colors.textPrimary;
  } else if (isRamadan) {
    diamond = colors.accent;
    peak = colors.softGold;
    dot = colors.gold;
  } else if (isDark) {
    diamond = colors.primary;
    peak = colors.accent;
    dot = colors.accent;
  }

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? 'Sunnah Fit logo'}
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size} viewBox="0 0 1024 1024">
        {tileFill ? <Rect width="1024" height="1024" rx="240" fill={tileFill} /> : null}
        <Path
          d="M512 118 L906 512 L512 906 L118 512 Z"
          fill="none"
          stroke={diamond}
          strokeWidth={86}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M342 648 L512 380 L682 648"
          fill="none"
          stroke={peak}
          strokeWidth={88}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Circle cx="512" cy="318" r="46" fill={dot} />
      </Svg>
    </View>
  );
}

export function BrandWordmark({
  size = 30,
  tone = 'dark',
  showCompany = false,
}: {
  size?: number;
  tone?: 'light' | 'dark';
  showCompany?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.3 }}>
      <BrandMark size={size} variant={tone === 'light' ? 'light' : 'default'} />
      <View>
        <AppText
          weight="extrabold"
          color={tone === 'light' ? '#F5F8F6' : colors.textPrimary}
          style={{ fontSize: size * 0.66, lineHeight: size * 0.78, letterSpacing: -0.7 }}
        >
          Sunnah Fit
        </AppText>
        {showCompany ? (
          <AppText
            variant="caption"
            color={tone === 'light' ? '#A9C5B8' : colors.textMuted}
            weight="semibold"
            style={{ letterSpacing: 1.4, fontSize: Math.max(9, size * 0.24), lineHeight: Math.max(12, size * 0.3) }}
          >
            BY SYNAPX
          </AppText>
        ) : null}
      </View>
    </View>
  );
}
