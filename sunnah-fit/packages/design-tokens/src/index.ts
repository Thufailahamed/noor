/**
 * Sunnah Fit semantic design tokens (Phase 2).
 * Shared by the mobile app (runtime theme), admin dashboard and marketing site.
 * Never hardcode colour literals in feature code — consume these tokens.
 */

export const palette = {
  emerald: {
    50: '#ECFDF5',
    100: '#E4F5EB',
    200: '#A7F3D0',
    300: '#6EE7B7',
    400: '#34D399',
    500: '#10B981',
    600: '#007A50',
    700: '#005C3C',
    800: '#004A32',
    900: '#003D31',
    950: '#022C22',
  },
  lime: '#C7F76A',
  limeBright: '#CEFF62',
  ink: '#101512',
  midnight: '#080E0B',
  featureDark: '#073D32',
  white: '#FFFFFF',
  black: '#000000',
} as const;

/** Shared nutrition colours. Protein is always blue, carbs orange, fat lavender. */
export const nutritionColors = {
  calories: '#10B981',
  protein: '#4B94FF',
  carbohydrates: '#FF914D',
  fat: '#AE8BF5',
  water: '#42B8F5',
  fiber: '#82C853',
} as const;

export type NutritionColorKey = keyof typeof nutritionColors;

export const semanticColors = {
  success: '#16A34A',
  warning: '#D97706',
  error: '#DC2626',
  information: '#2563EB',
} as const;

export const ramadanPalette = {
  background: '#041C17',
  surface: '#0B3026',
  surfaceSecondary: '#0F352A',
  surfaceElevated: '#123C30',
  gold: '#DDB569',
  cream: '#FFF3D7',
  highlight: '#D0FA73',
  emerald: '#12B886',
  textPrimary: '#F7F4EA',
  textSecondary: '#B9CEC4',
  textMuted: '#9AB2A7',
  border: '#1C4638',
} as const;

export interface ThemeColors {
  /** Screen background. */
  background: string;
  /** Primary card surface. */
  surface: string;
  /** Slightly raised surface (dark theme only, falls back to surface). */
  surfaceElevated: string;
  /** Secondary/inset surface for chips, inputs and grouped content. */
  surfaceSecondary: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  borderStrong: string;
  primary: string;
  primaryPressed: string;
  primaryDark: string;
  primarySoft: string;
  deepEmerald: string;
  /** Dark emerald feature surface used by signature cards. */
  featureDark: string;
  onPrimary: string;
  accent: string;
  accentBright: string;
  onAccent: string;
  /** Text on dark feature surfaces. */
  onFeature: string;
  onFeatureMuted: string;
  /** Semantic + nutrition aliases resolved per theme. */
  success: string;
  warning: string;
  error: string;
  information: string;
  overlay: string;
  /** Chart grid and non-data ink. */
  chartGrid: string;
  /** Soft shadow colour. */
  shadow: string;
  /** Ramadan / premium gold accent. */
  gold: string;
  softGold: string;
  /** Input placeholder and disabled ink. */
  placeholder: string;
  disabled: string;
}

export const lightTheme: ThemeColors = {
  background: '#F8F9F7',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceSecondary: '#F0F4F1',
  textPrimary: '#101512',
  textSecondary: '#53615A',
  textMuted: '#69766F',
  border: '#E4E9E5',
  borderStrong: '#CBD5CF',
  primary: '#007A50',
  primaryPressed: '#005C3C',
  primaryDark: '#005C3C',
  primarySoft: '#E4F5EB',
  deepEmerald: '#003D31',
  featureDark: '#073D32',
  onPrimary: '#FFFFFF',
  accent: '#C7F76A',
  accentBright: '#CEFF62',
  onAccent: '#0A261C',
  onFeature: '#F5F8F6',
  onFeatureMuted: '#A9C5B8',
  success: '#16A34A',
  warning: '#D97706',
  error: '#DC2626',
  information: '#2563EB',
  overlay: 'rgba(4, 20, 15, 0.56)',
  chartGrid: '#E7ECE8',
  shadow: '#0B1F17',
  gold: '#A87B2A',
  softGold: '#F7E8BF',
  placeholder: '#8B9891',
  disabled: '#B7C2BC',
};

export const darkTheme: ThemeColors = {
  background: '#080E0B',
  surface: '#111A15',
  surfaceElevated: '#19251E',
  surfaceSecondary: '#202F26',
  textPrimary: '#F5F8F6',
  textSecondary: '#A5B6AB',
  textMuted: '#8FA197',
  border: '#27382E',
  borderStrong: '#354A3D',
  primary: '#20C884',
  primaryPressed: '#18A96E',
  primaryDark: '#20C884',
  primarySoft: '#12352A',
  deepEmerald: '#003D31',
  featureDark: '#0C2E24',
  onPrimary: '#041E15',
  accent: '#CAFA70',
  accentBright: '#D6FF7A',
  onAccent: '#102019',
  onFeature: '#F5F8F6',
  onFeatureMuted: '#A9C5B8',
  success: '#4ADE80',
  warning: '#FBBF24',
  error: '#F87171',
  information: '#60A5FA',
  overlay: 'rgba(0, 0, 0, 0.7)',
  chartGrid: '#1F2E26',
  shadow: '#000000',
  gold: '#D4AF67',
  softGold: '#F7E8BF',
  placeholder: '#7F9388',
  disabled: '#4B5D54',
};

export const ramadanTheme: ThemeColors = {
  background: ramadanPalette.background,
  surface: ramadanPalette.surface,
  surfaceElevated: ramadanPalette.surfaceElevated,
  surfaceSecondary: ramadanPalette.surfaceSecondary,
  textPrimary: ramadanPalette.textPrimary,
  textSecondary: ramadanPalette.textSecondary,
  textMuted: ramadanPalette.textMuted,
  border: ramadanPalette.border,
  borderStrong: '#2B5A4A',
  primary: ramadanPalette.emerald,
  primaryPressed: '#0EA172',
  primaryDark: '#22C99A',
  primarySoft: '#123B32',
  deepEmerald: '#062A22',
  featureDark: '#0B3026',
  onPrimary: '#04231C',
  accent: ramadanPalette.highlight,
  accentBright: ramadanPalette.highlight,
  onAccent: '#0A261C',
  onFeature: ramadanPalette.cream,
  onFeatureMuted: ramadanPalette.textSecondary,
  success: '#4ADE80',
  warning: '#FBBF24',
  error: '#F87171',
  information: '#60A5FA',
  overlay: 'rgba(2, 10, 8, 0.72)',
  chartGrid: '#1A332C',
  shadow: '#000000',
  gold: ramadanPalette.gold,
  softGold: ramadanPalette.cream,
  placeholder: '#84A095',
  disabled: '#4C665D',
};

export const themes = {
  light: lightTheme,
  dark: darkTheme,
  ramadan: ramadanTheme,
} as const;

export type ThemeName = keyof typeof themes;

/** 4pt spacing scale. Use `spacing[4]` (16px) etc. */
export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  7: 28,
  8: 32,
  10: 40,
  12: 48,
  14: 56,
  16: 64,
} as const;

export const radii = {
  xs: 4,
  sm: 8,
  md: 12,
  input: 14,
  lg: 16,
  button: 16,
  card: 20,
  feature: 24,
  image: 24,
  sheet: 28,
  xl: 28,
  pill: 999,
} as const;

export const typography = {
  fonts: {
    heading: 'Manrope_700Bold',
    headingSemiBold: 'Manrope_600SemiBold',
    headingMedium: 'Manrope_500Medium',
    headingExtraBold: 'Manrope_800ExtraBold',
    body: 'Inter_400Regular',
    bodyMedium: 'Inter_500Medium',
    bodySemiBold: 'Inter_600SemiBold',
    bodyBold: 'Inter_700Bold',
  },
  scale: {
    displayXl: { fontSize: 48, lineHeight: 54, letterSpacing: -1.8 },
    display: { fontSize: 40, lineHeight: 46, letterSpacing: -1.4 },
    displayCompact: { fontSize: 34, lineHeight: 40, letterSpacing: -1.0 },
    screenTitle: { fontSize: 32, lineHeight: 38, letterSpacing: -1.0 },
    title: { fontSize: 28, lineHeight: 34, letterSpacing: -0.8 },
    section: { fontSize: 21, lineHeight: 27, letterSpacing: -0.4 },
    cardTitle: { fontSize: 17, lineHeight: 23, letterSpacing: -0.2 },
    bodyLarge: { fontSize: 16, lineHeight: 24 },
    body: { fontSize: 15, lineHeight: 22 },
    supporting: { fontSize: 14, lineHeight: 20 },
    caption: { fontSize: 12, lineHeight: 17, letterSpacing: 0.1 },
    label: { fontSize: 13, lineHeight: 18, letterSpacing: 0.1 },
    dataLabel: { fontSize: 13, lineHeight: 18, letterSpacing: 0.1 },
  },
} as const;

export const elevation = {
  none: {
    shadowColor: 'transparent',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
  subtle: {
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  raised: {
    shadowOpacity: 0.14,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  nav: {
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
    elevation: 10,
  },
} as const;

export const motion = {
  /** Microinteractions: press feedback, selection toggles. */
  micro: 120,
  /** Fast transitions: chips, small reveals. */
  fast: 160,
  /** Standard transition: cards, buttons, tabs. */
  base: 220,
  standard: 220,
  /** Card transitions: sheets, expanding surfaces. */
  card: 280,
  /** Screen transitions. */
  screen: 300,
  slow: 360,
  /** Data visualisations: rings, bars, line paths. */
  chart: 550,
  /** Celebration sequences. */
  celebration: 800,
  spring: { damping: 18, stiffness: 220, mass: 0.8 },
  springSnappy: { damping: 20, stiffness: 280, mass: 0.7 },
} as const;

export const breakpoints = {
  xs: 320,
  sm: 360,
  md: 390,
  lg: 430,
  xl: 768,
} as const;

/** Dashboard cards that can be reordered/hidden. Order here is the default. */
export const DASHBOARD_CARDS = [
  'nutrition',
  'quickActions',
  'prayer',
  'workout',
  'hydration',
  'coach',
  'activity',
  'weekly',
] as const;

export type DashboardCardId = (typeof DASHBOARD_CARDS)[number];

export const dashboardCardMeta: Record<DashboardCardId, { title: string; description: string }> = {
  nutrition: { title: 'Nutrition', description: 'Calories, macros and remaining target' },
  quickActions: { title: 'Quick actions', description: 'Scan, log, hydrate and train' },
  prayer: { title: 'Prayer', description: 'Next prayer and daily schedule' },
  workout: { title: "Today's workout", description: 'Recommended session and progress' },
  hydration: { title: 'Hydration', description: 'Water intake and quick add' },
  coach: { title: 'AI coaching', description: 'Personalised guidance preview' },
  activity: { title: 'Daily activity', description: 'Steps, minutes, sleep and energy' },
  weekly: { title: 'Weekly activity', description: 'Seven-day consistency' },
};

export const brand = {
  name: 'Sunnah Fit',
  company: 'SynapX',
  bundleIdentifier: 'com.synapx.sunnahfit',
  scheme: 'sunnahfit',
  tagline: 'Stay consistent. Train. Fuel. Grow.',
} as const;

export type ThemeColorsShape = typeof lightTheme;
