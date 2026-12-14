/** Tafsir shapes shared by the API and the app, and the conversion of the provider's HTML to plain blocks. */
import { z } from 'zod';

export const tafsirSourceSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  author: z.string().nullable(),
  /** The provider's language name, lower case, for example "english". */
  language: z.string(),
});
export type TafsirSource = z.infer<typeof tafsirSourceSchema>;

export const tafsirBlockSchema = z.object({ kind: z.enum(['heading', 'text']), text: z.string().min(1) });
export type TafsirBlock = z.infer<typeof tafsirBlockSchema>;

export const tafsirSchema = z.object({
  sourceId: z.number().int().positive(),
  sourceName: z.string(),
  /** Ayah keys this commentary covers. Some works comment on several ayahs together. */
  verses: z.array(z.string()).min(1),
  /** Empty when the work has no commentary here. */
  blocks: z.array(tafsirBlockSchema),
});
export type Tafsir = z.infer<typeof tafsirSchema>;

/** An AI explanation of one ayah, drawn from one tafsir. Every paragraph carries words copied from it. */
export const explanationSchema = z.object({
  /** "insufficient": the commentary does not support an explanation, so none is given. */
  status: z.enum(['answered', 'insufficient']),
  paragraphs: z.array(z.object({ text: z.string().min(1), quote: z.string().min(1) })),
  /** True when the commentary was too long and only its beginning was used. */
  partial: z.boolean(),
  sourceId: z.number().int().positive(),
  sourceName: z.string(),
  verses: z.array(z.string()),
});
export type Explanation = z.infer<typeof explanationSchema>;

const BLOCK_TAGS = /^(p|div|br|li|ul|ol|blockquote|table|tr|h[1-6])$/;
const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const decode = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? whole;
    const code = name[1]!.toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });

/**
 * Keeps every word and drops the markup, so the app never renders provider HTML.
 * Block elements start a new block; inline elements (span, strong, em) leave the text joined.
 */
export function tafsirBlocks(html: string): TafsirBlock[] {
  const blocks: TafsirBlock[] = [];
  let buffer = '';
  let kind: TafsirBlock['kind'] = 'text';
  const flush = () => {
    const text = decode(buffer).replace(/[ \t\r\n\f\u00a0]+/g, ' ').trim();
    if (text) blocks.push({ kind, text });
    buffer = '';
  };
  const source = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '');
  // Splitting on a capture group alternates text with "/name" or "name" for each tag.
  source.split(/<(\/?[a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/).forEach((part, index) => {
    if (index % 2 === 0) {
      buffer += part;
      return;
    }
    const closing = part.startsWith('/');
    const name = part.slice(closing ? 1 : 0).toLowerCase();
    if (!BLOCK_TAGS.test(name)) return;
    flush();
    kind = !closing && /^h[1-6]$/.test(name) ? 'heading' : 'text';
  });
  flush();
  return blocks;
}
