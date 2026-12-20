/** Authorized calendar reads: applies per-calendar sharing, event visibility, participant rules and recurrence bounds. */
import type { CalendarEventRecord, CalendarSharingLevel, EventCategory, RecurrenceRule } from '@noor-together/life';
import { expandEvent, localDateString } from '@noor-together/life';
import type { LifeEventDto } from '@noor-together/types';
import type { Env } from '../env';
import { all, first } from './db';
import { parseJson } from './life';

interface EventRow {
  id: string; couple_id: string; calendar_id: string | null; owner_id: string | null; created_by: string | null; title: string; description: string | null;
  starts_at: number; ends_at: number | null; all_day: number; time_zone: string; location: string | null; category: string;
  custom_category: string | null; color: string | null; visibility: 'private' | 'shared' | 'availability'; source: string;
  external_uid: string | null; related_task_id: string | null; related_trip_id: string | null; status: string;
  recurrence_rule_id: string | null; version: number; created_at: number; updated_at: number; deleted_at: number | null;
}

interface CalendarRow {
  id: string; owner_id: string; name: string; color: string; kind: string; default_sharing: CalendarSharingLevel;
  shared_categories: string; time_zone: string;
}

export interface AuthorizedEvent extends LifeEventDto {
  calendarOk: boolean;
}

/** Raw events visible to a viewer in a range, with masked (busy) events stripped of private details. */
export async function visibleEventsForUser(env: Env, coupleId: string, userId: string, partnerId: string | null, from: number, to: number, options: { includeMasked?: boolean; calendarId?: string } = {}): Promise<AuthorizedEvent[]> {
  const calendars = await all<CalendarRow>(env, 'SELECT id,owner_id,name,color,kind,default_sharing,shared_categories,time_zone FROM calendars WHERE couple_id=? AND deleted_at IS NULL', coupleId);
  const calendarMap = new Map(calendars.map((c) => [c.id, c]));
  const shares = await all<{ calendar_id: string; grantee_id: string; level: CalendarSharingLevel; shared_categories: string; revoked_at: number | null }>(env,
    'SELECT calendar_id,grantee_id,level,shared_categories,revoked_at FROM calendar_shares WHERE couple_id=? AND grantee_id=?', coupleId, userId);
  const shareMap = new Map(shares.map((s) => [s.calendar_id, s]));
  // Load events owned by the couple (private rows of the spouse are filtered below before any detail is returned).
  const rows = await all<EventRow>(env,
    `SELECT id,couple_id,calendar_id,owner_id,created_by,title,description,starts_at,ends_at,all_day,time_zone,location,category,custom_category,color,visibility,source,external_uid,related_task_id,related_trip_id,status,recurrence_rule_id,version,created_at,updated_at,deleted_at
     FROM calendar_events WHERE couple_id=? AND deleted_at IS NULL AND status<>'cancelled' AND (starts_at<=? AND (ends_at IS NULL OR ends_at>=?) OR recurrence_rule_id IS NOT NULL) ORDER BY starts_at LIMIT 1000`,
    coupleId, to + 366 * 86_400_000, from - 366 * 86_400_000);
  const rules = await all<{ id: string; frequency: RecurrenceRule['frequency']; interval: number; weekdays: string; count: number | null; until: number | null }>(env,
    'SELECT id,frequency,interval,weekdays,count,until FROM calendar_recurrence_rules WHERE couple_id=?', coupleId);
  const ruleMap = new Map(rules.map((r) => [r.id, r]));
  const eventIds = rows.map((r) => r.id);
  const participants = new Map<string, Array<{ userId: string; status: string }>>();
  const attachments = new Map<string, Array<{ id: string; mediaId: string; label: string | null }>>();
  if (eventIds.length) {
    const placeholders = eventIds.map(() => '?').join(',');
    const prows = await all<{ event_id: string; user_id: string; status: string }>(env, `SELECT event_id,user_id,status FROM calendar_event_participants WHERE event_id IN (${placeholders})`, ...eventIds);
    for (const p of prows) {
      const list = participants.get(p.event_id) ?? [];
      list.push({ userId: p.user_id, status: p.status });
      participants.set(p.event_id, list);
    }
    const arows = await all<{ id: string; event_id: string; media_id: string; label: string | null }>(env, `SELECT id,event_id,media_id,label FROM calendar_event_attachments WHERE event_id IN (${placeholders})`, ...eventIds);
    for (const a of arows) {
      const list = attachments.get(a.event_id) ?? [];
      list.push({ id: a.id, mediaId: a.media_id, label: a.label });
      attachments.set(a.event_id, list);
    }
  }
  const out: AuthorizedEvent[] = [];
  for (const row of rows) {
    if (options.calendarId && row.calendar_id !== options.calendarId) continue;
    const isOwn = row.owner_id === userId || row.created_by === userId || (row.owner_id === null && row.visibility !== 'private');
    // Determine calendar sharing for a spouse's own calendar.
    let calendarSharing: CalendarSharingLevel | null = null;
    let calendarSharedCategories: string[] = [];
    if (row.calendar_id) {
      const cal = calendarMap.get(row.calendar_id);
      if (cal) {
        if (cal.owner_id === userId) calendarSharing = null; // own calendar: full details
        else {
          const share = shareMap.get(cal.id);
          if (share) {
            if (share.revoked_at) calendarSharing = 'none';
            else { calendarSharing = share.level; calendarSharedCategories = parseJson<string[]>(share.shared_categories, []); }
          } else {
            calendarSharing = cal.default_sharing;
            calendarSharedCategories = parseJson<string[]>(cal.shared_categories, []);
          }
        }
      }
    }
    // Participant invitations: an invited partner can see event details even if title is shared via invitation
    // unless the event is explicitly private (invitations are only created for shared events by the API).
    // A 'removed' participant row is an explicit revocation by the owner: it must never grant details,
    // including via the shared-visibility branch below. Revocation paths also set the event private,
    // so the participant grant additionally requires a non-private event as defence in depth.
    const participant = (participants.get(row.id) ?? []).find((p) => p.userId === userId);
    const participantRevoked = participant?.status === 'removed';
    const participantActive = participant !== undefined && ['invited', 'accepted', 'tentative'].includes(participant.status);
    let access: 'details' | 'busy' | 'hidden';
    if (isOwn) access = 'details';
    else if (row.owner_id === userId) access = 'details';
    else if (participantRevoked) access = calendarSharing === 'details' ? 'details' : calendarSharing === 'categories' && calendarSharedCategories.includes(row.category) ? 'details' : calendarSharing === 'availability' ? 'busy' : 'hidden';
    else if (row.visibility === 'shared' || (participantActive && row.visibility !== 'private')) access = 'details';
    else if (row.visibility === 'availability') access = 'busy';
    else if (calendarSharing === 'details') access = 'details';
    else if (calendarSharing === 'categories' && calendarSharedCategories.includes(row.category)) access = 'details';
    else if (calendarSharing === 'availability') access = 'busy';
    else access = 'hidden';
    if (access === 'hidden') continue;
    if (access === 'busy' && !options.includeMasked) {
      // Busy blocks still appear to show availability; only timing is exposed.
    }
    const ruleRow = row.recurrence_rule_id ? ruleMap.get(row.recurrence_rule_id) : undefined;
    const recurrence = ruleRow ? {
      frequency: ruleRow.frequency, interval: ruleRow.interval, count: ruleRow.count, until: ruleRow.until,
      weekdays: parseJson<number[]>(ruleRow.weekdays, []),
    } : null;
    const record: CalendarEventRecord = {
      id: row.id, calendarId: row.calendar_id ?? '', ownerId: row.owner_id ?? userId, title: row.title, description: row.description,
      startAt: row.starts_at, endAt: row.ends_at, allDay: Boolean(row.all_day), timeZone: row.time_zone, location: row.location,
      category: row.category as EventCategory, visibility: row.visibility, recurrence,
      calendarSharing: calendarSharing ?? undefined, calendarSharedCategories: calendarSharedCategories as EventCategory[],
    };
    const occurrences = expandEvent(record, { from, to, limit: 750 });
    for (const occ of occurrences) {
      out.push({
        id: row.id, calendarId: row.calendar_id, ownerId: row.owner_id, title: access === 'busy' ? null : row.title,
        description: access === 'busy' ? null : row.description, startAt: row.starts_at, endAt: row.ends_at,
        allDay: Boolean(row.all_day), timeZone: row.time_zone, location: access === 'busy' ? null : row.location,
        category: access === 'busy' ? null : row.category, customCategory: access === 'busy' ? null : row.custom_category,
        color: access === 'busy' ? null : row.color, visibility: access === 'busy' ? 'busy' : row.visibility,
        masked: access === 'busy', recurrence, source: row.source, externalUid: row.external_uid,
        relatedTaskId: access === 'busy' ? null : row.related_task_id, relatedTripId: access === 'busy' ? null : row.related_trip_id,
        status: row.status, participants: access === 'busy' ? [] : (participants.get(row.id) ?? []),
        attachments: access === 'busy' ? [] : (attachments.get(row.id) ?? []),
        occurrenceStart: occ.occurrenceStart, occurrenceEnd: occ.occurrenceEnd, recurrenceInstance: occ.index,
        version: row.version, createdAt: row.created_at, updatedAt: row.updated_at, calendarOk: true,
      });
    }
  }
  return out.sort((a, b) => (a.occurrenceStart ?? a.startAt) - (b.occurrenceStart ?? b.startAt)).slice(0, 1500);
}

/** Day boundaries in a time zone as UTC ms. */
export function dayRangeUtc(dateIso: string, timeZone: string): { from: number; to: number } {
  const start = new Date(`${dateIso}T00:00:00Z`);
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  void fmt; void start;
  // Use Intl offset calculation to find local midnight accurately (including DST transition days).
  const offsetAt = (ms: number) => {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(ms);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
    return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second')) - ms;
  };
  const [y, m, d] = dateIso.split('-').map(Number) as [number, number, number];
  const naive = Date.UTC(y, m - 1, d);
  let guess = naive - offsetAt(naive);
  guess = naive - offsetAt(guess);
  const next = naive + 86_400_000;
  let end = next - offsetAt(next);
  end = next - offsetAt(end);
  return { from: guess, to: end - 1 };
}

export function localDayForEvent(ms: number, timeZone: string): string {
  return localDateString(ms, timeZone);
}

export async function eventBelongsToCouple(env: Env, eventId: string, coupleId: string) {
  return first<EventRow>(env, 'SELECT * FROM calendar_events WHERE id=? AND couple_id=? AND deleted_at IS NULL', eventId, coupleId);
}
