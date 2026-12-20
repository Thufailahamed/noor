/** Shared photo/video albums with templates, cover settings, contributions, ownership rules and export. */
import { albumCoverSchema, albumCreateSchema, albumMediaAddSchema, albumUpdateSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import {
  addMediaReference, albumDto, assertAttachableMedia, createExportJob, ensureDefaultAlbumMembers, exportJobDto, getMediaRow,
  hydrateAlbumItems, hydrateMemories, notifyMemory, processExportJob, recomputeMediaAccess, recordSharingEvent, MEMORY_SELECT, type MemoryRow,
} from '../lib/memories';
import { register } from '../lib/router';

interface AlbumRow {
  id: string; couple_id: string; name: string; description: string | null; template_key: string | null; category: string | null;
  cover_media_id: string | null; owner_id: string | null; status: string; visibility: string; version: number;
  created_at: number; updated_at: number; deleted_at: number | null;
}

async function albumRow(env: Env, id: string, coupleId: string): Promise<AlbumRow> {
  const row = await first<AlbumRow>(env, 'SELECT * FROM memory_albums WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
  if (!row) throw notFound();
  return row;
}

function canViewAlbum(row: AlbumRow, userId: string) {
  const owner = row.owner_id === userId;
  if (row.visibility === 'private' && !owner) return false;
  if (row.status === 'archived' && !owner) return false;
  return true;
}

function canEditAlbum(row: AlbumRow, userId: string) {
  return row.owner_id === userId || (row.visibility === 'shared' && row.status === 'active');
}

async function albumDetail(env: Env, row: AlbumRow, userId: string) {
  const base = await albumDto(env, row as unknown as Record<string, unknown>, userId);
  const items = await hydrateAlbumItems(env, base.id, userId);
  const contributions = await all<{ added_by: string | null; count: number }>(env, 'SELECT added_by, COUNT(*) AS count FROM album_media WHERE album_id=? GROUP BY added_by', base.id);
  return { ...base, items, contributions: contributions.filter((c) => c.added_by).map((c) => ({ userId: c.added_by!, count: c.count })) };
}

export function memoriesAlbumRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/memories/album-templates', summary: 'Suggested original album templates', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ key: string; name: string; description: string; category: string }>(c.env, 'SELECT key,name,description,category FROM album_templates WHERE active=1 ORDER BY position');
    return c.json({ items: rows });
  });

  register(app, { method: 'get', path: '/memories/albums', summary: 'Shared and private albums in your space', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const query = validate(z.object({
      status: z.enum(['active', 'archived']).default('active'), q: z.string().trim().max(100).optional(),
      sort: z.enum(['recent', 'name', 'media']).default('recent'),
    }), c.req.query());
    const where = ['couple_id=?', 'deleted_at IS NULL', 'status=?', "(visibility='shared' OR owner_id=?)"];
    const args: unknown[] = [c.get('coupleId'), query.status, c.get('userId')];
    if (query.q) { where.push("name LIKE ? ESCAPE '\\'"); args.push(`%${query.q.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')}%`); }
    if (query.status === 'archived') where.push('owner_id=?');
    if (query.status === 'archived') args.push(c.get('userId'));
    const order = query.sort === 'name' ? 'name COLLATE NOCASE' : query.sort === 'media' ? '(SELECT COUNT(*) FROM album_media am WHERE am.album_id=memory_albums.id) DESC' : 'updated_at DESC';
    const rows = await all<AlbumRow>(c.env, `SELECT * FROM memory_albums WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT 100`, ...args);
    return c.json({ items: await Promise.all(rows.map((r) => albumDto(c.env, r as unknown as Record<string, unknown>, c.get('userId')))) });
  });

  register(app, { method: 'post', path: '/memories/albums', summary: 'Create a shared album (optionally from a suggested template)', auth: 'couple', body: albumCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, albumCreateSchema);
    const userId = c.get('userId'); const coupleId = c.get('coupleId');
    if (input.coverMediaId) {
      const asset = await getMediaRow(c.env, input.coverMediaId);
      if (!asset || asset.couple_id !== coupleId || asset.status !== 'available' || (asset.owner_id !== userId && asset.visibility !== 'couple')) throw new ApiError(400, 'invalid_media', 'That cover is not available');
    }
    const id = uid(); const now = Date.now();
    await run(c.env, `INSERT INTO memory_albums (id,couple_id,name,description,template_key,category,cover_media_id,owner_id,status,visibility,version,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,'active',?,1,?,?)`,
      id, coupleId, input.name, input.description ?? null, input.templateKey ?? null, input.category ?? null, input.coverMediaId ?? null, userId, input.visibility, now, now);
    await ensureDefaultAlbumMembers(c.env, id, userId, c.get('partnerId'));
    await run(c.env, 'INSERT OR REPLACE INTO album_cover_settings (album_id,media_id,crop_x,crop_y,crop_scale,frame_style,background_key,updated_at) VALUES (?,?,0,0,1,\'none\',\'paper-default\',?)', id, input.coverMediaId ?? null, now);
    if (input.coverMediaId && input.visibility === 'shared') await addMediaReference(c.env, { mediaId: input.coverMediaId, coupleId, refType: 'album', refId: id, ownerId: userId });
    if (input.visibility === 'shared') await recordSharingEvent(c.env, { coupleId, actorId: userId, resourceType: 'album', resourceId: id, action: 'shared' });
    await track(c.env, 'memory_album_created', userId, coupleId);
    await publish(c.env, coupleId, 'album.created', userId, { albumId: id });
    return c.json(await albumDto(c.env, (await albumRow(c.env, id, coupleId)) as unknown as Record<string, unknown>, userId), 201);
  });

  register(app, { method: 'get', path: '/memories/albums/:id', summary: 'Album detail with media items, contributions and cover settings', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await albumRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewAlbum(row, c.get('userId'))) throw notFound();
    return c.json(await albumDetail(c.env, row, c.get('userId')));
  });

  register(app, { method: 'patch', path: '/memories/albums/:id', summary: 'Edit album metadata, visibility, archive state or cover', auth: 'couple', body: albumUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, albumUpdateSchema);
    const row = await albumRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewAlbum(row, c.get('userId'))) throw notFound();
    if (!canEditAlbum(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot edit this album');
    const owner = row.owner_id === c.get('userId');
    if ((input.visibility !== undefined || input.status !== undefined) && !owner) throw new ApiError(403, 'forbidden', 'Only the album owner can change sharing or archive it');
    if (input.baseVersion !== undefined && input.baseVersion !== Number(row.version)) throw new ApiError(409, 'version_conflict', 'This album changed elsewhere. Refresh and try again.');
    if (input.coverMediaId) {
      const asset = await getMediaRow(c.env, input.coverMediaId);
      if (!asset || asset.couple_id !== c.get('coupleId') || asset.status !== 'available' || (asset.owner_id !== c.get('userId') && asset.visibility !== 'couple')) throw new ApiError(400, 'invalid_media', 'That cover is not available');
    }
    const sets: string[] = []; const args: unknown[] = [];
    const cols: Record<string, string> = { name: 'name', description: 'description', category: 'category', visibility: 'visibility', status: 'status', coverMediaId: 'cover_media_id' };
    for (const [key, col] of Object.entries(cols)) {
      const value = (input as Record<string, unknown>)[key];
      if (value !== undefined) { sets.push(`${col}=?`); args.push(value ?? null); }
    }
    const nextVisibility = input.visibility ?? String(row.visibility);
    const nextStatus = input.status ?? String(row.status);
    sets.push('version=version+1', 'updated_at=?'); args.push(Date.now());
    await run(c.env, `UPDATE memory_albums SET ${sets.join(',')} WHERE id=? AND couple_id=?`, ...args, row.id, c.get('coupleId'));
    if (input.coverMediaId !== undefined) {
      await run(c.env, 'UPDATE album_cover_settings SET media_id=?, updated_at=? WHERE album_id=?', input.coverMediaId ?? null, Date.now(), row.id);
      if (input.coverMediaId) await addMediaReference(c.env, { mediaId: input.coverMediaId, coupleId: c.get('coupleId'), refType: 'album', refId: row.id, ownerId: c.get('userId') });
    }
    if (input.visibility !== undefined && input.visibility !== row.visibility) {
      await recordSharingEvent(c.env, { coupleId: c.get('coupleId'), actorId: c.get('userId'), resourceType: 'album', resourceId: row.id, action: input.visibility === 'shared' ? 'shared' : 'unshared' });
    }
    if ((input.visibility !== undefined || input.status !== undefined) && (nextVisibility !== row.visibility || nextStatus !== row.status)) {
      const media = await all<{ media_id: string }>(c.env, 'SELECT media_id FROM album_media WHERE album_id=? UNION SELECT media_id FROM album_cover_settings WHERE album_id=? AND media_id IS NOT NULL', row.id, row.id);
      for (const m of media) await recomputeMediaAccess(c.env, m.media_id);
      if (nextVisibility === 'private' || nextStatus === 'archived') {
        await run(c.env, 'UPDATE memory_wall_frames SET memory_id=NULL, media_id=NULL, caption=NULL, updated_at=? WHERE couple_id=? AND media_id IN (SELECT media_id FROM album_media WHERE album_id=?)', Date.now(), c.get('coupleId'), row.id);
      }
      await publish(c.env, c.get('coupleId'), 'memory.sharing.revoked', c.get('userId'), { albumId: row.id });
    }
    await publish(c.env, c.get('coupleId'), 'album.updated', c.get('userId'), { albumId: row.id });
    return c.json(await albumDto(c.env, (await albumRow(c.env, row.id, c.get('coupleId'))) as unknown as Record<string, unknown>, c.get('userId')));
  });

  register(app, { method: 'delete', path: '/memories/albums/:id', summary: 'Delete an album you own. Underlying media is never deleted.', auth: 'couple', body: z.object({ confirm: z.literal('DELETE') }) }, requireUser, requireCouple(), async (c) => {
    await readBody(c, z.object({ confirm: z.literal('DELETE') }));
    const row = await albumRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the album owner can delete it');
    const now = Date.now();
    const media = await all<{ media_id: string }>(c.env, 'SELECT media_id FROM album_media WHERE album_id=? UNION SELECT media_id FROM album_cover_settings WHERE album_id=? AND media_id IS NOT NULL', row.id, row.id);
    await run(c.env, 'UPDATE memory_albums SET deleted_at=?, status=\'archived\', updated_at=?, version=version+1 WHERE id=?', now, now, row.id);
    await run(c.env, 'DELETE FROM album_media WHERE album_id=?', row.id);
    await run(c.env, 'DELETE FROM memory_album_items WHERE album_id=?', row.id);
    await run(c.env, 'DELETE FROM media_references WHERE ref_type=? AND ref_id=?', 'album', row.id);
    for (const m of media) await recomputeMediaAccess(c.env, m.media_id);
    await recordSharingEvent(c.env, { coupleId: c.get('coupleId'), actorId: c.get('userId'), resourceType: 'album', resourceId: row.id, action: 'deleted' });
    await track(c.env, 'memory_album_deleted', c.get('userId'), c.get('coupleId'));
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/memories/albums/:id/archive', summary: 'Archive or restore an album you own', auth: 'couple', body: z.object({ archived: z.boolean().default(true) }) }, requireUser, requireCouple(), async (c) => {
    const { archived } = await readBody(c, z.object({ archived: z.boolean().default(true) }));
    const row = await albumRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the album owner can archive it');
    const next = archived ? 'archived' : 'active';
    await run(c.env, 'UPDATE memory_albums SET status=?, updated_at=?, version=version+1 WHERE id=?', next, Date.now(), row.id);
    const media = await all<{ media_id: string }>(c.env, 'SELECT media_id FROM album_media WHERE album_id=?', row.id);
    for (const m of media) await recomputeMediaAccess(c.env, m.media_id);
    return c.json(await albumDto(c.env, (await albumRow(c.env, row.id, c.get('coupleId'))) as unknown as Record<string, unknown>, c.get('userId')));
  });

  register(app, { method: 'post', path: '/memories/albums/:id/media', summary: 'Contribute media or a memory to a shared album with reference tracking', auth: 'couple', body: albumMediaAddSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, albumMediaAddSchema);
    const row = await albumRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewAlbum(row, c.get('userId'))) throw notFound();
    if (!canEditAlbum(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'This album is archived or private');
    const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const mediaIds = new Set<string>(input.mediaIds ?? []);
    if (input.mediaId) mediaIds.add(input.mediaId);
    if (input.memoryId) {
      const memory = await first<MemoryRow>(c.env, `SELECT ${MEMORY_SELECT} FROM memories m WHERE m.id=? AND m.couple_id=? AND m.deleted_at IS NULL AND (m.author_id=? OR (m.visibility='shared' AND m.status<>'draft'))`, input.memoryId, coupleId, userId);
      if (!memory) throw notFound();
      const memoryMedia = await all<{ media_id: string }>(c.env, 'SELECT media_id FROM memory_media WHERE memory_id=?', memory.id);
      for (const m of memoryMedia) mediaIds.add(m.media_id);
      await run(c.env, 'INSERT OR IGNORE INTO memory_album_items (album_id,memory_id,position) VALUES (?,?,0)', row.id, memory.id);
    }
    if (!mediaIds.size) throw new ApiError(400, 'validation_failed', 'Choose at least one photo, video or voice memory');
    let added = 0;
    const now = Date.now();
    for (const mediaId of [...mediaIds].slice(0, 60)) {
      const asset = await assertAttachableMedia(c.env, mediaId, coupleId, userId);
      const existing = await first<{ id: string }>(c.env, 'SELECT id FROM album_media WHERE album_id=? AND media_id=?', row.id, mediaId);
      if (existing) {
        if (input.caption !== undefined) await run(c.env, 'UPDATE album_media SET caption=? WHERE id=?', input.caption ?? null, existing.id);
        continue;
      }
      const pos = await first<{ n: number }>(c.env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM album_media WHERE album_id=?', row.id);
      await run(c.env, 'INSERT INTO album_media (id,album_id,couple_id,media_id,memory_id,added_by,caption,position,is_favorite,created_at) VALUES (?,?,?,?,?,?,?,?,0,?)',
        uid(), row.id, coupleId, mediaId, input.memoryId ?? null, userId, input.caption ?? null, pos?.n ?? 0, now);
      await addMediaReference(c.env, { mediaId, coupleId, refType: 'album', refId: row.id, ownerId: userId });
      added++;
      void asset;
    }
    const cover = await first<{ cover_media_id: string | null }>(c.env, 'SELECT cover_media_id FROM memory_albums WHERE id=?', row.id);
    const firstNew = [...mediaIds][0];
    if (!cover?.cover_media_id && firstNew) {
      await run(c.env, 'UPDATE memory_albums SET cover_media_id=?, updated_at=?, version=version+1 WHERE id=?', firstNew, now, row.id);
      await run(c.env, 'UPDATE album_cover_settings SET media_id=?, updated_at=? WHERE album_id=?', firstNew, now, row.id);
    } else {
      await run(c.env, 'UPDATE memory_albums SET updated_at=?, version=version+1 WHERE id=?', now, row.id);
    }
    if (added > 0) {
      await track(c.env, 'memory_album_media_added', userId, coupleId);
      if (row.visibility === 'shared' && c.get('partnerId') && row.owner_id !== userId) {
        await notifyMemory(c.env, { userId: row.owner_id as string, coupleId, category: 'album_contribution', route: `/memories/album?id=${row.id}` });
      }
    }
    await publish(c.env, coupleId, 'album.media.added', userId, { albumId: row.id });
    if (input.memoryId) await publish(c.env, coupleId, 'album.updated', userId, { albumId: row.id });
    return c.json(await albumDetail(c.env, (await albumRow(c.env, row.id, coupleId)), userId), 201);
  });

  register(app, { method: 'delete', path: '/memories/albums/:id/media/:itemId', summary: 'Remove an item from an album. The original media is never deleted.', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await albumRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewAlbum(row, c.get('userId'))) throw notFound();
    if (!canEditAlbum(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'This album is archived or private');
    const item = await first<{ id: string; media_id: string; added_by: string | null }>(c.env, 'SELECT id,media_id,added_by FROM album_media WHERE id=? AND album_id=?', c.req.param('itemId'), row.id);
    if (!item) throw notFound();
    await run(c.env, 'DELETE FROM album_media WHERE id=?', item.id);
    // Reference tracking: only this album reference is removed. The asset and its other references remain.
    const remainingRefs = await first<{ n: number }>(c.env, "SELECT COUNT(*) AS n FROM album_media WHERE album_id=? AND media_id=?", row.id, item.media_id);
    if (!(remainingRefs?.n) && !(await first(c.env, "SELECT 1 AS ok FROM album_cover_settings WHERE album_id=? AND media_id=?", row.id, item.media_id))) {
      await run(c.env, 'DELETE FROM media_references WHERE media_id=? AND ref_type=? AND ref_id=?', item.media_id, 'album', row.id);
    }
    await recomputeMediaAccess(c.env, item.media_id);
    const cover = await first<{ media_id: string | null }>(c.env, 'SELECT media_id FROM album_cover_settings WHERE album_id=?', row.id);
    if (cover?.media_id === item.media_id) {
      const next = await first<{ media_id: string }>(c.env, 'SELECT media_id FROM album_media WHERE album_id=? ORDER BY position LIMIT 1', row.id);
      await run(c.env, 'UPDATE memory_albums SET cover_media_id=?, updated_at=? WHERE id=?', next?.media_id ?? null, Date.now(), row.id);
      await run(c.env, 'UPDATE album_cover_settings SET media_id=?, updated_at=? WHERE album_id=?', next?.media_id ?? null, Date.now(), row.id);
    }
    await publish(c.env, c.get('coupleId'), 'album.media.removed', c.get('userId'), { albumId: row.id, mediaId: item.media_id });
    return c.body(null, 204);
  });

  register(app, { method: 'patch', path: '/memories/albums/:id/media/:itemId', summary: 'Update album item caption, favorite or position', auth: 'couple', body: z.object({ caption: z.string().trim().max(300).nullable().optional(), favorite: z.boolean().optional(), position: z.number().int().min(0).max(10000).optional() }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ caption: z.string().trim().max(300).nullable().optional(), favorite: z.boolean().optional(), position: z.number().int().min(0).max(10000).optional() }));
    const row = await albumRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canEditAlbum(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot edit this album');
    const sets: string[] = []; const args: unknown[] = [];
    if (input.caption !== undefined) { sets.push('caption=?'); args.push(input.caption ?? null); }
    if (input.favorite !== undefined) { sets.push('is_favorite=?'); args.push(input.favorite ? 1 : 0); }
    if (input.position !== undefined) { sets.push('position=?'); args.push(input.position); }
    if (!sets.length) return c.body(null, 204);
    const res = await run(c.env, `UPDATE album_media SET ${sets.join(',')} WHERE id=? AND album_id=?`, ...args, c.req.param('itemId'), row.id);
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/memories/albums/:id/media/reorder', summary: 'Reorder album media with custom ordering', auth: 'couple', body: z.object({ itemIds: z.array(z.string().min(1).max(64)).min(1).max(500) }) }, requireUser, requireCouple(), async (c) => {
    const { itemIds } = await readBody(c, z.object({ itemIds: z.array(z.string().min(1).max(64)).min(1).max(500) }));
    const row = await albumRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canEditAlbum(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot edit this album');
    const existing = await all<{ id: string }>(c.env, 'SELECT id FROM album_media WHERE album_id=?', row.id);
    const set = new Set(existing.map((e) => e.id));
    if (itemIds.length !== existing.length || itemIds.some((id) => !set.has(id))) throw new ApiError(400, 'validation_failed', 'The album order is out of date');
    for (const [i, id] of itemIds.entries()) await run(c.env, 'UPDATE album_media SET position=? WHERE id=? AND album_id=?', i, id, row.id);
    await run(c.env, 'UPDATE memory_albums SET updated_at=? WHERE id=?', Date.now(), row.id);
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/memories/albums/:id/cover', summary: 'Customize album cover crop, frame style and background', auth: 'couple', body: albumCoverSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, albumCoverSchema);
    const row = await albumRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewAlbum(row, c.get('userId'))) throw notFound();
    if (!canEditAlbum(row, c.get('userId'))) throw new ApiError(403, 'forbidden', 'You cannot edit this album');
    if (input.mediaId) {
      const asset = await getMediaRow(c.env, input.mediaId);
      if (!asset || asset.couple_id !== c.get('coupleId') || asset.status !== 'available' || (asset.owner_id !== c.get('userId') && asset.visibility !== 'couple')) throw new ApiError(400, 'invalid_media', 'That cover is not available');
    }
    const now = Date.now();
    await run(c.env, `INSERT INTO album_cover_settings (album_id,media_id,crop_x,crop_y,crop_scale,frame_style,background_key,updated_at) VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(album_id) DO UPDATE SET media_id=COALESCE(excluded.media_id,album_cover_settings.media_id), crop_x=excluded.crop_x, crop_y=excluded.crop_y,
        crop_scale=excluded.crop_scale, frame_style=excluded.frame_style, background_key=excluded.background_key, updated_at=excluded.updated_at`,
      row.id, input.mediaId ?? null, input.cropX ?? 0, input.cropY ?? 0, input.cropScale ?? 1, input.frameStyle ?? 'none', input.backgroundKey ?? 'paper-default', now);
    if (input.mediaId !== undefined) {
      await run(c.env, 'UPDATE memory_albums SET cover_media_id=?, updated_at=? WHERE id=?', input.mediaId ?? null, now, row.id);
      if (input.mediaId) await addMediaReference(c.env, { mediaId: input.mediaId, coupleId: c.get('coupleId'), refType: 'album', refId: row.id, ownerId: c.get('userId') });
    }
    return c.json(await albumDto(c.env, (await albumRow(c.env, row.id, c.get('coupleId'))) as unknown as Record<string, unknown>, c.get('userId')));
  });

  register(app, { method: 'post', path: '/memories/albums/:id/export', summary: 'Export an album as a PDF + structured manifest', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await albumRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewAlbum(row, c.get('userId'))) throw notFound();
    const job = await createExportJob(c.env, { coupleId: c.get('coupleId'), requestedBy: c.get('userId'), kind: 'album_export', refId: row.id, format: 'pdf', options: {} });
    const processed = await processExportJob(c.env, job.id);
    return c.json(exportJobDto(processed ?? job), 201);
  });

  register(app, { method: 'get', path: '/memories/albums/:id/memories', summary: 'Memories linked to an album (authorized only)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await albumRow(c.env, c.req.param('id')!, c.get('coupleId'));
    if (!canViewAlbum(row, c.get('userId'))) throw notFound();
    const rows = await all<MemoryRow>(c.env,
      `SELECT DISTINCT ${MEMORY_SELECT}, EXISTS (SELECT 1 FROM memory_favorites f WHERE f.memory_id=m.id AND f.user_id=?) AS is_fav
       FROM memories m WHERE m.couple_id=? AND m.deleted_at IS NULL AND (m.author_id=? OR (m.visibility='shared' AND m.status<>'draft'))
         AND (EXISTS (SELECT 1 FROM memory_album_items mai WHERE mai.memory_id=m.id AND mai.album_id=?)
           OR EXISTS (SELECT 1 FROM album_media am JOIN memory_media mm ON mm.media_id=am.media_id WHERE am.album_id=? AND mm.memory_id=m.id))`,
      c.get('userId'), c.get('coupleId'), c.get('userId'), row.id, row.id);
    return c.json({ items: await hydrateMemories(c.env, c.get('userId'), c.get('coupleId'), rows) });
  });
}
