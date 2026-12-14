/** The model and the content provider are stand-ins, and the commentary is placeholder text. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkAnswer, limitPassages } from '../src/ai/explain';
import app from '../src/index';
import { call, newUser, testEnv } from './helpers';

const PASSAGE = 'Placeholder commentary used only for testing this endpoint.';
const QUOTE = 'used only for testing';
const SOURCE = 7001;

const env = { ...testEnv, QF_CLIENT_ID: 'test', QF_CLIENT_SECRET: 'test', ANTHROPIC_API_KEY: 'test' };

const seed = (ayah: number, texts: string[]) =>
  testEnv.CACHE.put(
    `quran:v1:${testEnv.QF_ENVIRONMENT}:tafsir:${SOURCE}:1:${ayah}`,
    JSON.stringify({
      data: {
        sourceId: SOURCE,
        sourceName: 'Test work',
        verses: [`1:${ayah}`],
        blocks: texts.map((text) => ({ kind: 'text', text })),
      },
      retrievedAt: Date.now(),
    }),
  );

function model(answer: unknown, stop = 'end_turn', status = 200) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
    Response.json(
      status === 200
        ? {
            id: 'msg_test',
            type: 'message',
            role: 'assistant',
            model: 'test',
            content: [{ type: 'text', text: JSON.stringify(answer) }],
            stop_reason: stop,
            usage: { input_tokens: 1, output_tokens: 1 },
          }
        : { type: 'error', error: { type: 'invalid_request_error', message: 'no' } },
      { status },
    ),
  );
}

const good = { sufficient: true, paragraphs: [{ text: 'It is a test.', passage: 1, quote: QUOTE }] };

async function explain(token: string, ayah = 1) {
  const response = await app.fetch(
    new Request('http://api.test/api/v1/ai/explain', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'cf-connecting-ip': crypto.randomUUID(),
      },
      body: JSON.stringify({ source: SOURCE, surah: 1, ayah, language: 'en' }),
    }),
    env,
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: response.status, body: (await response.json()) as any };
}

const used = async (userId: string) =>
  (await testEnv.DB.prepare('SELECT usage_count AS n FROM usage_periods WHERE user_id = ?').bind(userId).first())?.n ?? 0;

afterEach(() => vi.restoreAllMocks());

describe('AI explanation', () => {
  it('needs an account, and is unavailable without a key', async () => {
    expect((await call('POST', '/api/v1/ai/explain', { body: {} })).status).toBe(401);
    const user = await newUser();
    const res = await call('POST', '/api/v1/ai/explain', { token: user.token, body: {} });
    expect([res.status, res.body.error.code]).toEqual([503, 'ai_not_configured']);
  });

  it('sends only the commentary, and answers with the work and its words', async () => {
    await seed(1, [PASSAGE]);
    const user = await newUser();
    const spy = model(good);
    const res = await explain(user.token);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      status: 'answered',
      sourceName: 'Test work',
      paragraphs: [{ text: 'It is a test.', quote: QUOTE }],
    });
    const [url, init] = spy.mock.calls[0]!;
    expect(String(url)).toContain('/v1/messages');
    const sent = JSON.parse(String(init!.body));
    expect(sent).toMatchObject({ model: 'claude-opus-5-5', fallbacks: 'default' });
    expect(JSON.stringify(sent)).not.toContain(user.email);
    expect(await used(user.id)).toBe(1);
  });

  it('says so when the commentary is not enough, and skips the model when there is none', async () => {
    await seed(2, [PASSAGE]);
    await seed(3, []);
    const user = await newUser();
    const spy = model({ sufficient: false, paragraphs: [] });
    expect((await explain(user.token, 2)).body.data.status).toBe('insufficient');
    expect((await explain(user.token, 3)).body.data.status).toBe('insufficient');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(await used(user.id)).toBe(1);
  });

  it.each([
    ['an invented quote', { sufficient: true, paragraphs: [{ text: 'x', passage: 1, quote: 'words never written' }] }],
    ['a refusal', good, 'refusal'],
    ['a provider error', good, 'end_turn', 400],
  ])('gives no answer and spends nothing on %s', async (_, answer, stop = 'end_turn', status = 200) => {
    await seed(4, [PASSAGE]);
    const user = await newUser();
    model(answer, stop as string, status as number);
    const res = await explain(user.token, 4);
    expect([res.status, res.body.error.code]).toEqual([503, 'ai_unavailable']);
    expect(await used(user.id)).toBe(0);
  });

  it('stops at the monthly allowance', async () => {
    await seed(5, [PASSAGE]);
    const user = await newUser();
    model(good);
    for (let i = 0; i < 10; i++) expect((await explain(user.token, 5)).status).toBe(200);
    const res = await explain(user.token, 5);
    expect([res.status, res.body.error.code]).toEqual([403, 'ai_quota_exhausted']);
  });
});

describe('grounding checks', () => {
  const answer = (text: string) => JSON.stringify({ sufficient: true, paragraphs: [{ text, passage: 1, quote: QUOTE }] });

  it('drops a paragraph that writes out scripture', () => {
    expect(() => checkAnswer(answer('﴿ x ﴾'), [PASSAGE])).toThrow();
    expect(checkAnswer(answer('أي أنه اختبار أيضًا'), [PASSAGE])).toHaveLength(1);
  });

  it('marks a commentary that had to be cut', () => {
    expect(limitPassages(['abcd', 'efgh'], 6)).toEqual({ passages: ['abcd', 'ef'], partial: true });
    expect(limitPassages(['abcd', 'efgh'], 8)).toEqual({ passages: ['abcd', 'efgh'], partial: false });
  });
});
