import { TRANSLATIONS, translationPath } from '@noor/quran-content';
import { describe, expect, it } from 'vitest';
import { consume, getEntitlements, grantsAccess, usageWindow } from '../src/billing/entitlements';
import { call, newUser, testEnv } from './helpers';

const R = '/api/v1/reader';
const A = '/api/v1/auth';

describe('auth', () => {
  it('registers, logs in, and stores no plaintext secrets', async () => {
    const user = await newUser();
    const login = await call('POST', `${A}/login`, {
      body: { email: user.email.toUpperCase(), password: user.password },
    });
    expect(login.status).toBe(200);

    const row = await testEnv.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(user.id).first();
    expect(row?.password_hash).toMatch(/^scrypt\$32768\$8\$3\$/);
    const tokens = await testEnv.DB.prepare('SELECT access_token_hash FROM sessions WHERE user_id = ?')
      .bind(user.id)
      .all();
    expect(tokens.results.map((r) => r.access_token_hash)).not.toContain(user.token);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const user = await newUser();
    const wrong = await call('POST', `${A}/login`, { body: { email: user.email, password: 'nope' } });
    const unknown = await call('POST', `${A}/login`, { body: { email: 'x@example.com', password: 'nope' } });
    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });

  it('rejects duplicates, weak passwords and anonymous access', async () => {
    const user = await newUser();
    const dup = await call('POST', `${A}/register`, { body: { email: user.email, password: user.password } });
    expect(dup.status).toBe(409);
    const weak = await call('POST', `${A}/register`, { body: { email: 'w@example.com', password: 'short' } });
    expect(weak.status).toBe(400);
    expect((await call('GET', `${R}/bookmarks`)).status).toBe(401);
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const user = await newUser();
    const first = await call('POST', `${A}/refresh`, { body: { refreshToken: user.refresh } });
    expect(first.status).toBe(200);
    // The old access token dies with the rotation.
    expect((await call('GET', `${A}/me`, { token: user.token })).status).toBe(401);

    const replay = await call('POST', `${A}/refresh`, { body: { refreshToken: user.refresh } });
    expect(replay.status).toBe(401);
    expect((await call('GET', `${A}/me`, { token: first.body.tokens.accessToken })).status).toBe(401);
  });

  it('logs out', async () => {
    const user = await newUser();
    expect((await call('POST', `${A}/logout`, { token: user.token })).status).toBe(204);
    expect((await call('GET', `${A}/me`, { token: user.token })).status).toBe(401);
  });

  it('rate limits repeated attempts from one address', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      statuses.push(
        (await call('POST', `${A}/refresh`, { ip: '203.0.113.9', body: { refreshToken: 'x'.repeat(30) } })).status,
      );
    }
    expect(statuses).toContain(429);
  });

  it('exports data and deletes the account with everything attached', async () => {
    const user = await newUser();
    await call('POST', `${R}/bookmarks`, { token: user.token, body: { surah: 2, ayah: 255 } });
    const data = await call('GET', `${A}/me/export`, { token: user.token });
    expect(data.body.bookmarks).toHaveLength(1);
    expect(JSON.stringify(data.body)).not.toContain('scrypt$');

    const bad = await call('DELETE', `${A}/me`, { token: user.token, body: { password: 'wrong' } });
    expect(bad.status).toBe(403);
    const ok = await call('DELETE', `${A}/me`, { token: user.token, body: { password: user.password } });
    expect(ok.status).toBe(204);
    for (const table of ['sessions', 'bookmarks', 'profiles', 'user_preferences']) {
      const left = await testEnv.DB.prepare(`SELECT count(*) AS n FROM ${table} WHERE user_id = ?`)
        .bind(user.id)
        .first<{ n: number }>();
      expect(left?.n, table).toBe(0);
    }
  });
});

describe('reader', () => {
  it('keeps bookmarks unique and private', async () => {
    const [owner, other] = [await newUser(), await newUser()];
    const body = { surah: 18, ayah: 10 };
    const first = await call('POST', `${R}/bookmarks`, { token: owner.token, body });
    const again = await call('POST', `${R}/bookmarks`, { token: owner.token, body });
    expect(again.body.item.id).toBe(first.body.item.id);

    expect((await call('GET', `${R}/bookmarks`, { token: other.token })).body.items).toEqual([]);
    const path = `${R}/bookmarks/${first.body.item.id}`;
    expect((await call('DELETE', path, { token: other.token })).status).toBe(404);
    expect((await call('DELETE', path, { token: owner.token })).status).toBe(204);
  });

  it('blocks cross user access to notes and collections', async () => {
    const [owner, other] = [await newUser(), await newUser()];
    const note = await call('POST', `${R}/notes`, { token: owner.token, body: { surah: 1, ayah: 1, note: 'mine' } });
    const id = note.body.item.id;
    expect((await call('PUT', `${R}/notes/${id}`, { token: other.token, body: { note: 'x' } })).status).toBe(404);
    expect((await call('DELETE', `${R}/notes/${id}`, { token: other.token })).status).toBe(404);
    const steal = await call('POST', `${R}/notes`, { token: other.token, body: { id, surah: 1, ayah: 1, note: 'x' } });
    expect(steal.status).toBe(409);

    const col = await call('POST', `${R}/collections`, { token: owner.token, body: { name: 'Study' } });
    const items = `${R}/collections/${col.body.item.id}/items`;
    expect((await call('GET', items, { token: other.token })).status).toBe(404);
    expect((await call('POST', items, { token: other.token, body: { surah: 1, ayah: 1 } })).status).toBe(404);
  });

  it('rejects ayahs that do not exist', async () => {
    const user = await newUser();
    const res = await call('POST', `${R}/bookmarks`, { token: user.token, body: { surah: 1, ayah: 8 } });
    expect(res.status).toBe(400);
  });

  it('keeps the newest reading position when devices sync out of order', async () => {
    const user = await newUser();
    const now = Date.now();
    await call('PUT', `${R}/position`, { token: user.token, body: { surah: 3, ayah: 5, updatedAt: now - 1000 } });
    const stale = await call('PUT', `${R}/position`, {
      token: user.token,
      body: { surah: 2, ayah: 1, updatedAt: now - 60_000 },
    });
    expect(stale.body.position).toMatchObject({ surahNumber: 3, ayahNumber: 5 });
  });

  it('records an offline reading session once', async () => {
    const user = await newUser();
    const session = {
      id: crypto.randomUUID(),
      start: { surah: 1, ayah: 1 },
      end: { surah: 1, ayah: 7 },
      startedAt: Date.now() - 90_000,
      endedAt: Date.now(),
    };
    await call('POST', `${R}/sessions`, { token: user.token, body: session });
    await call('POST', `${R}/sessions`, { token: user.token, body: session });
    const history = await call('GET', `${R}/history`, { token: user.token });
    expect(history.body.items).toHaveLength(1);
    expect(history.body.items[0].durationSeconds).toBe(90);
  });
});

describe('translations', () => {
  const entry = TRANSLATIONS[0]!;

  it('lists the editions', async () => {
    const res = await call('GET', '/api/v1/quran/translations');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(TRANSLATIONS.length);
    expect(res.body.provenance.attribution).toBe('QuranEnc.com');
  });

  it('refuses unknown editions and says when one is not published', async () => {
    expect((await call('GET', '/api/v1/quran/translations/nope')).status).toBe(404);
    const res = await call('GET', `/api/v1/quran/translations/${TRANSLATIONS[1]!.key}`);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('content_not_published');
  });

  it('serves the published file unchanged', async () => {
    const body = { placeholder: 'ünïcode "bytes"' };
    await testEnv.MEDIA.put(translationPath(entry), JSON.stringify(body));
    const res = await call('GET', `/api/v1/quran/translations/${entry.key}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(body);
  });
});

describe('content and billing availability', () => {
  it('says so when Quran content is not configured', async () => {
    const res = await call('GET', '/api/v1/quran/surahs');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('content_not_configured');
    expect((await call('GET', '/api/v1/quran/ayah/1/8')).status).toBe(404);
  });

  it('offers no recitation without content credentials, and rejects bad addresses', async () => {
    for (const path of ['/reciters', '/audio/7/1', '/audio/7/sync', '/audio/7/sync?token=abc']) {
      const res = await call('GET', `/api/v1/quran${path}`);
      expect([path, res.status, res.body.error.code]).toEqual([path, 503, 'content_not_configured']);
    }
    for (const path of ['/audio/0/1', '/audio/abc/1', '/audio/7/115']) {
      expect((await call('GET', `/api/v1/quran${path}`)).status).toBe(404);
    }
  });

  it('offers no word meanings or other scripts without content credentials, and rejects bad addresses', async () => {
    for (const path of ['/surahs/1/words', '/surahs/1/words?language=ur', '/surahs/1/script?script=indopak']) {
      const res = await call('GET', `/api/v1/quran${path}`);
      expect([path, res.status, res.body.error.code]).toEqual([path, 503, 'content_not_configured']);
    }
    for (const path of ['/surahs/0/words', '/surahs/115/words', '/surahs/1/script?script=uthmani']) {
      expect((await call('GET', `/api/v1/quran${path}`)).status).toBe(404);
    }
    expect((await call('GET', '/api/v1/quran/surahs/1/script?script=latin')).status).toBe(400);
  });

  it('offers no tafsir without content credentials, and rejects bad addresses', async () => {
    for (const path of ['/tafsirs', '/tafsirs/169/1/1']) {
      const res = await call('GET', `/api/v1/quran${path}`);
      expect([path, res.status, res.body.error.code]).toEqual([path, 503, 'content_not_configured']);
    }
    for (const path of ['/tafsirs/0/1/1', '/tafsirs/169/115/1', '/tafsirs/169/1/8']) {
      expect((await call('GET', `/api/v1/quran${path}`)).status).toBe(404);
    }
  });

  it('offers no study content without content credentials, and rejects bad addresses', async () => {
    for (const path of ['/surahs/2/info', '/recitations', '/recitations/7/1', '/ayah/2/255/hadiths', '/ayah/2/255/questions?page=2']) {
      const res = await call('GET', `/api/v1/quran${path}`);
      expect([path, res.status, res.body.error.code]).toEqual([path, 503, 'content_not_configured']);
    }
    for (const path of ['/surahs/115/info', '/recitations/0/1', '/recitations/7/115', '/ayah/1/8/hadiths', '/ayah/115/1/questions']) {
      expect([path, (await call('GET', `/api/v1/quran${path}`)).status]).toEqual([path, 404]);
    }
    expect((await call('GET', '/api/v1/quran/ayah/2/255/hadiths?page=0')).status).toBe(400);
  });

  it('never grants access from a client purchase claim', async () => {
    const user = await newUser();
    const res = await call('POST', '/api/v1/subscriptions/verify', {
      token: user.token,
      body: { status: 'active', planId: 'premium_year' },
    });
    expect(res.status).toBe(501);
    const mine = await call('GET', '/api/v1/subscriptions/entitlements', { token: user.token });
    expect(mine.body.entitlements).toEqual({ ai_questions_monthly: 10 });
  });
});

describe('entitlements', () => {
  const now = Date.UTC(2026, 11, 15);
  const base = { planId: 'plus_month', currentPeriodEnd: now + 1000, graceEndsAt: null };

  it('applies subscription states', () => {
    expect(grantsAccess({ ...base, status: 'active' }, now)).toBe(true);
    expect(grantsAccess({ ...base, status: 'active', currentPeriodEnd: now }, now)).toBe(false);
    expect(grantsAccess({ ...base, status: 'grace', graceEndsAt: now + 1 }, now)).toBe(true);
    expect(grantsAccess({ ...base, status: 'billing_retry' }, now)).toBe(false);
    expect(grantsAccess({ ...base, status: 'refunded' }, now)).toBe(false);
  });

  it('resets quota monthly in UTC', () => {
    expect(usageWindow(now)).toEqual({ start: Date.UTC(2026, 11, 1), end: Date.UTC(2027, 0, 1) });
  });

  it('never oversells quota under concurrency', async () => {
    const user = await newUser();
    const results = await Promise.all(
      Array.from({ length: 25 }, () => consume(testEnv.DB, user.id, 'ai_questions_monthly', 1, now)),
    );
    expect(results.filter(Boolean)).toHaveLength(10);
    expect(await consume(testEnv.DB, user.id, 'ai_questions_monthly', 1, Date.UTC(2027, 0, 2))).toBe(true);
    expect(await consume(testEnv.DB, user.id, 'hifz_planner', 1, now)).toBe(false);
  });

  it('merges paid plans over free', async () => {
    const user = await newUser();
    await testEnv.DB.prepare(
      `INSERT INTO subscriptions (id, user_id, plan_id, provider, external_subscription_id, status,
        current_period_start, current_period_end, created_at, updated_at)
       VALUES (?, ?, 'premium_year', 'apple', ?, 'active', 0, ?, 0, 0)`,
    )
      .bind(crypto.randomUUID(), user.id, crypto.randomUUID(), now + 1000)
      .run();
    const result = await getEntitlements(testEnv.DB, user.id, now);
    expect(result.entitlements).toMatchObject({ ai_questions_monthly: 600, hifz_planner: 1 });
  });
});
