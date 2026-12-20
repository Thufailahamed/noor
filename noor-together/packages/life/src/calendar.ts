/** Couple calendar helpers: visibility, recurrence expansion (bounded), timezone/DST and ICS. */

export const eventCategories = [
  'shared', 'private', 'appointment', 'family', 'date', 'work', 'travel', 'household', 'anniversary', 'religious', 'custom',
] as const;
export type EventCategory = (typeof eventCategories)[number];

export const eventCategoryMeta: Record<EventCategory, { label: string; color: string; defaultVisibility: 'private' | 'shared' }> = {
  shared: { label: 'Shared', color: '#4263EB', defaultVisibility: 'shared' },
  private: { label: 'Personal', color: '#6B7280', defaultVisibility: 'private' },
  appointment: { label: 'Appointment', color: '#7C6FD8', defaultVisibility: 'private' },
  family: { label: 'Family', color: '#C5A46D', defaultVisibility: 'shared' },
  date: { label: 'Date night', color: '#D45D8C', defaultVisibility: 'shared' },
  work: { label: 'Work', color: '#4B6CB7', defaultVisibility: 'private' },
  travel: { label: 'Travel', color: '#286B68', defaultVisibility: 'shared' },
  household: { label: 'Household', color: '#91B6A0', defaultVisibility: 'shared' },
  anniversary: { label: 'Anniversary', color: '#B74472', defaultVisibility: 'shared' },
  religious: { label: 'Religious', color: '#327A62', defaultVisibility: 'private' },
  custom: { label: 'Custom', color: '#70B7B2', defaultVisibility: 'private' },
};

/**
 * Sharing levels:
 * - none: spouse cannot see the calendar at all
 * - availability: spouse sees busy/free blocks only (no title, location, notes)
 * - details: full event details
 * - categories: only selected categories are shared with full details
 */
export type CalendarSharingLevel = 'none' | 'availability' | 'details' | 'categories';

export interface CalendarShareRule {
  calendarId: string;
  calendarName?: string;
  ownerId: string;
  sharing: CalendarSharingLevel;
  sharedCategories?: EventCategory[];
}

export interface CalendarEventRecord {
  id: string;
  calendarId: string;
  ownerId: string;
  title: string;
  description?: string | null;
  startAt: number;
  endAt: number | null;
  allDay?: boolean;
  timeZone: string;
  location?: string | null;
  category: EventCategory;
  visibility: 'private' | 'shared' | 'availability';
  recurrence?: RecurrenceRule | null;
  calendarSharing?: CalendarSharingLevel;
  calendarSharedCategories?: EventCategory[];
}

export interface RecurrenceRule {
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval?: number;
  weekdays?: number[]; // 0 = Sunday .. 6 = Saturday
  count?: number | null;
  until?: number | null; // UTC ms inclusive
}

export type ViewerRelation = 'owner' | 'spouse' | 'self' | 'none';

export interface VisibleEvent {
  id: string;
  calendarId: string;
  title: string | null;
  description: string | null;
  startAt: number;
  endAt: number | null;
  allDay: boolean;
  timeZone: string;
  location: string | null;
  category: EventCategory | null;
  visibility: 'private' | 'shared' | 'availability' | 'busy';
  masked: boolean;
  ownerId: string;
  occurrenceStart: number;
  occurrenceEnd: number | null;
  recurrenceInstance?: number;
}

/**
 * Decides what a viewer may see for one event. By default personal events are never shared;
 * sharing requires an explicit shared calendar/event or availability-only rule.
 */
export function visibilityFor(event: CalendarEventRecord, relation: ViewerRelation): 'details' | 'busy' | 'hidden' {
  if (relation === 'owner' || relation === 'self') return 'details';
  if (relation === 'none') return 'hidden';
  // Spouse: an explicitly shared event or availability block is visible on its own terms.
  if (event.visibility === 'shared') return 'details';
  if (event.visibility === 'availability') return 'busy';
  // Otherwise a calendar must have been explicitly shared.
  if (event.calendarSharing === 'none' || event.calendarSharing === undefined) return 'hidden';
  if (event.calendarSharing === 'details') return 'details';
  if (event.calendarSharing === 'availability') return 'busy';
  if (event.calendarSharing === 'categories' && event.calendarSharedCategories?.includes(event.category)) return 'details';
  return 'hidden';
}

/** Applies visibility to a list of events for the spouse. Private data is stripped before leaving the server. */
export function filterEventsForViewer(events: CalendarEventRecord[], viewerId: string, spouseId: string | null): VisibleEvent[] {
  const out: VisibleEvent[] = [];
  for (const event of events) {
    const relation: ViewerRelation = event.ownerId === viewerId ? 'owner' : spouseId && event.ownerId === spouseId ? 'spouse' : 'none';
    const access = visibilityFor(event, relation);
    if (access === 'hidden') continue;
    const occurrences = expandEvent(event, { from: event.startAt - 86_400_000, to: event.startAt + 366 * 86_400_000, limit: 1 });
    const base = occurrences[0] ?? { occurrenceStart: event.startAt, occurrenceEnd: event.endAt ?? event.startAt };
    if (access === 'busy') {
      out.push({
        id: event.id, calendarId: event.calendarId, title: null, description: null, startAt: event.startAt, endAt: event.endAt,
        allDay: Boolean(event.allDay), timeZone: event.timeZone, location: null, category: null, visibility: 'busy',
        masked: true, ownerId: event.ownerId, occurrenceStart: base.occurrenceStart, occurrenceEnd: base.occurrenceEnd,
      });
    } else {
      out.push({
        id: event.id, calendarId: event.calendarId, title: event.title, description: event.description ?? null,
        startAt: event.startAt, endAt: event.endAt, allDay: Boolean(event.allDay), timeZone: event.timeZone,
        location: event.location ?? null, category: event.category, visibility: event.visibility,
        masked: false, ownerId: event.ownerId, occurrenceStart: base.occurrenceStart, occurrenceEnd: base.occurrenceEnd,
      });
    }
  }
  return out;
}

/* ---------------------------------------------------------------- Time zones and DST --------------------------- */

export function isValidTimeZone(tz: string): boolean {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}

export interface ZonedParts { year: number; month: number; day: number; hour: number; minute: number; second: number }

export function utcToZonedParts(ms: number, timeZone: string): ZonedParts {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const parts = fmt.formatToParts(new Date(ms));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute'), second: get('second') };
}

/** Offset of the zone from UTC in minutes at a given instant. */
export function zoneOffsetMinutes(ms: number, timeZone: string): number {
  const p = utcToZonedParts(ms, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - ms) / 60_000);
}

/**
 * Converts a local wall-clock time in a zone to UTC ms. Handles DST by trying both offsets around
 * the naive timestamp; for nonexistent spring-forward times it moves forward by the gap.
 */
export function zonedTimeToUtc(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): number {
  const naive = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const off1 = zoneOffsetMinutes(naive, timeZone);
  let candidate = naive - off1 * 60_000;
  const off2 = zoneOffsetMinutes(candidate, timeZone);
  if (off2 !== off1) candidate = naive - off2 * 60_000;
  const check = utcToZonedParts(candidate, timeZone);
  // If the local time does not exist (spring forward), advance by one hour.
  if (check.hour !== hour || check.minute !== minute) {
    const shifted = naive - off1 * 60_000;
    const nextOffset = zoneOffsetMinutes(shifted, timeZone);
    candidate = naive - nextOffset * 60_000;
  }
  return candidate;
}

export function localDateString(ms: number, timeZone: string): string {
  const p = utcToZonedParts(ms, timeZone);
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/* ---------------------------------------------------------------- Recurrence ----------------------------------- */

export interface Occurrence { occurrenceStart: number; occurrenceEnd: number | null; index: number }

/**
 * Expands an event's recurrence within a bounded [from, to] window. Callers must bound the range;
 * hard limits prevent runaway expansion (max 750 instances or 5 years).
 */
export function expandEvent(event: Pick<CalendarEventRecord, 'startAt' | 'endAt' | 'allDay' | 'timeZone' | 'recurrence'>,
  range: { from: number; to: number; limit?: number }): Occurrence[] {
  const limit = Math.min(range.limit ?? 400, 750);
  const maxSpan = 5 * 366 * 86_400_000;
  if (range.to - range.from > maxSpan) throw new Error('Calendar range exceeds the 5 year limit');
  const duration = event.endAt !== null ? Math.max(0, event.endAt - event.startAt) : 0;
  const rule = event.recurrence;
  if (!rule) {
    if (event.startAt >= range.from && event.startAt <= range.to) return [{ occurrenceStart: event.startAt, occurrenceEnd: event.endAt, index: 0 }];
    return [];
  }
  const interval = Math.max(1, rule.interval ?? 1);
  const startIso = localDateString(event.startAt, event.timeZone);
  const [sy, sm, sd] = startIso.split('-').map(Number) as [number, number, number];
  const p = utcToZonedParts(event.startAt, event.timeZone);
  const startHour = event.allDay ? 0 : p.hour;
  const startMinute = event.allDay ? 0 : p.minute;
  const results: Occurrence[] = [];
  let index = 0;
  const maxGuard = 5000;

  const at = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
    return event.allDay ? Date.UTC(y, m - 1, d) : zonedTimeToUtc(y, m, d, startHour, startMinute, event.timeZone);
  };
  const push = (ms: number, idx: number): boolean => {
    if (rule.until !== null && rule.until !== undefined && ms > rule.until) return false;
    if (ms > range.to) return false;
    if (ms >= range.from) {
      results.push({ occurrenceStart: ms, occurrenceEnd: event.endAt !== null ? ms + duration : null, index: idx });
      if (results.length >= limit) return false;
    }
    return true;
  };

  if (rule.frequency === 'daily') {
    let dayIso = startIso;
    for (let guard = 0; guard < maxGuard; guard++) {
      if (rule.count && index >= rule.count) break;
      const ms = at(dayIso);
      if (ms > range.to) break;
      if (ms >= event.startAt && !push(ms, index)) break;
      if (ms >= event.startAt) index++;
      dayIso = addDaysIso(dayIso, interval);
    }
  } else if (rule.frequency === 'weekly') {
    const startDow = new Date(Date.UTC(sy, sm - 1, sd)).getUTCDay();
    const weekdays = rule.weekdays?.length ? [...new Set(rule.weekdays)].sort((a, b) => a - b) : [startDow];
    let weekStart = addDaysIso(startIso, -startDow);
    let done = false;
    for (let guard = 0; guard < maxGuard && !done; guard++) {
      for (const wd of weekdays) {
        if (rule.count && index >= rule.count) { done = true; break; }
        const ms = at(addDaysIso(weekStart, wd));
        if (ms < event.startAt) continue;
        if (ms > range.to) { done = true; break; }
        if (!push(ms, index)) { done = true; break; }
        index++;
      }
      weekStart = addDaysIso(weekStart, 7 * interval);
    }
  } else if (rule.frequency === 'monthly' || rule.frequency === 'yearly') {
    const step = rule.frequency === 'monthly' ? interval : 12 * interval;
    for (let add = 0, guard = 0; guard < maxGuard; add += step, guard++) {
      if (rule.count && index >= rule.count) break;
      const totalMonths = sy * 12 + (sm - 1) + add;
      const y = Math.floor(totalMonths / 12);
      const m = (totalMonths % 12) + 1;
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const d = Math.min(sd, lastDay);
      const ms = at(`${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
      if (ms > range.to) break;
      if (ms >= event.startAt) {
        if (!push(ms, index)) break;
        index++;
      }
    }
  }
  return results;
}

/** Expands all events in a bounded range, sorted by occurrence start. */
export function expandSchedule(events: CalendarEventRecord[], from: number, to: number, limit = 750): VisibleEvent[] {
  const out: VisibleEvent[] = [];
  for (const event of events) {
    const occurrences = expandEvent(event, { from, to, limit });
    for (const occ of occurrences) {
      const access = event.visibility;
      out.push({
        id: event.id, calendarId: event.calendarId, title: event.title, description: event.description ?? null,
        startAt: event.startAt, endAt: event.endAt, allDay: Boolean(event.allDay), timeZone: event.timeZone,
        location: event.location ?? null, category: event.category, visibility: access, masked: false,
        ownerId: event.ownerId, occurrenceStart: occ.occurrenceStart, occurrenceEnd: occ.occurrenceEnd, recurrenceInstance: occ.index,
      });
    }
  }
  return out.sort((a, b) => a.occurrenceStart - b.occurrenceStart).slice(0, limit);
}

/* ---------------------------------------------------------------- ICS import/export --------------------------- */

const escapeIcs = (value: string) => value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
const unescapeIcs = (value: string) => value.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');

function icsDateUtc(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export interface IcsExportEvent {
  id: string;
  title: string;
  description?: string | null;
  startAt: number;
  endAt?: number | null;
  allDay?: boolean;
  location?: string | null;
  timeZone?: string;
  updatedAt?: number;
  recurrence?: RecurrenceRule | null;
}

/** Exports NOOR events as a standard ICS calendar. Private events must be filtered by the caller. */
export function eventsToIcs(events: IcsExportEvent[], calendarName = 'NOOR Together'): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NOOR Together//Our Life//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${escapeIcs(calendarName)}`];
  for (const e of events) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${escapeIcs(e.id)}@noor.together`);
    lines.push(`DTSTAMP:${icsDateUtc(e.updatedAt ?? e.startAt)}`);
    if (e.allDay) {
      const startDay = (e.timeZone ? localDateString(e.startAt, e.timeZone) : new Date(e.startAt).toISOString().slice(0, 10)).replaceAll('-', '');
      const endMs = (e.endAt ?? e.startAt + 86_400_000) + (e.endAt && !e.timeZone ? 0 : 0);
      const endDay = (e.timeZone ? localDateString(Math.max(e.startAt + 1, endMs), e.timeZone) : new Date(Math.max(e.startAt + 86_400_000, endMs)).toISOString().slice(0, 10)).replaceAll('-', '');
      lines.push(`DTSTART;VALUE=DATE:${startDay}`);
      lines.push(`DTEND;VALUE=DATE:${endDay}`);
    } else {
      lines.push(`DTSTART:${icsDateUtc(e.startAt)}`);
      lines.push(`DTEND:${icsDateUtc(e.endAt ?? e.startAt + 3_600_000)}`);
    }
    lines.push(`SUMMARY:${escapeIcs(e.title)}`);
    if (e.description) lines.push(`DESCRIPTION:${escapeIcs(e.description)}`);
    if (e.location) lines.push(`LOCATION:${escapeIcs(e.location)}`);
    if (e.recurrence) {
      const r = e.recurrence;
      const freq = { daily: 'DAILY', weekly: 'WEEKLY', monthly: 'MONTHLY', yearly: 'YEARLY' }[r.frequency];
      const parts = [`FREQ=${freq}`, `INTERVAL=${Math.max(1, r.interval ?? 1)}`];
      if (r.frequency === 'weekly' && r.weekdays?.length) {
        const map = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
        parts.push(`BYDAY=${r.weekdays.map((d) => map[d]).join(',')}`);
      }
      if (r.count) parts.push(`COUNT=${r.count}`);
      if (r.until) parts.push(`UNTIL=${icsDateUtc(r.until)}`);
      lines.push(`RRULE:${parts.join(';')}`);
    }
    if (e.timeZone) lines.push(`X-NOOR-TIMEZONE:${e.timeZone}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export interface ParsedIcsEvent {
  externalUid: string;
  title: string;
  description: string | null;
  location: string | null;
  startAt: number;
  endAt: number | null;
  allDay: boolean;
  timeZone: string | null;
  recurrence: RecurrenceRule | null;
}

function parseIcsDate(value: string, params: string): { ms: number; allDay: boolean; timeZone: string | null } | null {
  const tzid = /TZID=([^;:]+)/.exec(params)?.[1] ?? null;
  const allDay = /VALUE=DATE(?!-TIME)/.test(params) || /^\d{8}$/.test(value);
  if (allDay) {
    const m = /^(\d{4})(\d{2})(\d{2})/.exec(value);
    if (!m) return null;
    return { ms: Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])), allDay: true, timeZone: tzid };
  }
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/.exec(value);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (z) return { ms: Date.UTC(+y!, +mo! - 1, +d!, +h!, +mi!, +s!), allDay: false, timeZone: null };
  if (tzid && isValidTimeZone(tzid)) return { ms: zonedTimeToUtc(+y!, +mo!, +d!, +h!, +mi!, tzid), allDay: false, timeZone: tzid };
  return { ms: Date.UTC(+y!, +mo! - 1, +d!, +h!, +mi!, +s!), allDay: false, timeZone: null };
}

/** Parses VEVENTs from an ICS feed. Rejects oversized input; supports folded lines and basic RRULEs. */
export function parseIcs(text: string): ParsedIcsEvent[] {
  if (text.length > 2_000_000) throw new Error('ICS file is too large (max 2 MB)');
  const unfolded = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const events: ParsedIcsEvent[] = [];
  let current: Record<string, string> | null = null;
  let currentParams: Record<string, string> = {};
  for (const line of unfolded) {
    if (line === 'BEGIN:VEVENT') { current = {}; currentParams = {}; continue; }
    if (line === 'END:VEVENT') {
      if (current) {
        const start = current.DTSTART ? parseIcsDate(current.DTSTART, currentParams.DTSTART ?? '') : null;
        if (start && current.SUMMARY) {
          const end = current.DTEND ? parseIcsDate(current.DTEND, currentParams.DTEND ?? '') : null;
          let recurrence: RecurrenceRule | null = null;
          if (current.RRULE) {
            const fields = Object.fromEntries(current.RRULE.split(';').map((p) => p.split('=') as [string, string]));
            const freq = { DAILY: 'daily', WEEKLY: 'weekly', MONTHLY: 'monthly', YEARLY: 'yearly' }[fields.FREQ ?? ''] as RecurrenceRule['frequency'] | undefined;
            if (freq) {
              const dayMap: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
              recurrence = {
                frequency: freq,
                interval: fields.INTERVAL ? Math.max(1, Number(fields.INTERVAL) || 1) : 1,
                weekdays: fields.BYDAY ? fields.BYDAY.split(',').map((d) => dayMap[d]).filter((v): v is number => v !== undefined) : undefined,
                count: fields.COUNT ? Number(fields.COUNT) : null,
                until: fields.UNTIL && /^\d{8}T/.test(fields.UNTIL) ? Date.parse(fields.UNTIL.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/, '$1-$2-$3T$4:$5:$6Z')) : null,
              };
            }
          }
          events.push({
            externalUid: current.UID ?? `imported-${start.ms}-${events.length}`,
            title: unescapeIcs(current.SUMMARY).slice(0, 200),
            description: current.DESCRIPTION ? unescapeIcs(current.DESCRIPTION).slice(0, 4000) : null,
            location: current.LOCATION ? unescapeIcs(current.LOCATION).slice(0, 300) : null,
            startAt: start.ms, endAt: end?.ms ?? null, allDay: start.allDay,
            timeZone: start.timeZone ?? (current['X-NOOR-TIMEZONE'] ?? null),
            recurrence,
          });
        }
      }
      current = null; currentParams = {};
      continue;
    }
    if (!current) continue;
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const keyPart = line.slice(0, colon);
    const value = line.slice(colon + 1);
    const [key, ...params] = keyPart.split(';');
    if (!key) continue;
    current[key] = value;
    currentParams[key] = params.join(';');
  }
  return events;
}
