/**
 * Dhikr and Tasbih catalogue. Prescriptions (counts attributed to a source) are kept separate from
 * user-defined counting targets. No virtual currency, points or competitive ranking is attached.
 */
import { ADHKAR, ADHKAR_CATEGORIES, adhkarIn, type AdhkarCategory, type Dhikr } from '@noor/lifestyle';
import { dailyIndex } from './duas';

export { ADHKAR, ADHKAR_CATEGORIES, adhkarIn, type AdhkarCategory, type Dhikr };

export const TASBIH_STYLES = ['wood', 'pearl', 'emerald', 'midnight', 'rose_quartz', 'blossom', 'amber', 'minimal'] as const;
export type TasbihStyle = (typeof TASBIH_STYLES)[number];

export interface DhikrCatalogItem {
  id: string;
  kind: 'quranic' | 'transmitted';
  arabic: string | null;
  transliteration: string | null;
  meaning: string | null;
  /** Count attributed to the cited source. Always display with its citation. */
  prescribedCount: number | null;
  /** True when the count comes from the cited narration rather than a user preference. */
  countIsSourced: boolean;
  source: string;
  categories: AdhkarCategory[];
  quran: { surah: number; from: number; to: number }[] | null;
  virtue: { en: string; ar: string } | null;
  reviewNote: string;
}

export function dhikrCatalogItem(d: Dhikr): DhikrCatalogItem {
  const quranic = Boolean(d.quran?.length);
  return {
    id: d.id,
    kind: quranic ? 'quranic' : 'transmitted',
    arabic: quranic ? null : (d.arabic ?? null),
    transliteration: quranic ? null : (d.transliteration ?? null),
    meaning: quranic ? null : (d.meaning ?? null),
    prescribedCount: d.count > 0 ? d.count : null,
    countIsSourced: d.count > 0,
    source: d.source,
    categories: d.categories,
    quran: d.quran ?? null,
    virtue: d.virtue ?? null,
    reviewNote: 'Count and citation retained from the NOOR lifestyle library. Scholarly review is pending before production release; custom targets are always labelled as personal.',
  };
}

export const DHIKR_CATALOG: DhikrCatalogItem[] = ADHKAR.map(dhikrCatalogItem);

export function dhikrByCategory(category: AdhkarCategory): DhikrCatalogItem[] {
  return DHIKR_CATALOG.filter((d) => d.categories.includes(category));
}

/** Daily adhkar selection: deterministic for the day, drawn from morning or evening sets. */
export function dailyAdhkar(day: string, category: 'morning' | 'evening'): DhikrCatalogItem[] {
  const items = dhikrByCategory(category);
  if (!items.length) return [];
  const start = dailyIndex(day, items.length);
  // Three items per day, without duplicating when the pool is short.
  return Array.from({ length: Math.min(3, items.length) }, (_, i) => items[(start + i) % items.length]!);
}

/** Personal count target: labelled as a user-defined target, never as a sourced prescription. */
export interface TasbihTarget {
  label: string;
  target: number;
  origin: 'sourced' | 'personal';
  dhikrId?: string | null;
}

export function validateTasbihTarget(target: number): boolean {
  return Number.isInteger(target) && target >= 1 && target <= 100_000;
}

export interface DhikrSessionSummary {
  count: number;
  target: number;
  completed: boolean;
  percent: number;
}

export function dhikrSessionSummary(count: number, target: number): DhikrSessionSummary {
  const safeTarget = Math.max(1, Math.round(target));
  const safeCount = Math.max(0, Math.round(count));
  return { count: safeCount, target: safeTarget, completed: safeCount >= safeTarget, percent: Math.min(100, Math.round((safeCount / safeTarget) * 100)) };
}
