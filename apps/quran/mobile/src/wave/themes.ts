/** Globe themes. Add one here and the gallery, the globe and the contrast test pick it up. */
import type { GlobeTheme, GlobeThemeId } from './types';

export const GLOBE_THEMES: readonly GlobeTheme[] = [
  {
    id: 'natural', name: 'waveThemeNatural', about: 'waveThemeNaturalAbout', entitlement: 'free',
    background: ['#050810', '#070D18', '#0C1422'], atmosphere: { color: '#5AA2E0', strength: 0.55 }, surfaceTint: '#00000000',
    beacon: { prayer: '#F0D7A1', quran: '#36C99B', dua: '#F4EBDD' }, light: { exposure: 1 }, stars: { color: '#DCE6F5', density: 1 }, accent: '#D9B978', accessible: true,
  },
  {
    id: 'night-gold', name: 'waveThemeNightGold', about: 'waveThemeNightGoldAbout', entitlement: 'free',
    background: ['#07070A', '#0E0C0C', '#1A140C'], atmosphere: { color: '#D9A850', strength: 0.5 }, surfaceTint: '#5E3B0A4D',
    beacon: { prayer: '#F0D7A1', quran: '#D9B978', dua: '#F4EBDD' }, light: { exposure: 0.9 }, stars: { color: '#F1DDB4', density: 0.8 }, accent: '#E3C27E', accessible: true,
  },
  {
    id: 'silent-ivory', name: 'waveThemeSilentIvory', about: 'waveThemeSilentIvoryAbout', entitlement: 'free',
    background: ['#0A0C10', '#101318', '#191C22'], atmosphere: { color: '#E6DDCC', strength: 0.36 }, surfaceTint: '#7F86904D',
    beacon: { prayer: '#F4EBDD', quran: '#D6E5DC', dua: '#FFFFFF' }, light: { exposure: 0.88 }, stars: { color: '#FFFFFF', density: 0.35 }, accent: '#E9DDC4', accessible: true,
  },
  {
    id: 'emerald-nebula', name: 'waveThemeEmerald', about: 'waveThemeEmeraldAbout', entitlement: 'premium',
    background: ['#040C0C', '#08201D', '#103A32'], atmosphere: { color: '#36C99B', strength: 0.62 }, surfaceTint: '#0A5A4252',
    beacon: { prayer: '#F0D7A1', quran: '#7BE5C4', dua: '#F4EBDD' }, light: { exposure: 0.95 }, stars: { color: '#C9F2E3', density: 1 }, accent: '#5AD6AD', accessible: true,
  },
  {
    id: 'tahajjud-sky', name: 'waveThemeTahajjud', about: 'waveThemeTahajjudAbout', entitlement: 'premium',
    background: ['#05060F', '#0F1029', '#222448'], atmosphere: { color: '#7774D9', strength: 0.64 }, surfaceTint: '#2B28785C',
    beacon: { prayer: '#C9C8F8', quran: '#7BE5C4', dua: '#F4EBDD' }, light: { exposure: 0.78 }, stars: { color: '#D8D7FF', density: 1 }, accent: '#A3A1F0', accessible: true,
  },
  {
    id: 'fajr-horizon', name: 'waveThemeFajr', about: 'waveThemeFajrAbout', entitlement: 'premium',
    background: ['#0A0F1E', '#262038', '#54382F'], atmosphere: { color: '#F2A765', strength: 0.62 }, surfaceTint: '#8A4A2240',
    beacon: { prayer: '#FFE3B0', quran: '#7BE5C4', dua: '#F4EBDD' }, light: { exposure: 1 }, stars: { color: '#F8E3CF', density: 0.5 }, accent: '#F3C98B', accessible: true,
  },
  {
    id: 'ramadan-crescent', name: 'waveThemeRamadan', about: 'waveThemeRamadanAbout', entitlement: 'premium',
    background: ['#060A16', '#0B1C28', '#14362F'], atmosphere: { color: '#D9B978', strength: 0.5 }, surfaceTint: '#0D3B3A4D',
    beacon: { prayer: '#F0D7A1', quran: '#36C99B', dua: '#F4EBDD' }, light: { exposure: 0.92 }, stars: { color: '#F0E2BF', density: 0.9 }, accent: '#DDBF80', accessible: true,
  },
];

export const themeById = (id: GlobeThemeId | string): GlobeTheme => GLOBE_THEMES.find((t) => t.id === id) ?? GLOBE_THEMES[0]!;

/** A premium theme needs both the flag and the existing subscription. Anything else falls back to Natural Earth. */
export function usableTheme(id: GlobeThemeId, premium: boolean, premiumThemesOn: boolean): GlobeTheme {
  const theme = themeById(id);
  return theme.entitlement === 'free' || (premium && premiumThemesOn) ? theme : GLOBE_THEMES[0]!;
}
