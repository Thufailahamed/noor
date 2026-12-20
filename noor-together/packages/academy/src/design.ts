/** NOOR Academy editorial design tokens (Phase 10.2).
 *  The Academy uses one warm editorial identity layered over the two personal app themes
 *  (Azure Blue / Blossom Pink). Light and dark surfaces are designed together — dark mode is
 *  not an inversion. Text pairings are verified against WCAG AA (4.5:1) by the domain tests. */

export const ACADEMY_PALETTE = {
  deepEmerald: '#25463C',
  forestGreen: '#327A62',
  sage: '#80AC91',
  champagneGold: '#C5A46D',
  warmIvory: '#FAF7EF',
  softSand: '#E8DDCD',
  midnightNavy: '#26334D',
  dustyRose: '#B77D79',
  mutedLavender: '#A6A4C8',
  terracotta: '#C78D73',
} as const;

export const PERSONAL_THEMES = {
  azureBlue: { primary: '#4263EB', secondary: '#7796ED', soft: '#E8EEFF', background: '#F7F9FE', text: '#18243D' },
  blossomPink: { primary: '#D45D8C', secondary: '#E8A0BB', soft: '#FCE8F0', background: '#FFF8FB', text: '#392330' },
} as const;

export const ACADEMY_DESIGN_TOKENS = {
  palette: ACADEMY_PALETTE,
  personalThemes: PERSONAL_THEMES,
  light: {
    background: '#F4EFE4',
    paper: '#FAF7EF',
    paperMuted: '#EFE7D9',
    border: '#E8DDCD',
    borderStrong: '#C9B79C',
    text: '#26334D',
    textMuted: '#4D5A70',
    accentText: '#72551C',
    emerald: '#25463C',
    forest: '#2A6652',
    gold: '#C5A46D',
    selected: '#E6F0E9',
    selectedBorder: '#327A62',
    overlay: 'rgba(24, 30, 42, 0.55)',
  },
  dark: {
    background: '#11171C',
    paper: '#192228',
    paperMuted: '#202C34',
    border: '#30414A',
    borderStrong: '#49606B',
    text: '#F5F1E8',
    textMuted: '#BDC9C4',
    accentText: '#E7CC93',
    emerald: '#8FC8AA',
    forest: '#8FC8AA',
    gold: '#D9BC83',
    selected: '#213B32',
    selectedBorder: '#8FC8AA',
    overlay: 'rgba(4, 8, 10, 0.68)',
  },
  contrastPairs: {
    lightBody: ['#26334D', '#FAF7EF'],
    lightMuted: ['#4D5A70', '#FAF7EF'],
    lightAccent: ['#72551C', '#FAF7EF'],
    lightEmerald: ['#25463C', '#FAF7EF'],
    lightOnEmerald: ['#FAF7EF', '#25463C'],
    darkBody: ['#F5F1E8', '#192228'],
    darkMuted: ['#BDC9C4', '#192228'],
    darkAccent: ['#E7CC93', '#192228'],
    darkEmerald: ['#8FC8AA', '#192228'],
    darkOnEmerald: ['#11171C', '#8FC8AA'],
  } as Record<string, readonly [string, string]>,
  spacing: { xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48, gutter: 20, readingMaxWidth: 680 },
  radii: { control: 12, card: 16, editorial: 22, pill: 999 },
  typography: {
    ui: 'Plus Jakarta Sans',
    editorial: 'Cormorant Garamond',
    arabic: 'Noto Naskh Arabic',
    scale: { caption: 12, small: 14, body: 16, reading: 17, cardTitle: 20, headline: 28, display: 34 },
    readingLineHeight: 1.55,
  },
  motion: {
    instant: 0,
    fast: 120,
    base: 220,
    slow: 360,
    reducedMs: 0,
    easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
  },
  elevation: {
    flat: { shadowOpacity: 0, elevation: 0 },
    card: { shadowOpacity: 0.08, elevation: 2 },
    overlay: { shadowOpacity: 0.18, elevation: 8 },
  },
  categoryAccents: {
    foundations: '#25463C',
    communication: '#327A62',
    conflict: '#8C5E4A',
    'financial-harmony': '#8A6A2A',
    'peaceful-home': '#2A6652',
    'family-life': '#6B5B8E',
    parenting: '#7A5568',
    'emotional-wellbeing': '#4F6C88',
    'shared-routines': '#5E7A55',
    'personal-development': '#425A7A',
    'islamic-marriage-knowledge': '#72551C',
  } as Record<string, string>,
} as const;

export interface AcademyPathTheme {
  label: string;
  motif: string;
  light: { soft: string; softAlt: string; accent: string; secondary: string; ink: string };
  dark: { soft: string; softAlt: string; accent: string; secondary: string; ink: string };
}

/** One considered visual identity per learning path. Decorative surfaces only: body text still
 *  uses the verified semantic text tokens, so every path palette remains readable in both modes. */
export const ACADEMY_PATH_THEMES: Record<string, AcademyPathTheme> = {
  foundations: { label: 'Foundations', motif: 'arch', light: { soft: '#E4EFE9', softAlt: '#D3E5DA', accent: '#25463C', secondary: '#B08C4A', ink: '#182E28' }, dark: { soft: '#18322A', softAlt: '#1F3D34', accent: '#8FC8AA', secondary: '#D9BC83', ink: '#E9F3ED' } },
  preparing: { label: 'Preparing', motif: 'compass', light: { soft: '#F6EBDD', softAlt: '#EBD9BF', accent: '#8A6238', secondary: '#C5A46D', ink: '#332416' }, dark: { soft: '#32261B', softAlt: '#3C2E20', accent: '#E3C08A', secondary: '#D9BC83', ink: '#F6ECDF' } },
  newlywed: { label: 'Newlywed', motif: 'home', light: { soft: '#FBEAED', softAlt: '#F4D8DE', accent: '#A34F63', secondary: '#C9A15B', ink: '#39222A' }, dark: { soft: '#382327', softAlt: '#442B30', accent: '#F0A9B7', secondary: '#D9BC83', ink: '#FBECEF' } },
  communication: { label: 'Communication', motif: 'conversation', light: { soft: '#E2F1EF', softAlt: '#CFE5E2', accent: '#1F6F6A', secondary: '#7FB8B2', ink: '#173130' }, dark: { soft: '#172F2E', softAlt: '#1E3C3A', accent: '#85D0C8', secondary: '#A9C5B4', ink: '#EAF5F3' } },
  'emotional-intelligence': { label: 'Emotional intelligence', motif: 'bloom', light: { soft: '#EAE9FA', softAlt: '#DAD8F3', accent: '#4B4A9B', secondary: '#A6A4C8', ink: '#242442' }, dark: { soft: '#24243F', softAlt: '#2D2D4E', accent: '#B8B5F2', secondary: '#C5C0E0', ink: '#EEEFFB' } },
  conflict: { label: 'Conflict resolution', motif: 'bridge', light: { soft: '#F6E8E0', softAlt: '#ECD2C4', accent: '#8C523C', secondary: '#C78D73', ink: '#37231B' }, dark: { soft: '#39251E', softAlt: '#472E25', accent: '#E6A58C', secondary: '#D6A17F', ink: '#F8EAE3' } },
  appreciation: { label: 'Affection & appreciation', motif: 'bloom', light: { soft: '#FBE8EA', softAlt: '#F4D3D8', accent: '#9B4453', secondary: '#C9A15B', ink: '#3A2028' }, dark: { soft: '#3B2229', softAlt: '#472A32', accent: '#F0A3AE', secondary: '#D9BC83', ink: '#FBEDF0' } },
  rights: { label: 'Rights & responsibilities', motif: 'lantern', light: { soft: '#E7ECF4', softAlt: '#D5DEF0', accent: '#26334D', secondary: '#C5A46D', ink: '#1A2438' }, dark: { soft: '#1B2433', softAlt: '#232F42', accent: '#B5C5E4', secondary: '#D9BC83', ink: '#EEF2FA' } },
  'financial-harmony': { label: 'Financial harmony', motif: 'coins', light: { soft: '#E9F1E7', softAlt: '#D8E6D4', accent: '#336A4C', secondary: '#B08C4A', ink: '#1E3226' }, dark: { soft: '#1E3026', softAlt: '#273D30', accent: '#9DCEAE', secondary: '#D9BC83', ink: '#ECF5EE' } },
  'peaceful-home': { label: 'Peaceful home', motif: 'home', light: { soft: '#E8F1E9', softAlt: '#D8E5D5', accent: '#2A6652', secondary: '#C5A46D', ink: '#1C3128' }, dark: { soft: '#1B2F27', softAlt: '#233B31', accent: '#99CDB0', secondary: '#D9BC83', ink: '#ECF5EF' } },
  'family-inlaws': { label: 'Family & in-laws', motif: 'hearth', light: { soft: '#F1E9F2', softAlt: '#E2D4E6', accent: '#6B4B78', secondary: '#B77D79', ink: '#2F2234' }, dark: { soft: '#2D2232', softAlt: '#382B3E', accent: '#C9A7D5', secondary: '#D8A09B', ink: '#F3ECF6' } },
  'intimacy-wellbeing': { label: 'Intimacy & wellbeing', motif: 'bloom', light: { soft: '#F5E9EF', softAlt: '#EAD8E3', accent: '#7A4E68', secondary: '#B77D79', ink: '#372330' }, dark: { soft: '#33222C', softAlt: '#3E2B36', accent: '#DFAFC8', secondary: '#D8A09B', ink: '#F7EDF3' } },
  'parenthood-prep': { label: 'Parenthood prep', motif: 'sprout', light: { soft: '#E6F1EC', softAlt: '#D5E7DF', accent: '#3F6F63', secondary: '#D4A373', ink: '#1E322D' }, dark: { soft: '#1D302C', softAlt: '#263E38', accent: '#9ED0BF', secondary: '#E1B78D', ink: '#ECF5F1' } },
  'islamic-parenting': { label: 'Islamic parenting', motif: 'sprout', light: { soft: '#EEF0E3', softAlt: '#E0E4CE', accent: '#5B6B36', secondary: '#B77D79', ink: '#2D341E' }, dark: { soft: '#282D1C', softAlt: '#333924', accent: '#BECF8B', secondary: '#D8A09B', ink: '#F1F4E8' } },
  'long-distance': { label: 'Long-distance', motif: 'horizon', light: { soft: '#E4EFF7', softAlt: '#D1E3F0', accent: '#2F6F8F', secondary: '#C1795A', ink: '#1D3240' }, dark: { soft: '#1A2C3A', softAlt: '#233848', accent: '#91CBE8', secondary: '#E0A688', ink: '#EAF4FA' } },
  'difficult-times': { label: 'Difficult times', motif: 'sunrise', light: { soft: '#F3ECE6', softAlt: '#E7D9CF', accent: '#6F5B4E', secondary: '#C78D73', ink: '#332B25' }, dark: { soft: '#2E2722', softAlt: '#392F29', accent: '#D6B6A0', secondary: '#E0A88E', ink: '#F6F0EA' } },
  'faith-together': { label: 'Faith together', motif: 'lantern', light: { soft: '#E7F0E8', softAlt: '#D5E7DB', accent: '#2D5F4A', secondary: '#C5A46D', ink: '#1C3027' }, dark: { soft: '#1A2D25', softAlt: '#22392F', accent: '#97CDB1', secondary: '#D9BC83', ink: '#ECF4EF' } },
  'career-marriage': { label: 'Career & marriage', motif: 'mountain', light: { soft: '#E8EDF2', softAlt: '#D7E1E9', accent: '#3D5A73', secondary: '#6F9A94', ink: '#1E2B37' }, dark: { soft: '#1D2935', softAlt: '#263542', accent: '#9BC0DA', secondary: '#9CC8C0', ink: '#EDF3F7' } },
  lifelong: { label: 'Lifelong marriage', motif: 'sunrise', light: { soft: '#EDF0E7', softAlt: '#DFE5D4', accent: '#4F6040', secondary: '#C5A46D', ink: '#2A3322' }, dark: { soft: '#252C1F', softAlt: '#303824', accent: '#BBCD9C', secondary: '#D9BC83', ink: '#F1F4EA' } },
  safety: { label: 'Safety & support', motif: 'shield', light: { soft: '#E9EFED', softAlt: '#D7E3DF', accent: '#355D55', secondary: '#B77D79', ink: '#1F302C' }, dark: { soft: '#1C2B28', softAlt: '#253733', accent: '#98C9BE', secondary: '#D8A09B', ink: '#ECF5F2' } },
};

export function academyPathTheme(pathKey: string | undefined, scheme: 'light' | 'dark') {
  const entry = ACADEMY_PATH_THEMES[pathKey ?? 'foundations'] ?? ACADEMY_PATH_THEMES.foundations!;
  return { ...entry[scheme], label: entry.label, motif: entry.motif, pathKey: pathKey && ACADEMY_PATH_THEMES[pathKey] ? pathKey : 'foundations' };
}

function channel(hex: string, offset: number): number {
  return parseInt(hex.slice(offset, offset + 2), 16) / 255;
}
function luminance(hex: string): number {
  const channels = [channel(hex, 1), channel(hex, 3), channel(hex, 5)].map((v) =>
    v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}
/** WCAG 2.1 relative contrast ratio between two sRGB hex colours. */
export function academyContrastRatio(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  const light = Math.max(a, b);
  const dark = Math.min(a, b);
  return Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100;
}
