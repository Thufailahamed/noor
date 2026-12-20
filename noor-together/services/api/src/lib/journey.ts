/** Shared helpers for the Ramadan Journey, reflection cards and verified Quran passages. */
import { ALL_DUAS, duaCatalogItem, splitBasmalah } from '@noor-together/deen';
import type { AyahDto, DuaCatalogItemDto, RamadanJourneyDayDto } from '@noor-together/types';
import type { Env } from '../env';
import { all, first } from './db';
import { safeJson } from './deen';

export interface JourneyDayRow {
  ramadan_day: number; slug: string; title: string; theme: string; environment_key: string;
  quran_surah: number; quran_from: number; quran_to: number; dua_content_id: string | null;
  reflection_title: string; reflection_body: string; reflection_attribution: string;
  activity_title: string; activity_body: string; journal_prompt: string; review_status: string; content_status: string;
}

export interface JournalRow { id: string; context: 'ramadan_journey' | 'last_ten' | 'general'; ref_key: string | null; title: string | null; body: string; created_at: number; updated_at: number }

export const JOURNEY_NOTE = 'The Quran passage and translation are verified source text. The reflection is original NOOR editorial writing — not a tafsir or religious ruling. Supplications carry their cited source; scholarly review is pending.';

/** Load a verified passage from the seeded Quran corpus, with one or more translation editions. */
export async function verifiedPassage(env: Env, surah: number, from: number, to: number, translationKeys: string[] = ['english_saheeh']): Promise<AyahDto[]> {
  const rows = await all<{ surah: number; ayah: number; text_uthmani: string; juz: number; page: number; sajda: number }>(env,
    'SELECT surah,ayah,text_uthmani,juz,page,sajda FROM quran_ayahs WHERE surah=? AND ayah BETWEEN ? AND ? ORDER BY ayah', surah, from, to);
  if (!rows.length) return [];
  const translations = new Map<string, { key: string; title: string; version: string; text: string; footnotes: string }[]>();
  if (translationKeys.length) {
    const placeholders = translationKeys.map(() => '?').join(',');
    const list = await all<{ edition_key: string; surah: number; ayah: number; text: string; footnotes: string; title: string; version: string }>(env,
      `SELECT t.edition_key,t.surah,t.ayah,t.text,t.footnotes,e.title,e.version FROM quran_ayah_translations t
       JOIN quran_translation_editions e ON e.key=t.edition_key AND e.status='published'
       WHERE t.surah=? AND t.ayah BETWEEN ? AND ? AND t.edition_key IN (${placeholders}) ORDER BY t.edition_key`,
      surah, from, to, ...translationKeys);
    for (const t of list) {
      const key = `${t.surah}:${t.ayah}`;
      const arr = translations.get(key) ?? [];
      arr.push({ key: t.edition_key, title: t.title, version: t.version, text: t.text, footnotes: t.footnotes });
      translations.set(key, arr);
    }
  }
  return rows.map((r) => {
    const { basmalah, rest } = splitBasmalah(r.surah, r.ayah, r.text_uthmani);
    return {
      surah: r.surah, ayah: r.ayah, textUthmani: rest, basmalah, juz: r.juz, page: r.page, sajda: Boolean(r.sajda),
      translations: translations.get(`${r.surah}:${r.ayah}`) ?? [],
    };
  });
}

/** Resolve a seeded, cited supplication by its catalogue id (without the `dua:` prefix). */
export async function sourcedDua(env: Env, rawId: string | null | undefined): Promise<DuaCatalogItemDto | null> {
  if (!rawId) return null;
  const id = rawId.replace(/^dua:/, '');
  const fromLibrary = ALL_DUAS.find((d) => d.id === id);
  if (fromLibrary) {
    const item = duaCatalogItem(fromLibrary);
    const row = await first<{ id: string; scholarly_review: string; review_status: string; source_reference: string | null; metadata: string }>(env,
      "SELECT id,scholarly_review,review_status,source_reference,metadata FROM islamic_content WHERE id=? AND content_type IN ('dua','dhikr') AND publication_status='published' AND review_status='approved'", `dua:${id}`);
    if (!row) return null;
    const meta = safeJson<{ meaning?: string | null }>(row.metadata, {});
    const arabic = item.kind === 'quranic' ? null : item.arabic;
    return {
      id, kind: item.kind, title: item.title, categories: item.categories, spouseRelevant: item.spouseRelevant,
      arabic, transliteration: item.transliteration, meaning: item.meaning ?? meta.meaning ?? null,
      quran: item.quran, count: item.count, source: item.source || row.source_reference || '',
      virtue: item.virtue, review: { status: row.review_status, scholarlyReview: row.scholarly_review, note: 'Source citation retained; scholarly review pending.' },
    };
  }
  // Fallback: support a published row added through the content studio whose id is not in the lifestyle seed.
  const row = await first<{ id: string; title: string; body: string; metadata: string; source_reference: string | null; review_status: string; scholarly_review: string }>(env,
    "SELECT id,title,body,metadata,source_reference,review_status,scholarly_review FROM islamic_content WHERE id=? AND content_type IN ('dua','dhikr') AND publication_status='published' AND review_status='approved'", `dua:${id}`);
  if (!row) return null;
  const meta = safeJson<{ meaning?: string | null; transliteration?: string | null; titleAr?: string | null; originalId?: string | null }>(row.metadata, {});
  return {
    id, kind: 'transmitted', title: { en: row.title, ar: meta.titleAr ?? '' }, categories: [], spouseRelevant: false,
    arabic: row.body, transliteration: meta.transliteration ?? null, meaning: meta.meaning ?? null, quran: null, count: 1,
    source: row.source_reference ?? '', review: { status: row.review_status, scholarlyReview: row.scholarly_review, note: 'Source citation retained; scholarly review pending.' },
  };
}

export async function journeyDayRow(env: Env, day: number): Promise<JourneyDayRow | null> {
  return first<JourneyDayRow>(env, "SELECT * FROM deen_ramadan_journey_days WHERE ramadan_day=? AND content_status='published'", day);
}

export async function journeyDayDto(env: Env, row: JourneyDayRow, userId?: string, translationKeys: string[] = ['english_saheeh']): Promise<RamadanJourneyDayDto> {
  const [ayahs, surah, dua, journal] = await Promise.all([
    verifiedPassage(env, row.quran_surah, row.quran_from, row.quran_to, translationKeys),
    first<{ name_simple: string; name_arabic: string }>(env, 'SELECT name_simple,name_arabic FROM quran_surahs WHERE number=?', row.quran_surah),
    row.dua_content_id ? sourcedDua(env, row.dua_content_id) : Promise.resolve(null),
    userId ? first<JournalRow>(env, "SELECT id,context,ref_key,title,body,created_at,updated_at FROM deen_journal_entries WHERE user_id=? AND context='ramadan_journey' AND ref_key=? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 1", userId, `ramadan-journey:${row.ramadan_day}`) : Promise.resolve(null),
  ]);
  return {
    ramadanDay: row.ramadan_day, slug: row.slug, title: row.title, theme: row.theme, environmentKey: row.environment_key,
    quran: { surah: row.quran_surah, from: row.quran_from, to: row.quran_to, surahName: surah?.name_simple ?? `Surah ${row.quran_surah}`, surahNameArabic: surah?.name_arabic ?? '' },
    quranAyahs: ayahs,
    dua,
    reflectionTitle: row.reflection_title, reflectionBody: row.reflection_body, reflectionAttribution: row.reflection_attribution,
    activityTitle: row.activity_title, activityBody: row.activity_body, journalPrompt: row.journal_prompt,
    journalEntry: journal ? { id: journal.id, context: journal.context, refKey: journal.ref_key, title: journal.title, body: journal.body, createdAt: journal.created_at, updatedAt: journal.updated_at } : null,
    notice: JOURNEY_NOTE,
  };
}
