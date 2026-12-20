import { immersiveTopic, themeCollection, themeId, mediaVariant } from '@noor/quran-content';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv } from '../env';
import { ApiError, notFound, readBody } from '../http';

export const immersiveEditor = new Hono<AppEnv>();

function permitted(ids: string | undefined, user: string) {
  return ids?.split(',').some((id) => id.trim() === user) ?? false;
}

immersiveEditor.use('*', requireUser, async (c, next) => {
  const user = c.get('userId');
  if (!permitted(c.env.IMMERSIVE_EDITOR_IDS, user) && !permitted(c.env.IMMERSIVE_REVIEWER_IDS, user)) throw notFound();
  c.header('Cache-Control', 'no-store');
  await next();
});

immersiveEditor.get('/', async (c) => {
  const [themes, topics, recitations, translations] = await Promise.all([
    c.env.DB.prepare('SELECT id, name AS title, state FROM immersive_themes ORDER BY id LIMIT 300').all(),
    c.env.DB.prepare('SELECT id, title, state FROM immersive_topics ORDER BY id LIMIT 300').all(),
    c.env.DB.prepare('SELECT reciter, surah, license_id AS licenseId FROM immersive_studio_recitation_grants ORDER BY reciter, surah LIMIT 300').all(),
    c.env.DB.prepare('SELECT translation_key AS translationKey, sha256, license_id AS licenseId FROM immersive_studio_translation_grants ORDER BY translation_key LIMIT 300').all(),
  ]);
  return c.json({ themes: themes.results, topics: topics.results, recitations: recitations.results, translations: translations.results, reviewer: permitted(c.env.IMMERSIVE_REVIEWER_IDS, c.get('userId')) });
});

const draftTopic = immersiveTopic.extend({ language: z.enum(['en', 'ar']) });
immersiveEditor.post('/topics', async (c) => {
  const draft = await readBody(c, draftTopic);
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO immersive_topics(id, title, language, state) VALUES (?, ?, ?, 'draft')")
      .bind(draft.id, draft.title, draft.language),
    ...draft.passages.map((passage, index) =>
      c.env.DB.prepare('INSERT INTO immersive_topic_passages(topic_id, ordinal, surah, from_ayah, to_ayah) VALUES (?, ?, ?, ?, ?)')
        .bind(draft.id, index, passage.surah, passage.from, passage.to),
    ),
  ]).catch((error: unknown) => {
    if (error instanceof Error && error.message.includes('UNIQUE constraint')) throw new ApiError(409, 'duplicate', 'This ID already exists');
    throw error;
  });
  return c.json({ id: draft.id }, 201);
});

const assetInput = mediaVariant.omit({ attribution: true }).extend({
  licenseId: themeId,
  objectKey: z.string().regex(/^immersive\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+$/).max(180),
  mime: z.enum(['image/webp', 'image/jpeg', 'image/png', 'video/mp4']),
}).refine((asset) => asset.kind === 'poster' ? asset.mime.startsWith('image/') : asset.mime === 'video/mp4');
const draftTheme = z.object({
  id: themeId,
  name: z.string().trim().min(1).max(80),
  collection: themeCollection,
  featured: z.boolean().default(false),
  premium: z.boolean().default(false),
  assets: assetInput.array().min(1).max(3).refine((assets) =>
    assets.some((asset) => asset.kind === 'poster') && new Set(assets.map((asset) => asset.kind)).size === assets.length),
});

immersiveEditor.post('/themes', async (c) => {
  const draft = await readBody(c, draftTheme);
  const assets = await Promise.all(draft.assets.map(async (asset) => {
    const object = await c.env.MEDIA.head(asset.objectKey);
    if (!object || object.size !== asset.bytes || object.customMetadata?.sha256 !== asset.sha256 ||
      (asset.kind !== 'poster' && object.customMetadata?.silent !== 'true')) {
      throw new ApiError(400, 'invalid_media', 'Upload the exact verified asset to R2 before registering it');
    }
    const license = await c.env.DB.prepare('SELECT id FROM immersive_asset_licenses WHERE id = ?').bind(asset.licenseId).first();
    if (!license) throw new ApiError(400, 'license_missing', 'Register the asset license first');
    return asset;
  }));
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO immersive_themes(id, name, collection, state, featured, premium) VALUES (?, ?, ?, 'draft', ?, ?)")
      .bind(draft.id, draft.name, draft.collection, Number(draft.featured), Number(draft.premium)),
    ...assets.map((asset) => c.env.DB.prepare(`
      INSERT INTO immersive_theme_assets(id, theme_id, license_id, object_key, kind, mime, sha256, bytes, silent_verified_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(asset.id, draft.id, asset.licenseId, asset.objectKey, asset.kind, asset.mime, asset.sha256, asset.bytes,
      asset.kind === 'poster' ? null : Date.now(),
    )),
  ]).catch((error: unknown) => {
    if (error instanceof Error && error.message.includes('UNIQUE constraint')) throw new ApiError(409, 'duplicate', 'The theme or asset ID already exists');
    throw error;
  });
  return c.json({ id: draft.id }, 201);
});

immersiveEditor.post('/licenses', async (c) => {
  const user = c.get('userId');
  if (!permitted(c.env.IMMERSIVE_REVIEWER_IDS, user)) throw new ApiError(403, 'reviewer_required', 'Reviewer access required');
  const input = await readBody(c, z.object({
    id: themeId,
    source: z.string().trim().min(1).max(800),
    creator: z.string().trim().min(1).max(200),
    license: z.string().trim().min(1).max(800),
    attribution: z.string().trim().max(500),
    acquiredAt: z.number().int().positive().max(Date.now()),
    commercial: z.boolean(),
    redistribution: z.boolean(),
  }));
  await c.env.DB.prepare(`
    INSERT INTO immersive_asset_licenses(id, source, creator, license, attribution, acquired_at, verified_at, commercial, redistribution)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(input.id, input.source, input.creator, input.license, input.attribution, input.acquiredAt, Date.now(),
    Number(input.commercial), Number(input.redistribution),
  ).run().catch((error: unknown) => {
    if (error instanceof Error && error.message.includes('UNIQUE constraint')) throw new ApiError(409, 'duplicate', 'The license ID already exists');
    throw error;
  });
  return c.json({ id: input.id }, 201);
});

const transition = z.object({
  state: z.enum(['review', 'approved', 'published', 'archived']),
  evidence: z.string().trim().min(3).max(500).optional(),
});
const fromState = { review: 'draft', approved: 'review', published: 'approved', archived: 'published' } as const;

immersiveEditor.post('/:kind/:id/state', async (c) => {
  const kind = c.req.param('kind');
  const id = themeId.safeParse(c.req.param('id'));
  if ((kind !== 'themes' && kind !== 'topics') || !id.success) throw notFound();
  const { state, evidence } = await readBody(c, transition);
  const actor = c.get('userId');
  if (state !== 'review' && !permitted(c.env.IMMERSIVE_REVIEWER_IDS, actor)) {
    throw new ApiError(403, 'reviewer_required', 'Reviewer access required');
  }
  const now = Date.now();
  if (state === 'approved' && kind === 'topics' && !evidence) {
    throw new ApiError(400, 'review_required', 'Record evidence of qualified scholarly review');
  }
  const table = kind === 'topics' ? 'immersive_topics' : 'immersive_themes';
  const previous = fromState[state];
  let update = c.env.DB.prepare(`UPDATE ${table} SET state = ? WHERE id = ? AND state = ?`).bind(state, id.data, previous);
  if (state === 'approved' && kind === 'topics') {
    update = c.env.DB.prepare(`UPDATE immersive_topics SET state = 'approved', reviewed_by = ?, reviewed_at = ?, review_reference = ?
      WHERE id = ? AND state = 'review'`).bind(actor, now, evidence, id.data);
  }
  if (state === 'published' && kind === 'themes') {
    update = c.env.DB.prepare(`
      UPDATE immersive_themes SET state = 'published', published_at = ? WHERE id = ? AND state = 'approved'
        AND EXISTS (SELECT 1 FROM immersive_theme_assets WHERE theme_id = immersive_themes.id AND kind = 'poster')
        AND NOT EXISTS (
          SELECT 1 FROM immersive_theme_assets a LEFT JOIN immersive_asset_licenses l ON l.id = a.license_id
          WHERE a.theme_id = immersive_themes.id AND
            (l.verified_at IS NULL OR l.commercial <> 1 OR l.redistribution <> 1 OR (a.kind <> 'poster' AND a.silent_verified_at IS NULL))
        )
    `).bind(now, id.data);
  }
  const [result] = await c.env.DB.batch([
    update,
    c.env.DB.prepare(`
      INSERT INTO audit_logs (id, actor_id, action, resource_type, resource_id, created_at)
      SELECT ?, ?, ?, ?, ?, ? WHERE changes() = 1
    `).bind(crypto.randomUUID(), actor, `immersive.${state}`, kind, id.data, now),
  ]);
  if (!result?.meta.changes) throw new ApiError(409, 'invalid_state', 'The record is in a different state or its media rights are incomplete');
  return c.json({ state });
});

const recitationGrant = z.object({
  kind: z.literal('recitation'),
  reciter: z.number().int().positive().max(99_999),
  surah: z.number().int().min(1).max(114),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  licenseId: themeId,
  bytes: z.number().int().min(1).max(50_000_000),
});
const translationGrant = z.object({
  kind: z.literal('translation'),
  translationKey: z.string().regex(/^[a-z0-9_]{3,64}$/),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  licenseId: themeId,
});

immersiveEditor.post('/studio-grants', async (c) => {
  const user = c.get('userId');
  if (!permitted(c.env.IMMERSIVE_REVIEWER_IDS, user)) throw new ApiError(403, 'reviewer_required', 'Reviewer access required');
  const input = await readBody(c, z.discriminatedUnion('kind', [recitationGrant, translationGrant]));
  const db = c.env.DB;
  const license = await db.prepare(`SELECT id FROM immersive_asset_licenses
    WHERE id = ? AND verified_at IS NOT NULL AND commercial = 1 AND redistribution = 1 AND attribution <> ''`)
    .bind(input.licenseId).first();
  if (!license) throw new ApiError(400, 'license_missing', 'A verified external export license and credit are required');
  const key = input.kind === 'recitation' ? `${input.reciter}:${input.surah}` : `${input.translationKey}:${input.sha256}`;
  const grant = input.kind === 'recitation'
    ? db.prepare(`INSERT INTO immersive_studio_recitation_grants (reciter, surah, sha256, bytes, license_id) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (reciter, surah) DO UPDATE SET sha256 = excluded.sha256, bytes = excluded.bytes, license_id = excluded.license_id`)
      .bind(input.reciter, input.surah, input.sha256, input.bytes, input.licenseId)
    : db.prepare(`INSERT INTO immersive_studio_translation_grants (translation_key, sha256, license_id) VALUES (?, ?, ?)
      ON CONFLICT (translation_key, sha256) DO UPDATE SET license_id = excluded.license_id`)
      .bind(input.translationKey, input.sha256, input.licenseId);
  await db.batch([
    grant,
    db.prepare('INSERT INTO audit_logs (id, actor_id, action, resource_type, resource_id, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), user, 'immersive.approve_export', input.kind, key, Date.now()),
  ]);
  return c.json({ id: key }, 201);
});

immersiveEditor.post('/studio-grants/revoke', async (c) => {
  const user = c.get('userId');
  if (!permitted(c.env.IMMERSIVE_REVIEWER_IDS, user)) throw new ApiError(403, 'reviewer_required', 'Reviewer access required');
  const input = await readBody(c, z.discriminatedUnion('kind', [
    recitationGrant.pick({ kind: true, reciter: true, surah: true }),
    translationGrant.pick({ kind: true, translationKey: true, sha256: true }),
  ]));
  const db = c.env.DB;
  const key = input.kind === 'recitation' ? `${input.reciter}:${input.surah}` : `${input.translationKey}:${input.sha256}`;
  const remove = input.kind === 'recitation'
    ? db.prepare('DELETE FROM immersive_studio_recitation_grants WHERE reciter = ? AND surah = ?').bind(input.reciter, input.surah)
    : db.prepare('DELETE FROM immersive_studio_translation_grants WHERE translation_key = ? AND sha256 = ?').bind(input.translationKey, input.sha256);
  await db.batch([
    remove,
    db.prepare(`INSERT INTO audit_logs (id, actor_id, action, resource_type, resource_id, created_at)
      SELECT ?, ?, ?, ?, ?, ? WHERE changes() = 1`)
      .bind(crypto.randomUUID(), user, 'immersive.revoke_export', input.kind, key, Date.now()),
  ]);
  return c.json({ id: key });
});
