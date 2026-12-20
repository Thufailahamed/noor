/**
 * Our Memories domain helpers: authorization, media hydration, reference tracking, storage accounting,
 * search indexing, export jobs, time capsules and background maintenance.
 *
 * Everything is scoped by the session's couple membership. Private content is filtered in SQL and never
 * returned to a spouse unless explicitly shared. Sealed capsule contents are only returned once due/opened.
 */
import {
  MEMORY_LIMITS, RECENTLY_DELETED_DAYS, UPLOAD_SESSION_TTL_MS, buildFilmTimeline, buildTextPdf, filmTemplates,
  maxBytesForKind, mediaKindForMime, normalizeSearchText, storagePolicy, type PdfLine, type FilmItemInput,
} from '@noor-together/memories';
import type {
  AlbumCoverSettingsDto, AlbumDetailDto, AlbumDto, AlbumMediaItemDto, AnnualRecapDto, AnnualRecapItemDto, AnniversaryDateDto,
  AnniversaryPresentationDto, AnniversarySettingsDto, DeletedMediaDto, FilmTimelineDto, MediaAssetDto, MediaUploadSessionDto,
  MediaVariantDto, MemoriesDashboardDto, MemoriesPrivacyDto, MemoryCalendarDayDto, MemoryDto, MemoryExportJobDto, MemoryFrameDto,
  MemoryGardenPlantDto, MemoryLocationDto, MemoryMapDto, MemoryMediaDto, MemoryPreferencesDto, MemorySharingEventDto, MilestoneDto,
  OnThisDayDto, OnThisDayGroup, StorageSummaryDto, StorageTransactionDto, TimeCapsuleDto, TimeCapsuleItemDto, TimelineDto,
  TimelineEntryDto, TravelCollectionDto, WeddingBookDto,
} from '@noor-together/types';
import type { AppEnv, Env, MemoryJob } from '../env';
import { entitlementsFor } from './entitlements';
import { notifySafe, recordConnectionEvent } from './connection';
import { publish } from './couple';
import { all, first, run, stmt, track, uid } from './db';
import { ApiError, notFound } from './http';

/* ------------------------------------------------------------------------------------------------------------
 * Row types & small utilities
 * ---------------------------------------------------------------------------------------------------------- */

export interface MemoryRow {
  id: string; couple_id: string; author_id: string; title: string; note: string | null; happened_on: string; media_id: string | null;
  created_at: number; updated_at: number; description: string | null; personal_notes: string | null; happened_at: number | null;
  timezone: string; category: string; visibility: 'private' | 'shared'; status: 'draft' | 'active' | 'archived';
  is_favorite: number; is_first: number; cover_media_id: string | null; milestone_id: string | null; version: number;
  deleted_at: number | null; search_text: string; is_fav?: number; rowid_?: number;
}

export interface MediaRow {
  id: string; couple_id: string | null; owner_id: string; r2_key: string; mime: string; bytes: number; created_at: number;
  kind: 'image' | 'video' | 'audio' | 'export'; status: string; visibility: 'private' | 'couple'; width: number | null;
  height: number | null; duration_ms: number | null; taken_at: number | null; original_name: string | null; checksum: string | null;
  metadata_removed: number; upload_session_id: string | null; deleted_at: number | null; purged_at: number | null;
  favorite?: number;
}

export interface ExportJobRow {
  id: string; couple_id: string; requested_by: string | null; kind: string; ref_id: string | null; format: string; options: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled'; progress: number; result_media_id: string | null;
  result_payload: string | null; error: string | null; created_at: number; updated_at: number; completed_at: number | null;
}

export interface CapsuleRow {
  id: string; couple_id: string; created_by: string | null; title: string; description: string | null; capsule_style_key: string;
  open_on: string; open_at: number; timezone: string; status: 'draft' | 'sealed' | 'opened' | 'cancelled'; sealed_at: number | null;
  opened_at: number | null; opened_by: string | null; cancelled_at: number | null; created_at: number; updated_at: number;
}

export const MEMORY_SELECT = `m.id,m.couple_id,m.author_id,m.title,m.note,m.happened_on,m.media_id,m.created_at,m.updated_at,
  m.description,m.personal_notes,m.happened_at,m.timezone,m.category,m.visibility,m.status,m.is_favorite,m.is_first,
  m.cover_media_id,m.milestone_id,m.version,m.deleted_at,m.search_text`;

const isUnique = (error: unknown, needle = 'UNIQUE') => String(error).includes(needle);
const escapeLike = (value: string) => value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');

/** Normalises a media row to its public DTO. R2 keys are never exposed. */
export function mediaAssetDto(row: MediaRow, variants?: MediaVariantDto[]): MediaAssetDto {
  return {
    id: row.id,
    kind: row.kind,
    mime: row.mime,
    bytes: row.bytes,
    width: row.width,
    height: row.height,
    durationMs: row.duration_ms,
    takenAt: row.taken_at,
    originalName: row.original_name,
    status: row.status as MediaAssetDto['status'],
    ownerId: row.owner_id,
    visibility: row.visibility,
    favorite: Boolean(row.favorite),
    metadataRemoved: Boolean(row.metadata_removed),
    createdAt: row.created_at,
    deletedAt: row.deleted_at ?? null,
    ...(variants ? { variants } : null),
  };
}

export async function mediaVariantsFor(env: Env, mediaId: string): Promise<MediaVariantDto[]> {
  const rows = await all<{ kind: MediaVariantDto['kind']; mime: string; bytes: number; width: number | null; height: number | null }>(env,
    'SELECT kind,mime,bytes,width,height FROM media_variants WHERE media_id=? ORDER BY CASE kind WHEN \'original\' THEN 0 WHEN \'thumbnail\' THEN 1 WHEN \'gallery\' THEN 2 WHEN \'fullscreen\' THEN 3 ELSE 4 END', mediaId);
  return rows;
}

export async function getMediaRow(env: Env, id: string): Promise<MediaRow | null> {
  return (await first<MediaRow>(env, 'SELECT * FROM media_assets WHERE id=?', id)) ?? null;
}

async function getMediaRowWithFavorite(env: Env, id: string, userId: string): Promise<MediaRow | null> {
  return (await first<MediaRow>(env,
    'SELECT a.*, EXISTS (SELECT 1 FROM media_favorites f WHERE f.media_id=a.id AND f.user_id=?) AS favorite FROM media_assets a WHERE a.id=?', userId, id)) ?? null;
}

/* ------------------------------------------------------------------------------------------------------------
 * Memory hydration
 * ---------------------------------------------------------------------------------------------------------- */

interface LocationRow { memory_id: string; couple_id: string; label: string | null; city: string | null; country: string | null; precision: MemoryLocationDto['precision']; approx_lat: number | null; approx_lng: number | null }

function locationDto(row: LocationRow | undefined): MemoryLocationDto | null {
  if (!row) return null;
  if (row.precision === 'none' && !row.label && !row.city && !row.country) return null;
  const round = (n: number | null) => (n === null || n === undefined ? null : Math.round(n * 100) / 100);
  return { label: row.label, city: row.city, country: row.country, precision: row.precision, latitude: round(row.approx_lat), longitude: round(row.approx_lng) };
}

async function memoryMediaMap(env: Env, memoryIds: string[], userId: string) {
  const map = new Map<string, MemoryMediaDto[]>();
  if (!memoryIds.length) return map;
  const marks = memoryIds.map(() => '?').join(',');
  const rows = await all<{
    memory_id: string; role: MemoryMediaDto['role']; caption: string | null; alt_text: string | null; position: number;
    id: string; kind: 'image' | 'video' | 'audio'; mime: string; bytes: number; width: number | null; height: number | null;
    duration_ms: number | null; taken_at: number | null; created_at: number; favorite: number;
  }>(env,
    `SELECT mm.memory_id,mm.role,mm.caption,mm.alt_text,mm.position,a.id,a.kind,a.mime,a.bytes,a.width,a.height,a.duration_ms,a.taken_at,a.created_at,
       EXISTS (SELECT 1 FROM media_favorites f WHERE f.media_id=a.id AND f.user_id=?) AS favorite
     FROM memory_media mm JOIN media_assets a ON a.id=mm.media_id
     WHERE mm.memory_id IN (${marks}) AND a.status NOT IN ('deleted','failed')
     ORDER BY mm.memory_id, mm.position`, userId, ...memoryIds);
  for (const r of rows) {
    const list = map.get(r.memory_id) ?? [];
    list.push({
      id: r.id, role: r.kind === 'audio' ? 'voice' : r.role, kind: r.kind, mime: r.mime, bytes: r.bytes, width: r.width, height: r.height,
      durationMs: r.duration_ms, takenAt: r.taken_at, caption: r.caption, altText: r.alt_text, position: r.position,
      favorite: Boolean(r.favorite), createdAt: r.created_at,
    });
    map.set(r.memory_id, list);
  }
  return map;
}

export async function hydrateMemories(env: Env, userId: string, coupleId: string, rows: MemoryRow[]): Promise<MemoryDto[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const marks = ids.map(() => '?').join(',');
  const [media, tags, albumLinks, legacyAlbumLinks, scrapbookLinks, locations] = await Promise.all([
    memoryMediaMap(env, ids, userId),
    all<{ memory_id: string; name: string }>(env, `SELECT l.memory_id,t.name FROM memory_tag_links l JOIN memory_tags t ON t.id=l.tag_id WHERE l.memory_id IN (${marks}) ORDER BY t.name`, ...ids),
    all<{ memory_id: string; album_id: string }>(env, `SELECT DISTINCT memory_id, album_id FROM album_media WHERE memory_id IN (${marks})`, ...ids),
    all<{ memory_id: string; album_id: string }>(env, `SELECT memory_id, album_id FROM memory_album_items WHERE memory_id IN (${marks})`, ...ids),
    all<{ memory_id: string; scrapbook_id: string }>(env, `SELECT memory_id, scrapbook_id FROM scrapbook_memory_links WHERE memory_id IN (${marks})`, ...ids),
    all<LocationRow>(env, `SELECT * FROM memory_locations WHERE memory_id IN (${marks})`, ...ids),
  ]);
  const tagMap = new Map<string, string[]>();
  for (const t of tags) tagMap.set(t.memory_id, [...(tagMap.get(t.memory_id) ?? []), t.name]);
  const albumMap = new Map<string, Set<string>>();
  for (const a of [...albumLinks, ...legacyAlbumLinks]) {
    const set = albumMap.get(a.memory_id) ?? new Set<string>();
    set.add(a.album_id);
    albumMap.set(a.memory_id, set);
  }
  const scrapbookMap = new Map<string, string[]>();
  for (const s of scrapbookLinks) scrapbookMap.set(s.memory_id, [...(scrapbookMap.get(s.memory_id) ?? []), s.scrapbook_id]);
  const locationMap = new Map(locations.map((l) => [l.memory_id, l]));
  return rows.map((r): MemoryDto => {
    const mine = r.author_id === userId;
    const list = media.get(r.id) ?? [];
    const cover = r.cover_media_id ?? r.media_id ?? list.find((m) => m.kind === 'image')?.id ?? null;
    return {
      id: r.id, coupleId: r.couple_id, authorId: r.author_id, title: r.title,
      description: r.description ?? r.note ?? null, personalNotes: mine ? (r.personal_notes ?? null) : null,
      happenedOn: r.happened_on, happenedAt: r.happened_at ?? null, timezone: r.timezone ?? 'UTC', category: r.category ?? 'everyday',
      tags: tagMap.get(r.id) ?? [], visibility: r.visibility, status: r.status, isFavorite: Boolean(r.is_fav ?? r.is_favorite),
      isFirst: Boolean(r.is_first), coverMediaId: cover, milestoneId: r.milestone_id ?? null,
      albumIds: [...(albumMap.get(r.id) ?? [])], scrapbookIds: scrapbookMap.get(r.id) ?? [],
      location: locationDto(locationMap.get(r.id)),
      media: list, createdAt: r.created_at, updatedAt: r.updated_at, version: r.version,
      mine, canEdit: mine, canDelete: mine,
    };
  });
}

export async function memoryRowForUser(env: Env, id: string, coupleId: string, userId: string): Promise<MemoryRow | null> {
  return (await first<MemoryRow>(env,
    `SELECT ${MEMORY_SELECT}, EXISTS (SELECT 1 FROM memory_favorites f WHERE f.memory_id=m.id AND f.user_id=?) AS is_fav
     FROM memories m WHERE m.id=? AND m.couple_id=? AND m.deleted_at IS NULL
       AND (m.author_id=? OR (m.visibility='shared' AND m.status<>'draft'))`,
    userId, id, coupleId, userId)) ?? null;
}

export async function accessibleMemory(env: Env, id: string, coupleId: string, userId: string): Promise<MemoryDto> {
  const row = await memoryRowForUser(env, id, coupleId, userId);
  if (!row) throw notFound();
  return (await hydrateMemories(env, userId, coupleId, [row]))[0]!;
}

/* ------------------------------------------------------------------------------------------------------------
 * Media authorization, references & access recomputation
 * ---------------------------------------------------------------------------------------------------------- */

export async function canAccessMemoryMedia(env: Env, asset: MediaRow, coupleId: string, userId: string): Promise<boolean> {
  if (asset.status === 'deleted' || asset.status === 'failed') return false;
  if (asset.owner_id === userId) return asset.couple_id === null || asset.couple_id === coupleId;
  if (asset.couple_id !== coupleId) return false;
  if (asset.status === 'pending_deletion') return false;
  return asset.visibility === 'couple';
}

export async function authorizeMemoryMedia(env: Env, mediaId: string, coupleId: string, userId: string): Promise<MediaRow> {
  const asset = await getMediaRowWithFavorite(env, mediaId, userId);
  if (!asset) throw notFound();
  if (!(await canAccessMemoryMedia(env, asset, coupleId, userId))) throw notFound();
  return asset;
}

/**
 * Recomputes whether a stored asset is visible to the spouse. The uploader always keeps access. An asset becomes
 * couple-visible only when referenced by a shared memory, shared album, shared scrapbook, film, display, export,
 * or an opened time capsule. Removing the last shared reference returns it to private.
 */
export async function recomputeMediaAccess(env: Env, mediaId: string): Promise<void> {
  const asset = await first<{ couple_id: string | null; owner_id: string }>(env, 'SELECT couple_id,owner_id FROM media_assets WHERE id=?', mediaId);
  if (!asset || !asset.couple_id) return;
  const row = await first<{ ok: number }>(env,
    `SELECT 1 AS ok WHERE EXISTS (
       SELECT 1 FROM media_references r WHERE r.media_id=?1 AND (
         (r.ref_type='memory' AND EXISTS (SELECT 1 FROM memories m WHERE m.id=r.ref_id AND m.visibility='shared' AND m.status<>'draft' AND m.deleted_at IS NULL))
         OR (r.ref_type='album' AND EXISTS (SELECT 1 FROM memory_albums a WHERE a.id=r.ref_id AND a.visibility='shared' AND a.status='active' AND a.deleted_at IS NULL))
         OR (r.ref_type='scrapbook' AND EXISTS (SELECT 1 FROM scrapbooks s WHERE s.id=r.ref_id AND s.visibility='shared' AND s.deleted_at IS NULL AND s.status<>'archived'))
         OR r.ref_type IN ('frame','garden','film','export','keepsake')
         OR (r.ref_type='creative' AND EXISTS (SELECT 1 FROM creative_projects cp WHERE cp.id=r.ref_id AND cp.visibility='shared' AND cp.deleted_at IS NULL AND cp.status NOT IN ('deleted','archived')))
         OR (r.ref_type='film_project' AND EXISTS (SELECT 1 FROM film_projects fp WHERE fp.id=r.ref_id AND fp.visibility='shared' AND fp.deleted_at IS NULL AND fp.status<>'archived'))
         OR (r.ref_type='print_project' AND EXISTS (SELECT 1 FROM print_projects pp WHERE pp.id=r.ref_id AND pp.visibility='shared' AND pp.deleted_at IS NULL AND pp.status<>'archived'))
         OR (r.ref_type='gift' AND EXISTS (SELECT 1 FROM digital_gifts g WHERE g.id=r.ref_id AND g.deleted_at IS NULL AND g.status IN ('sent','opened')))
         OR (r.ref_type='capsule' AND EXISTS (SELECT 1 FROM time_capsules c WHERE c.id=r.ref_id AND c.status='opened'))
       )
     ) OR EXISTS (
       SELECT 1 FROM album_media am JOIN memory_albums a ON a.id=am.album_id
       WHERE am.media_id=?1 AND a.visibility='shared' AND a.status='active' AND a.deleted_at IS NULL
     ) OR EXISTS (SELECT 1 FROM memory_media mm WHERE mm.media_id=?1 AND mm.memory_id IN (
       SELECT id FROM memories WHERE visibility='shared' AND status<>'draft' AND deleted_at IS NULL
     ))`,
    mediaId);
  const visibility = row?.ok ? 'couple' : 'private';
  await run(env, 'UPDATE media_assets SET visibility=? WHERE id=?', visibility, mediaId);
}

export async function addMediaReference(env: Env, input: { mediaId: string; coupleId: string; refType: string; refId: string; ownerId: string | null }): Promise<void> {
  await run(env, 'INSERT OR IGNORE INTO media_references (id,media_id,couple_id,ref_type,ref_id,owner_id,created_at) VALUES (?,?,?,?,?,?,?)',
    uid(), input.mediaId, input.coupleId, input.refType, input.refId, input.ownerId, Date.now());
  await recomputeMediaAccess(env, input.mediaId);
}

export async function removeMediaReference(env: Env, mediaId: string, refType: string, refId: string): Promise<void> {
  await run(env, 'DELETE FROM media_references WHERE media_id=? AND ref_type=? AND ref_id=?', mediaId, refType, refId);
  await recomputeMediaAccess(env, mediaId);
}

export async function assertAttachableMedia(env: Env, mediaId: string, coupleId: string, userId: string): Promise<MediaRow> {
  const asset = await getMediaRow(env, mediaId);
  if (!asset || asset.couple_id !== coupleId || !['available', 'pending_deletion'].includes(asset.status)) {
    throw new ApiError(400, 'invalid_media', 'That file is not available in your private space');
  }
  if (asset.owner_id !== userId && asset.visibility !== 'couple') throw new ApiError(400, 'invalid_media', 'That file is not available to you');
  return asset;
}

export async function fetchMediaWithFavorite(env: Env, id: string, userId: string): Promise<MediaAssetDto | null> {
  const row = await getMediaRowWithFavorite(env, id, userId);
  if (!row) return null;
  return mediaAssetDto(row, await mediaVariantsFor(env, id));
}

export async function hydrateAlbumItems(env: Env, albumId: string, userId: string): Promise<AlbumMediaItemDto[]> {
  const rows = await all<{
    id: string; media_id: string; memory_id: string | null; caption: string | null; position: number; is_favorite: number; added_by: string | null; created_at: number;
    asset_kind: MediaRow['kind']; asset_mime: string; asset_bytes: number; asset_width: number | null; asset_height: number | null;
    asset_duration: number | null; asset_taken_at: number | null; asset_created_at: number; asset_owner: string; asset_status: string;
    asset_visibility: 'private' | 'couple'; asset_metadata_removed: number; asset_deleted_at: number | null; asset_favorite: number;
  }>(env,
    `SELECT am.id,am.media_id,am.memory_id,am.caption,am.position,am.is_favorite,am.added_by,am.created_at,
       a.kind AS asset_kind,a.mime AS asset_mime,a.bytes AS asset_bytes,a.width AS asset_width,a.height AS asset_height,
       a.duration_ms AS asset_duration,a.taken_at AS asset_taken_at,a.created_at AS asset_created_at,a.owner_id AS asset_owner,
       a.status AS asset_status,a.visibility AS asset_visibility,a.metadata_removed AS asset_metadata_removed,a.deleted_at AS asset_deleted_at,
       EXISTS (SELECT 1 FROM media_favorites f WHERE f.media_id=a.id AND f.user_id=?) AS asset_favorite
     FROM album_media am JOIN media_assets a ON a.id=am.media_id
     WHERE am.album_id=? AND a.status NOT IN ('deleted','failed') ORDER BY am.position, am.created_at`, userId, albumId);
  return rows.map((r) => ({
    id: r.id, mediaId: r.media_id, memoryId: r.memory_id, caption: r.caption, position: r.position, favorite: Boolean(r.is_favorite),
    addedBy: r.added_by ?? '', createdAt: r.created_at,
    asset: mediaAssetDto({
      id: r.media_id, couple_id: null, owner_id: r.asset_owner, r2_key: '', mime: r.asset_mime, bytes: r.asset_bytes, created_at: r.asset_created_at,
      kind: r.asset_kind, status: r.asset_status, visibility: r.asset_visibility, width: r.asset_width, height: r.asset_height,
      duration_ms: r.asset_duration, taken_at: r.asset_taken_at, original_name: null, checksum: null, metadata_removed: r.asset_metadata_removed,
      upload_session_id: null, deleted_at: r.asset_deleted_at, purged_at: null, favorite: r.asset_favorite,
    }),
  }));
}

export async function albumDto(env: Env, row: Record<string, unknown>, userId: string): Promise<AlbumDto> {
  const id = String(row.id);
  const coupleId = String(row.couple_id);
  const ownerId = String(row.owner_id ?? row.created_by ?? '');
  const members = await all<{ user_id: string; role: 'owner' | 'contributor' }>(env, 'SELECT user_id,role FROM album_members WHERE album_id=? AND removed_at IS NULL', id);
  const count = await first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM album_media am JOIN media_assets a ON a.id=am.media_id WHERE am.album_id=? AND a.status NOT IN ('deleted','failed')", id);
  const cover = await first<{ media_id: string | null; crop_x: number; crop_y: number; crop_scale: number; frame_style: string; background_key: string }>(env, 'SELECT * FROM album_cover_settings WHERE album_id=?', id);
  const coverSettings: AlbumCoverSettingsDto = {
    mediaId: cover?.media_id ?? (row.cover_media_id as string | null) ?? null,
    cropX: cover?.crop_x ?? 0, cropY: cover?.crop_y ?? 0, cropScale: cover?.crop_scale ?? 1,
    frameStyle: cover?.frame_style ?? 'none', backgroundKey: cover?.background_key ?? 'paper-default',
  };
  const isMember = members.some((m) => m.user_id === userId) || ownerId === userId;
  const mine = ownerId === userId;
  return {
    id, name: String(row.name), description: (row.description as string | null) ?? null, templateKey: (row.template_key as string | null) ?? null,
    category: (row.category as string | null) ?? null, coverMediaId: coverSettings.mediaId, coverSettings,
    status: (row.status as AlbumDto['status']) ?? 'active', visibility: (row.visibility as AlbumDto['visibility']) ?? 'shared',
    ownerId, members: members.map((m) => ({ userId: m.user_id, role: m.role })), mediaCount: count?.n ?? 0,
    createdAt: Number(row.created_at), updatedAt: Number(row.updated_at), mine, canEdit: isMember && ((row.visibility as string) === 'shared' || mine),
    canDelete: mine && Boolean(coupleId),
  };
}

export async function ensureDefaultAlbumMembers(env: Env, albumId: string, ownerId: string, partnerId: string | null): Promise<void> {
  const now = Date.now();
  await run(env, 'INSERT OR IGNORE INTO album_members (album_id,user_id,role,added_at) VALUES (?,?,?,?)', albumId, ownerId, 'owner', now);
  if (partnerId) await run(env, 'INSERT OR IGNORE INTO album_members (album_id,user_id,role,added_at) VALUES (?,?,?,?)', albumId, partnerId, 'contributor', now);
}

export async function ensureAlbumNotPrivateForPartner(env: Env, albumId: string, userId: string): Promise<{ row: Record<string, unknown> }> {
  const row = await first<Record<string, unknown>>(env, 'SELECT * FROM memory_albums WHERE id=? AND deleted_at IS NULL', albumId);
  if (!row) throw notFound();
  if (String(row.visibility) === 'private' && String(row.owner_id ?? '') !== userId) throw notFound();
  return { row };
}

/* ------------------------------------------------------------------------------------------------------------
 * Tags, search documents & memory media synchronization
 * ---------------------------------------------------------------------------------------------------------- */

export async function syncMemoryTags(env: Env, coupleId: string, memoryId: string, tags: string[]): Promise<void> {
  const clean = [...new Set(tags.map((t) => t.trim()).filter(Boolean).map((t) => t.slice(0, 30)))].slice(0, 20);
  await run(env, 'DELETE FROM memory_tag_links WHERE memory_id=?', memoryId);
  for (const name of clean) {
    const normalized = name.toLowerCase();
    let tag = await first<{ id: string }>(env, 'SELECT id FROM memory_tags WHERE couple_id=? AND name_normalized=?', coupleId, normalized);
    if (!tag) {
      const id = uid();
      try {
        await run(env, 'INSERT INTO memory_tags (id,couple_id,name,name_normalized,created_at) VALUES (?,?,?,?,?)', id, coupleId, name, normalized, Date.now());
        tag = { id };
      } catch (error) {
        if (!isUnique(error)) throw error;
        tag = (await first<{ id: string }>(env, 'SELECT id FROM memory_tags WHERE couple_id=? AND name_normalized=?', coupleId, normalized))!;
      }
    }
    await run(env, 'INSERT OR IGNORE INTO memory_tag_links (memory_id,tag_id) VALUES (?,?)', memoryId, tag.id);
  }
}

/** Rebuilds the searchable text for a memory. Only user-entered metadata is indexed — never AI-inferred data. */
export async function reindexMemorySearch(env: Env, memoryId: string): Promise<void> {
  const m = await first<MemoryRow>(env, `SELECT ${MEMORY_SELECT} FROM memories m WHERE m.id=?`, memoryId);
  if (!m) return;
  const [tags, albums, milestones, location, media] = await Promise.all([
    all<{ name: string }>(env, 'SELECT t.name FROM memory_tag_links l JOIN memory_tags t ON t.id=l.tag_id WHERE l.memory_id=?', memoryId),
    all<{ name: string }>(env, `SELECT DISTINCT a.name FROM (
      SELECT album_id FROM memory_album_items WHERE memory_id=? UNION SELECT album_id FROM album_media WHERE memory_id=?) x
      JOIN memory_albums a ON a.id=x.album_id WHERE a.deleted_at IS NULL`, memoryId, memoryId),
    all<{ title: string }>(env, 'SELECT title FROM relationship_milestones WHERE id=? AND deleted_at IS NULL', m.milestone_id ?? ''),
    first<LocationRow>(env, 'SELECT * FROM memory_locations WHERE memory_id=?', memoryId),
    all<{ caption: string | null; alt_text: string | null }>(env, 'SELECT caption,alt_text FROM memory_media WHERE memory_id=?', memoryId),
  ]);
  // Personal notes are author-only and intentionally excluded from the shared search index.
  const body = normalizeSearchText(
    m.title, m.description, m.category, m.happened_on, ...tags.map((t) => t.name), ...albums.map((a) => a.name),
    ...milestones.map((x) => x.title), location?.label, location?.city, location?.country,
    ...media.flatMap((x) => [x.caption, x.alt_text]),
  );
  await env.DB.batch([
    stmt(env, `INSERT INTO memory_search_documents (memory_id,couple_id,author_id,visibility,status,body) VALUES (?,?,?,?,?,?)
      ON CONFLICT(memory_id) DO UPDATE SET couple_id=excluded.couple_id,author_id=excluded.author_id,visibility=excluded.visibility,status=excluded.status,body=excluded.body`,
      memoryId, m.couple_id, m.author_id, m.visibility, m.status, body),
    stmt(env, 'DELETE FROM memory_search_fts WHERE memory_id=?', memoryId),
    stmt(env, 'INSERT INTO memory_search_fts (memory_id,couple_id,body) VALUES (?,?,?)', memoryId, m.couple_id, body),
  ]);
}

export async function removeMemorySearchIndex(env: Env, memoryId: string): Promise<void> {
  await env.DB.batch([
    stmt(env, 'DELETE FROM memory_search_fts WHERE memory_id=?', memoryId),
    stmt(env, 'DELETE FROM memory_search_documents WHERE memory_id=?', memoryId),
  ]);
}

export async function syncMemoryMedia(
  env: Env, input: {
    memoryId: string; coupleId: string; authorId: string; visibility: 'private' | 'shared';
    media: Array<{ mediaId: string; role?: string; caption?: string | null; altText?: string | null; position?: number }>;
  },
): Promise<void> {
  // Ownership/validation first, before touching existing links.
  const existingLinks = await all<{ media_id: string }>(env, 'SELECT media_id FROM memory_media WHERE memory_id=?', input.memoryId);
  const assets = new Map<string, MediaRow>();
  for (const item of input.media) {
    if (!assets.has(item.mediaId)) assets.set(item.mediaId, await assertAttachableMedia(env, item.mediaId, input.coupleId, input.authorId));
  }
  const now = Date.now();
  const keep = new Set(input.media.map((m) => m.mediaId));
  for (const old of existingLinks) {
    if (!keep.has(old.media_id)) {
      await run(env, 'DELETE FROM memory_media WHERE memory_id=? AND media_id=?', input.memoryId, old.media_id);
      await removeMediaReference(env, old.media_id, 'memory', input.memoryId);
    }
  }
  for (const [index, item] of input.media.entries()) {
    const asset = assets.get(item.mediaId)!;
    const role = item.role === 'cover' ? 'cover' : item.role === 'voice' || asset.kind === 'audio' ? 'voice' : item.role === 'video' || asset.kind === 'video' ? 'video' : 'gallery';
    await run(env, `INSERT INTO memory_media (memory_id,media_id,role,caption,alt_text,position,created_at) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(memory_id,media_id) DO UPDATE SET role=excluded.role, caption=excluded.caption, alt_text=excluded.alt_text, position=excluded.position`,
      input.memoryId, item.mediaId, role, item.caption ?? null, item.altText ?? null, item.position ?? index, now);
    await addMediaReference(env, { mediaId: item.mediaId, coupleId: input.coupleId, refType: 'memory', refId: input.memoryId, ownerId: input.authorId });
  }
}

export async function syncMemoryLocation(
  env: Env, input: { memoryId: string; coupleId: string; location?: { label?: string | null; city?: string | null; country?: string | null; precision?: MemoryLocationDto['precision']; latitude?: number | null; longitude?: number | null } | null },
): Promise<void> {
  if (input.location === undefined) return;
  if (input.location === null) {
    await run(env, 'DELETE FROM memory_locations WHERE memory_id=?', input.memoryId);
    return;
  }
  const loc = input.location;
  const now = Date.now();
  // Never store precise GPS; store city-level / rounded approximate coordinates only when explicitly chosen.
  const precision = loc.precision ?? (loc.city || loc.country ? 'city' : loc.latitude != null ? 'approximate' : 'none');
  const lat = precision === 'approximate' && loc.latitude != null ? Math.round(loc.latitude * 100) / 100 : null;
  const lng = precision === 'approximate' && loc.longitude != null ? Math.round(loc.longitude * 100) / 100 : null;
  await run(env, `INSERT INTO memory_locations (memory_id,couple_id,label,city,country,precision,approx_lat,approx_lng,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(memory_id) DO UPDATE SET label=excluded.label, city=excluded.city, country=excluded.country, precision=excluded.precision,
      approx_lat=excluded.approx_lat, approx_lng=excluded.approx_lng, updated_at=excluded.updated_at`,
    input.memoryId, input.coupleId, loc.label ?? null, loc.city ?? null, loc.country ?? null, precision, lat, lng, now, now);
}

export async function syncMemoryAlbums(env: Env, coupleId: string, userId: string, memoryId: string, albumIds: string[], mediaIds: string[], visibility: 'private' | 'shared'): Promise<void> {
  const current = await all<{ album_id: string }>(env, 'SELECT album_id FROM memory_album_items WHERE memory_id=?', memoryId);
  const keep = new Set(albumIds);
  for (const old of current) {
    if (!keep.has(old.album_id)) {
      await run(env, 'DELETE FROM memory_album_items WHERE album_id=? AND memory_id=?', old.album_id, memoryId);
    }
  }
  for (const albumId of keep) {
    const album = await first<{ id: string; owner_id: string | null; visibility: string; status: string; couple_id: string }>(env,
      'SELECT id,owner_id,visibility,status,couple_id FROM memory_albums WHERE id=? AND couple_id=? AND deleted_at IS NULL', albumId, coupleId);
    if (!album) continue;
    if (album.visibility === 'private' && album.owner_id !== userId) continue;
    await run(env, 'INSERT OR IGNORE INTO memory_album_items (album_id,memory_id,position) VALUES (?,?,?)', albumId, memoryId, 0);
    if (visibility === 'shared' && album.status === 'active') {
      for (const mediaId of mediaIds) {
        const existing = await first<{ id: string }>(env, 'SELECT id FROM album_media WHERE album_id=? AND media_id=?', albumId, mediaId);
        if (existing) {
          await run(env, 'UPDATE album_media SET memory_id=? WHERE id=? AND memory_id IS NULL', memoryId, existing.id);
        } else {
          const pos = await first<{ n: number }>(env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM album_media WHERE album_id=?', albumId);
          const itemId = uid();
          await run(env, 'INSERT INTO album_media (id,album_id,couple_id,media_id,memory_id,added_by,caption,position,is_favorite,created_at) VALUES (?,?,?,?,?,?,?,?,0,?)',
            itemId, albumId, coupleId, mediaId, memoryId, userId, null, pos?.n ?? 0, Date.now());
          await addMediaReference(env, { mediaId, coupleId, refType: 'album', refId: albumId, ownerId: userId });
        }
      }
      const cover = await first<{ cover_media_id: string | null }>(env, 'SELECT cover_media_id FROM memory_albums WHERE id=?', albumId);
      if (!cover?.cover_media_id && mediaIds[0]) await run(env, 'UPDATE memory_albums SET cover_media_id=?, updated_at=? WHERE id=?', mediaIds[0], Date.now(), albumId);
    }
  }
}

export async function syncMilestoneMedia(env: Env, milestoneId: string, coupleId: string, userId: string, mediaIds: string[] | undefined): Promise<void> {
  if (mediaIds === undefined) return;
  const existing = await all<{ media_id: string }>(env, 'SELECT media_id FROM relationship_milestone_media WHERE milestone_id=?', milestoneId);
  const keep = new Set(mediaIds);
  for (const old of existing) {
    if (!keep.has(old.media_id)) {
      await run(env, 'DELETE FROM relationship_milestone_media WHERE milestone_id=? AND media_id=?', milestoneId, old.media_id);
      await removeMediaReference(env, old.media_id, 'milestone', milestoneId);
    }
  }
  const now = Date.now();
  for (const [i, mediaId] of mediaIds.entries()) {
    const asset = await assertAttachableMedia(env, mediaId, coupleId, userId);
    await run(env, `INSERT INTO relationship_milestone_media (milestone_id,media_id,kind,caption,position,created_at) VALUES (?,?,?,?,?,?)
      ON CONFLICT(milestone_id,media_id) DO UPDATE SET position=excluded.position`, milestoneId, mediaId, asset.kind, null, i, now);
    await addMediaReference(env, { mediaId, coupleId, refType: 'milestone', refId: milestoneId, ownerId: userId });
  }
}

export async function refreshMemoryCover(env: Env, memoryId: string): Promise<void> {
  const m = await first<{ cover_media_id: string | null; media_id: string | null }>(env, 'SELECT cover_media_id,media_id FROM memories WHERE id=?', memoryId);
  if (!m || m.cover_media_id) return;
  const firstImage = await first<{ media_id: string }>(env, "SELECT mm.media_id FROM memory_media mm JOIN media_assets a ON a.id=mm.media_id WHERE mm.memory_id=? AND a.kind='image' ORDER BY mm.position LIMIT 1", memoryId);
  if (firstImage) await run(env, 'UPDATE memories SET cover_media_id=? WHERE id=?', firstImage.media_id, memoryId);
}

/* ------------------------------------------------------------------------------------------------------------
 * Storage & quota accounting
 * ---------------------------------------------------------------------------------------------------------- */

export interface StorageConfig { freeBytes: number; plusBytes: number; readOnlyGraceDays: number }
const DEFAULT_STORAGE_CONFIG: StorageConfig = { freeBytes: storagePolicy(false).limitBytes, plusBytes: storagePolicy(true).limitBytes, readOnlyGraceDays: 30 };

export async function memoryStorageConfig(env: Env): Promise<StorageConfig> {
  const row = await first<{ value: string }>(env, "SELECT value FROM memories_admin_settings WHERE key='storage_config'");
  try {
    const parsed = row ? JSON.parse(row.value) as Partial<StorageConfig> : {};
    return {
      freeBytes: typeof parsed.freeBytes === 'number' && parsed.freeBytes > 0 ? parsed.freeBytes : DEFAULT_STORAGE_CONFIG.freeBytes,
      plusBytes: typeof parsed.plusBytes === 'number' && parsed.plusBytes > 0 ? parsed.plusBytes : DEFAULT_STORAGE_CONFIG.plusBytes,
      readOnlyGraceDays: typeof parsed.readOnlyGraceDays === 'number' ? parsed.readOnlyGraceDays : DEFAULT_STORAGE_CONFIG.readOnlyGraceDays,
    };
  } catch {
    return DEFAULT_STORAGE_CONFIG;
  }
}

export async function ensureStorageAccount(env: Env, coupleId: string, userId: string) {
  const config = await memoryStorageConfig(env);
  const plus = (await entitlementsFor(env, userId)).includes('media.expanded');
  const limitBytes = storagePolicy(plus, config).limitBytes;
  await run(env, `INSERT INTO storage_accounts (couple_id,used_bytes,reserved_bytes,limit_bytes,plan_key,updated_at) VALUES (?,0,0,?,?,?)
    ON CONFLICT(couple_id) DO UPDATE SET limit_bytes=excluded.limit_bytes, plan_key=excluded.plan_key, updated_at=excluded.updated_at`,
    coupleId, limitBytes, plus ? 'plus' : 'free', Date.now());
  const account = (await first<{ used_bytes: number; reserved_bytes: number; limit_bytes: number; plan_key: string }>(env,
    'SELECT used_bytes,reserved_bytes,limit_bytes,plan_key FROM storage_accounts WHERE couple_id=?', coupleId))!;
  return { account, plus, config };
}

export async function storageSummary(env: Env, coupleId: string, userId: string): Promise<StorageSummaryDto> {
  const { account, plus, config } = await ensureStorageAccount(env, coupleId, userId);
  const kinds = await all<{ kind: string; total: number }>(env,
    "SELECT kind, COALESCE(SUM(bytes),0) AS total FROM media_assets WHERE couple_id=? AND status IN ('available','archived','pending_deletion','processing','pending','uploading') GROUP BY kind", coupleId);
  const byKind = { image: 0, video: 0, audio: 0, exports: 0, other: 0 };
  for (const k of kinds) {
    if (k.kind === 'image') byKind.image += k.total;
    else if (k.kind === 'video') byKind.video += k.total;
    else if (k.kind === 'audio') byKind.audio += k.total;
    else if (k.kind === 'export') byKind.exports += k.total;
    else byKind.other += k.total;
  }
  const pending = await first<{ n: number }>(env, "SELECT COUNT(*) AS n FROM media_upload_sessions WHERE couple_id=? AND status IN ('pending','uploading','processing')", coupleId);
  const deleted = await first<{ total: number }>(env, "SELECT COALESCE(SUM(bytes),0) AS total FROM media_assets WHERE couple_id=? AND status='pending_deletion'", coupleId);
  const availableBytes = Math.max(0, account.limit_bytes - account.used_bytes - account.reserved_bytes);
  const percentUsed = account.limit_bytes > 0 ? Math.round(((account.used_bytes + account.reserved_bytes) / account.limit_bytes) * 1000) / 10 : 0;
  const warning = percentUsed >= 95 ? 'Storage is almost full. New uploads may fail until space is freed.'
    : percentUsed >= 80 ? 'You have used most of your shared memory storage.' : null;
  return {
    usedBytes: account.used_bytes, reservedBytes: account.reserved_bytes, limitBytes: account.limit_bytes, availableBytes, percentUsed, byKind,
    pendingUploads: pending?.n ?? 0, recentlyDeletedBytes: deleted?.total ?? 0, plus, planKey: account.plan_key, warning,
    policy: { recentlyDeletedDays: RECENTLY_DELETED_DAYS, graceDays: config.readOnlyGraceDays, readOnlyAfterExpiry: true },
  };
}

export async function reserveStorage(env: Env, coupleId: string, userId: string, bytes: number, note: string): Promise<void> {
  await ensureStorageAccount(env, coupleId, userId);
  const res = await run(env, 'UPDATE storage_accounts SET reserved_bytes=reserved_bytes+?, updated_at=? WHERE couple_id=? AND used_bytes+reserved_bytes+?<=limit_bytes',
    bytes, Date.now(), coupleId, bytes);
  if (!res.meta.changes) throw new ApiError(402, 'storage_full', 'Your shared memory storage is full. Free some space or manage downloads.');
  await run(env, 'INSERT INTO storage_transactions (id,couple_id,kind,bytes,note,created_at) VALUES (?,?,?,?,?,?)', uid(), coupleId, 'reserve', bytes, note, Date.now());
}

export async function releaseStorage(env: Env, coupleId: string, bytes: number, note: string, mediaId: string | null = null): Promise<void> {
  if (bytes <= 0) return;
  await run(env, 'UPDATE storage_accounts SET reserved_bytes=MAX(0,reserved_bytes-?), updated_at=? WHERE couple_id=?', bytes, Date.now(), coupleId);
  await run(env, 'INSERT INTO storage_transactions (id,couple_id,media_id,kind,bytes,note,created_at) VALUES (?,?,?,?,?,?,?)', uid(), coupleId, mediaId, 'release', -bytes, note, Date.now());
}

export async function commitStorage(env: Env, coupleId: string, reserved: number, actual: number, mediaId: string): Promise<void> {
  await run(env, 'UPDATE storage_accounts SET reserved_bytes=MAX(0,reserved_bytes-?), used_bytes=used_bytes+?, updated_at=? WHERE couple_id=?', reserved, actual, Date.now(), coupleId);
  await run(env, 'INSERT INTO storage_transactions (id,couple_id,media_id,kind,bytes,note,created_at) VALUES (?,?,?,?,?,?,?)', uid(), coupleId, mediaId, 'commit', actual, 'Media upload finalized', Date.now());
}

export async function accountExportBytes(env: Env, coupleId: string, userId: string, bytes: number, note: string, mediaId: string | null = null): Promise<boolean> {
  await ensureStorageAccount(env, coupleId, userId);
  const res = await run(env, 'UPDATE storage_accounts SET used_bytes=used_bytes+?, updated_at=? WHERE couple_id=? AND used_bytes+reserved_bytes+?<=limit_bytes', bytes, Date.now(), coupleId, bytes);
  if (!res.meta.changes) return false;
  await run(env, 'INSERT INTO storage_transactions (id,couple_id,media_id,kind,bytes,note,created_at) VALUES (?,?,?,?,?,?,?)', uid(), coupleId, mediaId, 'export', bytes, note, Date.now());
  return true;
}

export async function reconcileStorage(env: Env, coupleId: string): Promise<StorageSummaryDto> {
  const used = await first<{ total: number }>(env,
    "SELECT COALESCE(SUM(bytes),0) AS total FROM media_assets WHERE couple_id=? AND status IN ('available','archived','pending_deletion','processing','pending','uploading')", coupleId);
  const reserved = await first<{ total: number }>(env,
    "SELECT COALESCE(SUM(reserved_bytes),0) AS total FROM media_upload_sessions WHERE couple_id=? AND status IN ('pending','uploading','processing')", coupleId);
  await run(env, 'UPDATE storage_accounts SET used_bytes=?, reserved_bytes=?, updated_at=? WHERE couple_id=?', used?.total ?? 0, reserved?.total ?? 0, Date.now(), coupleId);
  const member = await first<{ user_id: string }>(env, "SELECT user_id FROM couple_members WHERE couple_id=? AND status='active' LIMIT 1", coupleId);
  return storageSummary(env, coupleId, member?.user_id ?? '');
}

export async function storageTransactions(env: Env, coupleId: string, limit = 50): Promise<StorageTransactionDto[]> {
  const rows = await all<{ id: string; kind: string; bytes: number; note: string | null; created_at: number }>(env,
    'SELECT id,kind,bytes,note,created_at FROM storage_transactions WHERE couple_id=? ORDER BY created_at DESC LIMIT ?', coupleId, Math.min(100, limit));
  return rows.map((r) => ({ id: r.id, kind: r.kind, bytes: r.bytes, note: r.note, createdAt: r.created_at }));
}

/* ------------------------------------------------------------------------------------------------------------
 * Upload validation (magic bytes, checksum, size limits)
 * ---------------------------------------------------------------------------------------------------------- */

const ascii = (bytes: Uint8Array, start: number, len: number) => {
  if (bytes.length < start + len) return '';
  return String.fromCharCode(...bytes.slice(start, start + len));
};
const startsWith = (bytes: Uint8Array, sig: number[], offset = 0) => sig.every((b, i) => bytes[offset + i] === b);

/** Validates declared MIME against actual file magic bytes. Returns a normalized detected MIME or null. */
export function detectUploadedMime(declaredMime: string, bytes: Uint8Array): string | null {
  const declared = declaredMime.split(';')[0]!.trim().toLowerCase();
  if (bytes.length < 4) return null;
  const ftyp = ascii(bytes, 4, 4) === 'ftyp';
  const brand = ftyp ? ascii(bytes, 8, 4) : '';
  switch (declared) {
    case 'image/jpeg': return startsWith(bytes, [0xff, 0xd8, 0xff]) ? declared : null;
    case 'image/png': return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) ? declared : null;
    case 'image/webp': return ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP' ? declared : null;
    case 'image/heic':
    case 'image/heif': return ftyp && ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1', 'avif', 'avis'].includes(brand) ? declared : null;
    case 'video/mp4':
    case 'video/x-m4v': return ftyp && ['isom', 'iso2', 'mp41', 'mp42', 'avc1', 'M4V ', 'MSNV', '3gp4', '3gp5', 'dash'].includes(brand) ? declared : null;
    case 'video/quicktime': return ftyp && brand === 'qt  ' ? declared : null;
    case 'video/webm':
    case 'audio/webm': return startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3]) ? declared : null;
    // Audio-only MP4 containers must carry an audio brand; an isom/mp4 video container is not accepted as audio.
    case 'audio/mp4': return ftyp && ['M4A ', 'M4B '].includes(brand) ? declared : null;
    case 'audio/mpeg':
    case 'audio/mp3': return ascii(bytes, 0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0) ? 'audio/mpeg' : null;
    case 'audio/wav':
    case 'audio/x-wav': return ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WAVE' ? declared : null;
    case 'audio/ogg': return ascii(bytes, 0, 4) === 'OggS' ? declared : null;
    case 'audio/aac': return bytes[0] === 0xff && (bytes[1]! & 0xf0) === 0xf0 ? declared : null;
    case 'application/pdf': return ascii(bytes, 0, 5) === '%PDF-' ? declared : null;
    default: return null;
  }
}

export function normalizedMime(mime: string): string {
  return mime.split(';')[0]!.trim().toLowerCase();
}

export async function sha256Hex(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function createUploadSession(env: Env, input: {
  coupleId: string; ownerId: string; scope?: string; mime: string; bytes: number;
  kind?: 'image' | 'video' | 'audio' | 'export'; declaredWidth?: number; declaredHeight?: number; declaredDurationMs?: number;
  takenAt?: number | null; metadataRemoved?: boolean; originalName?: string; idempotencyKey?: string | null;
}): Promise<MediaUploadSessionDto> {
  const mime = normalizedMime(input.mime);
  const kind = input.kind ?? mediaKindForMime(mime);
  if (!kind || (kind !== 'export' && mediaKindForMime(mime) !== kind) || (kind === 'export' && !['image', 'export'].includes(mediaKindForMime(mime) ?? ''))) {
    throw new ApiError(415, 'unsupported_media_type', 'That file type is not supported');
  }
  const maxBytes = maxBytesForKind(kind);
  if (input.bytes > maxBytes) throw new ApiError(413, 'payload_too_large', `Files can be up to ${Math.round(maxBytes / (1024 * 1024))} MB`);
  if (kind === 'video' && input.declaredDurationMs && input.declaredDurationMs > MEMORY_LIMITS.videoDurationMs) {
    throw new ApiError(400, 'validation_failed', 'Videos can be up to 10 minutes in this phase');
  }
  if (input.idempotencyKey) {
    const existing = await first<{ id: string; mime: string; kind: 'image' | 'video' | 'audio' | 'export'; declared_bytes: number; reserved_bytes: number; status: MediaUploadSessionDto['status']; expires_at: number; media_id: string | null; created_at: number }>(env,
      'SELECT id,mime,kind,declared_bytes,reserved_bytes,status,expires_at,media_id,created_at FROM media_upload_sessions WHERE owner_id=? AND idempotency_key=?', input.ownerId, input.idempotencyKey);
    if (existing) {
      return { id: existing.id, mime: existing.mime, kind: existing.kind, declaredBytes: existing.declared_bytes, reservedBytes: existing.reserved_bytes,
        status: existing.status, expiresAt: existing.expires_at, mediaId: existing.media_id, uploadUrl: `/memories/media/upload-sessions/${existing.id}/content`, createdAt: existing.created_at };
    }
  }
  await reserveStorage(env, input.coupleId, input.ownerId, input.bytes, 'Upload reservation');
  const id = uid();
  const now = Date.now();
  const expiresAt = now + UPLOAD_SESSION_TTL_MS;
  try {
    await run(env, `INSERT INTO media_upload_sessions (id,couple_id,owner_id,scope,mime,kind,declared_bytes,max_bytes,reserved_bytes,status,idempotency_key,expires_at,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,'pending',?,?,?,?)`,
      id, input.coupleId, input.ownerId, input.scope ?? 'couple', mime, kind, input.bytes, maxBytes, input.bytes, input.idempotencyKey ?? null, expiresAt, now, now);
  } catch (error) {
    await releaseStorage(env, input.coupleId, input.bytes, 'Upload reservation failed');
    throw error;
  }
  return { id, mime, kind, declaredBytes: input.bytes, reservedBytes: input.bytes, status: 'pending', expiresAt, mediaId: null, uploadUrl: `/memories/media/upload-sessions/${id}/content`, createdAt: now };
}

export async function abortUploadSession(env: Env, sessionId: string, coupleId: string, userId: string, reason = 'aborted'): Promise<void> {
  const session = await first<{ id: string; owner_id: string; reserved_bytes: number; status: string; r2_key_temp: string | null }>(env,
    'SELECT id,owner_id,reserved_bytes,status,r2_key_temp FROM media_upload_sessions WHERE id=? AND couple_id=?', sessionId, coupleId);
  if (!session) throw notFound();
  if (session.owner_id !== userId) throw notFound();
  if (['completed', 'aborted', 'expired'].includes(session.status)) return;
  if (session.r2_key_temp) await env.MEDIA.delete(session.r2_key_temp).catch(() => undefined);
  await run(env, "UPDATE media_upload_sessions SET status=?, updated_at=?, error_code=? WHERE id=?", reason === 'expired' ? 'expired' : 'aborted', Date.now(), reason, sessionId);
  await releaseStorage(env, coupleId, session.reserved_bytes, `Upload ${reason}`);
}

export async function finalizeUploadSession(env: Env, sessionId: string, coupleId: string, userId: string, input: {
  width?: number | null; height?: number | null; durationMs?: number | null; takenAt?: number | null; metadataRemoved?: boolean; checksum?: string; originalName?: string;
}): Promise<{ media: MediaAssetDto; duplicate: boolean; session: MediaUploadSessionDto }> {
  const session = await first<{
    id: string; couple_id: string; owner_id: string; mime: string; kind: 'image' | 'video' | 'audio' | 'export'; declared_bytes: number; reserved_bytes: number;
    status: string; r2_key_temp: string | null; expires_at: number; checksum: string | null; media_id: string | null; created_at: number;
  }>(env, 'SELECT * FROM media_upload_sessions WHERE id=? AND couple_id=?', sessionId, coupleId);
  if (!session) throw notFound();
  if (session.owner_id !== userId) throw notFound();
  if (session.status === 'completed' && session.media_id) {
    const dto = (await fetchMediaWithFavorite(env, session.media_id, userId))!;
    return { media: dto, duplicate: false, session: { id: session.id, mime: session.mime, kind: session.kind, declaredBytes: session.declared_bytes, reservedBytes: session.reserved_bytes, status: 'completed', expiresAt: session.expires_at, mediaId: session.media_id, uploadUrl: `/memories/media/upload-sessions/${session.id}/content`, createdAt: session.created_at } };
  }
  if (session.status !== 'uploading' && session.status !== 'processing') throw new ApiError(409, 'upload_not_ready', 'Upload the file content before finalizing');
  if (!session.r2_key_temp) throw new ApiError(409, 'upload_not_ready', 'Upload the file content before finalizing');
  if (session.expires_at < Date.now()) {
    await abortUploadSession(env, session.id, coupleId, userId, 'expired');
    throw new ApiError(410, 'upload_expired', 'This upload expired. Start a new upload.');
  }
  const object = await env.MEDIA.get(session.r2_key_temp);
  if (!object) throw new ApiError(409, 'upload_missing', 'The uploaded file could not be found. Try again.');
  const bytes = new Uint8Array(await object.arrayBuffer());
  if (bytes.byteLength === 0) throw new ApiError(400, 'validation_failed', 'The file is empty');
  if (bytes.byteLength > session.declared_bytes) throw new ApiError(413, 'payload_too_large', 'The uploaded file is larger than declared');
  const detected = detectUploadedMime(session.mime, bytes);
  if (!detected) throw new ApiError(415, 'unsupported_media_type', 'The file does not match its declared type');
  const checksum = await sha256Hex(bytes);
  if (input.checksum && input.checksum !== checksum) throw new ApiError(400, 'checksum_mismatch', 'The upload integrity check failed');
  // Duplicate prevention: same couple + same bytes already available.
  const duplicate = await first<MediaRow & { favorite?: number }>(env,
    "SELECT * FROM media_assets WHERE couple_id=? AND checksum=? AND bytes=? AND status='available' AND kind<>'export' LIMIT 1", coupleId, checksum, bytes.byteLength);
  if (duplicate) {
    await env.MEDIA.delete(session.r2_key_temp).catch(() => undefined);
    await run(env, "UPDATE media_upload_sessions SET status='completed', media_id=?, checksum=?, updated_at=?, completed_at=? WHERE id=?", duplicate.id, checksum, Date.now(), Date.now(), session.id);
    await releaseStorage(env, coupleId, session.reserved_bytes, 'Duplicate upload released');
    const dto = (await fetchMediaWithFavorite(env, duplicate.id, userId))!;
    return { media: dto, duplicate: true, session: { id: session.id, mime: session.mime, kind: session.kind, declaredBytes: session.declared_bytes, reservedBytes: session.reserved_bytes, status: 'completed', expiresAt: session.expires_at, mediaId: duplicate.id, uploadUrl: `/memories/media/upload-sessions/${session.id}/content`, createdAt: session.created_at } };
  }
  const mediaId = uid();
  const finalKey = `couples/${coupleId}/${userId}/${mediaId}`;
  await env.MEDIA.put(finalKey, bytes, { httpMetadata: { contentType: session.mime } });
  const now = Date.now();
  // Only a client that re-encoded the file can claim metadata was removed, and only images are
  // re-encoded on device today. Video/audio are stored as chosen, so never record them as stripped.
  const metadataRemoved = Boolean(input.metadataRemoved && session.kind === 'image');
  const statements = [
    stmt(env, `INSERT INTO media_assets (id,couple_id,owner_id,r2_key,mime,bytes,created_at,kind,status,visibility,width,height,duration_ms,taken_at,original_name,checksum,metadata_removed,upload_session_id)
      VALUES (?,?,?,?,?,?,?,?,'available','private',?,?,?,?,?,?,?,?)`,
      mediaId, coupleId, userId, finalKey, session.mime, bytes.byteLength, now, session.kind,
      input.width ?? null, input.height ?? null, input.durationMs ?? null, input.takenAt ?? null, input.originalName ?? null, checksum,
      metadataRemoved ? 1 : 0, session.id),
    stmt(env, "INSERT INTO media_variants (id,media_id,kind,r2_key,mime,bytes,width,height,created_at) VALUES (?,?,'original',?,?,?,?,?,?)",
      uid(), mediaId, finalKey, session.mime, bytes.byteLength, input.width ?? null, input.height ?? null, now),
    stmt(env, "UPDATE media_upload_sessions SET status='completed', media_id=?, checksum=?, updated_at=?, completed_at=? WHERE id=?", mediaId, checksum, now, now, session.id),
  ];
  if (metadataRemoved) {
    statements.push(stmt(env, "INSERT INTO media_processing_jobs (id,media_id,couple_id,kind,status,progress,created_at,updated_at) VALUES (?,?,?,'metadata','completed',100,?,?)", uid(), mediaId, coupleId, now, now));
  }
  await env.DB.batch(statements);
  await env.MEDIA.delete(session.r2_key_temp).catch(() => undefined);
  await commitStorage(env, coupleId, session.reserved_bytes, bytes.byteLength, mediaId);
  const dto = (await fetchMediaWithFavorite(env, mediaId, userId))!;
  await track(env, 'memory_upload_success', userId, coupleId);
  return { media: dto, duplicate: false, session: { id: session.id, mime: session.mime, kind: session.kind, declaredBytes: session.declared_bytes, reservedBytes: session.reserved_bytes, status: 'completed', expiresAt: session.expires_at, mediaId, uploadUrl: `/memories/media/upload-sessions/${session.id}/content`, createdAt: session.created_at } };
}

/* ------------------------------------------------------------------------------------------------------------
 * Preferences, notifications & privacy
 * ---------------------------------------------------------------------------------------------------------- */

export async function memoryPreferences(env: Env, userId: string, coupleId: string): Promise<MemoryPreferencesDto> {
  let row = await first<{ resurfacing_enabled: number; on_this_day_enabled: number; anniversaries_enabled: number; capsule_reminders_enabled: number; export_notifications_enabled: number; include_private_in_own_recap: number; updated_at: number }>(env,
    'SELECT * FROM memory_preferences WHERE user_id=?', userId);
  if (!row) {
    const now = Date.now();
    await run(env, `INSERT OR IGNORE INTO memory_preferences (user_id,couple_id,resurfacing_enabled,on_this_day_enabled,anniversaries_enabled,capsule_reminders_enabled,export_notifications_enabled,include_private_in_own_recap,updated_at)
      VALUES (?,?,1,1,1,1,1,1,?)`, userId, coupleId, now);
    row = { resurfacing_enabled: 1, on_this_day_enabled: 1, anniversaries_enabled: 1, capsule_reminders_enabled: 1, export_notifications_enabled: 1, include_private_in_own_recap: 1, updated_at: now };
  }
  return {
    resurfacingEnabled: Boolean(row.resurfacing_enabled), onThisDayEnabled: Boolean(row.on_this_day_enabled), anniversariesEnabled: Boolean(row.anniversaries_enabled),
    capsuleRemindersEnabled: Boolean(row.capsule_reminders_enabled), exportNotificationsEnabled: Boolean(row.export_notifications_enabled),
    includePrivateInOwnRecap: Boolean(row.include_private_in_own_recap), updatedAt: row.updated_at,
  };
}

export async function updateMemoryPreferences(env: Env, userId: string, coupleId: string, patch: Partial<MemoryPreferencesDto>): Promise<MemoryPreferencesDto> {
  await memoryPreferences(env, userId, coupleId);
  const map: Record<string, string> = {
    resurfacingEnabled: 'resurfacing_enabled', onThisDayEnabled: 'on_this_day_enabled', anniversariesEnabled: 'anniversaries_enabled',
    capsuleRemindersEnabled: 'capsule_reminders_enabled', exportNotificationsEnabled: 'export_notifications_enabled', includePrivateInOwnRecap: 'include_private_in_own_recap',
  };
  const sets: string[] = []; const args: unknown[] = [];
  for (const [key, column] of Object.entries(map)) {
    const value = (patch as Record<string, unknown>)[key];
    if (typeof value === 'boolean') { sets.push(`${column}=?`); args.push(value ? 1 : 0); }
  }
  if (sets.length) await run(env, `UPDATE memory_preferences SET ${sets.join(',')}, updated_at=? WHERE user_id=?`, ...args, Date.now(), userId);
  return memoryPreferences(env, userId, coupleId);
}

export async function recordSharingEvent(env: Env, input: { coupleId: string; actorId: string | null; resourceType: string; resourceId: string; action: string }): Promise<void> {
  await run(env, 'INSERT INTO memory_sharing_events (id,couple_id,actor_id,resource_type,resource_id,action,created_at) VALUES (?,?,?,?,?,?,?)',
    uid(), input.coupleId, input.actorId, input.resourceType, input.resourceId, input.action, Date.now());
}

export function memoryPrivacySummary(): MemoriesPrivacyDto['policy'] {
  return {
    defaultVisibility: 'Memories, drafts and unreferenced uploads default to private. Sharing is an explicit action.',
    privateContent: ['Private memories', 'Private drafts', 'Sealed time capsule contents', 'Unreferenced uploads', 'Personal notes'],
    sharedOnlyWhenAuthorized: ['Shared memories', 'Shared albums', 'Shared scrapbooks', 'Explicitly selected recap/presentation items', 'Opened capsules', 'Virtual home frames'],
    endToEndEncryption: false, transportEncryption: true, adminAccessToPrivateContent: false, aiProcessingOfPrivateContent: false, externalMapTracking: false,
    sealedCapsuleNotice: 'A sealed capsule can be seen (title, style, opening date and item count) by both spouses, but its contents are never sent before the opening time. The opening date is enforced on the server.',
    unlinkBehavior: 'Access stops immediately on unlinking. Shared albums, scrapbooks, frames and capsules stop being reachable. Each spouse keeps their own original media. Sealed capsules are cancelled.',
    deletionBehavior: 'Deleting a memory removes only your own memory; it does not delete your spouse’s independently owned original media. Deleted media stays recoverable for the recent-deletion period unless permanently deleted.',
  };
}

export async function notifyMemory(env: Env, input: {
  userId: string | null; coupleId: string; category: 'new_memory' | 'album_contribution' | 'scrapbook_update' | 'anniversary' | 'time_capsule' | 'on_this_day' | 'export_completed' | 'shared_keepsake';
  route: string;
}): Promise<void> {
  if (!input.userId) return;
  // Privacy-safe notification: generic title/copy only, never thumbnails or text.
  await notifySafe(env, { userId: input.userId, coupleId: input.coupleId, category: input.category as never, route: input.route });
}

/* ------------------------------------------------------------------------------------------------------------
 * Export jobs & generated keepsakes
 * ---------------------------------------------------------------------------------------------------------- */

export function exportJobDto(row: ExportJobRow): MemoryExportJobDto {
  return {
    id: row.id, kind: row.kind as MemoryExportJobDto['kind'], refId: row.ref_id, format: row.format as MemoryExportJobDto['format'],
    status: row.status, progress: row.progress, resultMediaId: row.result_media_id,
    resultPayload: row.result_payload ? JSON.parse(row.result_payload) as Record<string, unknown> : null,
    error: row.error, createdAt: row.created_at, updatedAt: row.updated_at, completedAt: row.completed_at,
  };
}

export async function createExportJob(env: Env, input: {
  coupleId: string; requestedBy: string; kind: MemoryExportJobDto['kind']; refId: string | null; format: MemoryExportJobDto['format']; options?: Record<string, unknown>;
}): Promise<ExportJobRow> {
  const id = uid();
  const now = Date.now();
  await run(env, `INSERT INTO memory_export_jobs (id,couple_id,requested_by,kind,ref_id,format,options,status,progress,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,'queued',0,?,?)`, id, input.coupleId, input.requestedBy, input.kind, input.refId, input.format, JSON.stringify(input.options ?? {}), now, now);
  await track(env, 'memory_export_requested', input.requestedBy, input.coupleId);
  return (await first<ExportJobRow>(env, 'SELECT * FROM memory_export_jobs WHERE id=?', id))!;
}

async function storeGeneratedExport(env: Env, job: ExportJobRow, bytes: Uint8Array, mime: string, extension: string): Promise<string> {
  const userId = job.requested_by ?? (await first<{ user_id: string }>(env, "SELECT user_id FROM couple_members WHERE couple_id=? AND status='active' LIMIT 1", job.couple_id))?.user_id;
  if (!userId) throw new Error('no_active_member');
  const mediaId = uid();
  const key = `couples/${job.couple_id}/exports/${mediaId}.${extension}`;
  const now = Date.now();
  if (!(await accountExportBytes(env, job.couple_id, userId, bytes.byteLength, `Generated ${job.kind} export`))) {
    throw new ApiError(402, 'storage_full', 'Not enough storage for this export');
  }
  await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: mime } });
  await env.DB.batch([
    stmt(env, `INSERT INTO media_assets (id,couple_id,owner_id,r2_key,mime,bytes,created_at,kind,status,visibility,original_name,checksum,metadata_removed)
      VALUES (?,?,?,?,?,?,?,'export','available','couple',?,?,1)`,
      mediaId, job.couple_id, userId, key, mime, bytes.byteLength, now, `${job.kind}.${extension}`, await sha256Hex(bytes)),
    stmt(env, "INSERT INTO media_variants (id,media_id,kind,r2_key,mime,bytes,created_at) VALUES (?,?,'original',?,?,?,?)", uid(), mediaId, key, mime, bytes.byteLength, now),
    stmt(env, 'INSERT OR IGNORE INTO media_references (id,media_id,couple_id,ref_type,ref_id,owner_id,created_at) VALUES (?,?,?,?,?,?,?)', uid(), mediaId, job.couple_id, 'export', job.id, userId, now),
  ]);
  return mediaId;
}

interface ExportContent { title: string; lines: PdfLine[]; payload: Record<string, unknown>; requiresDevice?: boolean }

async function buildExportContent(env: Env, job: ExportJobRow): Promise<ExportContent> {
  const options = JSON.parse(job.options || '{}') as Record<string, unknown>;
  const textLines = (value: unknown): PdfLine[] => Array.isArray(value) ? value.map((v) => typeof v === 'string' ? { text: v } : { text: String((v as { text?: string })?.text ?? ''), size: Number((v as { size?: number })?.size ?? 12) || 12, bold: Boolean((v as { bold?: boolean })?.bold) }) : [];
  switch (job.kind) {
    case 'scrapbook_book': {
      const book = await first<{ id: string; title: string; subtitle: string | null; cover_settings: string }>(env, 'SELECT id,title,subtitle,cover_settings FROM scrapbooks WHERE id=? AND couple_id=? AND deleted_at IS NULL', job.ref_id ?? '', job.couple_id);
      if (!book) throw new ApiError(404, 'not_found', 'Scrapbook not found');
      const pages = await all<{ id: string; page_index: number; document: string; template_key: string | null }>(env, 'SELECT id,page_index,document,template_key FROM scrapbook_pages WHERE scrapbook_id=? AND deleted_at IS NULL ORDER BY page_index', book.id);
      const lines: PdfLine[] = [{ text: book.subtitle ?? 'A scrapbook of memories', size: 14 }];
      const manifestPages = pages.map((p) => {
        let doc: { elements?: Array<{ type?: string; text?: string | null; mediaId?: string | null; caption?: string | null; assetKey?: string | null }>; backgroundKey?: string } = {};
        try { doc = JSON.parse(p.document); } catch { doc = {}; }
        const texts = (doc.elements ?? []).filter((e) => e.type === 'text' && e.text).map((e) => e.text!.replace(/\s+/g, ' ').trim()).filter(Boolean);
        lines.push({ text: `Page ${p.page_index + 1}${texts.length ? ' — ' + texts.slice(0, 3).join(' · ') : ''}`, size: 11 });
        return { id: p.id, index: p.page_index, backgroundKey: doc.backgroundKey ?? 'paper-default', document: doc };
      });
      return { title: book.title, lines, payload: { kind: 'scrapbook_book', scrapbookId: book.id, title: book.title, pageCount: pages.length, pages: manifestPages, note: 'Use the render manifest to display pages; text PDF includes titles and text excerpts.' }, requiresDevice: job.format === 'png' || job.format === 'jpeg' };
    }
    case 'scrapbook_page': {
      const pageId = String(options.pageId ?? job.ref_id ?? '');
      const page = await first<{ id: string; page_index: number; document: string; scrapbook_id: string }>(env,
        'SELECT p.id,p.page_index,p.document,p.scrapbook_id FROM scrapbook_pages p JOIN scrapbooks s ON s.id=p.scrapbook_id WHERE p.id=? AND s.couple_id=? AND p.deleted_at IS NULL', pageId, job.couple_id);
      if (!page) throw new ApiError(404, 'not_found', 'Page not found');
      const doc = JSON.parse(page.document) as { elements?: Array<{ type?: string; text?: string }> };
      const lines = (doc.elements ?? []).filter((e) => e.type === 'text' && e.text).map((e) => ({ text: e.text! }));
      return { title: `Scrapbook page ${page.page_index + 1}`, lines: lines.length ? lines : [{ text: 'This page is a visual composition.' }], payload: { kind: 'scrapbook_page', pageId: page.id, document: doc }, requiresDevice: job.format === 'png' || job.format === 'jpeg' };
    }
    case 'wedding_book': {
      const book = await first<{ title: string; subtitle: string | null; date: string | null }>(env, 'SELECT title,subtitle,date FROM wedding_books WHERE couple_id=?', job.couple_id);
      const sections = await all<{ key: string; title: string; body: string | null; enabled: number }>(env, 'SELECT key,title,body,enabled FROM wedding_book_sections WHERE couple_id=? ORDER BY position', job.couple_id);
      const lines: PdfLine[] = [];
      for (const s of sections.filter((x) => x.enabled)) {
        lines.push({ text: s.title, bold: true, size: 14 });
        if (s.body) lines.push({ text: s.body.slice(0, 1200), size: 11 });
      }
      return { title: book?.title ?? 'Our Wedding Book', lines, payload: { kind: 'wedding_book', book: book ?? null, sections } };
    }
    case 'album_export': {
      const album = await first<{ name: string; description: string | null }>(env, 'SELECT name,description FROM memory_albums WHERE id=? AND couple_id=? AND deleted_at IS NULL', job.ref_id ?? '', job.couple_id);
      if (!album) throw new ApiError(404, 'not_found', 'Album not found');
      const items = await all<{ media_id: string; caption: string | null; added_at: number; kind: string; mime: string; bytes: number; taken_at: number | null }>(env,
        `SELECT am.media_id,am.caption,am.created_at AS added_at,a.kind,a.mime,a.bytes,a.taken_at FROM album_media am JOIN media_assets a ON a.id=am.media_id
         WHERE am.album_id=? AND a.status NOT IN ('deleted','failed') ORDER BY am.position`, job.ref_id ?? '');
      const lines = items.slice(0, 30).map((it, i) => ({ text: `${i + 1}. ${it.caption ?? (it.kind === 'video' ? 'Video memory' : it.kind === 'audio' ? 'Voice memory' : 'Photograph')}`, size: 11 }));
      return { title: album.name, lines: [{ text: album.description ?? 'A shared album', size: 12 }, ...lines], payload: { kind: 'album_export', albumId: job.ref_id, items } };
    }
    case 'travel_book': {
      const trip = await first<{ title: string; destination: string; start_date: string | null; end_date: string | null; notes: string | null }>(env,
        'SELECT title,destination,start_date,end_date,notes FROM travel_collections WHERE id=? AND couple_id=?', job.ref_id ?? '', job.couple_id);
      if (!trip) throw new ApiError(404, 'not_found', 'Travel collection not found');
      const memories = await all<{ memory_id: string; title: string; happened_on: string; description: string | null; day_date: string | null }>(env,
        `SELECT t.memory_id,m.title,m.happened_on,m.description,t.day_date FROM travel_collection_memories t JOIN memories m ON m.id=t.memory_id
         WHERE t.travel_id=? AND m.deleted_at IS NULL ORDER BY COALESCE(t.day_date,m.happened_on)`, job.ref_id ?? '');
      const lines: PdfLine[] = [{ text: `${trip.destination}${trip.start_date ? ` · ${trip.start_date}${trip.end_date ? ' – ' + trip.end_date : ''}` : ''}`, size: 12 }];
      if (trip.notes) lines.push({ text: trip.notes.slice(0, 1200), size: 11 });
      for (const m of memories) lines.push({ text: `${m.day_date ?? m.happened_on} — ${m.title}`, size: 11 });
      return { title: trip.title, lines, payload: { kind: 'travel_book', travelId: job.ref_id, trip, memories } };
    }
    case 'timeline_poster': {
      const milestones = await all<{ title: string; happened_on: string; category: string }>(env, 'SELECT title,happened_on,category FROM relationship_milestones WHERE couple_id=? AND deleted_at IS NULL AND is_visible=1 ORDER BY happened_on', job.couple_id);
      const lines = milestones.slice(0, 32).map((m) => ({ text: `${m.happened_on} — ${m.title}`, size: 11 }));
      return { title: 'Our Story', lines: lines.length ? lines : [{ text: 'Add milestones to build your story.' }], payload: { kind: 'timeline_poster', milestones } };
    }
    case 'film_export': {
      const film = await first<{ id: string; title: string; template_key: string; aspect_ratio: string; transition_style: string; audio_media_id: string | null; theme_key: string }>(env,
        'SELECT * FROM memory_films WHERE id=? AND couple_id=?', job.ref_id ?? '', job.couple_id);
      if (!film) throw new ApiError(404, 'not_found', 'Film not found');
      const items = await all<{ id: string; kind: FilmItemInput['kind']; media_id: string | null; memory_id: string | null; title: string | null; body: string | null; caption: string | null; date: string | null; duration_ms: number | null }>(env,
        'SELECT id,kind,media_id,memory_id,title,body,caption,date,duration_ms FROM memory_film_items WHERE film_id=? ORDER BY position', film.id);
      const template = filmTemplates.find((t) => t.key === film.template_key) ?? filmTemplates[0]!;
      const timeline = buildFilmTimeline(template, items.map((i) => ({ id: i.id, kind: i.kind, mediaId: i.media_id, title: i.title ?? i.caption, caption: i.caption, durationMs: i.duration_ms })), film.aspect_ratio);
      const manifest = { kind: 'film_timeline', filmId: film.id, title: film.title, aspectRatio: film.aspect_ratio, transitionStyle: film.transition_style, themeKey: film.theme_key, audioMediaId: film.audio_media_id, timeline, requiresDeviceRender: job.format === 'mp4' };
      return { title: film.title, lines: [{ text: `${items.length} clips · ${Math.round(timeline.totalDurationMs / 1000)} seconds · ${film.aspect_ratio}`, size: 12 }], payload: manifest, requiresDevice: job.format === 'mp4' };
    }
    case 'keepsake': {
      const keepsake = job.ref_id ? await first<{ id: string; kind: string; title: string; template_key: string | null; config: string }>(env, 'SELECT * FROM memory_keepsakes WHERE id=? AND couple_id=?', job.ref_id, job.couple_id) : null;
      if (job.ref_id && !keepsake) throw new ApiError(404, 'not_found', 'Keepsake not found');
      const config = keepsake ? JSON.parse(keepsake.config) as Record<string, unknown> : options;
      const title = keepsake?.title ?? String(options.title ?? 'NOOR Together keepsake');
      const lines = textLines(config.lines);
      const finalLines = lines.length ? lines : [
        { text: typeof config.subtitle === 'string' ? config.subtitle : 'A keepsake from Our Memories', size: 13 },
        ...(Array.isArray(config.captions) ? config.captions.slice(0, 20).map((c) => ({ text: String(c), size: 11 })) : []),
      ];
      const payload = { kind: 'keepsake_render', keepsakeId: keepsake?.id ?? null, templateKey: keepsake?.template_key ?? options.templateKey ?? null, config, title };
      return { title, lines: finalLines, payload, requiresDevice: job.format === 'png' || job.format === 'jpeg' };
    }
    default:
      throw new ApiError(400, 'unsupported_export', 'This export type is not supported');
  }
}

/** Processes an export job. Small text/PDF/JSON exports complete deterministically; raster/video exports await the device. */
export async function processExportJob(env: Env, jobId: string): Promise<ExportJobRow | null> {
  const job = await first<ExportJobRow>(env, 'SELECT * FROM memory_export_jobs WHERE id=?', jobId);
  if (!job) return null;
  if (job.status === 'completed' || job.status === 'cancelled' || job.status === 'failed') return job;
  const now = Date.now();
  await run(env, "UPDATE memory_export_jobs SET status='processing', progress=15, updated_at=? WHERE id=? AND status IN ('queued','processing')", now, jobId);
  try {
    const content = await buildExportContent(env, job);
    const payload = { ...content.payload };
    if (content.requiresDevice) {
      const updated = await first<ExportJobRow>(env, 'SELECT * FROM memory_export_jobs WHERE id=?', jobId);
      await run(env, "UPDATE memory_export_jobs SET status='processing', progress=25, result_payload=?, updated_at=? WHERE id=?", JSON.stringify(payload), Date.now(), jobId);
      await publish(env, job.couple_id, 'memory.export.updated', job.requested_by, { jobId, status: 'processing' });
      return updated ? { ...updated, status: 'processing', progress: 25, result_payload: JSON.stringify(payload) } : null;
    }
    let resultMediaId: string | null = null;
    if (job.format === 'pdf') {
      const bytes = buildTextPdf(content.title, content.lines);
      resultMediaId = await storeGeneratedExport(env, job, bytes, 'application/pdf', 'pdf');
    } else if (job.format === 'json') {
      const bytes = new TextEncoder().encode(JSON.stringify({ title: content.title, ...payload }, null, 2));
      resultMediaId = await storeGeneratedExport(env, job, bytes, 'application/json', 'json');
    }
    await env.DB.batch([
      stmt(env, "UPDATE memory_export_jobs SET status='completed', progress=100, result_media_id=?, result_payload=?, completed_at=?, updated_at=? WHERE id=?", resultMediaId, JSON.stringify(payload), Date.now(), Date.now(), jobId),
      stmt(env, "UPDATE media_assets SET visibility='couple' WHERE id=?", resultMediaId),
    ]);
    await run(env, "UPDATE memory_keepsakes SET export_job_id=?, result_media_id=?, updated_at=? WHERE id=?", jobId, resultMediaId, Date.now(), job.ref_id ?? '');
    await track(env, 'memory_export_completed', job.requested_by, job.couple_id);
    const prefs = job.requested_by ? await memoryPreferences(env, job.requested_by, job.couple_id) : null;
    if (prefs?.exportNotificationsEnabled) await notifyMemory(env, { userId: job.requested_by, coupleId: job.couple_id, category: 'export_completed', route: `/memories/exports?id=${jobId}` });
    await publish(env, job.couple_id, 'memory.export.updated', job.requested_by, { jobId, status: 'completed' });
    return await first<ExportJobRow>(env, 'SELECT * FROM memory_export_jobs WHERE id=?', jobId);
  } catch (error) {
    const code = error instanceof ApiError ? error.code : 'export_failed';
    await run(env, "UPDATE memory_export_jobs SET status='failed', error=?, updated_at=? WHERE id=?", code, Date.now(), jobId);
    await publish(env, job.couple_id, 'memory.export.updated', job.requested_by, { jobId, status: 'failed' });
    return await first<ExportJobRow>(env, 'SELECT * FROM memory_export_jobs WHERE id=?', jobId);
  }
}

/* ------------------------------------------------------------------------------------------------------------
 * Time capsules
 * ---------------------------------------------------------------------------------------------------------- */

export async function capsuleItems(env: Env, capsuleId: string, userId: string): Promise<TimeCapsuleItemDto[]> {
  const rows = await all<{
    id: string; kind: TimeCapsuleItemDto['kind']; title: string | null; body: string | null; media_id: string | null; memory_id: string | null;
    scrapbook_page_id: string | null; future_letter_id: string | null; position: number; created_at: number;
  }>(env, 'SELECT id,kind,title,body,media_id,memory_id,scrapbook_page_id,future_letter_id,position,created_at FROM time_capsule_items WHERE capsule_id=? ORDER BY position', capsuleId);
  const out: TimeCapsuleItemDto[] = [];
  for (const r of rows) {
    out.push({
      id: r.id, kind: r.kind, title: r.title, body: r.body, mediaId: r.media_id, memoryId: r.memory_id, scrapbookPageId: r.scrapbook_page_id,
      futureLetterId: r.future_letter_id, position: r.position, createdAt: r.created_at,
      asset: r.media_id ? await fetchMediaWithFavorite(env, r.media_id, userId) : null,
    });
  }
  return out;
}

export async function timeCapsuleDto(env: Env, row: CapsuleRow, userId: string): Promise<TimeCapsuleDto> {
  const count = await first<{ n: number }>(env, 'SELECT COUNT(*) AS n FROM time_capsule_items WHERE capsule_id=?', row.id);
  const mine = row.created_by === userId;
  // Sealed contents are returned only when due (open_at <= now) or already opened. Drafts only for their creator.
  const canReadItems = row.status === 'opened' || (row.status === 'sealed' && row.open_at <= Date.now() && Boolean(row.open_at)) || (row.status === 'draft' && mine);
  return {
    id: row.id, title: row.title, description: row.description, capsuleStyleKey: row.capsule_style_key, openOn: row.open_on, openAt: row.open_at,
    timezone: row.timezone, status: row.status, sealedAt: row.sealed_at, openedAt: row.opened_at, openedBy: row.opened_by, itemCount: count?.n ?? 0,
    createdAt: row.created_at, updatedAt: row.updated_at, mine, canEdit: mine && row.status === 'draft',
    ...(canReadItems ? { items: await capsuleItems(env, row.id, userId) } : {}),
  };
}

export async function openTimeCapsule(env: Env, capsule: CapsuleRow, userId: string): Promise<CapsuleRow> {
  const now = Date.now();
  if (capsule.status === 'cancelled') throw new ApiError(409, 'capsule_cancelled', 'This time capsule was cancelled');
  if (capsule.status === 'draft') throw new ApiError(409, 'capsule_not_sealed', 'Seal this capsule before opening it');
  if (capsule.open_at > now) throw new ApiError(403, 'capsule_sealed', 'This capsule is sealed until its opening date');
  if (capsule.status === 'opened') return capsule;
  await run(env, "UPDATE time_capsules SET status='opened', opened_at=?, opened_by=?, updated_at=? WHERE id=? AND status='sealed'", now, userId, now, capsule.id);
  const items = await all<{ media_id: string | null }>(env, 'SELECT media_id FROM time_capsule_items WHERE capsule_id=?', capsule.id);
  for (const item of items) if (item.media_id) await recomputeMediaAccess(env, item.media_id);
  await run(env, "UPDATE time_capsule_delivery_jobs SET status='delivered', processed_at=?, updated_at=? WHERE capsule_id=? AND status IN ('queued','processing')", now, now, capsule.id);
  await recordConnectionEvent(env, { coupleId: capsule.couple_id, actorId: userId, kind: 'memory_capsule_opened', refId: capsule.id, title: 'Opened a time capsule' });
  await publish(env, capsule.couple_id, 'capsule.opened', userId, { capsuleId: capsule.id });
  await track(env, 'memory_capsule_opened', userId, capsule.couple_id);
  return (await first<CapsuleRow>(env, 'SELECT * FROM time_capsules WHERE id=?', capsule.id))!;
}

export async function deliverDueCapsules(env: Env, now: number): Promise<{ delivered: number; cancelled: number }> {
  const due = await all<CapsuleRow & { couple_status: string; creator_active: number }>(env,
    `SELECT c.*, co.status AS couple_status,
       EXISTS (SELECT 1 FROM couple_members m WHERE m.couple_id=c.couple_id AND m.user_id=c.created_by AND m.status='active') AS creator_active
     FROM time_capsules c JOIN couples co ON co.id=c.couple_id
     WHERE c.status='sealed' AND c.open_at<=? AND c.opened_at IS NULL LIMIT 100`, now);
  let delivered = 0; let cancelled = 0;
  for (const capsule of due) {
    if (capsule.couple_status !== 'active') {
      await run(env, "UPDATE time_capsules SET status='cancelled', cancelled_at=?, updated_at=? WHERE id=? AND status='sealed'", now, now, capsule.id);
      await run(env, "UPDATE time_capsule_delivery_jobs SET status='cancelled', updated_at=? WHERE capsule_id=?", now, capsule.id);
      cancelled++;
      continue;
    }
    // Notification only — the capsule stays sealed until a spouse opens it. Never include capsule contents.
    const job = await first<{ id: string; status: string }>(env, 'SELECT id,status FROM time_capsule_delivery_jobs WHERE capsule_id=?', capsule.id);
    if (job?.status === 'delivered') continue;
    const members = await all<{ user_id: string }>(env, "SELECT user_id FROM couple_members WHERE couple_id=? AND status='active'", capsule.couple_id);
    for (const member of members) {
      const prefs = await memoryPreferences(env, member.user_id, capsule.couple_id);
      if (!prefs.capsuleRemindersEnabled) continue;
      await notifyMemory(env, { userId: member.user_id, coupleId: capsule.couple_id, category: 'time_capsule', route: `/memories/capsule?id=${capsule.id}` });
    }
    await run(env, "UPDATE time_capsule_delivery_jobs SET status='delivered', processed_at=?, updated_at=?, last_error=NULL WHERE capsule_id=?", now, now, capsule.id);
    delivered++;
  }
  return { delivered, cancelled };
}

/* ------------------------------------------------------------------------------------------------------------
 * Schedules: capsules due, expired uploads, recently-deleted purge, edit-session expiry & gentle reminders
 * ---------------------------------------------------------------------------------------------------------- */

export async function deliverDueCapsule(env: Env, capsuleId: string, now: number): Promise<void> {
  const capsule = await first<CapsuleRow & { couple_status: string }>(env,
    'SELECT c.*, co.status AS couple_status FROM time_capsules c JOIN couples co ON co.id=c.couple_id WHERE c.id=?', capsuleId);
  if (!capsule || capsule.status !== 'sealed' || capsule.open_at > now || capsule.couple_status !== 'active') return;
  await deliverDueCapsules(env, now);
}

export async function runMemoryMaintenance(env: Env, now = Date.now()): Promise<{
  capsulesDelivered: number; capsulesCancelled: number; uploadsExpired: number; mediaPurged: number; sessionsExpired: number; remindersSent: number;
}> {
  const capsules = await deliverDueCapsules(env, now);
  // Expire stale upload sessions and release reservations.
  const stale = await all<{ id: string; couple_id: string; owner_id: string }>(env,
    "SELECT id,couple_id,owner_id FROM media_upload_sessions WHERE status IN ('pending','uploading') AND expires_at<=? LIMIT 100", now);
  let uploadsExpired = 0;
  for (const s of stale) {
    try { await abortUploadSession(env, s.id, s.couple_id, s.owner_id, 'expired'); uploadsExpired++; } catch { /* ignore */ }
  }
  // Permanently remove media past the recent-deletion window.
  const dueDeletes = await all<{ job_id: string; media_id: string; couple_id: string; bytes: number }>(env,
    `SELECT d.id AS job_id,d.media_id,d.couple_id,a.bytes FROM media_deletion_jobs d JOIN media_assets a ON a.id=d.media_id
     WHERE d.status='scheduled' AND d.delete_after<=? AND a.status='pending_deletion' LIMIT 100`, now);
  let mediaPurged = 0;
  for (const item of dueDeletes) {
    const asset = await getMediaRow(env, item.media_id);
    if (!asset) continue;
    const variants = await all<{ r2_key: string }>(env, 'SELECT r2_key FROM media_variants WHERE media_id=?', item.media_id);
    const keys = [...new Set([asset.r2_key, ...variants.map((v) => v.r2_key)])];
    if (keys.length) await env.MEDIA.delete(keys).catch(() => undefined);
    await env.DB.batch([
      stmt(env, "UPDATE media_assets SET status='deleted', purged_at=?, r2_key=? WHERE id=?", now, `purged:${item.media_id}`, item.media_id),
      stmt(env, 'DELETE FROM media_variants WHERE media_id=?', item.media_id),
      stmt(env, "UPDATE media_deletion_jobs SET status='completed', processed_at=? WHERE id=?", now, item.job_id),
      stmt(env, 'UPDATE storage_accounts SET used_bytes=MAX(0,used_bytes-?), updated_at=? WHERE couple_id=?', item.bytes, now, item.couple_id),
      stmt(env, 'INSERT INTO storage_transactions (id,couple_id,media_id,kind,bytes,note,created_at) VALUES (?,?,?,?,?,?,?)', uid(), item.couple_id, item.media_id, 'delete', -item.bytes, 'Recently deleted media purged', now),
    ]);
    mediaPurged++;
  }
  const expiredSessions = await run(env, 'UPDATE scrapbook_edit_sessions SET released_at=? WHERE released_at IS NULL AND expires_at<=?', now, now);
  const sessionsExpired = expiredSessions.meta.changes ?? 0;

  // Gentle memory reminders. Anniversary and On This Day reminders are opt-in via notification preferences.
  let remindersSent = 0;
  const activeCouples = await all<{ id: string; wedding_date: string | null }>(env, "SELECT id,wedding_date FROM couples WHERE status='active'");
  for (const couple of activeCouples) {
    const members = await all<{ user_id: string; time_zone: string }>(env,
      "SELECT m.user_id,p.time_zone FROM couple_members m JOIN user_profiles p ON p.user_id=m.user_id WHERE m.couple_id=? AND m.status='active'", couple.id);
    if (!members.length) continue;
    for (const member of members) {
      const tz = member.time_zone || 'UTC';
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
      const pref = await memoryPreferences(env, member.user_id, couple.id);
      const explicit = await all<{ category: string; enabled: number }>(env, 'SELECT category,enabled FROM notification_preferences WHERE user_id=?', member.user_id);
      const enabled = (category: string) => explicit.find((e) => e.category === category)?.enabled === 1;
      const dedupe = async (category: string) => Boolean(await first(env, 'SELECT 1 AS ok FROM notifications WHERE user_id=? AND category=? AND created_at>? LIMIT 1', member.user_id, category, now - 20 * 3_600_000));
      if (pref.resurfacingEnabled && pref.onThisDayEnabled && enabled('on_this_day') && !(await dedupe('on_this_day'))) {
        const md = today.slice(5);
        const found = await first<{ n: number }>(env,
          `SELECT COUNT(*) AS n FROM memories WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND substr(happened_on,6,5)=?
             AND (author_id=? OR visibility='shared') AND substr(happened_on,1,4) < ?`, couple.id, md, member.user_id, today.slice(0, 4));
        if ((found?.n ?? 0) > 0) {
          await notifyMemory(env, { userId: member.user_id, coupleId: couple.id, category: 'on_this_day', route: '/memories/on-this-day' });
          remindersSent++;
        }
      }
      if (pref.anniversariesEnabled && enabled('anniversary') && !(await dedupe('anniversary'))) {
        const dates = await anniversaryDatesFor(env, couple.id, today);
        const upcoming = dates.find((d) => d.enabled && d.daysUntil <= 7);
        if (upcoming) {
          await notifyMemory(env, { userId: member.user_id, coupleId: couple.id, category: 'anniversary', route: '/memories/anniversary' });
          remindersSent++;
        }
      }
    }
  }
  return { capsulesDelivered: capsules.delivered, capsulesCancelled: capsules.cancelled, uploadsExpired, mediaPurged, sessionsExpired, remindersSent };
}

export async function runMemoryScheduledJobs(env: Env, now = Date.now()): Promise<void> {
  await runMemoryMaintenance(env, now);
}

export async function processMemoryJob(env: Env, job: MemoryJob): Promise<void> {
  if (job.kind === 'export') {
    await processExportJob(env, job.id);
  } else if (job.kind === 'capsule_ready') {
    await deliverDueCapsule(env, job.id, Date.now());
  } else if (job.kind === 'cleanup') {
    await runMemoryMaintenance(env, Date.now());
  }
}

/* ------------------------------------------------------------------------------------------------------------
 * Anniversaries, calendar, timeline & dashboard support
 * ---------------------------------------------------------------------------------------------------------- */

export function anniversaryDateDto(row: { id: string; kind: string; title: string; date: string; month: number; day: number; year: number | null; calendar: string; yearly: number; enabled: number }, today: string): AnniversaryDateDto {
  const [ty] = today.split('-').map(Number) as [number];
  const mm = String(row.month).padStart(2, '0');
  const dd = String(row.day).padStart(2, '0');
  let nextOn = `${ty}-${mm}-${dd}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nextOn) || Number.isNaN(Date.parse(`${nextOn}T00:00:00Z`)) || !new Date(`${nextOn}T00:00:00Z`).toISOString().startsWith(nextOn)) {
    nextOn = `${ty}-02-28`;
  }
  if (row.yearly && nextOn < today) {
    const ny = ty + 1;
    nextOn = `${ny}-${mm}-${dd}`;
    if (Number.isNaN(Date.parse(`${nextOn}T00:00:00Z`)) || !new Date(`${nextOn}T00:00:00Z`).toISOString().startsWith(nextOn)) nextOn = `${ny}-02-28`;
  }
  const daysUntil = Math.round((Date.parse(`${nextOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return {
    id: row.id, kind: row.kind as AnniversaryDateDto['kind'], title: row.title, date: row.date, month: row.month, day: row.day,
    year: row.year, calendar: row.calendar as AnniversaryDateDto['calendar'], yearly: Boolean(row.yearly), enabled: Boolean(row.enabled),
    nextOn, daysUntil, years: row.year ? Number(nextOn.slice(0, 4)) - row.year : null,
  };
}

export async function anniversaryDatesFor(env: Env, coupleId: string, today: string): Promise<AnniversaryDateDto[]> {
  // Normalise the default wedding / nikah dates once so couples can configure them.
  const couple = await first<{ wedding_date: string | null; created_by: string | null; created_at: number }>(env, 'SELECT wedding_date,created_by,created_at FROM couples WHERE id=?', coupleId);
  const existing = await all<{ id: string; kind: string; title: string; date: string; month: number; day: number; year: number | null; calendar: string; yearly: number; enabled: number }>(env,
    'SELECT id,kind,title,date,month,day,year,calendar,yearly,enabled FROM anniversary_dates WHERE couple_id=? ORDER BY month,day', coupleId);
  let rows = existing;
  if (!rows.length && couple?.wedding_date) {
    const id = uid();
    const [y, m, d] = couple.wedding_date.split('-').map(Number) as [number, number, number];
    await run(env, 'INSERT OR IGNORE INTO anniversary_dates (id,couple_id,created_by,kind,title,date,month,day,year,calendar,yearly,enabled,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id, coupleId, couple.created_by, 'wedding', 'Wedding anniversary', couple.wedding_date, m, d, y, 'gregorian', 1, 1, Date.now(), Date.now());
    rows = [{ id, kind: 'wedding', title: 'Wedding anniversary', date: couple.wedding_date, month: m, day: d, year: y, calendar: 'gregorian', yearly: 1, enabled: 1 }];
  }
  return rows.map((r) => anniversaryDateDto(r, today));
}

export async function anniversarySettingsFor(env: Env, coupleId: string): Promise<AnniversarySettingsDto> {
  let row = await first<{ enabled: number; reminders_enabled: number; celebration_types: string; theme_key: string }>(env, 'SELECT * FROM anniversary_settings WHERE couple_id=?', coupleId);
  if (!row) {
    await run(env, 'INSERT OR IGNORE INTO anniversary_settings (couple_id,enabled,reminders_enabled,celebration_types,theme_key,updated_at) VALUES (?,1,1,?,?,?)',
      coupleId, '["wedding","nikah"]', 'anniversary_luxury', Date.now());
    row = { enabled: 1, reminders_enabled: 1, celebration_types: '["wedding","nikah"]', theme_key: 'anniversary_luxury' };
  }
  return { enabled: Boolean(row.enabled), remindersEnabled: Boolean(row.reminders_enabled), celebrationTypes: JSON.parse(row.celebration_types) as string[], themeKey: row.theme_key };
}

export function milestoneDto(row: Record<string, unknown>, media: MilestoneDto['media'], userId: string): MilestoneDto {
  const location: MemoryLocationDto | null = row.location_precision && row.location_precision !== 'none' ? {
    label: (row.location_label as string | null) ?? null, city: (row.location_city as string | null) ?? null, country: (row.location_country as string | null) ?? null,
    precision: row.location_precision as MemoryLocationDto['precision'],
    latitude: typeof row.location_lat === 'number' ? Math.round(row.location_lat * 100) / 100 : null,
    longitude: typeof row.location_lng === 'number' ? Math.round(row.location_lng * 100) / 100 : null,
  } : null;
  return {
    id: String(row.id), title: String(row.title), description: (row.description as string | null) ?? null,
    category: String(row.category), customCategory: (row.custom_category as string | null) ?? null, happenedOn: String(row.happened_on),
    location, coverMediaId: (row.cover_media_id as string | null) ?? null, media, illustrationKey: (row.illustration_key as string | null) ?? null,
    isFirst: Boolean(row.is_first), isVisible: Boolean(row.is_visible), isFavorite: Boolean(row.is_favorite), sortOrder: Number(row.sort_order ?? 0),
    relatedScrapbookId: (row.related_scrapbook_id as string | null) ?? null, createdAt: Number(row.created_at), updatedAt: Number(row.updated_at),
    mine: String(row.created_by ?? '') === userId,
  };
}

export async function hydrateMilestones(env: Env, coupleId: string, userId: string, rows: Record<string, unknown>[]): Promise<MilestoneDto[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => String(r.id));
  const marks = ids.map(() => '?').join(',');
  const media = await all<{ milestone_id: string; media_id: string; kind: MemoryMediaDto['kind']; caption: string | null; position: number; mime: string; bytes: number; width: number | null; height: number | null; duration_ms: number | null }>(env,
    `SELECT rm.milestone_id,rm.media_id,rm.kind,rm.caption,rm.position,a.mime,a.bytes,a.width,a.height,a.duration_ms
     FROM relationship_milestone_media rm JOIN media_assets a ON a.id=rm.media_id
     WHERE rm.milestone_id IN (${marks}) AND a.status NOT IN ('deleted','failed') ORDER BY rm.position`, ...ids);
  const map = new Map<string, MilestoneDto['media']>();
  for (const m of media) {
    map.set(m.milestone_id, [...(map.get(m.milestone_id) ?? []), { id: m.media_id, kind: m.kind, mime: m.mime, bytes: m.bytes, caption: m.caption, position: m.position, width: m.width, height: m.height, durationMs: m.duration_ms }]);
  }
  return rows.map((r) => milestoneDto(r, map.get(String(r.id)) ?? [], userId));
}

export async function timelineFor(env: Env, coupleId: string, userId: string, filters?: { year?: number }): Promise<TimelineDto> {
  const milestoneRows = await all<Record<string, unknown>>(env,
    'SELECT * FROM relationship_milestones WHERE couple_id=? AND deleted_at IS NULL AND is_visible=1 ORDER BY happened_on DESC, sort_order', coupleId);
  const milestones = await hydrateMilestones(env, coupleId, userId, milestoneRows);
  const memoryRows = await all<MemoryRow>(env,
    `SELECT ${MEMORY_SELECT} FROM memories m WHERE m.couple_id=? AND m.deleted_at IS NULL AND m.status='active'
       AND (m.author_id=? OR m.visibility='shared') ORDER BY m.happened_on DESC, m.created_at DESC LIMIT 300`, coupleId, userId);
  const memories = await hydrateMemories(env, userId, coupleId, memoryRows);
  const entries: TimelineEntryDto[] = [];
  for (const m of milestones) {
    entries.push({ id: `milestone:${m.id}`, kind: 'milestone', refId: m.id, title: m.title, description: m.description, happenedOn: m.happenedOn, category: m.category, isFirst: m.isFirst, coverMediaId: m.coverMediaId, illustrationKey: m.illustrationKey, visibility: 'shared', mediaCount: m.media.length, memory: null });
  }
  for (const mem of memories) {
    entries.push({ id: `memory:${mem.id}`, kind: 'memory', refId: mem.id, title: mem.title, description: mem.description, happenedOn: mem.happenedOn, category: mem.category, isFirst: mem.isFirst, coverMediaId: mem.coverMediaId ?? mem.media[0]?.id ?? null, illustrationKey: null, visibility: mem.visibility, mediaCount: mem.media.length, memory: mem });
  }
  const filtered = filters?.year ? entries.filter((e) => e.happenedOn.startsWith(`${filters.year}`)) : entries;
  filtered.sort((a, b) => (a.happenedOn < b.happenedOn ? 1 : a.happenedOn > b.happenedOn ? -1 : 0));
  const yearsMap = new Map<number, number>();
  for (const e of entries) {
    const y = Number(e.happenedOn.slice(0, 4));
    yearsMap.set(y, (yearsMap.get(y) ?? 0) + 1);
  }
  return { items: filtered, years: [...yearsMap.entries()].map(([year, count]) => ({ year, count })).sort((a, b) => b.year - a.year), milestones, firsts: milestones.filter((m) => m.isFirst) };
}

export async function calendarFor(env: Env, coupleId: string, userId: string, month: string, today: string): Promise<{ month: string; timeZone: string; today: string; hijri: string | null; days: Record<string, MemoryCalendarDayDto> }> {
  const monthRows = await all<MemoryRow>(env,
    `SELECT ${MEMORY_SELECT}, EXISTS (SELECT 1 FROM memory_favorites f WHERE f.memory_id=m.id AND f.user_id=?) AS is_fav
     FROM memories m WHERE m.couple_id=? AND m.deleted_at IS NULL AND m.status IN ('active','archived')
       AND (m.author_id=? OR (m.visibility='shared' AND m.status<>'draft'))
       AND (substr(m.happened_on,1,7)=? OR strftime('%Y-%m', m.created_at/1000, 'unixepoch')=?)
     ORDER BY m.happened_on, m.created_at`, userId, coupleId, userId, month, month);
  const memories = await hydrateMemories(env, userId, coupleId, monthRows);
  const milestones = await all<{ id: string; title: string; category: string; is_first: number; happened_on: string }>(env,
    "SELECT id,title,category,is_first,happened_on FROM relationship_milestones WHERE couple_id=? AND deleted_at IS NULL AND is_visible=1 AND substr(happened_on,1,7)=?", coupleId, month);
  const anniversaries = await anniversaryDatesFor(env, coupleId, today);
  const capsules = await all<{ id: string; title: string; open_on: string; status: string }>(env,
    "SELECT id,title,open_on,status FROM time_capsules WHERE couple_id=? AND status IN ('sealed','opened') AND substr(open_on,1,7)=?", coupleId, month);
  const days: Record<string, MemoryCalendarDayDto> = {};
  const ensure = (date: string): MemoryCalendarDayDto => (days[date] ??= { date, memories: [], milestones: [], anniversaries: [], capsules: [] });
  for (const m of memories) {
    ensure(m.happenedOn).memories.push(m);
    const createdDate = new Date(m.createdAt).toISOString().slice(0, 10);
    if (createdDate.slice(0, 7) === month && createdDate !== m.happenedOn) ensure(createdDate).memories.push(m);
  }
  for (const ms of milestones) ensure(ms.happened_on).milestones.push({ id: ms.id, title: ms.title, category: ms.category, isFirst: Boolean(ms.is_first) });
  for (const an of anniversaries) {
    if (!an.enabled) continue;
    const date = `${month.slice(0, 4)}-${String(an.month).padStart(2, '0')}-${String(an.day).padStart(2, '0')}`;
    if (date.startsWith(month)) ensure(date).anniversaries.push({ title: an.title, years: an.year ? Number(month.slice(0, 4)) - an.year : null });
  }
  for (const c of capsules) ensure(c.open_on).capsules.push({ id: c.id, title: c.title, openOn: c.open_on, status: c.status });
  let hijri: string | null = null;
  try {
    hijri = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${today}T12:00:00Z`));
  } catch { hijri = null; }
  return { month, timeZone: 'UTC', today, hijri, days };
}

export async function onThisDayFor(env: Env, coupleId: string, userId: string, today: string): Promise<OnThisDayDto> {
  const prefs = await memoryPreferences(env, userId, coupleId);
  const hidden = await all<{ memory_id: string }>(env, 'SELECT memory_id FROM memory_hidden_surfaces WHERE user_id=? AND (hidden_until IS NULL OR hidden_until>?)', userId, Date.now());
  const excluded = await all<{ album_id: string }>(env, 'SELECT album_id FROM memory_excluded_albums WHERE user_id=?', userId);
  const excludedSet = new Set(excluded.map((e) => e.album_id));
  if (!prefs.resurfacingEnabled || !prefs.onThisDayEnabled) return { groups: [], preferences: prefs, hiddenMemoryIds: hidden.map((h) => h.memory_id), excludedAlbumIds: [...excludedSet] };
  const hiddenSet = new Set(hidden.map((h) => h.memory_id));
  const md = today.slice(5);
  const [year] = today.split('-');
  const rows = await all<MemoryRow>(env,
    `SELECT ${MEMORY_SELECT}, EXISTS (SELECT 1 FROM memory_favorites f WHERE f.memory_id=m.id AND f.user_id=?) AS is_fav
     FROM memories m WHERE m.couple_id=? AND m.deleted_at IS NULL AND m.status='active'
       AND (m.author_id=? OR m.visibility='shared')
       AND substr(m.happened_on,6,5)=? AND substr(m.happened_on,1,4) < ?
     ORDER BY m.happened_on DESC LIMIT 120`, userId, coupleId, userId, md, year);
  const memories = await hydrateMemories(env, userId, coupleId, rows);
  const filtered = memories.filter((m) => !hiddenSet.has(m.id) && !m.albumIds.some((a) => excludedSet.has(a)));
  const groups: OnThisDayGroup[] = [];
  const byYears = new Map<number, MemoryDto[]>();
  for (const m of filtered) {
    const yearsAgo = Number(year) - Number(m.happenedOn.slice(0, 4));
    byYears.set(yearsAgo, [...(byYears.get(yearsAgo) ?? []), m]);
  }
  const labels: Record<number, string> = { 1: 'One year ago', 2: 'Two years ago', 3: 'Three years ago' };
  for (const [yearsAgo, items] of [...byYears.entries()].sort((a, b) => a[0] - b[0])) {
    if (yearsAgo < 1) continue;
    groups.push({ key: `${yearsAgo}_years`, label: labels[yearsAgo] ?? `${yearsAgo} years ago`, date: items[0]!.happenedOn, items });
  }
  // Also surface memories tagged Ramadan/Eid in previous years on the same civil date window.
  const ramadanEid = filtered.filter((m) => ['ramadan', 'eid'].includes(m.category) && !groups.some((g) => g.items.some((x) => x.id === m.id)));
  if (ramadanEid.length) groups.push({ key: 'previous_ramadan_eid', label: 'Previous Ramadan & Eid memories', date: ramadanEid[0]!.happenedOn, items: ramadanEid });
  return { groups, preferences: prefs, hiddenMemoryIds: [...hiddenSet], excludedAlbumIds: [...excludedSet] };
}

export async function memoryMapFor(env: Env, coupleId: string, userId: string): Promise<MemoryMapDto> {
  const rows = await all<MemoryRow & { loc_label: string | null; loc_city: string | null; loc_country: string | null; loc_precision: string; loc_lat: number | null; loc_lng: number | null }>(env,
    `SELECT ${MEMORY_SELECT}, l.label AS loc_label,l.city AS loc_city,l.country AS loc_country,l.precision AS loc_precision,l.approx_lat AS loc_lat,l.approx_lng AS loc_lng
     FROM memories m JOIN memory_locations l ON l.memory_id=m.id
     WHERE m.couple_id=? AND m.deleted_at IS NULL AND m.status='active' AND (m.author_id=? OR m.visibility='shared')
       AND l.precision<>'none' ORDER BY m.happened_on DESC LIMIT 300`, coupleId, userId);
  const hydrated = await hydrateMemories(env, userId, coupleId, rows);
  const pins = rows.map((r, i) => ({
    memoryId: r.id, title: r.title, placeLabel: r.loc_label, city: r.loc_city, country: r.loc_country,
    precision: r.loc_precision as MemoryMapDto['pins'][number]['precision'], latitude: r.loc_lat, longitude: r.loc_lng,
    coverMediaId: hydrated[i]?.coverMediaId ?? null, happenedOn: r.happened_on,
  }));
  const placeMap = new Map<string, { city: string | null; country: string | null; count: number; coverMediaId: string | null }>();
  for (const p of pins) {
    const key = `${p.city ?? ''}|${p.country ?? ''}`;
    const existing = placeMap.get(key);
    if (existing) existing.count++;
    else placeMap.set(key, { city: p.city, country: p.country, count: 1, coverMediaId: p.coverMediaId });
  }
  const travel = await all<{ id: string; title: string; destination: string; start_date: string | null; end_date: string | null }>(env,
    "SELECT id,title,destination,start_date,end_date FROM travel_collections WHERE couple_id=? AND status='active' ORDER BY COALESCE(start_date,created_at) DESC", coupleId);
  return {
    pins, places: [...placeMap.values()].sort((a, b) => b.count - a.count),
    travel: travel.map((t) => ({ id: t.id, title: t.title, destination: t.destination, startDate: t.start_date, endDate: t.end_date })),
    notice: 'Locations are voluntary, approximate place labels only. NOOR never tracks device location or publishes precise GPS from photographs.',
  };
}

export async function travelDto(env: Env, row: Record<string, unknown>, userId: string, coupleId: string, withMemories = false): Promise<TravelCollectionDto> {
  const id = String(row.id);
  const count = await first<{ n: number }>(env, 'SELECT COUNT(*) AS n FROM travel_collection_memories t JOIN memories m ON m.id=t.memory_id WHERE t.travel_id=? AND m.deleted_at IS NULL', id);
  const memories = withMemories ? await (async () => {
    const memRows = await all<MemoryRow>(env,
      `SELECT ${MEMORY_SELECT}, EXISTS (SELECT 1 FROM memory_favorites f WHERE f.memory_id=m.id AND f.user_id=?) AS is_fav
       FROM travel_collection_memories t JOIN memories m ON m.id=t.memory_id
       WHERE t.travel_id=? AND m.deleted_at IS NULL AND (m.author_id=? OR m.visibility='shared') ORDER BY COALESCE(t.day_date,m.happened_on), t.position`, userId, id, userId);
    return hydrateMemories(env, userId, coupleId, memRows);
  })() : undefined;
  return {
    id, title: String(row.title), destination: String(row.destination), country: (row.country as string | null) ?? null,
    coverMediaId: (row.cover_media_id as string | null) ?? null, startDate: (row.start_date as string | null) ?? null, endDate: (row.end_date as string | null) ?? null,
    notes: (row.notes as string | null) ?? null, status: (row.status as TravelCollectionDto['status']) ?? 'active', memoryCount: count?.n ?? 0,
    ...(memories ? { memories } : {}), createdAt: Number(row.created_at), updatedAt: Number(row.updated_at),
  };
}

export async function weddingBookDto(env: Env, coupleId: string): Promise<WeddingBookDto> {
  const defaultSections: Array<[string, string]> = [
    ['our_story', 'Our Story'], ['engagement', 'Engagement'], ['nikah', 'Nikah Ceremony'], ['preparations', 'Wedding Preparations'],
    ['wedding_day', 'Wedding Day'], ['family', 'Family Photographs'], ['gifts', 'Wedding Gifts'], ['letters', 'Wedding Letters'],
    ['favorite_moments', 'Favorite Moments'], ['honeymoon', 'Honeymoon'], ['first_home', 'Our First Home'], ['duas', 'Personal Duas'], ['aspirations', 'Future Aspirations'],
  ];
  let book = await first<{ title: string; subtitle: string | null; cover_style_key: string; cover_media_id: string | null; date: string | null; updated_at: number }>(env,
    'SELECT title,subtitle,cover_style_key,cover_media_id,date,updated_at FROM wedding_books WHERE couple_id=?', coupleId);
  if (!book) {
    const now = Date.now();
    await run(env, 'INSERT OR IGNORE INTO wedding_books (couple_id,title,subtitle,cover_style_key,date,updated_at) VALUES (?,?,?,?,?,?)',
      coupleId, 'Our Wedding Book', 'A keepsake of our Nikah and wedding', 'wedding-champagne-vows', null, now);
    for (const [i, [key, title]] of defaultSections.entries()) {
      await run(env, 'INSERT OR IGNORE INTO wedding_book_sections (id,couple_id,key,title,enabled,memory_ids,media_ids,milestone_ids,position,updated_at) VALUES (?,?,?,?,1,\'[]\',\'[]\',\'[]\',?,?)',
        uid(), coupleId, key, title, i, now);
    }
    book = { title: 'Our Wedding Book', subtitle: 'A keepsake of our Nikah and wedding', cover_style_key: 'wedding-champagne-vows', cover_media_id: null, date: null, updated_at: now };
  } else {
    // Ensure all default sections exist on existing books.
    for (const [i, [key, title]] of defaultSections.entries()) {
      await run(env, 'INSERT OR IGNORE INTO wedding_book_sections (id,couple_id,key,title,enabled,memory_ids,media_ids,milestone_ids,position,updated_at) VALUES (?,?,?,?,1,\'[]\',\'[]\',\'[]\',?,?)',
        uid(), coupleId, key, title, i, Date.now());
    }
  }
  const sections = await all<{ key: string; title: string; body: string | null; enabled: number; memory_ids: string; media_ids: string; milestone_ids: string; position: number }>(env,
    'SELECT key,title,body,enabled,memory_ids,media_ids,milestone_ids,position FROM wedding_book_sections WHERE couple_id=? ORDER BY position', coupleId);
  return {
    id: coupleId, title: book.title, subtitle: book.subtitle, coverStyleKey: book.cover_style_key, coverMediaId: book.cover_media_id, date: book.date, updatedAt: book.updated_at,
    sections: sections.map((s) => ({
      key: s.key, title: s.title, body: s.body, enabled: Boolean(s.enabled), memoryIds: JSON.parse(s.memory_ids) as string[],
      mediaIds: JSON.parse(s.media_ids) as string[], milestoneIds: JSON.parse(s.milestone_ids) as string[], position: s.position,
    })),
  };
}

export async function framesFor(env: Env, coupleId: string, userId: string): Promise<MemoryFrameDto[]> {
  const rows = await all<{
    id: string; frame_key: string; style_key: string; placement: MemoryFrameDto['placement']; room_key: string; x: number; y: number; scale: number; rotation: number;
    memory_id: string | null; media_id: string | null; slideshow_enabled: number; slideshow_interval_seconds: number; crop_x: number; crop_y: number; crop_scale: number;
    caption: string | null; created_at: number; updated_at: number;
  }>(env, 'SELECT * FROM memory_wall_frames WHERE couple_id=? ORDER BY created_at', coupleId);
  const out: MemoryFrameDto[] = [];
  for (const r of rows) {
    const asset = r.media_id ? await fetchMediaWithFavorite(env, r.media_id, userId) : null;
    out.push({
      id: r.id, frameKey: r.frame_key, styleKey: r.style_key, placement: r.placement, roomKey: r.room_key, x: r.x, y: r.y, scale: r.scale, rotation: r.rotation,
      memoryId: r.memory_id, mediaId: r.media_id, slideshowEnabled: Boolean(r.slideshow_enabled), slideshowIntervalSeconds: r.slideshow_interval_seconds,
      cropX: r.crop_x, cropY: r.crop_y, cropScale: r.crop_scale, caption: r.caption, createdAt: r.created_at, updatedAt: r.updated_at, asset,
    });
  }
  return out;
}

export async function gardenPlantsFor(env: Env, coupleId: string, userId: string): Promise<MemoryGardenPlantDto[]> {
  const rows = await all<{ id: string; plant_key: string; name: string; note: string | null; planted_on: string; memory_id: string | null; marker_key: string | null; flower_key: string; position: number; created_at: number; updated_at: number; cover_media_id: string | null }>(env,
    `SELECT p.id,p.plant_key,p.name,p.note,p.planted_on,p.memory_id,p.marker_key,p.flower_key,p.position,p.created_at,p.updated_at,m.cover_media_id
     FROM memory_garden_plants p LEFT JOIN memories m ON m.id=p.memory_id AND m.deleted_at IS NULL AND (m.author_id=? OR m.visibility='shared')
     WHERE p.couple_id=? ORDER BY p.position, p.created_at`, userId, coupleId);
  return rows.map((r) => ({
    id: r.id, plantKey: r.plant_key, name: r.name, note: r.note, plantedOn: r.planted_on, memoryId: r.memory_id, markerKey: r.marker_key,
    flowerKey: r.flower_key, position: r.position, createdAt: r.created_at, updatedAt: r.updated_at, coverMediaId: r.cover_media_id,
  }));
}

export async function sharingEventsFor(env: Env, coupleId: string, limit = 50): Promise<MemorySharingEventDto[]> {
  const rows = await all<{ id: string; resource_type: string; resource_id: string; actor_id: string | null; action: string; created_at: number }>(env,
    'SELECT id,resource_type,resource_id,actor_id,action,created_at FROM memory_sharing_events WHERE couple_id=? ORDER BY created_at DESC LIMIT ?', coupleId, Math.min(100, limit));
  return rows.map((r) => ({ id: r.id, resourceType: r.resource_type, resourceId: r.resource_id, actorId: r.actor_id, action: r.action, createdAt: r.created_at }));
}

/* ------------------------------------------------------------------------------------------------------------
 * Dashboard
 * ---------------------------------------------------------------------------------------------------------- */

export async function dashboardFor(env: Env, coupleId: string, userId: string, today: string): Promise<MemoriesDashboardDto> {
  const [featuredRows, recentRows, onThisDay, anniversaries, timeline, albumRows, scrapbookRows, capsuleRows, storage] = await Promise.all([
    all<MemoryRow>(env,
      `SELECT ${MEMORY_SELECT}, EXISTS (SELECT 1 FROM memory_favorites f WHERE f.memory_id=m.id AND f.user_id=?) AS is_fav
       FROM memories m WHERE m.couple_id=? AND m.deleted_at IS NULL AND m.status='active' AND (m.author_id=? OR m.visibility='shared')
       ORDER BY (m.cover_media_id IS NULL), (m.is_favorite=1) DESC, m.created_at DESC LIMIT 6`, userId, coupleId, userId),
    all<MemoryRow>(env,
      `SELECT ${MEMORY_SELECT}, EXISTS (SELECT 1 FROM memory_favorites f WHERE f.memory_id=m.id AND f.user_id=?) AS is_fav
       FROM memories m WHERE m.couple_id=? AND m.deleted_at IS NULL AND m.status='active' AND (m.author_id=? OR m.visibility='shared')
       ORDER BY m.happened_on DESC, m.created_at DESC LIMIT 12`, userId, coupleId, userId),
    onThisDayFor(env, coupleId, userId, today),
    anniversaryDatesFor(env, coupleId, today),
    timelineFor(env, coupleId, userId),
    all<Record<string, unknown>>(env, "SELECT * FROM memory_albums WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND (visibility='shared' OR owner_id=?) ORDER BY updated_at DESC LIMIT 8", coupleId, userId),
    all<Record<string, unknown>>(env, "SELECT * FROM scrapbooks WHERE couple_id=? AND deleted_at IS NULL AND status<>'archived' AND (visibility='shared' OR owner_id=?) ORDER BY updated_at DESC LIMIT 8", coupleId, userId),
    all<CapsuleRow>(env, "SELECT * FROM time_capsules WHERE couple_id=? AND status IN ('sealed','opened') ORDER BY open_at LIMIT 8", coupleId),
    storageSummary(env, coupleId, userId),
  ]);
  const [featuredList, recentList, albums, scrapbooks] = await Promise.all([
    hydrateMemories(env, userId, coupleId, featuredRows),
    hydrateMemories(env, userId, coupleId, recentRows),
    Promise.all(albumRows.map((r) => albumDto(env, r, userId))),
    Promise.all(scrapbookRows.map((r) => scrapbookSummary(env, r))),
  ]);
  const capsules: TimeCapsuleDto[] = [];
  for (const c of capsuleRows) capsules.push(await timeCapsuleDto(env, c, userId));
  const voiceMemories = recentList.filter((m) => m.media.some((x) => x.kind === 'audio'));
  const map = await memoryMapFor(env, coupleId, userId);
  const year = today.slice(0, 4);
  const highlights = recentList.filter((m) => m.happenedOn.startsWith(year));
  const hasContent = recentList.length > 0 || albums.length > 0 || scrapbooks.length > 0 || timeline.milestones.length > 0 || capsules.length > 0;
  const onboarding = {
    suggestions: hasContent ? [] : [
      { key: 'first_memory', title: 'Add your first memory', body: 'Start with a photograph and a sentence about a day you want to keep.', route: '/memories/create' },
      { key: 'first_album', title: 'Create a shared album', body: 'Begin with “Our Wedding” or “Everyday Together”.', route: '/memories/albums' },
      { key: 'our_story', title: 'Begin Our Story', body: 'Add a first milestone — the day you met, your Nikah, or a first trip.', route: '/memories/story' },
      { key: 'time_capsule', title: 'Seal a time capsule', body: 'Write a letter to open on a future anniversary.', route: '/memories/capsules' },
      { key: 'scrapbook', title: 'Open a blank scrapbook', body: 'Design a cover and choose from 100 original page templates.', route: '/memories/scrapbooks' },
    ],
  };
  return {
    featured: featuredList[0] ?? null, recent: recentList, onThisDay, upcomingAnniversaries: anniversaries.filter((d) => d.enabled).sort((a, b) => a.daysUntil - b.daysUntil).slice(0, 4),
    firsts: timeline.firsts, albums, scrapbooks, capsules, voiceMemories, timeline: timeline.items.slice(0, 8), map, annualHighlights: highlights.length ? { year: Number(year), items: highlights.slice(0, 6) } : null,
    storage, hasContent, onboarding,
  };
}

export function scrapbookSummary(_env: Env, row: Record<string, unknown>) {
  const cover = JSON.parse(String(row.cover_settings ?? '{}')) as Partial<Record<string, unknown>>;
  const title = String(row.title);
  const ownerId = String(row.owner_id ?? '');
  return {
    id: String(row.id), title, subtitle: (row.subtitle as string | null) ?? null, description: (row.description as string | null) ?? null,
    coverMediaId: (row.cover_media_id as string | null) ?? null,
    cover: {
      title, subtitle: (row.subtitle as string | null) ?? null, coupleNames: (cover.coupleNames as string | null) ?? null,
      coverMediaId: (row.cover_media_id as string | null) ?? null, dateRange: (cover.dateRange as string | null) ?? null,
      styleKey: String(row.style_key ?? 'linen'), backgroundKey: (cover.backgroundKey as string) ?? 'paper-default',
      patternKey: (cover.patternKey as string | null) ?? null, illustrationKey: (cover.illustrationKey as string | null) ?? null,
      typography: cover.typography === 'sans' ? 'sans' as const : 'serif' as const,
      palette: Array.isArray(cover.palette) ? cover.palette.filter((x): x is string => typeof x === 'string') : [],
    },
    paletteKey: String(row.palette_key ?? 'wedding_elegance'), templateKey: (row.template_key as string | null) ?? null,
    styleKey: String(row.style_key ?? 'linen'), visibility: (row.visibility as 'private' | 'shared') ?? 'shared',
    status: (row.status as 'draft' | 'published' | 'archived') ?? 'draft', pageCount: Number(row.page_count ?? 0), version: Number(row.version ?? 1),
    ownerId, lastEditedBy: (row.last_edited_by as string | null) ?? null, createdAt: Number(row.created_at), updatedAt: Number(row.updated_at),
    mine: false, canEdit: true, canDelete: true,
  };
}

/** Attaches per-user flags to a scrapbook summary. */
export function scrapbookFlags<T extends { ownerId: string; visibility: 'private' | 'shared' }>(dto: T, userId: string): T & { mine: boolean; canEdit: boolean; canDelete: boolean } {
  const mine = dto.ownerId === userId;
  return { ...dto, mine, canEdit: dto.visibility === 'shared' || mine, canDelete: mine };
}

export function photoCountFor(env: Env, coupleId: string, userId: string): Promise<{ count: number } | null> {
  return first<{ count: number }>(env, "SELECT COUNT(*) AS count FROM memories WHERE couple_id=? AND deleted_at IS NULL AND (author_id=? OR visibility='shared')", coupleId, userId);
}

export const _unused: AppEnv | null = null;
