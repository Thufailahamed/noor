import { en } from './en';

export const locales = ['en', 'ar', 'ur', 'tr', 'id', 'ms', 'bn', 'fr', 'ta', 'si'] as const;
export type Locale = (typeof locales)[number];
export const localeNames: Record<Locale, string> = {
  en: 'English', ar: 'العربية', ur: 'اردو', tr: 'Türkçe', id: 'Bahasa Indonesia', ms: 'Bahasa Melayu', bn: 'বাংলা', fr: 'Français', ta: 'தமிழ்', si: 'සිංහල',
};
export const isRtl = (locale: Locale) => locale === 'ar' || locale === 'ur';

/** A dictionary counts as complete only after human review. Untranslated keys fall back to English. */
export const reviewedLocales: readonly Locale[] = ['en'];
type Dictionary = { [key: string]: string | Dictionary };
export const dictionaries: Record<Locale, Dictionary> = { en, ar: {}, ur: {}, tr: {}, id: {}, ms: {}, bn: {}, fr: {}, ta: {}, si: {} };

let current: Locale = 'en';
export const setLocale = (locale: Locale) => void (current = locale);
export const getLocale = () => current;

function lookup(dictionary: Dictionary, key: string): string | Dictionary | undefined {
  let node: string | Dictionary | undefined = dictionary;
  for (const part of key.split('.')) node = typeof node === 'object' ? node[part] : undefined;
  return node;
}

/** CLDR cardinal categories for the supported languages (Hermes has no Intl.PluralRules). */
export function pluralCategory(locale: Locale, n: number): string {
  if (locale === 'ar') {
    const m = n % 100;
    return n === 0 ? 'zero' : n === 1 ? 'one' : n === 2 ? 'two' : m >= 3 && m <= 10 ? 'few' : m >= 11 ? 'many' : 'other';
  }
  if (locale === 'id' || locale === 'ms') return 'other';
  if (locale === 'fr') return n >= 0 && n < 2 ? 'one' : 'other';
  return n === 1 ? 'one' : 'other';
}

export function t(key: string, vars: Record<string, string | number> = {}): string {
  let found = lookup(dictionaries[current], key) ?? lookup(en, key);
  if (typeof found === 'object' && typeof vars.count === 'number') {
    found = found[pluralCategory(current, vars.count)] ?? found.other;
  }
  if (typeof found !== 'string') return key;
  return found.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`));
}
export const hasKey = (key: string) => lookup(en, key) !== undefined;

export const formatDate = (date: string | number, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Intl.DateTimeFormat(current, { timeZone: typeof date === 'string' ? 'UTC' : undefined, ...options })
    .format(typeof date === 'string' ? new Date(`${date}T00:00:00Z`) : date);
export const formatMoney = (amount: number, currency = 'USD') => new Intl.NumberFormat(current, { style: 'currency', currency }).format(amount);
