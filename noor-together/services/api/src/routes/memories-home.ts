/** Sealed time capsules, virtual-home memory frames and the commemorative memory garden. */
import { isTimeZone } from '@noor-together/shared-utils';
import { capsuleCreateSchema, capsuleItemSchema, capsuleUpdateSchema, gardenPlantSchema, gardenPlantUpdateSchema, memoryFrameSchema, memoryFrameUpdateSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, stmt, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import {
  accessibleMemory, addMediaReference, capsuleItems, deliverDueCapsule, framesFor, gardenPlantsFor, getMediaRow, memoryRowForUser, notifyMemory,
  openTimeCapsule, recomputeMediaAccess, recordSharingEvent, timeCapsuleDto, type CapsuleRow,
} from '../lib/memories';
import { register } from '../lib/router';

function isoToday(timezone = 'UTC'): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function openingTimestamp(openOn: string, timezone: string): number {
  if (!isTimeZone(timezone)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
  // 09:00 local time on the chosen opening date, resolved with the IANA time zone.
  const [y, m, d] = openOn.split('-').map(Number) as [number, number, number];
  const utcGuess = Date.UTC(y, m - 1, d, 9, 0, 0);
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(utcGuess));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const localAsUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), 0);
  return utcGuess - (localAsUtc - utcGuess);
}

async function capsuleAccess(env: Env, id: string, coupleId: string, userId: string): Promise<CapsuleRow> {
  const row = await first<CapsuleRow>(env, 'SELECT * FROM time_capsules WHERE id=? AND couple_id=?', id, coupleId);
  if (!row) throw notFound();
  if (row.status === 'draft' && row.created_by !== userId) throw notFound();
  return row;
}

async function validateCapsuleItem(env: Env, coupleId: string, userId: string, item: z.infer<typeof capsuleItemSchema>, index = 0) {
  if (item.mediaId) {
    const media = await getMediaRow(env, item.mediaId);
    if (!media || media.couple_id !== coupleId || media.status !== 'available' || (media.owner_id !== userId && media.visibility !== 'couple')) throw new ApiError(400, 'invalid_media', 'That media is not available');
  }
  if (item.memoryId) {
    const memory = await memoryRowForUser(env, item.memoryId, coupleId, userId);
    if (!memory) throw new ApiError(400, 'validation_failed', 'That memory is not available');
  }
  if (item.scrapbookPageId) {
    const page = await first(env, 'SELECT p.id FROM scrapbook_pages p JOIN scrapbooks s ON s.id=p.scrapbook_id WHERE p.id=? AND s.couple_id=? AND p.deleted_at IS NULL AND s.deleted_at IS NULL AND (s.visibility=\'shared\' OR s.owner_id=?)', item.scrapbookPageId, coupleId, userId);
    if (!page) throw new ApiError(400, 'validation_failed', 'That scrapbook page is not available');
  }
  if (item.futureLetterId) {
    const letter = await first(env, 'SELECT id FROM future_letters WHERE id=? AND couple_id=?', item.futureLetterId, coupleId);
    if (!letter) throw new ApiError(400, 'validation_failed', 'That future letter is not available');
  }
  if (item.kind === 'letter' && !item.body?.trim() && !item.mediaId) throw new ApiError(400, 'validation_failed', 'Write something for this capsule item');
  return { ...item, position: index };
}

export function memoriesHomeRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Time capsules ------ */
  register(app, { method: 'get', path: '/memories/capsules', summary: 'Time capsules. Sealed contents are never returned before the opening date.', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<CapsuleRow>(c.env,
      "SELECT * FROM time_capsules WHERE couple_id=? AND (status<>'draft' OR created_by=?) ORDER BY CASE status WHEN 'sealed' THEN 0 WHEN 'opened' THEN 1 WHEN 'draft' THEN 2 ELSE 3 END, open_at", c.get('coupleId'), c.get('userId'));
    const items = [];
    for (const r of rows) items.push(await timeCapsuleDto(c.env, r, c.get('userId')));
    return c.json({ items });
  });

  register(app, { method: 'post', path: '/memories/capsules', summary: 'Create a draft multimedia time capsule', auth: 'couple', body: capsuleCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, capsuleCreateSchema);
    if (!isTimeZone(input.timezone)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
    const today = isoToday(input.timezone);
    if (input.openOn < today) throw new ApiError(400, 'validation_failed', 'Choose today or a future date for the opening');
    const style = await first(c.env, "SELECT key FROM memories_asset_library WHERE kind='capsule' AND key=? AND status='published'", input.capsuleStyleKey);
    if (!style) throw new ApiError(400, 'validation_failed', 'Choose an available capsule design');
    const id = uid(); const now = Date.now();
    const openAt = openingTimestamp(input.openOn, input.timezone);
    await run(c.env, 'INSERT INTO time_capsules (id,couple_id,created_by,title,description,capsule_style_key,open_on,open_at,timezone,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,\'draft\',?,?)',
      id, c.get('coupleId'), c.get('userId'), input.title, input.description ?? null, input.capsuleStyleKey, input.openOn, openAt, input.timezone, now, now);
    for (const [i, raw] of (input.items ?? []).entries()) {
      const item = await validateCapsuleItem(c.env, c.get('coupleId'), c.get('userId'), raw, i);
      await run(c.env, 'INSERT INTO time_capsule_items (id,capsule_id,couple_id,kind,title,body,media_id,memory_id,scrapbook_page_id,future_letter_id,position,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
        uid(), id, c.get('coupleId'), item.kind, item.title ?? null, item.body ?? null, item.mediaId ?? null, item.memoryId ?? null, item.scrapbookPageId ?? null, item.futureLetterId ?? null, item.position, now);
      if (item.mediaId) await addMediaReference(c.env, { mediaId: item.mediaId, coupleId: c.get('coupleId'), refType: 'capsule', refId: id, ownerId: c.get('userId') });
    }
    await track(c.env, 'memory_capsule_created', c.get('userId'), c.get('coupleId'));
    return c.json(await timeCapsuleDto(c.env, (await first<CapsuleRow>(c.env, 'SELECT * FROM time_capsules WHERE id=?', id))!, c.get('userId')), 201);
  });

  register(app, { method: 'get', path: '/memories/capsules/:id', summary: 'Capsule metadata with contents only for drafts or due/opened capsules', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await capsuleAccess(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await timeCapsuleDto(c.env, row, c.get('userId')));
  });

  register(app, { method: 'patch', path: '/memories/capsules/:id', summary: 'Edit a draft capsule before sealing', auth: 'couple', body: capsuleUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, capsuleUpdateSchema);
    const row = await capsuleAccess(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (row.created_by !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the creator can edit this capsule');
    if (row.status !== 'draft') throw new ApiError(409, 'capsule_sealed', 'A sealed capsule can no longer be edited');
    const timezone = input.timezone ?? row.timezone;
    const openOn = input.openOn ?? row.open_on;
    if (!isTimeZone(timezone)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
    if (openOn < isoToday(timezone)) throw new ApiError(400, 'validation_failed', 'Choose today or a future date for the opening');
    if (input.capsuleStyleKey) {
      const style = await first(c.env, "SELECT key FROM memories_asset_library WHERE kind='capsule' AND key=? AND status='published'", input.capsuleStyleKey);
      if (!style) throw new ApiError(400, 'validation_failed', 'Choose an available capsule design');
    }
    const openAt = openingTimestamp(openOn, timezone);
    await run(c.env, 'UPDATE time_capsules SET title=COALESCE(?,title), description=?, capsule_style_key=COALESCE(?,capsule_style_key), open_on=?, open_at=?, timezone=?, updated_at=? WHERE id=?',
      input.title ?? null, input.description === undefined ? row.description : input.description, input.capsuleStyleKey ?? null, openOn, openAt, timezone, Date.now(), row.id);
    return c.json(await timeCapsuleDto(c.env, (await first<CapsuleRow>(c.env, 'SELECT * FROM time_capsules WHERE id=?', row.id))!, c.get('userId')));
  });

  register(app, { method: 'delete', path: '/memories/capsules/:id', summary: 'Delete a draft capsule', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await capsuleAccess(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (row.created_by !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the creator can delete this capsule');
    if (row.status !== 'draft') throw new ApiError(409, 'capsule_sealed', 'Sealed capsules can only be cancelled');
    const media = await all<{ media_id: string }>(c.env, "SELECT media_id FROM media_references WHERE ref_type='capsule' AND ref_id=?", row.id);
    await c.env.DB.batch([
      stmt(c.env, 'DELETE FROM time_capsules WHERE id=?', row.id),
      stmt(c.env, "DELETE FROM media_references WHERE ref_type='capsule' AND ref_id=?", row.id),
    ]);
    for (const m of media) await recomputeMediaAccess(c.env, m.media_id);
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/memories/capsules/:id/items', summary: 'Add a letter, photo, video, voice, aspiration, goal, reflection, scrapbook page or memory to a draft capsule', auth: 'couple', body: capsuleItemSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, capsuleItemSchema);
    const row = await capsuleAccess(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (row.created_by !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the creator can edit this capsule');
    if (row.status !== 'draft') throw new ApiError(409, 'capsule_sealed', 'A sealed capsule can no longer be edited');
    const count = await first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM time_capsule_items WHERE capsule_id=?', row.id);
    if ((count?.n ?? 0) >= 60) throw new ApiError(400, 'validation_failed', 'This capsule is full');
    const item = await validateCapsuleItem(c.env, c.get('coupleId'), c.get('userId'), input, count?.n ?? 0);
    const id = uid();
    await run(c.env, 'INSERT INTO time_capsule_items (id,capsule_id,couple_id,kind,title,body,media_id,memory_id,scrapbook_page_id,future_letter_id,position,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      id, row.id, c.get('coupleId'), item.kind, item.title ?? null, item.body ?? null, item.mediaId ?? null, item.memoryId ?? null, item.scrapbookPageId ?? null, item.futureLetterId ?? null, item.position, Date.now());
    if (item.mediaId) await addMediaReference(c.env, { mediaId: item.mediaId, coupleId: c.get('coupleId'), refType: 'capsule', refId: row.id, ownerId: c.get('userId') });
    const items = await capsuleItems(c.env, row.id, c.get('userId'));
    return c.json(items.find((x) => x.id === id)!, 201);
  });

  register(app, { method: 'delete', path: '/memories/capsules/:id/items/:itemId', summary: 'Remove an item from a draft capsule', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await capsuleAccess(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (row.created_by !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the creator can edit this capsule');
    if (row.status !== 'draft') throw new ApiError(409, 'capsule_sealed', 'A sealed capsule can no longer be edited');
    const item = await first<{ id: string; media_id: string | null }>(c.env, 'SELECT id,media_id FROM time_capsule_items WHERE id=? AND capsule_id=?', c.req.param('itemId'), row.id);
    if (!item) throw notFound();
    await run(c.env, 'DELETE FROM time_capsule_items WHERE id=?', item.id);
    if (item.media_id) {
      const still = await first(c.env, 'SELECT 1 AS ok FROM time_capsule_items WHERE capsule_id=? AND media_id=? LIMIT 1', row.id, item.media_id);
      if (!still) { await run(c.env, "DELETE FROM media_references WHERE media_id=? AND ref_type='capsule' AND ref_id=?", item.media_id, row.id); await recomputeMediaAccess(c.env, item.media_id); }
    }
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/memories/capsules/:id/seal', summary: 'Seal a capsule and schedule its opening notification job. Contents become server-hidden until openOn.', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await capsuleAccess(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (row.created_by !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the creator can seal this capsule');
    if (row.status !== 'draft') throw new ApiError(409, 'capsule_sealed', 'This capsule is already sealed or opened');
    if (row.open_on < isoToday(row.timezone)) throw new ApiError(400, 'validation_failed', 'Choose today or a future date for the opening');
    const count = await first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM time_capsule_items WHERE capsule_id=?', row.id);
    if (!count?.n) throw new ApiError(400, 'validation_failed', 'Add at least one item before sealing this capsule');
    const now = Date.now();
    if (row.open_at < now) {
      // Sealing for today after 09:00 local makes the capsule immediately due.
      await run(c.env, 'UPDATE time_capsules SET open_at=?, updated_at=? WHERE id=?', now, now, row.id);
    }
    await c.env.DB.batch([
      stmt(c.env, "UPDATE time_capsules SET status='sealed', sealed_at=?, updated_at=? WHERE id=? AND status='draft'", now, now, row.id),
      stmt(c.env, "INSERT INTO time_capsule_delivery_jobs (id,capsule_id,couple_id,due_at,status,attempts,created_at,updated_at) VALUES (?,?,?,?,'queued',0,?,?) ON CONFLICT(capsule_id) DO UPDATE SET due_at=excluded.due_at, status='queued', updated_at=excluded.updated_at",
        uid(), row.id, c.get('coupleId'), Math.max(row.open_at, now), now, now),
    ]);
    await recordSharingEvent(c.env, { coupleId: c.get('coupleId'), actorId: c.get('userId'), resourceType: 'capsule', resourceId: row.id, action: 'sealed' });
    await track(c.env, 'memory_capsule_sealed', c.get('userId'), c.get('coupleId'));
    await publish(c.env, c.get('coupleId'), 'capsule.scheduled', c.get('userId'), { capsuleId: row.id, openAt: Math.max(row.open_at, now) });
    try { await c.env.MEMORY_QUEUE?.send({ jobKind: 'memory', kind: 'capsule_ready', id: row.id, coupleId: c.get('coupleId') }); } catch { /* cron will handle it */ }
    if (Math.max(row.open_at, now) <= now) await deliverDueCapsule(c.env, row.id, now);
    return c.json(await timeCapsuleDto(c.env, (await first<CapsuleRow>(c.env, 'SELECT * FROM time_capsules WHERE id=?', row.id))!, c.get('userId')));
  });

  register(app, { method: 'post', path: '/memories/capsules/:id/cancel', summary: 'Cancel a sealed capsule before it is opened', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await capsuleAccess(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (row.created_by !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the creator can cancel this capsule');
    if (row.status === 'opened') throw new ApiError(409, 'capsule_opened', 'An opened capsule cannot be cancelled');
    const now = Date.now();
    await c.env.DB.batch([
      stmt(c.env, "UPDATE time_capsules SET status='cancelled', cancelled_at=?, updated_at=? WHERE id=? AND status IN ('draft','sealed')", now, now, row.id),
      stmt(c.env, "UPDATE time_capsule_delivery_jobs SET status='cancelled', updated_at=? WHERE capsule_id=?", now, row.id),
    ]);
    await recordSharingEvent(c.env, { coupleId: c.get('coupleId'), actorId: c.get('userId'), resourceType: 'capsule', resourceId: row.id, action: 'cancelled' });
    return c.json(await timeCapsuleDto(c.env, (await first<CapsuleRow>(c.env, 'SELECT * FROM time_capsules WHERE id=?', row.id))!, c.get('userId')));
  });

  register(app, { method: 'post', path: '/memories/capsules/:id/open', summary: 'Open a due capsule and unlock its contents for both spouses', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await capsuleAccess(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const opened = await openTimeCapsule(c.env, row, c.get('userId'));
    if (c.get('partnerId')) await notifyMemory(c.env, { userId: c.get('partnerId'), coupleId: c.get('coupleId'), category: 'time_capsule', route: `/memories/capsule?id=${row.id}` });
    return c.json(await timeCapsuleDto(c.env, opened, c.get('userId')));
  });

  /* ---------------------------------------------------------------- Virtual home frames ------ */
  register(app, { method: 'get', path: '/memories/frames', summary: 'Memory wall frames, desk frames and other home displays', auth: 'couple' }, requireUser, requireCouple(), async (c) =>
    c.json({ items: await framesFor(c.env, c.get('coupleId'), c.get('userId')) }));

  register(app, { method: 'get', path: '/memories/wall', summary: 'Virtual home memory wall (frames grouped by room/placement)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const frames = await framesFor(c.env, c.get('coupleId'), c.get('userId'));
    return c.json({ frames, rooms: [...new Set(frames.map((f) => f.roomKey))] });
  });

  async function validateFrameMedia(env: Env, coupleId: string, userId: string, memoryId: string | null | undefined, mediaId: string | null | undefined) {
    let resolvedMedia = mediaId ?? null;
    if (memoryId) {
      const row = await memoryRowForUser(env, memoryId, coupleId, userId);
      if (!row) throw new ApiError(400, 'validation_failed', 'That memory is not available');
      if (row.visibility !== 'shared' || row.status !== 'active') throw new ApiError(400, 'validation_failed', 'Only explicitly shared memories can be displayed in the virtual home');
      if (!resolvedMedia) {
        const memory = await accessibleMemory(env, memoryId, coupleId, userId);
        resolvedMedia = memory.coverMediaId ?? memory.media.find((m) => m.kind === 'image' || m.kind === 'video')?.id ?? null;
      }
    }
    let asset = null;
    if (resolvedMedia) {
      asset = await getMediaRow(env, resolvedMedia);
      if (!asset || asset.couple_id !== coupleId || asset.status !== 'available') throw new ApiError(400, 'invalid_media', 'That media is not available');
      if (asset.visibility !== 'couple' && asset.owner_id !== userId) throw new ApiError(400, 'invalid_media', 'That media is private');
      if (asset.visibility !== 'couple') {
        // A frame can only display a file that is explicitly shared through a shared memory/album/scrapbook.
        const sharedRef = await first(env, "SELECT 1 AS ok FROM media_references r WHERE r.media_id=? AND (r.ref_type IN ('memory','album','scrapbook') OR r.ref_type='frame') LIMIT 1", resolvedMedia);
        if (!sharedRef) throw new ApiError(400, 'validation_failed', 'Share a memory containing this media before displaying it in the home');
      }
    }
    return { mediaId: resolvedMedia, asset };
  }

  register(app, { method: 'post', path: '/memories/frames', summary: 'Place an interactive photo frame displaying only explicitly shared content', auth: 'couple', body: memoryFrameSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, memoryFrameSchema);
    const frame = await first(c.env, "SELECT key FROM memories_asset_library WHERE kind='frame' AND key=? AND status='published'", input.frameKey);
    if (!frame) throw new ApiError(400, 'validation_failed', 'Choose an available frame style');
    const { mediaId } = await validateFrameMedia(c.env, c.get('coupleId'), c.get('userId'), input.memoryId, input.mediaId);
    const id = uid(); const now = Date.now();
    await run(c.env, `INSERT INTO memory_wall_frames (id,couple_id,created_by,frame_key,style_key,placement,room_key,x,y,scale,rotation,memory_id,media_id,slideshow_enabled,slideshow_interval_seconds,crop_x,crop_y,crop_scale,caption,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, c.get('coupleId'), c.get('userId'), input.frameKey, input.styleKey, input.placement, input.roomKey, input.x, input.y, input.scale, input.rotation,
      input.memoryId ?? null, mediaId, input.slideshowEnabled ? 1 : 0, input.slideshowIntervalSeconds, input.cropX, input.cropY, input.cropScale, input.caption ?? null, now, now);
    if (mediaId) await addMediaReference(c.env, { mediaId, coupleId: c.get('coupleId'), refType: 'frame', refId: id, ownerId: c.get('userId') });
    if (input.memoryId) await recordSharingEvent(c.env, { coupleId: c.get('coupleId'), actorId: c.get('userId'), resourceType: 'frame', resourceId: id, action: 'displayed_memory' });
    await track(c.env, 'memory_frame_placed', c.get('userId'), c.get('coupleId'));
    await publish(c.env, c.get('coupleId'), 'memory.frame.updated', c.get('userId'), { frameId: id });
    const frames = await framesFor(c.env, c.get('coupleId'), c.get('userId'));
    return c.json(frames.find((f) => f.id === id)!, 201);
  });

  register(app, { method: 'patch', path: '/memories/frames/:id', summary: 'Move, restyle, crop or change the displayed shared memory on a frame', auth: 'couple', body: memoryFrameUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, memoryFrameUpdateSchema);
    const existing = await first<{ id: string; media_id: string | null; memory_id: string | null }>(c.env, 'SELECT id,media_id,memory_id FROM memory_wall_frames WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!existing) throw notFound();
    if (input.frameKey) {
      const frame = await first(c.env, "SELECT key FROM memories_asset_library WHERE kind='frame' AND key=? AND status='published'", input.frameKey);
      if (!frame) throw new ApiError(400, 'validation_failed', 'Choose an available frame style');
    }
    const nextMemory = input.memoryId !== undefined ? input.memoryId : existing.memory_id;
    const nextMediaInput = input.mediaId !== undefined ? input.mediaId : (input.memoryId !== undefined ? null : existing.media_id);
    let nextMedia = nextMediaInput;
    if (input.memoryId !== undefined || input.mediaId !== undefined) {
      const validated = await validateFrameMedia(c.env, c.get('coupleId'), c.get('userId'), nextMemory, nextMedia);
      nextMedia = validated.mediaId;
    }
    const cols: Record<string, string> = { frameKey: 'frame_key', styleKey: 'style_key', placement: 'placement', roomKey: 'room_key', x: 'x', y: 'y', scale: 'scale', rotation: 'rotation', slideshowEnabled: 'slideshow_enabled', slideshowIntervalSeconds: 'slideshow_interval_seconds', cropX: 'crop_x', cropY: 'crop_y', cropScale: 'crop_scale', caption: 'caption' };
    const sets: string[] = []; const args: unknown[] = [];
    for (const [key, col] of Object.entries(cols)) {
      const value = (input as Record<string, unknown>)[key];
      if (value !== undefined) { sets.push(`${col}=?`); args.push(typeof value === 'boolean' ? (value ? 1 : 0) : value ?? null); }
    }
    if (input.memoryId !== undefined) { sets.push('memory_id=?'); args.push(nextMemory ?? null); }
    if (input.mediaId !== undefined || input.memoryId !== undefined) { sets.push('media_id=?'); args.push(nextMedia); }
    sets.push('updated_at=?'); args.push(Date.now());
    await run(c.env, `UPDATE memory_wall_frames SET ${sets.join(',')} WHERE id=? AND couple_id=?`, ...args, existing.id, c.get('coupleId'));
    if (input.memoryId !== undefined || input.mediaId !== undefined) {
      await run(c.env, "DELETE FROM media_references WHERE ref_type='frame' AND ref_id=?", existing.id);
      if (nextMedia) await addMediaReference(c.env, { mediaId: nextMedia, coupleId: c.get('coupleId'), refType: 'frame', refId: existing.id, ownerId: c.get('userId') });
      if (existing.media_id) await recomputeMediaAccess(c.env, existing.media_id);
    }
    await publish(c.env, c.get('coupleId'), 'memory.frame.updated', c.get('userId'), { frameId: existing.id });
    const frames = await framesFor(c.env, c.get('coupleId'), c.get('userId'));
    return c.json(frames.find((f) => f.id === existing.id)!);
  });

  register(app, { method: 'delete', path: '/memories/frames/:id', summary: 'Remove a memory frame from the virtual home', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const existing = await first<{ id: string; media_id: string | null }>(c.env, 'SELECT id,media_id FROM memory_wall_frames WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!existing) throw notFound();
    await run(c.env, 'DELETE FROM memory_wall_frames WHERE id=? AND couple_id=?', existing.id, c.get('coupleId'));
    await run(c.env, "DELETE FROM media_references WHERE ref_type='frame' AND ref_id=?", existing.id);
    if (existing.media_id) await recomputeMediaAccess(c.env, existing.media_id);
    await publish(c.env, c.get('coupleId'), 'memory.frame.updated', c.get('userId'), { frameId: existing.id, deleted: true });
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Commemorative memory garden ------ */
  register(app, { method: 'get', path: '/memories/garden', summary: 'Symbolic commemorative plants connected to selected memories', auth: 'couple' }, requireUser, requireCouple(), async (c) =>
    c.json({ items: await gardenPlantsFor(c.env, c.get('coupleId'), c.get('userId')), notice: 'Commemorative plants are symbolic keepsakes. Their appearance never depends on activity, worship, private disclosures or relationship scores.' }));

  async function requireSharedMemory(c: { env: Env; get: (k: 'coupleId' | 'userId') => string }, memoryId: string | null | undefined) {
    if (!memoryId) return;
    const memory = await memoryRowForUser(c.env, memoryId, c.get('coupleId'), c.get('userId'));
    if (!memory) throw new ApiError(400, 'validation_failed', 'That memory is not available');
    if (memory.visibility !== 'shared' || memory.status !== 'active') throw new ApiError(400, 'validation_failed', 'Only explicitly shared memories can be linked to a commemorative plant');
  }

  register(app, { method: 'post', path: '/memories/garden', summary: 'Create a commemorative plant connected to a deliberately selected shared memory or note', auth: 'couple', body: gardenPlantSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, gardenPlantSchema);
    await requireSharedMemory(c, input.memoryId);
    const pos = input.position ?? (await first<{ n: number }>(c.env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM memory_garden_plants WHERE couple_id=?', c.get('coupleId')))?.n ?? 0;
    const id = uid(); const now = Date.now();
    await run(c.env, 'INSERT INTO memory_garden_plants (id,couple_id,created_by,plant_key,name,note,planted_on,memory_id,marker_key,flower_key,position,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), c.get('userId'), input.plantKey, input.name, input.note ?? null, input.plantedOn ?? isoToday(), input.memoryId ?? null, input.markerKey ?? null, input.flowerKey, pos, now, now);
    await track(c.env, 'memory_garden_plant_created', c.get('userId'), c.get('coupleId'));
    await publish(c.env, c.get('coupleId'), 'memory.garden.updated', c.get('userId'), { plantId: id });
    return c.json((await gardenPlantsFor(c.env, c.get('coupleId'), c.get('userId'))).find((p) => p.id === id)!, 201);
  });

  register(app, { method: 'patch', path: '/memories/garden/:id', summary: 'Edit a commemorative plant', auth: 'couple', body: gardenPlantUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, gardenPlantUpdateSchema);
    const existing = await first<{ id: string }>(c.env, 'SELECT id FROM memory_garden_plants WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!existing) throw notFound();
    if (input.memoryId !== undefined) await requireSharedMemory(c, input.memoryId);
    const cols: Record<string, string> = { plantKey: 'plant_key', name: 'name', note: 'note', plantedOn: 'planted_on', markerKey: 'marker_key', flowerKey: 'flower_key', position: 'position', memoryId: 'memory_id' };
    const sets: string[] = []; const args: unknown[] = [];
    for (const [key, col] of Object.entries(cols)) {
      const value = (input as Record<string, unknown>)[key];
      if (value !== undefined) { sets.push(`${col}=?`); args.push(value ?? null); }
    }
    sets.push('updated_at=?'); args.push(Date.now());
    await run(c.env, `UPDATE memory_garden_plants SET ${sets.join(',')} WHERE id=? AND couple_id=?`, ...args, existing.id, c.get('coupleId'));
    await publish(c.env, c.get('coupleId'), 'memory.garden.updated', c.get('userId'), { plantId: existing.id });
    return c.json((await gardenPlantsFor(c.env, c.get('coupleId'), c.get('userId'))).find((p) => p.id === existing.id)!);
  });

  register(app, { method: 'delete', path: '/memories/garden/:id', summary: 'Remove a commemorative plant (the linked memory is kept)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const plantId = c.req.param('id')!;
    const res = await run(c.env, 'DELETE FROM memory_garden_plants WHERE id=? AND couple_id=?', plantId, c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    await publish(c.env, c.get('coupleId'), 'memory.garden.updated', c.get('userId'), { plantId, deleted: true });
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/memories/capsules/:id/items', summary: 'Capsule items when due/opened (server-enforced)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await capsuleAccess(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const dto = await timeCapsuleDto(c.env, row, c.get('userId'));
    if (!dto.items) throw new ApiError(403, 'capsule_sealed', 'This capsule is sealed until its opening date');
    return c.json({ items: dto.items });
  });
}

export const _unusedHome = { all, validate, z };
