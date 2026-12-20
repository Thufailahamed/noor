/** Memory Film Studio, export jobs, audio assets and Virtual Cinema API routes. */
import {
  cinemaPlaybackSchema, cinemaReactionSchema, cinemaSaveMemorySchema, filmAudioAssetCreateSchema, filmExportCreateSchema, filmProjectCreateSchema,
  filmProjectListQuerySchema, filmProjectUpdateSchema, filmRenderJobUpdateSchema, filmScenePatchSchema, filmSceneReorderSchema, filmTimelineSaveSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv } from '../env';
import { requireCouple } from '../lib/couple';
import { all, first, run } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { idempotent } from '../lib/idempotency';
import { register } from '../lib/router';
import {
  canViewFilm, cinemaSessionDtoFor, cinemaSessionRowFor, createCinemaSession, createFilmAudioAsset, createFilmExportJob, createFilmProjectRow, deleteFilmProject,
  filmAudioAssetDto, filmProjectDetailDto, filmProjectSummaryDto, filmRenderJobDto, filmRowForUser, patchFilmScene, reactToCinemaSession, reorderFilmScenesForUser,
  saveCinemaExperienceMemory, saveFilmTimeline, updateCinemaSession, updateFilmProject, updateFilmRenderJob,
  type FilmProjectRow, type FilmRenderJobRow, type FilmViewingSessionRow,
} from '../lib/creative-films';

const escapeLike = (value: string) => value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');

export function creativeFilmRoutes(app: Hono<AppEnv>) {
  const couple = requireCouple();

  /* ---------------------------------------------------------------- Film projects ------ */
  register(app, { method: 'get', path: '/creative/films', summary: 'List your memory film projects (private and shared)', auth: 'couple' }, requireUser, couple, async (c) => {
    const query = validate(filmProjectListQuerySchema, c.req.query());
    const where = ['f.couple_id=?', 'f.deleted_at IS NULL', "(f.owner_id=? OR (f.visibility='shared' AND f.status<>'archived'))"];
    const args: unknown[] = [c.get('coupleId'), c.get('userId')];
    if (query.q?.trim()) { where.push("lower(f.title) LIKE ? ESCAPE '\\'"); args.push(`%${escapeLike(query.q.trim().toLowerCase())}%`); }
    if (query.status) { where.push('f.status=?'); args.push(query.status); }
    if (query.templateKey) { where.push('f.template_key=?'); args.push(query.templateKey); }
    const total = (await first<{ n: number }>(c.env, `SELECT COUNT(*) AS n FROM film_projects f WHERE ${where.join(' AND ')}`, ...args))?.n ?? 0;
    const rows = await all<FilmProjectRow>(c.env, `SELECT f.* FROM film_projects f WHERE ${where.join(' AND ')} ORDER BY f.updated_at DESC LIMIT ? OFFSET ?`, ...args, query.limit, query.cursor ?? 0);
    const items = await Promise.all(rows.map(async (row) => {
      const job = await first<FilmRenderJobRow>(c.env, 'SELECT * FROM film_render_jobs WHERE film_id=? ORDER BY created_at DESC LIMIT 1', row.id);
      return filmProjectSummaryDto(row, c.get('userId'), job);
    }));
    return c.json({ items, nextCursor: rows.length === query.limit ? String((query.cursor ?? 0) + query.limit) : null, total });
  });

  register(app, { method: 'post', path: '/creative/films', summary: 'Create a memory film project from a template (empty storyboard ready for automatic composition)', auth: 'couple', body: filmProjectCreateSchema }, requireUser, couple, idempotent, async (c) => {
    const input = await readBody(c, filmProjectCreateSchema);
    const detail = await createFilmProjectRow(c.env, c.get('coupleId'), c.get('userId'), input);
    return c.json(detail, 201);
  });

  register(app, { method: 'get', path: '/creative/films/:id', summary: 'Film project detail with normalized timeline, tracks, scenes and latest render job', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await filmRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await filmProjectDetailDto(c.env, row, c.get('userId'), true));
  });

  register(app, { method: 'patch', path: '/creative/films/:id', summary: 'Rename, restyle, share, archive or update film metadata with optimistic versioning', auth: 'couple', body: filmProjectUpdateSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, filmProjectUpdateSchema);
    const row = await filmRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await updateFilmProject(c.env, row, c.get('userId'), input));
  });

  register(app, { method: 'delete', path: '/creative/films/:id', summary: 'Delete your film project (owner only; originals stay in media library)', auth: 'couple', body: z.object({ confirm: z.literal('DELETE') }) }, requireUser, couple, async (c) => {
    await readBody(c, z.object({ confirm: z.literal('DELETE') }));
    const row = await filmRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    await deleteFilmProject(c.env, row, c.get('userId'));
    return c.body(null, 204);
  });

  register(app, { method: 'put', path: '/creative/films/:id/timeline', summary: 'Save the normalized film timeline (scenes, tracks, items, audio tracks, transitions, animation) with optimistic versioning', auth: 'couple', body: filmTimelineSaveSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, filmTimelineSaveSchema);
    const row = await filmRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await saveFilmTimeline(c.env, row, c.get('userId'), input.timeline, input.baseVersion, input.note));
  });

  register(app, { method: 'post', path: '/creative/films/:id/scenes/reorder', summary: 'Reorder film scenes deterministically and retime the timeline', auth: 'couple', body: filmSceneReorderSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, filmSceneReorderSchema);
    const row = await filmRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await reorderFilmScenesForUser(c.env, row, input.sceneIds, c.get('userId'), input.baseVersion));
  });

  register(app, { method: 'patch', path: '/creative/films/:id/scenes/:sceneId', summary: 'Edit one scene (duration, text, camera, transition, overlays, media, chapter)', auth: 'couple', body: filmScenePatchSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, filmScenePatchSchema);
    const row = await filmRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await patchFilmScene(c.env, row, c.req.param('sceneId')!, c.get('userId'), input.baseVersion, input.patch as Record<string, unknown>));
  });

  /* ---------------------------------------------------------------- Render/export jobs ------ */
  register(app, { method: 'get', path: '/creative/films/:id/exports', summary: 'Render/export jobs for a film project', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await filmRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const jobs = await all<FilmRenderJobRow>(c.env, 'SELECT * FROM film_render_jobs WHERE film_id=? ORDER BY created_at DESC LIMIT 30', row.id);
    return c.json({ items: jobs.map(filmRenderJobDto) });
  });

  register(app, { method: 'post', path: '/creative/films/:id/exports', summary: 'Plan and start a film render/export job. MP4 stays queued for device rendering; JSON manifest completes server-side.', auth: 'couple', body: filmExportCreateSchema }, requireUser, couple, idempotent, async (c) => {
    const input = await readBody(c, filmExportCreateSchema);
    const row = await filmRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await createFilmExportJob(c.env, row, c.get('userId'), input), 201);
  });

  register(app, { method: 'get', path: '/creative/films/:id/exports/:jobId', summary: 'One film render/export job with plan and progress', auth: 'couple' }, requireUser, couple, async (c) => {
    const film = await filmRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const job = await first<FilmRenderJobRow>(c.env, 'SELECT * FROM film_render_jobs WHERE id=? AND film_id=?', c.req.param('jobId')!, film.id);
    if (!job) throw notFound();
    if (job.requested_by !== c.get('userId') && !canViewFilm(film, c.get('userId'))) throw notFound();
    return c.json(filmRenderJobDto(job));
  });

  register(app, { method: 'patch', path: '/creative/films/:id/exports/:jobId', summary: 'Device render job state machine: start, progress, phase, cancel, fail, retry, recover or complete with uploaded MP4', auth: 'couple', body: filmRenderJobUpdateSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, filmRenderJobUpdateSchema);
    const film = await filmRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await updateFilmRenderJob(c.env, film, c.req.param('jobId')!, c.get('userId'), input));
  });

  /* ---------------------------------------------------------------- Audio assets ------ */
  register(app, { method: 'get', path: '/creative/film-audio-assets', summary: 'Your selected narration, licensed and recitation audio metadata (no binaries in D1)', auth: 'couple' }, requireUser, couple, async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT * FROM film_audio_assets WHERE couple_id=? AND owner_id=? ORDER BY created_at DESC LIMIT 100', c.get('coupleId'), c.get('userId'));
    return c.json({ items: rows.map(filmAudioAssetDto) });
  });

  register(app, { method: 'post', path: '/creative/film-audio-assets', summary: 'Register selected audio for film narration or licensed use (never auto-added; mic audio requires a consent note)', auth: 'couple', body: filmAudioAssetCreateSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, filmAudioAssetCreateSchema);
    return c.json(await createFilmAudioAsset(c.env, c.get('coupleId'), c.get('userId'), input), 201);
  });

  /* ---------------------------------------------------------------- Virtual Cinema ------ */
  register(app, { method: 'post', path: '/creative/films/:id/cinema-sessions', summary: 'Start a synchronized Virtual Cinema viewing session for a saved film (metadata sync only)', auth: 'couple' }, requireUser, couple, async (c) => {
    const film = await filmRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await createCinemaSession(c.env, film, c.get('userId')), 201);
  });

  register(app, { method: 'get', path: '/creative/films/:id/cinema-sessions', summary: 'Recent Virtual Cinema sessions for a film you can view', auth: 'couple' }, requireUser, couple, async (c) => {
    const film = await filmRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const rows = await all<FilmViewingSessionRow>(c.env, 'SELECT * FROM film_viewing_sessions WHERE film_id=? AND couple_id=? ORDER BY updated_at DESC LIMIT 20', film.id, c.get('coupleId'));
    const items = [];
    for (const row of rows) { try { items.push(await cinemaSessionDtoFor(c.env, row, c.get('userId'))); } catch { /* private */ } }
    return c.json({ items });
  });

  register(app, { method: 'get', path: '/creative/cinema-sessions/:id', summary: 'Virtual Cinema session state with server time for drift correction (no media URLs/bytes)', auth: 'couple' }, requireUser, couple, async (c) => {
    const row = await cinemaSessionRowFor(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await cinemaSessionDtoFor(c.env, row, c.get('userId')));
  });

  register(app, { method: 'post', path: '/creative/cinema-sessions/:id/playback', summary: 'Synchronize Virtual Cinema playback controls (join/ready/play/pause/seek/heartbeat/disconnect/reconnect/end)', auth: 'couple', body: cinemaPlaybackSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, cinemaPlaybackSchema);
    const row = await cinemaSessionRowFor(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (row.status === 'ended' && input.action !== 'end') throw new ApiError(409, 'session_ended', 'This viewing session has ended');
    return c.json(await updateCinemaSession(c.env, row, c.get('userId'), input));
  });

  register(app, { method: 'post', path: '/creative/cinema-sessions/:id/react', summary: 'Send a voluntary reaction during Virtual Cinema (never required and not a read receipt)', auth: 'couple', body: cinemaReactionSchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, cinemaReactionSchema);
    const row = await cinemaSessionRowFor(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await reactToCinemaSession(c.env, row, c.get('userId'), input.kind, input.atMs));
  });

  register(app, { method: 'post', path: '/creative/cinema-sessions/:id/save-memory', summary: 'Link an existing accessible memory as the saved keepsake of a Virtual Cinema night', auth: 'couple', body: cinemaSaveMemorySchema }, requireUser, couple, async (c) => {
    const input = await readBody(c, cinemaSaveMemorySchema);
    const row = await cinemaSessionRowFor(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json(await saveCinemaExperienceMemory(c.env, row, c.get('userId'), input.memoryId));
  });
}
