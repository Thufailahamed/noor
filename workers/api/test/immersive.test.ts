import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { createSession } from '../src/auth/session';
import { call, testEnv } from './helpers';

const root = '/api/v1/immersive';
const sha256 = 'a'.repeat(64);
const worker = (exports as unknown as { default: { fetch(request: Request): Promise<Response> } }).default;

describe('Immersive catalog', () => {
  it('checks licensing and publication state before serving a catalog item or an object', async () => {
    await testEnv.DB.batch([
      testEnv.DB.prepare("INSERT INTO immersive_asset_licenses VALUES ('test-license','internal','test','owner','Test credit',1,NULL,1,1)"),
      testEnv.DB.prepare("INSERT INTO immersive_themes VALUES ('test-theme','Test scene','minimal','published',0,0,1)"),
      testEnv.DB.prepare("INSERT INTO immersive_theme_assets VALUES ('test-poster','test-theme','test-license','immersive/test.webp','poster','image/webp',?,4,NULL)").bind(sha256),
    ]);
    await testEnv.MEDIA.put('immersive/test.webp', 'test', { customMetadata: { sha256 } });
    expect((await call('GET', `${root}/themes`)).body.data).toEqual([]);
    expect((await call('GET', `${root}/assets/test-poster`)).status).toBe(404);
    await testEnv.DB.prepare("UPDATE immersive_asset_licenses SET verified_at = 1 WHERE id = 'test-license'").run();
    const catalog = await call('GET', `${root}/themes`);
    expect(catalog.body.data[0].assets[0].attribution).toBe('Test credit');

    const range = await worker.fetch(new Request(`http://api.test${root}/assets/test-poster`, {
      headers: { range: 'bytes=1-2', 'cf-connecting-ip': crypto.randomUUID() },
    }));
    expect(range.status).toBe(206);
    expect(range.headers.get('content-range')).toBe('bytes 1-2/4');
    expect(new TextDecoder().decode(await range.arrayBuffer())).toBe('es');
    await testEnv.DB.prepare("UPDATE immersive_themes SET state = 'archived' WHERE id = 'test-theme'").run();
    expect((await call('GET', `${root}/assets/test-poster`)).status).toBe(404);
  });

  it('requires a subscription for premium loops, even if the object key is known', async () => {
    await testEnv.DB.batch([
      testEnv.DB.prepare("INSERT INTO immersive_asset_licenses VALUES ('premium-license','internal','test','owner','',1,1,1,1)"),
      testEnv.DB.prepare("INSERT INTO immersive_themes VALUES ('premium-theme','Premium test','minimal','published',1,0,1)"),
      testEnv.DB.prepare("INSERT INTO immersive_theme_assets VALUES ('paid-loop','premium-theme','premium-license','immersive/paid.mp4','loop-720','video/mp4',?,4,1)").bind(sha256),
    ]);
    expect((await call('GET', `${root}/assets/paid-loop`)).status).toBe(401);
  });

  it('only retrieves reviewed, published topics with valid ayahs', async () => {
    await testEnv.DB.batch([
      testEnv.DB.prepare("INSERT INTO immersive_topics VALUES ('reviewed','Reviewed','en','published','Reviewer',1,'Evidence')"),
      testEnv.DB.prepare("INSERT INTO immersive_topics VALUES ('unchecked','Unreviewed','en','published',NULL,NULL,NULL)"),
      testEnv.DB.prepare("INSERT INTO immersive_topics VALUES ('draft','Draft','en','draft','Reviewer',1,'Evidence')"),
      testEnv.DB.prepare("INSERT INTO immersive_topics VALUES ('broken','Broken','en','published','Reviewer',1,'Evidence')"),
      testEnv.DB.prepare("INSERT INTO immersive_topic_passages VALUES ('reviewed',1,1,1,7), ('unchecked',1,1,1,7), ('draft',1,1,1,7), ('broken',1,1,1,9)"),
    ]);
    expect((await call('GET', `${root}/topics`)).body.data).toEqual([
      { id: 'reviewed', title: 'Reviewed', passages: [{ surah: 1, from: 1, to: 7 }] },
    ]);
  });
});

describe('Studio rights', () => {
  it('requires explicit rights for the exact recording and optional translation edition', async () => {
    const endpoint = `${root}/studio/rights?reciter=7&surah=1&theme=night-dunes`;
    expect((await call('GET', endpoint)).status).toBe(404);
    expect((await call('GET', `${endpoint}&quality=1080`)).status).toBe(401);
    await testEnv.DB.batch([
      testEnv.DB.prepare("INSERT INTO immersive_asset_licenses VALUES ('studio-a','internal','test','export','Recording credit',1,1,1,1)"),
      testEnv.DB.prepare("INSERT INTO immersive_asset_licenses VALUES ('studio-t','internal','test','export','Translation credit',1,1,1,1)"),
      testEnv.DB.prepare("INSERT INTO immersive_studio_recitation_grants VALUES (7,1,?,400,'studio-a')").bind(sha256),
      testEnv.DB.prepare("INSERT INTO immersive_studio_translation_grants VALUES ('english_test',?,'studio-t')").bind(sha256),
    ]);
    expect((await call('GET', endpoint)).body.data).toMatchObject({
      recordingId: sha256, bytes: 400, attribution: expect.arrayContaining(['Recording credit']),
    });
    expect((await call('GET', `${endpoint}&translation=english_test&translationSha256=${'b'.repeat(64)}`)).status).toBe(404);
    expect((await call('GET', `${endpoint}&translation=english_test&translationSha256=${sha256}`)).body.data.attribution)
      .toContain('Translation credit');
    await testEnv.DB.prepare("UPDATE immersive_asset_licenses SET verified_at = NULL WHERE id = 'studio-a'").run();
    expect((await call('GET', endpoint)).status).toBe(404);
  });
});

async function staff(id: string) {
  await testEnv.DB.prepare(`INSERT INTO users (id, email, password_hash, account_status, created_at, updated_at)
      VALUES (?, ?, 'unused', 'active', 1, 1) ON CONFLICT DO NOTHING`).bind(id, `${id}@example.com`).run();
  return (await createSession(testEnv.DB, id)).accessToken;
}

describe('Immersive account and editorial workflows', () => {
  it('requires scholar review evidence and a reviewer before a draft can be published', async () => {
    const editor = await staff('test-immersive-editor');
    const reviewer = await staff('test-immersive-reviewer');
    const stranger = await staff('test-immersive-stranger');
    const base = `${root}/editor`;
    expect((await call('GET', base, { token: stranger })).status).toBe(404);
    expect((await call('POST', `${base}/topics`, { token: editor, body: {
      id: 'editorial', title: 'Draft topic', language: 'en', passages: [{ surah: 1, from: 1, to: 7 }],
    } })).status).toBe(201);
    const url = `${base}/topics/editorial/state`;
    expect((await call('POST', url, { token: editor, body: { state: 'review' } })).status).toBe(200);
    expect((await call('POST', url, { token: editor, body: { state: 'approved', evidence: 'Not authorized' } })).status).toBe(403);
    expect((await call('POST', url, { token: reviewer, body: { state: 'approved' } })).status).toBe(400);
    expect((await call('POST', url, { token: reviewer, body: { state: 'approved', evidence: 'Test fixture evidence' } })).status).toBe(200);
    expect((await call('POST', url, { token: reviewer, body: { state: 'published' } })).status).toBe(200);
    expect((await call('GET', `${root}/topics`)).body.data.some((topic: { id: string }) => topic.id === 'editorial')).toBe(true);
    expect((await call('POST', url, { token: reviewer, body: { state: 'archived' } })).status).toBe(200);
    expect((await call('GET', `${root}/topics`)).body.data.some((topic: { id: string }) => topic.id === 'editorial')).toBe(false);
  });

  it('isolates preferences by account and accepts only the appearance fields', async () => {
    const owner = await staff('test-immersive-pref-owner');
    const other = await staff('test-immersive-pref-other');
    const url = `${root}/preferences`;
    const profile = { appearance: { theme: 'black', brightness: 0.4, dimming: 0.6, motion: 'still', mode: 'arabic', align: 'center', text: 'white' },
      favorites: ['black'], presets: [] };
    expect((await call('GET', url)).status).toBe(401);
    expect((await call('PUT', url, { token: owner, body: { ...profile, history: ['private'] } })).status).toBe(204);
    expect((await call('GET', url, { token: owner })).body.data).toEqual(profile);
    expect((await call('GET', url, { token: other })).body.data).toBeNull();
  });
});
