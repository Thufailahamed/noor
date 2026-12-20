/**
 * Phase 9 widget API.
 *
 * Widgets never get their own copy of feature data. A snapshot is assembled on request by calling
 * the existing feature routes *as the user* (internal sub-requests through the same Hono app), so
 * every authorization, redaction and sharing rule those routes enforce applies unchanged. Widget
 * actions reuse the same routes for writes (pet care, task completion, gestures, reactions).
 *
 * Native extensions authenticate with a scoped widget credential (`Authorization: Widget <token>`),
 * which only works on /widgets/snapshots and /widgets/actions, is bound to the issuing session
 * family (logout or logout-all invalidates it) and is re-checked against couple membership on
 * every request (unlinking invalidates it).
 */
import {
  ACTION_MAX_AGE_MS, CONFIG_SCHEMA_VERSION, EXPIRY_POLICIES, SNAPSHOT_SCHEMA_VERSION, WIDGET_DEFINITIONS, WIDGET_THEMES, definitionFor,
  displayStrokes, elapsed, entitledTheme, mergePrivacy, petPose, privacyStateFor, resolveTheme, spouseLabel, supportsSize,
  widgetActionSchema, widgetConfigurationInputSchema, widgetConfigurationUpdateSchema, widgetLink, widgetPrivacyUpdateSchema,
  type SnapshotAction, type SnapshotData, type SnapshotState, type WidgetActionInput, type WidgetActionReceipt, type WidgetActionStatus,
  type WidgetConfigurationDto, type WidgetKind, type WidgetPrivacy, type WidgetSnapshot,
} from '@noor-together/widgets';
import type { Context, Hono, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { newToken, sha256 } from '../auth/crypto';
import { requireUser } from '../auth/session';
import type { AppEnv } from '../env';
import { membershipOf, publish } from '../lib/couple';
import { all, audit, first, run, track, uid } from '../lib/db';
import { entitlementsFor } from '../lib/entitlements';
import { ApiError, limit, notFound, readBody, validate } from '../lib/http';
import { PREFIX, register } from '../lib/router';
import { permit } from './admin';

const CREDENTIAL_TTL_MS = 30 * 86_400_000;
const MAX_CONFIGS = 40;

type C = Context<AppEnv>;
const viaWidget = new WeakSet<Request>();

/* ------------------------------------------------------------------ auth ------------------------------------------------------------------ */

/** Accepts a normal app session or a scoped widget credential. */
const widgetOrUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = c.req.header('authorization')?.match(/^Widget (nwt_[\w-]{20,120})$/)?.[1];
  if (!token) return requireUser(c, next);
  const unauthorized = new ApiError(401, 'widget_credential_invalid', 'Open NOOR Together to refresh this widget');
  const now = Date.now();
  const row = await first<{ id: string; user_id: string; family_id: string; couple_id: string | null }>(c.env,
    `SELECT w.id,w.user_id,w.family_id,w.couple_id FROM widget_credentials w JOIN users u ON u.id=w.user_id
     WHERE w.token_hash=? AND w.revoked_at IS NULL AND w.expires_at>? AND u.status='active'
       AND EXISTS (SELECT 1 FROM user_sessions s WHERE s.family_id=w.family_id AND s.revoked_at IS NULL AND s.refresh_expires_at>?)`,
    await sha256(token), now, now);
  if (!row) throw unauthorized;
  // Unlinking or joining another couple invalidates the credential immediately.
  const m = await membershipOf(c.env, row.user_id);
  if ((m?.coupleId ?? null) !== row.couple_id) {
    await run(c.env, 'UPDATE widget_credentials SET revoked_at=? WHERE id=?', now, row.id);
    throw unauthorized;
  }
  await limit(c.env.API_LIMITER, 'widget:' + row.user_id);
  c.executionCtx.waitUntil(run(c.env, 'UPDATE widget_credentials SET last_used_at=? WHERE id=?', now, row.id).then(() => undefined));
  c.set('userId', row.user_id);
  c.set('familyId', row.family_id);
  viaWidget.add(c.req.raw);
  await next();
};

/* ------------------------------------------------------------------ internal calls ------------------------------------------------------------------ */

interface Caller {
  get<T>(path: string): Promise<{ status: number; body: T | null }>;
  send<T>(method: 'POST' | 'PATCH' | 'PUT', path: string, body?: unknown): Promise<{ status: number; body: T | null }>;
  done(): Promise<void>;
}

/**
 * Calls existing feature routes as the signed-in user. With an app session the same bearer is
 * forwarded. With a widget credential a one-minute access-only session in the same family is
 * minted (no refresh capability) and deleted afterwards.
 */
async function callerFor(app: Hono<AppEnv>, c: C): Promise<Caller> {
  let bearer = c.req.header('authorization')!;
  let ephemeral: string | null = null;
  if (viaWidget.has(c.req.raw)) {
    const token = newToken();
    const now = Date.now();
    ephemeral = uid();
    await run(c.env,
      'INSERT INTO user_sessions (id,user_id,family_id,access_hash,refresh_hash,access_expires_at,refresh_expires_at,created_at,rotated_at) VALUES (?,?,?,?,?,?,?,?,?)',
      ephemeral, c.get('userId'), c.get('familyId'), await sha256(token), await sha256(newToken()), now + 60_000, now, now, now);
    bearer = `Bearer ${token}`;
  }
  const ip = c.req.header('cf-connecting-ip') ?? 'widget';
  const exec = async <T>(method: string, path: string, body?: unknown) => {
    const headers: Record<string, string> = { authorization: bearer, 'cf-connecting-ip': ip };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await app.fetch(new Request(`http://internal${PREFIX}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), c.env, c.executionCtx);
    const text = await res.text();
    return { status: res.status, body: (text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null) as T | null };
  };
  return {
    get: (path) => exec('GET', path),
    send: (method, path, body) => exec(method, path, body),
    done: async () => { if (ephemeral) await run(c.env, 'DELETE FROM user_sessions WHERE id=?', ephemeral); },
  };
}

/* ------------------------------------------------------------------ configuration rows ------------------------------------------------------------------ */

interface ConfigRow {
  id: string; user_id: string; couple_id: string | null; kind: string; name: string; size: string; platform: string; theme_key: string;
  appearance: string; accent: string | null; options: string; schema_version: number; version: number; created_at: number; updated_at: number;
}
const toConfig = (r: ConfigRow): WidgetConfigurationDto => ({
  id: r.id, kind: r.kind as WidgetKind, name: r.name, size: r.size as WidgetConfigurationDto['size'], platform: r.platform as 'ios' | 'android',
  themeKey: r.theme_key, appearance: r.appearance as 'system', accent: r.accent, options: JSON.parse(r.options), schemaVersion: r.schema_version,
  version: r.version, createdAt: r.created_at, updatedAt: r.updated_at,
});

async function privacyOf(c: C, userId: string): Promise<WidgetPrivacy> {
  const row = await first<{ prefs: string }>(c.env, 'SELECT prefs FROM widget_privacy_preferences WHERE user_id=?', userId);
  return mergePrivacy(row ? JSON.parse(row.prefs) : null);
}

async function flags(c: C) {
  const rows = await all<{ kind: string; enabled: number; platforms: string; min_schema_version: number }>(c.env, 'SELECT kind,enabled,platforms,min_schema_version FROM widget_feature_flags');
  return new Map(rows.map((r) => [r.kind, { enabled: Boolean(r.enabled), platforms: JSON.parse(r.platforms) as string[], minSchema: r.min_schema_version }]));
}

/* ------------------------------------------------------------------ snapshot providers ------------------------------------------------------------------ */

interface ProviderContext {
  call: Caller; cfg: WidgetConfigurationDto; privacy: WidgetPrivacy; visible: boolean; partnerName: string | null; partnerId: string | null;
  coupleId: string | null; weddingDate: string | null; timeZone: string; userId: string;
}
interface ProviderResult { state: SnapshotState; data: SnapshotData | null; actions?: SnapshotAction[]; link?: string; revision?: string }

const truncate = (s: string | null | undefined, n: number) => (s ? (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s) : null);
const hourIn = (tz: string) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(new Date())) % 24;
const dayIn = (tz: string, at = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(at));

const providers: Partial<Record<WidgetKind, (p: ProviderContext) => Promise<ProviderResult>>> = {
  async 'our-pet'({ call, cfg, timeZone }) {
    const res = await call.get<{ revision: number; pet?: { name: string; species: 'snow'; nature: string; silk?: string; ribbon: boolean; born: number; actions: Record<string, number> }; today: Record<string, string[]>; now: number }>('/world');
    if (res.status !== 200 || !res.body) return { state: 'unavailable', data: null };
    const w = res.body;
    if (!w.pet) return { state: 'empty', data: { kind: 'our-pet', pet: null } };
    const stage = w.now - w.pet.born >= 30 * 86_400_000 ? 'Adult' : w.now - w.pet.born >= 7 * 86_400_000 ? 'Growing' : 'Young';
    const actions = (cfg.options.petActions ?? ['pet', 'feed', 'play']).map((care) => ({
      kind: 'pet.care' as const, label: care === 'pet' ? 'Pet' : care === 'feed' ? 'Feed' : 'Play', ref: 'world', expectedRevision: w.revision, params: { care },
    }));
    return {
      state: 'ready', revision: `world:${w.revision}`, actions,
      data: { kind: 'our-pet', pet: {
        name: w.pet.name, species: w.pet.species, pose: petPose(w.pet, w.now, hourIn(timeZone)), accessory: w.pet.ribbon ? `ribbon-${w.pet.silk ?? 'rose'}` : null,
        environment: cfg.options.environment ?? 'sunny-living-room', ageStage: stage, careToday: Object.values(w.today ?? {}).filter((x) => x.length).length,
      } },
    };
  },

  async 'love-notes'({ call, visible, privacy, partnerName, cfg }) {
    const res = await call.get<{ items: { id: string; title: string | null; body: string; stationeryKey: string | null; createdAt: number; openedAt: number | null }[] }>('/love-notes?box=inbox&limit=1');
    if (res.status !== 200 || !res.body) return { state: res.status === 403 ? 'needs_pairing' : 'unavailable', data: null };
    const n = res.body.items[0];
    if (!n) return { state: 'empty', data: { kind: 'love-notes', note: null } };
    return {
      state: 'ready', revision: `note:${n.id}:${n.openedAt ?? 0}`, link: widgetLink('/connect/received-letter', { id: n.id, cfg: cfg.id }),
      actions: visible ? [{ kind: 'note.react', label: 'Send love back', ref: n.id, params: { reaction: 'heart' } }] : [],
      data: { kind: 'love-notes', note: {
        id: n.id, sentAt: n.createdAt, opened: Boolean(n.openedAt), stationery: n.stationeryKey ?? cfg.options.stationery ?? 'minimal-ivory',
        title: visible ? truncate(n.title, 40) : null, excerpt: visible ? truncate(n.body, 160) : null, from: spouseLabel(partnerName, privacy),
      } },
    };
  },

  async 'love-canvas'({ call, visible, privacy, partnerName, userId, cfg }) {
    const res = await call.get<{ items: { id: string; authorId: string; status: string; strokes: { color: string; width: number; points: { x: number; y: number }[]; erase?: boolean }[]; background: string; width: number; height: number; createdAt: number }[] }>('/drawings');
    if (res.status !== 200 || !res.body) return { state: 'unavailable', data: null };
    const d = res.body.items.find((x) => x.authorId !== userId && x.status === 'sent');
    if (!d) return { state: 'empty', data: { kind: 'love-canvas', drawing: null }, link: widgetLink('/connect/drawing', { cfg: cfg.id }) };
    // Stored points are normalized 0..1; scale to the canvas so stroke widths keep their proportions.
    const pixel = d.strokes.map((s) => ({ ...s, points: s.points.map((p) => ({ x: p.x * d.width, y: p.y * d.height })) }));
    const display = visible ? displayStrokes(pixel, d.width, d.height) : { strokes: [], aspect: Math.round((d.width / d.height) * 1000) / 1000 };
    return {
      state: 'ready', revision: `drawing:${d.id}`, link: widgetLink('/connect/drawing', { id: d.id, cfg: cfg.id }),
      actions: [],
      data: { kind: 'love-canvas', drawing: { id: d.id, background: d.background, aspect: display.aspect, strokes: display.strokes, from: spouseLabel(partnerName, privacy), sentAt: d.createdAt } },
    };
  },

  async 'together-since'({ call, cfg, weddingDate }) {
    let since = weddingDate, label = 'Together since';
    if (cfg.options.anniversaryId) {
      const res = await call.get<{ dates: { id: string; kind: string; title: string; date: string; calendar: string; year: number | null }[] }>('/memories/anniversary');
      const d = res.body?.dates.find((x) => x.id === cfg.options.anniversaryId && x.calendar === 'gregorian' && x.year);
      if (d) { since = d.date; label = d.kind === 'nikah' ? 'Since our Nikah' : d.kind === 'wedding' ? 'Married since' : truncate(d.title, 30)!; }
    }
    if (!since || !elapsed(since, since)) return { state: 'needs_setup', data: { kind: 'together-since', together: null } };
    return { state: 'ready', revision: `since:${since}`, data: { kind: 'together-since', together: { since, label, caption: cfg.options.caption ?? null } } };
  },

  async 'thinking-of-you'({ call, cfg, partnerId, userId }) {
    if (!partnerId) return { state: 'needs_pairing', data: { kind: 'thinking-of-you', affection: { gestures: [], lastReceived: null } } };
    const [defs, recent] = await Promise.all([
      call.get<{ items: { key: string; name: string; illustrationKey: string }[] }>('/interactions/definitions'),
      call.get<{ items: { senderId: string; interactionKey: string; createdAt: number }[] }>('/interactions'),
    ]);
    const all_ = defs.body?.items ?? [];
    const wanted = cfg.options.gestureKeys?.length ? cfg.options.gestureKeys : ['thinking-of-you', 'hug-comfort', 'flower', 'smile'];
    const gestures = wanted.map((k) => all_.find((d) => d.key === k)).filter((d): d is NonNullable<typeof d> => Boolean(d)).slice(0, 4)
      .map((d) => ({ key: d.key, label: d.name, art: d.illustrationKey }));
    const last = (recent.body?.items ?? []).find((i) => i.senderId !== userId);
    return {
      state: 'ready', revision: `aff:${gestures.map((g) => g.key).join(',')}:${last?.createdAt ?? 0}`,
      actions: gestures.map((g) => ({ kind: 'affection.send' as const, label: g.label, ref: g.key })),
      data: { kind: 'thinking-of-you', affection: { gestures, lastReceived: last ? { label: all_.find((d) => d.key === last.interactionKey)?.name ?? 'A gesture', at: last.createdAt } : null } },
    };
  },

  async 'prayer-times'({ call }) {
    // The first read uses the person's own Salah time zone (not the profile one) to pick "today".
    type Times = { day: string; timeZone: string; method: string; times: Record<string, string>; notice: string | null };
    const first_ = await call.get<Times>('/deen/prayer/times');
    if (first_.status === 400) return { state: 'needs_setup', data: { kind: 'prayer-times', prayer: null } };
    if (first_.status !== 200 || !first_.body) return { state: 'unavailable', data: null };
    const next = (n: number) => new Date(Date.parse(`${first_.body!.day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
    const results = [first_, ...(await Promise.all([1, 2].map((n) => call.get<Times>(`/deen/prayer/times?day=${next(n)}`))))];
    const days = [first_.body.day];
    const order = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
    return {
      state: 'ready', revision: `prayer:${days[0]}:${first_.body.method}`,
      data: { kind: 'prayer-times', prayer: {
        timeZone: first_.body.timeZone, method: first_.body.method, location: null, notice: first_.body.notice,
        days: results.filter((r) => r.status === 200 && r.body).map((r) => ({ day: r.body!.day, times: order.filter((n) => r.body!.times[n]).map((name) => ({ name, at: r.body!.times[name]! })) })),
      } },
    };
  },

  async 'our-tasks'({ call, cfg, privacy }) {
    const q = new URLSearchParams({ view: 'today', limit: '8' });
    if (cfg.options.taskListId) q.set('listId', cfg.options.taskListId);
    if (!(cfg.options.includePersonalTasks && privacy.showPersonalTasks)) q.set('scope', 'shared');
    const res = await call.get<{ items: { id: string; title: string; scope: string; visibility: string; version: number; dueDate: string | null }[]; total: number }>(`/life/tasks?${q}`);
    if (res.status !== 200 || !res.body) return { state: 'unavailable', data: null };
    const items = res.body.items.slice(0, 6).map((t) => ({ id: t.id, title: truncate(t.title, 60)!, shared: t.scope === 'shared' && t.visibility === 'shared', version: t.version, due: t.dueDate }));
    return {
      state: items.length ? 'ready' : 'empty', revision: `tasks:${items.map((t) => `${t.id}.${t.version}`).join(',')}`,
      actions: items.map((t) => ({ kind: 'task.complete' as const, label: `Complete ${t.title}`, ref: t.id, expectedRevision: t.version })),
      data: { kind: 'our-tasks', tasks: { listName: null, items, openCount: res.body.total } },
    };
  },

  // NOOR Academy (Phase 10): the daily lesson pool is reviewed, non-sensitive content
  // by construction (see academy dailyLessonForDay); private progress is never included.
  async 'daily-lesson'({ call }) {
    const res = await call.get<{ lesson: { key: string; title: string; insight: string; minutes: number } }>(`/academy/daily?day=${dayIn('UTC')}`);
    if (res.status !== 200 || !res.body?.lesson) return { state: 'unavailable', data: null };
    const l = res.body.lesson;
    return {
      state: 'ready', revision: `daily-lesson:${l.key}`,
      data: { kind: 'daily-lesson', lesson: { key: l.key, title: truncate(l.title, 60)!, insight: truncate(l.insight, 160)!, minutes: l.minutes } },
    };
  },
};

async function accountScope(userId: string) {
  return (await sha256(`widget-scope:${userId}`)).slice(0, 16);
}

/* ------------------------------------------------------------------ action engine ------------------------------------------------------------------ */

/** Stable UUID for the world compare-and-swap request id, derived from the widget idempotency key. */
async function requestUuid(userId: string, key: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`widget-action:${userId}:${key}`)));
  const h = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

async function execute(call: Caller, input: WidgetActionInput, userId: string): Promise<{ status: WidgetActionStatus; message: string }> {
  const ok = (s: number) => s >= 200 && s < 300;
  switch (input.kind) {
    case 'pet.care': {
      const care = input.params?.care;
      if (!care || !['pet', 'feed', 'play'].includes(care) || input.ref !== 'world') return { status: 'rejected', message: 'Unsupported care action' };
      const requestId = await requestUuid(userId, input.idempotencyKey);
      // One retry on a stale revision: care actions commute, so re-reading the revision is safe.
      for (let attempt = 0; attempt < 2; attempt++) {
        const world = await call.get<{ revision: number; pet?: unknown }>('/world');
        if (!world.body?.pet) return { status: 'rejected', message: 'No companion yet' };
        const res = await call.send('POST', '/world', { revision: world.body.revision, requestId, action: { kind: care } });
        if (ok(res.status)) return { status: 'succeeded', message: care === 'feed' ? 'Fed' : care === 'play' ? 'Played' : 'Petted' };
        if (res.status !== 409) return { status: 'failed', message: 'Could not reach your companion' };
      }
      return { status: 'conflict', message: 'Your home changed. Try again.' };
    }
    case 'task.complete': {
      const res = await call.send('PATCH', `/life/tasks/${encodeURIComponent(input.ref)}`, { status: 'done', ...(input.expectedRevision !== undefined ? { baseVersion: input.expectedRevision } : {}) });
      if (ok(res.status)) return { status: 'succeeded', message: 'Done' };
      if (res.status === 409) {
        const fresh = await call.get<{ task: { status: string } }>(`/life/tasks/${encodeURIComponent(input.ref)}`);
        if (fresh.body?.task.status === 'done') return { status: 'succeeded', message: 'Already done' };
        return { status: 'conflict', message: 'This task changed on another device' };
      }
      return { status: res.status === 404 ? 'rejected' : 'failed', message: res.status === 404 ? 'Task not found' : 'Could not update task' };
    }
    case 'affection.send': {
      const res = await call.send('POST', '/interactions', { interactionKey: input.ref, homeVisible: true });
      if (ok(res.status)) return { status: 'succeeded', message: 'Sent' };
      return { status: res.status === 429 ? 'rejected' : res.status === 403 ? 'rejected' : 'failed', message: res.status === 429 ? 'Sent many already. Try later.' : 'Could not send' };
    }
    case 'note.react': {
      const res = await call.send('POST', `/love-notes/${encodeURIComponent(input.ref)}/reaction`, { reaction: ['heart', 'hug', 'thanks', 'smile'].includes(input.params?.reaction ?? '') ? input.params!.reaction : 'heart' });
      return ok(res.status) ? { status: 'succeeded', message: 'Sent' } : { status: res.status === 404 ? 'rejected' : 'failed', message: 'Could not react' };
    }
    case 'drawing.react':
      return { status: 'rejected', message: 'Open the app to reply to a drawing' };
  }
}

/* ------------------------------------------------------------------ routes ------------------------------------------------------------------ */

export function widgetRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/widgets/catalog', summary: 'Widget registry, theme collections and rollout flags', auth: 'user' }, requireUser, async (c) => {
    const [f, entitlements] = await Promise.all([flags(c), entitlementsFor(c.env, c.get('userId'))]);
    return c.json({
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      definitions: WIDGET_DEFINITIONS.map((d) => {
        const flag = f.get(d.kind);
        return { ...d, enabled: flag?.enabled ?? true, platforms: flag ? d.platforms.filter((p) => flag.platforms.includes(p)) : d.platforms };
      }),
      themes: WIDGET_THEMES.map((t) => ({ ...t, locked: t.premium && !entitlements.includes('widgets.premium') })),
    });
  });

  register(app, { method: 'get', path: '/widgets/configurations', summary: 'Your saved widget configurations', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<ConfigRow>(c.env, 'SELECT * FROM widget_configurations WHERE user_id=? AND deleted_at IS NULL ORDER BY updated_at DESC', c.get('userId'));
    return c.json({ items: rows.map(toConfig) });
  });

  register(app, { method: 'post', path: '/widgets/configurations', summary: 'Save a widget configuration (several per kind allowed)', auth: 'user', body: widgetConfigurationInputSchema }, requireUser, async (c) => {
    const input = await readBody(c, widgetConfigurationInputSchema);
    const userId = c.get('userId');
    const d = definitionFor(input.kind)!;
    if (!supportsSize(d, input.size) || !(input.platform === 'ios' ? d.sizes.ios : d.sizes.android).includes(input.size)) throw new ApiError(400, 'validation_failed', 'That size is not available for this widget');
    if (!WIDGET_THEMES.some((t) => t.key === input.themeKey)) throw new ApiError(400, 'validation_failed', 'Unknown theme');
    const count = await first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM widget_configurations WHERE user_id=? AND deleted_at IS NULL', userId);
    if ((count?.n ?? 0) >= MAX_CONFIGS) throw new ApiError(400, 'limit_reached', 'You have saved the maximum number of widget designs');
    const m = await membershipOf(c.env, userId);
    const id = uid(), now = Date.now();
    await run(c.env, 'INSERT INTO widget_configurations (id,user_id,couple_id,kind,name,size,platform,theme_key,appearance,accent,options,schema_version,version,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1,?,?)',
      id, userId, m?.coupleId ?? null, input.kind, input.name, input.size, input.platform, input.themeKey, input.appearance, input.accent ?? null, JSON.stringify(input.options), CONFIG_SCHEMA_VERSION, now, now);
    await track(c.env, 'widget_configuration_created', userId, m?.coupleId ?? null);
    return c.json({ configuration: toConfig((await first<ConfigRow>(c.env, 'SELECT * FROM widget_configurations WHERE id=?', id))!) }, 201);
  });

  register(app, { method: 'patch', path: '/widgets/configurations/:id', summary: 'Update a widget configuration (optimistic version)', auth: 'user', body: widgetConfigurationUpdateSchema }, requireUser, async (c) => {
    const input = await readBody(c, widgetConfigurationUpdateSchema);
    const row = await first<ConfigRow>(c.env, 'SELECT * FROM widget_configurations WHERE id=? AND user_id=? AND deleted_at IS NULL', c.req.param('id'), c.get('userId'));
    if (!row) throw notFound();
    if (row.version !== input.baseVersion) throw new ApiError(409, 'version_conflict', 'This widget design changed on another device');
    const d = definitionFor(row.kind as WidgetKind)!;
    const size = input.size ?? row.size;
    if (!(row.platform === 'ios' ? d.sizes.ios : d.sizes.android).includes(size as never)) throw new ApiError(400, 'validation_failed', 'That size is not available for this widget');
    if (input.themeKey && !WIDGET_THEMES.some((t) => t.key === input.themeKey)) throw new ApiError(400, 'validation_failed', 'Unknown theme');
    const res = await run(c.env, 'UPDATE widget_configurations SET name=?, size=?, theme_key=?, appearance=?, accent=?, options=?, version=version+1, updated_at=? WHERE id=? AND version=?',
      input.name ?? row.name, size, input.themeKey ?? row.theme_key, input.appearance ?? row.appearance, input.accent !== undefined ? input.accent : row.accent,
      input.options ? JSON.stringify(input.options) : row.options, Date.now(), row.id, row.version);
    if (!res.meta.changes) throw new ApiError(409, 'version_conflict', 'This widget design changed on another device');
    return c.json({ configuration: toConfig((await first<ConfigRow>(c.env, 'SELECT * FROM widget_configurations WHERE id=?', row.id))!) });
  });

  register(app, { method: 'delete', path: '/widgets/configurations/:id', summary: 'Delete a widget configuration', auth: 'user' }, requireUser, async (c) => {
    const res = await run(c.env, 'UPDATE widget_configurations SET deleted_at=?, updated_at=? WHERE id=? AND user_id=? AND deleted_at IS NULL', Date.now(), Date.now(), c.req.param('id'), c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/widgets/privacy', summary: 'Your widget privacy choices (never visible to your spouse)', auth: 'user' }, requireUser, async (c) => c.json({ privacy: await privacyOf(c, c.get('userId')) }));

  register(app, { method: 'put', path: '/widgets/privacy', summary: 'Change what your own widgets may show; applies at the server immediately', auth: 'user', body: widgetPrivacyUpdateSchema }, requireUser, async (c) => {
    const input = await readBody(c, widgetPrivacyUpdateSchema);
    const userId = c.get('userId');
    const next = { ...(await privacyOf(c, userId)), ...Object.fromEntries(Object.entries(input).filter(([, v]) => typeof v === 'boolean')) };
    const now = Date.now();
    await run(c.env, 'INSERT INTO widget_privacy_preferences (user_id,prefs,version,updated_at) VALUES (?,?,1,?) ON CONFLICT(user_id) DO UPDATE SET prefs=excluded.prefs, version=version+1, updated_at=excluded.updated_at', userId, JSON.stringify(next), now);
    return c.json({ privacy: next });
  });

  register(app, { method: 'post', path: '/widgets/credentials', summary: 'Issue a scoped widget credential for this device (snapshots and widget actions only)', auth: 'user', body: z.strictObject({ platform: z.enum(['ios', 'android']) }) }, requireUser, async (c) => {
    const { platform } = await readBody(c, z.strictObject({ platform: z.enum(['ios', 'android']) }));
    const userId = c.get('userId');
    await limit(c.env.API_LIMITER, 'widget-cred:' + userId);
    const m = await membershipOf(c.env, userId);
    const token = `nwt_${newToken()}`;
    const now = Date.now();
    // One live credential per session family and platform: re-issuing replaces the previous one.
    await run(c.env, 'UPDATE widget_credentials SET revoked_at=? WHERE user_id=? AND family_id=? AND platform=? AND revoked_at IS NULL', now, userId, c.get('familyId'), platform);
    await run(c.env, 'INSERT INTO widget_credentials (id,user_id,couple_id,family_id,token_hash,platform,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?)',
      uid(), userId, m?.coupleId ?? null, c.get('familyId'), await sha256(token), platform, now, now + CREDENTIAL_TTL_MS);
    return c.json({ token, expiresAt: now + CREDENTIAL_TTL_MS, accountScope: await accountScope(userId) }, 201);
  });

  register(app, { method: 'delete', path: '/widgets/credentials', summary: 'Revoke every widget credential on your account', auth: 'user' }, requireUser, async (c) => {
    await run(c.env, 'UPDATE widget_credentials SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL', Date.now(), c.get('userId'));
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/widgets/snapshots', summary: 'Authorized, minimal render snapshots for your widget configurations', auth: 'user' }, widgetOrUser, async (c) => {
    const q = validate(z.object({ ids: z.string().regex(/^[\w-]+(,[\w-]+){0,19}$/).optional() }), c.req.query());
    const userId = c.get('userId');
    const ids = q.ids?.split(',');
    let rows = await all<ConfigRow>(c.env, 'SELECT * FROM widget_configurations WHERE user_id=? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 20', userId);
    if (ids) rows = rows.filter((r) => ids.includes(r.id));
    const [privacy, me, f, entitlements, prefs] = await Promise.all([
      privacyOf(c, userId), membershipOf(c.env, userId), flags(c), entitlementsFor(c.env, userId),
      first<{ time_zone: string | null }>(c.env, 'SELECT time_zone FROM user_profiles WHERE user_id=?', userId),
    ]);
    const couple = me ? await first<{ wedding_date: string | null }>(c.env, 'SELECT wedding_date FROM couples WHERE id=?', me.coupleId) : null;
    const partner = me?.partnerId ? await first<{ display_name: string | null }>(c.env, 'SELECT display_name FROM user_profiles WHERE user_id=?', me.partnerId) : null;
    const timeZone = prefs?.time_zone || 'UTC';
    const scope = await accountScope(userId);
    const call = await callerFor(app, c);
    const now = Date.now();
    try {
      const snapshots: WidgetSnapshot[] = [];
      for (const row of rows) {
        const cfg = toConfig(row);
        const d = definitionFor(cfg.kind);
        const flag = f.get(cfg.kind);
        const base = {
          schemaVersion: SNAPSHOT_SCHEMA_VERSION, widgetKind: cfg.kind, configurationId: cfg.id, accountScope: scope, generatedAt: now,
          theme: resolveTheme(entitledTheme(cfg.themeKey, entitlements), entitlements.includes('widgets.premium') ? cfg.accent : null),
          appearance: cfg.appearance, size: cfg.size, title: cfg.name, actions: [] as SnapshotAction[],
        };
        const provider = providers[cfg.kind];
        if (!d || !provider || d.status !== 'native' || flag?.enabled === false || (flag && !flag.platforms.includes(cfg.platform))) {
          snapshots.push({ ...base, expiresAt: now + EXPIRY_POLICIES.day, revision: 'unavailable', state: 'unavailable', privacy: 'hidden', link: widgetLink('/widgets/gallery'), data: null });
          continue;
        }
        const privacyState = privacyStateFor(d, cfg.size, privacy);
        if (d.needsPartner && !me?.partnerId) {
          snapshots.push({ ...base, expiresAt: now + EXPIRY_POLICIES.short, revision: 'pairing', state: 'needs_pairing', privacy: privacyState, link: widgetLink('/widgets/gallery'), data: null });
          continue;
        }
        const r = await provider({ call, cfg, privacy, visible: privacyState === 'visible', partnerName: partner?.display_name ?? null, partnerId: me?.partnerId ?? null, coupleId: me?.coupleId ?? null, weddingDate: couple?.wedding_date ?? null, timeZone, userId });
        snapshots.push({
          ...base, expiresAt: now + EXPIRY_POLICIES[d.expiry], revision: r.revision ?? `${cfg.kind}:${now}`, state: r.state, privacy: privacyState,
          link: r.link ?? widgetLink(d.route, { cfg: cfg.id }), actions: r.state === 'ready' ? (r.actions ?? []) : [], data: r.data,
        });
      }
      return c.json({ schemaVersion: SNAPSHOT_SCHEMA_VERSION, accountScope: scope, generatedAt: now, snapshots });
    } finally {
      await call.done();
    }
  });

  register(app, { method: 'post', path: '/widgets/actions', summary: 'Run an interactive widget action once (idempotent); outcome comes from the owning feature', auth: 'user', body: widgetActionSchema }, widgetOrUser, async (c) => {
    const input = await readBody(c, widgetActionSchema);
    const userId = c.get('userId');
    await limit(c.env.API_LIMITER, 'widget-action:' + userId);
    const now = Date.now();
    const receipt = (status: WidgetActionStatus, message: string, replayed = false, completedAt = now): WidgetActionReceipt => ({ idempotencyKey: input.idempotencyKey, status, message, replayed, completedAt });
    const claim = await run(c.env, "INSERT OR IGNORE INTO widget_action_receipts (user_id,idempotency_key,configuration_id,kind,ref,status,created_at) VALUES (?,?,?,?,?,'processing',?)",
      userId, input.idempotencyKey, input.configurationId, input.kind, input.ref, now);
    if (!claim.meta.changes) {
      const prior = await first<{ status: WidgetActionStatus | 'processing'; message: string; kind: string; ref: string; completed_at: number | null }>(c.env, 'SELECT status,message,kind,ref,completed_at FROM widget_action_receipts WHERE user_id=? AND idempotency_key=?', userId, input.idempotencyKey);
      if (prior && (prior.kind !== input.kind || prior.ref !== input.ref)) throw new ApiError(409, 'idempotency_mismatch', 'This action key was used for a different action');
      if (!prior || prior.status === 'processing') return c.json(receipt('failed', 'Still processing', true), 409);
      return c.json(receipt(prior.status, prior.message, true, prior.completed_at ?? now));
    }
    const finish = async (status: WidgetActionStatus, message: string) => {
      await run(c.env, 'UPDATE widget_action_receipts SET status=?, message=?, completed_at=? WHERE user_id=? AND idempotency_key=?', status, message, Date.now(), userId, input.idempotencyKey);
      await track(c.env, `widget_action_${status}`, userId);
      return c.json(receipt(status, message));
    };
    if (now - input.createdAt > ACTION_MAX_AGE_MS) return finish('expired', 'This action is too old to apply');
    const cfg = await first<{ kind: string }>(c.env, 'SELECT kind FROM widget_configurations WHERE id=? AND user_id=? AND deleted_at IS NULL', input.configurationId, userId);
    const d = cfg && definitionFor(cfg.kind as WidgetKind);
    if (!d || !d.actions.includes(input.kind)) return finish('rejected', 'This widget cannot do that');
    const call = await callerFor(app, c);
    try {
      const out = await execute(call, input, userId);
      if (out.status === 'succeeded') {
        const m = await membershipOf(c.env, userId);
        if (m) c.executionCtx.waitUntil(publish(c.env, m.coupleId, 'activity.created', userId, { widget: cfg!.kind }).catch(() => undefined));
      }
      return await finish(out.status, out.message);
    } catch (error) {
      // Release the claim so a retry can run; the feature route itself is the source of truth.
      await run(c.env, 'DELETE FROM widget_action_receipts WHERE user_id=? AND idempotency_key=? AND status=\'processing\'', userId, input.idempotencyKey);
      throw error;
    } finally {
      await call.done();
    }
  });

  register(app, { method: 'get', path: '/widgets/actions/:key', summary: 'Status of a widget action', auth: 'user' }, widgetOrUser, async (c) => {
    const row = await first<{ status: WidgetActionStatus; message: string; completed_at: number | null }>(c.env, 'SELECT status,message,completed_at FROM widget_action_receipts WHERE user_id=? AND idempotency_key=?', c.get('userId'), c.req.param('key'));
    if (!row) throw notFound();
    return c.json({ idempotencyKey: c.req.param('key'), status: row.status, message: row.message, replayed: true, completedAt: row.completed_at });
  });

  /* Administration: rollout flags only. Admins never see widget content. */
  register(app, { method: 'get', path: '/admin/widgets/flags', summary: 'Widget rollout flags', auth: 'admin' }, requireUser, permit('content.read'), async (c) => {
    const rows = await all<{ kind: string; enabled: number; platforms: string; note: string | null; updated_at: number }>(c.env, 'SELECT kind,enabled,platforms,note,updated_at FROM widget_feature_flags');
    // One row per registered kind; a kind without a flag row is enabled on every platform it supports.
    const items = WIDGET_DEFINITIONS.map((d) => {
      const r = rows.find((x) => x.kind === d.kind);
      return { kind: d.kind, name: d.name, status: d.status, enabled: r ? r.enabled : 1, platforms: r ? (JSON.parse(r.platforms) as string[]).join(', ') : d.platforms.join(', '), note: r?.note ?? null, updated_at: r?.updated_at ?? null };
    });
    return c.json({ items, nextCursor: null });
  });
  const flagSchema = z.strictObject({ enabled: z.boolean(), platforms: z.array(z.enum(['ios', 'android'])).max(2), minAppVersion: z.string().regex(/^\d+\.\d+\.\d+$/).nullable().optional(), minSchemaVersion: z.int().min(1).max(SNAPSHOT_SCHEMA_VERSION).default(1), note: z.string().trim().max(200).nullable().optional() });
  register(app, { method: 'put', path: '/admin/widgets/flags/:kind', summary: 'Enable, disable or restrict a widget kind', auth: 'admin', body: flagSchema }, requireUser, permit('flags.manage'), async (c) => {
    const kind = c.req.param('kind') as WidgetKind;
    if (!definitionFor(kind)) throw notFound();
    const input = await readBody(c, flagSchema);
    await run(c.env, `INSERT INTO widget_feature_flags (kind,enabled,platforms,min_app_version,min_schema_version,note,updated_by,updated_at) VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(kind) DO UPDATE SET enabled=excluded.enabled, platforms=excluded.platforms, min_app_version=excluded.min_app_version, min_schema_version=excluded.min_schema_version, note=excluded.note, updated_by=excluded.updated_by, updated_at=excluded.updated_at`,
      kind, input.enabled ? 1 : 0, JSON.stringify(input.platforms), input.minAppVersion ?? null, input.minSchemaVersion, input.note ?? null, c.get('userId'), Date.now());
    await audit(c.env, c.get('userId'), 'widget.flag.update', 'widget_kind', kind).run();
    return c.json({ ok: true });
  });
}
