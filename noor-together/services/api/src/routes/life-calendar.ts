/** Couple Calendar: private/shared calendars, sharing permissions, invitations, bounded recurrence, ICS import/export. */
import { eventsToIcs, isValidTimeZone, parseIcs, type RecurrenceRule } from '@noor-together/life';
import {
  lifeCalendarCreateSchema, lifeCalendarShareSchema, lifeCalendarUpdateSchema, lifeEventCreateSchema, lifeEventQuerySchema,
  lifeEventRespondSchema, lifeEventUpdateSchema, lifeExternalConnectionSchema, lifeIcsImportSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, stmt, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { addActivity, ensureDefaultCalendar, parseJson, timeZoneOf } from '../lib/life';
import { dayRangeUtc, visibleEventsForUser } from '../lib/life-calendar';
import { register } from '../lib/router';
import { eventCategoryMeta } from '@noor-together/life';

const SHARE_LEVELS = ['none', 'availability', 'details', 'categories'] as const;

function calendarDto(row: Record<string, unknown>) {
  return {
    id: row.id, ownerId: row.owner_id, name: row.name, color: row.color, kind: row.kind,
    defaultSharing: row.default_sharing, sharedCategories: parseJson<string[]>(row.shared_categories as string, []),
    timeZone: row.time_zone, isDefault: Boolean(row.is_default), createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

async function ownerEvent(env: Env, eventId: string, coupleId: string, userId: string, partnerId: string | null) {
  const row = await first<{ starts_at: number; owner_id: string | null; created_by: string | null }>(env, 'SELECT starts_at,owner_id,created_by FROM calendar_events WHERE id=? AND couple_id=? AND deleted_at IS NULL', eventId, coupleId);
  if (!row) return null;
  if (row.owner_id !== userId && row.created_by !== userId) return null;
  const items = await visibleEventsForUser(env, coupleId, userId, partnerId, row.starts_at - 1, row.starts_at + 86_400_000);
  return items.find((e) => e.id === eventId && e.occurrenceStart === row.starts_at) ?? items.find((e) => e.id === eventId) ?? null;
}

export function lifeCalendarRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Calendars ------ */
  register(app, { method: 'get', path: '/life/calendars', summary: 'Your calendars and calendars shared with you', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    await ensureDefaultCalendar(env, coupleId, userId, await timeZoneOf(env, userId));
    if (partnerId) await ensureDefaultCalendar(env, coupleId, partnerId, await timeZoneOf(env, partnerId));
    const own = await all<Record<string, unknown>>(env, 'SELECT * FROM calendars WHERE couple_id=? AND owner_id=? AND deleted_at IS NULL ORDER BY is_default DESC, created_at', coupleId, userId);
    const partnerCalendars = partnerId ? await all<Record<string, unknown>>(env, 'SELECT * FROM calendars WHERE couple_id=? AND owner_id=? AND deleted_at IS NULL ORDER BY created_at', coupleId, partnerId) : [];
    const shares = await all<{ calendar_id: string; level: string; shared_categories: string; revoked_at: number | null }>(env, 'SELECT calendar_id,level,shared_categories,revoked_at FROM calendar_shares WHERE couple_id=? AND grantee_id=?', coupleId, userId);
    const shareMap = new Map(shares.map((s) => [s.calendar_id, s]));
    const sharedWithMe = partnerCalendars.flatMap((cal) => {
      const share = shareMap.get(String(cal.id));
      const level = share ? (share.revoked_at ? 'none' : share.level) : String(cal.default_sharing);
      if (level === 'none') return [];
      return [{ ...calendarDto(cal), sharing: { level, sharedCategories: parseJson<string[]>(share?.shared_categories ?? (cal.shared_categories as string), []), revoked: Boolean(share?.revoked_at) } }];
    });
    return c.json({ items: own.map((row) => ({ ...calendarDto(row), sharedCategories: parseJson<string[]>(row.shared_categories as string, []) })), sharedWithMe });
  });

  register(app, { method: 'post', path: '/life/calendars', summary: 'Create a personal, shared or family calendar (personal calendars are private by default)', auth: 'couple', body: lifeCalendarCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeCalendarCreateSchema);
    const count = await first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM calendars WHERE couple_id=? AND owner_id=? AND deleted_at IS NULL', c.get('coupleId'), c.get('userId'));
    if ((count?.n ?? 0) >= 20) throw new ApiError(400, 'limit_reached', 'You can keep up to 20 calendars');
    const tz = input.timeZone ?? await timeZoneOf(c.env, c.get('userId'));
    if (!isValidTimeZone(tz)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
    const id = uid(); const now = Date.now();
    const kind = input.kind ?? 'personal';
    const defaultSharing = input.defaultSharing ?? (kind === 'shared' ? 'details' : 'none');
    const visibilityOk = (input.sharedCategories ?? []).every((cat) => cat in eventCategoryMeta || cat.length > 0);
    if (!visibilityOk) throw new ApiError(400, 'validation_failed', 'Unknown event category');
    await run(c.env, 'INSERT INTO calendars (id,couple_id,owner_id,name,color,kind,default_sharing,shared_categories,time_zone,is_default,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), c.get('userId'), input.name, input.color ?? '#4263EB', kind, defaultSharing, JSON.stringify(input.sharedCategories ?? []), tz, input.isDefault ? 1 : 0, now, now);
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM calendars WHERE id=?', id);
    return c.json({ ...calendarDto(row!), sharing: { level: defaultSharing, sharedCategories: input.sharedCategories ?? [], revoked: false } }, 201);
  });

  register(app, { method: 'patch', path: '/life/calendars/:id', summary: 'Edit your calendar', auth: 'couple', body: lifeCalendarUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeCalendarUpdateSchema);
    const id = c.req.param('id')!;
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM calendars WHERE id=? AND couple_id=? AND owner_id=? AND deleted_at IS NULL', id, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    if (input.timeZone && !isValidTimeZone(input.timeZone)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
    await run(c.env, 'UPDATE calendars SET name=?, color=?, kind=?, default_sharing=?, shared_categories=?, time_zone=?, is_default=?, updated_at=? WHERE id=?',
      input.name ?? row.name, input.color ?? row.color, input.kind ?? row.kind,
      input.defaultSharing ?? row.default_sharing, input.sharedCategories ? JSON.stringify(input.sharedCategories) : row.shared_categories,
      input.timeZone ?? row.time_zone, input.isDefault === undefined ? row.is_default : input.isDefault ? 1 : 0, Date.now(), id);
    const fresh = await first<Record<string, unknown>>(c.env, 'SELECT * FROM calendars WHERE id=?', id);
    await publish(c.env, c.get('coupleId'), 'calendar.sharing.updated', c.get('userId'), { calendarId: id });
    return c.json(calendarDto(fresh!));
  });

  register(app, { method: 'delete', path: '/life/calendars/:id', summary: 'Archive one of your calendars and cancel its future reminders', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const id = c.req.param('id')!;
    const row = await first<{ id: string; owner_id: string }>(c.env, 'SELECT id,owner_id FROM calendars WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, c.get('coupleId'));
    if (!row || row.owner_id !== c.get('userId')) throw notFound();
    const now = Date.now();
    await c.env.DB.batch([
      stmt(c.env, 'UPDATE calendars SET deleted_at=?, updated_at=? WHERE id=?', now, now, id),
      stmt(c.env, 'UPDATE calendar_events SET deleted_at=?, updated_at=?, version=version+1 WHERE calendar_id=? AND deleted_at IS NULL', now, now, id),
      stmt(c.env, 'UPDATE calendar_shares SET revoked_at=?, level=\'none\', updated_at=? WHERE calendar_id=?', now, now, id),
      stmt(c.env, "UPDATE life_reminders SET status='cancelled', next_trigger_at=NULL, updated_at=? WHERE source_type='calendar_event' AND source_id IN (SELECT id FROM calendar_events WHERE calendar_id=?) AND status='active'", now, id),
    ]);
    await publish(c.env, c.get('coupleId'), 'calendar.sharing.updated', c.get('userId'), { calendarId: id });
    return c.body(null, 204);
  });

  register(app, { method: 'put', path: '/life/calendars/:id/share', summary: 'Set sharing for a calendar: none, availability only, full details or selected categories', auth: 'couple', body: lifeCalendarShareSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeCalendarShareSchema);
    const id = c.req.param('id')!;
    const row = await first<{ id: string; default_sharing: string; shared_categories: string }>(c.env, 'SELECT id,default_sharing,shared_categories FROM calendars WHERE id=? AND couple_id=? AND owner_id=? AND deleted_at IS NULL', id, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    const now = Date.now();
    const categories = input.sharedCategories ?? parseJson<string[]>(row.shared_categories, []);
    await run(c.env, 'UPDATE calendars SET default_sharing=?, shared_categories=?, updated_at=? WHERE id=?', input.level, JSON.stringify(categories), now, id);
    const partnerId = c.get('partnerId');
    if (partnerId) {
      await run(c.env, `INSERT INTO calendar_shares (calendar_id,couple_id,grantee_id,level,shared_categories,created_at,updated_at,revoked_at) VALUES (?,?,?,?,?,?,?,?)
        ON CONFLICT(calendar_id,grantee_id) DO UPDATE SET level=excluded.level, shared_categories=excluded.shared_categories, updated_at=excluded.updated_at, revoked_at=excluded.revoked_at`,
        id, c.get('coupleId'), partnerId, input.level, JSON.stringify(categories), now, now, input.level === 'none' ? now : null);
      // Revoking calendar sharing also removes event-level sharing and availability flags from this calendar.
      if (input.level === 'none') {
        await run(c.env, "UPDATE calendar_events SET visibility='private', updated_at=?, version=version+1 WHERE calendar_id=? AND deleted_at IS NULL", now, id);
      }
    }
    await publish(c.env, c.get('coupleId'), 'calendar.sharing.updated', c.get('userId'), { calendarId: id });
    await track(c.env, `life_calendar_share_${input.level}`, c.get('userId'), c.get('coupleId'));
    return c.json({ calendarId: id, level: input.level, sharedCategories: categories });
  });

  register(app, { method: 'post', path: '/life/calendars/:id/revoke-sharing', summary: 'Revoke all spouse access to a calendar immediately', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const id = c.req.param('id')!;
    const row = await first<{ id: string }>(c.env, 'SELECT id FROM calendars WHERE id=? AND couple_id=? AND owner_id=? AND deleted_at IS NULL', id, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    const now = Date.now();
    await c.env.DB.batch([
      stmt(c.env, "UPDATE calendars SET default_sharing='none', shared_categories='[]', updated_at=? WHERE id=?", now, id),
      stmt(c.env, "UPDATE calendar_shares SET level='none', revoked_at=?, updated_at=? WHERE calendar_id=?", now, now, id),
      stmt(c.env, "UPDATE calendar_events SET visibility='private', updated_at=?, version=version+1 WHERE calendar_id=? AND deleted_at IS NULL", now, id),
      stmt(c.env, "UPDATE calendar_event_participants SET status='removed', updated_at=? WHERE event_id IN (SELECT id FROM calendar_events WHERE calendar_id=?) AND user_id<>?", now, id, c.get('userId')),
    ]);
    await publish(c.env, c.get('coupleId'), 'calendar.sharing.updated', c.get('userId'), { calendarId: id, revoked: true });
    return c.body(null, 204);
  });

  /* ---------------------------------------------------------------- Events ------ */
  register(app, { method: 'get', path: '/life/events', summary: 'Authorized calendar occurrences in a bounded range with visibility masking', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(lifeEventQuerySchema, c.req.query());
    if (q.to < q.from) throw new ApiError(400, 'validation_failed', 'The range end must be after the start');
    if (q.to - q.from > 5 * 366 * 86_400_000) throw new ApiError(400, 'range_too_large', 'Calendar ranges are limited to five years');
    const items = await visibleEventsForUser(c.env, c.get('coupleId'), c.get('userId'), c.get('partnerId'), q.from, q.to, { includeMasked: true, calendarId: q.calendarId });
    return c.json({ items, from: q.from, to: q.to, timeZone: await timeZoneOf(c.env, c.get('userId')) });
  });

  register(app, { method: 'get', path: '/life/events/:id', summary: 'One authorized event with participants and attachments', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<{ starts_at: number }>(c.env, 'SELECT starts_at FROM calendar_events WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    const items = await visibleEventsForUser(c.env, c.get('coupleId'), c.get('userId'), c.get('partnerId'), row.starts_at - 1, row.starts_at + 86_400_000);
    const event = items.find((e) => e.id === c.req.param('id')) ?? null;
    if (!event) throw notFound();
    return c.json({ event });
  });

  register(app, { method: 'post', path: '/life/events', summary: 'Create a calendar event. Personal categories default to private; inviting a spouse requires explicit sharing.', auth: 'couple', body: lifeEventCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeEventCreateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const tz = input.timeZone ?? await timeZoneOf(env, userId);
    if (!isValidTimeZone(tz)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
    let calendarId = input.calendarId;
    if (calendarId) {
      const cal = await first<{ id: string; time_zone: string }>(env, 'SELECT id,time_zone FROM calendars WHERE id=? AND couple_id=? AND owner_id=? AND deleted_at IS NULL', calendarId, coupleId, userId);
      if (!cal) throw new ApiError(400, 'validation_failed', 'That calendar is not yours');
    } else {
      calendarId = await ensureDefaultCalendar(env, coupleId, userId, tz);
    }
    const category = input.category ?? 'shared';
    // Sensitive / personal categories are private unless the user explicitly asks to share.
    const safeDefault = ['shared', 'date', 'anniversary', 'family', 'household', 'travel'].includes(category) ? 'shared' : 'private';
    const visibility = input.visibility ?? safeDefault;
    if (input.invitePartner && visibility === 'private') throw new ApiError(400, 'validation_failed', 'Private events cannot be shared by invitation. Change visibility to shared first.');
    if (input.invitePartner && !partnerId) throw new ApiError(409, 'not_paired', 'Invite your spouse after they join your space');
    const now = Date.now(); const eventId = uid();
    let ruleId: string | null = null;
    if (input.recurrence) {
      ruleId = uid();
      await run(env, 'INSERT INTO calendar_recurrence_rules (id,event_id,couple_id,frequency,interval,weekdays,count,until,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
        ruleId, eventId, coupleId, input.recurrence.frequency, input.recurrence.interval ?? 1, JSON.stringify(input.recurrence.weekdays ?? []), input.recurrence.count ?? null, input.recurrence.until ?? null, now, now);
    }
    const endsAt = input.endAt ?? (input.allDay ? input.startAt + 86_400_000 : input.startAt + 3_600_000);
    await run(env, `INSERT INTO calendar_events (id,couple_id,calendar_id,owner_id,created_by,updated_by,title,description,starts_at,ends_at,all_day,time_zone,location,category,custom_category,color,visibility,recurrence_rule_id,related_task_id,related_trip_id,source,status,version,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'noor','confirmed',1,?,?)`,
      eventId, coupleId, calendarId, userId, userId, userId, input.title, input.description ?? null, input.startAt, endsAt, input.allDay ? 1 : 0, tz,
      input.location ?? null, category, input.customCategory ?? null, input.color ?? null, visibility, ruleId, input.relatedTaskId ?? null, input.relatedTripId ?? null, now, now);
    for (const mediaId of input.attachments ?? []) {
      const media = await first<{ id: string; owner_id: string }>(env, 'SELECT id,owner_id FROM media_assets WHERE id=? AND couple_id=?', mediaId, coupleId);
      if (!media || media.owner_id !== userId) throw new ApiError(400, 'invalid_media', 'That attachment is not your private media');
      await run(env, 'INSERT INTO calendar_event_attachments (id,event_id,couple_id,media_id,label,created_at) VALUES (?,?,?,?,NULL,?)', uid(), eventId, coupleId, mediaId, now);
    }
    if (input.reminders?.length) {
      for (const minutes of [...new Set(input.reminders)]) {
        const dueAt = input.startAt - minutes * 60_000;
        await run(env, `INSERT INTO life_reminders (id,couple_id,owner_id,created_by,title,body,category,source_type,source_id,kind,due_at,time_zone,status,next_trigger_at,created_at,updated_at)
          VALUES (?,?,?,?,?,?,'calendar','calendar_event',?,'one_time',?,?,'active',?,?,?)`,
          uid(), coupleId, userId, userId, `Event reminder: ${input.title.slice(0, 100)}`, 'A calendar event you saved is coming up.', eventId, dueAt, tz, Math.max(now, dueAt), now, now);
      }
    }
    let invited = false;
    if (input.invitePartner && partnerId) {
      await run(env, "INSERT INTO calendar_event_participants (id,event_id,couple_id,user_id,status,invited_by,created_at,updated_at) VALUES (?,?,?,?,'invited',?,?,?)",
        uid(), eventId, coupleId, partnerId, userId, now, now);
      await addActivity(env, {
        coupleId, recipientId: partnerId, actorId: userId, kind: 'calendar_invitation', title: `Calendar invitation: ${input.title.slice(0, 100)}`,
        route: '/future/calendar', sourceType: 'calendar_event', sourceId: eventId, notifyCategory: 'life_calendar', publishType: 'calendar.invitation',
      });
      invited = true;
    }
    if (visibility !== 'private' || invited) await publish(env, coupleId, 'calendar.event.created', userId, { eventId, shared: visibility === 'shared' });
    await track(env, 'life_calendar_event_created', userId, coupleId);
    const event = await ownerEvent(env, eventId, coupleId, userId, partnerId);
    return c.json({ event }, 201);
  });

  register(app, { method: 'patch', path: '/life/events/:id', summary: 'Update your event, recurrence, attachments or participants', auth: 'couple', body: lifeEventUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeEventUpdateSchema);
    const id = c.req.param('id')!;
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    const row = await first<Record<string, unknown>>(env, 'SELECT * FROM calendar_events WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
    if (!row) throw notFound();
    if (row.owner_id !== userId && row.created_by !== userId) throw new ApiError(403, 'forbidden', 'Only the event owner can edit it');
    const wasShared = row.visibility !== 'private';
    const nextStart = input.startAt ?? (row.starts_at as number);
    const nextEnd = input.endAt !== undefined ? input.endAt : (row.ends_at as number | null);
    if (nextEnd !== null && nextEnd < nextStart) throw new ApiError(400, 'validation_failed', 'End must be after start');
    if (input.timeZone && !isValidTimeZone(input.timeZone)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
    if (input.calendarId) {
      const cal = await first<{ id: string }>(env, 'SELECT id FROM calendars WHERE id=? AND couple_id=? AND owner_id=? AND deleted_at IS NULL', input.calendarId, coupleId, userId);
      if (!cal) throw new ApiError(400, 'validation_failed', 'That calendar is not yours');
    }
    const nextVisibility = input.visibility ?? (row.visibility as string);
    if (input.invitePartner && nextVisibility === 'private') throw new ApiError(400, 'validation_failed', 'Private events cannot be shared by invitation');
    if (input.recurrence !== undefined) {
      if (input.recurrence === null) {
        await run(env, 'DELETE FROM calendar_recurrence_rules WHERE event_id=?', id);
        await run(env, 'UPDATE calendar_events SET recurrence_rule_id=NULL WHERE id=?', id);
      } else {
        const existingRule = await first<{ id: string }>(env, 'SELECT id FROM calendar_recurrence_rules WHERE event_id=?', id);
        const rid = existingRule?.id ?? uid();
        await run(env, `INSERT INTO calendar_recurrence_rules (id,event_id,couple_id,frequency,interval,weekdays,count,until,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)
          ON CONFLICT(id) DO UPDATE SET frequency=excluded.frequency, interval=excluded.interval, weekdays=excluded.weekdays, count=excluded.count, until=excluded.until, updated_at=excluded.updated_at`,
          rid, id, coupleId, input.recurrence.frequency, input.recurrence.interval ?? 1, JSON.stringify(input.recurrence.weekdays ?? []), input.recurrence.count ?? null, input.recurrence.until ?? null, Date.now(), Date.now());
        await run(env, 'UPDATE calendar_events SET recurrence_rule_id=? WHERE id=?', rid, id);
      }
    }
    await run(env, `UPDATE calendar_events SET calendar_id=?, title=?, description=?, starts_at=?, ends_at=?, all_day=?, time_zone=?, location=?, category=?, custom_category=?, color=?, visibility=?, related_task_id=?, related_trip_id=?, updated_by=?, updated_at=?, version=version+1 WHERE id=?`,
      input.calendarId ?? row.calendar_id, input.title ?? row.title, input.description !== undefined ? input.description : row.description,
      nextStart, input.endAt !== undefined ? nextEnd : row.ends_at, input.allDay === undefined ? row.all_day : input.allDay ? 1 : 0,
      input.timeZone ?? row.time_zone, input.location !== undefined ? input.location : row.location, input.category ?? row.category,
      input.customCategory !== undefined ? input.customCategory : row.custom_category, input.color !== undefined ? input.color : row.color,
      nextVisibility, input.relatedTaskId !== undefined ? input.relatedTaskId : row.related_task_id, input.relatedTripId !== undefined ? input.relatedTripId : row.related_trip_id,
      userId, Date.now(), id);
    if (input.attachments) {
      await run(env, 'DELETE FROM calendar_event_attachments WHERE event_id=?', id);
      for (const mediaId of input.attachments) {
        const media = await first<{ owner_id: string }>(env, 'SELECT owner_id FROM media_assets WHERE id=? AND couple_id=?', mediaId, coupleId);
        if (!media || media.owner_id !== userId) throw new ApiError(400, 'invalid_media', 'That attachment is not your private media');
        await run(env, 'INSERT INTO calendar_event_attachments (id,event_id,couple_id,media_id,label,created_at) VALUES (?,?,?,?,NULL,?)', uid(), id, coupleId, mediaId, Date.now());
      }
    }
    if (input.invitePartner && partnerId) {
      const existing = await first<{ id: string }>(env, 'SELECT id FROM calendar_event_participants WHERE event_id=? AND user_id=?', id, partnerId);
      if (!existing) {
        await run(env, "INSERT INTO calendar_event_participants (id,event_id,couple_id,user_id,status,invited_by,created_at,updated_at) VALUES (?,?,?,?,'invited',?,?,?)",
          uid(), id, coupleId, partnerId, userId, Date.now(), Date.now());
        await addActivity(env, { coupleId, recipientId: partnerId, actorId: userId, kind: 'calendar_invitation', title: `Calendar invitation: ${String(input.title ?? row.title).slice(0, 100)}`, route: '/future/calendar', sourceType: 'calendar_event', sourceId: id, notifyCategory: 'life_calendar' });
      }
    }
    if (nextVisibility === 'private') {
      await run(env, "DELETE FROM calendar_event_participants WHERE event_id=? AND user_id<>?", id, userId);
    }
    if (wasShared || nextVisibility !== 'private') await publish(env, coupleId, 'calendar.event.updated', userId, { eventId: id });
    if (wasShared && nextVisibility === 'private') await publish(env, coupleId, 'calendar.event.deleted', userId, { eventId: id });
    const event = await ownerEvent(env, id, coupleId, userId, partnerId);
    return c.json({ event });
  });

  register(app, { method: 'delete', path: '/life/events/:id', summary: 'Delete your event and cancel its reminders', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const id = c.req.param('id')!;
    const row = await first<{ owner_id: string | null; created_by: string | null; visibility: string }>(c.env, 'SELECT owner_id,created_by,visibility FROM calendar_events WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.owner_id !== c.get('userId') && row.created_by !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the event owner can delete it');
    const now = Date.now();
    await c.env.DB.batch([
      stmt(c.env, 'UPDATE calendar_events SET deleted_at=?, status=\'cancelled\', updated_at=?, version=version+1 WHERE id=?', now, now, id),
      stmt(c.env, "UPDATE life_reminders SET status='cancelled', next_trigger_at=NULL, updated_at=? WHERE source_type='calendar_event' AND source_id=? AND owner_id=? AND status='active'", now, id, c.get('userId')),
    ]);
    if (row.visibility !== 'private') await publish(c.env, c.get('coupleId'), 'calendar.event.deleted', c.get('userId'), { eventId: id });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/events/:id/respond', summary: 'Accept, decline or tentatively accept a calendar invitation', auth: 'couple', body: lifeEventRespondSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeEventRespondSchema);
    const id = c.req.param('id')!;
    const participant = await first<{ id: string; status: string }>(c.env, 'SELECT id,status FROM calendar_event_participants WHERE event_id=? AND user_id=? AND couple_id=?', id, c.get('userId'), c.get('coupleId'));
    if (!participant) throw notFound();
    if (participant.status === 'removed') throw new ApiError(409, 'invitation_revoked', 'This invitation was revoked');
    const now = Date.now();
    await run(c.env, 'UPDATE calendar_event_participants SET status=?, responded_at=?, updated_at=? WHERE id=?', input.response, now, now, participant.id);
    const event = await first<{ owner_id: string; title: string }>(c.env, 'SELECT owner_id,title FROM calendar_events WHERE id=? AND couple_id=?', id, c.get('coupleId'));
    if (event?.owner_id) {
      await addActivity(c.env, { coupleId: c.get('coupleId'), recipientId: event.owner_id, actorId: c.get('userId'), kind: 'calendar_invitation_response', title: `Calendar invitation ${input.response}`, route: '/future/calendar', sourceType: 'calendar_event', sourceId: id });
    }
    await publish(c.env, c.get('coupleId'), 'calendar.event.updated', c.get('userId'), { eventId: id, response: input.response });
    return c.json({ eventId: id, status: input.response });
  });

  /* ---------------------------------------------------------------- ICS import / export ------ */
  register(app, { method: 'get', path: '/life/ics/export', summary: 'Export authorized events as an ICS file (private events of your spouse are never included)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ from: z.coerce.number().int().min(0).optional(), to: z.coerce.number().int().min(0).optional(), calendarId: z.string().max(80).optional() }), c.req.query());
    const now = Date.now();
    const from = q.from ?? now - 7 * 86_400_000;
    const to = q.to ?? now + 180 * 86_400_000;
    if (to < from) throw new ApiError(400, 'validation_failed', 'The range end must be after the start');
    if (to - from > 5 * 366 * 86_400_000) throw new ApiError(400, 'range_too_large', 'ICS export is limited to a five year range');
    const items = await visibleEventsForUser(c.env, c.get('coupleId'), c.get('userId'), c.get('partnerId'), from, to);
    const unique = new Map<string, (typeof items)[number]>();
    for (const e of items) {
      const existing = unique.get(e.id);
      if (!existing || (e.occurrenceStart ?? e.startAt) < (existing.occurrenceStart ?? existing.startAt)) unique.set(e.id, e);
    }
    const exports = [...unique.values()].map((e) => ({
      id: e.source === 'ics_import' && e.externalUid ? `${e.id}` : e.id,
      title: e.masked ? 'Busy' : (e.title ?? 'Untitled event'),
      description: e.masked ? null : e.description,
      startAt: e.occurrenceStart ?? e.startAt,
      endAt: e.occurrenceEnd ?? e.endAt,
      allDay: e.allDay,
      location: e.masked ? null : e.location,
      timeZone: e.timeZone,
      updatedAt: e.updatedAt,
      recurrence: e.recurrence,
    }));
    const ics = eventsToIcs(exports, 'NOOR Together — Our Life');
    return c.body(ics, 200, { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="noor-together-calendar.ics"', 'cache-control': 'private, no-store' });
  });

  register(app, { method: 'post', path: '/life/ics/import', summary: 'Import selected events from an ICS file with duplicate prevention (user-initiated only)', auth: 'couple', body: lifeIcsImportSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeIcsImportSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const partnerId = c.get('partnerId');
    let parsed;
    try { parsed = parseIcs(input.ics); } catch (error) { throw new ApiError(400, 'validation_failed', error instanceof Error ? error.message : 'Could not read the ICS file'); }
    if (!parsed.length) throw new ApiError(400, 'validation_failed', 'No events were found in this ICS file');
    if (parsed.length > 300) throw new ApiError(400, 'validation_failed', 'Import up to 300 events at a time');
    const tzDefault = await timeZoneOf(env, userId);
    let calendarId = input.calendarId;
    if (calendarId) {
      const cal = await first<{ id: string }>(env, 'SELECT id FROM calendars WHERE id=? AND couple_id=? AND owner_id=? AND deleted_at IS NULL', calendarId, coupleId, userId);
      if (!cal) throw new ApiError(400, 'validation_failed', 'That calendar is not yours');
    } else calendarId = await ensureDefaultCalendar(env, coupleId, userId, tzDefault);
    const visibility = input.visibility ?? 'private';
    const category = input.category ?? 'custom';
    const now = Date.now();
    let imported = 0; let skipped = 0;
    const created: string[] = [];
    for (const ev of parsed.slice(0, 300)) {
      const existing = await first<{ id: string }>(env, "SELECT id FROM calendar_events WHERE couple_id=? AND owner_id=? AND source='ics_import' AND external_uid=? AND deleted_at IS NULL", coupleId, userId, ev.externalUid);
      if (existing && input.skipDuplicates !== false) { skipped++; continue; }
      const id = uid();
      let ruleId: string | null = null;
      if (ev.recurrence) {
        ruleId = uid();
        await run(env, 'INSERT INTO calendar_recurrence_rules (id,event_id,couple_id,frequency,interval,weekdays,count,until,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
          ruleId, id, coupleId, ev.recurrence.frequency, ev.recurrence.interval ?? 1, JSON.stringify(ev.recurrence.weekdays ?? []), ev.recurrence.count ?? null, ev.recurrence.until ?? null, now, now);
      }
      await run(env, `INSERT INTO calendar_events (id,couple_id,calendar_id,owner_id,created_by,title,description,starts_at,ends_at,all_day,time_zone,location,category,visibility,recurrence_rule_id,source,external_uid,status,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'ics_import',?,'confirmed',?,?)`,
        id, coupleId, calendarId, userId, userId, ev.title, ev.description, ev.startAt, ev.endAt ?? ev.startAt + (ev.allDay ? 86_400_000 : 3_600_000), ev.allDay ? 1 : 0,
        ev.timeZone ?? tzDefault, ev.location, category, visibility, ruleId, ev.externalUid, now, now);
      imported++; created.push(id);
    }
    if (visibility === 'shared' && imported && partnerId) await publish(env, coupleId, 'calendar.event.created', userId, { imported });
    await track(env, 'life_calendar_ics_imported', userId, coupleId);
    void partnerId;
    return c.json({ imported, skipped, eventIds: created });
  });

  /* ---------------------------------------------------------------- External connections (honest status) ------ */
  register(app, { method: 'get', path: '/life/calendar-connections', summary: 'External calendar connections (read-only status; no automatic private import)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT id,provider,account_label,status,scopes,read_only,last_sync_at,last_error,created_at,revoked_at FROM calendar_external_connections WHERE couple_id=? AND owner_id=? ORDER BY created_at DESC', c.get('coupleId'), c.get('userId'));
    return c.json({
      items: rows.map((r) => ({ id: r.id, provider: r.provider, accountLabel: r.account_label, status: r.status, readOnly: Boolean(r.read_only), scopes: parseJson(r.scopes as string, []), lastSyncAt: r.last_sync_at, lastError: r.last_error, createdAt: r.created_at, revokedAt: r.revoked_at })),
      supportedNow: ['ics'],
      notConfigured: [
        { provider: 'apple', reason: 'Requires EventKit device permission and native build verification.' },
        { provider: 'google', reason: 'Requires Google OAuth credentials and calendar scope review.' },
        { provider: 'outlook', reason: 'Requires Microsoft OAuth credentials and calendar scope review.' },
        { provider: 'device', reason: 'Requires approved native calendar permission flow.' },
      ],
    });
  });

  register(app, { method: 'post', path: '/life/calendar-connections', summary: 'Prepare an external calendar connection. Only ICS is available without OAuth credentials.', auth: 'couple', body: lifeExternalConnectionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeExternalConnectionSchema);
    const now = Date.now();
    if (input.provider !== 'ics') {
      throw new ApiError(501, 'provider_not_configured', `${input.provider} calendar sync needs authorized OAuth/device integration and has not been verified in this build. Use ICS import/export instead.`);
    }
    const id = uid();
    await run(c.env, "INSERT INTO calendar_external_connections (id,couple_id,owner_id,provider,account_label,status,scopes,read_only,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
      id, c.get('coupleId'), c.get('userId'), 'ics', input.accountLabel ?? 'ICS import/export', 'connected', JSON.stringify(['ics.manual']), 1, now, now);
    const row = await first<Record<string, unknown>>(c.env, 'SELECT id,provider,account_label,status,scopes,read_only,last_sync_at,last_error,created_at,revoked_at FROM calendar_external_connections WHERE id=?', id);
    return c.json({ id: row!.id, provider: row!.provider, accountLabel: row!.account_label, status: row!.status, readOnly: true, scopes: parseJson(row!.scopes as string, []), lastSyncAt: null, lastError: null, createdAt: now, revokedAt: null }, 201);
  });

  register(app, { method: 'post', path: '/life/calendar-connections/:id/revoke', summary: 'Revoke an external calendar connection', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const now = Date.now();
    const res = await run(c.env, "UPDATE calendar_external_connections SET status='revoked', revoked_at=?, token_ref=NULL, updated_at=? WHERE id=? AND couple_id=? AND owner_id=?", now, now, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!res.meta.changes) throw notFound();
    await run(c.env, 'DELETE FROM calendar_external_event_links WHERE connection_id=?', c.req.param('id')!);
    return c.body(null, 204);
  });
}
