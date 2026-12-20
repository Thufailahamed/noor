import { immersiveProfile, immersiveTheme, immersiveTopic, studioRights, themeId } from '@noor/quran-content';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import { getEntitlements } from '../billing/entitlements';
import type { Context } from 'hono';
import type { AppEnv, Env } from '../env';
import { ApiError, notFound, readBody, readQuery } from '../http';

export const immersive = new Hono<AppEnv>();

const allowedMedia = `
  t.state = 'published' AND t.published_at IS NOT NULL AND l.verified_at IS NOT NULL AND
  l.commercial = 1 AND l.redistribution = 1 AND l.source <> '' AND l.creator <> '' AND l.license <> '' AND
  ((a.kind = 'poster' AND a.mime IN ('image/webp', 'image/jpeg', 'image/png')) OR
   (a.kind IN ('loop-720', 'loop-1080') AND a.mime = 'video/mp4' AND a.silent_verified_at IS NOT NULL))
`;
const themeAssets = `
  FROM immersive_theme_assets a JOIN immersive_themes t ON t.id = a.theme_id
  JOIN immersive_asset_licenses l ON l.id = a.license_id
`;
type AssetRow = {
  id: string; name: string; collection: string; premium: number; featured: number; publishedAt: number;
  assetId: string; kind: string; sha256: string; bytes: number; attribution: string;
};

immersive.get('/themes', async (c) => {
  const { results } = await c.env.DB.prepare(`
    SELECT t.id, t.name, t.collection, t.premium, t.featured, t.published_at AS publishedAt,
      a.id AS assetId, a.kind, a.sha256, a.bytes, l.attribution
    ${themeAssets}
    WHERE ${allowedMedia}
    ORDER BY t.featured DESC, t.published_at DESC, t.id, a.kind LIMIT 3000
  `).all<AssetRow>();
  const grouped = new Map<string, Omit<AssetRow, 'assetId' | 'kind' | 'sha256' | 'bytes'> & {
    assets: { id: string; kind: string; sha256: string; bytes: number; attribution: string }[];
  }>();
  for (const row of results) {
    const group = grouped.get(row.id) ?? { ...row, assets: [] };
    group.assets.push({ id: row.assetId, kind: row.kind, sha256: row.sha256, bytes: row.bytes, attribution: row.attribution });
    grouped.set(row.id, group);
  }
  const data = [...grouped.values()].slice(0, 1000).flatMap((theme) => {
    const valid = immersiveTheme.safeParse({ ...theme, featured: Boolean(theme.featured), premium: Boolean(theme.premium) });
    return valid.success ? [valid.data] : [];
  });
  c.header('Cache-Control', 'public, max-age=120');
  return c.json({ data });
});

function publishedAsset(db: D1Database, id: string) {
  return db.prepare(`
    SELECT a.object_key AS objectKey, a.bytes, a.mime, a.sha256, t.premium, a.kind
    ${themeAssets}
    WHERE a.id = ? AND ${allowedMedia}
  `).bind(id).first<{ objectKey: string; bytes: number; mime: string; sha256: string; premium: number; kind: string }>();
}

// An approved poster can preview a premium theme. All other premium media requires a live subscription.
immersive.get('/assets/:id', async (c) => {
  const id = themeId.safeParse(c.req.param('id'));
  if (!id.success) throw notFound();
  const asset = await publishedAsset(c.env.DB, id.data);
  if (!asset || !/^[a-f0-9]{64}$/.test(asset.sha256)) throw notFound();
  const gated = Boolean(asset.premium && asset.kind !== 'poster');
  if (gated) {
    await requireUser(c, () => requirePremium(c));
  }
  const etag = `"${asset.sha256}"`;
  const headers = {
    'Content-Type': asset.mime,
    'Cache-Control': gated ? 'private, no-store' : 'public, max-age=300',
    'Accept-Ranges': 'bytes',
    'Content-Length': String(asset.bytes),
    ETag: etag,
  };
  const range = c.req.header('Range');
  const ifRange = c.req.header('If-Range');
  let requested: R2Range | undefined;
  let contentRange: string | undefined;
  let length = asset.bytes;
  if (range && (!ifRange || ifRange === etag)) {
    const match = /^bytes=(\d{0,12})-(\d{0,12})$/.exec(range);
    const start = match?.[1] ? Number(match[1]) : Math.max(0, asset.bytes - Number(match?.[2]));
    const end = match?.[1] && match[2] ? Math.min(asset.bytes - 1, Number(match[2])) : asset.bytes - 1;
    if (!match || !match[1] && !match[2] || start > end || !Number.isFinite(start)) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${asset.bytes}` } });
    }
    length = end - start + 1;
    requested = { offset: start, length };
    contentRange = `bytes ${start}-${end}/${asset.bytes}`;
  }
  // The database gate still runs on every media request so revocations bypass edge caches.
  const canCache = !gated && !range && !c.req.header('If-None-Match') && c.env.ENVIRONMENT !== 'test';
  const cacheUrl = new URL(c.req.url);
  cacheUrl.search = `?sha=${asset.sha256}`;
  const cacheKey = new Request(cacheUrl.toString());
  const cache = canCache ? caches.default : undefined;
  const cached = await cache?.match(cacheKey);
  if (cached) return cached;
  const object = await c.env.MEDIA.get(asset.objectKey, { range: requested });
  if (!object || object.size !== asset.bytes || object.customMetadata?.sha256 !== asset.sha256) throw notFound();
  if (c.req.header('If-None-Match') === etag) {
    await object.body.cancel();
    return new Response(null, { status: 304, headers });
  }
  const response = new Response(object.body, {
    status: requested ? 206 : 200,
    headers: { ...headers, 'Content-Length': String(length), ...(contentRange && { 'Content-Range': contentRange }) },
  });
  if (cache) c.executionCtx.waitUntil(cache.put(cacheKey, response.clone()).catch(() => undefined));
  return response;
});

async function topics(env: Env, language: string) {
  const { results } = await env.DB.prepare(`
    WITH eligible AS (
      SELECT id, title FROM immersive_topics
      WHERE state = 'published' AND language = ? AND reviewed_by <> '' AND reviewed_at IS NOT NULL AND review_reference <> ''
      ORDER BY id LIMIT 60
    )
    SELECT t.id, t.title, p.surah, p.from_ayah AS 'from', p.to_ayah AS 'to'
    FROM eligible t JOIN immersive_topic_passages p ON p.topic_id = t.id
    ORDER BY t.id, p.ordinal LIMIT 3000
  `).bind(language).all<{ id: string; title: string; surah: number; from: number; to: number }>();
  const byId = new Map<string, { id: string; title: string; passages: typeof results }>();
  for (const row of results) {
    const topic = byId.get(row.id) ?? { id: row.id, title: row.title, passages: [] };
    topic.passages.push(row);
    byId.set(row.id, topic);
  }
  return [...byId.values()].flatMap((topic) => {
    const valid = immersiveTopic.safeParse(topic);
    return valid.success ? [valid.data] : [];
  });
}

const languageField = z.enum(['en', 'ar']).default('en');
immersive.get('/topics', async (c) => {
  const { language } = readQuery(c, z.object({ language: languageField }));
  c.header('Cache-Control', 'public, max-age=120');
  return c.json({ data: await topics(c.env, language) });
});

async function requirePremium(c: Context<AppEnv>) {
  const { planIds } = await getEntitlements(c.env.DB, c.get('userId'));
  const active = await c.env.DB.prepare(
    `SELECT id FROM subscription_plans WHERE active = 1 AND tier = 'premium'
      AND id IN (${planIds.map(() => '?').join(',')}) LIMIT 1`,
  ).bind(...planIds).first();
  if (!active) throw new ApiError(403, 'premium_required', 'A subscription is required');
}

const rightsQuery = z.object({
  reciter: z.coerce.number().int().positive().max(99_999),
  surah: z.coerce.number().int().min(1).max(114),
  quality: z.enum(['720', '1080']).default('720'),
  theme: themeId,
  translation: z.string().regex(/^[a-z0-9_]{3,64}$/).optional(),
  translationSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
}).refine((query) => Boolean(query.translation) === Boolean(query.translationSha256));

const originalStudioThemes = new Set(['night-dunes', 'alpine-mist', 'ocean-light', 'violet-nebula', 'aurora', 'black', 'soft-light']);
const exportLicense = "l.verified_at IS NOT NULL AND l.commercial = 1 AND l.redistribution = 1 AND l.attribution <> ''";

immersive.get('/studio/rights', async (c) => {
  const query = readQuery(c, rightsQuery);
  c.header('Cache-Control', 'no-store');
  if (query.quality === '1080') await requireUser(c, () => requirePremium(c));
  const audio = await c.env.DB.prepare(`
    SELECT r.sha256 AS recordingId, r.bytes, l.attribution
    FROM immersive_studio_recitation_grants r JOIN immersive_asset_licenses l ON l.id = r.license_id
    WHERE r.reciter = ? AND r.surah = ? AND ${exportLicense}
  `).bind(query.reciter, query.surah).first<{ recordingId: string; bytes: number; attribution: string }>();
  if (!audio) throw new ApiError(404, 'studio_rights_missing', 'No approved export recording for this Surah and reciter');
  const attribution = ['Tanzil Project · tanzil.net', 'Quran Foundation', audio.attribution];
  if (query.translation) {
    const translation = await c.env.DB.prepare(`
      SELECT l.attribution FROM immersive_studio_translation_grants p
      JOIN immersive_asset_licenses l ON l.id = p.license_id
      WHERE p.translation_key = ? AND p.sha256 = ? AND ${exportLicense}
    `).bind(query.translation, query.translationSha256).first<{ attribution: string }>();
    if (!translation) throw new ApiError(404, 'studio_rights_missing', 'This translation edition is unavailable for export');
    attribution.push(translation.attribution);
  }
  let poster;
  if (!originalStudioThemes.has(query.theme)) {
    poster = await c.env.DB.prepare(`
      SELECT a.id, a.kind, a.sha256, a.bytes, l.attribution, t.premium
      ${themeAssets} WHERE t.id = ? AND a.kind = 'poster' AND ${allowedMedia}
    `).bind(query.theme).first<{ id: string; kind: 'poster'; sha256: string; bytes: number; attribution: string; premium: number }>();
    if (!poster) throw new ApiError(404, 'studio_rights_missing', 'This visual theme is unavailable for export');
    if (poster.premium && query.quality !== '1080') await requireUser(c, () => requirePremium(c));
    if (poster.attribution) attribution.push(poster.attribution);
  }
  const rights = studioRights.safeParse({
    reciter: query.reciter, surah: query.surah,
    recordingId: audio.recordingId, bytes: audio.bytes, poster: poster ?? undefined,
    translationKey: query.translation, translationSha256: query.translationSha256,
    themeId: query.theme, verified: true, permitsSocialVideo: true, attribution: [...new Set(attribution)],
  });
  if (!rights.success) throw new ApiError(404, 'studio_rights_missing', 'The export grant is invalid');
  return c.json({ data: rights.data });
});

immersive.get('/preferences', requireUser, async (c) => {
  const row = await c.env.DB.prepare('SELECT preferences FROM immersive_user_preferences WHERE user_id = ?')
    .bind(c.get('userId')).first<{ preferences: string }>();
  c.header('Cache-Control', 'no-store');
  const profile = row ? immersiveProfile.safeParse(JSON.parse(row.preferences)) : null;
  return c.json({ data: profile?.success ? profile.data : null });
});

immersive.put('/preferences', requireUser, async (c) => {
  const input = await readBody(c, immersiveProfile);
  await c.env.DB.prepare(`INSERT INTO immersive_user_preferences (user_id, preferences, updated_at) VALUES (?, ?, ?)
    ON CONFLICT (user_id) DO UPDATE SET preferences = excluded.preferences, updated_at = excluded.updated_at`)
    .bind(c.get('userId'), JSON.stringify(input), Date.now()).run();
  return c.body(null, 204);
});
