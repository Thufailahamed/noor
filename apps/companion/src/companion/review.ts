import { isValidAyah } from '@noor/quran-content';
import { adhkarIn, type Dhikr, type AdhkarCategory } from '@noor/lifestyle';
import { z } from 'zod';

export const revision = z
  .strictObject({
    id: z.string().min(1),
    category: z.enum(['hadith', 'dua', 'lesson', 'tafsir']),
    version: z.number().int().positive(),
    arabic: z.string().optional(),
    translation: z.string().optional(),
    transliteration: z.string().optional(),
    differences: z.string().optional(),
    source: z.string().trim().min(1),
    grade: z.string().optional(),
    status: z.enum(['draft', 'reviewed', 'withdrawn']),
    reviewer: z.string().trim().min(1).optional(),
    date: z.iso.date().optional(),
  })
  .refine((x) => x.status !== 'reviewed' || (x.reviewer && x.date && (x.category !== 'hadith' || x.grade?.trim())));
// Publication requires an explicit allowlist entry in this app. Never copy draft
// commentary, merits or suggested counts along with verified verse references.
export function verifiedRange(d: Dhikr): Dhikr | null {
  if (
    !d.quran?.length ||
    !d.quran.every((q) => q.from <= q.to && isValidAyah(q.surah, q.from) && isValidAyah(q.surah, q.to))
  )
    return null;
  return {
    id: d.id,
    categories: d.categories,
    quran: d.quran,
    count: 1,
    source: 'Quran ' + d.quran.map((q) => q.surah + ':' + q.from + (q.to === q.from ? '' : '–' + q.to)).join(', '),
  };
}
export function available(category: AdhkarCategory) {
  return adhkarIn(category)
    .map(verifiedRange)
    .filter((x): x is Dhikr => x !== null);
}
