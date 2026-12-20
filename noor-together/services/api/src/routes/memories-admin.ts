/** Memory content studio (admin). Templates, covers, decorative assets, export configs, storage entitlements,
 * versioning, rollback, provenance and audit. Never exposes private couple content. */
import { normalizePageDocument } from '@noor-together/memories';
import {
  memoryAdminAssetSchema, memoryAdminCoverSchema, memoryAdminSettingsSchema, memoryAdminStatusSchema, memoryAdminTemplateSchema,
} from '@noor-together/validation';
import type { Hono, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { all, audit, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';

async function snapshot(env: Env, resourceType: string, resourceId: string, version: number, data: unknown, userId: string, note?: string) {
  await run(env, 'INSERT INTO memory_admin_versions (id,resource_type,resource_id,version,snapshot,note,created_by,created_at) VALUES (?,?,?,?,?,?,?,?)',
    uid(), resourceType, resourceId, version, JSON.stringify(data), note ?? null, userId, Date.now());
}

async function readSetting<T>(env: Env, key: string, fallback: T): Promise<T> {
  const row = await first<{ value: string }>(env, 'SELECT value FROM memories_admin_settings WHERE key=?', key);
  if (!row) return fallback;
  try { return JSON.parse(row.value) as T; } catch { return fallback; }
}

async function writeSetting(env: Env, key: string, value: unknown, userId: string, note?: string) {
  const existing = await first<{ value: string; updated_at: number }>(env, 'SELECT value,updated_at FROM memories_admin_settings WHERE key=?', key);
  const versionRow = await first<{ n: number }>(env, 'SELECT COALESCE(MAX(version),0) AS n FROM memory_admin_versions WHERE resource_type=? AND resource_id=?', 'settings', key);
  if (existing) await snapshot(env, 'settings', key, versionRow?.n ?? 0, JSON.parse(existing.value), userId, note);
  const now = Date.now();
  await run(env, 'INSERT INTO memories_admin_settings (key,value,updated_by,updated_at) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_by=excluded.updated_by, updated_at=excluded.updated_at',
    key, JSON.stringify(value), userId, now);
  await snapshot(env, 'settings', key, (versionRow?.n ?? 0) + 1, value, userId, note);
  await audit(env, userId, `memories.settings.${key}`, 'memory_setting', key).run();
}

export function adminMemoriesRoutes(app: Hono<AppEnv>, permit: (permission: string) => MiddlewareHandler<AppEnv>) {
  const read = permit('content.read');
  const manage = permit('catalog.manage');

  register(app, { method: 'get', path: '/admin/memories/overview', summary: 'Memory platform aggregate counts (no private couple content)', auth: 'admin' }, requireUser, read, async (c) => {
    const [templates, covers, assets, exportsByStatus, storage] = await Promise.all([
      all<{ status: string; n: number }>(c.env, 'SELECT status, COUNT(*) AS n FROM scrapbook_templates GROUP BY status'),
      all<{ status: string; n: number }>(c.env, 'SELECT status, COUNT(*) AS n FROM scrapbook_covers GROUP BY status'),
      all<{ kind: string; status: string; n: number }>(c.env, 'SELECT kind,status,COUNT(*) AS n FROM memories_asset_library GROUP BY kind,status ORDER BY kind'),
      all<{ status: string; n: number }>(c.env, 'SELECT status, COUNT(*) AS n FROM memory_export_jobs GROUP BY status'),
      first<{ used: number; reserved: number; accounts: number }>(c.env, 'SELECT COALESCE(SUM(used_bytes),0) AS used, COALESCE(SUM(reserved_bytes),0) AS reserved, COUNT(*) AS accounts FROM storage_accounts'),
    ]);
    const storageConfig = await readSetting(c.env, 'storage_config', { freeBytes: 1073741824, plusBytes: 21474836480, readOnlyGraceDays: 30 });
    const exportConfig = await readSetting(c.env, 'export_config', {});
    const seasonal = await readSetting(c.env, 'seasonal_collections', ['ramadan_together', 'eid_celebrations']);
    return c.json({
      templates: Object.fromEntries(templates.map((r) => [r.status, r.n])), covers: Object.fromEntries(covers.map((r) => [r.status, r.n])),
      assets, exports: Object.fromEntries(exportsByStatus.map((r) => [r.status, r.n])),
      storage: { accounts: storage?.accounts ?? 0, usedBytes: storage?.used ?? 0, reservedBytes: storage?.reserved ?? 0, config: storageConfig },
      exportConfig, seasonalCollections: seasonal,
      privacy: 'Administrators can manage original templates and assets only. Private memories, media, scrapbooks, capsules and letters are never exposed to this dashboard.',
    });
  });

  /* ---------------------------------------------------------------- Templates ------ */
  register(app, { method: 'get', path: '/admin/memories/templates', summary: 'List original scrapbook page templates with provenance and version', auth: 'admin' }, requireUser, read, async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT key,collection,name,description,page_size,premium,status,version,position,provenance,license,updated_at FROM scrapbook_templates ORDER BY position LIMIT 500');
    return c.json({ items: rows });
  });

  register(app, { method: 'get', path: '/admin/memories/templates/:key', summary: 'One template with layout and version history', auth: 'admin' }, requireUser, read, async (c) => {
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM scrapbook_templates WHERE key=?', c.req.param('key'));
    if (!row) throw notFound();
    const versions = await all<{ version: number; note: string | null; created_at: number; created_by: string | null }>(c.env, 'SELECT version,note,created_at,created_by FROM memory_admin_versions WHERE resource_type=? AND resource_id=? ORDER BY version DESC LIMIT 20', 'template', c.req.param('key'));
    return c.json({ ...row, layout: JSON.parse(String(row.layout)), palette: JSON.parse(String(row.palette)), decorations: JSON.parse(String(row.decorations)), versions });
  });

  register(app, { method: 'post', path: '/admin/memories/templates', summary: 'Create or update a draft template with layout validation and version snapshot', auth: 'admin', body: memoryAdminTemplateSchema }, requireUser, manage, async (c) => {
    const input = await readBody(c, memoryAdminTemplateSchema);
    const { document, issues } = normalizePageDocument(input.layout);
    if (!document.elements.length) throw new ApiError(400, 'validation_failed', 'A template needs at least one element');
    if (issues.length > 4) throw new ApiError(400, 'validation_failed', 'The template layout has too many validation issues');
    const existing = await first<{ version: number }>(c.env, 'SELECT version FROM scrapbook_templates WHERE key=?', input.key);
    const version = (existing?.version ?? 0) + 1;
    const now = Date.now();
    if (existing) {
      const previous = await first<Record<string, unknown>>(c.env, 'SELECT * FROM scrapbook_templates WHERE key=?', input.key);
      await snapshot(c.env, 'template', input.key, existing.version, previous, c.get('userId'), 'Before update');
    }
    await run(c.env, `INSERT INTO scrapbook_templates (key,collection,category,name,description,page_size,layout,palette,decorations,premium,status,version,position,provenance,license,created_at,updated_at)
      VALUES (?,?,'page',?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(key) DO UPDATE SET collection=excluded.collection,name=excluded.name,description=excluded.description,page_size=excluded.page_size,layout=excluded.layout,
        palette=excluded.palette,decorations=excluded.decorations,premium=excluded.premium,status=excluded.status,version=excluded.version,
        provenance=excluded.provenance,license=excluded.license,updated_at=excluded.updated_at`,
      input.key, input.collection, input.name, input.description, input.pageSize, JSON.stringify(document), JSON.stringify(input.palette), JSON.stringify(input.decorations),
      input.premium ? 1 : 0, input.status, version, (await first<{ n: number }>(c.env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM scrapbook_templates'))?.n ?? 0,
      input.provenance, input.license, now, now);
    await snapshot(c.env, 'template', input.key, version, { ...input, layout: document }, c.get('userId'), 'Saved in content studio');
    await audit(c.env, c.get('userId'), 'memory.template.save', 'scrapbook_template', input.key).run();
    return c.json({ key: input.key, version, status: input.status, issues }, 201);
  });

  register(app, { method: 'post', path: '/admin/memories/templates/:key/status', summary: 'Publish, archive or return a template to draft (validates provenance)', auth: 'admin', body: memoryAdminStatusSchema }, requireUser, manage, async (c) => {
    const { status, note } = await readBody(c, memoryAdminStatusSchema);
    const row = await first<{ version: number; provenance: string; license: string }>(c.env, 'SELECT version,provenance,license FROM scrapbook_templates WHERE key=?', c.req.param('key'));
    if (!row) throw notFound();
    if (status === 'published' && (!row.provenance.trim() || !row.license.trim())) throw new ApiError(400, 'validation_failed', 'Record provenance and licence before publishing');
    await snapshot(c.env, 'template', c.req.param('key')!, row.version, await first(c.env, 'SELECT * FROM scrapbook_templates WHERE key=?', c.req.param('key')), c.get('userId'), note || `Status ${status}`);
    const nextVersion = row.version + 1;
    await run(c.env, 'UPDATE scrapbook_templates SET status=?, version=?, updated_at=? WHERE key=?', status, nextVersion, Date.now(), c.req.param('key'));
    await audit(c.env, c.get('userId'), `memory.template.${status}`, 'scrapbook_template', c.req.param('key')!).run();
    return c.json({ key: c.req.param('key'), status, version: nextVersion });
  });

  register(app, { method: 'post', path: '/admin/memories/templates/:key/rollback', summary: 'Rollback a template to a stored version (creates a new version)', auth: 'admin', body: z.object({ version: z.number().int().min(1) }) }, requireUser, manage, async (c) => {
    const { version } = await readBody(c, z.object({ version: z.number().int().min(1) }));
    const stored = await first<{ snapshot: string }>(c.env, 'SELECT snapshot FROM memory_admin_versions WHERE resource_type=? AND resource_id=? AND version=?', 'template', c.req.param('key'), version);
    if (!stored) throw notFound();
    const target = JSON.parse(stored.snapshot) as Record<string, unknown>;
    const current = await first<{ version: number }>(c.env, 'SELECT version FROM scrapbook_templates WHERE key=?', c.req.param('key'));
    if (!current) throw notFound();
    const layout = target.layout ? normalizePageDocument(typeof target.layout === 'string' ? JSON.parse(target.layout) : target.layout).document : null;
    await snapshot(c.env, 'template', c.req.param('key')!, current.version, await first(c.env, 'SELECT * FROM scrapbook_templates WHERE key=?', c.req.param('key')), c.get('userId'), `Rollback target v${version}`);
    const nextVersion = current.version + 1;
    await run(c.env, `UPDATE scrapbook_templates SET collection=COALESCE(?,collection), name=COALESCE(?,name), description=COALESCE(?,description), page_size=COALESCE(?,page_size),
      layout=COALESCE(?,layout), palette=COALESCE(?,palette), decorations=COALESCE(?,decorations), premium=COALESCE(?,premium), status=?, version=?, provenance=COALESCE(?,provenance), license=COALESCE(?,license), updated_at=? WHERE key=?`,
      (target.collection as string | undefined) ?? null, (target.name as string | undefined) ?? null, (target.description as string | undefined) ?? null, (target.page_size as string | undefined) ?? null,
      layout ? JSON.stringify(layout) : null, target.palette ? JSON.stringify(typeof target.palette === 'string' ? JSON.parse(target.palette) : target.palette) : null,
      target.decorations ? JSON.stringify(typeof target.decorations === 'string' ? JSON.parse(target.decorations) : target.decorations) : null,
      target.premium === undefined ? null : (target.premium ? 1 : 0), 'draft', nextVersion, (target.provenance as string | undefined) ?? null, (target.license as string | undefined) ?? null, Date.now(), c.req.param('key'));
    await audit(c.env, c.get('userId'), 'memory.template.rollback', 'scrapbook_template', c.req.param('key')!).run();
    return c.json({ key: c.req.param('key'), restoredFrom: version, version: nextVersion, status: 'draft' });
  });

  /* ---------------------------------------------------------------- Covers ------ */
  register(app, { method: 'get', path: '/admin/memories/covers', summary: 'List scrapbook covers', auth: 'admin' }, requireUser, read, async (c) => c.json({ items: await all(c.env, 'SELECT key,name,style,premium,status,version,position,provenance,license,updated_at FROM scrapbook_covers ORDER BY position LIMIT 200') }));

  register(app, { method: 'post', path: '/admin/memories/covers', summary: 'Create or update a cover template', auth: 'admin', body: memoryAdminCoverSchema }, requireUser, manage, async (c) => {
    const input = await readBody(c, memoryAdminCoverSchema);
    const existing = await first<{ version: number }>(c.env, 'SELECT version FROM scrapbook_covers WHERE key=?', input.key);
    const version = (existing?.version ?? 0) + 1;
    if (existing) await snapshot(c.env, 'cover', input.key, existing.version, await first(c.env, 'SELECT * FROM scrapbook_covers WHERE key=?', input.key), c.get('userId'), 'Before update');
    const now = Date.now();
    await run(c.env, `INSERT INTO scrapbook_covers (key,name,style,description,palette,pattern_key,texture_key,illustration_key,premium,status,version,position,provenance,license,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(key) DO UPDATE SET name=excluded.name,style=excluded.style,description=excluded.description,palette=excluded.palette,pattern_key=excluded.pattern_key,
        texture_key=excluded.texture_key,illustration_key=excluded.illustration_key,premium=excluded.premium,status=excluded.status,version=excluded.version,
        provenance=excluded.provenance,license=excluded.license,updated_at=excluded.updated_at`,
      input.key, input.name, input.style, input.description, JSON.stringify(input.palette), input.patternKey, input.textureKey, input.illustrationKey, input.premium ? 1 : 0, input.status, version,
      (await first<{ n: number }>(c.env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM scrapbook_covers'))?.n ?? 0, input.provenance, input.license, now, now);
    await snapshot(c.env, 'cover', input.key, version, input, c.get('userId'), 'Saved in content studio');
    await audit(c.env, c.get('userId'), 'memory.cover.save', 'scrapbook_cover', input.key).run();
    return c.json({ key: input.key, version, status: input.status }, 201);
  });

  register(app, { method: 'post', path: '/admin/memories/covers/:key/status', summary: 'Change cover publication status', auth: 'admin', body: memoryAdminStatusSchema }, requireUser, manage, async (c) => {
    const { status, note } = await readBody(c, memoryAdminStatusSchema);
    const row = await first<{ version: number }>(c.env, 'SELECT version FROM scrapbook_covers WHERE key=?', c.req.param('key'));
    if (!row) throw notFound();
    await snapshot(c.env, 'cover', c.req.param('key')!, row.version, await first(c.env, 'SELECT * FROM scrapbook_covers WHERE key=?', c.req.param('key')), c.get('userId'), note || `Status ${status}`);
    await run(c.env, 'UPDATE scrapbook_covers SET status=?, version=?, updated_at=? WHERE key=?', status, row.version + 1, Date.now(), c.req.param('key'));
    await audit(c.env, c.get('userId'), `memory.cover.${status}`, 'scrapbook_cover', c.req.param('key')!).run();
    return c.json({ key: c.req.param('key'), status, version: row.version + 1 });
  });

  register(app, { method: 'post', path: '/admin/memories/covers/:key/rollback', summary: 'Rollback a cover to a stored version', auth: 'admin', body: z.object({ version: z.number().int().min(1) }) }, requireUser, manage, async (c) => {
    const { version } = await readBody(c, z.object({ version: z.number().int().min(1) }));
    const stored = await first<{ snapshot: string }>(c.env, 'SELECT snapshot FROM memory_admin_versions WHERE resource_type=? AND resource_id=? AND version=?', 'cover', c.req.param('key'), version);
    if (!stored) throw notFound();
    const target = JSON.parse(stored.snapshot) as Record<string, unknown>;
    const current = await first<{ version: number }>(c.env, 'SELECT version FROM scrapbook_covers WHERE key=?', c.req.param('key'));
    if (!current) throw notFound();
    await snapshot(c.env, 'cover', c.req.param('key')!, current.version, await first(c.env, 'SELECT * FROM scrapbook_covers WHERE key=?', c.req.param('key')), c.get('userId'), `Rollback target v${version}`);
    await run(c.env, `UPDATE scrapbook_covers SET name=COALESCE(?,name), style=COALESCE(?,style), description=COALESCE(?,description), palette=COALESCE(?,palette), pattern_key=COALESCE(?,pattern_key),
      texture_key=COALESCE(?,texture_key), illustration_key=COALESCE(?,illustration_key), premium=COALESCE(?,premium), status='draft', version=?, provenance=COALESCE(?,provenance), license=COALESCE(?,license), updated_at=? WHERE key=?`,
      (target.name as string | undefined) ?? null, (target.style as string | undefined) ?? null, (target.description as string | undefined) ?? null,
      target.palette ? JSON.stringify(target.palette) : null, (target.pattern_key as string | undefined) ?? null, (target.texture_key as string | undefined) ?? null,
      (target.illustration_key as string | undefined) ?? null, target.premium === undefined ? null : (target.premium ? 1 : 0), current.version + 1,
      (target.provenance as string | undefined) ?? null, (target.license as string | undefined) ?? null, Date.now(), c.req.param('key'));
    await audit(c.env, c.get('userId'), 'memory.cover.rollback', 'scrapbook_cover', c.req.param('key')!).run();
    return c.json({ key: c.req.param('key'), restoredFrom: version, version: current.version + 1, status: 'draft' });
  });

  /* ---------------------------------------------------------------- Decorative asset library ------ */
  register(app, { method: 'get', path: '/admin/memories/assets', summary: 'List original decorative assets with provenance and licensing', auth: 'admin' }, requireUser, read, async (c) => {
    const query = validate(z.object({ kind: z.string().trim().max(40).optional(), limit: z.coerce.number().int().min(1).max(500).default(200) }), c.req.query());
    const where = ['1=1']; const args: unknown[] = [];
    if (query.kind) { where.push('kind=?'); args.push(query.kind); }
    const rows = await all<Record<string, unknown>>(c.env, `SELECT id,kind,key,name,collection,description,premium,status,position,version,provenance,license,updated_at FROM memories_asset_library WHERE ${where.join(' AND ')} ORDER BY kind,position LIMIT ?`, ...args, query.limit);
    return c.json({ items: rows });
  });

  register(app, { method: 'post', path: '/admin/memories/assets', summary: 'Create or update a decorative asset', auth: 'admin', body: memoryAdminAssetSchema }, requireUser, manage, async (c) => {
    const input = await readBody(c, memoryAdminAssetSchema);
    const id = `${input.kind}:${input.key}`;
    const existing = await first<{ version: number }>(c.env, 'SELECT version FROM memories_asset_library WHERE id=?', id);
    const version = (existing?.version ?? 0) + 1;
    if (existing) await snapshot(c.env, 'asset', id, existing.version, await first(c.env, 'SELECT * FROM memories_asset_library WHERE id=?', id), c.get('userId'), 'Before update');
    const now = Date.now();
    await run(c.env, `INSERT INTO memories_asset_library (id,kind,key,name,collection,description,data,premium,status,position,version,provenance,license,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name,collection=excluded.collection,description=excluded.description,data=excluded.data,premium=excluded.premium,
        status=excluded.status,version=excluded.version,provenance=excluded.provenance,license=excluded.license,updated_at=excluded.updated_at`,
      id, input.kind, input.key, input.name, input.collection, input.description, JSON.stringify(input.data), input.premium ? 1 : 0, input.status, version,
      (await first<{ n: number }>(c.env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM memories_asset_library'))?.n ?? 0, input.provenance, input.license, now, now);
    await snapshot(c.env, 'asset', id, version, input, c.get('userId'), 'Saved in content studio');
    await audit(c.env, c.get('userId'), 'memory.asset.save', 'memory_asset', id).run();
    return c.json({ id, version, status: input.status }, 201);
  });

  register(app, { method: 'post', path: '/admin/memories/assets/status', summary: 'Change decorative asset publication status', auth: 'admin', body: memoryAdminStatusSchema.extend({ kind: z.string().min(1).max(40), key: z.string().min(1).max(100) }) }, requireUser, manage, async (c) => {
    const input = await readBody(c, memoryAdminStatusSchema.extend({ kind: z.string().min(1).max(40), key: z.string().min(1).max(100) }));
    const id = `${input.kind}:${input.key}`;
    const row = await first<{ version: number }>(c.env, 'SELECT version FROM memories_asset_library WHERE id=?', id);
    if (!row) throw notFound();
    await snapshot(c.env, 'asset', id, row.version, await first(c.env, 'SELECT * FROM memories_asset_library WHERE id=?', id), c.get('userId'), input.note || `Status ${input.status}`);
    await run(c.env, 'UPDATE memories_asset_library SET status=?, version=?, updated_at=? WHERE id=?', input.status, row.version + 1, Date.now(), id);
    await audit(c.env, c.get('userId'), `memory.asset.${input.status}`, 'memory_asset', id).run();
    return c.json({ id, status: input.status, version: row.version + 1 });
  });

  register(app, { method: 'post', path: '/admin/memories/assets/rollback', summary: 'Rollback a decorative asset to a stored version', auth: 'admin', body: z.object({ kind: z.string().min(1).max(40), key: z.string().min(1).max(100), version: z.number().int().min(1) }) }, requireUser, manage, async (c) => {
    const input = await readBody(c, z.object({ kind: z.string().min(1).max(40), key: z.string().min(1).max(100), version: z.number().int().min(1) }));
    const id = `${input.kind}:${input.key}`;
    const stored = await first<{ snapshot: string }>(c.env, 'SELECT snapshot FROM memory_admin_versions WHERE resource_type=? AND resource_id=? AND version=?', 'asset', id, input.version);
    if (!stored) throw notFound();
    const target = JSON.parse(stored.snapshot) as Record<string, unknown>;
    const current = await first<{ version: number }>(c.env, 'SELECT version FROM memories_asset_library WHERE id=?', id);
    if (!current) throw notFound();
    await snapshot(c.env, 'asset', id, current.version, await first(c.env, 'SELECT * FROM memories_asset_library WHERE id=?', id), c.get('userId'), `Rollback target v${input.version}`);
    await run(c.env, `UPDATE memories_asset_library SET name=COALESCE(?,name), description=COALESCE(?,description), data=COALESCE(?,data), premium=COALESCE(?,premium), status='draft', version=?, provenance=COALESCE(?,provenance), license=COALESCE(?,license), updated_at=? WHERE id=?`,
      (target.name as string | undefined) ?? null, (target.description as string | undefined) ?? null, target.data ? JSON.stringify(target.data) : null,
      target.premium === undefined ? null : (target.premium ? 1 : 0), current.version + 1, (target.provenance as string | undefined) ?? null, (target.license as string | undefined) ?? null, Date.now(), id);
    await audit(c.env, c.get('userId'), 'memory.asset.rollback', 'memory_asset', id).run();
    return c.json({ id, restoredFrom: input.version, version: current.version + 1, status: 'draft' });
  });

  /* ---------------------------------------------------------------- Configuration & validation ------ */
  register(app, { method: 'get', path: '/admin/memories/settings', summary: 'Storage entitlements, export configuration and seasonal collections', auth: 'admin' }, requireUser, read, async (c) => {
    const [storage_config, export_config, seasonal_collections] = await Promise.all([
      readSetting(c.env, 'storage_config', { freeBytes: 1073741824, plusBytes: 21474836480, readOnlyGraceDays: 30 }),
      readSetting(c.env, 'export_config', { formats: ['png', 'jpeg', 'pdf', 'json', 'mp4'], onDeviceFilmRender: true, maxFilmDurationMs: 300000 }),
      readSetting(c.env, 'seasonal_collections', ['ramadan_together', 'eid_celebrations']),
    ]);
    return c.json({ storageConfig: storage_config, exportConfig: export_config, seasonalCollections: seasonal_collections });
  });

  register(app, { method: 'put', path: '/admin/memories/entitlements', summary: 'Configure shared storage entitlements (planning defaults; no live purchases)', auth: 'admin', body: memoryAdminSettingsSchema }, requireUser, manage, async (c) => {
    const input = await readBody(c, memoryAdminSettingsSchema);
    const current = await readSetting(c.env, 'storage_config', { freeBytes: 1073741824, plusBytes: 21474836480, readOnlyGraceDays: 30 });
    const next = {
      freeBytes: input.freeBytes ?? current.freeBytes, plusBytes: input.plusBytes ?? current.plusBytes, readOnlyGraceDays: input.readOnlyGraceDays ?? current.readOnlyGraceDays,
    };
    if (next.plusBytes < next.freeBytes) throw new ApiError(400, 'validation_failed', 'Plus storage must be at least the free allowance');
    await writeSetting(c.env, 'storage_config', next, c.get('userId'), input.templateVersionNote);
    return c.json({ storageConfig: next });
  });

  register(app, { method: 'put', path: '/admin/memories/export-config', summary: 'Configure export formats and limits', auth: 'admin', body: memoryAdminSettingsSchema }, requireUser, manage, async (c) => {
    const input = await readBody(c, memoryAdminSettingsSchema);
    const current = await readSetting(c.env, 'export_config', {});
    const next = { ...current, ...(input.exportConfig ?? {}) };
    await writeSetting(c.env, 'export_config', next, c.get('userId'), input.templateVersionNote);
    return c.json({ exportConfig: next });
  });

  register(app, { method: 'put', path: '/admin/memories/seasonal', summary: 'Configure seasonal collections', auth: 'admin', body: memoryAdminSettingsSchema }, requireUser, manage, async (c) => {
    const input = await readBody(c, memoryAdminSettingsSchema);
    const next = input.seasonalCollections ?? (await readSetting<string[]>(c.env, 'seasonal_collections', []));
    await writeSetting(c.env, 'seasonal_collections', next, c.get('userId'), input.templateVersionNote);
    return c.json({ seasonalCollections: next });
  });

  register(app, { method: 'post', path: '/admin/memories/validate-template', summary: 'Validate a structured template layout without saving it', auth: 'admin', body: z.object({ layout: z.unknown() }) }, requireUser, read, async (c) => {
    const { layout } = await readBody(c, z.object({ layout: z.unknown() }));
    const { document, issues } = normalizePageDocument(layout);
    return c.json({ valid: issues.length === 0 && document.elements.length > 0, elementCount: document.elements.length, backgroundKey: document.backgroundKey, issues });
  });
}
