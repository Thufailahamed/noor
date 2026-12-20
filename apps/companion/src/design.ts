/** NOOR Companion tokens: the shared ones with a warmer, softer palette. */
import { dark as baseDark, light as baseLight, type Palette } from '@noor/design-system';

export { fonts, night, radius, sepia, spacing, type, type Palette } from '@noor/design-system';

export const brand = {
  forest: '#315D49',
  sage: '#8FAE91',
  cream: '#F8F5EB',
  gold: '#D9B76F',
  sand: '#E9D9BF',
  darkForest: '#203B31',
  muted: '#718078',
} as const;

export const light: Palette = {
  ...baseLight,
  background: brand.cream,
  surfaceElevated: '#FFFDF7',
  surfaceMuted: '#EEEBDD',
  primary: brand.forest,
  accent: '#A8864A',
  accentSoft: brand.sand,
  text: brand.darkForest,
  // The brand muted colour, darkened to pass WCAG AA for body text on cream.
  textSecondary: '#5C6A63',
  border: '#E6E1CF',
  heroFrom: brand.darkForest,
  heroTo: brand.forest,
  onHero: brand.cream,
  onHeroSecondary: '#D5E0D3',
};

export const dark: Palette = {
  ...baseDark,
  background: '#0F1A15',
  surface: '#17261F',
  surfaceElevated: '#1D2F26',
  surfaceMuted: '#22362C',
  primary: brand.gold,
  accent: brand.gold,
  accentSoft: brand.sand,
  text: '#F1EEDF',
  textSecondary: '#A9B5A9',
  border: '#2A3F34',
  heroFrom: brand.darkForest,
  heroTo: brand.forest,
};
