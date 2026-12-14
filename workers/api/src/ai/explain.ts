/**
 * The provider independent part of AI Study: what a model is asked for, and what is accepted back.
 * A model sees one tafsir's paragraphs and nothing typed by a user.
 */
import { z } from 'zod';

export interface ExplainInput {
  language: 'en' | 'ar';
  surah: number;
  ayah: number;
  sourceName: string;
  /** The commentary's paragraphs, in order. */
  passages: string[];
}

export interface Explainer {
  /** Returns the model's JSON text, unchecked. Throws when there is no usable answer. */
  explain(input: ExplainInput): Promise<string>;
}

/** Long works run to tens of thousands of characters for one ayah. */
export const MAX_SOURCE_CHARACTERS = 120_000;

export function limitPassages(passages: string[], max = MAX_SOURCE_CHARACTERS) {
  const kept: string[] = [];
  let used = 0;
  for (const passage of passages) {
    if (used >= max) break;
    kept.push(passage.slice(0, max - used));
    used += passage.length;
  }
  return { passages: kept, partial: used > max || kept.length < passages.length };
}

export const answerJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['sufficient', 'paragraphs'],
  properties: {
    sufficient: { type: 'boolean' },
    paragraphs: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['text', 'passage', 'quote'],
        properties: { text: { type: 'string' }, passage: { type: 'integer' }, quote: { type: 'string' } },
      },
    },
  },
};

const answerSchema = z.object({
  sufficient: z.boolean(),
  paragraphs: z.array(z.object({ text: z.string(), passage: z.number().int(), quote: z.string() })),
});

const spaces = (text: string) => text.replace(/\s+/g, ' ').trim();

// Quran brackets, or three vowelled Arabic words in a row: the model is writing scripture itself.
const SCRIPTURE = /[﴾﴿]|(?:\S*[ً-ْ]\S*[ً-ْ]\S*(?:\s+|$)){3}/;

/**
 * Keeps only paragraphs whose quote really is in the passage they name. The instructions to the model
 * are not trusted for this: an unsupported paragraph is dropped here.
 */
export function checkAnswer(raw: string, passages: string[]) {
  const answer = answerSchema.parse(JSON.parse(raw));
  if (!answer.sufficient) return [];
  const checked = answer.paragraphs.flatMap(({ text, passage, quote }) => {
    const source = passages[passage - 1];
    const words = spaces(quote);
    if (!source || words.length < 20 || !spaces(source).includes(words)) return [];
    if (!text.trim() || SCRIPTURE.test(text)) return [];
    return [{ text: text.trim(), quote: words }];
  });
  if (!checked.length) throw new Error('No paragraph could be traced to the source');
  return checked;
}
