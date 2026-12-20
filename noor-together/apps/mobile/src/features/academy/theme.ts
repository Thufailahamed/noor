/** Theme-aware Academy colours. Academy editorial surfaces use designed light and dark tokens
 *  layered inside the user's chosen Azure Blue / Blossom Pink personal theme. */
import { useMemo } from 'react';
import { useTheme } from '@noor-together/ui';
import { ACADEMY_DESIGN_TOKENS, academyPathTheme } from '@noor-together/academy';

export const ACADEMY_COLORS = {
  deepEmerald: '#25463C', forestGreen: '#327A62', sage: '#80AC91', champagneGold: '#C5A46D',
  warmIvory: '#FAF7EF', softSand: '#E8DDCD', midnightNavy: '#26334D', mutedLavender: '#A6A4C8',
};

export function useAcademyTheme() {
  const theme = useTheme();
  const dark = theme.scheme === 'dark';
  const surface = dark ? ACADEMY_DESIGN_TOKENS.dark : ACADEMY_DESIGN_TOKENS.light;
  return useMemo(() => ({
    ...theme,
    dark,
    paper: surface,
    accentGold: surface.accentText,
    accentGreen: surface.forest,
    accentEmerald: surface.emerald,
    border: surface.border,
    borderStrong: surface.borderStrong,
    textMuted: surface.textMuted,
    selected: surface.selected,
    selectedBorder: surface.selectedBorder,
    overlay: surface.overlay,
    label: {
      color: surface.accentText,
      fontWeight: '700' as const,
      letterSpacing: 0.8,
      fontSize: 11,
      textTransform: 'uppercase' as const,
    },
    coverTones: dark
      ? ['#192B26', '#233A34', '#2D4A3E']
      : ['#FAF7EF', '#E6EFE9', '#F2E6CF'],
    pathTheme: (pathKey?: string) => academyPathTheme(pathKey, dark ? 'dark' : 'light'),
    themeHero: dark ? theme.colors.primarySoft : theme.colors.primarySoft,
    themeInk: theme.colors.primaryText,
    themePrimary: theme.colors.primary,
  }), [theme, dark, surface]);
}

export function useReducedMotion(): boolean {
  const theme = useTheme();
  return theme.reduceMotion;
}
