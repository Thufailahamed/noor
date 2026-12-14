/**
 * Mushaf page helpers for the Madani 604-page layout described by Tanzil's metadata.
 * Everything here works on references and on stored strings without changing a character.
 */
import { AYAH_COUNTS } from './reference';
import { containing, MUSHAF_PAGE_COUNT, type Start } from './tanzil';

export interface AyahRef {
  surah: number;
  ayah: number;
}

/** Every ayah printed on a page, in order. Pages run from 1 to 604. */
export function pageAyahs(pages: readonly Start[], page: number): AyahRef[] {
  const start = pages[page - 1];
  if (!start) return [];
  const next = pages[page];
  const out: AyahRef[] = [];
  let { surah, ayah } = start;
  while (surah <= AYAH_COUNTS.length) {
    if (next && surah === next.surah && ayah === next.ayah) break;
    out.push({ surah, ayah });
    if (ayah < AYAH_COUNTS[surah - 1]!) ayah++;
    else {
      surah++;
      ayah = 1;
    }
  }
  return out;
}

/** The page an ayah is printed on. */
export const pageOf = (pages: readonly Start[], surah: number, ayah: number) => containing([...pages], surah, ayah);

/** Hizb (1–60) and quarter within it (0–3) for an ayah. */
export function hizbOf(quarters: readonly Start[], surah: number, ayah: number): { hizb: number; quarter: number } {
  const index = containing([...quarters], surah, ayah);
  return { hizb: Math.floor((index - 1) / 4) + 1, quarter: (index - 1) % 4 };
}

/** True when a hizb quarter begins exactly at this ayah (the mushaf prints ۞ there). */
export const startsQuarter = (quarters: readonly Start[], surah: number, ayah: number) =>
  quarters.some((q) => q.surah === surah && q.ayah === ayah);

/** Pages in a two-page spread: the right-hand page is odd, the left-hand page even. */
export function spreadOf(page: number): [number, number] {
  const right = page % 2 === 1 ? page : page - 1;
  return [right, Math.min(right + 1, MUSHAF_PAGE_COUNT)];
}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** 255 → ٢٥٥ */
export const arabicNumber = (n: number) => String(n).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)]!);

/**
 * Tanzil prints the basmalah at the start of ayah 1 of every surah but Al-Fatiha (where it is the ayah)
 * and At-Tawbah (which has none). The mushaf shows it on its own line, so split at the fourth word.
 * Both parts are slices of the stored string; joined with the space they rebuild it exactly.
 */
export function splitBasmalah(surah: number, ayah: number, text: string): { basmalah: string | null; rest: string } {
  if (ayah !== 1 || surah === 1 || surah === 9) return { basmalah: null, rest: text };
  let index = -1;
  for (let words = 0; words < 4; words++) {
    index = text.indexOf(' ', index + 1);
    if (index === -1) return { basmalah: null, rest: text };
  }
  return { basmalah: text.slice(0, index), rest: text.slice(index + 1) };
}
