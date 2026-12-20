/** Admin Creative Studio: versioned templates, collections, decorative asset metadata and aggregate overview.
 * Administrators can never read private couple creative projects, documents, media, gifts or films. */
import { instantiateCreativeTemplateDef, normalizeCreativeDocument, type CreativeTemplateDef } from '@noor-together/creative';
import {
  creativeAdminListQuerySchema, creativeAssetListQuerySchema, creativePaginationSchema, creativeTemplatePayloadSchema, creativeTemplateRollbackSchema,
  creativeTemplateStatusUpdateSchema, memoryAdminAssetSchema,
} from '@noor-together/validation';
import type { CreativeTemplateDto } from '@noor-together/types';
import type { Hono, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { all, audit, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';
import { creativeAssetCollectionDto, creativeAssetDto, creativeTemplateRow, parseJson, templateDefFromRow, type CreativeTemplateRow } from '../lib/creative';

const adminAssetSchema = memoryAdminAssetSchema.extend({ id: z.string().trim().max(120).optional() });
const adminCollectionSchema = z.object({
  key: z.string().trim().min(2).max(60).regex(/^[a-z0-9][a-z0-9_-]*$/),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(800).default(''),
  coverAssetId: z.string().trim().max(120).nullable().optional(),
  seasonal: z.boolean().default(false),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
  position: z.number().int().min(0).max(10000).optional(),
  assetIds: z.array(z.string().trim().min(1).max(120)).max(200).optional(),
});

function templateSnapshot(row: CreativeTemplateRow, overrides: Partial<CreativeTemplateRow> = {}): CreativeTemplateDef {
  const merged = { ...row, ...overrides };
  const def = templateDefFromRow(merged as CreativeTemplateRow);
  const { favorited: _favorited, ...definition } = def;
  return definition as CreativeTemplateDef;
}

async function snapshotTemplate(env: Env, templateKey: string, version: number, snapshot: unknown, userId: string, note?: string): Promise<void> {
  await run(env, `INSERT INTO creative_template_versions (id,template_key,version,snapshot,note,created_by,created_at) VALUES (?,?,?,?,?,?,?)
    ON CONFLICT(template_key,version) DO UPDATE SET snapshot=excluded.snapshot, note=excluded.note, created_by=excluded.created_by, created_at=excluded.created_at`,
    uid(), templateKey, version, JSON.stringify(snapshot), note ?? null, userId, Date.now());
}

async function adminTemplateDto(row: CreativeTemplateRow): Promise<CreativeTemplateDto> {
  return { ...templateDefFromRow(row), favorited: false };
}

export function adminCreativeRoutes(app: Hono<AppEnv>, permit: (permission: string) => MiddlewareHandler<AppEnv>) {
  const read = permit('content.read');
  const manage = permit('catalog.manage');

  register(app, { method: 'get', path: '/admin/creative/overview', summary: 'Creative Studio aggregate counts only (never private couple content)', auth: 'admin' }, requireUser, read, async (c) => {
    const [templateCounts, assets, collections, projects, films, exports, jobs] = await Promise.all([
      all<{ category: string; publication_status: string; n: number }>(c.env, 'SELECT category, publication_status, COUNT(*) AS n FROM creative_templates GROUP BY category, publication_status'),
      first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM memories_asset_library'),
      first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM creative_asset_collections'),
      all<{ status: string; n: number }>(c.env, 'SELECT status, COUNT(*) AS n FROM creative_projects GROUP BY status'),
      all<{ status: string; n: number }>(c.env, 'SELECT status, COUNT(*) AS n FROM film_projects GROUP BY status'),
      all<{ status: string; n: number }>(c.env, 'SELECT status, COUNT(*) AS n FROM creative_export_jobs GROUP BY status'),
      all<{ status: string; n: number }>(c.env, 'SELECT status, COUNT(*) AS n FROM film_render_jobs GROUP BY status'),
    ]);
    const templates: Record<string, { total: number; published: number; draft: number; archived: number }> = {};
    for (const row of templateCounts) {
      const entry = templates[row.category] ?? (templates[row.category] = { total: 0, published: 0, draft: 0, archived: 0 });
      entry.total += row.n;
      if (row.publication_status === 'published') entry.published += row.n;
      else if (row.publication_status === 'draft') entry.draft += row.n;
      else entry.archived += row.n;
    }
    return c.json({
      templates, templateTotal: Object.values(templates).reduce((sum, t) => sum + t.total, 0), assetCount: assets?.n ?? 0, collections: collections?.n ?? 0,
      projects: Object.fromEntries(projects.map((p) => [p.status, p.n])), filmProjects: Object.fromEntries(films.map((p) => [p.status, p.n])),
      exports: Object.fromEntries(exports.map((p) => [p.status, p.n])), filmRenderJobs: Object.fromEntries(jobs.map((p) => [p.status, p.n])),
      privacy: 'Creative administration exposes original template, collection and asset metadata only. Private couple projects, documents, photos, videos, letters, gifts, films and exports are never accessible here.',
    });
  });

  /* ---------------------------------------------------------------- Templates ------ */
  register(app, { method: 'get', path: '/admin/creative/templates', summary: 'List Creative Studio templates with publication, licensing and version metadata', auth: 'admin' }, requireUser, read, async (c) => {
    const query = validate(creativeAdminListQuerySchema, c.req.query());
    const where: string[] = ['1=1']; const args: unknown[] = [];
    if (query.q?.trim()) { where.push("lower(title) LIKE ? ESCAPE '\\'"); args.push(`%${query.q.trim().toLowerCase().replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')}%`); }
    if (query.category) { where.push('category=?'); args.push(query.category); }
    if (query.status) { where.push('publication_status=?'); args.push(query.status); }
    const total = (await first<{ n: number }>(c.env, `SELECT COUNT(*) AS n FROM creative_templates WHERE ${where.join(' AND ')}`, ...args))?.n ?? 0;
    const rows = await all<CreativeTemplateRow>(c.env, `SELECT * FROM creative_templates WHERE ${where.join(' AND ')} ORDER BY position, key LIMIT ? OFFSET ?`, ...args, query.limit, query.cursor ?? 0);
    const items = await Promise.all(rows.map(adminTemplateDto));
    return c.json({ items, nextCursor: rows.length === query.limit ? String((query.cursor ?? 0) + query.limit) : null, total });
  });

  register(app, { method: 'get', path: '/admin/creative/templates/:key', summary: 'Template detail with version history and asset links', auth: 'admin' }, requireUser, read, async (c) => {
    const row = await creativeTemplateRow(c.env, c.req.param('key')!);
    if (!row) throw notFound();
    const versions = await all<{ id: string; version: number; note: string | null; created_by: string | null; created_at: number }>(c.env,
      'SELECT id,version,note,created_by,created_at FROM creative_template_versions WHERE template_key=? ORDER BY version DESC LIMIT 50', row.key);
    const assets = await all<{ id: string; asset_key: string; asset_id: string | null; kind: string; role: string; position: number }>(c.env,
      'SELECT id,asset_key,asset_id,kind,role,position FROM creative_template_assets WHERE template_key=? ORDER BY position', row.key);
    return c.json({
      ...(await adminTemplateDto(row)),
      versions: versions.map((v) => ({ id: v.id, version: v.version, note: v.note, createdBy: v.created_by, createdAt: v.created_at })),
      assets,
    });
  });

  register(app, { method: 'post', path: '/admin/creative/templates', summary: 'Create or update a draft template with structure validation, provenance/licence records and version snapshot', auth: 'admin', body: creativeTemplatePayloadSchema }, requireUser, manage, async (c) => {
    const input = await readBody(c, creativeTemplatePayloadSchema);
    if (input.document !== undefined) {
      const validated = normalizeCreativeDocument(input.document, { title: input.title, kind: 'scrapbook' });
      if (validated.issues.length > 6) throw new ApiError(400, 'validation_failed', `Template layout has too many validation issues: ${validated.issues.slice(0, 4).join('; ')}`);
    }
    if (!input.licensing.provenance.trim() || !input.licensing.license.trim()) throw new ApiError(400, 'validation_failed', 'Record provenance and licence before saving a template');
    if (input.publicationStatus === 'published' && !input.licensing.provenance.trim()) throw new ApiError(400, 'validation_failed', 'Record provenance before publishing');
    if (input.category === 'film' && input.engine.kind !== 'film') throw new ApiError(400, 'validation_failed', 'Film templates need a film engine descriptor');
    const existing = await creativeTemplateRow(c.env, input.key);
    if (existing?.publication_status === 'published') await snapshotTemplate(c.env, existing.key, existing.version, templateSnapshot(existing), c.get('userId'), 'Snapshot before draft edit');
    const version = (existing?.version ?? 0) + 1;
    const now = Date.now(); const position = input.position ?? (existing?.position ?? ((await first<{ n: number }>(c.env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM creative_templates'))?.n ?? 0));
    const engine = input.document !== undefined
      ? { ...input.engine, document: normalizeCreativeDocument(input.document, { title: input.title, kind: 'scrapbook' }).document }
      : input.engine;
    await run(c.env, `INSERT INTO creative_templates (key,category,collection,version,title,description,tags,supported_dimensions,supported_media_types,editable_placeholders,required_assets,optional_assets,typography,color_palette,layout_constraints,animation,preview,licensing,publication_status,entitlement,engine,position,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(key) DO UPDATE SET category=excluded.category, collection=excluded.collection, version=excluded.version, title=excluded.title, description=excluded.description,
        tags=excluded.tags, supported_dimensions=excluded.supported_dimensions, supported_media_types=excluded.supported_media_types, editable_placeholders=excluded.editable_placeholders,
        required_assets=excluded.required_assets, optional_assets=excluded.optional_assets, typography=excluded.typography, color_palette=excluded.color_palette,
        layout_constraints=excluded.layout_constraints, animation=excluded.animation, preview=excluded.preview, licensing=excluded.licensing,
        publication_status=excluded.publication_status, entitlement=excluded.entitlement, engine=excluded.engine, position=excluded.position, updated_at=excluded.updated_at`,
      input.key, input.category, input.collection, version, input.title, input.description, JSON.stringify(input.tags), JSON.stringify(input.supportedDimensions),
      JSON.stringify(input.supportedMediaTypes), JSON.stringify(input.editablePlaceholders), JSON.stringify(input.requiredAssets), JSON.stringify(input.optionalAssets),
      JSON.stringify(input.typography), JSON.stringify(input.colorPalette), JSON.stringify(input.layoutConstraints), JSON.stringify(input.animation),
      JSON.stringify(input.preview), JSON.stringify({ ...input.licensing, entitlement: input.entitlement }), input.publicationStatus, input.entitlement,
      JSON.stringify(engine), position, now, now);
    // Keep asset links in sync with required/optional asset keys.
    const assetRows = await all<{ id: string; kind: string; key: string }>(c.env, 'SELECT id,kind,key FROM memories_asset_library');
    const assetByKey = new Map<string, { id: string; kind: string }>();
    for (const a of assetRows) { assetByKey.set(a.id, a); assetByKey.set(a.key, a); assetByKey.set(`${a.kind}:${a.key}`, a); }
    await run(c.env, 'DELETE FROM creative_template_assets WHERE template_key=?', input.key);
    let pos = 0;
    for (const [role, list] of [['required', input.requiredAssets], ['optional', input.optionalAssets]] as const) {
      for (const key of [...new Set(list)]) {
        const found = assetByKey.get(key) ?? assetByKey.get(key.replace(/^creative:[^:]+:/, ''));
        await run(c.env, 'INSERT OR IGNORE INTO creative_template_assets (id,template_key,asset_key,asset_id,kind,role,position) VALUES (?,?,?,?,?,?,?)',
          uid(), input.key, key.slice(0, 120), found?.id ?? null, found?.kind ?? 'decorative', role, pos++);
      }
    }
    const saved = (await creativeTemplateRow(c.env, input.key))!;
    await snapshotTemplate(c.env, saved.key, saved.version, templateSnapshot(saved), c.get('userId'), existing ? `Saved version ${version}` : 'Initial version');
    await audit(c.env, c.get('userId'), 'creative.template.save', 'creative_template', saved.key).run();
    return c.json({ ...(await adminTemplateDto(saved)), version }, 201);
  });

  register(app, { method: 'post', path: '/admin/creative/templates/:key/status', summary: 'Publish, unpublish or archive a template (checks provenance/licence and records a version)', auth: 'admin', body: creativeTemplateStatusUpdateSchema }, requireUser, manage, async (c) => {
    const input = await readBody(c, creativeTemplateStatusUpdateSchema);
    const row = await creativeTemplateRow(c.env, c.req.param('key')!);
    if (!row) throw notFound();
    const def = templateDefFromRow(row);
    if (input.status === 'published' && (!def.licensing.provenance.trim() || !def.licensing.license.trim())) throw new ApiError(400, 'validation_failed', 'Record provenance and licence before publishing');
    const nextVersion = row.version + 1;
    const updatedRow: CreativeTemplateRow = { ...row, publication_status: input.status, version: nextVersion, updated_at: Date.now() };
    await run(c.env, 'UPDATE creative_templates SET publication_status=?, version=?, updated_at=? WHERE key=?', input.status, nextVersion, updatedRow.updated_at, row.key);
    await snapshotTemplate(c.env, row.key, nextVersion, templateSnapshot(updatedRow), c.get('userId'), input.note || `Status ${input.status}`);
    await audit(c.env, c.get('userId'), `creative.template.${input.status}`, 'creative_template', row.key).run();
    return c.json({ ...(await adminTemplateDto(updatedRow)), version: nextVersion });
  });

  register(app, { method: 'post', path: '/admin/creative/templates/:key/rollback', summary: 'Rollback a template to a stored version as a new draft version (history preserved)', auth: 'admin', body: creativeTemplateRollbackSchema }, requireUser, manage, async (c) => {
    const input = await readBody(c, creativeTemplateRollbackSchema);
    const row = await creativeTemplateRow(c.env, c.req.param('key')!);
    if (!row) throw notFound();
    const stored = await first<{ snapshot: string }>(c.env, 'SELECT snapshot FROM creative_template_versions WHERE template_key=? AND version=?', row.key, input.version);
    if (!stored) throw notFound();
    const snapshot = parseJson<CreativeTemplateDef | null>(stored.snapshot, null);
    if (!snapshot) throw new ApiError(400, 'invalid_version', 'This template snapshot cannot be read');
    const nextVersion = row.version + 1; const now = Date.now();
    const updatedRow: CreativeTemplateRow = {
      ...row, version: nextVersion, title: snapshot.title, description: snapshot.description, category: snapshot.category, collection: snapshot.collection,
      tags: JSON.stringify(snapshot.tags), supported_dimensions: JSON.stringify(snapshot.supportedDimensions), supported_media_types: JSON.stringify(snapshot.supportedMediaTypes),
      editable_placeholders: JSON.stringify(snapshot.editablePlaceholders), required_assets: JSON.stringify(snapshot.requiredAssets), optional_assets: JSON.stringify(snapshot.optionalAssets),
      typography: JSON.stringify(snapshot.typography), color_palette: JSON.stringify(snapshot.colorPalette), layout_constraints: JSON.stringify(snapshot.layoutConstraints),
      animation: JSON.stringify(snapshot.animation), preview: JSON.stringify(snapshot.preview), licensing: JSON.stringify(snapshot.licensing), entitlement: snapshot.entitlement,
      engine: JSON.stringify(snapshot.engine), position: snapshot.position, publication_status: 'draft', updated_at: now,
    };
    await run(c.env, `UPDATE creative_templates SET version=?, category=?, collection=?, title=?, description=?, tags=?, supported_dimensions=?, supported_media_types=?, editable_placeholders=?,
      required_assets=?, optional_assets=?, typography=?, color_palette=?, layout_constraints=?, animation=?, preview=?, licensing=?, publication_status='draft', entitlement=?, engine=?, position=?, updated_at=? WHERE key=?`,
      nextVersion, updatedRow.category, updatedRow.collection, updatedRow.title, updatedRow.description, updatedRow.tags, updatedRow.supported_dimensions,
      updatedRow.supported_media_types, updatedRow.editable_placeholders, updatedRow.required_assets, updatedRow.optional_assets, updatedRow.typography, updatedRow.color_palette,
      updatedRow.layout_constraints, updatedRow.animation, updatedRow.preview, updatedRow.licensing, updatedRow.entitlement, updatedRow.engine, updatedRow.position, now, row.key);
    await snapshotTemplate(c.env, row.key, nextVersion, snapshot, c.get('userId'), `Rolled back from v${input.version}`);
    await audit(c.env, c.get('userId'), 'creative.template.rollback', 'creative_template', row.key).run();
    return c.json({ ...(await adminTemplateDto(updatedRow)), version: nextVersion });
  });

  register(app, { method: 'get', path: '/admin/creative/templates/:key/preview', summary: 'Preview a template with synthetic demonstration placeholders only', auth: 'admin' }, requireUser, read, async (c) => {
    const row = await creativeTemplateRow(c.env, c.req.param('key')!);
    if (!row) throw notFound();
    const def = templateDefFromRow(row);
    const inst = instantiateCreativeTemplateDef(def as CreativeTemplateDef, { title: 'Synthetic preview', mediaIds: [], text: { title: 'Synthetic preview', subtitle: 'Demonstration text', message: 'Demonstration message', date: '2026-01-01', names: 'A & B' } });
    return c.json({
      synthetic: true, notice: 'Preview uses synthetic placeholder content only — no private couple data is read.',
      template: { ...(await adminTemplateDto(row)), favorited: false }, document: inst.document, filmTemplateKey: inst.filmTemplateKey, giftConfig: inst.giftConfig, annualConfig: inst.annualConfig,
    });
  });

  /* ---------------------------------------------------------------- Collections & assets ------ */
  register(app, { method: 'get', path: '/admin/creative/collections', summary: 'List decorative asset collections for curation', auth: 'admin' }, requireUser, read, async (c) => {
    const rows = await all<Record<string, unknown>>(c.env,
      'SELECT c.*, (SELECT COUNT(*) FROM creative_asset_collection_items i WHERE i.collection_id=c.id) AS asset_count FROM creative_asset_collections c ORDER BY c.position, c.name');
    return c.json({ items: rows.map((r) => creativeAssetCollectionDto(r, Number(r.asset_count ?? 0))) });
  });

  register(app, { method: 'put', path: '/admin/creative/collections', summary: 'Create or update an asset collection and its membership (audited)', auth: 'admin', body: adminCollectionSchema }, requireUser, manage, async (c) => {
    const input = await readBody(c, adminCollectionSchema);
    const existing = await first<{ id: string }>(c.env, 'SELECT id FROM creative_asset_collections WHERE key=?', input.key);
    const id = existing?.id ?? uid(); const now = Date.now();
    if (input.coverAssetId) {
      const cover = await first<{ id: string }>(c.env, 'SELECT id FROM memories_asset_library WHERE id=?', input.coverAssetId);
      if (!cover) throw new ApiError(400, 'validation_failed', 'Cover asset not found');
    }
    await run(c.env, `INSERT INTO creative_asset_collections (id,key,name,description,cover_asset_id,seasonal,status,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(key) DO UPDATE SET name=excluded.name, description=excluded.description, cover_asset_id=excluded.cover_asset_id, seasonal=excluded.seasonal, status=excluded.status, updated_at=excluded.updated_at`,
      id, input.key, input.name, input.description, input.coverAssetId ?? null, input.seasonal ? 1 : 0, input.status, input.position ?? 0, now, now);
    if (input.assetIds) {
      await run(c.env, 'DELETE FROM creative_asset_collection_items WHERE collection_id=?', id);
      let pos = 0;
      for (const assetId of [...new Set(input.assetIds)]) {
        const asset = await first<{ id: string }>(c.env, 'SELECT id FROM memories_asset_library WHERE id=?', assetId);
        if (!asset) throw new ApiError(400, 'validation_failed', `Asset ${assetId} not found`);
        await run(c.env, 'INSERT OR IGNORE INTO creative_asset_collection_items (collection_id,asset_id,position,created_at) VALUES (?,?,?,?)', id, asset.id, pos++, now);
      }
    }
    await audit(c.env, c.get('userId'), 'creative.collection.save', 'creative_asset_collection', id).run();
    const row = (await first<Record<string, unknown>>(c.env, 'SELECT * FROM creative_asset_collections WHERE id=?', id))!;
    const count = (await first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM creative_asset_collection_items WHERE collection_id=?', id))?.n ?? 0;
    return c.json(creativeAssetCollectionDto(row, count), existing ? 200 : 201);
  });

  register(app, { method: 'get', path: '/admin/creative/assets', summary: 'Search original decorative asset metadata for curation', auth: 'admin' }, requireUser, read, async (c) => {
    const query = validate(creativePaginationSchema.extend({ q: z.string().trim().max(120).optional(), kind: z.string().trim().max(50).optional(), status: z.enum(['draft', 'published', 'archived']).optional() }), c.req.query());
    const where: string[] = ['1=1']; const args: unknown[] = [];
    if (query.q?.trim()) { where.push("lower(name) LIKE ? ESCAPE '\\'"); args.push(`%${query.q.trim().toLowerCase().replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')}%`); }
    if (query.kind) { where.push('kind=?'); args.push(query.kind); }
    if (query.status) { where.push('status=?'); args.push(query.status); }
    const total = (await first<{ n: number }>(c.env, `SELECT COUNT(*) AS n FROM memories_asset_library WHERE ${where.join(' AND ')}`, ...args))?.n ?? 0;
    const rows = await all<Record<string, unknown>>(c.env, `SELECT * FROM memories_asset_library WHERE ${where.join(' AND ')} ORDER BY position, name LIMIT ? OFFSET ?`, ...args, query.limit, query.cursor ?? 0);
    return c.json({ items: rows.map((r) => creativeAssetDto(r, false)), nextCursor: rows.length === query.limit ? String((query.cursor ?? 0) + query.limit) : null, total });
  });

  register(app, { method: 'put', path: '/admin/creative/assets', summary: 'Create or update decorative asset metadata with provenance/licence records (audited)', auth: 'admin', body: adminAssetSchema }, requireUser, manage, async (c) => {
    const input = await readBody(c, adminAssetSchema);
    if (!input.provenance.trim() || !input.license.trim()) throw new ApiError(400, 'validation_failed', 'Record provenance and licence for every original asset');
    if (input.status === 'published' && !input.provenance.trim()) throw new ApiError(400, 'validation_failed', 'Record provenance before publishing');
    const existing = input.id ? await first<Record<string, unknown>>(c.env, 'SELECT * FROM memories_asset_library WHERE id=?', input.id) : await first<Record<string, unknown>>(c.env, 'SELECT * FROM memories_asset_library WHERE kind=? AND key=?', input.kind, input.key);
    const id = existing ? String(existing.id) : (input.id ?? `${input.kind}:${input.key}`);
    const version = existing ? Number(existing.version ?? 1) + 1 : 1; const now = Date.now();
    const data = { ...input.data, tags: Array.isArray(input.data.tags) ? input.data.tags : [input.kind, input.collection] };
    await run(c.env, `INSERT INTO memories_asset_library (id,kind,key,name,collection,description,data,premium,status,position,version,provenance,license,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(kind,key) DO UPDATE SET name=excluded.name, collection=excluded.collection, description=excluded.description, data=excluded.data, premium=excluded.premium,
        status=excluded.status, version=excluded.version, provenance=excluded.provenance, license=excluded.license, updated_at=excluded.updated_at`,
      id, input.kind, input.key, input.name, input.collection, input.description, JSON.stringify(data), input.premium ? 1 : 0, input.status,
      existing ? Number(existing.position ?? 0) : ((await first<{ n: number }>(c.env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM memories_asset_library'))?.n ?? 0),
      version, input.provenance, input.license, existing ? Number(existing.created_at ?? now) : now, now);
    await audit(c.env, c.get('userId'), 'creative.asset.save', 'memories_asset_library', id).run();
    const row = (await first<Record<string, unknown>>(c.env, 'SELECT * FROM memories_asset_library WHERE kind=? AND key=?', input.kind, input.key))!;
    return c.json({ ...creativeAssetDto(row, false, []), version }, existing ? 200 : 201);
  });
}
