/** Interactive digital scrapbook platform: templates, covers, structured page documents, collaborative editing and export. */
import { instantiateTemplate, normalizePageDocument, type PageDocument } from '@noor-together/memories';
import {
  scrapbookCommentSchema, scrapbookCoverSchema, scrapbookCreateSchema, scrapbookEditSessionSchema, scrapbookPageCreateSchema,
  scrapbookPageReorderSchema, scrapbookPageSaveSchema, scrapbookPageVersionRestoreSchema, scrapbookUpdateSchema,
} from '@noor-together/validation';
import type { ScrapbookCommentDto, ScrapbookPageDto, ScrapbookPageVersionDto } from '@noor-together/types';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, stmt, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import {
  addMediaReference, assertAttachableMedia, createExportJob, exportJobDto, getMediaRow, notifyMemory, processExportJob,
  recomputeMediaAccess, recordSharingEvent, scrapbookFlags, scrapbookSummary,
} from '../lib/memories';
import { register } from '../lib/router';

const EDIT_LOCK_MS = 2 * 60 * 1000;
const emptyDoc = (): PageDocument => ({ schemaVersion: 1, backgroundKey: 'paper-default', elements: [] });

interface BookRow {
  id: string; couple_id: string; owner_id: string | null; title: string; subtitle: string | null; description: string | null;
  cover_media_id: string | null; cover_settings: string; palette_key: string; template_key: string | null; style_key: string;
  visibility: string; status: string; page_count: number; version: number; last_edited_by: string | null;
  created_at: number; updated_at: number; deleted_at: number | null;
}

interface PageRow {
  id: string; scrapbook_id: string; couple_id: string; page_index: number; template_key: string | null; background_key: string;
  document: string; version: number; preview_media_id: string | null; updated_by: string | null; created_at: number; updated_at: number; deleted_at: number | null;
}

async function bookRow(env: Env, id: string, coupleId: string): Promise<BookRow> {
  const row = await first<BookRow>(env, 'SELECT * FROM scrapbooks WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
  if (!row) throw notFound();
  return row;
}

function canViewBook(row: BookRow, userId: string) {
  const owner = row.owner_id === userId;
  if (row.visibility === 'private' && !owner) return false;
  if (row.status === 'archived' && !owner) return false;
  return true;
}

function canEditBook(row: BookRow, userId: string) {
  return row.owner_id === userId || row.visibility === 'shared';
}

function pageDto(row: PageRow, lockedBy: string | null, lockExpiresAt: number | null, bookmarked: boolean): ScrapbookPageDto {
  let document: PageDocument;
  try { document = normalizePageDocument(JSON.parse(String(row.document))).document; } catch { document = emptyDoc(); }
  return {
    id: String(row.id), scrapbookId: String(row.scrapbook_id), index: Number(row.page_index), templateKey: (row.template_key as string | null) ?? null,
    backgroundKey: String(row.background_key ?? document.backgroundKey), document: document as unknown as ScrapbookPageDto['document'],
    version: Number(row.version ?? 1), updatedBy: (row.updated_by as string | null) ?? null, updatedAt: Number(row.updated_at),
    previewMediaId: (row.preview_media_id as string | null) ?? null, lockedBy, lockExpiresAt, bookmarked,
  };
}

function commentDto(row: Record<string, unknown>, userId: string): ScrapbookCommentDto {
  return {
    id: String(row.id), pageId: (row.page_id as string | null) ?? null, authorId: String(row.author_id ?? ''), body: String(row.body),
    createdAt: Number(row.created_at), resolvedAt: (row.resolved_at as number | null) ?? null, mine: row.author_id === userId,
  };
}

async function bookDetail(env: Env, row: BookRow, userId: string) {
  const bookId = String(row.id);
  const now = Date.now();
  const pages = await all<PageRow>(env, 'SELECT * FROM scrapbook_pages WHERE scrapbook_id=? AND deleted_at IS NULL ORDER BY page_index', bookId);
  const locks = await all<{ page_id: string; user_id: string; expires_at: number }>(env, 'SELECT page_id,user_id,expires_at FROM scrapbook_edit_sessions WHERE scrapbook_id=? AND released_at IS NULL AND expires_at>?', bookId, now);
  const bookmarks = await all<{ page_id: string }>(env, 'SELECT page_id FROM scrapbook_bookmarks WHERE scrapbook_id=? AND user_id=?', bookId, userId);
  const bookmarkSet = new Set(bookmarks.map((b) => b.page_id));
  const lockMap = new Map(locks.map((l) => [l.page_id, l]));
  const comments = await all<Record<string, unknown>>(env, 'SELECT * FROM scrapbook_comments WHERE scrapbook_id=? AND deleted_at IS NULL ORDER BY created_at', bookId);
  const summary = scrapbookFlags(scrapbookSummary(env, row as unknown as Record<string, unknown>) as ReturnType<typeof scrapbookSummary>, userId);
  return {
    ...summary,
    pages: pages.map((p) => {
      const lock = lockMap.get(String(p.id));
      return pageDto(p, lock?.user_id ?? null, lock?.expires_at ?? null, bookmarkSet.has(String(p.id)));
    }),
    bookmarks: [...bookmarkSet],
    comments: comments.map((c) => commentDto(c, userId)),
  };
}

/** Rebuilds media and memory references for a scrapbook from the structured documents of all its pages. */
async function syncBookReferences(env: Env, bookId: string, coupleId: string, userId: string) {
  const pages = await all<{ document: string }>(env, 'SELECT document FROM scrapbook_pages WHERE scrapbook_id=? AND deleted_at IS NULL', bookId);
  const mediaIds = new Set<string>();
  const memoryIds = new Set<string>();
  for (const p of pages) {
    let doc: { elements?: Array<{ mediaId?: string | null; voiceMediaId?: string | null; memoryId?: string | null }> };
    try { doc = JSON.parse(p.document); } catch { continue; }
    for (const el of doc.elements ?? []) {
      if (el.mediaId) mediaIds.add(el.mediaId);
      if (el.voiceMediaId) mediaIds.add(el.voiceMediaId);
      if (el.memoryId) memoryIds.add(el.memoryId);
    }
  }
  for (const mediaId of mediaIds) {
    const media = await getMediaRow(env, mediaId);
    if (!media || media.couple_id !== coupleId || media.status !== 'available') throw new ApiError(400, 'invalid_media', 'A scrapbook element refers to unavailable media');
    if (media.owner_id !== userId && media.visibility !== 'couple') throw new ApiError(400, 'invalid_media', 'You cannot use another person’s private media');
  }
  const existingMedia = await all<{ media_id: string }>(env, "SELECT media_id FROM media_references WHERE ref_type='scrapbook' AND ref_id=?", bookId);
  for (const old of existingMedia) {
    if (!mediaIds.has(old.media_id)) {
      await run(env, "DELETE FROM media_references WHERE media_id=? AND ref_type='scrapbook' AND ref_id=?", old.media_id, bookId);
      await recomputeMediaAccess(env, old.media_id);
    }
  }
  for (const mediaId of mediaIds) await addMediaReference(env, { mediaId, coupleId, refType: 'scrapbook', refId: bookId, ownerId: userId });
  await run(env, 'DELETE FROM scrapbook_memory_links WHERE scrapbook_id=?', bookId);
  for (const memoryId of memoryIds) {
    const memory = await first(env, 'SELECT id FROM memories WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (author_id=? OR (visibility=\'shared\' AND status<>\'draft\'))', memoryId, coupleId, userId);
    if (memory) await run(env, 'INSERT OR IGNORE INTO scrapbook_memory_links (scrapbook_id,memory_id,created_at) VALUES (?,?,?)', bookId, memoryId, Date.now());
  }
}

async function activeSession(env: Env, pageId: string, now = Date.now()) {
  return first<{ id: string; page_id: string; user_id: string; base_version: number; acquired_at: number; expires_at: number }>(env,
    'SELECT id,page_id,user_id,base_version,acquired_at,expires_at FROM scrapbook_edit_sessions WHERE page_id=? AND released_at IS NULL AND expires_at>?', pageId, now);
}

async function pageRow(env: Env, bookId: string, pageId: string): Promise<PageRow> {
  const page = await first<PageRow>(env, 'SELECT * FROM scrapbook_pages WHERE id=? AND scrapbook_id=? AND deleted_at IS NULL', pageId, bookId);
  if (!page) throw notFound();
  return page;
}

async function touchBook(env: Env, bookId: string, userId: string, now = Date.now()) {
  await run(env, 'UPDATE scrapbooks SET version=version+1, last_edited_by=?, updated_at=? WHERE id=?', userId, now, bookId);
}

export function memoriesScrapbookRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Templates, covers, assets ------ */
  register(app, { method: 'get', path: '/memories/scrapbook-templates', summary: 'Original page template library', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const query = validate(z.object({ collection: z.string().trim().max(40).optional(), pageSize: z.enum(['portrait', 'square', 'landscape']).optional() }), c.req.query());
    const where = ["status='published'"]; const args: unknown[] = [];
    if (query.collection) { where.push('collection=?'); args.push(query.collection); }
    if (query.pageSize) { where.push('page_size=?'); args.push(query.pageSize); }
    const rows = await all<{ key: string; collection: string; name: string; description: string; page_size: 'portrait' | 'square' | 'landscape'; layout: string; palette: string; decorations: string; premium: number; status: string; version: number; position: number; provenance: string; license: string }>(c.env,
      `SELECT key,collection,name,description,page_size,layout,palette,decorations,premium,status,version,position,provenance,license FROM scrapbook_templates WHERE ${where.join(' AND ')} ORDER BY position`, ...args);
    return c.json({ items: rows.map((r) => ({ key: r.key, collection: r.collection, name: r.name, description: r.description, pageSize: r.page_size, layout: JSON.parse(r.layout), palette: JSON.parse(r.palette), decorations: JSON.parse(r.decorations), premium: Boolean(r.premium), status: r.status, version: r.version, position: r.position, provenance: r.provenance, license: r.license })) });
  });

  register(app, { method: 'get', path: '/memories/scrapbook-covers', summary: 'Original scrapbook cover styles', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ key: string; name: string; style: string; description: string; palette: string; pattern_key: string; texture_key: string; illustration_key: string; premium: number; position: number }>(c.env,
      "SELECT key,name,style,description,palette,pattern_key,texture_key,illustration_key,premium,position FROM scrapbook_covers WHERE status='published' ORDER BY position");
    return c.json({ items: rows.map((r) => ({ key: r.key, name: r.name, style: r.style, description: r.description, palette: JSON.parse(r.palette), patternKey: r.pattern_key, textureKey: r.texture_key, illustrationKey: r.illustration_key, premium: Boolean(r.premium), position: r.position })) });
  });

  register(app, { method: 'get', path: '/memories/assets', summary: 'Original decorative asset library (stickers, frames, textures, tapes, stationery, capsule art, cards, postcards, wedding covers, film templates)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const query = validate(z.object({ kind: z.string().trim().max(40).optional(), collection: z.string().trim().max(40).optional() }), c.req.query());
    const where = ["status='published'"]; const args: unknown[] = [];
    if (query.kind) { where.push('kind=?'); args.push(query.kind); }
    if (query.collection) { where.push('collection=?'); args.push(query.collection); }
    const rows = await all<{ id: string; kind: string; key: string; name: string; collection: string; description: string; data: string; premium: number; status: string; position: number; provenance: string; license: string }>(c.env,
      `SELECT id,kind,key,name,collection,description,data,premium,status,position,provenance,license FROM memories_asset_library WHERE ${where.join(' AND ')} ORDER BY position LIMIT 500`, ...args);
    return c.json({ items: rows.map((r) => ({ id: r.id, kind: r.kind, key: r.key, name: r.name, collection: r.collection, description: r.description, data: JSON.parse(r.data), premium: Boolean(r.premium), status: r.status, position: r.position, provenance: r.provenance, license: r.license })) });
  });

  /* ---------------------------------------------------------------- Scrapbook library ------ */
  register(app, { method: 'get', path: '/memories/scrapbooks', summary: 'Bookshelf of scrapbooks you can access', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<BookRow>(c.env,
      "SELECT * FROM scrapbooks WHERE couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?) AND (status<>'archived' OR owner_id=?) ORDER BY updated_at DESC LIMIT 100",
      c.get('coupleId'), c.get('userId'), c.get('userId'));
    return c.json({ items: rows.map((r) => scrapbookFlags(scrapbookSummary(c.env, r as unknown as Record<string, unknown>) as ReturnType<typeof scrapbookSummary>, c.get('userId'))) });
  });

  register(app, { method: 'post', path: '/memories/scrapbooks', summary: 'Create a scrapbook with an original cover and first page', auth: 'couple', body: scrapbookCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, scrapbookCreateSchema);
    const userId = c.get('userId'); const coupleId = c.get('coupleId');
    if (input.cover?.coverMediaId) {
      const media = await getMediaRow(c.env, input.cover.coverMediaId);
      if (!media || media.couple_id !== coupleId || media.status !== 'available' || (media.owner_id !== userId && media.visibility !== 'couple')) throw new ApiError(400, 'invalid_media', 'That cover photo is not available');
    }
    let template: { layout: PageDocument } | null = null;
    if (input.firstTemplateKey) template = await loadTemplate(c.env, input.firstTemplateKey);
    if (input.templateKey) await loadTemplate(c.env, input.templateKey);
    const id = uid(); const now = Date.now();
    const cover = {
      subtitle: input.subtitle ?? null, coupleNames: input.cover?.coupleNames ?? null, dateRange: input.cover?.dateRange ?? null,
      backgroundKey: input.cover?.backgroundKey ?? 'paper-default', patternKey: input.cover?.patternKey ?? null,
      illustrationKey: input.cover?.illustrationKey ?? null, typography: input.cover?.typography ?? 'serif', palette: input.cover?.palette ?? [],
    };
    await run(c.env, `INSERT INTO scrapbooks (id,couple_id,owner_id,title,subtitle,description,cover_media_id,cover_settings,palette_key,template_key,style_key,visibility,status,page_count,version,last_edited_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?, 'draft',0,1,?,?,?)`,
      id, coupleId, userId, input.title, input.subtitle ?? null, input.description ?? null, input.cover?.coverMediaId ?? input.cover?.coverMediaId ?? null,
      JSON.stringify(cover), input.paletteKey, input.templateKey ?? null, input.styleKey, input.visibility, userId, now, now);
    if (input.cover?.coverMediaId) await addMediaReference(c.env, { mediaId: input.cover.coverMediaId, coupleId, refType: 'scrapbook', refId: id, ownerId: userId });
    const pageId = uid();
    const doc: PageDocument = template ? instantiateTemplate(template) : emptyDoc();
    await run(c.env, 'INSERT INTO scrapbook_pages (id,scrapbook_id,couple_id,page_index,template_key,background_key,document,version,updated_by,created_at,updated_at) VALUES (?,?,?,0,?,?,?,1,?,?,?)',
      pageId, id, coupleId, input.firstTemplateKey ?? null, doc.backgroundKey, JSON.stringify(doc), userId, now, now);
    await run(c.env, 'INSERT INTO scrapbook_page_versions (id,page_id,scrapbook_id,version,document,created_by,created_at,note) VALUES (?,?,?,1,?,?,?,?)',
      uid(), pageId, id, JSON.stringify(doc), userId, now, 'Initial page');
    await run(c.env, 'UPDATE scrapbooks SET page_count=1 WHERE id=?', id);
    if (input.visibility === 'shared') await recordSharingEvent(c.env, { coupleId, actorId: userId, resourceType: 'scrapbook', resourceId: id, action: 'shared' });
    await track(c.env, 'memory_scrapbook_created', userId, coupleId);
    await publish(c.env, coupleId, 'scrapbook.created', userId, { scrapbookId: id });
    return c.json(await bookDetail(c.env, await bookRow(c.env, id, coupleId), userId), 201);
  });

  register(app, { method: 'get', path: '/memories/scrapbooks/:id', summary: 'Scrapbook detail with pages, versions state, bookmarks and comments', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewBook(row, c.get('userId'))) throw notFound();
    return c.json(await bookDetail(c.env, row, c.get('userId')));
  });

  register(app, { method: 'patch', path: '/memories/scrapbooks/:id', summary: 'Edit scrapbook identity, cover, palette, visibility or archive state', auth: 'couple', body: scrapbookUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, scrapbookUpdateSchema);
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewBook(row, c.get('userId'))) throw notFound();
    if (!canEditBook(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot edit this scrapbook');
    const owner = row.owner_id === c.get('userId');
    if ((input.visibility !== undefined || input.status !== undefined) && !owner) throw new ApiError(403, 'forbidden', 'Only the owner can change visibility or archive this scrapbook');
    if (input.baseVersion !== undefined && input.baseVersion !== Number(row.version)) throw new ApiError(409, 'version_conflict', 'This scrapbook changed elsewhere. Refresh and try again.');
    if (input.cover?.coverMediaId) {
      const media = await getMediaRow(c.env, input.cover.coverMediaId);
      if (!media || media.couple_id !== c.get('coupleId') || media.status !== 'available' || (media.owner_id !== c.get('userId') && media.visibility !== 'couple')) throw new ApiError(400, 'invalid_media', 'That cover photo is not available');
    }
    const now = Date.now();
    const existingCover = JSON.parse(String(row.cover_settings ?? '{}')) as Record<string, unknown>;
    const coverPatch = input.cover ?? {};
    const mergedCover = { ...existingCover, ...Object.fromEntries(Object.entries(coverPatch).filter(([, v]) => v !== undefined)) };
    const sets: string[] = []; const args: unknown[] = [];
    if (input.title !== undefined) { sets.push('title=?'); args.push(input.title); }
    if (input.subtitle !== undefined) { sets.push('subtitle=?'); args.push(input.subtitle ?? null); }
    if (input.description !== undefined) { sets.push('description=?'); args.push(input.description ?? null); }
    if (input.paletteKey !== undefined) { sets.push('palette_key=?'); args.push(input.paletteKey); }
    if (input.styleKey !== undefined) { sets.push('style_key=?'); args.push(input.styleKey); }
    if (input.visibility !== undefined) { sets.push('visibility=?'); args.push(input.visibility); }
    if (input.status !== undefined) { sets.push('status=?'); args.push(input.status); }
    if (input.cover !== undefined) {
      sets.push('cover_settings=?'); args.push(JSON.stringify(mergedCover));
      if (coverPatch.coverMediaId !== undefined) { sets.push('cover_media_id=?'); args.push(coverPatch.coverMediaId ?? null); }
    }
    sets.push('version=version+1', 'last_edited_by=?', 'updated_at=?'); args.push(c.get('userId'), now);
    await run(c.env, `UPDATE scrapbooks SET ${sets.join(',')} WHERE id=? AND couple_id=?`, ...args, row.id, c.get('coupleId'));
    if (input.cover?.coverMediaId) await addMediaReference(c.env, { mediaId: input.cover.coverMediaId, coupleId: c.get('coupleId'), refType: 'scrapbook', refId: row.id, ownerId: c.get('userId') });
    if (input.visibility !== undefined && input.visibility !== row.visibility) {
      await recordSharingEvent(c.env, { coupleId: c.get('coupleId'), actorId: c.get('userId'), resourceType: 'scrapbook', resourceId: row.id, action: input.visibility === 'shared' ? 'shared' : 'unshared' });
      const refs = await all<{ media_id: string }>(c.env, "SELECT media_id FROM media_references WHERE ref_type='scrapbook' AND ref_id=?", row.id);
      for (const r of refs) await recomputeMediaAccess(c.env, r.media_id);
      if (input.visibility === 'private') await publish(c.env, c.get('coupleId'), 'memory.sharing.revoked', c.get('userId'), { scrapbookId: row.id });
    }
    await publish(c.env, c.get('coupleId'), 'scrapbook.updated', c.get('userId'), { scrapbookId: row.id });
    return c.json(await bookDetail(c.env, await bookRow(c.env, row.id, c.get('coupleId')), c.get('userId')));
  });

  register(app, { method: 'delete', path: '/memories/scrapbooks/:id', summary: 'Delete a scrapbook you own. Original media is preserved.', auth: 'couple', body: z.object({ confirm: z.literal('DELETE') }) }, requireUser, requireCouple(), async (c) => {
    await readBody(c, z.object({ confirm: z.literal('DELETE') }));
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the owner can delete this scrapbook');
    const refs = await all<{ media_id: string }>(c.env, "SELECT media_id FROM media_references WHERE ref_type='scrapbook' AND ref_id=?", row.id);
    await run(c.env, 'UPDATE scrapbooks SET deleted_at=?, updated_at=?, version=version+1 WHERE id=?', Date.now(), Date.now(), row.id);
    await run(c.env, "DELETE FROM media_references WHERE ref_type='scrapbook' AND ref_id=?", row.id);
    await run(c.env, 'DELETE FROM scrapbook_edit_sessions WHERE scrapbook_id=?', row.id);
    for (const r of refs) await recomputeMediaAccess(c.env, r.media_id);
    await recordSharingEvent(c.env, { coupleId: c.get('coupleId'), actorId: c.get('userId'), resourceType: 'scrapbook', resourceId: row.id, action: 'deleted' });
    await publish(c.env, c.get('coupleId'), 'scrapbook.updated', c.get('userId'), { scrapbookId: row.id, deleted: true });
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Pages ------ */
  register(app, { method: 'post', path: '/memories/scrapbooks/:id/pages', summary: 'Add a page from an original template or a blank canvas', auth: 'couple', body: scrapbookPageCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, scrapbookPageCreateSchema);
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewBook(row, c.get('userId'))) throw notFound();
    if (!canEditBook(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot edit this scrapbook');
    const template = input.templateKey ? await loadTemplate(c.env, input.templateKey) : null;
    const doc = template ? instantiateTemplate(template) : emptyDoc();
    const pages = await all<{ id: string; page_index: number }>(c.env, 'SELECT id,page_index FROM scrapbook_pages WHERE scrapbook_id=? AND deleted_at IS NULL ORDER BY page_index', row.id);
    let insertAt = pages.length;
    if (input.afterPageId) { const idx = pages.findIndex((p) => p.id === input.afterPageId); if (idx >= 0) insertAt = idx + 1; }
    const pageId = uid(); const now = Date.now();
    const batch = [];
    if (insertAt < pages.length) {
      // Shift later pages into a temporary range to respect the unique (scrapbook,page_index) constraint.
      batch.push(stmt(c.env, 'UPDATE scrapbook_pages SET page_index=page_index+10000 WHERE scrapbook_id=? AND deleted_at IS NULL AND page_index>=?', row.id, insertAt));
      batch.push(stmt(c.env, 'UPDATE scrapbook_pages SET page_index=page_index-9999 WHERE scrapbook_id=? AND deleted_at IS NULL AND page_index>=?', row.id, insertAt + 10000));
    }
    batch.push(stmt(c.env, 'INSERT INTO scrapbook_pages (id,scrapbook_id,couple_id,page_index,template_key,background_key,document,version,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,1,?,?,?)',
      pageId, row.id, c.get('coupleId'), insertAt, input.templateKey ?? null, doc.backgroundKey, JSON.stringify(doc), c.get('userId'), now, now));
    batch.push(stmt(c.env, 'INSERT INTO scrapbook_page_versions (id,page_id,scrapbook_id,version,document,created_by,created_at,note) VALUES (?,?,?,1,?,?,?,?)', uid(), pageId, row.id, JSON.stringify(doc), c.get('userId'), now, 'Page created'));
    batch.push(stmt(c.env, 'UPDATE scrapbooks SET page_count=(SELECT COUNT(*) FROM scrapbook_pages WHERE scrapbook_id=? AND deleted_at IS NULL), version=version+1, last_edited_by=?, updated_at=? WHERE id=?', row.id, c.get('userId'), now, row.id));
    await c.env.DB.batch(batch);
    await track(c.env, 'memory_scrapbook_page_added', c.get('userId'), c.get('coupleId'));
    await publish(c.env, c.get('coupleId'), 'scrapbook.page.updated', c.get('userId'), { scrapbookId: row.id, pageId });
    if (row.visibility === 'shared' && CPartner(c)) await notifyMemory(c.env, { userId: CPartner(c), coupleId: c.get('coupleId'), category: 'scrapbook_update', route: `/memories/scrapbook?id=${row.id}&page=${pageId}` });
    const page = await pageRow(c.env, row.id, pageId);
    return c.json(pageDto(page, null, null, false), 201);
  });

  register(app, { method: 'get', path: '/memories/scrapbooks/:id/pages/:pageId', summary: 'One scrapbook page with document and lock state', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewBook(row, c.get('userId'))) throw notFound();
    const page = await pageRow(c.env, row.id, c.req.param('pageId')!);
    const lock = await activeSession(c.env, String(page.id));
    const bookmarked = Boolean(await first(c.env, 'SELECT 1 AS ok FROM scrapbook_bookmarks WHERE user_id=? AND page_id=?', c.get('userId'), page.id));
    return c.json(pageDto(page, lock?.user_id ?? null, lock?.expires_at ?? null, bookmarked));
  });

  register(app, { method: 'post', path: '/memories/scrapbooks/:id/pages/reorder', summary: 'Reorder pages atomically', auth: 'couple', body: scrapbookPageReorderSchema }, requireUser, requireCouple(), async (c) => {
    const { pageIds } = await readBody(c, scrapbookPageReorderSchema);
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewBook(row, c.get('userId'))) throw notFound();
    if (!canEditBook(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot edit this scrapbook');
    const pages = await all<{ id: string }>(c.env, 'SELECT id FROM scrapbook_pages WHERE scrapbook_id=? AND deleted_at IS NULL', row.id);
    const existing = new Set(pages.map((p) => p.id));
    if (pageIds.length !== pages.length || pageIds.some((id) => !existing.has(id)) || new Set(pageIds).size !== pageIds.length) throw new ApiError(400, 'validation_failed', 'The page order is out of date. Reload and try again.');
    const now = Date.now();
    const batch = [stmt(c.env, 'UPDATE scrapbook_pages SET page_index=page_index+10000 WHERE scrapbook_id=?', row.id)];
    pageIds.forEach((id, index) => batch.push(stmt(c.env, 'UPDATE scrapbook_pages SET page_index=?, updated_at=? WHERE id=? AND scrapbook_id=?', index, now, id, row.id)));
    batch.push(stmt(c.env, 'UPDATE scrapbooks SET version=version+1, last_edited_by=?, updated_at=? WHERE id=?', c.get('userId'), now, row.id));
    await c.env.DB.batch(batch);
    await publish(c.env, c.get('coupleId'), 'scrapbook.page.reordered', c.get('userId'), { scrapbookId: row.id });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/memories/scrapbooks/:id/pages/:pageId/duplicate', summary: 'Duplicate a page as a new page immediately after it', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewBook(row, c.get('userId'))) throw notFound();
    if (!canEditBook(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot edit this scrapbook');
    const source = await pageRow(c.env, row.id, c.req.param('pageId')!);
    const doc = normalizePageDocument(JSON.parse(String(source.document))).document;
    const copy: PageDocument = {
      ...doc,
      elements: doc.elements.map((e) => ({ ...e, id: `el_${crypto.randomUUID().replaceAll('-', '').slice(0, 14)}` })),
    };
    const pageId = uid(); const now = Date.now(); const insertAt = Number(source.page_index) + 1;
    const batch = [
      stmt(c.env, 'UPDATE scrapbook_pages SET page_index=page_index+10000 WHERE scrapbook_id=? AND deleted_at IS NULL AND page_index>=?', row.id, insertAt),
      stmt(c.env, 'UPDATE scrapbook_pages SET page_index=page_index-9999 WHERE scrapbook_id=? AND deleted_at IS NULL AND page_index>=?', row.id, insertAt + 10000),
      stmt(c.env, 'INSERT INTO scrapbook_pages (id,scrapbook_id,couple_id,page_index,template_key,background_key,document,version,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,1,?,?,?)',
        pageId, row.id, c.get('coupleId'), insertAt, source.template_key ?? null, copy.backgroundKey, JSON.stringify(copy), c.get('userId'), now, now),
      stmt(c.env, 'INSERT INTO scrapbook_page_versions (id,page_id,scrapbook_id,version,document,created_by,created_at,note) VALUES (?,?,?,1,?,?,?,?)', uid(), pageId, row.id, JSON.stringify(copy), c.get('userId'), now, 'Duplicated page'),
      stmt(c.env, 'UPDATE scrapbooks SET page_count=(SELECT COUNT(*) FROM scrapbook_pages WHERE scrapbook_id=? AND deleted_at IS NULL), version=version+1, last_edited_by=?, updated_at=? WHERE id=?', row.id, c.get('userId'), now, row.id),
    ];
    await c.env.DB.batch(batch);
    await publish(c.env, c.get('coupleId'), 'scrapbook.page.updated', c.get('userId'), { scrapbookId: row.id, pageId });
    return c.json(pageDto(await pageRow(c.env, row.id, pageId), null, null, false), 201);
  });

  register(app, { method: 'patch', path: '/memories/scrapbooks/:id/pages/:pageId', summary: 'Save a structured page document with optimistic versioning, edit reservation and version history', auth: 'couple', body: scrapbookPageSaveSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, scrapbookPageSaveSchema);
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewBook(row, c.get('userId'))) throw notFound();
    if (!canEditBook(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot edit this scrapbook');
    if (row.status === 'archived') throw new ApiError(409, 'scrapbook_archived', 'This scrapbook is archived');
    const page = await pageRow(c.env, row.id, c.req.param('pageId')!);
    if (Number(page.version) !== input.baseVersion) throw new ApiError(409, 'version_conflict', 'This page changed on another device. Reload the latest version and merge your changes.');
    const lock = await activeSession(c.env, String(page.id));
    if (lock && lock.user_id !== c.get('userId')) throw new ApiError(409, 'page_locked', 'Your spouse is editing this page right now. Try another page or try again shortly.');
    if (input.editSessionId && (!lock || lock.id !== input.editSessionId || lock.user_id !== c.get('userId'))) throw new ApiError(409, 'edit_session_expired', 'Your edit reservation expired. Reconnect and retry.');
    const { document, issues } = normalizePageDocument(input.document);
    // Every embedded media reference must be authorized before it becomes part of the shared page.
    for (const el of document.elements) {
      if (el.mediaId) await assertAttachableMedia(c.env, el.mediaId, c.get('coupleId'), c.get('userId'));
      if (el.voiceMediaId) await assertAttachableMedia(c.env, el.voiceMediaId, c.get('coupleId'), c.get('userId'));
    }
    const nextVersion = Number(page.version) + 1; const now = Date.now();
    await c.env.DB.batch([
      stmt(c.env, 'UPDATE scrapbook_pages SET document=?, background_key=?, version=?, updated_by=?, updated_at=? WHERE id=? AND scrapbook_id=? AND version=?',
        JSON.stringify(document), document.backgroundKey, nextVersion, c.get('userId'), now, page.id, row.id, input.baseVersion),
      stmt(c.env, 'INSERT INTO scrapbook_page_versions (id,page_id,scrapbook_id,version,document,created_by,created_at,note) VALUES (?,?,?,?,?,?,?,?)',
        uid(), page.id, row.id, nextVersion, JSON.stringify(document), c.get('userId'), now, input.note ?? null),
      stmt(c.env, 'UPDATE scrapbook_edit_sessions SET released_at=? WHERE page_id=? AND user_id=? AND released_at IS NULL', now, page.id, c.get('userId')),
      stmt(c.env, 'UPDATE scrapbooks SET version=version+1, last_edited_by=?, updated_at=? WHERE id=?', c.get('userId'), now, row.id),
    ]);
    await syncBookReferences(c.env, row.id, c.get('coupleId'), c.get('userId'));
    await track(c.env, 'memory_scrapbook_page_saved', c.get('userId'), c.get('coupleId'));
    await publish(c.env, c.get('coupleId'), 'scrapbook.page.updated', c.get('userId'), { scrapbookId: row.id, pageId: String(page.id), version: nextVersion });
    if (row.visibility === 'shared' && CPartner(c)) await notifyMemory(c.env, { userId: CPartner(c), coupleId: c.get('coupleId'), category: 'scrapbook_update', route: `/memories/scrapbook?id=${row.id}&page=${page.id}` });
    const updated = await pageRow(c.env, row.id, String(page.id));
    return c.json({ ...pageDto(updated, null, null, false), issues });
  });

  register(app, { method: 'delete', path: '/memories/scrapbooks/:id/pages/:pageId', summary: 'Delete a page and renumber remaining pages', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewBook(row, c.get('userId'))) throw notFound();
    if (!canEditBook(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot edit this scrapbook');
    const page = await pageRow(c.env, row.id, c.req.param('pageId')!);
    const now = Date.now();
    const remaining = await all<{ id: string }>(c.env, 'SELECT id FROM scrapbook_pages WHERE scrapbook_id=? AND deleted_at IS NULL AND id<>? ORDER BY page_index', row.id, page.id);
    const batch = [
      // Move the deleted page out of the active index range so unique (scrapbook_id, page_index) stays clean.
      stmt(c.env, 'UPDATE scrapbook_pages SET deleted_at=?, updated_at=?, page_index=1000000 + rowid WHERE id=? AND scrapbook_id=?', now, now, page.id, row.id),
      stmt(c.env, 'UPDATE scrapbook_edit_sessions SET released_at=? WHERE page_id=? AND released_at IS NULL', now, page.id),
      stmt(c.env, 'UPDATE scrapbook_pages SET page_index=page_index+10000 WHERE scrapbook_id=? AND deleted_at IS NULL', row.id),
    ];
    remaining.forEach((p, i) => batch.push(stmt(c.env, 'UPDATE scrapbook_pages SET page_index=? WHERE id=?', i, p.id)));
    batch.push(stmt(c.env, 'UPDATE scrapbooks SET page_count=?, version=version+1, last_edited_by=?, updated_at=? WHERE id=?', remaining.length, c.get('userId'), now, row.id));
    await c.env.DB.batch(batch);
    await syncBookReferences(c.env, row.id, c.get('coupleId'), c.get('userId'));
    await publish(c.env, c.get('coupleId'), 'scrapbook.page.updated', c.get('userId'), { scrapbookId: row.id, pageId: String(page.id), deleted: true });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/memories/scrapbooks/:id/pages/:pageId/preview', summary: 'Attach an authorized rendered page preview (structured document stays the source of truth)', auth: 'couple', body: z.object({ mediaId: z.string().min(1).max(80) }) }, requireUser, requireCouple(), async (c) => {
    const { mediaId } = await readBody(c, z.object({ mediaId: z.string().min(1).max(80) }));
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canEditBook(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot edit this scrapbook');
    const page = await pageRow(c.env, row.id, c.req.param('pageId')!);
    const media = await assertAttachableMedia(c.env, mediaId, c.get('coupleId'), c.get('userId'));
    if (media.kind !== 'image') throw new ApiError(400, 'invalid_media', 'Page previews must be images');
    await run(c.env, 'UPDATE scrapbook_pages SET preview_media_id=?, updated_at=? WHERE id=? AND scrapbook_id=?', mediaId, Date.now(), page.id, row.id);
    await addMediaReference(c.env, { mediaId, coupleId: c.get('coupleId'), refType: 'scrapbook', refId: row.id, ownerId: c.get('userId') });
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Collaboration: reservations, versions, comments, bookmarks ------ */
  register(app, { method: 'post', path: '/memories/scrapbooks/:id/pages/:pageId/edit-session', summary: 'Acquire or refresh a temporary page-level edit reservation', auth: 'couple', body: scrapbookEditSessionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, scrapbookEditSessionSchema);
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewBook(row, c.get('userId'))) throw notFound();
    if (!canEditBook(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot edit this scrapbook');
    const page = await pageRow(c.env, row.id, c.req.param('pageId')!);
    if (input.baseVersion !== undefined && input.baseVersion !== Number(page.version)) throw new ApiError(409, 'version_conflict', 'This page has a newer version');
    const now = Date.now();
    const lock = await activeSession(c.env, String(page.id), now);
    if (lock && lock.user_id !== c.get('userId')) throw new ApiError(409, 'page_locked', 'Your spouse is editing this page right now');
    if (lock) {
      const expiresAt = now + EDIT_LOCK_MS;
      await run(c.env, 'UPDATE scrapbook_edit_sessions SET expires_at=?, last_heartbeat_at=?, base_version=? WHERE id=?', expiresAt, now, Number(page.version), lock.id);
      return c.json({ id: lock.id, pageId: String(page.id), userId: lock.user_id, acquiredAt: lock.acquired_at, expiresAt, baseVersion: Number(page.version) });
    }
    const id = uid(); const expiresAt = now + EDIT_LOCK_MS;
    try {
      await run(c.env, 'INSERT INTO scrapbook_edit_sessions (id,page_id,scrapbook_id,couple_id,user_id,base_version,acquired_at,expires_at,last_heartbeat_at) VALUES (?,?,?,?,?,?,?,?,?)',
        id, page.id, row.id, c.get('coupleId'), c.get('userId'), Number(page.version), now, expiresAt, now);
    } catch (error) {
      if (String(error).includes('UNIQUE')) throw new ApiError(409, 'page_locked', 'Your spouse is editing this page right now');
      throw error;
    }
    return c.json({ id, pageId: String(page.id), userId: c.get('userId'), acquiredAt: now, expiresAt, baseVersion: Number(page.version) });
  });

  register(app, { method: 'delete', path: '/memories/scrapbooks/:id/pages/:pageId/edit-session', summary: 'Release your page edit reservation', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewBook(row, c.get('userId'))) throw notFound();
    await run(c.env, 'UPDATE scrapbook_edit_sessions SET released_at=? WHERE page_id=? AND user_id=? AND released_at IS NULL', Date.now(), c.req.param('pageId'), c.get('userId'));
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/memories/scrapbooks/:id/pages/:pageId/versions', summary: 'Page version history', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewBook(row, c.get('userId'))) throw notFound();
    await pageRow(c.env, row.id, c.req.param('pageId')!);
    const rows = await all<{ id: string; page_id: string; version: number; document: string; created_by: string | null; created_at: number; note: string | null }>(c.env,
      'SELECT id,page_id,version,document,created_by,created_at,note FROM scrapbook_page_versions WHERE page_id=? AND scrapbook_id=? ORDER BY version DESC LIMIT 60', c.req.param('pageId'), row.id);
    return c.json({ items: rows.map((r): ScrapbookPageVersionDto => ({ id: r.id, pageId: r.page_id, version: r.version, document: normalizePageDocument(JSON.parse(r.document)).document, createdBy: r.created_by, createdAt: r.created_at, note: r.note })) });
  });

  register(app, { method: 'post', path: '/memories/scrapbooks/:id/pages/:pageId/versions/:versionId/restore', summary: 'Restore a page version as a new server-authoritative version (never overwrites silently)', auth: 'couple', body: scrapbookPageVersionRestoreSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, scrapbookPageVersionRestoreSchema);
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewBook(row, c.get('userId'))) throw notFound();
    if (!canEditBook(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot edit this scrapbook');
    const page = await pageRow(c.env, row.id, c.req.param('pageId')!);
    if (input.baseVersion !== undefined && input.baseVersion !== Number(page.version)) throw new ApiError(409, 'version_conflict', 'This page changed elsewhere');
    const version = await first<{ document: string }>(c.env, 'SELECT document FROM scrapbook_page_versions WHERE id=? AND page_id=? AND scrapbook_id=?', c.req.param('versionId'), page.id, row.id);
    if (!version) throw notFound();
    const lock = await activeSession(c.env, String(page.id));
    if (lock && lock.user_id !== c.get('userId')) throw new ApiError(409, 'page_locked', 'Your spouse is editing this page right now');
    const document = normalizePageDocument(JSON.parse(version.document)).document;
    const nextVersion = Number(page.version) + 1; const now = Date.now();
    await c.env.DB.batch([
      stmt(c.env, 'UPDATE scrapbook_pages SET document=?, background_key=?, version=?, updated_by=?, updated_at=? WHERE id=? AND version=?', JSON.stringify(document), document.backgroundKey, nextVersion, c.get('userId'), now, page.id, page.version),
      stmt(c.env, 'INSERT INTO scrapbook_page_versions (id,page_id,scrapbook_id,version,document,created_by,created_at,note) VALUES (?,?,?,?,?,?,?,?)', uid(), page.id, row.id, nextVersion, JSON.stringify(document), c.get('userId'), now, 'Restored earlier version'),
      stmt(c.env, 'UPDATE scrapbook_edit_sessions SET released_at=? WHERE page_id=? AND user_id=? AND released_at IS NULL', now, page.id, c.get('userId')),
      stmt(c.env, 'UPDATE scrapbooks SET version=version+1, last_edited_by=?, updated_at=? WHERE id=?', c.get('userId'), now, row.id),
    ]);
    await syncBookReferences(c.env, row.id, c.get('coupleId'), c.get('userId'));
    await publish(c.env, c.get('coupleId'), 'scrapbook.page.updated', c.get('userId'), { scrapbookId: row.id, pageId: String(page.id), version: nextVersion });
    return c.json(pageDto(await pageRow(c.env, row.id, String(page.id)), null, null, false));
  });

  register(app, { method: 'get', path: '/memories/scrapbooks/:id/comments', summary: 'Page comments on a shared scrapbook', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewBook(row, c.get('userId'))) throw notFound();
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT * FROM scrapbook_comments WHERE scrapbook_id=? AND deleted_at IS NULL ORDER BY created_at', row.id);
    return c.json({ items: rows.map((r) => commentDto(r, c.get('userId'))) });
  });

  register(app, { method: 'post', path: '/memories/scrapbooks/:id/comments', summary: 'Comment on a scrapbook page', auth: 'couple', body: scrapbookCommentSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, scrapbookCommentSchema);
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewBook(row, c.get('userId'))) throw notFound();
    if (input.pageId) await pageRow(c.env, row.id, input.pageId);
    const id = uid();
    await run(c.env, 'INSERT INTO scrapbook_comments (id,scrapbook_id,page_id,couple_id,author_id,body,created_at) VALUES (?,?,?,?,?,?,?)',
      id, row.id, input.pageId ?? null, c.get('coupleId'), c.get('userId'), input.body, Date.now());
    const created = await first<Record<string, unknown>>(c.env, 'SELECT * FROM scrapbook_comments WHERE id=?', id);
    return c.json(commentDto(created!, c.get('userId')), 201);
  });

  register(app, { method: 'delete', path: '/memories/scrapbooks/:id/comments/:commentId', summary: 'Delete your own comment', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'UPDATE scrapbook_comments SET deleted_at=? WHERE id=? AND scrapbook_id=? AND author_id=?',
      Date.now(), c.req.param('commentId'), c.req.param('id'), c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/memories/scrapbooks/:id/pages/:pageId/bookmark', summary: 'Bookmark a page for yourself', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewBook(row, c.get('userId'))) throw notFound();
    const page = await pageRow(c.env, row.id, c.req.param('pageId')!);
    await run(c.env, 'INSERT OR IGNORE INTO scrapbook_bookmarks (user_id,scrapbook_id,page_id,created_at) VALUES (?,?,?,?)', c.get('userId'), row.id, page.id, Date.now());
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/memories/scrapbooks/:id/pages/:pageId/bookmark', summary: 'Remove your bookmark', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    await run(c.env, 'DELETE FROM scrapbook_bookmarks WHERE user_id=? AND scrapbook_id=? AND page_id=?', c.get('userId'), c.req.param('id'), c.req.param('pageId'));
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Export ------ */
  register(app, { method: 'post', path: '/memories/scrapbooks/:id/export', summary: 'Export a scrapbook as PDF/JSON manifest or device-rendered page images', auth: 'couple', body: z.object({ format: z.enum(['pdf', 'json', 'png', 'jpeg']).default('pdf'), pageId: z.string().min(1).max(80).optional() }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ format: z.enum(['pdf', 'json', 'png', 'jpeg']).default('pdf'), pageId: z.string().min(1).max(80).optional() }));
    const row = await bookRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewBook(row, c.get('userId'))) throw notFound();
    if (input.pageId) await pageRow(c.env, row.id, input.pageId);
    const job = await createExportJob(c.env, {
      coupleId: c.get('coupleId'), requestedBy: c.get('userId'), kind: input.pageId ? 'scrapbook_page' : 'scrapbook_book', refId: row.id,
      format: input.format, options: input.pageId ? { pageId: input.pageId } : {},
    });
    const processed = await processExportJob(c.env, job.id);
    await track(c.env, 'memory_scrapbook_exported', c.get('userId'), c.get('coupleId'));
    return c.json(exportJobDto(processed ?? job), 201);
  });
}

async function loadTemplate(env: Env, key: string): Promise<{ layout: PageDocument }> {
  const row = await first<{ layout: string }>(env, "SELECT layout FROM scrapbook_templates WHERE key=? AND status='published'", key);
  if (!row) throw new ApiError(400, 'validation_failed', 'Choose an available page template');
  let layout: unknown;
  try { layout = JSON.parse(row.layout); } catch { layout = emptyDoc(); }
  return { layout: normalizePageDocument(layout).document };
}

function CPartner(c: { get: (key: 'partnerId') => string | null }): string | null {
  return c.get('partnerId');
}
