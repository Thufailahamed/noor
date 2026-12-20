/** Platform independent design tokens. */
export interface Palette {
  background: string;
  surface: string;
  surfaceElevated: string;
  /** Quiet tinted fill for chips, inputs and pressed rows. */
  surfaceMuted: string;
  primary: string;
  onPrimary: string;
  accent: string;
  /** Pale gold for text and ornaments on the emerald hero surfaces. */
  accentSoft: string;
  text: string;
  textSecondary: string;
  border: string;
  /** Emerald hero gradient, top-left to bottom-right. */
  heroFrom: string;
  heroTo: string;
  onHero: string;
  onHeroSecondary: string;
  shadow: string;
}

export const light: Palette = {
  background: '#F9F4EC',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFDF8',
  surfaceMuted: '#F2EADB',
  primary: '#0E4A3A',
  onPrimary: '#FFFFFF',
  accent: '#B88A45',
  accentSoft: '#E5D0AC',
  text: '#14201A',
  // Warm grey, darkened to pass WCAG AA for body text on cream.
  textSecondary: '#675F52',
  border: '#ECE3D2',
  heroFrom: '#0A3127',
  heroTo: '#145C46',
  onHero: '#F9F4EC',
  onHeroSecondary: '#C9D6CF',
  shadow: 'rgba(30, 40, 20, 0.10)',
};

export const dark: Palette = {
  background: '#070B09',
  surface: '#0F1713',
  surfaceElevated: '#15201A',
  surfaceMuted: '#1A2620',
  primary: '#D2AE6E',
  onPrimary: '#1A1307',
  accent: '#D2AE6E',
  accentSoft: '#E5D0AC',
  text: '#F3EDE1',
  textSecondary: '#A8A293',
  border: '#1E2A24',
  heroFrom: '#0C2E24',
  heroTo: '#0F4434',
  onHero: '#F9F4EC',
  onHeroSecondary: '#B9C8C0',
  shadow: 'rgba(0, 0, 0, 0.45)',
};

/** Warm paper for long reading sessions in the Quran reader. */
export const sepia: Palette = {
  background: '#F3E7CF',
  surface: '#FBF3E1',
  surfaceElevated: '#FFF8EA',
  surfaceMuted: '#EADBBE',
  primary: '#5B3D16',
  onPrimary: '#FFFFFF',
  accent: '#9A6B2C',
  accentSoft: '#E5D0AC',
  text: '#2E2010',
  textSecondary: '#6A5333',
  border: '#E2D0AE',
  heroFrom: '#3D2A12',
  heroTo: '#6B4A1E',
  onHero: '#FBF3E1',
  onHeroSecondary: '#E3D3B6',
  shadow: 'rgba(70, 45, 10, 0.12)',
};

/** True black for OLED screens and reading in the dark. */
export const night: Palette = {
  background: '#000000',
  surface: '#0A0A0A',
  surfaceElevated: '#121212',
  surfaceMuted: '#161616',
  primary: '#C9A469',
  onPrimary: '#1A1307',
  accent: '#C9A469',
  accentSoft: '#D9C29A',
  text: '#E6DFD2',
  textSecondary: '#9C968A',
  border: '#1C1C1C',
  heroFrom: '#0A1F18',
  heroTo: '#0D2E23',
  onHero: '#F0E9DC',
  onHeroSecondary: '#AEBBB4',
  shadow: 'rgba(0, 0, 0, 0.6)',
};

/** Deep teal with a bright green accent, for the Home screen and the tab bar. */
export const teal: Palette = {
  background: '#003232',
  surface: '#0D3C3C',
  surfaceElevated: '#134444',
  surfaceMuted: '#194646',
  primary: '#00A360',
  onPrimary: '#FFFFFF',
  accent: '#00A360',
  accentSoft: '#E5D0AC',
  text: '#FFFFFF',
  textSecondary: '#A3BABA',
  border: '#1C4D4D',
  heroFrom: '#0D3C3C',
  heroTo: '#0F4A48',
  onHero: '#FFFFFF',
  onHeroSecondary: '#B5C9C9',
  shadow: 'rgba(0, 0, 0, 0.28)',
};

/** Font family names, as registered with the platform font loader. */
export const fonts = {
  // Bold rounded headings; the serif italic stays for quoted translations and reflections.
  display: 'Nunito_800ExtraBold',
  displayBold: 'Nunito_900Black',
  displayItalic: 'CormorantGaramond_500Medium_Italic',
  regular: 'Nunito_400Regular',
  medium: 'Nunito_500Medium',
  semibold: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  extrabold: 'Nunito_800ExtraBold',
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { sm: 10, md: 16, lg: 24, xl: 32, pill: 999 } as const;
export const type = {
  eyebrow: { fontSize: 11, lineHeight: 16, letterSpacing: 1.6, fontFamily: fonts.bold },
  caption: { fontSize: 13, lineHeight: 18, fontFamily: fonts.semibold },
  body: { fontSize: 15, lineHeight: 23, fontFamily: fonts.semibold },
  label: { fontSize: 15, lineHeight: 20, fontFamily: fonts.extrabold },
  title: { fontSize: 18, lineHeight: 24, fontFamily: fonts.bold },
  headline: { fontSize: 23, lineHeight: 29, letterSpacing: -0.3, fontFamily: fonts.display },
  display: { fontSize: 31, lineHeight: 37, letterSpacing: -0.6, fontFamily: fonts.displayBold },
  // Quran marks stack high above and below the line, so the line is tall.
  arabic: { fontSize: 30, lineHeight: 68 },
} as const;
