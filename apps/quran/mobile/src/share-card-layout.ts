/**
 * Share card geometry and type sizes. Pure, so it is tested without the app.
 *
 * Cards are drawn at a fixed design width and captured at 1080 px wide, the size social apps keep without
 * recompressing. The Arabic is never cut: when an ayah is long, its type gets smaller, and past a point the
 * card grows taller (portrait, then story) instead.
 */

export type CardFormat = 'square' | 'portrait' | 'story';
export type CardTheme = 'emerald' | 'parchment' | 'midnight' | 'dawn';

export interface ShareCardPrefs {
  theme: CardTheme;
  format: CardFormat;
  showMeaning: boolean;
}

export const DEFAULT_SHARE_CARD: ShareCardPrefs = { theme: 'emerald', format: 'portrait', showMeaning: true };

export const CARD_FORMATS: CardFormat[] = ['square', 'portrait', 'story'];
export const CARD_THEMES: CardTheme[] = ['emerald', 'parchment', 'midnight', 'dawn'];

/** The card is laid out at this width in points and captured at EXPORT_WIDTH pixels. */
export const DESIGN_WIDTH = 360;
export const EXPORT_WIDTH = 1080;

export const ASPECT: Record<CardFormat, number> = { square: 1, portrait: 5 / 4, story: 16 / 9 };

export const cardHeight = (format: CardFormat) => Math.round(DESIGN_WIDTH * ASPECT[format]);

/** Letters only: diacritics take no width of their own. */
export function visibleLength(text: string): number {
  return text.replace(/[ؐ-ًؚ-ٰٟۖ-ۭ\s]/g, '').length;
}

export interface CardText {
  arabicSize: number;
  arabicLines: number;
  meaningSize: number;
  meaningLines: number;
  reflectionSize: number;
  reflectionLines: number;
}

/**
 * Type sizes that fit the text in the card. Area-based: each line of Arabic of size s holds roughly
 * (width / (0.42 s)) letters and takes 2.2 s of height; translation lines of size m hold width / (0.5 m)
 * characters at 1.45 m. The sizes are clamped to stay legible and handsome.
 */
export function fitText(
  input: { arabic: string; meaning?: string; reflection?: string },
  format: CardFormat,
): CardText & { fits: boolean } {
  const width = DESIGN_WIDTH - 2 * 34;
  const chrome = 150; // ornament, reference, footer and gaps
  const available = cardHeight(format) - chrome;
  const arabicLetters = Math.max(1, visibleLength(input.arabic));
  const meaningChars = input.meaning?.trim().length ?? 0;
  const reflectionChars = input.reflection?.trim().length ?? 0;

  // Share of the height each block may take.
  const parts = (meaningChars ? 0.32 : 0) + (reflectionChars ? 0.38 : 0);
  const arabicShare = Math.max(0.3, 1 - parts);
  const arabicHeight = available * arabicShare;
  const lines = (size: number) => Math.ceil(arabicLetters / (width / (0.42 * size)));
  let arabicSize = 34;
  while (arabicSize > 15 && lines(arabicSize) * 2.2 * arabicSize > arabicHeight) arabicSize -= 1;

  const textSize = (chars: number, height: number, max: number, min: number) => {
    let size = max;
    const textLines = (s: number) => Math.ceil(chars / (width / (0.5 * s)));
    while (size > min && textLines(size) * 1.45 * size > height) size -= 0.5;
    return { size, lines: Math.max(1, Math.floor(height / (1.45 * size))) };
  };
  const meaning = meaningChars ? textSize(meaningChars, available * 0.32, 16, 10.5) : { size: 0, lines: 0 };
  const reflection = reflectionChars ? textSize(reflectionChars, available * 0.38, 19, 12) : { size: 0, lines: 0 };

  const arabicLines = Math.max(1, Math.floor(arabicHeight / (2.2 * arabicSize)));
  const fits =
    lines(arabicSize) <= arabicLines &&
    (!meaningChars || Math.ceil(meaningChars / (width / (0.5 * meaning.size))) <= meaning.lines) &&
    (!reflectionChars || Math.ceil(reflectionChars / (width / (0.5 * reflection.size))) <= reflection.lines);

  return {
    arabicSize,
    arabicLines,
    meaningSize: meaning.size,
    meaningLines: meaning.lines,
    reflectionSize: reflection.size,
    reflectionLines: reflection.lines,
    fits,
  };
}

/** The chosen format, or the next taller one when the text would not fit in it. */
export function formatFor(input: { arabic: string; meaning?: string; reflection?: string }, chosen: CardFormat): CardFormat {
  const from = CARD_FORMATS.indexOf(chosen);
  for (const format of CARD_FORMATS.slice(from)) if (fitText(input, format).fits) return format;
  return 'story';
}

/** Whether a text needs a script the Latin interface fonts lack (Arabic, Urdu, Bengali, Tamil...). */
export const needsSystemFont = (text: string) => /[^\s\u0020-\u024F\u1E00-\u1EFF\u2000-\u206F\u20A0-\u20CF]/.test(text);
