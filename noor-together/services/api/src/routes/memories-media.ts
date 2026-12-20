/** Our Memories media pipeline: upload sessions, validation, variants, authorized delivery, recent deletion and storage. */
import { RECENTLY_DELETED_DAYS, maxBytesForKind } from '@noor-together/memories';
import { mediaFinalizeSchema, mediaUploadSessionSchema, memoryPreferencesSchema, variantKindSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv } from '../env';
import { requireCouple } from '../lib/couple';
import { all, first, run, stmt, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import {
  abortUploadSession, accountExportBytes, authorizeMemoryMedia, createUploadSession, detectUploadedMime, ensureStorageAccount,
  finalizeUploadSession, getMediaRow, mediaAssetDto, memoryPrivacySummary, mediaVariantsFor, memoryPreferences,
  normalizedMime as normalizeMime, recordSharingEvent, reconcileStorage, sha256Hex, storageSummary, storageTransactions, updateMemoryPreferences,
} from '../lib/memories';
import { register } from '../lib/router';

const MAX_UPLOAD_BODY = 260 * 1024 * 1024;

export function normalizeMimeType(mime: string): string {
  return normalizeMime(mime);
}

export function memoriesMediaRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Upload sessions ------ */
  register(app, { method: 'post', path: '/memories/media/upload-sessions', summary: 'Authorize a private media upload and reserve storage', auth: 'couple', body: mediaUploadSessionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, mediaUploadSessionSchema);
    const session = await createUploadSession(c.env, {
      coupleId: c.get('coupleId'), ownerId: c.get('userId'), mime: input.mime, bytes: input.bytes, kind: input.kind,
      declaredWidth: input.declaredWidth, declaredHeight: input.declaredHeight, declaredDurationMs: input.declaredDurationMs,
      takenAt: input.takenAt ?? null, metadataRemoved: input.metadataRemoved, originalName: input.originalName,
      idempotencyKey: c.req.header('idempotency-key') ?? null,
    });
    return c.json(session, 201);
  });

  register(app, { method: 'get', path: '/memories/media/upload-sessions/:id', summary: 'Upload session status', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<{ id: string; owner_id: string; mime: string; kind: 'image' | 'video' | 'audio' | 'export'; declared_bytes: number; reserved_bytes: number; status: string; expires_at: number; media_id: string | null; created_at: number }>(c.env,
      'SELECT id,owner_id,mime,kind,declared_bytes,reserved_bytes,status,expires_at,media_id,created_at FROM media_upload_sessions WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!row || row.owner_id !== c.get('userId')) throw notFound();
    return c.json({ id: row.id, mime: row.mime, kind: row.kind, declaredBytes: row.declared_bytes, reservedBytes: row.reserved_bytes, status: row.status, expiresAt: row.expires_at, mediaId: row.media_id, uploadUrl: `/memories/media/upload-sessions/${row.id}/content`, createdAt: row.created_at });
  });

  register(app, { method: 'put', path: '/memories/media/upload-sessions/:id/content', summary: 'Upload raw private media bytes into an authorized session', auth: 'couple' }, requireUser, requireCouple(),
    bodyLimit({ maxSize: MAX_UPLOAD_BODY, onError: () => { throw new ApiError(413, 'payload_too_large', 'The upload is too large'); } }), async (c) => {
      const session = await first<{ id: string; owner_id: string; mime: string; status: string; declared_bytes: number; max_bytes: number; expires_at: number; r2_key_temp: string | null }>(c.env,
        'SELECT id,owner_id,mime,status,declared_bytes,max_bytes,expires_at,r2_key_temp FROM media_upload_sessions WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
      if (!session || session.owner_id !== c.get('userId')) throw notFound();
      if (['completed', 'aborted', 'expired', 'failed'].includes(session.status)) throw new ApiError(409, 'upload_closed', 'This upload session is closed');
      if (session.expires_at < Date.now()) {
        await abortUploadSession(c.env, session.id, c.get('coupleId'), c.get('userId'), 'expired');
        throw new ApiError(410, 'upload_expired', 'This upload expired. Start a new upload.');
      }
      const declared = normalizeMime(c.req.header('content-type') ?? '');
      if (declared !== session.mime) throw new ApiError(415, 'unsupported_media_type', 'The file type must match the upload session');
      const bytes = new Uint8Array(await c.req.arrayBuffer());
      if (!bytes.byteLength) throw new ApiError(400, 'validation_failed', 'The file is empty');
      if (bytes.byteLength > session.declared_bytes || bytes.byteLength > session.max_bytes) throw new ApiError(413, 'payload_too_large', 'The uploaded file is larger than authorized');
      const detected = detectUploadedMime(session.mime, bytes);
      if (!detected) throw new ApiError(415, 'unsupported_media_type', 'The file does not match its declared type');
      const key = `uploads/${c.get('coupleId')}/${session.id}`;
      await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: session.mime } });
      const checksum = await sha256Hex(bytes);
      await run(c.env, "UPDATE media_upload_sessions SET status='uploading', r2_key_temp=?, checksum=?, updated_at=? WHERE id=?", key, checksum, Date.now(), session.id);
      return c.json({ sessionId: session.id, receivedBytes: bytes.byteLength, checksum, status: 'uploading' });
    });

  register(app, { method: 'post', path: '/memories/media/upload-sessions/:id/finalize', summary: 'Validate the uploaded file, deduplicate, finalize and commit storage', auth: 'couple', body: mediaFinalizeSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, mediaFinalizeSchema);
    const result = await finalizeUploadSession(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'), input);
    if (!result.duplicate) await track(c.env, 'memory_media_finalized', c.get('userId'), c.get('coupleId'));
    return c.json(result, 201);
  });

  register(app, { method: 'post', path: '/memories/media/upload-sessions/:id/abort', summary: 'Cancel an upload and release its storage reservation', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    await abortUploadSession(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'), 'user_cancelled');
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Storage, privacy, prefs ------ */
  register(app, { method: 'get', path: '/memories/storage', summary: 'Shared storage usage, quota, breakdown and recent transactions', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const [storage, transactions] = await Promise.all([
      storageSummary(c.env, c.get('coupleId'), c.get('userId')),
      storageTransactions(c.env, c.get('coupleId')),
    ]);
    return c.json({ storage, transactions });
  });

  register(app, { method: 'post', path: '/memories/storage/reconcile', summary: 'Reconcile storage counters with actual media rows', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const storage = await reconcileStorage(c.env, c.get('coupleId'));
    return c.json({ storage, transactions: await storageTransactions(c.env, c.get('coupleId')) });
  });

  register(app, { method: 'get', path: '/memories/privacy', summary: 'Transparent memory privacy policy, sharing controls and recent sharing events', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const [preferences, events] = await Promise.all([
      memoryPreferences(c.env, c.get('userId'), c.get('coupleId')),
      all<{ id: string; resource_type: string; resource_id: string; actor_id: string | null; action: string; created_at: number }>(c.env, 'SELECT id,resource_type,resource_id,actor_id,action,created_at FROM memory_sharing_events WHERE couple_id=? ORDER BY created_at DESC LIMIT 50', c.get('coupleId')),
    ]);
    return c.json({
      policy: memoryPrivacySummary(), preferences,
      events: events.map((r) => ({ id: r.id, resourceType: r.resource_type, resourceId: r.resource_id, actorId: r.actor_id, action: r.action, createdAt: r.created_at })),
    });
  });

  register(app, { method: 'get', path: '/memories/preferences', summary: 'Memory resurfacing, anniversary, capsule and recap preferences', auth: 'couple' }, requireUser, requireCouple(), async (c) =>
    c.json(await memoryPreferences(c.env, c.get('userId'), c.get('coupleId'))));

  register(app, { method: 'patch', path: '/memories/preferences', summary: 'Update memory preferences', auth: 'couple', body: memoryPreferencesSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, memoryPreferencesSchema);
    return c.json(await updateMemoryPreferences(c.env, c.get('userId'), c.get('coupleId'), input));
  });

  register(app, { method: 'post', path: '/memories/media/:id/favorite', summary: 'Favorite a private media asset', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const asset = await authorizeMemoryMedia(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    await run(c.env, 'INSERT OR IGNORE INTO media_favorites (user_id,media_id,created_at) VALUES (?,?,?)', c.get('userId'), asset.id, Date.now());
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/memories/media/:id/favorite', summary: 'Remove a media favorite', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    await run(c.env, 'DELETE FROM media_favorites WHERE user_id=? AND media_id=?', c.get('userId'), c.req.param('id')!);
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Recent deletion ------ */
  register(app, { method: 'get', path: '/memories/media/deleted', summary: 'Recently deleted media owned by you with recovery window', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ id: string; owner_id: string; mime: string; bytes: number; kind: 'image' | 'video' | 'audio'; status: string; visibility: 'private' | 'couple'; width: number | null; height: number | null; duration_ms: number | null; taken_at: number | null; original_name: string | null; metadata_removed: number; created_at: number; deleted_at: number | null; delete_after: number; refs: number }>(c.env,
      `SELECT a.id,a.owner_id,a.mime,a.bytes,a.kind,a.status,a.visibility,a.width,a.height,a.duration_ms,a.taken_at,a.original_name,a.metadata_removed,a.created_at,a.deleted_at,
         COALESCE(d.delete_after, a.deleted_at + ?) AS delete_after,
         (SELECT COUNT(*) FROM media_references r WHERE r.media_id=a.id) AS refs
       FROM media_assets a LEFT JOIN media_deletion_jobs d ON d.media_id=a.id AND d.status='scheduled'
       WHERE a.couple_id=? AND a.owner_id=? AND a.status IN ('pending_deletion','available','archived') AND a.deleted_at IS NOT NULL ORDER BY a.deleted_at DESC LIMIT 100`,
      RECENTLY_DELETED_DAYS * 86_400_000, c.get('coupleId'), c.get('userId'));
    return c.json({ items: rows.map((r) => ({ id: r.id, ownerId: r.owner_id, mime: r.mime, bytes: r.bytes, kind: r.kind, status: r.status, visibility: r.visibility, width: r.width, height: r.height, durationMs: r.duration_ms, takenAt: r.taken_at, originalName: r.original_name, metadataRemoved: Boolean(r.metadata_removed), createdAt: r.created_at, deletedAt: r.deleted_at, deleteAfter: r.delete_after, referenced: r.refs > 0 })) });
  });

  register(app, { method: 'post', path: '/memories/media/:id/restore', summary: 'Restore media from recently deleted', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const asset = await first<{ id: string; owner_id: string; couple_id: string | null; deleted_at: number | null }>(c.env,
      'SELECT id,owner_id,couple_id,deleted_at FROM media_assets WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!asset || asset.owner_id !== c.get('userId')) throw notFound();
    if (!asset.deleted_at) return c.body(null, 204);
    const now = Date.now();
    await c.env.DB.batch([
      stmt(c.env, "UPDATE media_assets SET status='available', deleted_at=NULL WHERE id=?", asset.id),
      stmt(c.env, "UPDATE media_deletion_jobs SET status='cancelled', processed_at=? WHERE media_id=? AND status='scheduled'", now, asset.id),
    ]);
    await track(c.env, 'memory_media_restored', c.get('userId'), c.get('coupleId'));
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/memories/media/:id', summary: 'Move your own media to Recently Deleted (keeps references recoverable)', auth: 'couple', body: z.object({ confirm: z.literal('DELETE') }) }, requireUser, requireCouple(), async (c) => {
    await readBody(c, z.object({ confirm: z.literal('DELETE') }));
    const asset = await first<{ id: string; owner_id: string; bytes: number; status: string }>(c.env, 'SELECT id,owner_id,bytes,status FROM media_assets WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!asset || asset.owner_id !== c.get('userId')) throw notFound();
    if (asset.status === 'deleted') throw notFound();
    const now = Date.now();
    const deleteAfter = now + RECENTLY_DELETED_DAYS * 86_400_000;
    await c.env.DB.batch([
      stmt(c.env, "UPDATE media_assets SET status='pending_deletion', deleted_at=? WHERE id=?", now, asset.id),
      stmt(c.env, "UPDATE media_deletion_jobs SET status='cancelled' WHERE media_id=? AND status='scheduled'", asset.id),
      stmt(c.env, "INSERT INTO media_deletion_jobs (id,media_id,couple_id,requested_by,status,delete_after,created_at) VALUES (?,?,?,?,'scheduled',?,?)", uid(), asset.id, c.get('coupleId'), c.get('userId'), deleteAfter, now),
    ]);
    await recordSharingEvent(c.env, { coupleId: c.get('coupleId'), actorId: c.get('userId'), resourceType: 'media', resourceId: asset.id, action: 'deleted_recently' });
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/memories/media/:id/permanent', summary: 'Permanently delete your own unreferenced media', auth: 'couple', body: z.object({ confirm: z.literal('DELETE') }) }, requireUser, requireCouple(), async (c) => {
    await readBody(c, z.object({ confirm: z.literal('DELETE') }));
    const asset = await getMediaRow(c.env, c.req.param('id')!);
    if (!asset || asset.couple_id !== c.get('coupleId') || asset.owner_id !== c.get('userId')) throw notFound();
    const refs = await first<{ n: number }>(c.env, "SELECT COUNT(*) AS n FROM media_references WHERE media_id=? AND ref_type NOT IN ('export')", asset.id);
    if ((refs?.n ?? 0) > 0) throw new ApiError(409, 'media_in_use', 'Remove this media from memories, albums and scrapbooks before deleting it permanently');
    const variants = await all<{ r2_key: string }>(c.env, 'SELECT r2_key FROM media_variants WHERE media_id=?', asset.id);
    const keys = [...new Set([asset.r2_key, ...variants.map((v) => v.r2_key)])];
    if (keys.length) await c.env.MEDIA.delete(keys).catch(() => undefined);
    const now = Date.now();
    await c.env.DB.batch([
      stmt(c.env, "UPDATE media_assets SET status='deleted', purged_at=?, deleted_at=COALESCE(deleted_at,?), r2_key=? WHERE id=?", now, now, `purged:${asset.id}`, asset.id),
      stmt(c.env, 'DELETE FROM media_variants WHERE media_id=?', asset.id),
      stmt(c.env, "UPDATE media_deletion_jobs SET status='completed', processed_at=? WHERE media_id=? AND status='scheduled'", now, asset.id),
      stmt(c.env, 'UPDATE storage_accounts SET used_bytes=MAX(0,used_bytes-?), updated_at=? WHERE couple_id=?', asset.bytes, now, c.get('coupleId')),
      stmt(c.env, 'INSERT INTO storage_transactions (id,couple_id,media_id,kind,bytes,note,created_at) VALUES (?,?,?,?,?,?,?)', uid(), c.get('coupleId'), asset.id, 'delete', -asset.bytes, 'Media permanently deleted', now),
    ]);
    await track(c.env, 'memory_media_deleted', c.get('userId'), c.get('coupleId'));
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Variants & downloads ------ */
  register(app, { method: 'post', path: '/memories/media/:id/variants', summary: 'Upload an optimized derivative (thumbnail/gallery/fullscreen/preview)', auth: 'couple' }, requireUser, requireCouple(),
    bodyLimit({ maxSize: 13 * 1024 * 1024, onError: () => { throw new ApiError(413, 'payload_too_large', 'Variant files can be up to 12 MB'); } }), async (c) => {
      const asset = await authorizeMemoryMedia(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
      if (asset.owner_id !== c.get('userId') && asset.visibility !== 'couple') throw notFound();
      const kind = validate(variantKindSchema, c.req.header('x-variant-kind'));
      const mime = normalizeMime(c.req.header('content-type') ?? '');
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) throw new ApiError(415, 'unsupported_media_type', 'Variants must be JPEG, PNG or WebP');
      const bytes = new Uint8Array(await c.req.arrayBuffer());
      if (!bytes.byteLength || bytes.byteLength > maxBytesForKind('image') / 2) throw new ApiError(413, 'payload_too_large', 'Variant file is too large');
      if (detectUploadedMime(mime, bytes) !== mime) throw new ApiError(415, 'unsupported_media_type', 'The variant does not match its declared type');
      await ensureStorageAccount(c.env, c.get('coupleId'), c.get('userId'));
      const old = await first<{ r2_key: string; bytes: number }>(c.env, 'SELECT r2_key,bytes FROM media_variants WHERE media_id=? AND kind=?', asset.id, kind);
      // Charge only the net growth when replacing an existing variant of the same kind.
      const delta = bytes.byteLength - (old?.bytes ?? 0);
      if (!(await accountExportBytes(c.env, c.get('coupleId'), c.get('userId'), delta, `Media ${kind} variant`, asset.id))) {
        throw new ApiError(402, 'storage_full', 'Your shared memory storage is full');
      }
      const key = `couples/${c.get('coupleId')}/variants/${asset.id}-${kind}`;
      await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: mime } });
      if (old && old.r2_key !== key) await c.env.MEDIA.delete(old.r2_key).catch(() => undefined);
      await c.env.DB.batch([
        stmt(c.env, `INSERT INTO media_variants (id,media_id,kind,r2_key,mime,bytes,created_at) VALUES (?,?,?,?,?,?,?)
          ON CONFLICT(media_id,kind) DO UPDATE SET r2_key=excluded.r2_key, mime=excluded.mime, bytes=excluded.bytes, created_at=excluded.created_at`,
          uid(), asset.id, kind, key, mime, bytes.byteLength, Date.now()),
        stmt(c.env, "UPDATE media_processing_jobs SET status='completed', progress=100, updated_at=?, completed_at=? WHERE media_id=? AND status IN ('queued','running')", Date.now(), Date.now(), asset.id),
      ]);
      return c.json({ mediaId: asset.id, kind, mime, bytes: bytes.byteLength }, 201);
    });

  register(app, { method: 'get', path: '/memories/media/:id/info', summary: 'Media metadata, variants and favorite flag (authorized)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const asset = await authorizeMemoryMedia(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const refs = await first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM media_references WHERE media_id=?', asset.id);
    return c.json({ asset: mediaAssetDto(asset, await mediaVariantsFor(c.env, asset.id)), referenceCount: refs?.n ?? 0 });
  });

  register(app, { method: 'get', path: '/memories/media/:id', summary: 'Authorized private media streaming with optional variant and byte ranges. No public URLs.', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const asset = await authorizeMemoryMedia(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const variantQuery = c.req.query('variant');
    let r2Key = asset.r2_key;
    let mime = asset.mime;
    let total = asset.bytes;
    if (variantQuery) {
      const kind = validate(variantKindSchema, variantQuery);
      const variant = await first<{ r2_key: string; mime: string; bytes: number }>(c.env, 'SELECT r2_key,mime,bytes FROM media_variants WHERE media_id=? AND kind=?', asset.id, kind);
      if (variant) { r2Key = variant.r2_key; mime = variant.mime; total = variant.bytes; }
    }
    const headers = { 'content-type': mime, 'cache-control': 'private, no-store', 'accept-ranges': 'bytes', 'content-disposition': 'inline' };
    const range = c.req.header('range');
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (!match) return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${total}` } });
      let start: number; let end: number;
      if (match[1] === '' && match[2]) { start = Math.max(0, total - Number(match[2])); end = total - 1; }
      else { start = Number(match[1]); end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1; }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= total) {
        return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${total}` } });
      }
      const length = end - start + 1;
      const partial = await c.env.MEDIA.get(r2Key, { range: { offset: start, length } });
      if (!partial) throw notFound();
      return new Response(partial.body, { status: 206, headers: { ...headers, 'content-range': `bytes ${start}-${end}/${total}`, 'content-length': String(length) } });
    }
    const object = await c.env.MEDIA.get(r2Key);
    if (!object) throw notFound();
    return new Response(object.body, { status: 200, headers: { ...headers, 'content-length': String(total) } });
  });
}
