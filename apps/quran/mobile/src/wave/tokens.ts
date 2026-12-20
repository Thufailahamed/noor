/** NOOR Wave design tokens. Spacing, radii and font families come from @noor/design-system. */
import { fonts, type Palette } from '@noor/design-system';
import type { WaveIdentity } from './types';

export const wave = {
  space: '#050810',
  navy: '#0C1422',
  surface: '#111C2B',
  raised: '#18263A',
  gold: '#D9B978',
  goldLight: '#F0D7A1',
  emerald: '#36C99B',
  emeraldDeep: '#174B40',
  indigo: '#7774D9',
  indigoDeep: '#222448',
  ivory: '#F4EBDD',
  text: '#F5F4F0',
  secondary: '#A4AFBE',
  // The brief's #697788 is 3.6:1 on surfaces. Lightened until small text passes WCAG AA on every Wave surface.
  muted: '#8794A6',
  border: '#FFFFFF12',
  borderStrong: '#FFFFFF26',
  /** Outline of controls, which need 3:1 against their background. */
  control: '#66758A',
  ink: '#1A1307',
  danger: '#F0A08C',
} as const;

/** The shared components (T, Card, Sheet) read this inside Wave, so they need no Wave versions. */
export const wavePalette: Palette = {
  background: wave.space,
  surface: wave.navy,
  surfaceElevated: wave.surface,
  surfaceMuted: wave.surface,
  primary: wave.gold,
  onPrimary: wave.ink,
  accent: wave.gold,
  accentSoft: wave.goldLight,
  text: wave.text,
  textSecondary: wave.secondary,
  border: '#FFFFFF1A',
  heroFrom: wave.navy,
  heroTo: wave.indigoDeep,
  onHero: wave.text,
  onHeroSecondary: wave.secondary,
  shadow: 'rgba(0, 0, 0, 0.4)',
};

const SERIF = 'CormorantGaramond_700Bold';

/** Text styles. The serif is Latin only, so Arabic titles use the interface face (see WText). */
export const waveType = {
  cinematic: { fontFamily: SERIF, fontSize: 38, lineHeight: 42, letterSpacing: -0.6 },
  title: { fontFamily: SERIF, fontSize: 31, lineHeight: 35, letterSpacing: -0.4 },
  section: { fontFamily: SERIF, fontSize: 23, lineHeight: 28, letterSpacing: -0.2 },
  card: { fontFamily: fonts.bold, fontSize: 16.5, lineHeight: 22 },
  counter: { fontFamily: fonts.medium, fontSize: 58, lineHeight: 66, letterSpacing: -1.5, fontVariant: ['tabular-nums' as const] },
  body: { fontFamily: fonts.medium, fontSize: 15.5, lineHeight: 24 },
  support: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  meta: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 17 },
  button: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 21 },
} as const;

export type WaveTextStyle = keyof typeof waveType;
export const SERIF_STYLES: readonly WaveTextStyle[] = ['cinematic', 'title', 'section'];

export interface Identity {
  /** Icon, label and ring colour. At least 4.5:1 on Wave surfaces. */
  accent: string;
  /** Sky of the detail header and the session, top to bottom. */
  sky: readonly [string, string, string];
  /** Light at the horizon, as a colour without alpha. */
  glow: string;
}

export const IDENTITY: Readonly<Record<WaveIdentity, Identity>> = {
  fajr: { accent: '#F3C98B', sky: ['#0B1226', '#3A2A3C', '#8A5A3C'], glow: '#F5C07A' },
  salah: { accent: '#E3C88F', sky: ['#0A101C', '#1A2233', '#3B3325'], glow: '#D9B978' },
  quran: { accent: '#5AD6AD', sky: ['#060D14', '#0C2A2A', '#174B40'], glow: '#36C99B' },
  kahf: { accent: '#A9DCC2', sky: ['#07110F', '#15382F', '#5B6A52'], glow: '#F4EBDD' },
  tahajjud: { accent: '#A3A1F0', sky: ['#05070F', '#12142E', '#222448'], glow: '#7774D9' },
  morning: { accent: '#F0CE98', sky: ['#101827', '#3B3636', '#9A7B55'], glow: '#F4DFB8' },
  evening: { accent: '#C3AEDD', sky: ['#0A0C18', '#2A2340', '#5A4663'], glow: '#E7D9E8' },
  dhikr: { accent: '#E9DDC4', sky: ['#0A0F18', '#232A33', '#4B4433'], glow: '#F4EBDD' },
  ramadan: { accent: '#DDBF80', sky: ['#060C18', '#0F2B2C', '#24483A'], glow: '#D9B978' },
  sanctuary: { accent: '#B9C6D6', sky: ['#04060B', '#080E18', '#101A28'], glow: '#8FA3BA' },
};

export const sky = (id: WaveIdentity) => {
  const { sky: s, glow } = IDENTITY[id];
  return `radial-gradient(ellipse at 50% 100%, ${glow}3D 0%, ${glow}00 62%), linear-gradient(180deg, ${s[0]} 0%, ${s[1]} 62%, ${s[2]} 100%)`;
};

export const goldFill = 'linear-gradient(115deg, #F0D7A1 0%, #D9B978 100%)';

export const MIN_TOUCH = 44;
