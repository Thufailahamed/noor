/** Widget theme collections. Each resolves to a light and a dark palette; contrast is tested. */
import type { WidgetTheme } from './contracts';

type Palette = Omit<WidgetTheme, 'key' | 'dark'>;
const t = (key: string, light: Palette, dark: Palette, extra: { name: string; premium: boolean; seasonal?: boolean }) => ({ key, ...light, dark, ...extra });

export const WIDGET_THEMES = [
  t('azure-blue', { primary: '#4263EB', soft: '#E8EEFF', background: '#F7F9FE', text: '#18243D', muted: '#56627A' },
    { primary: '#8EA4FF', soft: '#1E2A4A', background: '#0F1626', text: '#EEF2FF', muted: '#A8B3CC' }, { name: 'Azure Blue', premium: false }),
  t('blossom-pink', { primary: '#D45D8C', soft: '#FCE8F0', background: '#FFF8FB', text: '#392330', muted: '#6E5562' },
    { primary: '#F29BBE', soft: '#3A2230', background: '#1C1117', text: '#FBEFF4', muted: '#C7AAB8' }, { name: 'Blossom Pink', premium: false }),
  t('warm-ivory', { primary: '#9A6B2F', soft: '#F4EAD8', background: '#FBF7EF', text: '#2E2418', muted: '#675A48' },
    { primary: '#E2B877', soft: '#33291C', background: '#191510', text: '#F6EEE1', muted: '#BFB09A' }, { name: 'Warm Ivory', premium: false }),
  t('cozy-cottage', { primary: '#A2543A', soft: '#F3E2D7', background: '#FAF3EC', text: '#33211A', muted: '#6B5249' },
    { primary: '#E89B7F', soft: '#3A251D', background: '#1B1310', text: '#F7EBE4', muted: '#C4A99E' }, { name: 'Cozy Cottage', premium: true }),
  t('midnight-love', { primary: '#7B4DD8', soft: '#EDE6FB', background: '#F8F5FD', text: '#221A36', muted: '#5D5472' },
    { primary: '#B79CFF', soft: '#2A2045', background: '#120E20', text: '#F1ECFF', muted: '#ADA3C8' }, { name: 'Midnight Love', premium: true }),
  t('emerald-deen', { primary: '#1F7A5A', soft: '#DFF1E9', background: '#F4FAF7', text: '#123326', muted: '#4A6659' },
    { primary: '#6FD3A9', soft: '#173528', background: '#0B1A14', text: '#E6F6EE', muted: '#9DBDAE' }, { name: 'Emerald Deen', premium: false }),
  t('ramadan-nights', { primary: '#A8781E', soft: '#F5EBD3', background: '#FBF7EC', text: '#2A2214', muted: '#655A44' },
    { primary: '#F0C463', soft: '#2B2414', background: '#0E1222', text: '#FAF1DC', muted: '#C2B590' }, { name: 'Ramadan Nights', premium: false, seasonal: true }),
  t('minimal-mono', { primary: '#222222', soft: '#EDEDED', background: '#FAFAFA', text: '#111111', muted: '#5C5C5C' },
    { primary: '#F2F2F2', soft: '#2A2A2A', background: '#121212', text: '#F5F5F5', muted: '#ABABAB' }, { name: 'Minimal Monochrome', premium: false }),
  t('soft-lavender', { primary: '#7656B8', soft: '#EEE8F8', background: '#FAF8FD', text: '#271F38', muted: '#605773' },
    { primary: '#C2A9F2', soft: '#2B2340', background: '#15111F', text: '#F3EEFC', muted: '#B2A8C6' }, { name: 'Soft Lavender', premium: true }),
  t('ocean-together', { primary: '#13738F', soft: '#DDF0F5', background: '#F4FAFC', text: '#10303A', muted: '#486670' },
    { primary: '#66C9E3', soft: '#15333D', background: '#0A181D', text: '#E4F5FA', muted: '#9BBCC6' }, { name: 'Ocean Together', premium: true }),
  t('botanical-garden', { primary: '#4F7A2E', soft: '#E7F0DC', background: '#F7FAF2', text: '#1F2E14', muted: '#55654A' },
    { primary: '#A6D67F', soft: '#22311A', background: '#10170B', text: '#EEF6E6', muted: '#AABD9C' }, { name: 'Botanical Garden', premium: true }),
  t('golden-anniversary', { primary: '#8C6A12', soft: '#F6EDCF', background: '#FCF9EF', text: '#2C2410', muted: '#675C3E' },
    { primary: '#E9C760', soft: '#2E2711', background: '#16130A', text: '#FAF3DD', muted: '#C5B88E' }, { name: 'Golden Anniversary', premium: true }),
  t('rose-garden', { primary: '#B13C55', soft: '#F8E1E6', background: '#FDF6F7', text: '#36161D', muted: '#6E4C53' },
    { primary: '#F08CA2', soft: '#3A1B22', background: '#1B0D11', text: '#FCEBEF', muted: '#C9A3AC' }, { name: 'Rose Garden', premium: true }),
  t('modern-luxury', { primary: '#1D1D1F', soft: '#EFE9E1', background: '#FAF8F5', text: '#1A1814', muted: '#5F5A52' },
    { primary: '#D8BE8C', soft: '#262320', background: '#0D0C0B', text: '#F4EFE6', muted: '#B0A898' }, { name: 'Modern Luxury', premium: true }),
] as const;

export type WidgetThemeKey = (typeof WIDGET_THEMES)[number]['key'];
export const DEFAULT_THEME: WidgetThemeKey = 'azure-blue';

export const SEASONAL_COLLECTIONS = [
  { key: 'ramadan-nights', name: 'Ramadan Nights', theme: 'ramadan-nights' },
  { key: 'eid-together', name: 'Eid Together', theme: 'golden-anniversary' },
  { key: 'anniversary', name: 'Anniversary Celebration', theme: 'rose-garden' },
  { key: 'spring-garden', name: 'Spring Garden', theme: 'botanical-garden' },
  { key: 'rainy-days', name: 'Cozy Rainy Days', theme: 'cozy-cottage' },
  { key: 'golden-autumn', name: 'Golden Autumn', theme: 'warm-ivory' },
  { key: 'winter', name: 'Winter Together', theme: 'ocean-together' },
  { key: 'ocean-holiday', name: 'Ocean Holiday', theme: 'ocean-together' },
  { key: 'new-year', name: 'Minimal New Year', theme: 'minimal-mono' },
  { key: 'newlywed', name: 'Newlywed Collection', theme: 'blossom-pink' },
] as const;

export function resolveTheme(key: string, accent?: string | null): WidgetTheme {
  const found = WIDGET_THEMES.find((x) => x.key === key) ?? WIDGET_THEMES[0];
  const { name: _n, premium: _p, ...rest } = found as (typeof WIDGET_THEMES)[number] & { seasonal?: boolean };
  const { seasonal: _s, ...palette } = rest as typeof rest & { seasonal?: boolean };
  return accent ? { ...palette, primary: accent, dark: { ...palette.dark } } : { ...palette, dark: { ...palette.dark } };
}

/** Falls back to a free theme when the couple has no premium widget entitlement. Data is never gated. */
export function entitledTheme(key: string, entitlements: readonly string[]): string {
  const found = WIDGET_THEMES.find((x) => x.key === key);
  if (!found) return DEFAULT_THEME;
  if (found.premium && !entitlements.includes('widgets.premium')) return DEFAULT_THEME;
  return found.key;
}

/* WCAG 2.x contrast. */
function channel(v: number) {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}
export function luminance(hex: string) {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}
