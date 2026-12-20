/** Our Memories: dashboard, memory entries, search, calendar, On This Day, map, milestones, travel, voice, anniversaries, wedding book, recaps, films, keepsakes and exports. */
import { MAX_PAGE_ELEMENTS, buildFilmTimeline, filmTemplates, isValidIsoDate, normalizeSearchText } from '@noor-together/memories';
import {
  anniversaryDateSchema, anniversaryDateUpdateSchema, anniversaryPresentationSchema, anniversarySettingsSchema, filmCreateSchema,
  filmExportSchema, filmItemSchema, filmReorderSchema, filmUpdateSchema, keepsakeCreateSchema, memoryCreateSchema, memoryListQuerySchema,
  memoryUpdateSchema, milestoneCreateSchema, milestoneReorderSchema, milestoneUpdateSchema, recapPublishSchema, recapSaveSchema, travelCreateSchema,
  travelMemorySchema, travelUpdateSchema, weddingBookUpdateSchema, exportCompleteSchema,
} from '@noor-together/validation';
import type {
  AnniversaryOverviewDto, AnniversaryPresentationDto, AnnualRecapCandidateDto, AnnualRecapDto, AnnualRecapItemDto, FilmTimelineDto,
  KeepsakeDto, MemoryDto, MemoryExportJobDto, MilestoneDto, TravelCollectionDto, WeddingBookDto,
} from '@noor-together/types';
import type { Context, Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { coupleTimeZone, recordConnectionEvent } from '../lib/connection';
import { all, first, run, stmt, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import {
  MEMORY_SELECT, accessibleMemory, anniversaryDatesFor, anniversarySettingsFor, calendarFor, createExportJob, dashboardFor, exportJobDto,
  fetchMediaWithFavorite, getMediaRow, hydrateMemories, hydrateMilestones, memoryMapFor, memoryPreferences, memoryRowForUser,
  notifyMemory, onThisDayFor, processExportJob, recomputeMediaAccess, reindexMemorySearch, removeMediaReference, removeMemorySearchIndex, syncMemoryAlbums,
  syncMemoryLocation, syncMemoryMedia, syncMemoryTags, syncMilestoneMedia, timelineFor, travelDto, weddingBookDto, type MemoryRow,
} from '../lib/memories';
import { register } from '../lib/router';

const timezoneValid = (tz: string) => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } };

export function memoriesRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Categories & tags ------ */
  register(app, { method: 'get', path: '/memories/categories', summary: 'Memory categories', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ key: string; name: string; description: string; icon: string; position: number }>(c.env, 'SELECT key,name,description,icon,position FROM memory_categories WHERE active=1 ORDER BY position');
    return c.json({ items: rows });
  });

  register(app, { method: 'get', path: '/memories/tags', summary: 'Tags used in your memories', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ id: string; name: string; count: number }>(c.env,
      `SELECT t.id,t.name,(SELECT COUNT(*) FROM memory_tag_links l JOIN memories m ON m.id=l.memory_id WHERE l.tag_id=t.id AND m.deleted_at IS NULL) AS count
       FROM memory_tags t WHERE t.couple_id=? ORDER BY count DESC, t.name LIMIT 200`, c.get('coupleId'));
    return c.json({ items: rows });
  });

  /* ---------------------------------------------------------------- Dashboard ------ */
  register(app, { method: 'get', path: '/memories/dashboard', summary: 'Editorial Our Memories dashboard assembled from authorized content', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const tz = await coupleTimeZone(c.env, c.get('coupleId'));
    const profile = await first<{ time_zone: string }>(c.env, 'SELECT time_zone FROM user_profiles WHERE user_id=?', c.get('userId'));
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: profile?.time_zone || tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    return c.json(await dashboardFor(c.env, c.get('coupleId'), c.get('userId'), today));
  });

  /* ---------------------------------------------------------------- Memory list & search ------ */
  const listMemories = async (env: Env, coupleId: string, userId: string, query: z.infer<typeof memoryListQuerySchema>) => {
    const where: string[] = ['m.couple_id=?', 'm.deleted_at IS NULL', "(m.author_id=? OR (m.visibility='shared' AND m.status<>'draft'))"];
    const args: unknown[] = [coupleId, userId];
    const status = query.status ?? 'active';
    if (status === 'draft') { where.push("m.status='draft'", 'm.author_id=?'); args.push(userId); }
    else { where.push('m.status=?'); args.push(status); }
    if (query.category) { where.push('m.category=?'); args.push(query.category); }
    if (query.favorite === '1') { where.push('EXISTS (SELECT 1 FROM memory_favorites f WHERE f.memory_id=m.id AND f.user_id=?)'); args.push(userId); }
    if (query.from) { where.push('m.happened_on>=?'); args.push(query.from); }
    if (query.to) { where.push('m.happened_on<=?'); args.push(query.to); }
    if (query.milestoneId) { where.push('(m.milestone_id=? OR EXISTS (SELECT 1 FROM memory_milestones mm WHERE mm.memory_id=m.id AND mm.milestone_id=?))'); args.push(query.milestoneId, query.milestoneId); }
    if (query.albumId) { where.push('(EXISTS (SELECT 1 FROM memory_album_items mai WHERE mai.memory_id=m.id AND mai.album_id=?) OR EXISTS (SELECT 1 FROM album_media am WHERE am.memory_id=m.id AND am.album_id=?) OR EXISTS (SELECT 1 FROM memory_media mm JOIN album_media am ON am.media_id=mm.media_id WHERE mm.memory_id=m.id AND am.album_id=?))'); args.push(query.albumId, query.albumId, query.albumId); }
    if (query.scrapbookId) { where.push('EXISTS (SELECT 1 FROM scrapbook_memory_links sl WHERE sl.memory_id=m.id AND sl.scrapbook_id=?)'); args.push(query.scrapbookId); }
    if (query.travelId) { where.push('EXISTS (SELECT 1 FROM travel_collection_memories tm WHERE tm.memory_id=m.id AND tm.travel_id=?)'); args.push(query.travelId); }
    if (query.tag) { where.push('EXISTS (SELECT 1 FROM memory_tag_links tl JOIN memory_tags t ON t.id=tl.tag_id WHERE tl.memory_id=m.id AND t.name_normalized=?)'); args.push(query.tag.trim().toLowerCase()); }
    if (query.kind === 'voice') where.push("EXISTS (SELECT 1 FROM memory_media mm JOIN media_assets a ON a.id=mm.media_id WHERE mm.memory_id=m.id AND a.kind='audio' AND a.status NOT IN ('deleted','failed'))");
    else if (query.kind === 'video') where.push("EXISTS (SELECT 1 FROM memory_media mm JOIN media_assets a ON a.id=mm.media_id WHERE mm.memory_id=m.id AND a.kind='video' AND a.status NOT IN ('deleted','failed'))");
    else if (query.kind === 'photo') where.push("EXISTS (SELECT 1 FROM memory_media mm JOIN media_assets a ON a.id=mm.media_id WHERE mm.memory_id=m.id AND a.kind='image' AND a.status NOT IN ('deleted','failed'))");
    if (query.q?.trim()) {
      const tokens = (query.q.toLowerCase().match(/[a-z0-9\u0600-\u06ff]+/g) ?? []).slice(0, 8);
      if (!tokens.length) return { items: [], nextCursor: null, total: 0 };
      const fts = tokens.map((t) => `"${t}"*`).join(' AND ');
      where.push('m.id IN (SELECT memory_id FROM memory_search_fts WHERE memory_search_fts MATCH ?)');
      args.push(fts);
    }
    const whereSql = where.join(' AND ');
    const total = await first<{ n: number }>(env, `SELECT COUNT(*) AS n FROM memories m WHERE ${whereSql}`, ...args);
    const offset = query.cursor ?? 0;
    const rows = await all<MemoryRow>(env,
      `SELECT ${MEMORY_SELECT}, EXISTS (SELECT 1 FROM memory_favorites f WHERE f.memory_id=m.id AND f.user_id=?) AS is_fav
       FROM memories m WHERE ${whereSql} ORDER BY m.happened_on DESC, m.created_at DESC, m.rowid DESC LIMIT ? OFFSET ?`,
      userId, ...args, query.limit, offset);
    const items = await hydrateMemories(env, userId, coupleId, rows);
    const next = offset + rows.length < (total?.n ?? 0) && rows.length === query.limit ? String(offset + rows.length) : null;
    return { items, nextCursor: next, total: total?.n ?? 0 };
  };

  register(app, { method: 'get', path: '/memories', summary: 'List, search and filter memories with authorization and visibility rules', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const query = validate(memoryListQuerySchema, c.req.query());
    return c.json(await listMemories(c.env, c.get('coupleId'), c.get('userId'), query));
  });

  register(app, { method: 'get', path: '/memories/search', summary: 'Full-text memory search (title, description, tags, album, category, location, milestone, scrapbook)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const query = validate(memoryListQuerySchema, c.req.query());
    return c.json(await listMemories(c.env, c.get('coupleId'), c.get('userId'), query));
  });

  /* ---------------------------------------------------------------- Calendar, On This Day, Map, Firsts ------ */
  register(app, { method: 'get', path: '/memories/calendar', summary: 'Memory calendar with event dates distinguished from creation dates, anniversaries, milestones and capsules', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const { month } = validate(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }), c.req.query());
    const profile = await first<{ time_zone: string }>(c.env, 'SELECT time_zone FROM user_profiles WHERE user_id=?', c.get('userId'));
    const tz = profile?.time_zone || await coupleTimeZone(c.env, c.get('coupleId'));
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const calendar = await calendarFor(c.env, c.get('coupleId'), c.get('userId'), month, today);
    return c.json({ ...calendar, timeZone: tz });
  });

  register(app, { method: 'get', path: '/memories/on-this-day', summary: 'Deterministic memory rediscovery respecting hidden, excluded and paused settings', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const profile = await first<{ time_zone: string }>(c.env, 'SELECT time_zone FROM user_profiles WHERE user_id=?', c.get('userId'));
    const tz = profile?.time_zone || 'UTC';
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    return c.json(await onThisDayFor(c.env, c.get('coupleId'), c.get('userId'), today));
  });

  register(app, { method: 'post', path: '/memories/on-this-day/:id/hide', summary: 'Hide one memory from your resurfacing', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const memory = await memoryRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!memory) throw notFound();
    await run(c.env, 'INSERT INTO memory_hidden_surfaces (user_id,memory_id,hidden_until,created_at) VALUES (?,?,NULL,?) ON CONFLICT(user_id,memory_id) DO UPDATE SET hidden_until=NULL',
      c.get('userId'), memory.id, Date.now());
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/memories/on-this-day/exclude-album', summary: 'Exclude or include an album from your resurfacing', auth: 'couple', body: z.object({ albumId: z.string().min(1).max(64), excluded: z.boolean().default(true) }) }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ albumId: z.string().min(1).max(64), excluded: z.boolean().default(true) }));
    const album = await first<{ id: string }>(c.env, 'SELECT id FROM memory_albums WHERE id=? AND couple_id=? AND deleted_at IS NULL', input.albumId, c.get('coupleId'));
    if (!album) throw notFound();
    if (input.excluded) await run(c.env, 'INSERT OR IGNORE INTO memory_excluded_albums (user_id,album_id,created_at) VALUES (?,?,?)', c.get('userId'), album.id, Date.now());
    else await run(c.env, 'DELETE FROM memory_excluded_albums WHERE user_id=? AND album_id=?', c.get('userId'), album.id);
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/memories/map', summary: 'Private map of voluntary approximate place labels and travel collections', auth: 'couple' }, requireUser, requireCouple(), async (c) =>
    c.json(await memoryMapFor(c.env, c.get('coupleId'), c.get('userId'))));

  register(app, { method: 'get', path: '/memories/firsts', summary: 'Our Firsts: explicitly marked milestones and memories', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const timeline = await timelineFor(c.env, c.get('coupleId'), c.get('userId'));
    const firstMemories = await all<MemoryRow>(c.env,
      `SELECT ${MEMORY_SELECT}, EXISTS (SELECT 1 FROM memory_favorites f WHERE f.memory_id=m.id AND f.user_id=?) AS is_fav
       FROM memories m WHERE m.couple_id=? AND m.deleted_at IS NULL AND m.status='active' AND m.is_first=1 AND (m.author_id=? OR m.visibility='shared') ORDER BY m.happened_on`, c.get('userId'), c.get('coupleId'), c.get('userId'));
    return c.json({ milestones: timeline.firsts, memories: await hydrateMemories(c.env, c.get('userId'), c.get('coupleId'), firstMemories) });
  });

  register(app, { method: 'post', path: '/memories/firsts', summary: 'Create a custom first experience card', auth: 'couple', body: milestoneCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, milestoneCreateSchema);
    return createMilestone(c, { ...input, isFirst: true });
  });

  /* ---------------------------------------------------------------- Timeline & milestones ------ */
  register(app, { method: 'get', path: '/memories/timeline', summary: 'Our Story editorial relationship timeline', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const query = validate(z.object({ year: z.coerce.number().int().min(1900).max(2200).optional() }), c.req.query());
    return c.json(await timelineFor(c.env, c.get('coupleId'), c.get('userId'), { year: query.year }));
  });

  register(app, { method: 'get', path: '/memories/milestones', summary: 'Relationship milestones with optional first/category filters', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const query = validate(z.object({ first: z.enum(['1']).optional(), category: z.string().max(40).optional(), includeHidden: z.enum(['1']).optional() }), c.req.query());
    const where = ['couple_id=?', 'deleted_at IS NULL']; const args: unknown[] = [c.get('coupleId')];
    if (!query.includeHidden) where.push('is_visible=1');
    if (query.first === '1') where.push('is_first=1');
    if (query.category) { where.push('category=?'); args.push(query.category); }
    const rows = await all<Record<string, unknown>>(c.env, `SELECT * FROM relationship_milestones WHERE ${where.join(' AND ')} ORDER BY happened_on DESC, sort_order`, ...args);
    return c.json({ items: await hydrateMilestones(c.env, c.get('coupleId'), c.get('userId'), rows) });
  });

  async function createMilestone(c: Context<AppEnv>, input: z.infer<typeof milestoneCreateSchema>) {
    const userId = c.get('userId'); const coupleId = c.get('coupleId');
    if (input.coverMediaId) {
      const media = await getMediaRow(c.env, input.coverMediaId);
      if (!media || media.couple_id !== coupleId || !['available', 'pending_deletion'].includes(media.status) || (media.owner_id !== userId && media.visibility !== 'couple')) throw new ApiError(400, 'invalid_media', 'That cover is not available');
    }
    if (input.relatedScrapbookId) {
      const book = await first(c.env, 'SELECT id FROM scrapbooks WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility=\'shared\' OR owner_id=?)', input.relatedScrapbookId, coupleId, userId);
      if (!book) throw new ApiError(400, 'validation_failed', 'That scrapbook is not available');
    }
    if (input.category === 'custom' && !input.customCategory?.trim() && !input.title.trim()) throw new ApiError(400, 'validation_failed', 'Give this milestone a title');
    const id = uid(); const now = Date.now();
    const loc = input.location ?? null;
    await run(c.env, `INSERT INTO relationship_milestones (id,couple_id,created_by,title,description,category,custom_category,happened_on,location_label,location_city,location_country,location_precision,location_lat,location_lng,cover_media_id,illustration_key,is_first,is_visible,is_favorite,sort_order,related_scrapbook_id,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, coupleId, userId, input.title, input.description ?? null, input.category, input.customCategory ?? null, input.happenedOn,
      loc?.label ?? null, loc?.city ?? null, loc?.country ?? null, loc?.precision ?? 'none',
      loc?.precision === 'approximate' && loc.latitude != null ? Math.round(loc.latitude * 100) / 100 : null,
      loc?.precision === 'approximate' && loc.longitude != null ? Math.round(loc.longitude * 100) / 100 : null,
      input.coverMediaId ?? null, input.illustrationKey ?? null, input.isFirst ? 1 : 0, input.isVisible ? 1 : 0, input.isFavorite ? 1 : 0, 0, input.relatedScrapbookId ?? null, now, now);
    await syncMilestoneMedia(c.env, id, coupleId, userId, input.mediaIds);
    if (input.coverMediaId) {
      const asset = await getMediaRow(c.env, input.coverMediaId);
      if (asset) await addMilestoneMediaReference(c.env, input.coverMediaId, coupleId, id, userId);
    }
    await run(c.env, "INSERT INTO timeline_entries (id,couple_id,created_by,milestone_id,kind,title,description,happened_on,visibility,position,created_at,updated_at) VALUES (?,?,?,?,'milestone',?,?,?,'shared',0,?,?)",
      uid(), coupleId, userId, id, input.title, input.description ?? null, input.happenedOn, now, now);
    const row = (await first<Record<string, unknown>>(c.env, 'SELECT * FROM relationship_milestones WHERE id=?', id))!;
    const dto = (await hydrateMilestones(c.env, coupleId, userId, [row]))[0]!;
    await track(c.env, 'memory_milestone_created', userId, coupleId);
    await publish(c.env, coupleId, 'milestone.created', userId, { milestoneId: id });
    return c.json(dto, 201);
  }

  register(app, { method: 'post', path: '/memories/milestones', summary: 'Create a relationship milestone (any category, customizable)', auth: 'couple', body: milestoneCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, milestoneCreateSchema);
    return createMilestone(c, input);
  });

  register(app, { method: 'post', path: '/memories/milestones/reorder', summary: 'Reorder milestones', auth: 'couple', body: milestoneReorderSchema }, requireUser, requireCouple(), async (c) => {
    const { ids } = await readBody(c, milestoneReorderSchema);
    const now = Date.now();
    for (const [i, id] of ids.entries()) await run(c.env, 'UPDATE relationship_milestones SET sort_order=?, updated_at=? WHERE id=? AND couple_id=?', i, now, id, c.get('coupleId'));
    return c.body(null, 204);
  });

  register(app, { method: 'patch', path: '/memories/milestones/:id', summary: 'Edit or hide/reorder a milestone', auth: 'couple', body: milestoneUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, milestoneUpdateSchema);
    const existing = await first<Record<string, unknown>>(c.env, 'SELECT * FROM relationship_milestones WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id'), c.get('coupleId'));
    if (!existing) throw notFound();
    const sets: string[] = []; const args: unknown[] = [];
    if (input.title !== undefined) { sets.push('title=?'); args.push(input.title); }
    if (input.description !== undefined) { sets.push('description=?'); args.push(input.description ?? null); }
    if (input.category !== undefined) { sets.push('category=?'); args.push(input.category); }
    if (input.customCategory !== undefined) { sets.push('custom_category=?'); args.push(input.customCategory ?? null); }
    if (input.happenedOn !== undefined) { sets.push('happened_on=?'); args.push(input.happenedOn); }
    if (input.illustrationKey !== undefined) { sets.push('illustration_key=?'); args.push(input.illustrationKey ?? null); }
    if (input.isFirst !== undefined) { sets.push('is_first=?'); args.push(input.isFirst ? 1 : 0); }
    if (input.isVisible !== undefined) { sets.push('is_visible=?'); args.push(input.isVisible ? 1 : 0); }
    if (input.isFavorite !== undefined) { sets.push('is_favorite=?'); args.push(input.isFavorite ? 1 : 0); }
    if (input.relatedScrapbookId !== undefined) { sets.push('related_scrapbook_id=?'); args.push(input.relatedScrapbookId ?? null); }
    if (input.coverMediaId !== undefined) { sets.push('cover_media_id=?'); args.push(input.coverMediaId ?? null); }
    if (input.location !== undefined) {
      sets.push('location_label=?', 'location_city=?', 'location_country=?', 'location_precision=?', 'location_lat=?', 'location_lng=?');
      const loc = input.location;
      args.push(loc?.label ?? null, loc?.city ?? null, loc?.country ?? null, loc?.precision ?? 'none',
        loc?.precision === 'approximate' && loc.latitude != null ? Math.round(loc.latitude * 100) / 100 : null,
        loc?.precision === 'approximate' && loc.longitude != null ? Math.round(loc.longitude * 100) / 100 : null);
    }
    sets.push('updated_at=?'); args.push(Date.now());
    await run(c.env, `UPDATE relationship_milestones SET ${sets.join(',')} WHERE id=? AND couple_id=?`, ...args, c.req.param('id'), c.get('coupleId'));
    await syncMilestoneMedia(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'), input.mediaIds);
    if (input.title !== undefined || input.description !== undefined || input.happenedOn !== undefined) {
      await run(c.env, 'UPDATE timeline_entries SET title=COALESCE(?,title), description=COALESCE(?,description), happened_on=COALESCE(?,happened_on), updated_at=? WHERE milestone_id=? AND couple_id=?',
        input.title ?? null, input.description ?? null, input.happenedOn ?? null, Date.now(), c.req.param('id'), c.get('coupleId'));
    }
    const mems = await all<{ memory_id: string }>(c.env, 'SELECT memory_id FROM memories WHERE milestone_id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    for (const m of mems) await reindexMemorySearch(c.env, m.memory_id);
    const row = (await first<Record<string, unknown>>(c.env, 'SELECT * FROM relationship_milestones WHERE id=?', c.req.param('id')))!;
    return c.json((await hydrateMilestones(c.env, c.get('coupleId'), c.get('userId'), [row]))[0]!);
  });

  register(app, { method: 'delete', path: '/memories/milestones/:id', summary: 'Delete a milestone (soft delete, hidden from timeline)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'UPDATE relationship_milestones SET deleted_at=?, updated_at=? WHERE id=? AND couple_id=? AND deleted_at IS NULL', Date.now(), Date.now(), c.req.param('id'), c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Travel collections ------ */
  register(app, { method: 'get', path: '/memories/travel', summary: 'Shared travel collections / journals', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, "SELECT * FROM travel_collections WHERE couple_id=? AND status='active' ORDER BY COALESCE(start_date, created_at) DESC", c.get('coupleId'));
    return c.json({ items: await Promise.all(rows.map((r) => travelDto(c.env, r, c.get('userId'), c.get('coupleId')))) });
  });

  register(app, { method: 'post', path: '/memories/travel', summary: 'Create a travel collection', auth: 'couple', body: travelCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, travelCreateSchema);
    if (input.startDate && input.endDate && input.endDate < input.startDate) throw new ApiError(400, 'validation_failed', 'The end date must be after the start date');
    const id = uid(); const now = Date.now();
    await run(c.env, 'INSERT INTO travel_collections (id,couple_id,created_by,title,destination,country,cover_media_id,start_date,end_date,notes,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,\'active\',?,?)',
      id, c.get('coupleId'), c.get('userId'), input.title, input.destination, input.country ?? null, input.coverMediaId ?? null, input.startDate ?? null, input.endDate ?? null, input.notes ?? null, now, now);
    return c.json(await travelDto(c.env, (await first<Record<string, unknown>>(c.env, 'SELECT * FROM travel_collections WHERE id=?', id))!, c.get('userId'), c.get('coupleId'), true), 201);
  });

  register(app, { method: 'get', path: '/memories/travel/:id', summary: 'Travel collection with its memories and timeline', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM travel_collections WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!row) throw notFound();
    return c.json(await travelDto(c.env, row, c.get('userId'), c.get('coupleId'), true));
  });

  register(app, { method: 'patch', path: '/memories/travel/:id', summary: 'Update or archive a travel collection', auth: 'couple', body: travelUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, travelUpdateSchema);
    const sets: string[] = []; const args: unknown[] = [];
    for (const key of ['title', 'destination', 'country', 'coverMediaId', 'startDate', 'endDate', 'notes', 'status'] as const) {
      if (input[key] !== undefined) {
        const col = key.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
        sets.push(`${col}=?`); args.push(input[key] ?? null);
      }
    }
    if (!sets.length) return c.json(await travelDto(c.env, (await first<Record<string, unknown>>(c.env, 'SELECT * FROM travel_collections WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId')))!, c.get('userId'), c.get('coupleId'), true));
    sets.push('updated_at=?'); args.push(Date.now());
    const res = await run(c.env, `UPDATE travel_collections SET ${sets.join(',')} WHERE id=? AND couple_id=?`, ...args, c.req.param('id'), c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.json(await travelDto(c.env, (await first<Record<string, unknown>>(c.env, 'SELECT * FROM travel_collections WHERE id=?', c.req.param('id')))!, c.get('userId'), c.get('coupleId'), true));
  });

  register(app, { method: 'delete', path: '/memories/travel/:id', summary: 'Delete a travel collection (memories are kept)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'DELETE FROM travel_collections WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/memories/travel/:id/memories', summary: 'Add an accessible memory to a travel collection', auth: 'couple', body: travelMemorySchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, travelMemorySchema);
    const trip = await first<{ id: string }>(c.env, 'SELECT id FROM travel_collections WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!trip) throw notFound();
    const memory = await memoryRowForUser(c.env, input.memoryId, c.get('coupleId'), c.get('userId'));
    if (!memory) throw notFound();
    const pos = await first<{ n: number }>(c.env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM travel_collection_memories WHERE travel_id=?', trip.id);
    await run(c.env, 'INSERT INTO travel_collection_memories (travel_id,memory_id,day_date,position,added_at) VALUES (?,?,?,?,?) ON CONFLICT(travel_id,memory_id) DO UPDATE SET day_date=excluded.day_date',
      trip.id, input.memoryId, input.dayDate ?? memory.happened_on, pos?.n ?? 0, Date.now());
    await reindexMemorySearch(c.env, input.memoryId);
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/memories/travel/:id/memories/:memoryId', summary: 'Remove a memory from a travel collection (memory and media are kept)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'DELETE FROM travel_collection_memories WHERE travel_id=? AND memory_id=? AND EXISTS (SELECT 1 FROM travel_collections WHERE id=? AND couple_id=?)',
      c.req.param('id'), c.req.param('memoryId'), c.req.param('id'), c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/memories/travel/:id/book', summary: 'Generate a structured travel book export', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const trip = await first<{ id: string; title: string }>(c.env, 'SELECT id,title FROM travel_collections WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!trip) throw notFound();
    const job = await createExportJob(c.env, { coupleId: c.get('coupleId'), requestedBy: c.get('userId'), kind: 'travel_book', refId: trip.id, format: 'pdf', options: {} });
    const processed = await processExportJob(c.env, job.id);
    return c.json(exportJobDto(processed ?? job), 201);
  });

  /* ---------------------------------------------------------------- Voice memories ------ */
  register(app, { method: 'get', path: '/memories/voice', summary: 'Voice memories you can access', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<MemoryRow>(c.env,
      `SELECT DISTINCT ${MEMORY_SELECT}, EXISTS (SELECT 1 FROM memory_favorites f WHERE f.memory_id=m.id AND f.user_id=?) AS is_fav
       FROM memories m JOIN memory_media mm ON mm.memory_id=m.id JOIN media_assets a ON a.id=mm.media_id
       WHERE m.couple_id=? AND m.deleted_at IS NULL AND m.status='active' AND a.kind='audio' AND a.status NOT IN ('deleted','failed')
         AND (m.author_id=? OR m.visibility='shared') ORDER BY m.happened_on DESC LIMIT 200`, c.get('userId'), c.get('coupleId'), c.get('userId'));
    return c.json({ items: await hydrateMemories(c.env, c.get('userId'), c.get('coupleId'), rows), notice: 'Only record other people with their consent. NOOR does not send private voice recordings to external AI transcription services.' });
  });

  register(app, { method: 'post', path: '/memories/voice', summary: 'Create a voice memory from a recorded/uploaded audio asset', auth: 'couple', body: memoryCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, memoryCreateSchema);
    if (!input.media?.length) throw new ApiError(400, 'validation_failed', 'Attach a voice recording first');
    for (const item of input.media) {
      const asset = await getMediaRow(c.env, item.mediaId);
      if (!asset || asset.kind !== 'audio') throw new ApiError(400, 'invalid_media', 'Voice memories need an audio recording');
    }
    const normalized = { ...input, media: input.media.map((m) => ({ ...m, role: 'voice' as const })) };
    return createMemoryFor(c, normalized);
  });

  /* ---------------------------------------------------------------- Anniversaries ------ */
  register(app, { method: 'get', path: '/memories/anniversary', summary: 'Anniversary settings, dates, countdown, presentation and explicitly shared eligible memories', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const tz = await coupleTimeZone(c.env, c.get('coupleId'));
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const [settings, dates, presentation] = await Promise.all([anniversarySettingsFor(c.env, c.get('coupleId')), anniversaryDatesFor(c.env, c.get('coupleId'), today), latestPresentation(c.env, c.get('coupleId'))]);
    const eligibleRows = await all<MemoryRow>(c.env,
      `SELECT ${MEMORY_SELECT}, EXISTS (SELECT 1 FROM memory_favorites f WHERE f.memory_id=m.id AND f.user_id=?) AS is_fav
       FROM memories m WHERE m.couple_id=? AND m.deleted_at IS NULL AND m.status='active' AND m.visibility='shared' ORDER BY m.happened_on DESC LIMIT 80`, c.get('userId'), c.get('coupleId'));
    const eligibleMemories = await hydrateMemories(c.env, c.get('userId'), c.get('coupleId'), eligibleRows);
    const upcoming = [...dates].filter((d) => d.enabled).sort((a, b) => a.daysUntil - b.daysUntil)[0] ?? null;
    return c.json({ settings, dates, upcoming, presentation, eligibleMemories } satisfies AnniversaryOverviewDto);
  });

  register(app, { method: 'patch', path: '/memories/anniversary/settings', summary: 'Enable, disable or customize anniversary experiences', auth: 'couple', body: anniversarySettingsSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, anniversarySettingsSchema);
    await anniversarySettingsFor(c.env, c.get('coupleId'));
    const sets: string[] = []; const args: unknown[] = [];
    if (input.enabled !== undefined) { sets.push('enabled=?'); args.push(input.enabled ? 1 : 0); }
    if (input.remindersEnabled !== undefined) { sets.push('reminders_enabled=?'); args.push(input.remindersEnabled ? 1 : 0); }
    if (input.celebrationTypes !== undefined) { sets.push('celebration_types=?'); args.push(JSON.stringify(input.celebrationTypes)); }
    if (input.themeKey !== undefined) { sets.push('theme_key=?'); args.push(input.themeKey); }
    if (sets.length) {
      sets.push('updated_at=?'); args.push(Date.now());
      await run(c.env, `UPDATE anniversary_settings SET ${sets.join(',')} WHERE couple_id=?`, ...args, c.get('coupleId'));
      await publish(c.env, c.get('coupleId'), 'anniversary.updated', c.get('userId'), { scope: 'settings' });
    }
    return c.json(await anniversarySettingsFor(c.env, c.get('coupleId')));
  });

  register(app, { method: 'post', path: '/memories/anniversary/dates', summary: 'Add a wedding, Nikah or custom anniversary date', auth: 'couple', body: anniversaryDateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, anniversaryDateSchema);
    const [y, m, d] = input.date.split('-').map(Number) as [number, number, number];
    const id = uid(); const now = Date.now();
    try {
      await run(c.env, 'INSERT INTO anniversary_dates (id,couple_id,created_by,kind,title,date,month,day,year,calendar,yearly,enabled,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        id, c.get('coupleId'), c.get('userId'), input.kind, input.title, input.date, m, d, y, input.calendar, input.yearly ? 1 : 0, input.enabled ? 1 : 0, now, now);
    } catch (error) {
      if (String(error).includes('UNIQUE')) throw new ApiError(409, 'validation_failed', 'You already have an anniversary with that name');
      throw error;
    }
    const tz = await coupleTimeZone(c.env, c.get('coupleId'));
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const dates = await anniversaryDatesFor(c.env, c.get('coupleId'), today);
    return c.json(dates.find((x) => x.id === id)!, 201);
  });

  register(app, { method: 'patch', path: '/memories/anniversary/dates/:id', summary: 'Edit, enable or disable an anniversary date', auth: 'couple', body: anniversaryDateUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, anniversaryDateUpdateSchema);
    const existing = await first<{ id: string }>(c.env, 'SELECT id FROM anniversary_dates WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!existing) throw notFound();
    const sets: string[] = []; const args: unknown[] = [];
    if (input.title !== undefined) { sets.push('title=?'); args.push(input.title); }
    if (input.date !== undefined) {
      const [y, m, d] = input.date.split('-').map(Number) as [number, number, number];
      sets.push('date=?', 'month=?', 'day=?', 'year=?'); args.push(input.date, m, d, y);
    }
    if (input.kind !== undefined) { sets.push('kind=?'); args.push(input.kind); }
    if (input.calendar !== undefined) { sets.push('calendar=?'); args.push(input.calendar); }
    if (input.yearly !== undefined) { sets.push('yearly=?'); args.push(input.yearly ? 1 : 0); }
    if (input.enabled !== undefined) { sets.push('enabled=?'); args.push(input.enabled ? 1 : 0); }
    if (sets.length) { sets.push('updated_at=?'); args.push(Date.now()); await run(c.env, `UPDATE anniversary_dates SET ${sets.join(',')} WHERE id=? AND couple_id=?`, ...args, c.req.param('id'), c.get('coupleId')); }
    const tz = await coupleTimeZone(c.env, c.get('coupleId'));
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    return c.json((await anniversaryDatesFor(c.env, c.get('coupleId'), today)).find((x) => x.id === c.req.param('id'))!);
  });

  register(app, { method: 'delete', path: '/memories/anniversary/dates/:id', summary: 'Remove a custom anniversary', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'DELETE FROM anniversary_dates WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'put', path: '/memories/anniversary/presentation', summary: 'Save an anniversary presentation with explicitly selected items only', auth: 'couple', body: anniversaryPresentationSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, anniversaryPresentationSchema);
    // Validate every item: memories must be shared and accessible, media must be couple-visible, voices owned or shared.
    for (const item of input.items) {
      if (item.kind === 'memory' || (item.memoryId && item.memoryId !== '')) {
        const memoryId = item.memoryId ?? item.refId;
        if (!memoryId) throw new ApiError(400, 'validation_failed', 'A memory item needs a memory reference');
        const row = await memoryRowForUser(c.env, memoryId, c.get('coupleId'), c.get('userId'));
        if (!row || row.visibility !== 'shared') throw new ApiError(400, 'validation_failed', 'Only explicitly shared memories can be added to an anniversary presentation');
      }
      if (item.mediaId) {
        const media = await getMediaRow(c.env, item.mediaId);
        if (!media || media.couple_id !== c.get('coupleId') || !['available', 'pending_deletion'].includes(media.status)) throw new ApiError(400, 'invalid_media', 'That media is not available');
        if (media.visibility !== 'couple' && media.owner_id !== c.get('userId')) throw new ApiError(400, 'invalid_media', 'That media is private');
      }
    }
    const items = input.items.map((i) => ({ ...i, body: i.body ?? null, mediaId: i.mediaId ?? null, memoryId: i.memoryId ?? null, caption: i.caption ?? null, date: i.date ?? null, refId: i.refId ?? null }));
    const existing = await first<{ id: string }>(c.env, 'SELECT id FROM anniversary_presentations WHERE couple_id=? ORDER BY updated_at DESC LIMIT 1', c.get('coupleId'));
    const now = Date.now();
    if (existing) {
      await run(c.env, 'UPDATE anniversary_presentations SET title=?, subtitle=?, anniversary_id=?, event_date=?, theme_key=?, cover_media_id=?, items=?, status=?, updated_at=? WHERE id=? AND couple_id=?',
        input.title, input.subtitle ?? null, input.anniversaryId ?? null, input.eventDate ?? null, input.themeKey ?? 'anniversary_luxury', input.coverMediaId ?? null,
        JSON.stringify(items), input.status ?? 'draft', now, existing.id, c.get('coupleId'));
    } else {
      await run(c.env, 'INSERT INTO anniversary_presentations (id,couple_id,created_by,title,subtitle,anniversary_id,event_date,theme_key,cover_media_id,items,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
        uid(), c.get('coupleId'), c.get('userId'), input.title, input.subtitle ?? null, input.anniversaryId ?? null, input.eventDate ?? null, input.themeKey ?? 'anniversary_luxury',
        input.coverMediaId ?? null, JSON.stringify(items), input.status ?? 'draft', now, now);
    }
    await track(c.env, 'memory_anniversary_presentation_saved', c.get('userId'), c.get('coupleId'));
    return c.json((await latestPresentation(c.env, c.get('coupleId')))!, 201);
  });

  /* ---------------------------------------------------------------- Wedding book ------ */
  register(app, { method: 'get', path: '/memories/wedding-book', summary: 'Wedding and Nikah book with customizable sections', auth: 'couple' }, requireUser, requireCouple(), async (c) =>
    c.json(await weddingBookDto(c.env, c.get('coupleId'))));

  register(app, { method: 'patch', path: '/memories/wedding-book', summary: 'Customize wedding book structure, text and selected shared media', auth: 'couple', body: weddingBookUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, weddingBookUpdateSchema);
    await weddingBookDto(c.env, c.get('coupleId'));
    const now = Date.now();
    if (input.title !== undefined || input.subtitle !== undefined || input.coverStyleKey !== undefined || input.coverMediaId !== undefined || input.date !== undefined) {
      const sets: string[] = []; const args: unknown[] = [];
      if (input.title !== undefined) { sets.push('title=?'); args.push(input.title); }
      if (input.subtitle !== undefined) { sets.push('subtitle=?'); args.push(input.subtitle ?? null); }
      if (input.coverStyleKey !== undefined) { sets.push('cover_style_key=?'); args.push(input.coverStyleKey); }
      if (input.coverMediaId !== undefined) { sets.push('cover_media_id=?'); args.push(input.coverMediaId ?? null); }
      if (input.date !== undefined) { sets.push('date=?'); args.push(input.date ?? null); }
      sets.push('updated_by=?', 'updated_at=?'); args.push(c.get('userId'), now);
      await run(c.env, `UPDATE wedding_books SET ${sets.join(',')} WHERE couple_id=?`, ...args, c.get('coupleId'));
    }
    if (input.sections) {
      for (const [idx, section] of input.sections.entries()) {
        for (const memoryId of section.memoryIds) {
          const row = await memoryRowForUser(c.env, memoryId, c.get('coupleId'), c.get('userId'));
          if (!row || row.visibility !== 'shared' || row.status !== 'active') throw new ApiError(400, 'validation_failed', 'Only shared active memories can be added to the wedding book');
        }
        for (const mediaId of section.mediaIds) {
          const media = await getMediaRow(c.env, mediaId);
          if (!media || media.couple_id !== c.get('coupleId') || media.status !== 'available' || (media.owner_id !== c.get('userId') && media.visibility !== 'couple')) throw new ApiError(400, 'invalid_media', 'That media is not available');
        }
        await run(c.env, `INSERT INTO wedding_book_sections (id,couple_id,key,title,body,enabled,memory_ids,media_ids,milestone_ids,position,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)
          ON CONFLICT(couple_id,key) DO UPDATE SET title=excluded.title, body=excluded.body, enabled=excluded.enabled, memory_ids=excluded.memory_ids,
            media_ids=excluded.media_ids, milestone_ids=excluded.milestone_ids, position=excluded.position, updated_at=excluded.updated_at`,
          uid(), c.get('coupleId'), section.key, section.title, section.body ?? null, section.enabled ? 1 : 0, JSON.stringify(section.memoryIds), JSON.stringify(section.mediaIds), JSON.stringify(section.milestoneIds), idx, now);
      }
    }
    return c.json(await weddingBookDto(c.env, c.get('coupleId')));
  });

  register(app, { method: 'post', path: '/memories/wedding-book/export', summary: 'Export the wedding book (PDF + structured render manifest)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    await weddingBookDto(c.env, c.get('coupleId'));
    const job = await createExportJob(c.env, { coupleId: c.get('coupleId'), requestedBy: c.get('userId'), kind: 'wedding_book', refId: null, format: 'pdf', options: {} });
    const processed = await processExportJob(c.env, job.id);
    return c.json(exportJobDto(processed ?? job), 201);
  });

  /* ---------------------------------------------------------------- Annual recap ------ */
  register(app, { method: 'get', path: '/memories/recap/candidates', summary: 'Eligible annual recap candidates (shared memories, milestones, travel, scrapbooks, albums)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const { year } = validate(z.object({ year: z.coerce.number().int().min(1900).max(2200) }), c.req.query());
    return c.json({ year, items: await recapCandidates(c.env, c.get('coupleId'), c.get('userId'), year) });
  });

  register(app, { method: 'get', path: '/memories/recap', summary: 'Your annual memory recap for a year', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const { year } = validate(z.object({ year: z.coerce.number().int().min(1900).max(2200) }), c.req.query());
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM annual_recaps WHERE couple_id=? AND year=?', c.get('coupleId'), year);
    return c.json({ recap: row ? toRecap(row) : null });
  });

  register(app, { method: 'get', path: '/memories/recaps', summary: 'Saved annual recaps', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT * FROM annual_recaps WHERE couple_id=? ORDER BY year DESC', c.get('coupleId'));
    return c.json({ items: rows.map(toRecap) });
  });

  register(app, { method: 'put', path: '/memories/recap', summary: 'Save or customize an annual recap from explicitly selected eligible items', auth: 'couple', body: recapSaveSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, recapSaveSchema);
    const candidates = await recapCandidates(c.env, c.get('coupleId'), c.get('userId'), input.year);
    const allowed = new Map(candidates.filter((x) => x.eligible).map((x) => [`${x.type}:${x.refId}`, x]));
    const items: AnnualRecapItemDto[] = [];
    for (const item of input.items) {
      const match = allowed.get(`${item.type}:${item.refId}`);
      if (!match) continue; // Never accept ineligible, private or unrelated items.
      items.push({ type: item.type, refId: item.refId, title: item.title, subtitle: item.subtitle ?? match.subtitle, date: item.date ?? match.date, mediaId: item.mediaId ?? match.mediaId, caption: item.caption ?? null });
    }
    if (items.length > 60) throw new ApiError(400, 'validation_failed', 'Select fewer items for your recap');
    const now = Date.now();
    const existing = await first<{ id: string }>(c.env, 'SELECT id FROM annual_recaps WHERE couple_id=? AND year=?', c.get('coupleId'), input.year);
    if (existing) {
      await run(c.env, 'UPDATE annual_recaps SET title=?, note=?, message=?, hopes=?, items=?, updated_at=? WHERE id=? AND couple_id=?',
        input.title, input.note ?? null, input.message ?? null, input.hopes ?? null, JSON.stringify(items), now, existing.id, c.get('coupleId'));
    } else {
      await run(c.env, 'INSERT INTO annual_recaps (id,couple_id,year,created_by,title,note,message,hopes,status,items,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,\'draft\',?,?,?)',
        uid(), c.get('coupleId'), input.year, c.get('userId'), input.title, input.note ?? null, input.message ?? null, input.hopes ?? null, JSON.stringify(items), now, now);
    }
    await track(c.env, 'memory_annual_recap_saved', c.get('userId'), c.get('coupleId'));
    const row = (await first<Record<string, unknown>>(c.env, 'SELECT * FROM annual_recaps WHERE couple_id=? AND year=?', c.get('coupleId'), input.year))!;
    return c.json(toRecap(row), 201);
  });

  register(app, { method: 'post', path: '/memories/recap/:id/publish', summary: 'Publish or unpublish an annual recap', auth: 'couple', body: recapPublishSchema }, requireUser, requireCouple(), async (c) => {
    const { status } = await readBody(c, recapPublishSchema);
    const res = await run(c.env, 'UPDATE annual_recaps SET status=?, published_at=?, updated_at=? WHERE id=? AND couple_id=?', status, status === 'published' ? Date.now() : null, Date.now(), c.req.param('id'), c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    const row = (await first<Record<string, unknown>>(c.env, 'SELECT * FROM annual_recaps WHERE id=?', c.req.param('id')))!;
    return c.json(toRecap(row));
  });

  register(app, { method: 'delete', path: '/memories/recap/:id', summary: 'Delete a saved annual recap', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'DELETE FROM annual_recaps WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Memory films ------ */
  register(app, { method: 'get', path: '/memories/films/templates', summary: 'Deterministic original memory film templates', auth: 'couple' }, requireUser, requireCouple(), async (c) => c.json({ items: filmTemplates }));

  register(app, { method: 'get', path: '/memories/films', summary: 'Memory films in your space', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT * FROM memory_films WHERE couple_id=? ORDER BY updated_at DESC', c.get('coupleId'));
    return c.json({ items: await Promise.all(rows.map((r) => filmDto(c.env, r))) });
  });

  register(app, { method: 'post', path: '/memories/films', summary: 'Create a memory film from ordered media and text', auth: 'couple', body: filmCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, filmCreateSchema);
    const template = filmTemplates.find((t) => t.key === input.templateKey);
    if (!template) throw new ApiError(400, 'validation_failed', 'Choose an available film template');
    if (input.audioMediaId) {
      const audio = await getMediaRow(c.env, input.audioMediaId);
      if (!audio || audio.couple_id !== c.get('coupleId') || audio.kind !== 'audio' || audio.status !== 'available' || (audio.owner_id !== c.get('userId') && audio.visibility !== 'couple')) {
        throw new ApiError(400, 'invalid_media', 'Choose an available audio file you have rights to use');
      }
    }
    const id = uid(); const now = Date.now();
    await run(c.env, `INSERT INTO memory_films (id,couple_id,created_by,title,template_key,theme_key,aspect_ratio,transition_style,duration_ms,audio_media_id,status,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,0,?,'draft',?,?)`,
      id, c.get('coupleId'), c.get('userId'), input.title, template.key, input.themeKey ?? template.theme, input.aspectRatio, input.transitionStyle ?? template.transition, input.audioMediaId ?? null, now, now);
    for (const [i, item] of (input.items ?? []).entries()) await insertFilmItem(c.env, id, c.get('coupleId'), i, item, c.get('userId'));
    await refreshFilmDuration(c.env, id);
    const row = (await first<Record<string, unknown>>(c.env, 'SELECT * FROM memory_films WHERE id=?', id))!;
    await track(c.env, 'memory_film_created', c.get('userId'), c.get('coupleId'));
    return c.json(await filmDto(c.env, row, true), 201);
  });

  register(app, { method: 'get', path: '/memories/films/:id/timeline', summary: 'Deterministic film timeline preview composition', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM memory_films WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!row) throw notFound();
    const dto = await filmDto(c.env, row, true);
    return c.json(dto.timeline!);
  });

  register(app, { method: 'get', path: '/memories/films/:id', summary: 'Memory film detail with items and timeline', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM memory_films WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!row) throw notFound();
    return c.json(await filmDto(c.env, row, true));
  });

  register(app, { method: 'patch', path: '/memories/films/:id', summary: 'Edit film metadata, theme, aspect ratio and audio', auth: 'couple', body: filmUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, filmUpdateSchema);
    const existing = await first<{ id: string }>(c.env, 'SELECT id FROM memory_films WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!existing) throw notFound();
    if (input.audioMediaId) {
      const audio = await getMediaRow(c.env, input.audioMediaId);
      if (!audio || audio.couple_id !== c.get('coupleId') || audio.kind !== 'audio' || audio.status !== 'available' || (audio.owner_id !== c.get('userId') && audio.visibility !== 'couple')) throw new ApiError(400, 'invalid_media', 'Choose an available audio file');
    }
    const cols: Record<string, string> = { title: 'title', templateKey: 'template_key', themeKey: 'theme_key', aspectRatio: 'aspect_ratio', transitionStyle: 'transition_style', audioMediaId: 'audio_media_id', status: 'status' };
    const sets: string[] = []; const args: unknown[] = [];
    for (const [key, col] of Object.entries(cols)) {
      const value = (input as Record<string, unknown>)[key];
      if (value !== undefined) { sets.push(`${col}=?`); args.push(value ?? null); }
    }
    if (sets.length) { sets.push('updated_at=?'); args.push(Date.now()); await run(c.env, `UPDATE memory_films SET ${sets.join(',')} WHERE id=? AND couple_id=?`, ...args, c.req.param('id'), c.get('coupleId')); }
    await refreshFilmDuration(c.env, c.req.param('id')!);
    return c.json(await filmDto(c.env, (await first<Record<string, unknown>>(c.env, 'SELECT * FROM memory_films WHERE id=?', c.req.param('id')))!, true));
  });

  register(app, { method: 'delete', path: '/memories/films/:id', summary: 'Delete a memory film', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'DELETE FROM memory_films WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/memories/films/:id/items', summary: 'Add an item to a film timeline', auth: 'couple', body: filmItemSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, filmItemSchema);
    const film = await first<{ id: string; couple_id: string }>(c.env, 'SELECT id,couple_id FROM memory_films WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!film) throw notFound();
    const pos = await first<{ n: number }>(c.env, 'SELECT COALESCE(MAX(position),-1)+1 AS n FROM memory_film_items WHERE film_id=?', film.id);
    await insertFilmItem(c.env, film.id, c.get('coupleId'), pos?.n ?? 0, input, c.get('userId'));
    await refreshFilmDuration(c.env, film.id);
    await publish(c.env, c.get('coupleId'), 'film.updated', c.get('userId'), { filmId: film.id });
    return c.json(await filmDto(c.env, (await first<Record<string, unknown>>(c.env, 'SELECT * FROM memory_films WHERE id=?', film.id))!, true), 201);
  });

  register(app, { method: 'patch', path: '/memories/films/:id/items/:itemId', summary: 'Edit a film item', auth: 'couple', body: filmItemSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, filmItemSchema);
    const film = await first<{ id: string }>(c.env, 'SELECT id FROM memory_films WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!film) throw notFound();
    const item = await first<{ id: string }>(c.env, 'SELECT id FROM memory_film_items WHERE id=? AND film_id=?', c.req.param('itemId'), film.id);
    if (!item) throw notFound();
    await validateFilmItemMedia(c.env, c.get('coupleId'), c.get('userId'), input);
    await run(c.env, 'UPDATE memory_film_items SET kind=?, media_id=?, memory_id=?, title=?, body=?, caption=?, date=?, duration_ms=? WHERE id=? AND film_id=?',
      input.kind, input.mediaId ?? null, input.memoryId ?? null, input.title ?? null, input.body ?? null, input.caption ?? null, input.date ?? null, input.durationMs ?? null, item.id, film.id);
    await refreshFilmDuration(c.env, film.id);
    return c.json(await filmDto(c.env, (await first<Record<string, unknown>>(c.env, 'SELECT * FROM memory_films WHERE id=?', film.id))!, true));
  });

  register(app, { method: 'delete', path: '/memories/films/:id/items/:itemId', summary: 'Remove an item from a film', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'DELETE FROM memory_film_items WHERE id=? AND film_id=? AND EXISTS (SELECT 1 FROM memory_films WHERE id=? AND couple_id=?)',
      c.req.param('itemId'), c.req.param('id'), c.req.param('id'), c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    await refreshFilmDuration(c.env, c.req.param('id')!);
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/memories/films/:id/reorder', summary: 'Reorder film items (persist meaningful changes only)', auth: 'couple', body: filmReorderSchema }, requireUser, requireCouple(), async (c) => {
    const { itemIds } = await readBody(c, filmReorderSchema);
    const film = await first<{ id: string }>(c.env, 'SELECT id FROM memory_films WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!film) throw notFound();
    const existing = await all<{ id: string }>(c.env, 'SELECT id FROM memory_film_items WHERE film_id=?', film.id);
    const set = new Set(existing.map((e) => e.id));
    if (itemIds.length !== existing.length || itemIds.some((id) => !set.has(id))) throw new ApiError(400, 'validation_failed', 'The item order is out of date');
    for (const [i, id] of itemIds.entries()) await run(c.env, 'UPDATE memory_film_items SET position=? WHERE id=? AND film_id=?', i, id, film.id);
    await refreshFilmDuration(c.env, film.id);
    return c.json(await filmDto(c.env, (await first<Record<string, unknown>>(c.env, 'SELECT * FROM memory_films WHERE id=?', film.id))!, true));
  });

  register(app, { method: 'post', path: '/memories/films/:id/export', summary: 'Create a film export job (timeline manifest or on-device MP4 render)', auth: 'couple', body: filmExportSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, filmExportSchema);
    const film = await first<{ id: string; status: string }>(c.env, 'SELECT id,status FROM memory_films WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!film) throw notFound();
    const job = await createExportJob(c.env, { coupleId: c.get('coupleId'), requestedBy: c.get('userId'), kind: 'film_export', refId: film.id, format: input.format, options: {} });
    const processed = await processExportJob(c.env, job.id);
    await run(c.env, 'UPDATE memory_films SET status=?, updated_at=? WHERE id=?', input.format === 'mp4' ? 'exporting' : 'exported', Date.now(), film.id);
    await publish(c.env, c.get('coupleId'), 'film.updated', c.get('userId'), { filmId: film.id });
    return c.json(exportJobDto(processed ?? job), 201);
  });

  /* ---------------------------------------------------------------- Keepsakes & exports ------ */
  register(app, { method: 'get', path: '/memories/keepsakes', summary: 'Saved keepsakes and original keepsake templates', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ id: string; kind: KeepsakeDto['kind']; title: string; template_key: string | null; config: string; export_job_id: string | null; result_media_id: string | null; created_at: number; updated_at: number }>(c.env,
      'SELECT * FROM memory_keepsakes WHERE couple_id=? ORDER BY created_at DESC LIMIT 100', c.get('coupleId'));
    const templates = await all<{ key: string; name: string; description: string; data: string; premium: number }>(c.env,
      "SELECT key,name,description,data,premium FROM memories_asset_library WHERE kind='keepsake_template' AND status='published' ORDER BY position");
    return c.json({
      items: rows.map((r): KeepsakeDto => ({ id: r.id, kind: r.kind, title: r.title, templateKey: r.template_key, config: JSON.parse(r.config) as Record<string, unknown>, exportJobId: r.export_job_id, resultMediaId: r.result_media_id, createdAt: r.created_at, updatedAt: r.updated_at })),
      templates: templates.map((t) => ({ key: t.key, name: t.name, description: t.description, data: JSON.parse(t.data) as Record<string, unknown>, premium: Boolean(t.premium) })),
    });
  });

  register(app, { method: 'post', path: '/memories/keepsakes', summary: 'Create a digital keepsake and start its export job', auth: 'couple', body: keepsakeCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, keepsakeCreateSchema);
    // Validate explicitly referenced memories/media in the keepsake config.
    const memoryIds = Array.isArray(input.config.memoryIds) ? input.config.memoryIds.filter((x): x is string => typeof x === 'string') : [];
    for (const memoryId of memoryIds) {
      const row = await memoryRowForUser(c.env, memoryId, c.get('coupleId'), c.get('userId'));
      if (!row || row.status !== 'active') throw new ApiError(400, 'validation_failed', 'A selected memory is not available');
    }
    const mediaIds = Array.isArray(input.config.mediaIds) ? input.config.mediaIds.filter((x): x is string => typeof x === 'string') : [];
    for (const mediaId of mediaIds) {
      const media = await getMediaRow(c.env, mediaId);
      if (!media || media.couple_id !== c.get('coupleId') || media.status !== 'available' || (media.owner_id !== c.get('userId') && media.visibility !== 'couple')) throw new ApiError(400, 'invalid_media', 'A selected media file is not available');
    }
    const id = uid(); const now = Date.now();
    await run(c.env, 'INSERT INTO memory_keepsakes (id,couple_id,created_by,kind,title,template_key,config,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), c.get('userId'), input.kind, input.title, input.templateKey ?? null, JSON.stringify({ ...input.config, format: input.format }), now, now);
    const job = await createExportJob(c.env, { coupleId: c.get('coupleId'), requestedBy: c.get('userId'), kind: 'keepsake', refId: id, format: input.format, options: { title: input.title, templateKey: input.templateKey ?? null, ...input.config } });
    const processed = await processExportJob(c.env, job.id);
    await track(c.env, 'memory_keepsake_created', c.get('userId'), c.get('coupleId'));
    const row = (await first<{ id: string; kind: KeepsakeDto['kind']; title: string; template_key: string | null; config: string; export_job_id: string | null; result_media_id: string | null; created_at: number; updated_at: number }>(c.env, 'SELECT * FROM memory_keepsakes WHERE id=?', id))!;
    return c.json({
      keepsake: { id: row.id, kind: row.kind, title: row.title, templateKey: row.template_key, config: JSON.parse(row.config) as Record<string, unknown>, exportJobId: row.export_job_id, resultMediaId: row.result_media_id, createdAt: row.created_at, updatedAt: row.updated_at } satisfies KeepsakeDto,
      job: exportJobDto(processed ?? job),
    }, 201);
  });

  register(app, { method: 'get', path: '/memories/keepsakes/:id', summary: 'Keepsake with its export job (triggers processing if queued)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<{ id: string; kind: KeepsakeDto['kind']; title: string; template_key: string | null; config: string; export_job_id: string | null; result_media_id: string | null; created_at: number; updated_at: number }>(c.env, 'SELECT * FROM memory_keepsakes WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!row) throw notFound();
    const job = row.export_job_id ? await first<Record<string, unknown>>(c.env, 'SELECT * FROM memory_export_jobs WHERE id=? AND couple_id=?', row.export_job_id, c.get('coupleId')) : null;
    return c.json({ keepsake: { id: row.id, kind: row.kind, title: row.title, templateKey: row.template_key, config: JSON.parse(row.config) as Record<string, unknown>, exportJobId: row.export_job_id, resultMediaId: row.result_media_id, createdAt: row.created_at, updatedAt: row.updated_at } satisfies KeepsakeDto, job: job ? exportJobDto(job as never) : null });
  });

  register(app, { method: 'delete', path: '/memories/keepsakes/:id', summary: 'Delete a keepsake record', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'DELETE FROM memory_keepsakes WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/memories/exports', summary: 'Export jobs with status, progress and result references', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT * FROM memory_export_jobs WHERE couple_id=? ORDER BY created_at DESC LIMIT 100', c.get('coupleId'));
    return c.json({ items: rows.map((r) => exportJobDto(r as never)) });
  });

  register(app, { method: 'get', path: '/memories/exports/:id', summary: 'Export job status', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM memory_export_jobs WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!row) throw notFound();
    return c.json(exportJobDto(row as never));
  });

  register(app, { method: 'post', path: '/memories/exports/:id/cancel', summary: 'Cancel a queued or processing export job', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<{ id: string; status: string }>(c.env, 'SELECT id,status FROM memory_export_jobs WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!row) throw notFound();
    if (['completed', 'failed', 'cancelled'].includes(row.status)) throw new ApiError(409, 'export_closed', 'This export already finished');
    await run(c.env, "UPDATE memory_export_jobs SET status='cancelled', updated_at=? WHERE id=?", Date.now(), row.id);
    await publish(c.env, c.get('coupleId'), 'memory.export.updated', c.get('userId'), { jobId: row.id, status: 'cancelled' });
    return c.json(exportJobDto((await first<Record<string, unknown>>(c.env, 'SELECT * FROM memory_export_jobs WHERE id=?', row.id))! as never));
  });

  register(app, { method: 'post', path: '/memories/exports/:id/retry', summary: 'Retry a failed or device-pending export job', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<{ id: string; status: string }>(c.env, 'SELECT id,status FROM memory_export_jobs WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!row) throw notFound();
    if (row.status === 'completed') return c.json(exportJobDto((await first<Record<string, unknown>>(c.env, 'SELECT * FROM memory_export_jobs WHERE id=?', row.id))! as never));
    await run(c.env, "UPDATE memory_export_jobs SET status='queued', error=NULL, progress=0, updated_at=? WHERE id=?", Date.now(), row.id);
    const processed = await processExportJob(c.env, row.id);
    return c.json(exportJobDto((processed ?? await first<Record<string, unknown>>(c.env, 'SELECT * FROM memory_export_jobs WHERE id=?', row.id))! as never));
  });

  register(app, { method: 'post', path: '/memories/exports/:id/complete', summary: 'Upload or attach a device-rendered artifact and complete an export job', auth: 'couple', body: exportCompleteSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, exportCompleteSchema);
    const row = await first<{ id: string; status: string; kind: string; ref_id: string | null; format: string }>(c.env, 'SELECT id,status,kind,ref_id,format FROM memory_export_jobs WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!row) throw notFound();
    if (row.status === 'cancelled') throw new ApiError(409, 'export_closed', 'This export was cancelled');
    if (input.mediaId) {
      const media = await getMediaRow(c.env, input.mediaId);
      if (!media || media.couple_id !== c.get('coupleId') || media.status !== 'available' || (media.owner_id !== c.get('userId') && media.visibility !== 'couple')) throw new ApiError(400, 'invalid_media', 'Upload the rendered file first');
      await run(c.env, 'UPDATE media_assets SET visibility=\'couple\' WHERE id=?', media.id);
    }
    const now = Date.now();
    await run(c.env, "UPDATE memory_export_jobs SET status='completed', progress=100, result_media_id=COALESCE(?,result_media_id), result_payload=COALESCE(?,result_payload), completed_at=?, updated_at=?, error=NULL WHERE id=?",
      input.mediaId ?? null, input.resultPayload ? JSON.stringify(input.resultPayload) : null, now, now, row.id);
    if (row.kind === 'keepsake' && row.ref_id) {
      await run(c.env, 'UPDATE memory_keepsakes SET result_media_id=COALESCE(?,result_media_id), updated_at=? WHERE id=?', input.mediaId ?? null, now, row.ref_id);
    }
    if (row.kind === 'film_export' && row.ref_id) {
      await run(c.env, "UPDATE memory_films SET status='exported', updated_at=? WHERE id=?", now, row.ref_id);
    }
    await track(c.env, 'memory_export_completed', c.get('userId'), c.get('coupleId'));
    await publish(c.env, c.get('coupleId'), 'memory.export.updated', c.get('userId'), { jobId: row.id, status: 'completed' });
    return c.json(exportJobDto((await first<Record<string, unknown>>(c.env, 'SELECT * FROM memory_export_jobs WHERE id=?', row.id))! as never));
  });
}

export function memoriesCrudRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Single memory CRUD (dynamic routes last) ------ */
  register(app, { method: 'post', path: '/memories', summary: 'Create a memory (draft or active) with media, tags, location, album/scrapbook links and visibility', auth: 'couple', body: memoryCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, memoryCreateSchema);
    return createMemoryFor(c, input);
  });

  register(app, { method: 'get', path: '/memories/:id', summary: 'Read one authorized memory', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    return c.json(await accessibleMemory(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId')));
  });

  register(app, { method: 'patch', path: '/memories/:id', summary: 'Edit your memory with optional optimistic version check; sharing changes are explicit', auth: 'couple', body: memoryUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, memoryUpdateSchema);
    const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const row = await memoryRowForUser(c.env, c.req.param('id')!, coupleId, userId);
    if (!row) throw notFound();
    if (row.author_id !== userId) throw new ApiError(403, 'forbidden', 'Only the author can edit this memory');
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This memory changed on another device. Refresh and try again.');
    if (input.timezone && !timezoneValid(input.timezone)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
    if (input.milestoneId) {
      const milestone = await first(c.env, 'SELECT id FROM relationship_milestones WHERE id=? AND couple_id=? AND deleted_at IS NULL', input.milestoneId, coupleId);
      if (!milestone) throw new ApiError(400, 'validation_failed', 'That milestone is not available');
    }
    if (input.coverMediaId) {
      const media = await getMediaRow(c.env, input.coverMediaId);
      if (!media || media.couple_id !== coupleId || media.status !== 'available' || (media.owner_id !== userId && media.visibility !== 'couple')) throw new ApiError(400, 'invalid_media', 'That cover is not available');
    }
    if (input.albumIds) {
      for (const albumId of input.albumIds) {
        const album = await first<{ visibility: string; owner_id: string | null }>(c.env, 'SELECT visibility,owner_id FROM memory_albums WHERE id=? AND couple_id=? AND deleted_at IS NULL', albumId, coupleId);
        if (!album || (album.visibility === 'private' && album.owner_id !== userId)) throw new ApiError(400, 'validation_failed', 'That album is not available');
      }
    }
    if (input.scrapbookIds) {
      for (const scrapbookId of input.scrapbookIds) {
        const book = await first<{ visibility: string; owner_id: string | null }>(c.env, 'SELECT visibility,owner_id FROM scrapbooks WHERE id=? AND couple_id=? AND deleted_at IS NULL', scrapbookId, coupleId);
        if (!book || (book.visibility === 'private' && book.owner_id !== userId)) throw new ApiError(400, 'validation_failed', 'That scrapbook is not available');
      }
    }
    const nextVisibility = input.status === 'draft' ? 'private' : (input.visibility ?? row.visibility);
    const now = Date.now();
    const sets: string[] = []; const args: unknown[] = [];
    const field = (col: string, value: unknown) => { sets.push(`${col}=?`); args.push(value); };
    if (input.title !== undefined) field('title', input.title);
    if (input.description !== undefined) field('description', input.description ?? null);
    if (input.personalNotes !== undefined) field('personal_notes', input.personalNotes ?? null);
    if (input.happenedOn !== undefined) field('happened_on', input.happenedOn);
    if (input.happenedAt !== undefined) field('happened_at', input.happenedAt ?? null);
    if (input.timezone !== undefined) field('timezone', input.timezone);
    if (input.category !== undefined) field('category', input.category);
    if (input.status !== undefined) field('status', input.status);
    if (input.visibility !== undefined || input.status === 'draft') field('visibility', nextVisibility);
    if (input.coverMediaId !== undefined) field('cover_media_id', input.coverMediaId ?? null);
    if (input.milestoneId !== undefined) field('milestone_id', input.milestoneId ?? null);
    if (input.isFirst !== undefined) field('is_first', input.isFirst ? 1 : 0);
    if (input.isFavorite !== undefined) field('is_favorite', input.isFavorite ? 1 : 0);
    sets.push('version=version+1', 'updated_at=?'); args.push(now);
    await run(c.env, `UPDATE memories SET ${sets.join(',')} WHERE id=? AND couple_id=?`, ...args, row.id, coupleId);
    // Relations.
    if (input.tags !== undefined) await syncMemoryTags(c.env, coupleId, row.id, input.tags);
    if (input.media !== undefined) await syncMemoryMedia(c.env, { memoryId: row.id, coupleId, authorId: userId, visibility: nextVisibility, media: input.media });
    if (input.location !== undefined) await syncMemoryLocation(c.env, { memoryId: row.id, coupleId, location: input.location });
    if (input.albumIds !== undefined) {
      const mediaIds = (await all<{ media_id: string }>(c.env, 'SELECT media_id FROM memory_media WHERE memory_id=?', row.id)).map((m) => m.media_id);
      await syncMemoryAlbums(c.env, coupleId, userId, row.id, input.albumIds, mediaIds, nextVisibility);
    }
    if (input.scrapbookIds !== undefined) {
      await run(c.env, 'DELETE FROM scrapbook_memory_links WHERE memory_id=?', row.id);
      for (const scrapbookId of input.scrapbookIds) {
        await run(c.env, 'INSERT OR IGNORE INTO scrapbook_memory_links (scrapbook_id,memory_id,created_at) VALUES (?,?,?)', scrapbookId, row.id, now);
        await run(c.env, "INSERT OR IGNORE INTO media_references (id,media_id,couple_id,ref_type,ref_id,owner_id,created_at) SELECT ?,mm.media_id,?, 'scrapbook',?,?,? FROM memory_media mm WHERE mm.memory_id=?", uid(), coupleId, scrapbookId, userId, now, row.id);
      }
    }
    if (input.milestoneId !== undefined) {
      await run(c.env, 'DELETE FROM memory_milestones WHERE memory_id=?', row.id);
      if (input.milestoneId) await run(c.env, 'INSERT OR IGNORE INTO memory_milestones (memory_id,milestone_id,created_at) VALUES (?,?,?)', row.id, input.milestoneId, now);
    }
    if (nextVisibility !== row.visibility) {
      if (nextVisibility === 'private') {
        // Never leave a now-private memory displayed in shared frames or the garden.
        await clearSharingDisplays(c.env, coupleId, row.id, now);
        await recordMemoryShare(c, row.id, 'unshared');
        await publish(c.env, coupleId, 'memory.sharing.revoked', userId, { memoryId: row.id });
      } else {
        await recordMemoryShare(c, row.id, 'shared');
        if (c.get('partnerId')) await notifyMemory(c.env, { userId: c.get('partnerId'), coupleId, category: 'new_memory', route: `/memories/memory?id=${row.id}` });
      }
      const mediaIds = await all<{ media_id: string }>(c.env, 'SELECT media_id FROM memory_media WHERE memory_id=?', row.id);
      for (const m of mediaIds) await recomputeMediaAccess(c.env, m.media_id);
    }
    await reindexMemorySearch(c.env, row.id);
    const updated = await accessibleMemory(c.env, row.id, coupleId, userId);
    await track(c.env, 'memory_updated', userId, coupleId);
    await publish(c.env, coupleId, 'memory.updated', userId, { memoryId: row.id, visibility: updated.visibility });
    return c.json(updated);
  });

  register(app, { method: 'delete', path: '/memories/:id', summary: 'Delete your own memory (soft delete; original media is preserved)', auth: 'couple', body: z.object({ confirm: z.literal('DELETE') }) }, requireUser, requireCouple(), async (c) => {
    await readBody(c, z.object({ confirm: z.literal('DELETE') }));
    const row = await memoryRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    if (row.author_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the author can delete this memory');
    const now = Date.now();
    await run(c.env, 'UPDATE memories SET deleted_at=?, updated_at=?, version=version+1 WHERE id=? AND couple_id=?', now, now, row.id, c.get('coupleId'));
    // Remove only this memory's references; underlying files stay owned by the author.
    await run(c.env, 'DELETE FROM media_references WHERE ref_type=? AND ref_id=?', 'memory', row.id);
    await run(c.env, 'DELETE FROM memory_album_items WHERE memory_id=?', row.id);
    await run(c.env, 'DELETE FROM scrapbook_memory_links WHERE memory_id=?', row.id);
    await clearSharingDisplays(c.env, c.get('coupleId'), row.id, now);
    await removeMemorySearchIndex(c.env, row.id);
    const mediaIds = await all<{ media_id: string }>(c.env, 'SELECT media_id FROM memory_media WHERE memory_id=?', row.id);
    for (const m of mediaIds) await recomputeMediaAccess(c.env, m.media_id);
    await recordMemoryShare(c, row.id, 'deleted');
    await track(c.env, 'memory_deleted', c.get('userId'), c.get('coupleId'));
    await publish(c.env, c.get('coupleId'), 'memory.deleted', c.get('userId'), { memoryId: row.id });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/memories/:id/restore', summary: 'Restore a deleted memory you authored', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<MemoryRow>(c.env, 'SELECT * FROM memories WHERE id=? AND couple_id=? AND author_id=? AND deleted_at IS NOT NULL', c.req.param('id'), c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    await run(c.env, 'UPDATE memories SET deleted_at=NULL, updated_at=?, version=version+1 WHERE id=?', Date.now(), row.id);
    const mediaIds = await all<{ media_id: string }>(c.env, 'SELECT media_id FROM memory_media WHERE memory_id=?', row.id);
    for (const m of mediaIds) {
      await run(c.env, 'INSERT OR IGNORE INTO media_references (id,media_id,couple_id,ref_type,ref_id,owner_id,created_at) VALUES (?,?,?,?,?,?,?)', uid(), m.media_id, c.get('coupleId'), 'memory', row.id, row.author_id, Date.now());
      await recomputeMediaAccess(c.env, m.media_id);
    }
    await reindexMemorySearch(c.env, row.id);
    return c.json(await accessibleMemory(c.env, row.id, c.get('coupleId'), c.get('userId')));
  });

  register(app, { method: 'post', path: '/memories/:id/favorite', summary: 'Favorite a memory for yourself', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await memoryRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    await run(c.env, 'INSERT OR IGNORE INTO memory_favorites (user_id,memory_id,created_at) VALUES (?,?,?)', c.get('userId'), row.id, Date.now());
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/memories/:id/favorite', summary: 'Remove a memory favorite', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    await run(c.env, 'DELETE FROM memory_favorites WHERE user_id=? AND memory_id=?', c.get('userId'), c.req.param('id')!);
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/memories/:id/revoke-sharing', summary: 'Revoke sharing of a memory immediately (returns it to private and clears displays)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await memoryRowForUser(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    if (row.author_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the author can revoke sharing');
    if (row.visibility === 'private') return c.body(null, 204);
    const now = Date.now();
    await run(c.env, "UPDATE memories SET visibility='private', updated_at=?, version=version+1 WHERE id=? AND couple_id=?", now, row.id, c.get('coupleId'));
    await run(c.env, "UPDATE memory_visibility SET visibility='private', updated_by=?, updated_at=? WHERE memory_id=?", c.get('userId'), now, row.id);
    await clearSharingDisplays(c.env, c.get('coupleId'), row.id, now);
    await run(c.env, 'DELETE FROM media_references WHERE ref_type=? AND ref_id=?', 'memory', row.id);
    const mediaIds = await all<{ media_id: string }>(c.env, 'SELECT media_id FROM memory_media WHERE memory_id=?', row.id);
    for (const m of mediaIds) await recomputeMediaAccess(c.env, m.media_id);
    await reindexMemorySearch(c.env, row.id);
    await recordMemoryShare(c, row.id, 'revoked');
    await publish(c.env, c.get('coupleId'), 'memory.sharing.revoked', c.get('userId'), { memoryId: row.id });
    await track(c.env, 'memory_sharing_revoked', c.get('userId'), c.get('coupleId'));
    return c.json(await accessibleMemory(c.env, row.id, c.get('coupleId'), c.get('userId')));
  });
}

/* ------------------------------------------------------------------------------------------------------------
 * Local route helpers
 * ---------------------------------------------------------------------------------------------------------- */

async function addMilestoneMediaReference(env: Env, mediaId: string, coupleId: string, milestoneId: string, userId: string): Promise<void> {
  const { addMediaReference } = await import('../lib/memories');
  await addMediaReference(env, { mediaId, coupleId, refType: 'milestone', refId: milestoneId, ownerId: userId });
}

/**
 * Clears frames and garden links for a memory that is becoming private/deleted, and removes their media
 * references so a frame can no longer keep a private file couple-visible.
 */
async function clearSharingDisplays(env: Env, coupleId: string, memoryId: string, now: number): Promise<void> {
  const frames = await all<{ id: string; media_id: string | null }>(env, 'SELECT id,media_id FROM memory_wall_frames WHERE couple_id=? AND memory_id=?', coupleId, memoryId);
  if (frames.length) {
    await run(env, 'UPDATE memory_wall_frames SET memory_id=NULL, media_id=NULL, caption=NULL, updated_at=? WHERE couple_id=? AND memory_id=?', now, coupleId, memoryId);
    for (const frame of frames) {
      await run(env, "DELETE FROM media_references WHERE ref_type='frame' AND ref_id=?", frame.id);
      if (frame.media_id) await recomputeMediaAccess(env, frame.media_id);
    }
  }
  await run(env, 'UPDATE memory_garden_plants SET memory_id=NULL, updated_at=? WHERE couple_id=? AND memory_id=?', now, coupleId, memoryId);
}

async function recordMemoryShare(c: Context<AppEnv>, memoryId: string, action: string): Promise<void> {
  const { recordSharingEvent } = await import('../lib/memories');
  await recordSharingEvent(c.env, { coupleId: c.get('coupleId'), actorId: c.get('userId'), resourceType: 'memory', resourceId: memoryId, action });
}

async function createMemoryFor(c: Context<AppEnv>, input: z.infer<typeof memoryCreateSchema>) {
  const userId = c.get('userId'); const coupleId = c.get('coupleId');
  if (!timezoneValid(input.timezone ?? 'UTC')) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
  // Validate related resources before inserting anything.
  for (const item of input.media) {
    const asset = await getMediaRow(c.env, item.mediaId);
    if (!asset || asset.couple_id !== coupleId || asset.status !== 'available') throw new ApiError(400, 'invalid_media', 'Upload the file to your private space first');
    if (asset.owner_id !== userId && asset.visibility !== 'couple') throw new ApiError(400, 'invalid_media', 'You cannot attach a private file uploaded by someone else');
  }
  if (input.coverMediaId) {
    const asset = await getMediaRow(c.env, input.coverMediaId);
    if (!asset || asset.couple_id !== coupleId || asset.status !== 'available' || (asset.owner_id !== userId && asset.visibility !== 'couple')) throw new ApiError(400, 'invalid_media', 'That cover is not available');
  }
  if (input.milestoneId) {
    const milestone = await first(c.env, 'SELECT id FROM relationship_milestones WHERE id=? AND couple_id=? AND deleted_at IS NULL', input.milestoneId, coupleId);
    if (!milestone) throw new ApiError(400, 'validation_failed', 'That milestone is not available');
  }
  for (const albumId of input.albumIds) {
    const album = await first<{ visibility: string; owner_id: string | null }>(c.env, 'SELECT visibility,owner_id FROM memory_albums WHERE id=? AND couple_id=? AND deleted_at IS NULL', albumId, coupleId);
    if (!album || (album.visibility === 'private' && album.owner_id !== userId)) throw new ApiError(400, 'validation_failed', 'That album is not available');
  }
  for (const scrapbookId of input.scrapbookIds) {
    const book = await first<{ visibility: string; owner_id: string | null }>(c.env, 'SELECT visibility,owner_id FROM scrapbooks WHERE id=? AND couple_id=? AND deleted_at IS NULL', scrapbookId, coupleId);
    if (!book || (book.visibility === 'private' && book.owner_id !== userId)) throw new ApiError(400, 'validation_failed', 'That scrapbook is not available');
  }
  const status = input.status ?? 'active';
  const visibility = status === 'draft' ? 'private' : (input.visibility ?? 'private');
  const id = uid(); const now = Date.now();
  const mediaIds = input.media.map((m) => m.mediaId);
  const cover = input.coverMediaId ?? mediaIds[0] ?? null;
  await run(c.env, `INSERT INTO memories (id,couple_id,author_id,title,note,happened_on,media_id,created_at,updated_at,description,personal_notes,happened_at,timezone,category,visibility,status,is_favorite,is_first,cover_media_id,milestone_id,version,search_text)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,'')`,
    id, coupleId, userId, input.title, null, input.happenedOn, cover, now, now, input.description ?? null, input.personalNotes ?? null, input.happenedAt ?? null,
    input.timezone ?? 'UTC', input.category, visibility, status, input.isFavorite ? 1 : 0, input.isFirst ? 1 : 0, cover, input.milestoneId ?? null);
  await run(c.env, 'INSERT INTO memory_visibility (memory_id,owner_id,visibility,can_export,updated_by,updated_at) VALUES (?,?,?,1,?,?)', id, userId, visibility, userId, now);
  await syncMemoryTags(c.env, coupleId, id, input.tags);
  await syncMemoryMedia(c.env, { memoryId: id, coupleId, authorId: userId, visibility, media: input.media });
  await syncMemoryLocation(c.env, { memoryId: id, coupleId, location: input.location });
  await syncMemoryAlbums(c.env, coupleId, userId, id, input.albumIds, mediaIds, visibility);
  for (const scrapbookId of input.scrapbookIds) {
    await run(c.env, 'INSERT OR IGNORE INTO scrapbook_memory_links (scrapbook_id,memory_id,created_at) VALUES (?,?,?)', scrapbookId, id, now);
    for (const mediaId of mediaIds) {
      await run(c.env, "INSERT OR IGNORE INTO media_references (id,media_id,couple_id,ref_type,ref_id,owner_id,created_at) VALUES (?,?,?,'scrapbook',?,?,?)", uid(), mediaId, coupleId, scrapbookId, userId, now);
    }
  }
  if (input.milestoneId) await run(c.env, 'INSERT OR IGNORE INTO memory_milestones (memory_id,milestone_id,created_at) VALUES (?,?,?)', id, input.milestoneId, now);
  await reindexMemorySearch(c.env, id);
  if (visibility === 'shared' && status === 'active') {
    await recordMemoryShare(c, id, 'shared');
    if (c.get('partnerId')) await notifyMemory(c.env, { userId: c.get('partnerId'), coupleId, category: 'new_memory', route: `/memories/memory?id=${id}` });
  }
  await track(c.env, 'memory_created', userId, coupleId);
  await publish(c.env, coupleId, 'memory.created', userId, { memoryId: id, visibility });
  return c.json(await accessibleMemory(c.env, id, coupleId, userId), 201);
}

async function latestPresentation(env: Env, coupleId: string): Promise<AnniversaryPresentationDto | null> {
  const row = await first<{ id: string; title: string; subtitle: string | null; anniversary_id: string | null; event_date: string | null; theme_key: string; cover_media_id: string | null; items: string; status: string; created_at: number; updated_at: number }>(env,
    'SELECT id,title,subtitle,anniversary_id,event_date,theme_key,cover_media_id,items,status,created_at,updated_at FROM anniversary_presentations WHERE couple_id=? ORDER BY updated_at DESC LIMIT 1', coupleId);
  if (!row) return null;
  return {
    id: row.id, title: row.title, subtitle: row.subtitle, anniversaryId: row.anniversary_id, eventDate: row.event_date, themeKey: row.theme_key,
    coverMediaId: row.cover_media_id, items: JSON.parse(row.items) as AnniversaryPresentationDto['items'], status: row.status as AnniversaryPresentationDto['status'],
    updatedAt: row.updated_at, createdAt: row.created_at,
  };
}

async function recapCandidates(env: Env, coupleId: string, userId: string, year: number): Promise<AnnualRecapCandidateDto[]> {
  const start = `${year}-01-01`; const end = `${year}-12-31`;
  const [memories, milestones, travel, scrapbooks, albums] = await Promise.all([
    all<{ id: string; title: string; happened_on: string; description: string | null; cover_media_id: string | null; media_id: string | null }>(env,
      "SELECT id,title,happened_on,description,cover_media_id,media_id FROM memories WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND visibility='shared' AND happened_on BETWEEN ? AND ? ORDER BY happened_on DESC", coupleId, start, end),
    all<{ id: string; title: string; happened_on: string; category: string }>(env,
      'SELECT id,title,happened_on,category FROM relationship_milestones WHERE couple_id=? AND deleted_at IS NULL AND is_visible=1 AND happened_on BETWEEN ? AND ? ORDER BY happened_on', coupleId, start, end),
    all<{ id: string; title: string; destination: string; start_date: string | null; end_date: string | null; cover_media_id: string | null }>(env,
      "SELECT id,title,destination,start_date,end_date,cover_media_id FROM travel_collections WHERE couple_id=? AND status='active' AND (COALESCE(start_date, strftime('%Y-%m-%d', created_at/1000, 'unixepoch')) BETWEEN ? AND ? OR strftime('%Y', created_at/1000, 'unixepoch')=?)", coupleId, start, end, String(year)),
    all<{ id: string; title: string; updated_at: number }>(env,
      "SELECT id,title,updated_at FROM scrapbooks WHERE couple_id=? AND deleted_at IS NULL AND status='published' AND (visibility='shared' OR owner_id=?) AND strftime('%Y', updated_at/1000, 'unixepoch')=? ORDER BY updated_at DESC", coupleId, userId, String(year)),
    all<{ id: string; name: string; updated_at: number }>(env,
      "SELECT id,name,updated_at FROM memory_albums WHERE couple_id=? AND deleted_at IS NULL AND status='active' AND visibility='shared' AND strftime('%Y', updated_at/1000, 'unixepoch')=?", coupleId, String(year)),
  ]);
  const out: AnnualRecapCandidateDto[] = [];
  for (const m of memories) out.push({ type: 'memory', refId: m.id, title: m.title, subtitle: 'Shared memory', date: m.happened_on, mediaId: m.cover_media_id ?? m.media_id, eligible: true, reason: null });
  for (const m of milestones) out.push({ type: 'milestone', refId: m.id, title: m.title, subtitle: m.category.replaceAll('_', ' '), date: m.happened_on, mediaId: null, eligible: true, reason: null });
  for (const t of travel) out.push({ type: 'travel', refId: t.id, title: t.title, subtitle: t.destination, date: t.start_date, mediaId: t.cover_media_id, eligible: true, reason: null });
  for (const s of scrapbooks) out.push({ type: 'scrapbook', refId: s.id, title: s.title, subtitle: 'Completed scrapbook', date: new Date(s.updated_at).toISOString().slice(0, 10), mediaId: null, eligible: true, reason: null });
  for (const a of albums) out.push({ type: 'album', refId: a.id, title: a.name, subtitle: 'Shared album', date: new Date(a.updated_at).toISOString().slice(0, 10), mediaId: null, eligible: true, reason: null });
  return out;
}

function toRecap(row: Record<string, unknown>): AnnualRecapDto {
  return {
    id: String(row.id), year: Number(row.year), title: String(row.title), note: (row.note as string | null) ?? null,
    message: (row.message as string | null) ?? null, hopes: (row.hopes as string | null) ?? null, status: String(row.status) as AnnualRecapDto['status'],
    items: JSON.parse(String(row.items ?? '[]')) as AnnualRecapItemDto[], createdAt: Number(row.created_at), updatedAt: Number(row.updated_at),
    publishedAt: (row.published_at as number | null) ?? null,
  };
}

async function validateFilmItemMedia(env: Env, coupleId: string, userId: string, input: z.infer<typeof filmItemSchema>) {
  if (input.mediaId) {
    const media = await getMediaRow(env, input.mediaId);
    if (!media || media.couple_id !== coupleId || media.status !== 'available' || (media.owner_id !== userId && media.visibility !== 'couple')) throw new ApiError(400, 'invalid_media', 'That media is not available');
  }
  if (input.memoryId) {
    const row = await memoryRowForUser(env, input.memoryId, coupleId, userId);
    if (!row) throw new ApiError(400, 'validation_failed', 'That memory is not available');
  }
}

async function insertFilmItem(env: Env, filmId: string, coupleId: string, position: number, item: z.infer<typeof filmItemSchema>, userId: string) {
  if (item.mediaId) {
    const media = await getMediaRow(env, item.mediaId);
    if (!media || media.couple_id !== coupleId || media.status !== 'available' || (media.owner_id !== userId && media.visibility !== 'couple')) throw new ApiError(400, 'invalid_media', 'That media is not available');
  }
  if (item.memoryId) {
    const memory = await memoryRowForUser(env, item.memoryId, coupleId, userId);
    if (!memory) throw new ApiError(400, 'validation_failed', 'That memory is not available');
  }
  await run(env, `INSERT INTO memory_film_items (id,film_id,couple_id,position,kind,media_id,memory_id,title,body,caption,date,duration_ms,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    uid(), filmId, coupleId, position, item.kind, item.mediaId ?? null, item.memoryId ?? null, item.title ?? null, item.body ?? null, item.caption ?? null, item.date ?? null, item.durationMs ?? null, Date.now());
  void userId;
}

async function refreshFilmDuration(env: Env, filmId: string) {
  const film = await first<{ template_key: string; aspect_ratio: string }>(env, 'SELECT template_key,aspect_ratio FROM memory_films WHERE id=?', filmId);
  if (!film) return;
  const items = await all<{ id: string; kind: 'photo' | 'video' | 'title' | 'text' | 'date' | 'voice'; media_id: string | null; title: string | null; caption: string | null; duration_ms: number | null }>(env,
    'SELECT id,kind,media_id,title,caption,duration_ms FROM memory_film_items WHERE film_id=? ORDER BY position', filmId);
  const template = filmTemplates.find((t) => t.key === film.template_key) ?? filmTemplates[0]!;
  const timeline = buildFilmTimeline(template, items.map((i) => ({ id: i.id, kind: i.kind, mediaId: i.media_id, title: i.title ?? i.caption, caption: i.caption, durationMs: i.duration_ms })), film.aspect_ratio);
  await run(env, 'UPDATE memory_films SET duration_ms=?, updated_at=? WHERE id=?', timeline.totalDurationMs, Date.now(), filmId);
}

async function filmDto(env: Env, row: Record<string, unknown>, withTimeline = false) {
  const items = await all<{ id: string; position: number; kind: 'photo' | 'video' | 'title' | 'text' | 'date' | 'voice'; media_id: string | null; memory_id: string | null; title: string | null; body: string | null; caption: string | null; date: string | null; duration_ms: number | null; pan_zoom: string | null; transition: string | null }>(env,
    'SELECT id,position,kind,media_id,memory_id,title,body,caption,date,duration_ms,pan_zoom,transition FROM memory_film_items WHERE film_id=? ORDER BY position', String(row.id));
  const template = filmTemplates.find((t) => t.key === String(row.template_key)) ?? filmTemplates[0]!;
  const timeline = buildFilmTimeline(template, items.map((i) => ({ id: i.id, kind: i.kind, mediaId: i.media_id, title: i.title ?? i.caption, caption: i.caption, durationMs: i.duration_ms })), String(row.aspect_ratio)) as FilmTimelineDto;
  return {
    id: String(row.id), title: String(row.title), templateKey: String(row.template_key), themeKey: String(row.theme_key),
    aspectRatio: String(row.aspect_ratio) as '16:9' | '9:16' | '1:1' | '4:5', transitionStyle: String(row.transition_style),
    durationMs: Number(row.duration_ms ?? timeline.totalDurationMs), audioMediaId: (row.audio_media_id as string | null) ?? null, status: String(row.status),
    items: items.map((i) => ({ id: i.id, position: i.position, kind: i.kind, mediaId: i.media_id, memoryId: i.memory_id, title: i.title, body: i.body, caption: i.caption, date: i.date, durationMs: i.duration_ms, panZoom: i.pan_zoom, transition: i.transition })),
    ...(withTimeline ? { timeline } : {}), createdAt: Number(row.created_at), updatedAt: Number(row.updated_at),
  };
}

export const _pageLimit = MAX_PAGE_ELEMENTS;
export const _isoCheck = isValidIsoDate;
export const _norm = normalizeSearchText;
export const _memoryRef = { removeMediaReference, syncMemoryMedia, fetchMediaWithFavorite, removeMemorySearchIndex, recordConnectionEvent, memoryPreferences, run } as const;
export type { MemoryDto, MilestoneDto, TravelCollectionDto, WeddingBookDto, MemoryExportJobDto };
