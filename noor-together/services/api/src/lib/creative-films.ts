/**
 * Memory Film Studio API helpers: film projects, normalized timeline persistence, render jobs and
 * synchronized Virtual Cinema sessions. Only timeline metadata and scene IDs flow through REST/realtime;
 * private photographs/videos/audio stay in R2 behind authorized media endpoints and are fetched by each
 * device independently. MP4 encoding happens on supported iOS/Android development builds.
 */
import {
  defaultCompositionRules, filmTemplate, FILM_TEMPLATES, normalizeFilmTimeline, planFilmExport, reorderScenes, transitionCinemaSession,
  transitionFilmRenderJob, createFilmRenderJob, updateScene, validateFilmAudio, type FilmExportPlan, type FilmExportRequest, type FilmRenderJob, type FilmTimeline,
} from '@noor-together/creative';
import type { FilmAudioAssetDto, FilmProjectDetailDto, FilmProjectSummaryDto, FilmRenderJobDto, FilmViewingSessionDto, CreativeProjectSummaryDto } from '@noor-together/types';
import type { Env } from '../env';
import { publish } from './couple';
import { all, first, run, stmt, track, uid } from './db';
import { ApiError, notFound } from './http';
import { assertAttachableMedia, memoryRowForUser, recomputeMediaAccess } from './memories';
import { creativeExportDto, parseJson, storeCreativeExport } from './creative';

export interface FilmProjectRow {
  id: string; couple_id: string; owner_id: string; creative_project_id: string | null; title: string; description: string | null;
  template_key: string; template_version: number; category: string | null; aspect_ratio: FilmProjectSummaryDto['aspectRatio']; resolution: FilmProjectSummaryDto['resolution'];
  fps: number; timebase_ms: number; duration_ms: number; scene_count: number; status: FilmProjectSummaryDto['status']; visibility: 'private' | 'shared';
  theme: string; rules: string; audio_settings: string; metadata: string; timeline_json: string; source_memory_ids: string; version: number;
  client_id: string | null; created_at: number; updated_at: number; deleted_at: number | null;
}

export interface FilmRenderJobRow {
  id: string; couple_id: string; film_id: string; requested_by: string | null; format: 'mp4' | 'json'; resolution: FilmExportRequest['resolution']; fps: number;
  device_tier: 'low' | 'mid' | 'high'; status: FilmRenderJobDto['status']; progress: number; stage: string | null; request: string; plan: string;
  result_media_id: string | null; result_bytes: number | null; error: string | null; attempts: number; started_at: number | null;
  completed_at: number | null; cancelled_at: number | null; created_at: number; updated_at: number;
}

export interface FilmViewingSessionRow {
  id: string; couple_id: string; film_id: string; host_user_id: string; status: FilmViewingSessionDto['status']; position_ms: number; playing: number;
  playback_rate: number; host_heartbeat_at: number; reactions: string; saved_experience_memory_id: string | null; created_at: number; updated_at: number; ended_at: number | null;
}

export function filmIsShared(row: Pick<FilmProjectRow, 'visibility' | 'deleted_at' | 'status'>): boolean {
  return row.visibility === 'shared' && !row.deleted_at && row.status !== 'archived';
}

export function canViewFilm(row: Pick<FilmProjectRow, 'owner_id' | 'visibility' | 'status' | 'deleted_at'>, userId: string): boolean {
  const owner = row.owner_id === userId;
  if (row.deleted_at) return owner;
  if (row.status === 'archived') return owner;
  return owner || row.visibility === 'shared';
}

export function canEditFilm(row: Pick<FilmProjectRow, 'owner_id' | 'visibility' | 'status' | 'deleted_at'>, userId: string): boolean {
  if (row.deleted_at || row.status === 'archived') return false;
  return row.owner_id === userId || row.visibility === 'shared';
}

export async function filmRowForUser(env: Env, id: string, coupleId: string, userId: string): Promise<FilmProjectRow> {
  const row = await first<FilmProjectRow>(env, 'SELECT * FROM film_projects WHERE id=? AND couple_id=?', id, coupleId);
  if (!row || !canViewFilm(row, userId)) throw notFound();
  return row;
}

export function filmTimelineFromRow(row: FilmProjectRow): FilmTimeline {
  const raw = parseJson<Record<string, unknown>>(row.timeline_json, {});
  const normalized = normalizeFilmTimeline({ ...raw, id: row.id, title: row.title, templateKey: row.template_key, aspectRatio: row.aspect_ratio, resolution: row.resolution, fps: row.fps }, { id: row.id, title: row.title }).timeline;
  return { ...normalized, id: row.id, title: row.title, templateKey: row.template_key };
}

export function filmRenderJobDto(row: FilmRenderJobRow): FilmRenderJobDto {
  return {
    id: row.id, coupleId: row.couple_id, filmId: row.film_id, requestedBy: row.requested_by, format: row.format, resolution: row.resolution, fps: row.fps,
    deviceTier: row.device_tier, status: row.status, progress: row.progress, stage: row.stage, request: parseJson<FilmExportRequest>(row.request, { format: row.format, resolution: row.resolution } as FilmExportRequest),
    plan: parseJson<FilmExportPlan>(row.plan, {} as FilmExportPlan), resultMediaId: row.result_media_id, resultBytes: row.result_bytes, error: row.error,
    attempts: row.attempts, startedAt: row.started_at, completedAt: row.completed_at, cancelledAt: row.cancelled_at, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

export function filmProjectSummaryDto(row: FilmProjectRow, userId: string, latestJob: FilmRenderJobRow | null = null): FilmProjectSummaryDto {
  const mine = row.owner_id === userId;
  return {
    id: row.id, title: row.title, description: row.description, templateKey: row.template_key, templateVersion: row.template_version, category: row.category,
    aspectRatio: row.aspect_ratio, resolution: row.resolution, fps: row.fps, durationMs: row.duration_ms, sceneCount: row.scene_count, status: row.status,
    visibility: row.visibility, ownerId: row.owner_id, creativeProjectId: row.creative_project_id, version: row.version, createdAt: row.created_at,
    updatedAt: row.updated_at, deletedAt: row.deleted_at, mine, canEdit: canEditFilm(row, userId), canDelete: row.owner_id === userId,
    latestRenderJob: latestJob ? filmRenderJobDto(latestJob) : null,
  };
}

export async function filmProjectDetailDto(env: Env, row: FilmProjectRow, userId: string, includeJobs = false): Promise<FilmProjectDetailDto> {
  const latestJob = await first<FilmRenderJobRow>(env, 'SELECT * FROM film_render_jobs WHERE film_id=? ORDER BY created_at DESC LIMIT 1', row.id);
  const timeline = filmTimelineFromRow(row);
  const jobs = includeJobs ? await all<FilmRenderJobRow>(env, 'SELECT * FROM film_render_jobs WHERE film_id=? ORDER BY created_at DESC LIMIT 20', row.id) : [];
  return {
    ...filmProjectSummaryDto(row, userId, latestJob),
    timeline, theme: timeline.theme, rules: timeline.rules, audioSettings: timeline.audioSettings, metadata: timeline.metadata,
    sourceMemoryIds: parseJson<string[]>(row.source_memory_ids, []),
    ...(includeJobs ? { renderJobs: jobs.map(filmRenderJobDto) } : {}),
  };
}

export function resolveFilmTemplateKey(key: string): { key: string; title: string; description: string; aspect: FilmProjectSummaryDto['aspectRatio']; version: number } | null {
  const direct = FILM_TEMPLATES.find((t) => t.key === key);
  if (direct) return { key: direct.key, title: direct.title, description: direct.description, aspect: direct.aspect, version: 1 };
  return null;
}

export function initialFilmTimeline(input: { id: string; title: string; templateKey: string; aspectRatio?: FilmProjectSummaryDto['aspectRatio']; resolution?: FilmProjectSummaryDto['resolution']; fps?: number; description?: string | null }): FilmTimeline {
  const template = filmTemplate(input.templateKey);
  const { timeline } = normalizeFilmTimeline({
    id: input.id, title: input.title, templateKey: template.key, aspectRatio: input.aspectRatio ?? template.aspect, resolution: input.resolution ?? '1080p', fps: input.fps ?? 30,
    scenes: [], audioTracks: [], rules: defaultCompositionRules(),
    theme: { background: template.background, accent: template.accent, textColor: template.textColor, fontPreset: template.fontPreset },
    metadata: { createdAt: Date.now(), updatedAt: Date.now(), description: input.description ?? null, chapters: [], notices: [], omittedItemIds: [], variation: 0 },
  }, { id: input.id, title: input.title });
  return { ...timeline, id: input.id, title: input.title, templateKey: template.key };
}

export async function createFilmProjectRow(env: Env, coupleId: string, userId: string, input: {
  title: string; description?: string | null; templateKey: string; aspectRatio?: FilmProjectSummaryDto['aspectRatio']; resolution?: FilmProjectSummaryDto['resolution'];
  fps?: number; visibility: 'private' | 'shared'; creativeProjectId?: string | null; clientId?: string; timeline?: unknown;
}): Promise<FilmProjectDetailDto> {
  if (input.creativeProjectId) {
    const cp = await first<{ id: string }>(env, 'SELECT id FROM creative_projects WHERE id=? AND couple_id=? AND (owner_id=? OR visibility=\'shared\') AND deleted_at IS NULL', input.creativeProjectId, coupleId, userId);
    if (!cp) throw new ApiError(400, 'invalid_project', 'That creative project is not available to you');
  }
  if (input.clientId) {
    const existing = await first<FilmProjectRow>(env, 'SELECT * FROM film_projects WHERE owner_id=? AND client_id=?', userId, input.clientId);
    if (existing) return filmProjectDetailDto(env, existing, userId);
  }
  let templateKey = input.templateKey;
  let templateTitle: string | null = null; let templateDescription: string | null = null; let templateAspect = input.aspectRatio;
  let templateVersion = 1;
  const direct = resolveFilmTemplateKey(templateKey);
  if (direct) { templateTitle = direct.title; templateDescription = direct.description; templateAspect = templateAspect ?? direct.aspect; }
  else {
    // Allow film templates managed in the seeded creative catalog (engine.filmKey points at a pure film template).
    const row = await first<{ version: number; publication_status: string; title: string; description: string; engine: string }>(env, 'SELECT version,publication_status,title,description,engine FROM creative_templates WHERE key=?', templateKey);
    const engine = row ? parseJson<Record<string, unknown>>(row.engine, {}) : {};
    const filmKey = typeof engine.filmKey === 'string' ? engine.filmKey : null;
    if (!row || row.publication_status !== 'published' || !filmKey) throw new ApiError(400, 'invalid_template', 'Choose an available film template');
    const resolved = resolveFilmTemplateKey(filmKey);
    if (!resolved) throw new ApiError(400, 'invalid_template', 'That film template is unavailable');
    templateKey = resolved.key; templateTitle = row.title; templateDescription = row.description; templateVersion = row.version; templateAspect = templateAspect ?? resolved.aspect;
  }
  void templateTitle; void templateDescription;
  const id = uid(); const now = Date.now();
  const timeline = input.timeline !== undefined ? normalizeFilmTimeline(input.timeline, { id, title: input.title }).timeline : initialFilmTimeline({ id, title: input.title, templateKey, aspectRatio: templateAspect, resolution: input.resolution, fps: input.fps, description: input.description });
  timeline.id = id; timeline.title = input.title; timeline.templateKey = templateKey;
  const audioIssues = validateFilmAudio(timeline.audioTracks);
  if (audioIssues.length) throw new ApiError(400, 'validation_failed', audioIssues.join('; '));
  const category = filmTemplate(templateKey).category;
  await run(env, `INSERT INTO film_projects (id,couple_id,owner_id,creative_project_id,title,description,template_key,template_version,category,aspect_ratio,resolution,fps,timebase_ms,duration_ms,scene_count,status,visibility,theme,rules,audio_settings,metadata,timeline_json,source_memory_ids,version,client_id,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'draft',?,?,?,?,?,?,?,1,?,?,?)`,
    id, coupleId, userId, input.creativeProjectId ?? null, input.title, input.description ?? null, templateKey, templateVersion, category,
    timeline.aspectRatio, timeline.resolution, timeline.fps, timeline.timebaseMs, timeline.durationMs, timeline.scenes.length, input.visibility,
    JSON.stringify(timeline.theme), JSON.stringify(timeline.rules), JSON.stringify(timeline.audioSettings), JSON.stringify(timeline.metadata),
    JSON.stringify(timeline), '[]', input.clientId ?? null, now, now);
  const insertedFilm = (await first<FilmProjectRow>(env, 'SELECT * FROM film_projects WHERE id=?', id))!;
  await syncFilmReferences(env, insertedFilm, userId, timeline);
  await syncFilmTimelineRows(env, id, coupleId, timeline);
  await track(env, 'creative_film_project_created', userId, coupleId);
  await publish(env, coupleId, 'creative.film.updated', userId, { filmId: id, status: 'draft', version: 1 });
  const row = (await first<FilmProjectRow>(env, 'SELECT * FROM film_projects WHERE id=?', id))!;
  return filmProjectDetailDto(env, row, userId);
}

async function syncFilmTimelineRows(env: Env, filmId: string, coupleId: string, timeline: FilmTimeline): Promise<void> {
  const now = Date.now();
  await run(env, 'DELETE FROM film_timeline_items WHERE film_id=?', filmId);
  await run(env, 'DELETE FROM film_tracks WHERE film_id=?', filmId);
  await run(env, 'DELETE FROM film_scenes WHERE film_id=?', filmId);
  for (let i = 0; i < timeline.scenes.length; i++) {
    const scene = timeline.scenes[i]!;
    await run(env, `INSERT INTO film_scenes (id,film_id,couple_id,position,type,title,start_ms,end_ms,duration_ms,chapter,scene_json,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, scene.id, filmId, coupleId, i, scene.type, scene.title, scene.startMs, scene.endMs, scene.durationMs,
      scene.chapter ?? null, JSON.stringify(scene), now, now);
  }
  const trackIds = new Map<string, string>();
  for (let i = 0; i < timeline.tracks.length; i++) {
    const track = timeline.tracks[i]!;
    const id = uid();
    trackIds.set(track.id, id);
    await run(env, `INSERT INTO film_tracks (id,film_id,couple_id,track_key,kind,name,locked,muted,volume,position) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      id, filmId, coupleId, track.id, track.kind, track.name, track.locked ? 1 : 0, track.muted ? 1 : 0, track.volume, i);
  }
  const itemIds = new Set<string>();
  for (const track of timeline.tracks) {
    const trackId = trackIds.get(track.id)!;
    for (const item of track.items) {
      let itemId = item.id.slice(0, 120);
      if (itemIds.has(itemId)) itemId = `${itemId}_${itemIds.size}`;
      itemIds.add(itemId);
      await run(env, `INSERT INTO film_timeline_items (id,film_id,track_id,couple_id,scene_id,kind,media_id,memory_id,start_ms,end_ms,duration_ms,trim_start_ms,trim_end_ms,transform,crop,opacity,animation,transition,volume,muted,label)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        itemId, filmId, trackId, coupleId, item.sceneId ?? null, item.kind, item.mediaId ?? null, item.memoryId ?? null,
        item.startMs, item.endMs, item.durationMs, item.trimStartMs, item.trimEndMs ?? null, JSON.stringify(item.transform), item.crop ? JSON.stringify(item.crop) : null,
        item.opacity, item.animation ?? null, item.transition ?? null, item.volume ?? null, item.muted ? 1 : 0, item.label ?? null);
    }
  }
}

function timelineMediaIds(timeline: FilmTimeline): Set<string> {
  const ids = new Set<string>();
  for (const scene of timeline.scenes) for (const media of scene.media) if (media.mediaId) ids.add(media.mediaId);
  for (const audio of timeline.audioTracks) if (audio.mediaId) ids.add(audio.mediaId);
  return ids;
}

async function syncFilmReferences(env: Env, film: FilmProjectRow, userId: string, timeline: FilmTimeline): Promise<void> {
  const mediaIds = timelineMediaIds(timeline);
  for (const mediaId of mediaIds) await assertAttachableMedia(env, mediaId, film.couple_id, userId);
  for (const scene of timeline.scenes) for (const media of scene.media) {
    if (media.memoryId) {
      const memory = await memoryRowForUser(env, media.memoryId, film.couple_id, userId);
      if (!memory) throw new ApiError(400, 'invalid_memory', 'A selected memory is not available to you');
    }
  }
  for (const audio of timeline.audioTracks) if (audio.memoryId) {
    const memory = await memoryRowForUser(env, audio.memoryId, film.couple_id, userId);
    if (!memory) throw new ApiError(400, 'invalid_memory', 'A selected memory is not available to you');
  }
  const existing = await all<{ media_id: string }>(env, "SELECT media_id FROM media_references WHERE ref_type='film_project' AND ref_id=?", film.id);
  for (const old of existing) if (!mediaIds.has(old.media_id)) {
    await run(env, "DELETE FROM media_references WHERE media_id=? AND ref_type='film_project' AND ref_id=?", old.media_id, film.id);
    await recomputeMediaAccess(env, old.media_id);
  }
  for (const mediaId of mediaIds) {
    await run(env, "INSERT OR IGNORE INTO media_references (id,media_id,couple_id,ref_type,ref_id,owner_id,created_at) VALUES (?,?,?,?,?,?,?)",
      uid(), mediaId, film.couple_id, 'film_project', film.id, userId, Date.now());
    await recomputeMediaAccess(env, mediaId);
  }
}

export async function saveFilmTimeline(env: Env, film: FilmProjectRow, userId: string, rawTimeline: unknown, baseVersion: number, note?: string): Promise<FilmProjectDetailDto> {
  if (!canEditFilm(film, userId)) throw new ApiError(403, 'forbidden', 'You cannot edit this film');
  if (baseVersion !== film.version) throw new ApiError(409, 'version_conflict', 'This film changed on another device. Reload or merge before saving.');
  const normalized = normalizeFilmTimeline(rawTimeline, { id: film.id, title: film.title });
  const timeline = normalized.timeline;
  timeline.id = film.id; timeline.title = film.title; timeline.templateKey = film.template_key;
  const audioIssues = validateFilmAudio(timeline.audioTracks);
  if (audioIssues.length) throw new ApiError(400, 'validation_failed', audioIssues.join('; '));
  if (timeline.aspectRatio !== film.aspect_ratio) timeline.aspectRatio = film.aspect_ratio;
  if (timeline.resolution !== film.resolution) timeline.resolution = film.resolution;
  if (timeline.fps !== film.fps) timeline.fps = film.fps;
  await syncFilmReferences(env, film, userId, timeline);
  const now = Date.now();
  const version = film.version + 1;
  const sourceMemoryIds = [...new Set(timeline.scenes.flatMap((s) => s.media.map((m) => m.memoryId).filter((x): x is string => Boolean(x))))];
  await run(env, `UPDATE film_projects SET duration_ms=?, scene_count=?, theme=?, rules=?, audio_settings=?, metadata=?, timeline_json=?, source_memory_ids=?, version=?, updated_at=?, status=CASE WHEN status='exported' THEN 'ready' ELSE status END WHERE id=?`,
    timeline.durationMs, timeline.scenes.length, JSON.stringify(timeline.theme), JSON.stringify(timeline.rules), JSON.stringify(timeline.audioSettings),
    JSON.stringify({ ...timeline.metadata, notices: [...new Set([...timeline.metadata.notices, ...normalized.issues])] }), JSON.stringify(timeline), JSON.stringify(sourceMemoryIds), version, now, film.id);
  await syncFilmTimelineRows(env, film.id, film.couple_id, timeline);
  const saved = (await first<FilmProjectRow>(env, 'SELECT * FROM film_projects WHERE id=?', film.id))!;
  await track(env, 'creative_film_timeline_saved', userId, film.couple_id);
  await publish(env, film.couple_id, 'creative.film.updated', userId, { filmId: film.id, version, status: saved.status });
  void note;
  return filmProjectDetailDto(env, saved, userId);
}

export async function patchFilmScene(env: Env, film: FilmProjectRow, sceneId: string, userId: string, baseVersion: number, patch: Record<string, unknown>): Promise<FilmProjectDetailDto> {
  if (!canEditFilm(film, userId)) throw new ApiError(403, 'forbidden', 'You cannot edit this film');
  const timeline = filmTimelineFromRow(film);
  if (!timeline.scenes.some((s) => s.id === sceneId)) throw notFound();
  const updated = updateScene(timeline, sceneId, patch as Parameters<typeof updateScene>[2]);
  return saveFilmTimeline(env, film, userId, updated, baseVersion, 'Scene updated');
}

export async function reorderFilmScenesForUser(env: Env, film: FilmProjectRow, sceneIds: string[], userId: string, baseVersion: number): Promise<FilmProjectDetailDto> {
  if (!canEditFilm(film, userId)) throw new ApiError(403, 'forbidden', 'You cannot edit this film');
  const timeline = filmTimelineFromRow(film);
  const valid = sceneIds.filter((id) => timeline.scenes.some((s) => s.id === id));
  if (valid.length !== timeline.scenes.length) throw new ApiError(400, 'validation_failed', 'Include every scene exactly once when reordering');
  const updated = reorderScenes(timeline, valid);
  return saveFilmTimeline(env, film, userId, updated, baseVersion, 'Scenes reordered');
}

export async function updateFilmProject(env: Env, film: FilmProjectRow, userId: string, input: {
  title?: string; description?: string | null; visibility?: 'private' | 'shared'; status?: 'draft' | 'ready' | 'archived'; aspectRatio?: FilmProjectRow['aspect_ratio'];
  resolution?: FilmProjectRow['resolution']; fps?: number; baseVersion?: number;
}): Promise<FilmProjectDetailDto> {
  if (!canEditFilm(film, userId)) throw new ApiError(403, 'forbidden', 'You cannot edit this film');
  if ((input.visibility !== undefined || input.status !== undefined) && film.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the owner can change sharing or archive state');
  if (input.baseVersion !== undefined && input.baseVersion !== film.version) throw new ApiError(409, 'version_conflict', 'This film changed on another device.');
  const timeline = filmTimelineFromRow(film);
  if (input.title !== undefined) { film.title = input.title; timeline.title = input.title; }
  if (input.description !== undefined) { film.description = input.description; timeline.metadata.description = input.description; }
  if (input.aspectRatio) timeline.aspectRatio = input.aspectRatio;
  if (input.resolution) timeline.resolution = input.resolution;
  if (input.fps) timeline.fps = input.fps;
  const visibility = input.visibility ?? film.visibility;
  const status = input.status ?? film.status;
  const now = Date.now();
  const version = film.version + 1;
  await run(env, `UPDATE film_projects SET title=?, description=?, visibility=?, status=?, aspect_ratio=?, resolution=?, fps=?, timeline_json=?, version=?, updated_at=? WHERE id=?`,
    timeline.title, input.description !== undefined ? input.description : film.description, visibility, status, timeline.aspectRatio, timeline.resolution, timeline.fps,
    JSON.stringify(timeline), version, now, film.id);
  if (input.visibility !== undefined || input.status !== undefined || input.aspectRatio || input.resolution) {
    const updated = (await first<FilmProjectRow>(env, 'SELECT * FROM film_projects WHERE id=?', film.id))!;
    const refs = await all<{ media_id: string }>(env, "SELECT media_id FROM media_references WHERE ref_type='film_project' AND ref_id=?", film.id);
    for (const ref of refs) await recomputeMediaAccess(env, ref.media_id);
    if (input.aspectRatio || input.resolution || input.fps) await syncFilmTimelineRows(env, film.id, film.couple_id, timeline);
    await publish(env, film.couple_id, 'creative.film.updated', userId, { filmId: film.id, version, status: updated.status });
    return filmProjectDetailDto(env, updated, userId);
  }
  await syncFilmTimelineRows(env, film.id, film.couple_id, timeline);
  const updated = (await first<FilmProjectRow>(env, 'SELECT * FROM film_projects WHERE id=?', film.id))!;
  await publish(env, film.couple_id, 'creative.film.updated', userId, { filmId: film.id, version, status: updated.status });
  return filmProjectDetailDto(env, updated, userId);
}

export async function deleteFilmProject(env: Env, film: FilmProjectRow, userId: string): Promise<void> {
  if (film.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Only the owner can delete this film');
  const now = Date.now();
  await run(env, "UPDATE film_projects SET deleted_at=?, status='archived', visibility='private', updated_at=?, version=version+1 WHERE id=?", now, now, film.id);
  const refs = await all<{ media_id: string }>(env, "SELECT media_id FROM media_references WHERE ref_type='film_project' AND ref_id=?", film.id);
  for (const ref of refs) await recomputeMediaAccess(env, ref.media_id);
  await publish(env, film.couple_id, 'creative.film.updated', userId, { filmId: film.id, status: 'archived' });
}

/* ------------------------------------------------------------------------------------------------------------
 * Film render jobs
 * ---------------------------------------------------------------------------------------------------------- */

export async function createFilmExportJob(env: Env, film: FilmProjectRow, userId: string, input: {
  format: 'mp4' | 'json'; resolution: '720p' | '1080p' | '4k'; fps?: number; includeAudio: boolean; deviceTier: 'low' | 'mid' | 'high';
  platform: 'ios' | 'android' | 'web'; nativeModuleAvailable: boolean; freeStorageBytes?: number; filename?: string;
}): Promise<FilmRenderJobDto> {
  if (!canViewFilm(film, userId)) throw notFound();
  const timeline = filmTimelineFromRow(film);
  if (timeline.scenes.length === 0) throw new ApiError(400, 'empty_film', 'Add at least one scene before exporting');
  const request: FilmExportRequest = { format: input.format, resolution: input.resolution, fps: input.fps ?? timeline.fps, includeAudio: input.includeAudio, filename: input.filename };
  const plan = planFilmExport(timeline, request, {
    platform: input.platform, tier: input.deviceTier, nativeModuleAvailable: input.nativeModuleAvailable,
    ...(input.freeStorageBytes !== undefined ? { freeStorageBytes: input.freeStorageBytes } : {}),
  });
  if (!plan.supported) throw new ApiError(400, 'export_unsupported', `${plan.notice} (${plan.reason ?? 'unsupported'})`);
  const id = uid(); const now = Date.now();
  const job = createFilmRenderJob(id, film.id, request, input.deviceTier, now);
  const row: FilmRenderJobRow = {
    id, couple_id: film.couple_id, film_id: film.id, requested_by: userId, format: input.format, resolution: input.resolution, fps: request.fps ?? timeline.fps,
    device_tier: input.deviceTier, status: 'queued', progress: 0, stage: null, request: JSON.stringify(request), plan: JSON.stringify(plan),
    result_media_id: null, result_bytes: null, error: null, attempts: 0, started_at: null, completed_at: null, cancelled_at: null, created_at: now, updated_at: now,
  };
  await run(env, `INSERT INTO film_render_jobs (id,couple_id,film_id,requested_by,format,resolution,fps,device_tier,status,progress,stage,request,plan,result_media_id,result_bytes,error,attempts,started_at,completed_at,cancelled_at,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    row.id, row.couple_id, row.film_id, row.requested_by, row.format, row.resolution, row.fps, row.device_tier, row.status, row.progress, row.stage, row.request, row.plan,
    null, null, null, 0, null, null, null, now, now);
  await track(env, 'creative_export_started', userId, film.couple_id);
  await publish(env, film.couple_id, 'creative.export.updated', userId, { filmId: film.id, jobId: id, status: 'queued' });
  // JSON timeline manifests are generated server-side immediately (metadata artifact, not a playable video).
  if (input.format === 'json') {
    const bytes = new TextEncoder().encode(JSON.stringify({
      kind: 'film_export_manifest', filmId: film.id, title: film.title, templateKey: film.template_key, aspectRatio: timeline.aspectRatio, resolution: timeline.resolution,
      durationMs: timeline.durationMs, fps: timeline.fps, timeline, audioPlan: plan.audioPlan, requiresDeviceRender: false, notice: 'This JSON file is a timeline manifest, not a playable video.',
    }, null, 2));
    const stored = await storeCreativeExport(env, {
      coupleId: film.couple_id, userId, jobId: id, bytes, mime: 'application/json', extension: 'json',
      filename: `${film.title.replace(/[^a-z0-9_-]/gi, '_').slice(0, 60) || 'memory-film'}.json`,
      visibility: filmIsShared(film) ? 'couple' : 'private', kind: 'film_manifest',
    });
    const exportId = uid(); const done = Date.now();
    await run(env, `UPDATE film_render_jobs SET status='completed', progress=100, stage='completed', result_media_id=?, result_bytes=?, completed_at=?, updated_at=? WHERE id=?`,
      stored.mediaId, bytes.byteLength, done, done, id);
    await run(env, `INSERT INTO creative_exports (id,job_id,film_job_id,couple_id,project_id,owner_id,title,format,mime,bytes,page_count,checksum,media_id,source_fingerprint,created_at)
      VALUES (?,NULL,?,?,?,?,?,?,?,?,1,?,?,?,?)`, exportId, id, film.couple_id, film.creative_project_id, userId, film.title, 'json', 'application/json', bytes.byteLength, stored.checksum, stored.mediaId, null, done);
    const completed = (await first<FilmRenderJobRow>(env, 'SELECT * FROM film_render_jobs WHERE id=?', id))!;
    await publish(env, film.couple_id, 'creative.export.updated', userId, { filmId: film.id, jobId: id, status: 'completed' });
    return filmRenderJobDto(completed);
  }
  void job;
  const created = (await first<FilmRenderJobRow>(env, 'SELECT * FROM film_render_jobs WHERE id=?', id))!;
  return filmRenderJobDto(created);
}

export async function updateFilmRenderJob(env: Env, film: FilmProjectRow, jobId: string, userId: string, input: {
  action: 'start' | 'progress' | 'phase' | 'cancel' | 'fail' | 'retry' | 'recover' | 'complete'; progress?: number; phase?: 'preparing' | 'rendering' | 'encoding' | 'uploading' | 'recovering';
  error?: string; mediaId?: string; bytes?: number;
}): Promise<FilmRenderJobDto> {
  const job = await first<FilmRenderJobRow>(env, 'SELECT * FROM film_render_jobs WHERE id=? AND film_id=?', jobId, film.id);
  if (!job || job.requested_by !== userId) throw notFound();
  const now = Date.now();
  if (input.action === 'complete' && job.status === 'completed') return filmRenderJobDto(job);
  // Build the pure state machine input from the persisted row.
  const request = parseJson<FilmExportRequest>(job.request, { format: job.format, resolution: job.resolution } as FilmExportRequest);
  const base = createFilmRenderJob(job.id, film.id, request, job.device_tier, job.created_at);
  const state: FilmRenderJob = {
    ...base, status: job.status, progress: job.progress, attempts: job.attempts, error: job.error, startedAt: job.started_at, completedAt: job.completed_at,
    cancelledAt: job.cancelled_at, resultMediaId: job.result_media_id, resultBytes: job.result_bytes, canRetry: job.status === 'failed' || job.status === 'cancelled',
  };
  let mediaId: string | null = null; let bytes: number | null = null;
  if (input.action === 'complete' && job.format === 'mp4') {
    if (!input.mediaId) throw new ApiError(400, 'validation_failed', 'Upload the rendered MP4 before completing this job');
    const asset = await assertAttachableMedia(env, input.mediaId, film.couple_id, userId);
    if (asset.kind !== 'video' || asset.mime !== 'video/mp4') throw new ApiError(400, 'invalid_media', 'Completed film exports must be an MP4 video you uploaded');
    if (asset.owner_id !== userId) throw new ApiError(403, 'forbidden', 'You can only attach your own uploaded export');
    mediaId = asset.id; bytes = asset.bytes;
  }
  const event = input.action === 'start' ? { type: 'start' as const }
    : input.action === 'progress' ? { type: 'progress' as const, progress: input.progress ?? job.progress }
    : input.action === 'phase' ? { type: 'phase' as const, status: input.phase ?? 'rendering' }
    : input.action === 'cancel' ? { type: 'cancel' as const }
    : input.action === 'fail' ? { type: 'fail' as const, error: input.error ?? 'Export failed on device' }
    : input.action === 'retry' ? { type: 'retry' as const }
    : input.action === 'recover' ? { type: 'recover' as const }
    : { type: 'complete' as const, mediaId, bytes };
  const next = transitionFilmRenderJob(state, event, now);
  if (input.action === 'retry' && next.status !== 'queued') throw new ApiError(409, 'invalid_transition', 'This render job cannot be retried');
  await run(env, `UPDATE film_render_jobs SET status=?, progress=?, stage=?, error=?, attempts=?, started_at=?, completed_at=?, cancelled_at=?, result_media_id=?, result_bytes=?, updated_at=? WHERE id=?`,
    next.status, Math.round(next.progress * 10) / 10, input.action === 'phase' ? (input.phase ?? next.status) : next.status, next.error, next.attempts,
    next.startedAt, next.completedAt, next.cancelledAt, next.resultMediaId ?? job.result_media_id, next.resultBytes ?? job.result_bytes, now, job.id);
  if (input.action === 'complete' && job.format === 'mp4' && mediaId) {
    const asset = await assertAttachableMedia(env, mediaId, film.couple_id, userId);
    const plan = parseJson<FilmExportPlan>(job.plan, {} as FilmExportPlan);
    const exportId = uid();
    await run(env, `INSERT INTO creative_exports (id,job_id,film_job_id,couple_id,project_id,owner_id,title,format,mime,bytes,page_count,width,height,checksum,media_id,source_fingerprint,created_at)
      VALUES (?,NULL,?,?,?,?,?,?,?,?,1,?,?,?,?,?,?)`, exportId, job.id, film.couple_id, film.creative_project_id, userId, film.title, 'mp4', 'video/mp4', asset.bytes,
      plan.config?.width ?? null, plan.config?.height ?? null, asset.checksum, mediaId, null, now);
    await run(env, "UPDATE film_projects SET status='exported', updated_at=?, version=version+1 WHERE id=? AND status<>'archived'", now, film.id);
    await track(env, 'creative_export_succeeded', userId, film.couple_id);
  } else if (input.action === 'fail') await track(env, 'creative_export_failed', userId, film.couple_id);
  await publish(env, film.couple_id, 'creative.export.updated', userId, { filmId: film.id, jobId: job.id, status: next.status });
  const saved = (await first<FilmRenderJobRow>(env, 'SELECT * FROM film_render_jobs WHERE id=?', job.id))!;
  return filmRenderJobDto(saved);
}

/* ------------------------------------------------------------------------------------------------------------
 * Virtual Cinema viewing sessions
 * ---------------------------------------------------------------------------------------------------------- */

export function filmViewingSessionDto(row: FilmViewingSessionRow & { film_title?: string; film_duration_ms?: number }, participants: string[]): FilmViewingSessionDto {
  return {
    id: row.id, coupleId: row.couple_id, filmId: row.film_id, filmTitle: row.film_title ?? '', filmDurationMs: row.film_duration_ms ?? 0,
    hostUserId: row.host_user_id, status: row.status, positionMs: row.position_ms, playing: Boolean(row.playing), playbackRate: row.playback_rate,
    hostHeartbeatAt: row.host_heartbeat_at, participantIds: participants, reactions: parseJson(row.reactions, []), savedExperienceMemoryId: row.saved_experience_memory_id,
    createdAt: row.created_at, updatedAt: row.updated_at, endedAt: row.ended_at, serverTime: Date.now(),
  };
}

export async function cinemaSessionDtoFor(env: Env, row: FilmViewingSessionRow, userId: string): Promise<FilmViewingSessionDto> {
  const film = await first<{ id: string; title: string; duration_ms: number; owner_id: string; visibility: 'private' | 'shared'; status: FilmProjectRow['status']; deleted_at: number | null }>(env,
    'SELECT id,title,duration_ms,owner_id,visibility,status,deleted_at FROM film_projects WHERE id=? AND couple_id=?', row.film_id, row.couple_id);
  if (!film || !canViewFilm({ owner_id: film.owner_id, visibility: film.visibility, status: film.status, deleted_at: film.deleted_at }, userId)) throw notFound();
  const members = await all<{ user_id: string }>(env, "SELECT user_id FROM couple_members WHERE couple_id=? AND status='active'", row.couple_id);
  return filmViewingSessionDto({ ...row, film_title: film.title, film_duration_ms: film.duration_ms }, members.map((m) => m.user_id));
}

export async function createCinemaSession(env: Env, film: FilmProjectRow, userId: string): Promise<FilmViewingSessionDto> {
  if (!canViewFilm(film, userId)) throw notFound();
  const id = uid(); const now = Date.now();
  await run(env, `INSERT INTO film_viewing_sessions (id,couple_id,film_id,host_user_id,status,position_ms,playing,playback_rate,host_heartbeat_at,reactions,saved_experience_memory_id,created_at,updated_at)
    VALUES (?,?,?,?,'waiting',0,0,1,?,'[]',NULL,?,?)`, id, film.couple_id, film.id, userId, now, now, now);
  const row = (await first<FilmViewingSessionRow>(env, 'SELECT * FROM film_viewing_sessions WHERE id=?', id))!;
  await publish(env, film.couple_id, 'creative.cinema.updated', userId, { sessionId: id, filmId: film.id, status: 'waiting', positionMs: 0, playing: false });
  return cinemaSessionDtoFor(env, row, userId);
}

export async function cinemaSessionRowFor(env: Env, id: string, coupleId: string, userId: string): Promise<FilmViewingSessionRow> {
  const row = await first<FilmViewingSessionRow>(env, 'SELECT * FROM film_viewing_sessions WHERE id=? AND couple_id=?', id, coupleId);
  if (!row) throw notFound();
  // Ensure the underlying film is still visible to this spouse (privacy changes hide sessions too).
  const film = await first<{ owner_id: string; visibility: 'private' | 'shared'; status: FilmProjectRow['status']; deleted_at: number | null }>(env, 'SELECT owner_id,visibility,status,deleted_at FROM film_projects WHERE id=? AND couple_id=?', row.film_id, coupleId);
  if (!film || !canViewFilm({ owner_id: film.owner_id, visibility: film.visibility, status: film.status, deleted_at: film.deleted_at }, userId)) throw notFound();
  return row;
}

export async function updateCinemaSession(env: Env, row: FilmViewingSessionRow, userId: string, input: {
  action: 'join' | 'ready' | 'play' | 'pause' | 'seek' | 'heartbeat' | 'disconnect' | 'reconnect' | 'end'; positionMs?: number; playing?: boolean; playbackRate?: number;
}): Promise<FilmViewingSessionDto> {
  const now = Date.now();
  const state = {
    id: row.id, filmId: row.film_id, hostUserId: row.host_user_id, status: row.status, positionMs: row.position_ms, playing: Boolean(row.playing),
    playbackRate: row.playback_rate, updatedAt: row.updated_at, serverTime: now, hostHeartbeatAt: row.host_heartbeat_at,
    participantIds: [] as string[], reactions: parseJson(row.reactions, []) as FilmViewingSessionDto['reactions'], savedExperienceMemoryId: row.saved_experience_memory_id,
  };
  let next = state;
  switch (input.action) {
    case 'join': next = transitionCinemaSession(state, { type: 'join', userId, now }); break;
    case 'ready': next = transitionCinemaSession(state, { type: 'ready', userId, now }); break;
    case 'play': next = transitionCinemaSession(state, { type: 'play', userId, positionMs: input.positionMs ?? row.position_ms, now }); break;
    case 'pause': next = transitionCinemaSession(state, { type: 'pause', userId, positionMs: input.positionMs ?? row.position_ms, now }); break;
    case 'seek':
      if (input.positionMs === undefined) throw new ApiError(400, 'validation_failed', 'positionMs is required to seek');
      next = transitionCinemaSession(state, { type: 'seek', userId, positionMs: input.positionMs, now }); break;
    case 'heartbeat': next = transitionCinemaSession(state, { type: 'heartbeat', userId, positionMs: input.positionMs ?? row.position_ms, playing: input.playing ?? Boolean(row.playing), now }); break;
    case 'disconnect': next = transitionCinemaSession(state, { type: 'disconnect', now }); break;
    case 'reconnect': next = transitionCinemaSession(state, { type: 'reconnect', now }); break;
    case 'end': next = transitionCinemaSession(state, { type: 'end', userId, now }); break;
  }
  const endedAt = next.status === 'ended' ? (row.ended_at ?? now) : row.ended_at;
  const playbackRate = input.playbackRate !== undefined ? Math.min(4, Math.max(0.25, input.playbackRate)) : next.playbackRate;
  await run(env, `UPDATE film_viewing_sessions SET status=?, position_ms=?, playing=?, playback_rate=?, host_heartbeat_at=?, updated_at=?, ended_at=? WHERE id=?`,
    next.status, Math.max(0, Math.round(next.positionMs)), next.playing ? 1 : 0, playbackRate, next.hostHeartbeatAt, now, endedAt, row.id);
  await publish(env, row.couple_id, 'creative.cinema.updated', userId, { sessionId: row.id, filmId: row.film_id, status: next.status, positionMs: Math.max(0, Math.round(next.positionMs)), playing: next.playing });
  const saved = (await first<FilmViewingSessionRow>(env, 'SELECT * FROM film_viewing_sessions WHERE id=?', row.id))!;
  return cinemaSessionDtoFor(env, saved, userId);
}

export async function reactToCinemaSession(env: Env, row: FilmViewingSessionRow, userId: string, kind: FilmViewingSessionDto['reactions'][number]['kind'], atMs: number): Promise<FilmViewingSessionDto> {
  const now = Date.now();
  const state = {
    id: row.id, filmId: row.film_id, hostUserId: row.host_user_id, status: row.status, positionMs: row.position_ms, playing: Boolean(row.playing),
    playbackRate: row.playback_rate, updatedAt: row.updated_at, serverTime: now, hostHeartbeatAt: row.host_heartbeat_at, participantIds: [],
    reactions: parseJson<FilmViewingSessionDto['reactions']>(row.reactions, []), savedExperienceMemoryId: row.saved_experience_memory_id,
  };
  const next = transitionCinemaSession(state, { type: 'react', userId, kind, atMs, now });
  await run(env, 'UPDATE film_viewing_sessions SET reactions=?, updated_at=? WHERE id=?', JSON.stringify(next.reactions), now, row.id);
  const saved = (await first<FilmViewingSessionRow>(env, 'SELECT * FROM film_viewing_sessions WHERE id=?', row.id))!;
  await publish(env, row.couple_id, 'creative.cinema.updated', userId, { sessionId: row.id, filmId: row.film_id, status: row.status, reactionCount: next.reactions.length });
  return cinemaSessionDtoFor(env, saved, userId);
}

export async function saveCinemaExperienceMemory(env: Env, row: FilmViewingSessionRow, userId: string, memoryId: string): Promise<FilmViewingSessionDto> {
  const memory = await memoryRowForUser(env, memoryId, row.couple_id, userId);
  if (!memory) throw new ApiError(400, 'invalid_memory', 'That memory is not available to you');
  await run(env, 'UPDATE film_viewing_sessions SET saved_experience_memory_id=?, updated_at=? WHERE id=?', memoryId, Date.now(), row.id);
  const saved = (await first<FilmViewingSessionRow>(env, 'SELECT * FROM film_viewing_sessions WHERE id=?', row.id))!;
  return cinemaSessionDtoFor(env, saved, userId);
}

/** Cancels scheduled gifts and viewing sessions on couple unlinking; called by dissolve(). */
export function dissolveCreativeStatements(env: Env, coupleId: string, now: number) {
  return [
    stmt(env, "UPDATE digital_gifts SET status='cancelled', cancelled_at=?, updated_at=? WHERE couple_id=? AND status IN ('draft','scheduled')", now, now, coupleId),
    stmt(env, "UPDATE scheduled_gift_deliveries SET status='cancelled', updated_at=? WHERE couple_id=? AND status IN ('queued','processing')", now, coupleId),
    stmt(env, "UPDATE film_viewing_sessions SET status='ended', playing=0, ended_at=?, updated_at=? WHERE couple_id=? AND status<>'ended'", now, now, coupleId),
  ];
}

/* ------------------------------------------------------------------------------------------------------------
 * Film audio assets (selected narration / licensed audio metadata)
 * ---------------------------------------------------------------------------------------------------------- */

export async function createFilmAudioAsset(env: Env, coupleId: string, userId: string, input: {
  kind: FilmAudioAssetDto['kind']; mediaId?: string | null; memoryId?: string | null; label: string; durationMs?: number | null; license?: string | null;
  licenseNotes?: string | null; isMusic?: boolean; consentNote?: string | null;
}): Promise<FilmAudioAssetDto> {
  if (!['narration', 'imported', 'licensed', 'original_video', 'quran_recitation'].includes(input.kind)) throw new ApiError(400, 'validation_failed', 'Unsupported audio kind');
  if (input.mediaId) {
    const asset = await assertAttachableMedia(env, input.mediaId, coupleId, userId);
    if (asset.kind !== 'audio' && input.kind !== 'original_video') throw new ApiError(400, 'invalid_media', 'Choose an audio recording or voice memory');
  }
  if (input.memoryId) {
    const memory = await memoryRowForUser(env, input.memoryId, coupleId, userId);
    if (!memory) throw new ApiError(400, 'invalid_memory', 'That memory is not available to you');
  }
  if (input.kind === 'licensed' && !input.license?.trim()) throw new ApiError(400, 'validation_failed', 'Licensed audio needs a recorded licence');
  if ((input.kind === 'licensed' || input.isMusic) && !input.mediaId) throw new ApiError(400, 'validation_failed', 'Select an audio recording first');
  if (input.kind === 'narration' && !input.consentNote?.trim()) throw new ApiError(400, 'validation_failed', 'Recording a narration note confirms it is your own voice/recording');
  const id = uid(); const now = Date.now();
  await run(env, `INSERT INTO film_audio_assets (id,couple_id,owner_id,media_id,memory_id,kind,label,duration_ms,license,license_notes,is_music,consent_note,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, id, coupleId, userId, input.mediaId ?? null, input.memoryId ?? null, input.kind, input.label.trim().slice(0, 160),
    input.durationMs ?? null, input.license?.trim() || null, input.licenseNotes?.trim() || null, input.isMusic ? 1 : 0, input.consentNote?.trim() || null, now);
  return filmAudioAssetDto((await first<Record<string, unknown>>(env, 'SELECT * FROM film_audio_assets WHERE id=?', id))!);
}

export function filmAudioAssetDto(row: Record<string, unknown>): FilmAudioAssetDto {
  return {
    id: String(row.id), kind: row.kind as FilmAudioAssetDto['kind'], mediaId: (row.media_id as string | null) ?? null, memoryId: (row.memory_id as string | null) ?? null,
    label: String(row.label), durationMs: (row.duration_ms as number | null) ?? null, license: (row.license as string | null) ?? null,
    licenseNotes: (row.license_notes as string | null) ?? null, isMusic: Boolean(row.is_music), consentNote: (row.consent_note as string | null) ?? null,
    createdAt: Number(row.created_at),
  };
}

export { creativeExportDto, filmTemplate };
