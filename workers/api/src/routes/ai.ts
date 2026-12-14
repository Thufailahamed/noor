import { isValidAyah, type Explanation } from '@noor/quran-content';
import { Hono } from 'hono';
import { z } from 'zod';
import { claudeExplainer } from '../ai/claude';
import { checkAnswer, limitPassages } from '../ai/explain';
import { requireUser } from '../auth/session';
import { consume, refund } from '../billing/entitlements';
import type { AppEnv } from '../env';
import { ApiError, notFound, readBody } from '../http';
import { tafsirFor } from './quran';

const QUOTA = 'ai_questions_monthly';

const explainBody = z.object({
  source: z.number().int().min(1).max(99_999),
  surah: z.number().int().min(1).max(114),
  ayah: z.number().int().min(1).max(286),
  language: z.enum(['en', 'ar']),
});

export const ai = new Hono<AppEnv>();

ai.post('/explain', requireUser, async (c) => {
  const key = c.env.ANTHROPIC_API_KEY;
  if (!key) throw new ApiError(503, 'ai_not_configured', 'AI Study is not available on this server yet');
  const { source, surah, ayah, language } = await readBody(c, explainBody);
  if (!isValidAyah(surah, ayah)) throw notFound();

  const { data: tafsir } = await tafsirFor(c.env, source, surah, ayah);
  const { passages, partial } = limitPassages(tafsir.blocks.map((b) => b.text));
  const reply = (paragraphs: Explanation['paragraphs']) =>
    c.json({
      data: {
        status: paragraphs.length ? 'answered' : 'insufficient',
        paragraphs,
        partial,
        sourceId: tafsir.sourceId,
        sourceName: tafsir.sourceName,
        verses: tafsir.verses,
      } satisfies Explanation,
    });
  // Nothing to explain from: no model call, no quota spent.
  if (!passages.length) return reply([]);

  const userId = c.get('userId');
  const now = Date.now();
  if (!(await consume(c.env.DB, userId, QUOTA, 1, now))) {
    throw new ApiError(403, 'ai_quota_exhausted', 'You have used this month’s AI explanations');
  }
  try {
    const raw = await claudeExplainer(key).explain({ language, surah, ayah, sourceName: tafsir.sourceName, passages });
    return reply(checkAnswer(raw, passages));
  } catch (error) {
    await refund(c.env.DB, userId, QUOTA, now);
    // The error's name and status only: messages could repeat what was sent.
    const status = (error as { status?: number }).status ?? null;
    console.error(JSON.stringify({ requestId: c.get('requestId'), ai: (error as Error).name, status }));
    throw new ApiError(503, 'ai_unavailable', 'The explanation could not be prepared. Try again later.');
  }
});
