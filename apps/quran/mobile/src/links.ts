/**
 * Canonical shareable links for NOOR content.
 *
 * HTTPS links resolve on the web landing page (apps/quran/site), which opens the app via Universal Links / App
 * Links when installed and falls back to the App Store or Google Play Store when not installed.
 */
import { isValidAyah } from '@noor/quran-content';

const DEFAULT_SITE_URL = 'https://alnoor.dev';
const DEFAULT_IOS_STORE_URL = 'https://apps.apple.com/app/noor-quran/id0000000000';
const DEFAULT_ANDROID_PACKAGE = 'app.noor.muslim';
const DEFAULT_ANDROID_STORE_URL = `https://play.google.com/store/apps/details?id=${DEFAULT_ANDROID_PACKAGE}`;

function cleanBase(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim().replace(/\/+$/, '');
  return trimmed && /^https:\/\//.test(trimmed) ? trimmed : fallback;
}

export const SITE_URL = cleanBase(process.env.EXPO_PUBLIC_SITE_URL, DEFAULT_SITE_URL);
export const IOS_STORE_URL = cleanBase(process.env.EXPO_PUBLIC_IOS_STORE_URL, DEFAULT_IOS_STORE_URL);
export const ANDROID_STORE_URL = cleanBase(process.env.EXPO_PUBLIC_ANDROID_STORE_URL, DEFAULT_ANDROID_STORE_URL);

/** Canonical HTTPS link for an ayah (clickable in messaging apps, opens app or store). */
export function ayahShareUrl(surah: number, ayah: number, baseUrl = SITE_URL): string {
  const s = isValidAyah(surah, ayah) ? surah : 1;
  const a = isValidAyah(surah, ayah) ? ayah : 1;
  return `${baseUrl.replace(/\/+$/, '')}/ayah/${s}/${a}`;
}

/** Custom-scheme deep link for opening a specific ayah inside NOOR. */
export function ayahAppUrl(surah: number, ayah: number): string {
  const s = isValidAyah(surah, ayah) ? surah : 1;
  const a = isValidAyah(surah, ayah) ? ayah : 1;
  return `noor://surah/${s}?ayah=${a}`;
}

/** Short display host shown subtly on exported share cards (e.g. "alnoor.dev"). */
export function siteDisplayHost(baseUrl = SITE_URL): string {
  return baseUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

/** Platform-appropriate store download URL. */
export function storeUrlFor(platform: 'ios' | 'android' | string): string {
  return platform === 'ios' ? IOS_STORE_URL : ANDROID_STORE_URL;
}
