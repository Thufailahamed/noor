/**
 * Semantic design tokens for NOOR Together. Components read these names only, never raw hex values.
 * Two personal palettes (Ocean, Rose), each with a light and a dark scheme. See docs/THEME_ARCHITECTURE.md.
 */

export type Scheme = 'light' | 'dark';
export type PaletteName = 'ocean' | 'rose';
export type Season = 'default' | 'ramadan' | 'eid';
export type SpouseRole = 'husband' | 'wife';

export interface Colors {
  /** Screen background. */
  background: string;
  /** Cards, sheets, inputs. */
  surface: string;
  /** Secondary surface: grouped lists, tonal buttons, skeletons. */
  surfaceMuted: string;
  /** Raised surface (dialogs, floating bars). */
  surfaceRaised: string;
  text: string;
  textMuted: string;
  /** Tertiary text: placeholders, disabled labels. Never for content that must be read. */
  textSubtle: string;
  textOnPrimary: string;
  /** Brand colour: icons, selected indicators, illustrations, focus rings. */
  primary: string;
  /** Fill for buttons that carry text. Meets 4.5:1 with textOnPrimary. */
  action: string;
  actionPressed: string;
  /** Primary-coloured text on background (links, tertiary buttons). Meets 4.5:1. */
  primaryText: string;
  primarySoft: string;
  secondary: string;
  accent: string;
  accentSoft: string;
  reward: string;
  rewardSoft: string;
  success: string;
  successSoft: string;
  border: string;
  borderStrong: string;
  danger: string;
  dangerSoft: string;
  overlay: string;
  shadow: string;
  /** Spouse identity colours. The same in both palettes so each spouse is recognisable on either phone. */
  husband: string;
  husbandSoft: string;
  wife: string;
  wifeSoft: string;
  /** Background behind the virtual home stage. */
  stage: string;
  warning: string;
  info: string;
  premium: string;
  disabled: string;
  selected: string;
  feature: Record<'memories' | 'deen' | 'future' | 'learn' | 'connect' | 'play' | 'calendar', string>;
}

/** Brand values from the Phase 2.1 brief. */
export const brand = {
  ocean: {
    // Husband — Azure Blue (Phase 6.1 brief): primary #4263EB, background #F7F9FE, soft #E8EEFF, text #18243D
    light: { primary: '#4263EB', pressed: '#304BC4', secondary: '#7796ED', soft: '#E8EEFF', background: '#F7F9FE', surface: '#FFFFFF', surfaceMuted: '#F0F4FF', text: '#18243D', textMuted: '#51607F', border: '#E2E8F4', accent: '#6B84F0' },
    dark: { background: '#0F1526', surface: '#182036', surfaceMuted: '#212C46', primary: '#9DB5FF', text: '#F1F5FF', textMuted: '#A8B7D0', border: '#30415C' },
  },
  rose: {
    // Wife — Blossom Pink (Phase 6.1 brief): primary #D45D8C, background #FFF8FB, soft #FCE8F0, text #392330
    light: { primary: '#D45D8C', pressed: '#B74472', secondary: '#E8A0BB', soft: '#FCE8F0', background: '#FFF8FB', surface: '#FFFFFF', surfaceMuted: '#FFF0F6', text: '#392330', textMuted: '#755064', border: '#F1DCE6', accent: '#E58BB0' },
    dark: { background: '#1F1320', surface: '#2E1E31', surfaceMuted: '#3F293B', primary: '#F4A6C5', text: '#FFF0F6', textMuted: '#D2ACBE', border: '#543747' },
  },
} as const;

const spouse = {
  light: { husband: '#243E78', husbandSoft: '#E3EBF9', wife: '#96365B', wifeSoft: '#F9E6EA' },
  dark: { husband: '#9DB5FF', husbandSoft: '#243556', wife: '#F7A6C7', wifeSoft: '#4A2E40' },
} as const;

const shared = {
  light: { reward: '#8A6420', rewardSoft: '#FBF0DC', success: '#2A6E4C', successSoft: '#DDF2E6', danger: '#B3261E', dangerSoft: '#FCE4E2' },
  dark: { reward: '#E7C27D', rewardSoft: '#3A3020', success: '#7FD3A4', successSoft: '#1F3A2C', danger: '#FFB4AB', dangerSoft: '#4A2524' },
} as const;

const b = brand;
const palettes: Record<PaletteName, Record<Scheme, Omit<Colors, 'feature' | 'selected' | 'disabled' | 'info' | 'warning' | 'premium'>>> = {
  ocean: {
    light: {
      background: b.ocean.light.background, surface: b.ocean.light.surface, surfaceMuted: b.ocean.light.surfaceMuted, surfaceRaised: '#FFFFFF',
      text: b.ocean.light.text, textMuted: '#475874', textSubtle: '#64748B', textOnPrimary: '#FFFFFF',
      primary: b.ocean.light.primary, action: b.ocean.light.primary, actionPressed: b.ocean.light.pressed, primaryText: '#304BC4',
      primarySoft: b.ocean.light.soft, secondary: b.ocean.light.secondary, accent: '#5A7FD0', accentSoft: '#E7EEFD',
      border: b.ocean.light.border, borderStrong: '#BFCDF2', overlay: 'rgba(16,24,39,0.42)', shadow: '#1B2F57',
      stage: '#F8EEDF', ...shared.light, ...spouse.light,
    },
    dark: {
      background: b.ocean.dark.background, surface: b.ocean.dark.surface, surfaceMuted: b.ocean.dark.surfaceMuted, surfaceRaised: '#1E2A40',
      text: b.ocean.dark.text, textMuted: b.ocean.dark.textMuted, textSubtle: '#7D8CA6', textOnPrimary: '#0E1830',
      primary: b.ocean.dark.primary, action: b.ocean.dark.primary, actionPressed: '#B7CBFF', primaryText: '#B5C7FF',
      primarySoft: '#243556', secondary: '#6F8FE0', accent: '#AFC4FF', accentSoft: '#22304A',
      border: b.ocean.dark.border, borderStrong: '#40557A', overlay: 'rgba(3,7,15,0.62)', shadow: '#000000',
      stage: '#28252A', ...shared.dark, ...spouse.dark,
    },
  },
  rose: {
    light: {
      background: b.rose.light.background, surface: b.rose.light.surface, surfaceMuted: b.rose.light.surfaceMuted, surfaceRaised: '#FFFFFF',
      text: b.rose.light.text, textMuted: '#704F60', textSubtle: '#886879', textOnPrimary: '#FFFFFF',
      primary: b.rose.light.primary, action: b.rose.light.pressed, actionPressed: '#9C3A63', primaryText: '#9C3A63',
      primarySoft: b.rose.light.soft, secondary: b.rose.light.secondary, accent: '#C45A86', accentSoft: '#FDE8F0',
      border: b.rose.light.border, borderStrong: '#E5C4D3', overlay: 'rgba(39,16,30,0.42)', shadow: '#5A2440',
      stage: '#F9ECDC', ...shared.light, ...spouse.light,
    },
    dark: {
      background: b.rose.dark.background, surface: b.rose.dark.surface, surfaceMuted: b.rose.dark.surfaceMuted, surfaceRaised: '#382734',
      text: b.rose.dark.text, textMuted: b.rose.dark.textMuted, textSubtle: '#A1808F', textOnPrimary: '#2A1020',
      primary: b.rose.dark.primary, action: b.rose.dark.primary, actionPressed: '#F5B5CD', primaryText: b.rose.dark.primary,
      primarySoft: '#4A2E40', secondary: '#C77A9A', accent: '#F6B9D0', accentSoft: '#3A2533',
      border: b.rose.dark.border, borderStrong: '#6A4659', overlay: 'rgba(10,4,8,0.62)', shadow: '#000000',
      stage: '#302329', ...shared.dark, ...spouse.dark,
    },
  },
};

/** Seasons tint only the reward accent so each spouse's palette keeps its identity. */
const seasons: Record<Season, Record<Scheme, Partial<Colors>>> = {
  default: { light: {}, dark: {} },
  ramadan: { light: { reward: '#6E5A1E', rewardSoft: '#F5EDD3' }, dark: { reward: '#E9D18E', rewardSoft: '#37301B' } },
  eid: { light: { reward: '#2F7A55', rewardSoft: '#DDF2E6' }, dark: { reward: '#8EDDB2', rewardSoft: '#1F3A2C' } },
};

export const themeColors = (scheme: Scheme, season: Season = 'default', palette: PaletteName = 'ocean'): Colors => ({
  ...palettes[palette][scheme],
  disabled: palettes[palette][scheme].surfaceMuted,
  selected: palettes[palette][scheme].primarySoft,
  info: palettes[palette][scheme].primaryText,
  warning: scheme === 'light' ? '#86500D' : '#FFCE88',
  premium: scheme === 'light' ? '#1B2949' : '#F2D79F',
  feature: scheme === 'light'
    ? { memories: '#F9EBDF', deen: '#DFF2E8', future: '#DFF3F4', learn: '#EEEAFB', connect: '#FCE7EA', play: '#EBE7FF', calendar: '#F1F3F7' }
    : { memories: '#39272B', deen: '#163630', future: '#16333C', learn: '#312C48', connect: '#402637', play: '#302948', calendar: '#262939' },
  ...seasons[season][scheme],
});

/** Legacy helper kept for existing imports. Theme preference is never inferred from role/gender (§8). */
export const paletteForRole = (role: SpouseRole | null | undefined): PaletteName => (role === 'wife' ? 'rose' : 'ocean');
/**
 * Resolves the stored preference. 'auto' is the neutral Azure Blue default for everyone;
 * Blossom Pink (or Azure explicit) is only ever applied from the person's own manual choice.
 */
export const resolvePalette = (palette: PaletteName | 'auto' | undefined, _role?: SpouseRole | null | undefined): PaletteName =>
  palette && palette !== 'auto' ? palette : 'ocean';

/** Four-point spacing scale. Numeric keys are the value divided by four. */
export const space = {
  0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64,
  // Named aliases kept for existing call sites.
  xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48,
  /** Horizontal screen margin. */
  gutter: 20,
} as const;

export const radius = { xs: 8, sm: 12, md: 16, lg: 20, xl: 28, pill: 999 } as const;

export const fonts = {
  /** Emotional headings only: welcome, onboarding, reveals, celebrations. */
  display: 'CormorantGaramond_600SemiBold',
  body: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  heavy: 'PlusJakartaSans_800ExtraBold',
  /** Arabic interface text. */
  arabic: 'NotoSansArabic_400Regular',
  arabicBold: 'NotoSansArabic_700Bold',
  /** Verified Quranic text only. */
  quran: 'NotoNaskhArabic_400Regular',
  /** Memories editorial serif (Cormorant Garamond, OFL). */
  editorial: 'CormorantGaramond_600SemiBold',
} as const;

export interface TypeToken { fontSize: number; lineHeight: number; letterSpacing?: number; font: keyof typeof fonts }
/** Type scale. Line heights are fixed so text scaling never clips; see docs/TYPOGRAPHY_GUIDE.md. */
export const type = {
  display: { fontSize: 38, lineHeight: 44, letterSpacing: -0.3, font: 'display' },
  title: { fontSize: 36, lineHeight: 42, letterSpacing: -0.6, font: 'display' },
  editorial: { fontSize: 28, lineHeight: 34, letterSpacing: -0.2, font: 'editorial' },
  headline: { fontSize: 22, lineHeight: 28, letterSpacing: -0.3, font: 'bold' },
  heading: { fontSize: 20, lineHeight: 28, letterSpacing: -0.55, font: 'bold' },
  cardTitle: { fontSize: 17, lineHeight: 24, letterSpacing: -0.1, font: 'semibold' },
  body: { fontSize: 16, lineHeight: 24, font: 'body' },
  small: { fontSize: 14, lineHeight: 20, font: 'body' },
  caption: { fontSize: 12, lineHeight: 16, letterSpacing: 0.1, font: 'medium' },
  label: { fontSize: 12, lineHeight: 16, letterSpacing: 1.25, font: 'bold' },
  button: { fontSize: 16, lineHeight: 20, letterSpacing: 0, font: 'semibold' },
  numeric: { fontSize: 34, lineHeight: 40, letterSpacing: -0.8, font: 'heavy' },
  arabic: { fontSize: 18, lineHeight: 30, font: 'arabic' },
  quran: { fontSize: 26, lineHeight: 48, font: 'quran' },
} as const satisfies Record<string, TypeToken>;
export type TypeVariant = keyof typeof type;

/** Durations in milliseconds; see docs/MOTION_DESIGN_GUIDE.md. */
export const motion = {
  micro: 130, standard: 210, large: 340, celebrate: 900,
  // Aliases kept for existing call sites.
  fast: 140, base: 240, slow: 400,
  spring: { damping: 18, stiffness: 240, mass: 0.8 },
  springGentle: { damping: 22, stiffness: 160, mass: 1 },
} as const;

export const elevation = {
  none: { shadowOpacity: 0, shadowRadius: 0, shadowOffset: { width: 0, height: 0 }, elevation: 0 },
  low: { shadowOpacity: 0.085, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  high: { shadowOpacity: 0.14, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
} as const;

export const minTouch = 44;
/** Content never grows wider than this on tablets. */
export const maxContentWidth = 640;

/** Kept for code that still imports the Phase 1 names (illustration backgrounds). */
export const palette = {
  cream: '#F4EFE6', sage: '#819B84', rose: '#D5A0A0', gold: '#C5A476', forest: '#34453B', warmWhite: '#FFFDF9', charcoal: '#292E2B',
} as const;

export const iconSize = { small: 16, control: 20, tab: 24, feature: 32 } as const;

/** Shared Our Deen palette (Phase 6.1 brief). Personal Azure/Blossom colours remain for individual controls. */
export const deenPalette = {
  deepEmerald: '#25463C', emerald: '#327A62', sage: '#80AC91', champagneGold: '#C5A46D', warmIvory: '#FAF7EF', midnightGreen: '#142C26',
} as const;

/** Ramadan seasonal palette: shared seasonal environments and content only. */
export const ramadanPalette = {
  midnightNavy: '#142039', deepEmerald: '#245447', lanternGold: '#D6B477', warmCream: '#F8EDDA', softLavender: '#B8B4D5',
} as const;

/** Our Memories editorial palette (Phase 7). Shared by scrapbooks, books, capsules and keepsakes. */
export const memoriesPalette = {
  dustyRose: '#B77D79',
  champagne: '#D9B4A0',
  softParchment: '#E9D8C7',
  warmIvory: '#FAF3EA',
  espresso: '#624B43',
  antiqueGold: '#C4A16D',
  midnightNavy: '#26334D',
} as const;

/** Collection palettes. Each scrapbook template collection reads its own paper, ink and accents. */
export const memoriesCollections = {
  wedding_elegance: { name: 'Wedding Elegance', paper: '#FAF4E8', ink: '#4C3B32', accent: '#C4A16D', secondary: '#D9B4A0', foliage: '#8E9E86' },
  our_nikah: { name: 'Our Nikah', paper: '#FBF6EA', ink: '#3B3A30', accent: '#B89B62', secondary: '#D8C7A6', foliage: '#5F7A6B' },
  romantic_botanical: { name: 'Romantic Botanical', paper: '#FBF4F2', ink: '#4E3836', accent: '#B77D79', secondary: '#E7C9C4', foliage: '#7C9480' },
  everyday_moments: { name: 'Everyday Moments', paper: '#FAF8F4', ink: '#34322F', accent: '#C8A98D', secondary: '#E8DFD5', foliage: '#96A38C' },
  travel_journal: { name: 'Travel Journal', paper: '#F7F1E5', ink: '#3B3A39', accent: '#B08968', secondary: '#D9C7AE', foliage: '#6C8B7A' },
  vintage_memories: { name: 'Vintage Memories', paper: '#EFE3CF', ink: '#4D3D33', accent: '#9C6B4F', secondary: '#D4B48C', foliage: '#7C8B68' },
  ramadan_together: { name: 'Ramadan Together', paper: '#F7F0DF', ink: '#1F2B3F', accent: '#C4A16D', secondary: '#D6C29A', foliage: '#2E5D52' },
  eid_celebrations: { name: 'Eid Celebrations', paper: '#FFF5E6', ink: '#3A2C33', accent: '#D45D8C', secondary: '#8AB79C', foliage: '#4E806A' },
  anniversary_luxury: { name: 'Anniversary Luxury', paper: '#F7EFE3', ink: '#332C2A', accent: '#C4A16D', secondary: '#B77D79', foliage: '#7E8C7A' },
  modern_minimalist: { name: 'Modern Minimalist', paper: '#FBFAF7', ink: '#24262B', accent: '#B6A48C', secondary: '#E6E1D9', foliage: '#8E9A8E' },
} as const;

export type MemoriesCollectionKey = keyof typeof memoriesCollections;

/** Editorial display serif used selectively for emotional headings in Our Memories. Cormorant Garamond is OFL-licensed. */
export const editorialFonts = {
  serif: 'CormorantGaramond_600SemiBold',
  handwriting: 'CormorantGaramond_600SemiBold',
} as const;

/** Our Life palette (Phase 8). Shared visual language layered over personal Azure Blue / Blossom Pink themes. */
export const ourLifePalette = {
  deepTeal: '#286B68',
  softTeal: '#70B7B2',
  sageGreen: '#91B6A0',
  warmIvory: '#FAF7EF',
  softMint: '#E5F3ED',
  champagneGold: '#C5A46D',
  deepCharcoal: '#263B40',
} as const;

/** Distinct module identities. Personal colours still drive primary controls, tabs and actions. */
export const ourLifeModulePalettes = {
  calendar: { primary: '#6C7BEA', soft: '#ECEEFF', accent: '#B7A5E8', ink: '#1E2850' },
  task: { primary: '#286B68', soft: '#E5F3ED', accent: '#91B6A0', ink: '#263B40' },
  household: { primary: '#8C6B45', soft: '#FAF0DF', accent: '#91B6A0', ink: '#3A3328' },
  shopping: { primary: '#286B68', soft: '#E5F3ED', accent: '#70B7B2', ink: '#263B40' },
  meal: { primary: '#B86B4B', soft: '#FBEDE4', accent: '#7C9A6D', ink: '#3D2B23' },
  finance: { primary: '#1F6F5C', soft: '#E4F2ED', accent: '#27415F', ink: '#152B2A' },
  savings: { primary: '#8A6A3B', soft: '#F8F1E3', accent: '#286B68', ink: '#33291B' },
  dream: { primary: '#8E6C8A', soft: '#F7EFF5', accent: '#C5A46D', ink: '#34283A' },
  travel: { primary: '#2F6F8F', soft: '#E8F2F7', accent: '#C1795A', ink: '#1F3240' },
  date: { primary: '#B45E68', soft: '#FBECEE', accent: '#E08A73', ink: '#3C2529' },
  document: { primary: '#4E5A68', soft: '#EEF1F4', accent: '#9BA7B4', ink: '#252D36' },
  family: { primary: '#8A6B55', soft: '#F7EFE8', accent: '#D4A373', ink: '#342A22' },
  decision: { primary: '#3D6B8C', soft: '#EAF1F7', accent: '#91B6A0', ink: '#1F2E3D' },
  review: { primary: '#286B68', soft: '#FAF7EF', accent: '#C5A46D', ink: '#263B40' },
  room: { primary: '#286B68', soft: '#FAF7EF', accent: '#C5A46D', ink: '#263B40' },
} as const;

export type OurLifeModuleKey = keyof typeof ourLifeModulePalettes;
