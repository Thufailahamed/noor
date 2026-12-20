/** Creative Studio API: projects, documents, collaboration, templates, assets, folders, exports, print projects, digital gifts and interactive keepsakes. */
import {
  createBlankCreativeDocument, instantiateCreativeTemplateDef, normalizePrintSpec, planCreativeDocumentExport,
  printGeometry, validatePrintProject, giftArchetype, validateGiftAssembly, type CreativeDocument, type CreativeTemplateDef, type PrintSpec,
} from '@noor-together/creative';
import {
  creativeAssetListQuerySchema, creativeCommentCreateSchema, creativeDocumentSaveSchema, creativeEditSessionSchema, creativeExportCreateSchema, creativeExportFinalizeSchema,
  creativeExportListQuerySchema, creativeFolderCreateSchema, creativeFolderUpdateSchema, creativeGiftCreateSchema, creativeGiftListQuerySchema, creativeGiftSendSchema,
  creativeGiftUpdateSchema, creativePageCreateSchema, creativePageReorderSchema, creativePageSaveSchema, creativeProjectCreateSchema, creativeProjectDeleteSchema,
  creativeProjectListQuerySchema, creativeProjectUpdateSchema, creativePaginationSchema, creativeTemplateListQuerySchema, creativeTemplatePayloadSchema,
  creativeVersionListQuerySchema, creativeVersionRestoreSchema, printProjectCreateSchema, printProjectUpdateSchema,
} from '@noor-together/validation';
import type {
  CreativeCommentDto, CreativeExportDto, CreativeProjectDetailDto, CreativeTemplateDto, CreativeVersionDto, DigitalGiftDto, PrintProjectDto,
} from '@noor-together/types';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { idempotent } from '../lib/idempotency';
import { register } from '../lib/router';
import { accountExportBytes, assertAttachableMedia, getMediaRow, memoryRowForUser, recomputeMediaAccess, removeMediaReference } from '../lib/memories';
import {
  assembleCreativePdfFromMedia, buildCreativeManifest, canDeleteCreativeProject, canEditCreativeProject, canViewCreativeProject, creativeAssetCollectionDto, creativeAssetDto,
  creativeCommentDto, creativeDocumentForProject, creativeEditSessionDto, creativeExportDto, creativeExportDto as exportDto, creativeExportJobDto, creativeFolderDto,
  creativePageDto, creativeProjectDetailDto, creativeProjectRowForUser, creativeProjectSummaryDto, creativeTemplateRow, creativeVersionDetailDto, creativeVersionDto,
  deliverDueGifts, digitalGiftDto, exportOptions, exportVisibilityForShared, folderRowForUser, giftItemList, parseJson, prepareDocument, printProjectDto,
  printProjectRowForUser, printSpecFromInput, projectIsShared, recordCreativeVersion, removeCreativeProjectReferences, removeGiftMediaReferences, restoreCreativeVersion,
  saveCreativeProjectDocument, saveCreativeProjectPage, addCreativeProjectPage, removeCreativeProjectPage, reorderCreativeProjectPages, scheduledGiftDto, storeCreativeExport,
  syncGiftMediaReferences, templateDefFromRow, validateDocumentReferences, validateGiftItems,
  type CreativeExportJobRow, type CreativeExportRow, type CreativeFolderRow, type CreativeProjectRow, type CreativeTemplateRow, type CreativeVersionRow, type DigitalGiftRow,
  type PrintProjectRow, type ScheduledGiftRow, type CreativeDocumentRow,
} from '../lib/creative';
import { createCreativeProject } from '../lib/creative';

const INSTANTIATE_SCHEMA = z.object({
  title: z.string().trim().max(160).optional(),
  mediaIds: z.array(z.string().min(1).max(64)).max(60).optional(),
  text: z.object({ title: z.string().trim().max(160).optional(), subtitle: z.string().trim().max(300).optional(), message: z.string().trim().max(2000).optional(), date: z.string().trim().max(80).optional(), names: z.string().trim().max(160).optional() }).optional(),
  width: z.number().int().min(64).max(20000).optional(),
  height: z.number().int().min(64).max(20000).optional(),
});

const escapeLike = (value: string) => value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');

async function eligibleTemplate(env: Env, key: string): Promise<CreativeTemplateRow> {
  const row = await creativeTemplateRow(env, key);
  if (!row || row.publication_status !== 'published') throw notFound();
  return row;
}

async function favoriteTemplateKeys(env: Env, userId: string, keys: string[]): Promise<Set<string>> {
  if (!keys.length) return new Set();
  const rows = await all<{ template_key: string }>(env, `SELECT template_key FROM creative_template_favorites WHERE user_id=? AND template_key IN (${keys.map(() => '?').join(',')})`, userId, ...keys);
  return new Set(rows.map((r) => r.template_key));
}

function templateDtoWithFavorite(row: CreativeTemplateRow, favorited: boolean): CreativeTemplateDto {
  return { ...templateDefFromRow(row), favorited };
}

async function favoriteAssetIds(env: Env, userId: string, assetIds: string[]): Promise<Set<string>> {
  if (!assetIds.length) return new Set();
  const rows = await all<{ asset_id: string }>(env, `SELECT asset_id FROM creative_asset_favorites WHERE user_id=? AND asset_id IN (${assetIds.map(() => '?').join(',')})`, userId, ...assetIds);
  return new Set(rows.map((r) => r.asset_id));
}

async function collectionsForAssets(env: Env, assetIds: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!assetIds.length) return out;
  const rows = await all<{ asset_id: string; key: string }>(env,
    `SELECT ci.asset_id, c.key FROM creative_asset_collection_items ci JOIN creative_asset_collections c ON c.id=ci.collection_id
     WHERE c.status='published' AND ci.asset_id IN (${assetIds.map(() => '?').join(',')})`, ...assetIds);
  for (const row of rows) out.set(row.asset_id, [...(out.get(row.asset_id) ?? []), row.key]);
  return out;
}

async function releaseGiftMedia(env: Env, giftId: string): Promise<void> {
  const refs = await all<{ media_id: string }>(env, "SELECT media_id FROM media_references WHERE ref_type='gift' AND ref_id=?", giftId);
  await run(env, "DELETE FROM media_references WHERE ref_type='gift' AND ref_id=?", giftId);
  for (const ref of refs) await recomputeMediaAccess(env, ref.media_id);
}

async function recomputeProjectMedia(env: Env, projectId: string): Promise<void> {
  const refs = await all<{ media_id: string }>(env, "SELECT media_id FROM media_references WHERE ref_type='creative' AND ref_id=?", projectId);
  for (const ref of refs) await recomputeMediaAccess(env, ref.media_id);
}

async function exportJobRowForUser(env: Env, id: string, coupleId: string, userId: string): Promise<CreativeExportJobRow> {
  const row = await first<CreativeExportJobRow>(env, 'SELECT * FROM creative_export_jobs WHERE id=? AND couple_id=?', id, coupleId);
  if (!row) throw notFound();
  if (row.requested_by !== userId) {
    if (!row.project_id) throw notFound();
    const project = await first<CreativeProjectRow>(env, 'SELECT * FROM creative_projects WHERE id=? AND couple_id=?', row.project_id, coupleId);
    if (!project || !canViewCreativeProject(project, userId) || project.visibility !== 'shared' || project.status === 'deleted' || project.status === 'archived' || project.deleted_at) throw notFound();
  }
  return row;
}

async function completeJobWithArtifact(env: Env, job: CreativeExportJobRow, input: { bytes: Uint8Array; mime: string; extension: string; filename: string; title: string; format: CreativeExportDto['format']; pages: number; width: number | null; height: number | null; visibility: 'private' | 'couple'; resultPayload: Record<string, unknown> }): Promise<CreativeExportJobRow> {
  const stored = await storeCreativeExport(env, {
    coupleId: job.couple_id, userId: job.requested_by ?? (await first<{ user_id: string }>(env, "SELECT user_id FROM couple_members WHERE couple_id=? AND status='active' LIMIT 1", job.couple_id))!.user_id,
    jobId: job.id, bytes: input.bytes, mime: input.mime, extension: input.extension, filename: input.filename, visibility: input.visibility, kind: job.kind,
  });
  const now = Date.now();
  const exportId = uid();
  await run(env, `INSERT INTO creative_exports (id,job_id,couple_id,project_id,owner_id,title,format,mime,bytes,page_count,width,height,checksum,media_id,source_fingerprint,retention_until,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    exportId, job.id, job.couple_id, job.project_id, job.requested_by, input.title.slice(0, 160), input.format, input.mime, input.bytes.byteLength, Math.max(1, input.pages),
    input.width, input.height, stored.checksum, stored.mediaId, null, now + 30 * 86_400_000, now);
  await run(env, "UPDATE creative_export_jobs SET status='completed', progress=100, stage='completed', result_media_id=?, result_payload=?, error=NULL, completed_at=?, updated_at=? WHERE id=?",
    stored.mediaId, JSON.stringify({ ...input.resultPayload, mediaId: stored.mediaId, exportId, pageCount: input.pages }), now, now, job.id);
  if (job.project_id) await run(env, 'UPDATE creative_projects SET last_edited_by=COALESCE(last_edited_by,?), updated_at=? WHERE id=?', job.requested_by, now, job.project_id);
  if (job.requested_by) await track(env, 'creative_export_succeeded', job.requested_by, job.couple_id);
  await publish(env, job.couple_id, 'creative.export.updated', job.requested_by, { jobId: job.id, status: 'completed' });
  return (await first<CreativeExportJobRow>(env, 'SELECT * FROM creative_export_jobs WHERE id=?', job.id))!;
}

export function creativeRoutes(app: Hono<AppEnv>) {
  const couple = requireCouple();
  const paired = requireCouple(true);

  /* ================================================================ Templates ================================================================ */
  register(app, { method: 'get', path: '/creative/templates', summary: 'Discover published Creative Studio templates (search, category, collection, tag, favourites)', auth: 'couple' }, requireUser, couple, async (c) => {
    const query = validate(creativeTemplateListQuerySchema, c.req.query());
    const where = ["t.publication_status='published'"]; const args: unknown[] = [];
    if (query.q?.trim()) {
      const like = `%${escapeLike(query.q.trim().toLowerCase())}%`;
      where.push('(lower(t.title) LIKE ? ESCAPE \'\\\' OR lower(t.description) LIKE ? ESCAPE \'\\\' OR lower(t.collection) LIKE ? ESCAPE \'\\\')');
      args.push(like, like, like);
    }
    if (query.category) { where.push('t.category=?'); args.push(query.category); }
    if (query.collection) { where.push('t.collection=?'); args.push(query.collection); }
    if (query.tag) { where.push('lower(t.tags) LIKE ?'); args.push(`%"${query.tag.toLowerCase()}%"`); }
    if (query.premium === '1') where.push("t.entitlement='plus_future'");
    if (query.favorite === '1') { where.push('EXISTS (SELECT 1 FROM creative_template_favorites f WHERE f.template_key=t.key AND f.user_id=?)'); args.push(c.get('userId')); }
    const whereSql = where.join(' AND ');
    const total = (await first<{ n: number }>(c.env, `SELECT COUNT(*) AS n FROM creative_templates t WHERE ${whereSql}`, ...args))?.n ?? 0;
    const order = query.sort === 'title' ? 't.title ASC, t.key ASC' : query.sort === 'recent' ? 't.updated_at DESC, t.position ASC' : 't.position ASC';
    const rows = await all<CreativeTemplateRow>(c.env, `SELECT t.* FROM creative_templates t WHERE ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`, ...args, query.limit, query.cursor ?? 0);
    const favs = await favoriteTemplateKeys(c.env, c.get('userId'), rows.map((r) => r.key));
    const categories = await all<{ category: string; n: number }>(c.env, "SELECT category, COUNT(*) AS n FROM creative_templates WHERE publication_status='published' GROUP BY category");
    return c.json({
      items: rows.map((r) => templateDtoWithFavorite(r, favs.has(r.key))), nextCursor: rows.length === query.limit ? String((query.cursor ?? 0) + query.limit) : null,
      total, categories: Object.fromEntries(categories.map((x) => [x.category, x.n])),
    });
  });

  register(app, { method: 'get', path: '/creative/templates/:key', summary: 'One published template with metadata and licence', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await eligibleTemplate(c.env, c.req.param('key')!);
    const fav = await favoriteTemplateKeys(c.env, c.get('userId'), [row.key]);
    return c.json(templateDtoWithFavorite(row, fav.has(row.key)));
  });

  register(app, { method: 'post', path: '/creative/templates/:key/favorite', summary: 'Save a template to your favourites', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await eligibleTemplate(c.env, c.req.param('key')!);
    await run(c.env, 'INSERT OR IGNORE INTO creative_template_favorites (user_id,template_key,created_at) VALUES (?,?,?)', c.get('userId'), row.key, Date.now());
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/creative/templates/:key/favorite', summary: 'Remove a saved template', auth: 'couple' }, requireUser, couple, async (c) => {
    await run(c.env, 'DELETE FROM creative_template_favorites WHERE user_id=? AND template_key=?', c.get('userId'), c.req.param('key')!);
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/creative/templates/:key/instantiate', summary: 'Download a template definition and instantiate it without saving a project', auth: 'couple', body: INSTANTIATE_SCHEMA }, requireUser, couple, async (c) => {
    const input = await readBody(c, INSTANTIATE_SCHEMA);
    const row = await eligibleTemplate(c.env, c.req.param('key')!);
    for (const mediaId of input.mediaIds ?? []) await assertAttachableMedia(c.env, mediaId, c.get('coupleId'), c.get('userId'));
    const def = templateDefFromRow(row);
    const inst = instantiateCreativeTemplateDef(def as CreativeTemplateDef, {
      title: input.title, mediaIds: input.mediaIds, text: input.text, width: input.width, height: input.height,
    });
    const fav = await favoriteTemplateKeys(c.env, c.get('userId'), [row.key]);
    return c.json({ template: templateDtoWithFavorite(row, fav.has(row.key)), document: inst.document, filmTemplateKey: inst.filmTemplateKey, giftConfig: inst.giftConfig, annualConfig: inst.annualConfig });
  });

  /* ================================================================ Decorative assets ================================================================ */
  register(app, { method: 'get', path: '/creative/assets/collections', summary: 'Original creative asset collections for discovery', auth: 'couple' }, requireUser, couple, async (c) => {
    const rows = await all<Record<string, unknown>>(c.env,
      `SELECT c.*, (SELECT COUNT(*) FROM creative_asset_collection_items ci JOIN memories_asset_library a ON a.id=ci.asset_id WHERE ci.collection_id=c.id AND a.status='published') AS asset_count
       FROM creative_asset_collections c WHERE c.status='published' ORDER BY c.position, c.name`);
    return c.json({ items: rows.map((r) => creativeAssetCollectionDto(r, Number(r.asset_count ?? 0))) });
  });

  register(app, { method: 'get', path: '/creative/assets', summary: 'Search original decorative assets with favourites and collection membership', auth: 'couple' }, requireUser, couple, async (c) => {
    const query = validate(creativeAssetListQuerySchema, c.req.query());
    const where = ["a.status='published'"]; const args: unknown[] = [];
    if (query.q?.trim()) {
      const like = `%${escapeLike(query.q.trim().toLowerCase())}%`;
      where.push("(lower(a.name) LIKE ? ESCAPE '\\' OR lower(a.description) LIKE ? ESCAPE '\\' OR lower(a.key) LIKE ? ESCAPE '\\')");
      args.push(like, like, like);
    }
    if (query.kind) { where.push('a.kind=?'); args.push(query.kind); }
    if (query.collection) {
      where.push("(a.collection=? OR EXISTS (SELECT 1 FROM creative_asset_collections c JOIN creative_asset_collection_items ci ON ci.collection_id=c.id WHERE c.key=? AND c.status='published' AND ci.asset_id=a.id))");
      args.push(query.collection, query.collection);
    }
    if (query.favorite === '1') { where.push('EXISTS (SELECT 1 FROM creative_asset_favorites f WHERE f.asset_id=a.id AND f.user_id=?)'); args.push(c.get('userId')); }
    const total = (await first<{ n: number }>(c.env, `SELECT COUNT(*) AS n FROM memories_asset_library a WHERE ${where.join(' AND ')}`, ...args))?.n ?? 0;
    const rows = await all<Record<string, unknown>>(c.env, `SELECT a.* FROM memories_asset_library a WHERE ${where.join(' AND ')} ORDER BY a.position, a.name LIMIT ? OFFSET ?`, ...args, query.limit, query.cursor ?? 0);
    const ids = rows.map((r) => String(r.id));
    const [favs, collections] = await Promise.all([favoriteAssetIds(c.env, c.get('userId'), ids), collectionsForAssets(c.env, ids)]);
    return c.json({ items: rows.map((r) => creativeAssetDto(r, favs.has(String(r.id)), collections.get(String(r.id)) ?? [])), nextCursor: rows.length === query.limit ? String((query.cursor ?? 0) + query.limit) : null, total });
  });

  register(app, { method: 'post', path: '/creative/assets/:id/favorite', summary: 'Favourite a decorative asset', auth: 'couple' }, requireUser, couple, async (c) => {
    const asset = await first<{ id: string }>(c.env, "SELECT id FROM memories_asset_library WHERE id=? AND status='published'", c.req.param('id')!);
    if (!asset) throw notFound();
    await run(c.env, 'INSERT OR IGNORE INTO creative_asset_favorites (user_id,asset_id,created_at) VALUES (?,?,?)', c.get('userId'), asset.id, Date.now());
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/creative/assets/:id/favorite', summary: 'Remove a decorative asset favourite', auth: 'couple' }, requireUser, couple, async (c) => {
    await run(c.env, 'DELETE FROM creative_asset_favorites WHERE user_id=? AND asset_id=?', c.get('userId'), c.req.param('id')!);
    return c.body(null, 204);
  });

  /* ================================================================ Folders ================================================================ */
  register(app, { method: 'get', path: '/creative/folders', summary: 'Creative project folders (own and explicitly shared)', auth: 'couple' }, requireUser, couple, async (c) => {
    const rows = await all<CreativeFolderRow>(c.env, "SELECT * FROM creative_project_folders WHERE couple_id=? AND deleted_at IS NULL AND (owner_id=? OR visibility='shared') ORDER BY position, name", c.get('coupleId'), c.get('userId'));
    const items = await Promise.all(rows.map((row) => creativeFolderDto(c.env, row, c.get('userId'))));
    return c.json({ items });
  });

  register(app, { method: 'post', path: '/creative/folders', summary: 'Create a project folder', auth: 'couple', body: creativeFolderCreateSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, creativeFolderCreateSchema);
    const position = (await first<{ n: number }>(c.env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM creative_project_folders WHERE couple_id=? AND owner_id=?', c.get('coupleId'), c.get('userId')))?.n ?? 0;
    const id = uid(); const now = Date.now();
    await run(c.env, 'INSERT INTO creative_project_folders (id,couple_id,owner_id,name,color,visibility,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), c.get('userId'), input.name, input.color, input.visibility, position, now, now);
    const row = (await first<CreativeFolderRow>(c.env, 'SELECT * FROM creative_project_folders WHERE id=?', id))!;
    return c.json(await creativeFolderDto(c.env, row, c.get('userId')), 201);
  });

  register(app, { method: 'patch', path: '/creative/folders/:id', summary: 'Rename, recolour or share your folder', auth: 'couple', body: creativeFolderUpdateSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, creativeFolderUpdateSchema);
    const row = await folderRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'), true);
    const now = Date.now();
    await run(c.env, 'UPDATE creative_project_folders SET name=?, color=?, visibility=?, position=?, updated_at=? WHERE id=?',
      input.name ?? row.name, input.color ?? row.color, input.visibility ?? row.visibility, input.position ?? row.position, now, row.id);
    const updated = (await first<CreativeFolderRow>(c.env, 'SELECT * FROM creative_project_folders WHERE id=?', row.id))!;
    return c.json(await creativeFolderDto(c.env, updated, c.get('userId')));
  });

  register(app, { method: 'delete', path: '/creative/folders/:id', summary: 'Delete a folder without deleting its projects', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await folderRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'), true);
    const now = Date.now();
    await run(c.env, 'UPDATE creative_project_folders SET deleted_at=?, updated_at=? WHERE id=?', now, now, row.id);
    await run(c.env, 'UPDATE creative_projects SET folder_id=NULL, updated_at=? WHERE folder_id=? AND couple_id=?', now, row.id, c.get('coupleId'));
    return c.body(null, 204);
  });

  /* ================================================================ Projects ================================================================ */
  register(app, { method: 'get', path: '/creative/projects/deleted', summary: 'Your recently deleted creative projects (30 day recovery window)', auth: 'couple' }, requireUser, couple, async (c) => {
    const since = Date.now() - 30 * 86_400_000;
    const rows = await all<CreativeProjectRow>(c.env,
      `SELECT p.*, (SELECT fingerprint FROM creative_documents d WHERE d.project_id=p.id) AS document_fingerprint
       FROM creative_projects p WHERE p.couple_id=? AND p.owner_id=? AND p.deleted_at IS NOT NULL AND p.deleted_at>=? ORDER BY p.deleted_at DESC LIMIT 100`,
      c.get('coupleId'), c.get('userId'), since);
    return c.json({ items: rows.map((r) => creativeProjectSummaryDto(r, c.get('userId'))) });
  });

  register(app, { method: 'get', path: '/creative/projects', summary: 'List your creative projects with search, folders, status, favourites and visible shared projects', auth: 'couple' }, requireUser, couple, async (c) => {
    const query = validate(creativeProjectListQuerySchema, c.req.query());
    const where = ['p.couple_id=?', 'p.deleted_at IS NULL', "p.status<>'deleted'", "(p.owner_id=? OR (p.visibility='shared' AND p.status<>'archived'))"];
    const args: unknown[] = [c.get('coupleId'), c.get('userId')];
    if (query.q?.trim()) {
      const like = `%${escapeLike(query.q.trim().toLowerCase())}%`;
      where.push("(lower(p.title) LIKE ? ESCAPE '\\' OR lower(COALESCE(p.description,'')) LIKE ? ESCAPE '\\')");
      args.push(like, like);
    }
    if (query.kind) { where.push('p.kind=?'); args.push(query.kind); }
    if (query.status) {
      if (query.status !== 'all') { where.push('p.status=?'); args.push(query.status); }
    } else where.push("p.status<>'archived'");
    if (query.visibility) { where.push('p.visibility=?'); args.push(query.visibility); }
    if (query.folderId) { where.push('p.folder_id=?'); args.push(query.folderId); }
    if (query.favorite === '1') where.push('p.is_favorite=1');
    const whereSql = where.join(' AND ');
    const total = (await first<{ n: number }>(c.env, `SELECT COUNT(*) AS n FROM creative_projects p WHERE ${whereSql}`, ...args))?.n ?? 0;
    const order = query.sort === 'title' ? 'lower(p.title) ASC' : query.sort === 'created' ? 'p.created_at DESC' : query.sort === 'favorites' ? 'p.is_favorite DESC, p.updated_at DESC' : 'p.updated_at DESC';
    const rows = await all<CreativeProjectRow>(c.env,
      `SELECT p.*, (SELECT fingerprint FROM creative_documents d WHERE d.project_id=p.id) AS document_fingerprint,
        (SELECT status FROM creative_export_jobs j WHERE j.project_id=p.id ORDER BY j.created_at DESC LIMIT 1) AS latest_export_status
       FROM creative_projects p WHERE ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`, ...args, query.limit, query.cursor ?? 0);
    const userId = c.get('userId');
    const items = await Promise.all(rows.map(async (row) => {
      const summary = creativeProjectSummaryDto(row, userId);
      const latest = await first<CreativeExportRow>(c.env, 'SELECT * FROM creative_exports WHERE project_id=? ORDER BY created_at DESC LIMIT 1', row.id);
      return { ...summary, latestExport: latest ? creativeExportDto(latest) : null };
    }));
    return c.json({ items, nextCursor: rows.length === query.limit ? String((query.cursor ?? 0) + query.limit) : null, total });
  });

  register(app, { method: 'post', path: '/creative/projects', summary: 'Create a creative project from blank, template, photographs, memory, album, milestone or scrapbook with idempotency', auth: 'couple', body: creativeProjectCreateSchema }, requireUser, couple, idempotent, async (c) => {
    const input = await readBody(c, creativeProjectCreateSchema);
    const detail = await createCreativeProject(c.env, c.get('coupleId'), c.get('userId'), c.get('partnerId'), input);
    const latest = await first<CreativeExportRow>(c.env, 'SELECT * FROM creative_exports WHERE project_id=? ORDER BY created_at DESC LIMIT 1', detail.id);
    return c.json({ ...detail, latestExport: latest ? creativeExportDto(latest) : null }, 201);
  });

  register(app, { method: 'get', path: '/creative/projects/:id', summary: 'Creative project detail with normalized document, pages, comments and latest version', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await creativeProjectDetailDto(c.env, row, c.get('userId')));
  });

  register(app, { method: 'patch', path: '/creative/projects/:id', summary: 'Rename, organise, favourite, complete, archive, share or revoke a project', auth: 'couple', body: creativeProjectUpdateSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, creativeProjectUpdateSchema);
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const owner = row.owner_id === c.get('userId');
    if (!owner && !canEditCreativeProject(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot edit this project');
    if ((input.visibility !== undefined || input.status !== undefined || input.folderId !== undefined) && !owner) throw new ApiError(403, 'forbidden', 'Only the owner can change sharing, archive state or folder');
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This project changed on another device.');
    if (input.folderId) await folderRowForUser(c.env, input.folderId, c.get('coupleId'), c.get('userId'));
    if (input.coverMediaId) await assertAttachableMedia(c.env, input.coverMediaId, c.get('coupleId'), c.get('userId'));
    const now = Date.now();
    const nextStatus = input.status ?? row.status;
    let archivedAt = row.archived_at;
    let completedAt = row.completed_at;
    if (input.status === 'archived') archivedAt = row.archived_at ?? now;
    else if (input.status !== undefined) archivedAt = null;
    if (input.status === 'completed') completedAt = row.completed_at ?? now;
    else if (input.status !== undefined) completedAt = null;
    const nextVisibility = input.visibility ?? row.visibility;
    const title = input.title ?? row.title;
    await run(c.env, `UPDATE creative_projects SET title=?, description=?, category=?, status=?, visibility=?, is_favorite=?, folder_id=?, cover_media_id=?, archived_at=?, completed_at=?, version=version+1, last_edited_by=?, updated_at=? WHERE id=?`,
      title, input.description !== undefined ? input.description : row.description, input.category !== undefined ? input.category : row.category, nextStatus, nextVisibility,
      input.isFavorite !== undefined ? (input.isFavorite ? 1 : 0) : row.is_favorite, input.folderId !== undefined ? input.folderId : row.folder_id,
      input.coverMediaId !== undefined ? input.coverMediaId : row.cover_media_id, archivedAt, completedAt, c.get('userId'), now, row.id);
    if (title !== row.title || input.description !== undefined) {
      const current = await creativeDocumentForProject(c.env, row.id);
      if (current) {
        current.document.title = title; current.document.metadata.updatedAt = now;
        if (input.description !== undefined) current.document.metadata.description = input.description;
        await run(c.env, 'UPDATE creative_documents SET title=?, document=?, metadata=?, updated_at=? WHERE id=?', title, JSON.stringify(current.document), JSON.stringify(current.document.metadata), now, current.row.id);
      }
    }
    const leavesArchive = row.status === 'archived' && input.status !== undefined && String(input.status) !== 'archived';
    if (input.visibility !== undefined || input.status === 'archived' || leavesArchive) await recomputeProjectMedia(c.env, row.id);
    if (input.visibility !== undefined) {
      const partnerId = c.get('partnerId');
      if (nextVisibility === 'shared' && partnerId) {
        await run(c.env, 'INSERT INTO creative_project_members (project_id,user_id,role,invited_by,created_at) VALUES (?,?,?,?,?) ON CONFLICT(project_id,user_id) DO NOTHING', row.id, partnerId, 'editor', c.get('userId'), now);
      } else if (nextVisibility === 'private') {
        await run(c.env, "DELETE FROM creative_project_members WHERE project_id=? AND role<>'owner'", row.id);
      }
    }
    if (input.status === 'completed' && row.kind === 'scrapbook') await track(c.env, 'creative_scrapbook_completed', c.get('userId'), c.get('coupleId'));
    await publish(c.env, c.get('coupleId'), 'creative.project.updated', c.get('userId'), { projectId: row.id, status: nextStatus, visibility: nextVisibility });
    const saved = (await first<CreativeProjectRow>(c.env, 'SELECT * FROM creative_projects WHERE id=?', row.id))!;
    return c.json(await creativeProjectDetailDto(c.env, saved, c.get('userId')));
  });

  register(app, { method: 'post', path: '/creative/projects/:id/favorite', summary: 'Mark a project as favourite', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    await run(c.env, 'UPDATE creative_projects SET is_favorite=1, updated_at=? WHERE id=?', Date.now(), row.id);
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/creative/projects/:id', summary: 'Move a project to Recently Deleted or permanently delete it (owner only)', auth: 'couple', body: creativeProjectDeleteSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, creativeProjectDeleteSchema);
    const row = await first<CreativeProjectRow>(c.env, 'SELECT * FROM creative_projects WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.owner_id !== c.get('userId')) { if (!canViewCreativeProject(row, c.get('userId'))) throw notFound(); throw new ApiError(403, 'forbidden', 'Only the owner can delete this project'); }
    if (input.permanent) {
      await removeCreativeProjectReferences(c.env, row.id);
      await run(c.env, 'DELETE FROM creative_projects WHERE id=? AND couple_id=? AND owner_id=?', row.id, c.get('coupleId'), c.get('userId'));
      return c.body(null, 204);
    }
    const now = Date.now();
    await run(c.env, "UPDATE creative_projects SET deleted_at=COALESCE(deleted_at,?), status='deleted', archived_at=COALESCE(archived_at,?), version=version+1, updated_at=? WHERE id=?", now, now, now, row.id);
    await recomputeProjectMedia(c.env, row.id);
    await publish(c.env, c.get('coupleId'), 'creative.project.updated', c.get('userId'), { projectId: row.id, status: 'deleted' });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/creative/projects/:id/restore', summary: 'Restore a project from Recently Deleted', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await first<CreativeProjectRow>(c.env, 'SELECT * FROM creative_projects WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row || row.owner_id !== c.get('userId')) throw notFound();
    if (!row.deleted_at) throw new ApiError(409, 'not_deleted', 'This project is not deleted');
    if (row.deleted_at < Date.now() - 30 * 86_400_000) throw new ApiError(410, 'restore_expired', 'This project is past the 30 day recovery window');
    const now = Date.now();
    await run(c.env, "UPDATE creative_projects SET deleted_at=NULL, status='active', archived_at=NULL, version=version+1, updated_at=? WHERE id=?", now, row.id);
    await recomputeProjectMedia(c.env, row.id);
    await publish(c.env, c.get('coupleId'), 'creative.project.updated', c.get('userId'), { projectId: row.id, status: 'active' });
    const saved = (await first<CreativeProjectRow>(c.env, 'SELECT * FROM creative_projects WHERE id=?', row.id))!;
    return c.json(await creativeProjectDetailDto(c.env, saved, c.get('userId')));
  });

  /* ================================================================ Documents, pages and collaboration ================================================================ */
  register(app, { method: 'put', path: '/creative/projects/:id/document', summary: 'Save the full normalized creative document with optimistic versioning and automatic version snapshot', auth: 'couple', body: creativeDocumentSaveSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, creativeDocumentSaveSchema);
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const result = await saveCreativeProjectDocument(c.env, row, c.get('userId'), input);
    await publish(c.env, c.get('coupleId'), 'creative.project.updated', c.get('userId'), { projectId: row.id, version: result.version });
    return c.json(result);
  });

  register(app, { method: 'post', path: '/creative/projects/:id/pages', summary: 'Add a blank, templated or supplied creative page', auth: 'couple', body: creativePageCreateSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, creativePageCreateSchema);
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await addCreativeProjectPage(c.env, row, c.get('userId'), input), 201);
  });

  register(app, { method: 'patch', path: '/creative/projects/:id/pages/:pageId', summary: 'Save one collaborative page with edit reservation, base version conflict detection and page version history', auth: 'couple', body: creativePageSaveSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, creativePageSaveSchema);
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const result = await saveCreativeProjectPage(c.env, row, c.req.param('pageId')!, c.get('userId'), input);
    await publish(c.env, c.get('coupleId'), 'creative.project.updated', c.get('userId'), { projectId: row.id, version: result.projectVersion });
    return c.json(result);
  });

  register(app, { method: 'delete', path: '/creative/projects/:id/pages/:pageId', summary: 'Delete a page while keeping at least one page and preserving original media', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await removeCreativeProjectPage(c.env, row, c.req.param('pageId')!, c.get('userId')));
  });

  register(app, { method: 'post', path: '/creative/projects/:id/pages/reorder', summary: 'Reorder creative pages', auth: 'couple', body: creativePageReorderSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, creativePageReorderSchema);
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await reorderCreativeProjectPages(c.env, row, input.pageIds, c.get('userId')));
  });

  register(app, { method: 'post', path: '/creative/projects/:id/pages/:pageId/edit-session', summary: 'Reserve a page for editing (2 minute lease; spouse can still read or save a local draft)', auth: 'couple', body: creativeEditSessionSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, creativeEditSessionSchema);
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!canEditCreativeProject(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot edit this project');
    const pageId = c.req.param('pageId')!;
    const page = await first<{ id: string; document_id: string; version: number }>(c.env, 'SELECT id,document_id,version FROM creative_pages WHERE id=? AND project_id=?', pageId, row.id);
    if (!page) throw notFound();
    const now = Date.now(); const expires = now + 2 * 60 * 1000;
    await run(c.env, 'UPDATE creative_edit_sessions SET released_at=expires_at WHERE page_id=? AND released_at IS NULL AND expires_at<=?', pageId, now);
    const active = await first<{ id: string; page_id: string; document_id: string; project_id: string; user_id: string; base_version: number; acquired_at: number; expires_at: number; released_at: number | null }>(c.env,
      'SELECT * FROM creative_edit_sessions WHERE page_id=? AND released_at IS NULL AND expires_at>?', pageId, now);
    if (active) {
      if (active.user_id !== c.get('userId')) throw new ApiError(409, 'page_locked', 'Your spouse is editing this page right now.');
      await run(c.env, 'UPDATE creative_edit_sessions SET expires_at=?, last_heartbeat_at=? WHERE id=?', expires, now, active.id);
      const refreshed = (await first<typeof active>(c.env, 'SELECT * FROM creative_edit_sessions WHERE id=?', active.id))!;
      return c.json(creativeEditSessionDto(refreshed));
    }
    const id = uid();
    try {
      await run(c.env, 'INSERT INTO creative_edit_sessions (id,page_id,document_id,project_id,couple_id,user_id,base_version,acquired_at,expires_at,last_heartbeat_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
        id, pageId, page.document_id, row.id, c.get('coupleId'), c.get('userId'), input.baseVersion ?? page.version, now, expires, now);
    } catch { throw new ApiError(409, 'page_locked', 'Your spouse is editing this page right now.'); }
    const created = (await first<{ id: string; page_id: string; document_id: string; project_id: string; user_id: string; base_version: number; acquired_at: number; expires_at: number }>(c.env, 'SELECT * FROM creative_edit_sessions WHERE id=?', id))!;
    return c.json(creativeEditSessionDto(created), 201);
  });

  register(app, { method: 'delete', path: '/creative/projects/:id/pages/:pageId/edit-session', summary: 'Release your edit reservation', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    await run(c.env, 'UPDATE creative_edit_sessions SET released_at=? WHERE page_id=? AND project_id=? AND user_id=? AND released_at IS NULL', Date.now(), c.req.param('pageId')!, row.id, c.get('userId'));
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/creative/projects/:id/pages/:pageId/versions', summary: 'Version history for one collaborative page', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const page = await first<{ id: string }>(c.env, 'SELECT id FROM creative_pages WHERE id=? AND project_id=?', c.req.param('pageId')!, row.id);
    if (!page) throw notFound();
    const rows = await all<CreativeVersionRow>(c.env, "SELECT * FROM creative_document_versions WHERE project_id=? AND page_id=? AND scope='page' ORDER BY created_at DESC, rowid DESC LIMIT 60", row.id, page.id);
    return c.json({ items: rows.map(creativeVersionDto) });
  });

  register(app, { method: 'get', path: '/creative/projects/:id/versions', summary: 'Creative document and page version history metadata', auth: 'couple' }, requireUser, couple, async (c) => {
    const query = validate(creativeVersionListQuerySchema, c.req.query());
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const where = ['project_id=?']; const args: unknown[] = [row.id];
    if (query.scope !== 'all') { where.push('scope=?'); args.push(query.scope); }
    if (query.pageId) { where.push('page_id=?'); args.push(query.pageId); }
    const rows = await all<CreativeVersionRow>(c.env, `SELECT * FROM creative_document_versions WHERE ${where.join(' AND ')} ORDER BY created_at DESC, rowid DESC LIMIT ?`, ...args, query.limit);
    return c.json({ items: rows.map(creativeVersionDto) });
  });

  register(app, { method: 'get', path: '/creative/projects/:id/versions/:versionId', summary: 'Preview one saved document or page version', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const version = await first<CreativeVersionRow>(c.env, 'SELECT * FROM creative_document_versions WHERE id=? AND project_id=?', c.req.param('versionId')!, row.id);
    if (!version) throw notFound();
    return c.json(creativeVersionDetailDto(version));
  });

  register(app, { method: 'post', path: '/creative/projects/:id/versions/:versionId/restore', summary: 'Restore an earlier document or page version as a new version (history is never rewritten)', auth: 'couple', body: creativeVersionRestoreSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, creativeVersionRestoreSchema);
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const version = await first<CreativeVersionRow>(c.env, 'SELECT * FROM creative_document_versions WHERE id=? AND project_id=?', c.req.param('versionId')!, row.id);
    if (!version) throw notFound();
    const result = await restoreCreativeVersion(c.env, row, version, c.get('userId'), input.baseVersion);
    await publish(c.env, c.get('coupleId'), 'creative.project.updated', c.get('userId'), { projectId: row.id });
    return c.json(result);
  });

  register(app, { method: 'post', path: '/creative/projects/:id/versions/:versionId/duplicate', summary: 'Duplicate a saved previous version into a new private project (revalidates media/memory access)', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const version = await first<CreativeVersionRow>(c.env, 'SELECT * FROM creative_document_versions WHERE id=? AND project_id=?', c.req.param('versionId')!, row.id);
    if (!version) throw notFound();
    const snapshot = parseJson<CreativeDocument | null>(version.document, null);
    if (!snapshot) throw new ApiError(400, 'invalid_version', 'This version cannot be duplicated');
    const current = await creativeDocumentForProject(c.env, row.id);
    let document: CreativeDocument = snapshot;
    if (version.scope === 'page' && version.page_id) {
      const page = snapshot as unknown as CreativeDocument['pages'][number];
      const base = current?.document ?? createBlankCreativeDocument({ kind: row.kind, title: `${row.title} copy` });
      document = { ...base, pages: base.pages.map((p) => (p.id === version.page_id ? page : p)) };
    }
    const created = await createCreativeProject(c.env, c.get('coupleId'), c.get('userId'), c.get('partnerId'), {
      title: `${row.title} copy`.slice(0, 160), kind: row.kind, description: row.description, visibility: 'private', sourceType: 'project', sourceId: row.id,
      folderId: null, document,
    });
    return c.json(created, 201);
  });

  register(app, { method: 'get', path: '/creative/projects/:id/comments', summary: 'Collaborative comments on a shared project', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT * FROM creative_project_comments WHERE project_id=? AND deleted_at IS NULL ORDER BY created_at', row.id);
    return c.json({ items: rows.map((r) => creativeCommentDto(r, c.get('userId'))) });
  });

  register(app, { method: 'post', path: '/creative/projects/:id/comments', summary: 'Leave an optional private comment on a shared project or page', auth: 'couple', body: creativeCommentCreateSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, creativeCommentCreateSchema);
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!canEditCreativeProject(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot comment on this project');
    if (input.pageId) {
      const page = await first<{ id: string }>(c.env, 'SELECT id FROM creative_pages WHERE id=? AND project_id=?', input.pageId, row.id);
      if (!page) throw new ApiError(400, 'validation_failed', 'That page is not part of this project');
    }
    const id = uid(); const now = Date.now();
    await run(c.env, 'INSERT INTO creative_project_comments (id,project_id,page_id,couple_id,author_id,body,created_at) VALUES (?,?,?,?,?,?,?)',
      id, row.id, input.pageId ?? null, c.get('coupleId'), c.get('userId'), input.body, now);
    await publish(c.env, c.get('coupleId'), 'creative.comment.created', c.get('userId'), { projectId: row.id, commentId: id });
    const saved = (await first<Record<string, unknown>>(c.env, 'SELECT * FROM creative_project_comments WHERE id=?', id))!;
    return c.json(creativeCommentDto(saved, c.get('userId')), 201);
  });

  register(app, { method: 'post', path: '/creative/projects/:id/comments/:commentId/resolve', summary: 'Resolve a collaboration comment', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!canEditCreativeProject(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot resolve comments here');
    const res = await run(c.env, 'UPDATE creative_project_comments SET resolved_at=? WHERE id=? AND project_id=? AND deleted_at IS NULL', Date.now(), c.req.param('commentId')!, row.id);
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/creative/projects/:id/comments/:commentId', summary: 'Delete your comment (or any comment on a project you own)', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await creativeProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const comment = await first<{ id: string; author_id: string | null }>(c.env, 'SELECT id,author_id FROM creative_project_comments WHERE id=? AND project_id=? AND deleted_at IS NULL', c.req.param('commentId')!, row.id);
    if (!comment) throw notFound();
    if (comment.author_id !== c.get('userId') && row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'You cannot delete this comment');
    await run(c.env, 'UPDATE creative_project_comments SET deleted_at=? WHERE id=?', Date.now(), comment.id);
    return c.body(null, 204);
  });

  /* ================================================================ Exports ================================================================ */
  register(app, { method: 'get', path: '/creative/exports/artifacts', summary: 'Recent exported files you can access', auth: 'couple' }, requireUser, couple, async (c) => {
    const query = validate(z.object({ limit: z.coerce.number().int().min(1).max(60).default(30), projectId: z.string().trim().max(64).optional() }), c.req.query());
    const args: unknown[] = [c.get('userId'), c.get('coupleId')];
    let extra = '';
    if (query.projectId) { extra = ' AND e.project_id=?'; args.push(query.projectId); }
    const rows = await all<CreativeExportRow>(c.env,
      `SELECT e.* FROM creative_exports e WHERE (e.owner_id=? OR (e.project_id IS NOT NULL AND EXISTS (SELECT 1 FROM creative_projects p WHERE p.id=e.project_id AND p.couple_id=? AND p.visibility='shared' AND p.deleted_at IS NULL AND p.status NOT IN ('deleted','archived'))))${extra} ORDER BY e.created_at DESC LIMIT ?`,
      ...args, query.limit);
    return c.json({ items: rows.map(creativeExportDto) });
  });

  register(app, { method: 'get', path: '/creative/exports', summary: 'Your export jobs (including shared project exports you can access)', auth: 'couple' }, requireUser, couple, async (c) => {
    const query = validate(creativeExportListQuerySchema, c.req.query());
    const where = ['j.couple_id=?', "(j.requested_by=? OR (j.project_id IS NOT NULL AND EXISTS (SELECT 1 FROM creative_projects p WHERE p.id=j.project_id AND p.couple_id=? AND p.visibility='shared' AND p.deleted_at IS NULL AND p.status NOT IN ('deleted','archived'))))"];
    const args: unknown[] = [c.get('coupleId'), c.get('userId'), c.get('coupleId')];
    if (query.projectId) { where.push('j.project_id=?'); args.push(query.projectId); }
    if (query.status) { where.push('j.status=?'); args.push(query.status); }
    const rows = await all<CreativeExportJobRow>(c.env, `SELECT j.* FROM creative_export_jobs j WHERE ${where.join(' AND ')} ORDER BY j.created_at DESC LIMIT ?`, ...args, query.limit);
    return c.json({ items: rows.map(creativeExportJobDto) });
  });

  register(app, { method: 'post', path: '/creative/exports', summary: 'Create an export job; JSON and printable PDF-from-pages are assembled server-side, raster/video render on device', auth: 'couple', body: creativeExportCreateSchema }, requireUser, couple, idempotent, async (c) => {
    const input = await readBody(c, creativeExportCreateSchema);
    const userId = c.get('userId'); const coupleId = c.get('coupleId'); const now = Date.now();
    const projectScoped = ['collage', 'card', 'invitation', 'scrapbook_page', 'scrapbook_book', 'manifest', 'gift'].includes(input.kind);
    let project: CreativeProjectRow | null = null; let printProject: PrintProjectRow | null = null;
    let baseDocument: CreativeDocument | null = null; let shared = false; let title = input.title ?? 'Creative export';
    let printSpec: PrintSpec | null = null;
    if (projectScoped) {
      if (!input.projectId) throw new ApiError(400, 'validation_failed', 'projectId is required for this export kind');
      project = await creativeProjectRowForUser(c.env, input.projectId, coupleId, userId);
      const loaded = await creativeDocumentForProject(c.env, project.id);
      if (!loaded) throw notFound();
      baseDocument = loaded.document; title = input.title ?? project.title; shared = projectIsShared(project);
      if (input.format === 'mp4') throw new ApiError(400, 'unsupported_export', 'Use the Film Studio endpoint for MP4 exports');
    } else if (input.kind === 'print_project') {
      if (!input.printProjectId) throw new ApiError(400, 'validation_failed', 'printProjectId is required');
      printProject = await printProjectRowForUser(c.env, input.printProjectId, coupleId, userId);
      const p = printProject;
      const pSpec = normalizePrintSpec({ ...parseJson<Record<string, unknown>>(p.spec, {}), pageSizeKey: p.page_size_key, widthMm: p.width_mm, heightMm: p.height_mm, orientation: p.orientation, marginMm: p.margin_mm, bleedMm: p.bleed_mm, safeAreaMm: p.safe_area_mm, dpi: p.dpi, paperType: p.paper_type });
      printSpec = pSpec; title = input.title ?? p.title;
      shared = p.visibility === 'shared' && p.status !== 'archived';
      if (p.creative_project_id) { const cp = await first<CreativeProjectRow>(c.env, 'SELECT * FROM creative_projects WHERE id=? AND couple_id=?', p.creative_project_id, coupleId); if (cp && canViewCreativeProject(cp, userId)) { project = cp; baseDocument = (await creativeDocumentForProject(c.env, cp.id))?.document ?? null; } }
    } else if (input.kind === 'film') throw new ApiError(400, 'use_film_endpoint', 'Create film render jobs through the Film Studio endpoint');
    if (!['png', 'jpeg', 'pdf', 'json'].includes(input.format)) throw new ApiError(400, 'unsupported_export', 'That export format is not supported for this project');
    if (printProject && input.format === 'json') title = title;
    if ((input.format === 'pdf' || input.resolution === 'print') && !printSpec) {
      const aspect = input.aspect ?? String(baseDocument?.exportSettings.aspect ?? 'a4');
      printSpec = normalizePrintSpec({
        pageSizeKey: aspect === 'a4' || aspect === 'letter' ? aspect : 'custom', widthMm: aspect === 'a4' ? 210 : aspect === 'letter' ? 215.9 : 203.2,
        heightMm: aspect === 'a4' ? 297 : aspect === 'letter' ? 279.4 : aspect === '3:2' ? 152.4 : aspect === '1:1' ? 203.2 : 254,
        orientation: baseDocument && baseDocument.canvas.width > baseDocument.canvas.height ? 'landscape' : 'portrait', marginMm: 0, bleedMm: input.includeBleed ? 3 : 0, safeAreaMm: 4,
        dpi: input.dpi ?? 300, paperType: 'matte', colorMode: 'rgb', proofed: false,
      });
    }
    const pageMediaIds = input.pageMediaIds ?? [];
    for (const mediaId of pageMediaIds) {
      const asset = await getMediaRow(c.env, mediaId);
      if (!asset || asset.couple_id !== coupleId || asset.status !== 'available' || asset.owner_id !== userId) throw new ApiError(400, 'invalid_media', 'A rendered page is not available to you');
      if (asset.mime !== 'image/jpeg') throw new ApiError(400, 'unsupported_print_page', 'Rendered print pages must be JPEG images');
    }
    const pages = input.pages?.filter((n) => Number.isInteger(n) && n >= 0) ?? null;
    const options = {
      ...input.options, pages, aspect: input.aspect ?? null, dpi: input.dpi ?? printSpec?.dpi ?? null, quality: input.quality ?? null,
      includeBleed: Boolean(input.includeBleed), pageMediaIds, title, printProjectId: printProject?.id ?? null,
    };
    let planPayload: Record<string, unknown> = {};
    if (baseDocument) {
      const plan = planCreativeDocumentExport(baseDocument, {
        format: input.format as 'png' | 'jpeg' | 'pdf' | 'json', pages: pages ?? undefined, aspect: input.aspect, dpi: input.dpi,
        quality: input.quality, includeBleed: input.includeBleed, resolution: input.resolution === '4k' ? '4k' : input.resolution === '720p' ? '720p' : input.resolution === 'print' ? 'print' : '1080p',
      }, { deviceAvailable: true });
      if (!plan.supported) throw new ApiError(400, 'unsupported_export', plan.notice);
      planPayload = { exportPlan: { format: plan.format, widthPx: plan.widthPx, heightPx: plan.heightPx, dpi: plan.dpi, pageCount: plan.pageCount, pageIds: plan.pageIds, printSpec: plan.printSpec, requiresDeviceRendering: plan.requiresDeviceRendering } };
    } else if (printSpec) {
      const geo = printGeometry(printSpec);
      planPayload = { exportPlan: { format: input.format, widthPx: geo.pixelWidth, heightPx: geo.pixelHeight, dpi: geo.effectiveDpi, pageCount: pages?.length ?? printProject?.page_count ?? 1, printSpec, requiresDeviceRendering: true } };
    }
    const id = uid();
    await run(c.env, `INSERT INTO creative_export_jobs (id,couple_id,project_id,requested_by,kind,format,resolution,options,status,progress,stage,result_payload,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,'processing',15,'awaiting_device_render',?,?,?)`,
      id, coupleId, project?.id ?? null, userId, input.kind, input.format, input.resolution ?? (input.format === 'pdf' ? 'print' : null), JSON.stringify(options), JSON.stringify(planPayload), now, now);
    let job = (await first<CreativeExportJobRow>(c.env, 'SELECT * FROM creative_export_jobs WHERE id=?', id))!;
    await publish(c.env, coupleId, 'creative.export.updated', userId, { jobId: id, status: 'processing' });

    if (input.format === 'json') {
      const manifest = baseDocument && project ? buildCreativeManifest(project, baseDocument) : printProject ? {
        kind: 'print_project_manifest', printProjectId: printProject.id, title, spec: printSpec, pageCount: pages?.length ?? printProject.page_count, geometry: printSpec ? printGeometry(printSpec) : null,
      } : { kind: 'creative_export_manifest', kindRequested: input.kind, options };
      const bytes = new TextEncoder().encode(JSON.stringify({ ...manifest, exportOptions: input.options }, null, 2));
      const result = await completeJobWithArtifact(c.env, job, {
        bytes, mime: 'application/json', extension: 'json', filename: `${(title || 'noor-design').replace(/[^a-z0-9_-]/gi, '_').slice(0, 60)}.json`,
        title, format: 'json', pages: pages?.length ?? 1, width: null, height: null, visibility: shared ? 'couple' : 'private', resultPayload: { kind: 'json_manifest' },
      });
      return c.json(creativeExportJobDto(result), 201);
    }
    if (input.format === 'pdf' && pageMediaIds.length > 0) {
      if (!printSpec) throw new ApiError(400, 'validation_failed', 'Print specification could not be resolved');
      const assembled = await assembleCreativePdfFromMedia(c.env, { coupleId, userId, pageMediaIds, spec: printSpec, title });
      const result = await completeJobWithArtifact(c.env, job, {
        bytes: assembled.bytes, mime: 'application/pdf', extension: 'pdf', filename: `${(title || 'noor-book').replace(/[^a-z0-9_-]/gi, '_').slice(0, 60)}.pdf`,
        title, format: 'pdf', pages: assembled.pageCount, width: assembled.widthPx, height: assembled.heightPx, visibility: shared ? 'couple' : 'private',
        resultPayload: { kind: 'print_pdf', dpi: printSpec.dpi, printSpec, notice: 'Raster page PDF prepared at the selected print DPI; no professional print certification is implied.' },
      });
      if (printProject) await run(c.env, "UPDATE print_projects SET status='exported', last_export_id=?, updated_at=? WHERE id=?", result.result_media_id ? parseJson<{ exportId?: string }>(result.result_payload, {}).exportId ?? null : null, Date.now(), printProject.id);
      return c.json(creativeExportJobDto(result), 201);
    }
    // Raster / device-rendered artifacts stay honestly in processing until the device uploads and finalizes them.
    job = (await first<CreativeExportJobRow>(c.env, 'SELECT * FROM creative_export_jobs WHERE id=?', id))!;
    return c.json(creativeExportJobDto(job), 201);
  });

  register(app, { method: 'get', path: '/creative/exports/:id', summary: 'One export job you can access', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await exportJobRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(creativeExportJobDto(row));
  });

  register(app, { method: 'post', path: '/creative/exports/:id/cancel', summary: 'Cancel a queued/processing export job', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await exportJobRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (row.requested_by !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the person who started this export can cancel it');
    if (row.status === 'completed') throw new ApiError(409, 'export_already_completed', 'This export already completed');
    const now = Date.now();
    await run(c.env, "UPDATE creative_export_jobs SET status='cancelled', stage='cancelled', updated_at=? WHERE id=? AND status IN ('queued','processing')", now, row.id);
    await publish(c.env, c.get('coupleId'), 'creative.export.updated', c.get('userId'), { jobId: row.id, status: 'cancelled' });
    return c.json(creativeExportJobDto((await first<CreativeExportJobRow>(c.env, 'SELECT * FROM creative_export_jobs WHERE id=?', row.id))!));
  });

  register(app, { method: 'post', path: '/creative/exports/:id/retry', summary: 'Retry a failed or cancelled export job', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await exportJobRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (row.requested_by !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the person who started this export can retry it');
    if (!['failed', 'cancelled'].includes(row.status)) throw new ApiError(409, 'invalid_transition', 'Only failed or cancelled exports can be retried');
    await run(c.env, "UPDATE creative_export_jobs SET status='queued', progress=0, stage='queued', error=NULL, updated_at=? WHERE id=?", Date.now(), row.id);
    await publish(c.env, c.get('coupleId'), 'creative.export.updated', c.get('userId'), { jobId: row.id, status: 'queued' });
    return c.json(creativeExportJobDto((await first<CreativeExportJobRow>(c.env, 'SELECT * FROM creative_export_jobs WHERE id=?', row.id))!));
  });

  register(app, { method: 'post', path: '/creative/exports/:id/complete', summary: 'Finalize a device-rendered export by attaching the uploaded artifact', auth: 'couple', body: creativeExportFinalizeSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, creativeExportFinalizeSchema);
    const row = await exportJobRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (row.requested_by !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the person who started this export can finalize it');
    if (row.status === 'completed') return c.json(creativeExportJobDto(row));
    if (['cancelled', 'failed'].includes(row.status) && !input.mediaId) throw new ApiError(409, 'invalid_transition', 'Retry a cancelled or failed export before completing it');
    if (!input.mediaId) throw new ApiError(400, 'validation_failed', 'Upload the rendered artifact first');
    const asset = await getMediaRow(c.env, input.mediaId);
    if (!asset || asset.couple_id !== c.get('coupleId') || asset.status !== 'available' || asset.owner_id !== c.get('userId')) throw new ApiError(400, 'invalid_media', 'That rendered file is not available to you');
    const expectedMime = row.format === 'pdf' ? 'application/pdf' : row.format === 'png' ? 'image/png' : row.format === 'jpeg' ? 'image/jpeg' : null;
    if (expectedMime && asset.mime !== expectedMime) throw new ApiError(400, 'invalid_media', `This export must be uploaded as ${expectedMime}`);
    const options = exportOptions(row);
    let shared = false;
    if (row.project_id) {
      const project = await first<CreativeProjectRow>(c.env, 'SELECT * FROM creative_projects WHERE id=? AND couple_id=?', row.project_id, c.get('coupleId'));
      shared = Boolean(project && canViewCreativeProject(project, c.get('userId')) && projectIsShared(project));
    }
    const now = Date.now(); const exportId = uid();
    const title = typeof options.title === 'string' ? options.title : 'Creative export';
    const pages = Array.isArray(options.pages) ? options.pages.length : Number((parseJson<Record<string, unknown>>(row.result_payload ?? '', {}).exportPlan as { pageCount?: number } | undefined)?.pageCount ?? 1);
    await run(c.env, `INSERT INTO creative_exports (id,job_id,couple_id,project_id,owner_id,title,format,mime,bytes,page_count,width,height,checksum,media_id,source_fingerprint,retention_until,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, exportId, row.id, row.couple_id, row.project_id, c.get('userId'), title.slice(0, 160), row.format, asset.mime, asset.bytes,
      Math.max(1, pages), input.width ?? asset.width ?? null, input.height ?? asset.height ?? null, asset.checksum, asset.id, input.resultPayload ? JSON.stringify(input.resultPayload) : null, now + 30 * 86_400_000, now);
    await run(c.env, "UPDATE creative_export_jobs SET status='completed', progress=100, stage='completed', result_media_id=?, result_payload=?, error=NULL, completed_at=?, updated_at=? WHERE id=?",
      asset.id, JSON.stringify({ ...parseJson<Record<string, unknown>>(row.result_payload ?? '', {}), ...(input.resultPayload ?? {}), mediaId: asset.id, exportId, pageCount: Math.max(1, pages) }), now, now, row.id);
    await track(c.env, 'creative_export_succeeded', c.get('userId'), c.get('coupleId'));
    await publish(c.env, c.get('coupleId'), 'creative.export.updated', c.get('userId'), { jobId: row.id, status: 'completed' });
    return c.json(creativeExportJobDto((await first<CreativeExportJobRow>(c.env, 'SELECT * FROM creative_export_jobs WHERE id=?', row.id))!));
  });

  /* ================================================================ Print Studio ================================================================ */
  register(app, { method: 'get', path: '/creative/print-projects', summary: 'Printable book and document projects', auth: 'couple' }, requireUser, couple, async (c) => {
    const rows = await all<PrintProjectRow>(c.env, "SELECT * FROM print_projects WHERE couple_id=? AND deleted_at IS NULL AND (owner_id=? OR (visibility='shared' AND status<>'archived')) ORDER BY updated_at DESC LIMIT 100", c.get('coupleId'), c.get('userId'));
    return c.json({ items: rows.map((r) => printProjectDto(r, c.get('userId'))) });
  });

  register(app, { method: 'post', path: '/creative/print-projects', summary: 'Create a printable document specification with safe-area, bleed and 300 DPI checks', auth: 'couple', body: printProjectCreateSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, printProjectCreateSchema);
    let linkedDoc: CreativeDocument | null = null;
    if (input.creativeProjectId) {
      const cp = await creativeProjectRowForUser(c.env, input.creativeProjectId, c.get('coupleId'), c.get('userId'));
      linkedDoc = (await creativeDocumentForProject(c.env, cp.id))?.document ?? null;
    }
    const spec = printSpecFromInput({ ...input, pageSizeKey: input.pageSizeKey ?? 'a4' });
    const validation = validatePrintProject(spec, { document: linkedDoc ?? undefined, pageCount: input.pageCount });
    const id = uid(); const now = Date.now();
    await run(c.env, `INSERT INTO print_projects (id,couple_id,owner_id,creative_project_id,title,page_size_key,width_mm,height_mm,orientation,margin_mm,bleed_mm,safe_area_mm,dpi,paper_type,page_count,spec,validation,status,visibility,version,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'draft',?,1,?,?)`,
      id, c.get('coupleId'), c.get('userId'), input.creativeProjectId ?? null, input.title, spec.pageSizeKey, spec.widthMm, spec.heightMm, spec.orientation, spec.marginMm,
      spec.bleedMm, spec.safeAreaMm, spec.dpi, spec.paperType, input.pageCount, JSON.stringify(spec), JSON.stringify(validation), input.visibility, now, now);
    const row = (await first<PrintProjectRow>(c.env, 'SELECT * FROM print_projects WHERE id=?', id))!;
    return c.json(printProjectDto(row, c.get('userId')), 201);
  });

  register(app, { method: 'get', path: '/creative/print-projects/:id', summary: 'One print project with geometry and resolution warnings', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await printProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(printProjectDto(row, c.get('userId')));
  });

  register(app, { method: 'patch', path: '/creative/print-projects/:id', summary: 'Update print size, margins, bleed, DPI, paper or visibility (revalidates print readiness)', auth: 'couple', body: printProjectUpdateSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, printProjectUpdateSchema);
    const row = await printProjectRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (row.owner_id !== c.get('userId') && !(row.visibility === 'shared' && row.status !== 'archived')) throw new ApiError(403, 'forbidden', 'You cannot edit this print project');
    if ((input.visibility !== undefined || input.status !== undefined) && row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the owner can change sharing or archive state');
    let linkedDoc: CreativeDocument | null = null;
    if (input.creativeProjectId) { const cp = await creativeProjectRowForUser(c.env, input.creativeProjectId, c.get('coupleId'), c.get('userId')); linkedDoc = (await creativeDocumentForProject(c.env, cp.id))?.document ?? null; }
    else if (row.creative_project_id) linkedDoc = (await creativeDocumentForProject(c.env, row.creative_project_id))?.document ?? null;
    const existingSpec = normalizePrintSpec({ ...parseJson<Record<string, unknown>>(row.spec, {}), pageSizeKey: row.page_size_key, widthMm: row.width_mm, heightMm: row.height_mm, orientation: row.orientation, marginMm: row.margin_mm, bleedMm: row.bleed_mm, safeAreaMm: row.safe_area_mm, dpi: row.dpi, paperType: row.paper_type });
    const nextSpec = input.pageSizeKey
      ? normalizePrintSpec({ ...existingSpec, ...input, widthMm: undefined, heightMm: undefined })
      : normalizePrintSpec({ ...existingSpec, ...input });
    const pageCount = input.pageCount ?? row.page_count;
    const validation = validatePrintProject(nextSpec, { document: linkedDoc ?? undefined, pageCount });
    const now = Date.now();
    await run(c.env, `UPDATE print_projects SET creative_project_id=?, title=?, page_size_key=?, width_mm=?, height_mm=?, orientation=?, margin_mm=?, bleed_mm=?, safe_area_mm=?, dpi=?, paper_type=?, page_count=?, spec=?, validation=?, status=?, visibility=?, version=version+1, updated_at=? WHERE id=?`,
      input.creativeProjectId !== undefined ? input.creativeProjectId : row.creative_project_id, input.title ?? row.title, nextSpec.pageSizeKey, nextSpec.widthMm, nextSpec.heightMm,
      nextSpec.orientation, nextSpec.marginMm, nextSpec.bleedMm, nextSpec.safeAreaMm, nextSpec.dpi, nextSpec.paperType, pageCount, JSON.stringify(nextSpec), JSON.stringify(validation),
      input.status ?? row.status, input.visibility ?? row.visibility, now, row.id);
    const saved = (await first<PrintProjectRow>(c.env, 'SELECT * FROM print_projects WHERE id=?', row.id))!;
    return c.json(printProjectDto(saved, c.get('userId')));
  });

  register(app, { method: 'delete', path: '/creative/print-projects/:id', summary: 'Archive/delete your print project (originals preserved)', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await first<PrintProjectRow>(c.env, 'SELECT * FROM print_projects WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the owner can delete this print project');
    await run(c.env, "UPDATE print_projects SET deleted_at=?, status='archived', updated_at=? WHERE id=?", Date.now(), Date.now(), row.id);
    return c.body(null, 204);
  });

  /* ================================================================ Digital Gifts ================================================================ */
  register(app, { method: 'get', path: '/creative/gifts', summary: 'Digital gifts sent or delivered to you; unsent content stays sealed', auth: 'couple' }, requireUser, couple, async (c) => {
    const query = validate(creativeGiftListQuerySchema, c.req.query());
    await deliverDueGifts(c.env, Date.now(), c.get('coupleId'));
    const where = ['g.couple_id=?', 'g.deleted_at IS NULL', "((g.sender_id=? AND g.status IN ('draft','scheduled','sent','opened','cancelled')) OR (g.recipient_id=? AND g.status NOT IN ('draft','cancelled')))"];
    const args: unknown[] = [c.get('coupleId'), c.get('userId'), c.get('userId')];
    if (query.box === 'sent') where.push('g.sender_id=?');
    if (query.box === 'sent') args.push(c.get('userId'));
    if (query.box === 'received') where.push('g.recipient_id=?');
    if (query.box === 'received') args.push(c.get('userId'));
    if (query.status) { where.push('g.status=?'); args.push(query.status); }
    const rows = await all<DigitalGiftRow>(c.env, `SELECT g.* FROM digital_gifts g WHERE ${where.join(' AND ')} ORDER BY g.updated_at DESC LIMIT ?`, ...args, query.limit);
    const items = await Promise.all(rows.map((r) => digitalGiftDto(c.env, r, c.get('userId'), c.get('partnerId'))));
    return c.json({ items });
  });

  register(app, { method: 'post', path: '/creative/gifts', summary: 'Assemble a private digital gift from explicitly selected photographs, letters, memories or recordings', auth: 'couple', body: creativeGiftCreateSchema }, requireUser, paired, idempotent, async (c) => {
    const input = await readBody(c, creativeGiftCreateSchema);
    if (input.recipientId && input.recipientId !== c.get('partnerId')) throw new ApiError(400, 'validation_failed', 'A digital gift recipient must be your spouse');
    if (input.clientId) {
      const existing = await first<DigitalGiftRow>(c.env, 'SELECT * FROM digital_gifts WHERE sender_id=? AND client_id=?', c.get('userId'), input.clientId);
      if (existing) return c.json(await digitalGiftDto(c.env, existing, c.get('userId'), c.get('partnerId')), 201);
    }
    const arch = giftArchetype(input.archetypeKey);
    if (!arch) throw new ApiError(400, 'validation_failed', 'Choose an available digital gift style');
    if (input.templateKey) {
      const tpl = await creativeTemplateRow(c.env, input.templateKey);
      if (!tpl || tpl.publication_status !== 'published') throw new ApiError(400, 'template_unavailable', 'That gift template is not available');
    }
    const timezone = input.timezone ?? 'UTC';
    try { new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date()); } catch { throw new ApiError(400, 'validation_failed', 'Unknown time zone'); }
    const items = await validateGiftItems(c.env, c.get('coupleId'), c.get('userId'), input.items as unknown as Array<Record<string, unknown>>);
    const assembly = validateGiftAssembly({ archetypeKey: input.archetypeKey, title: input.title, message: input.message, recipientId: input.recipientId, items: items.map((i) => ({ ...i, authorized: true })), deliverAt: input.deliverAt ?? null, timezone }, Date.now());
    if (!assembly.ok) throw new ApiError(400, 'validation_failed', assembly.errors.join('; '));
    const id = uid(); const now = Date.now();
    await run(c.env, `INSERT INTO digital_gifts (id,couple_id,sender_id,recipient_id,archetype_key,template_key,template_version,title,message,status,deliver_at,timezone,items,client_id,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,'draft',?,?,?,?,?,?)`,
      id, c.get('coupleId'), c.get('userId'), c.get('partnerId'), input.archetypeKey, input.templateKey ?? null, null, input.title, input.message ?? null,
      input.deliverAt ?? null, timezone, JSON.stringify(items), input.clientId ?? null, now, now);
    await syncGiftMediaReferences(c.env, id, c.get('coupleId'), c.get('userId'), items);
    await publish(c.env, c.get('coupleId'), 'creative.gift.updated', c.get('userId'), { giftId: id, status: 'draft' });
    const row = (await first<DigitalGiftRow>(c.env, 'SELECT * FROM digital_gifts WHERE id=?', id))!;
    return c.json(await digitalGiftDto(c.env, row, c.get('userId'), c.get('partnerId')), 201);
  });

  register(app, { method: 'get', path: '/creative/gifts/:id', summary: 'One digital gift (sealed until delivery for the recipient)', auth: 'couple' }, requireUser, couple, async (c) => {
    await deliverDueGifts(c.env, Date.now(), c.get('coupleId'));
    const row = await first<DigitalGiftRow>(c.env, 'SELECT * FROM digital_gifts WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row || (row.sender_id !== c.get('userId') && (row.recipient_id !== c.get('userId') || row.status === 'draft' || row.status === 'cancelled'))) throw notFound();
    return c.json(await digitalGiftDto(c.env, row, c.get('userId'), c.get('partnerId')));
  });

  register(app, { method: 'patch', path: '/creative/gifts/:id', summary: 'Edit your draft gift before sending', auth: 'couple', body: creativeGiftUpdateSchema }, requireUser, paired, async (c) => {
    const input = await readBody(c, creativeGiftUpdateSchema);
    const row = await first<DigitalGiftRow>(c.env, 'SELECT * FROM digital_gifts WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row || row.sender_id !== c.get('userId')) throw notFound();
    if (row.status !== 'draft') throw new ApiError(409, 'gift_locked', 'Cancel and recreate a scheduled gift to change its contents');
    if (input.baseVersion !== undefined && input.baseVersion !== row.updated_at) throw new ApiError(409, 'version_conflict', 'This gift changed on another device.');
    const items = input.items ? await validateGiftItems(c.env, c.get('coupleId'), c.get('userId'), input.items as unknown as Array<Record<string, unknown>>) : giftItemList(row);
    const archetypeKey = input.archetypeKey ?? row.archetype_key;
    const arch = giftArchetype(archetypeKey);
    if (!arch) throw new ApiError(400, 'validation_failed', 'Choose an available digital gift style');
    if (input.templateKey) { const tpl = await creativeTemplateRow(c.env, input.templateKey); if (!tpl || tpl.publication_status !== 'published') throw new ApiError(400, 'template_unavailable', 'That gift template is not available'); }
    const timezone = input.timezone ?? row.timezone;
    try { new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date()); } catch { throw new ApiError(400, 'validation_failed', 'Unknown time zone'); }
    const assembly = validateGiftAssembly({ archetypeKey, title: input.title ?? row.title, message: input.message ?? row.message, recipientId: row.recipient_id, items: items.map((i) => ({ ...i, authorized: true })), deliverAt: input.deliverAt !== undefined ? input.deliverAt : row.deliver_at, timezone }, Date.now());
    if (!assembly.ok) throw new ApiError(400, 'validation_failed', assembly.errors.join('; '));
    const now = Date.now();
    await run(c.env, `UPDATE digital_gifts SET archetype_key=?, template_key=?, title=?, message=?, items=?, deliver_at=?, timezone=?, updated_at=? WHERE id=?`,
      archetypeKey, input.templateKey !== undefined ? input.templateKey : row.template_key, input.title ?? row.title, input.message !== undefined ? input.message : row.message, JSON.stringify(items),
      input.deliverAt !== undefined ? input.deliverAt : row.deliver_at, timezone, now, row.id);
    await syncGiftMediaReferences(c.env, row.id, c.get('coupleId'), c.get('userId'), items);
    const saved = (await first<DigitalGiftRow>(c.env, 'SELECT * FROM digital_gifts WHERE id=?', row.id))!;
    return c.json(await digitalGiftDto(c.env, saved, c.get('userId'), c.get('partnerId')));
  });

  register(app, { method: 'post', path: '/creative/gifts/:id/send', summary: 'Send a gift immediately or schedule sealed delivery for a future date', auth: 'couple', body: creativeGiftSendSchema }, requireUser, paired, async (c) => {
    const input = await readBody(c, creativeGiftSendSchema);
    const row = await first<DigitalGiftRow>(c.env, 'SELECT * FROM digital_gifts WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row || row.sender_id !== c.get('userId')) throw notFound();
    if (row.status !== 'draft') throw new ApiError(409, 'gift_already_sent', 'This gift was already sent or cancelled');
    if (!row.recipient_id) throw new ApiError(400, 'validation_failed', 'Your spouse must join before sending a gift');
    const timezone = input.timezone ?? row.timezone;
    try { new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date()); } catch { throw new ApiError(400, 'validation_failed', 'Unknown time zone'); }
    const now = Date.now();
    const deliverAt = input.deliverAt !== undefined ? input.deliverAt : row.deliver_at;
    const items = giftItemList(row);
    const assembly = validateGiftAssembly({ archetypeKey: row.archetype_key, title: row.title, message: row.message, recipientId: row.recipient_id, items: items.map((i) => ({ ...i, authorized: true })), deliverAt, timezone }, now);
    if (!assembly.ok) throw new ApiError(400, 'validation_failed', assembly.errors.join('; '));
    if (deliverAt !== null && deliverAt !== undefined && deliverAt > now) {
      await run(c.env, "UPDATE digital_gifts SET status='scheduled', deliver_at=?, timezone=?, sealed_at=?, updated_at=? WHERE id=?", deliverAt, timezone, now, now, row.id);
      const scheduleId = uid();
      await run(c.env, "INSERT OR IGNORE INTO scheduled_gift_deliveries (id,gift_id,couple_id,recipient_id,deliver_at,timezone,status,attempts,created_at,updated_at) VALUES (?,?,?,?,?,?,'queued',0,?,?)",
        scheduleId, row.id, row.couple_id, row.recipient_id, deliverAt, timezone, now, now);
      await run(c.env, 'UPDATE scheduled_gift_deliveries SET status=\'cancelled\', updated_at=? WHERE gift_id=? AND status IN (\'queued\',\'processing\') AND id<>?', now, row.id, scheduleId);
      await publish(c.env, c.get('coupleId'), 'creative.gift.updated', c.get('userId'), { giftId: row.id, status: 'scheduled' });
    } else {
      await run(c.env, "UPDATE digital_gifts SET status='sent', sent_at=?, deliver_at=?, timezone=?, updated_at=? WHERE id=?", now, deliverAt && deliverAt <= now ? deliverAt : null, timezone, now, row.id);
      await syncGiftMediaReferences(c.env, row.id, c.get('coupleId'), c.get('userId'), items);
      await publish(c.env, c.get('coupleId'), 'creative.gift.updated', c.get('userId'), { giftId: row.id, status: 'sent' });
    }
    const saved = (await first<DigitalGiftRow>(c.env, 'SELECT * FROM digital_gifts WHERE id=?', row.id))!;
    return c.json(await digitalGiftDto(c.env, saved, c.get('userId'), c.get('partnerId')));
  });

  register(app, { method: 'post', path: '/creative/gifts/:id/cancel', summary: 'Cancel a draft or scheduled gift before delivery', auth: 'couple' }, requireUser, paired, async (c) => {
    const row = await first<DigitalGiftRow>(c.env, 'SELECT * FROM digital_gifts WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row || row.sender_id !== c.get('userId')) throw notFound();
    if (!['draft', 'scheduled'].includes(row.status)) throw new ApiError(409, 'gift_not_cancellable', 'Only draft or scheduled gifts can be cancelled');
    const now = Date.now();
    await run(c.env, "UPDATE digital_gifts SET status='cancelled', cancelled_at=?, updated_at=? WHERE id=?", now, now, row.id);
    await run(c.env, "UPDATE scheduled_gift_deliveries SET status='cancelled', updated_at=? WHERE gift_id=? AND status IN ('queued','processing')", now, row.id);
    await releaseGiftMedia(c.env, row.id);
    await publish(c.env, c.get('coupleId'), 'creative.gift.updated', c.get('userId'), { giftId: row.id, status: 'cancelled' });
    const saved = (await first<DigitalGiftRow>(c.env, 'SELECT * FROM digital_gifts WHERE id=?', row.id))!;
    return c.json(await digitalGiftDto(c.env, saved, c.get('userId'), c.get('partnerId')));
  });

  register(app, { method: 'post', path: '/creative/gifts/:id/open', summary: 'Recipient opens a delivered gift (sealed gifts stay inaccessible before delivery)', auth: 'couple' }, requireUser, paired, async (c) => {
    await deliverDueGifts(c.env, Date.now(), c.get('coupleId'));
    const row = await first<DigitalGiftRow>(c.env, 'SELECT * FROM digital_gifts WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row || row.recipient_id !== c.get('userId') || row.status === 'draft') throw notFound();
    if (row.status === 'cancelled') throw new ApiError(410, 'gift_cancelled', 'This gift was cancelled');
    if (row.status === 'scheduled') throw new ApiError(409, 'gift_sealed', 'This gift is still sealed until its delivery date');
    if (row.status !== 'opened') {
      await run(c.env, "UPDATE digital_gifts SET status='opened', opened_at=?, updated_at=? WHERE id=?", Date.now(), Date.now(), row.id);
      await publish(c.env, c.get('coupleId'), 'creative.gift.updated', c.get('userId'), { giftId: row.id, status: 'opened' });
    }
    const saved = (await first<DigitalGiftRow>(c.env, 'SELECT * FROM digital_gifts WHERE id=?', row.id))!;
    return c.json(await digitalGiftDto(c.env, saved, c.get('userId'), c.get('partnerId')));
  });

  register(app, { method: 'delete', path: '/creative/gifts/:id', summary: 'Delete one of your draft or cancelled gifts', auth: 'couple', body: z.object({ confirm: z.literal('DELETE') }) }, requireUser, paired, async (c) => {
    await readBody(c, z.object({ confirm: z.literal('DELETE') }));
    const row = await first<DigitalGiftRow>(c.env, 'SELECT * FROM digital_gifts WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row || row.sender_id !== c.get('userId')) throw notFound();
    if (!['draft', 'cancelled'].includes(row.status)) throw new ApiError(409, 'gift_locked', 'Cancel a scheduled gift before deleting it; sent gifts remain as keepsakes');
    const now = Date.now();
    await run(c.env, 'UPDATE digital_gifts SET deleted_at=?, updated_at=? WHERE id=?', now, now, row.id);
    await run(c.env, "UPDATE scheduled_gift_deliveries SET status='cancelled', updated_at=? WHERE gift_id=? AND status IN ('queued','processing')", now, row.id);
    await releaseGiftMedia(c.env, row.id);
    return c.body(null, 204);
  });
}
