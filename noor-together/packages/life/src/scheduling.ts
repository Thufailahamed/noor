/**
 * Deterministic interval scheduling engine for Our Life (Phase 8.1).
 *
 * Assumptions (documented in docs/INTELLIGENT_SCHEDULING.md):
 * - Fixed appointments (confirmed calendar events, including spouse availability-only busy blocks)
 *   are never moved or shortened.
 * - Flexible tasks are placed only inside user-entered working hours for that weekday; when the
 *   weekday has no working-hours entry we fall back to the user's preferred planning hours.
 *   Both are explicit user settings. An empty calendar alone never makes a person available.
 * - Quiet hours are excluded from suggested work. Optional buffers/breaks are reserved around
 *   flexible tasks only; appointments stay exactly where they are.
 * - All arithmetic is integer UTC milliseconds. Local wall-clock windows respect time zones and DST
 *   via the time-zone helpers in `calendar.ts`.
 * - Suggestions are never written to calendars automatically.
 */

import { addDaysIso, localDateString, utcToZonedParts, zonedTimeToUtc, type RecurrenceRule } from './calendar';

export interface TimeInterval { start: number; end: number }
export interface LocalWindow { start: string; end: string } // HH:MM local wall clock

export type WeekdayKey = '0' | '1' | '2' | '3' | '4' | '5' | '6';

export interface SchedulingPreferences {
  timeZone: string;
  /** Local working windows per weekday (0 Sunday..6 Saturday). Empty/undefined day falls back to planningHours. */
  workingHours?: Partial<Record<WeekdayKey, LocalWindow[]>>;
  /** Preferred planning hours used when no working-hours window exists for a day. */
  planningHours: LocalWindow[];
  quietHours?: LocalWindow[];
  minimumNoticeMinutes?: number;
  maxContinuousMinutes?: number;
  breakMinutes?: number;
  travelBufferMinutes?: number;
  maxFlexibleMinutesPerDay?: number;
}

export const DEFAULT_PLANNING_HOURS: LocalWindow[] = [{ start: '09:00', end: '21:00' }];
export const DEFAULT_SCHEDULING_PREFERENCES: SchedulingPreferences = {
  timeZone: 'UTC',
  planningHours: DEFAULT_PLANNING_HOURS,
  quietHours: [{ start: '22:00', end: '06:00' }],
  minimumNoticeMinutes: 0,
  maxContinuousMinutes: 120,
  breakMinutes: 5,
  travelBufferMinutes: 0,
  maxFlexibleMinutesPerDay: 480,
};

export interface BusyInterval extends TimeInterval {
  /** True when this is a confirmed appointment. Defaults to true. */
  fixed?: boolean;
  source?: 'calendar' | 'task' | 'block' | 'rest' | 'quiet';
  title?: string | null;
  masked?: boolean;
  calendarEventId?: string;
}

export interface ScheduleTask {
  id: string;
  title: string;
  durationMinutes: number;
  /** Priority 1 (highest) to 5. Ties break by due date and input order. */
  priority?: number;
  dueAt?: number | null;
  /** Latest acceptable end timestamp. If absent and dueAt exists, dueAt is the deadline. */
  latestEnd?: number | null;
  earliestStart?: number | null;
  /** Task dependencies: this task is scheduled after all dependencies finish. */
  dependsOn?: string[];
  /** Optional per-task buffer (overrides preferences.travelBufferMinutes when set). */
  bufferBeforeMinutes?: number;
  bufferAfterMinutes?: number;
  category?: string;
  fixed?: boolean;
  optional?: boolean;
  preferredWindow?: LocalWindow[];
}

export interface ScheduledBlock {
  id: string;
  kind: 'fixed' | 'flexible' | 'break';
  taskId: string | null;
  title: string;
  start: number;
  end: number;
  fixed: boolean;
  category?: string | null;
  reason?: string;
  dependencyIds?: string[];
}

export interface ScheduleSuggestion {
  date: string;
  timeZone: string;
  blocks: ScheduledBlock[];
  unscheduled: Array<{ taskId: string; title: string; reason: 'insufficient_time' | 'deadline_unreachable' | 'depends_on_unscheduled' | 'invalid_duration' | 'quiet_day' }>;
  totalFlexibleMinutes: number;
  assumptions: string[];
  generatedAt: number;
  /** True because this is a suggestion and never a confirmed calendar change. */
  requiresConfirmation: boolean;
}

/* ---------------------------------------------------------------- Interval algebra -------------------------- */

export function mergeIntervals(intervals: TimeInterval[]): TimeInterval[] {
  const valid = intervals.filter((i) => i.end > i.start).sort((a, b) => a.start - b.start || a.end - b.end);
  const out: TimeInterval[] = [];
  for (const cur of valid) {
    const last = out[out.length - 1];
    if (last && cur.start <= last.end) {
      if (cur.end > last.end) last.end = cur.end;
    } else out.push({ ...cur });
  }
  return out;
}

export function intersectIntervals(a: TimeInterval[], b: TimeInterval[]): TimeInterval[] {
  const left = mergeIntervals(a); const right = mergeIntervals(b);
  const out: TimeInterval[] = [];
  let i = 0; let j = 0;
  while (i < left.length && j < right.length) {
    const start = Math.max(left[i]!.start, right[j]!.start);
    const end = Math.min(left[i]!.end, right[j]!.end);
    if (end > start) out.push({ start, end });
    if (left[i]!.end < right[j]!.end) i += 1; else j += 1;
  }
  return out;
}

export function subtractIntervals(base: TimeInterval[], busy: TimeInterval[]): TimeInterval[] {
  const mergedBusy = mergeIntervals(busy);
  const out: TimeInterval[] = [];
  for (const slot of mergeIntervals(base)) {
    let cursor = slot.start;
    for (const b of mergedBusy) {
      if (b.end <= cursor) continue;
      if (b.start >= slot.end) break;
      if (b.start > cursor) out.push({ start: cursor, end: b.start });
      cursor = Math.max(cursor, b.end);
      if (cursor >= slot.end) break;
    }
    if (cursor < slot.end) out.push({ start: cursor, end: slot.end });
  }
  return out;
}

export function minutesToMs(minutes: number): number { return Math.round(minutes * 60_000); }
export function msToMinutes(ms: number): number { return Math.round(ms / 60_000); }

function parseHhMm(value: string): number {
  const [h, m] = value.split(':').map(Number) as [number, number];
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 24 || m < 0 || m > 59 || (h === 24 && m !== 0)) throw new Error(`Invalid local time: ${value}`);
  return h * 60 + m;
}

/** Converts local wall-clock windows on one date into UTC intervals. Windows ending at 24:00 are supported. */
export function localWindowsToIntervals(dateIso: string, windows: LocalWindow[], timeZone: string): TimeInterval[] {
  const [y, m, d] = dateIso.split('-').map(Number) as [number, number, number];
  const out: TimeInterval[] = [];
  for (const w of windows) {
    const startMin = parseHhMm(w.start); const endMin = parseHhMm(w.end);
    if (endMin <= startMin) continue;
    const start = zonedTimeToUtc(y, m, d, Math.floor(startMin / 60), startMin % 60, timeZone);
    let end: number;
    if (endMin === 1440) {
      const nextDay = addDaysIso(dateIso, 1);
      const [ny, nm, nd] = nextDay.split('-').map(Number) as [number, number, number];
      end = zonedTimeToUtc(ny, nm, nd, 0, 0, timeZone);
    } else end = zonedTimeToUtc(y, m, d, Math.floor(endMin / 60), endMin % 60, timeZone);
    if (end > start) out.push({ start, end });
  }
  return mergeIntervals(out);
}

/** Local clock hour (0-23) for a UTC timestamp in a time zone. */
export function localHour(ms: number, timeZone: string): number {
  return utcToZonedParts(ms, timeZone).hour;
}

export function weekdayOfDate(dateIso: string): WeekdayKey {
  const [y, m, d] = dateIso.split('-').map(Number) as [number, number, number];
  return String(new Date(Date.UTC(y, m - 1, d)).getUTCDay()) as WeekdayKey;
}

/** Effective availability windows for a date: working hours if set for the weekday, else planning hours, minus quiet hours. */
export function availabilityWindowsForDate(prefs: SchedulingPreferences, dateIso: string): TimeInterval[] {
  const tz = prefs.timeZone;
  const dayKey = weekdayOfDate(dateIso);
  const working = prefs.workingHours?.[dayKey];
  const baseWindows = working && working.length ? working : prefs.planningHours;
  const base = localWindowsToIntervals(dateIso, baseWindows, tz);
  // Quiet hours can span midnight: expand from previous and current date, plus next morning.
  const quietLocal = prefs.quietHours ?? [];
  if (!quietLocal.length) return base;
  const prevDate = addDaysIso(dateIso, -1);
  const nextDate = addDaysIso(dateIso, 1);
  const quiet = [
    ...localWindowsToIntervals(prevDate, quietLocal, tz),
    ...localWindowsToIntervals(dateIso, quietLocal, tz),
    ...localWindowsToIntervals(nextDate, quietLocal, tz),
  ];
  return subtractIntervals(base, quiet);
}

export interface SuggestScheduleInput {
  date: string;
  now: number;
  preferences: SchedulingPreferences;
  /** Authorized busy intervals (confirmed appointments only are treated as fixed). */
  busy: BusyInterval[];
  tasks: ScheduleTask[];
  /** Additional manual blocks (e.g. user-reserved time blocks). */
  reserved?: Array<TimeInterval & { id?: string; title?: string }>;
  /** Include existing fixed appointments in the output timeline for preview. */
  includeFixed?: boolean;
}

/** Builds one deterministic daily schedule suggestion. Never modifies confirmed events. */
export function suggestSchedule(input: SuggestScheduleInput): ScheduleSuggestion {
  const prefs = { ...DEFAULT_SCHEDULING_PREFERENCES, ...input.preferences };
  const tz = prefs.timeZone;
  const dayStart = zonedTimeToUtc(...(input.date.split('-').map(Number) as [number, number, number]), 0, 0, tz);
  const nextDate = addDaysIso(input.date, 1);
  const dayEnd = zonedTimeToUtc(...(nextDate.split('-').map(Number) as [number, number, number]), 0, 0, tz);
  const assumptions: string[] = [
    'Confirmed appointments are fixed and are never moved automatically.',
    'Flexible tasks are placed only inside your working hours (or preferred planning hours when no working hours are set) and outside quiet hours.',
    'This is a suggestion for your review; accepting it is required before anything changes.',
  ];
  if (!prefs.workingHours || !Object.keys(prefs.workingHours).length) assumptions.push('No working hours were entered, so preferred planning hours were used.');
  if ((prefs.travelBufferMinutes ?? 0) > 0) assumptions.push(`Optional travel buffer of ${prefs.travelBufferMinutes} minutes can be reserved around flexible tasks.`);

  // Only fixed busy intervals block the schedule; flexible existing blocks are suggestions the user can move.
  const fixedBusy = mergeIntervals(input.busy.filter((b) => b.fixed !== false).map((b) => ({ start: b.start, end: b.end })));
  const reserved = mergeIntervals((input.reserved ?? []).map((r) => ({ start: r.start, end: r.end })));
  const availability = availabilityWindowsForDate(prefs, input.date);
  const earliest = input.now + Math.max(0, prefs.minimumNoticeMinutes ?? 0) * 60_000;
  const working = subtractIntervals(availability, [...fixedBusy, ...reserved])
    .map((i) => ({ start: Math.max(i.start, earliest), end: i.end }))
    .filter((i) => i.end > i.start);

  const maxFlexible = minutesToMs(prefs.maxFlexibleMinutesPerDay ?? 480);
  let flexibleUsed = 0;

  const blocks: ScheduledBlock[] = [];
  if (input.includeFixed !== false) {
    for (const b of input.busy) {
      if (b.fixed === false) continue;
      if (b.end <= dayStart || b.start >= dayEnd) continue;
      blocks.push({
        id: `fixed:${b.calendarEventId ?? `${b.start}`}`, kind: 'fixed', taskId: null,
        title: b.title || 'Busy', start: b.start, end: b.end, fixed: true, category: 'appointment',
        reason: b.masked ? 'Unavailable (details private)' : undefined,
      });
    }
    for (const r of input.reserved ?? []) {
      if (r.end <= dayStart || r.start >= dayEnd) continue;
      blocks.push({ id: r.id ?? `reserved:${r.start}`, kind: 'fixed', taskId: null, title: r.title ?? 'Reserved time', start: r.start, end: r.end, fixed: true, category: 'reserved' });
    }
  }

  // Order: priority, deadline, dependency friendliness, input order.
  const indexed = input.tasks.map((task, index) => ({ task, index }));
  const sorted = [...indexed].sort((a, b) => {
    const pa = a.task.priority ?? 3; const pb = b.task.priority ?? 3;
    if (pa !== pb) return pa - pb;
    const da = a.task.dueAt ?? a.task.latestEnd ?? Number.MAX_SAFE_INTEGER;
    const db = b.task.dueAt ?? b.task.latestEnd ?? Number.MAX_SAFE_INTEGER;
    if (da !== db) return da - db;
    const depA = (a.task.dependsOn ?? []).length; const depB = (b.task.dependsOn ?? []).length;
    if (depA !== depB) return depA - depB;
    return a.index - b.index;
  });

  const unscheduled: ScheduleSuggestion['unscheduled'] = [];
  const placed = new Map<string, { start: number; end: number }>();
  const unscheduledReasons = new Map<string, ScheduleSuggestion['unscheduled'][number]['reason']>();
  // Work on a mutable local availability list so each placement consumes capacity.
  const remaining = working.map((i) => ({ ...i }));

  for (const { task } of sorted) {
    if (!Number.isFinite(task.durationMinutes) || task.durationMinutes <= 0) {
      unscheduled.push({ taskId: task.id, title: task.title, reason: 'invalid_duration' });
      unscheduledReasons.set(task.id, 'invalid_duration');
      continue;
    }
    const deps = task.dependsOn ?? [];
    let depReady = true; const latest = task.latestEnd ?? task.dueAt ?? null;
    let earliestForTask = Math.max(task.earliestStart ?? 0, earliest);
    for (const depId of deps) {
      const d = placed.get(depId);
      if (!d) {
        const depTask = input.tasks.find((t) => t.id === depId);
        if (depTask) {
          depReady = false; unscheduled.push({ taskId: task.id, title: task.title, reason: 'depends_on_unscheduled' });
          unscheduledReasons.set(task.id, 'depends_on_unscheduled');
        }
        continue;
      }
      earliestForTask = Math.max(earliestForTask, d.end);
    }
    if (!depReady) continue;
    const durationMs = minutesToMs(task.durationMinutes);
    if (flexibleUsed + durationMs > maxFlexible) {
      unscheduled.push({ taskId: task.id, title: task.title, reason: 'insufficient_time' });
      unscheduledReasons.set(task.id, 'insufficient_time');
      continue;
    }
    const bufferBefore = minutesToMs(task.bufferBeforeMinutes ?? 0);
    const bufferAfter = minutesToMs(task.bufferAfterMinutes ?? 0);
    const breakGap = minutesToMs(prefs.breakMinutes ?? 0);
    const preferred = task.preferredWindow?.length ? localWindowsToIntervals(input.date, task.preferredWindow, tz) : null;

    let placedInterval: TimeInterval | null = null;
    // Gather candidate free intervals respecting effective earliest and deadline.
    const examine = preferred ? intersectIntervals(remaining, preferred) : remaining;
    for (const free of examine) {
      let start = Math.max(free.start, earliestForTask);
      if (preferred) start = Math.max(start, preferred[0]!.start);
      // Round up to next 5-minute boundary for readable suggestions.
      const step = minutesToMs(5);
      start = Math.ceil(start / step) * step;
      const candidateEnd = start + durationMs;
      const latestEnd = latest ?? Number.MAX_SAFE_INTEGER;
      if (candidateEnd > free.end || candidateEnd > latestEnd) continue;
      // Check that no existing flexible block sits directly against buffer/break requirements.
      const conflict = blocks.some((b) => b.kind !== 'fixed' && start - bufferBefore < b.end + breakGap && candidateEnd + bufferAfter > b.start);
      if (conflict) continue;
      placedInterval = { start, end: candidateEnd };
      break;
    }
    if (!placedInterval) {
      // Compare the deadline with the earliest possible available start (not merely "now").
      const earliestPossibleCapacity = examine.reduce((min, free) => free.end - free.start >= durationMs ? Math.min(min, free.start) : min, Number.MAX_SAFE_INTEGER);
      const reason = latest !== null && (latest < earliestForTask + durationMs || latest < earliestPossibleCapacity + durationMs) ? 'deadline_unreachable' : 'insufficient_time';
      unscheduled.push({ taskId: task.id, title: task.title, reason });
      unscheduledReasons.set(task.id, reason);
      continue;
    }
    // Reserve buffer+break in availability to keep later tasks separated.
    const occupiedStart = placedInterval.start - bufferBefore;
    const occupiedEnd = placedInterval.end + bufferAfter + breakGap;
    for (let i = remaining.length - 1; i >= 0; i--) {
      const free = remaining[i]!;
      if (occupiedEnd <= free.start || occupiedStart >= free.end) continue;
      const replacement: TimeInterval[] = [];
      if (occupiedStart > free.start) replacement.push({ start: free.start, end: Math.max(free.start, occupiedStart) });
      if (occupiedEnd < free.end) replacement.push({ start: Math.min(free.end, occupiedEnd), end: free.end });
      remaining.splice(i, 1, ...replacement);
    }
    placed.set(task.id, placedInterval);
    flexibleUsed += durationMs;
    blocks.push({
      id: `flex:${task.id}`, kind: 'flexible', taskId: task.id, title: task.title,
      start: placedInterval.start, end: placedInterval.end, fixed: false, category: task.category ?? null,
      reason: task.optional ? 'Optional suggestion' : deps.length ? `Scheduled after ${deps.length} dependency${deps.length === 1 ? '' : 's'}` : 'Suggested flexible slot',
      dependencyIds: deps.length ? deps : undefined,
    });
  }

  // Add explicit breaks where continuous flexible blocks would exceed maxContinuousMinutes.
  const maxContinuous = minutesToMs(prefs.maxContinuousMinutes ?? 120);
  const breakMs = minutesToMs(Math.max(prefs.breakMinutes ?? 0, 5));
  const flexibleBlocks = blocks.filter((b) => b.kind === 'flexible').sort((a, b) => a.start - b.start);
  for (let i = 1; i < flexibleBlocks.length; i++) {
    const prev = flexibleBlocks[i - 1]!; const cur = flexibleBlocks[i]!;
    if (cur.start - prev.start >= maxContinuous && cur.start - breakMs >= prev.end && blocks.every((b) => b.kind === 'fixed' && cur.start - breakMs < b.end && cur.start > b.start)) {
      // Only add a decorative break block if the gap is genuinely free.
      const gapFree = blocks.every((b) => b.kind === 'break' || b.end <= cur.start - breakMs || b.start >= cur.start);
      if (gapFree) blocks.push({ id: `break:${i}`, kind: 'break', taskId: null, title: 'Short break', start: cur.start - breakMs, end: cur.start, fixed: false, category: 'break' });
    }
  }

  blocks.sort((a, b) => a.start - b.start || (a.kind === 'fixed' ? 0 : 1) - (b.kind === 'fixed' ? 0 : 1));
  return {
    date: input.date, timeZone: tz, blocks,
    unscheduled: unscheduled.sort((a, b) => a.taskId.localeCompare(b.taskId)),
    totalFlexibleMinutes: Math.round(flexibleUsed / 60_000),
    assumptions, generatedAt: input.now, requiresConfirmation: true,
  };
}

/** Expands a set of busy intervals from already-authorized calendar occurrences. Masked entries remain anonymous busy blocks. */
export function busyFromOccurrences(events: Array<{ id: string; startAt?: number; endAt?: number | null; occurrenceStart?: number; occurrenceEnd?: number | null; allDay?: boolean; masked?: boolean; title?: string | null; fixed?: boolean }>): BusyInterval[] {
  const out: BusyInterval[] = [];
  for (const e of events) {
    const start = e.occurrenceStart ?? e.startAt; const end = e.occurrenceEnd ?? e.endAt ?? (start !== undefined ? start + 3_600_000 : undefined);
    if (start === undefined || end === undefined) continue;
    out.push({
      start, end, fixed: e.fixed !== false, source: 'calendar',
      title: e.masked ? null : e.title ?? null, masked: Boolean(e.masked), calendarEventId: e.id,
    });
  }
  return out;
}

/* ---------------------------------------------------------------- Find Time Together -------------------------- */

export type TimeOfDayPreference = 'any' | 'morning' | 'afternoon' | 'evening' | 'night';

export const timeOfDayWindows: Record<Exclude<TimeOfDayPreference, 'any'>, { start: number; end: number }> = {
  morning: { start: 6 * 60, end: 12 * 60 },
  afternoon: { start: 12 * 60, end: 17 * 60 },
  evening: { start: 17 * 60, end: 22 * 60 },
  night: { start: 20 * 60, end: 23 * 60 + 30 },
};

export interface MutualTimeInput {
  /** UTC range to search, typically 1–31 days and max 62 days. */
  from: number;
  to: number;
  durationMinutes: number;
  now: number;
  minimumNoticeMinutes?: number;
  timeOfDay?: TimeOfDayPreference;
  /** Each spouse's authorized free intervals, already computed server-side for that user. */
  myFree: TimeInterval[];
  partnerFree: TimeInterval[];
  /** Optional preferred date range already encoded in from/to; optional preferred weekdays 0-6. */
  preferredWeekdays?: number[];
  maxSuggestions?: number;
  stepMinutes?: number;
  requesterTimeZone: string;
  partnerTimeZone?: string | null;
  activityType?: string | null;
}

export interface MutualTimeSlot {
  start: number;
  end: number;
  requesterLocalLabel: string;
  partnerLocalLabel: string | null;
  durationMinutes: number;
}

function formatLocalSlot(ms: number, tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
  }
}

/**
 * Intersects two spouses' pre-computed free interval lists. Private event titles never enter this
 * function; the API computes each user's free time from only what that user may see (their own
 * events plus shared events plus spouse busy blocks where availability sharing is enabled).
 */
export function findMutualTimes(input: MutualTimeInput): { durationMinutes: number; timeZone: string; slots: MutualTimeSlot[]; assumptions: string[]; privacyNote: string } {
  if (input.durationMinutes < 15 || input.durationMinutes > 720) throw new Error('Duration must be between 15 minutes and 12 hours');
  if (input.to <= input.from) throw new Error('Search range must end after it starts');
  if (input.to - input.from > 62 * 86_400_000) throw new Error('Search range is limited to 62 days');
  const step = Math.max(5, input.stepMinutes ?? 15);
  const notice = input.now + Math.max(input.minimumNoticeMinutes ?? 0, 0) * 60_000;
  const rangeStart = Math.max(input.from, notice);
  const durationMs = minutesToMs(input.durationMinutes);
  const both = intersectIntervals(
    input.myFree.map((i) => ({ start: Math.max(i.start, rangeStart), end: i.end })),
    input.partnerFree.map((i) => ({ start: Math.max(i.start, rangeStart), end: i.end })),
  );
  const stepMs = minutesToMs(step);
  const candidateStarts: number[] = [];
  for (const interval of both) {
    let start = Math.ceil(interval.start / stepMs) * stepMs;
    while (start + durationMs <= interval.end) {
      if (!input.timeOfDay || input.timeOfDay === 'any' || input.preferredWeekdays?.length) {
        // handled below
      }
      candidateStarts.push(start);
      start += stepMs;
    }
  }
  const filtered = candidateStarts.filter((start) => {
    if (input.timeOfDay && input.timeOfDay !== 'any') {
      const win = timeOfDayWindows[input.timeOfDay];
      const local = utcToZonedParts(start, input.requesterTimeZone);
      const mins = local.hour * 60 + local.minute;
      const endLocal = utcToZonedParts(start + durationMs, input.requesterTimeZone);
      const endMins = endLocal.day === local.day ? endLocal.hour * 60 + endLocal.minute : 24 * 60;
      if (mins < win.start || endMins > win.end) return false;
    }
    if (input.preferredWeekdays?.length) {
      const p = utcToZonedParts(start, input.requesterTimeZone);
      const dow = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
      if (!input.preferredWeekdays.includes(dow)) return false;
    }
    return true;
  });
  // Deduplicate adjacent suggestions: prefer variety across days when possible, but deterministic chronological.
  const max = Math.min(input.maxSuggestions ?? 5, 10);
  const selected: number[] = [];
  for (const start of filtered) {
    if (selected.some((s) => Math.abs(s - start) < durationMs)) continue;
    selected.push(start);
    if (selected.length >= max) break;
  }
  return {
    durationMinutes: input.durationMinutes,
    timeZone: input.requesterTimeZone,
    slots: selected.map((start) => ({
      start, end: start + durationMs,
      requesterLocalLabel: formatLocalSlot(start, input.requesterTimeZone),
      partnerLocalLabel: input.partnerTimeZone ? formatLocalSlot(start, input.partnerTimeZone) : null,
      durationMinutes: input.durationMinutes,
    })),
    assumptions: [
      'Only mutually free time based on authorized availability is shown. A confirmed appointment is never moved automatically.',
      input.timeOfDay && input.timeOfDay !== 'any' ? `Filtered to ${input.timeOfDay} hours in your local time.` : 'Any time of day was allowed.',
      `Minimum notice: ${input.minimumNoticeMinutes ?? 0} minutes.`,
    ],
    privacyNote: 'Private appointment titles and details are never revealed. Only free/busy timing is used.',
  };
}

/** Free intervals for one user given their own authorized busy events and working/planning windows. */
export function freeIntervalsForUser(input: {
  from: number; to: number; timeZone: string;
  busy: TimeInterval[];
  workingHours?: Partial<Record<WeekdayKey, LocalWindow[]>>;
  planningHours?: LocalWindow[];
  quietHours?: LocalWindow[];
  maxDays?: number;
}): TimeInterval[] {
  const maxDays = input.maxDays ?? 62;
  const startDate = localDateString(input.from, input.timeZone);
  const endDate = localDateString(input.to, input.timeZone);
  const days: string[] = [];
  let cursor = startDate; let guard = 0;
  while (cursor <= endDate && guard++ < maxDays + 2) { days.push(cursor); cursor = addDaysIso(cursor, 1); }
  const windows: TimeInterval[] = [];
  for (const day of days) {
    const prefs: SchedulingPreferences = {
      timeZone: input.timeZone,
      workingHours: input.workingHours,
      planningHours: input.planningHours ?? DEFAULT_PLANNING_HOURS,
      quietHours: input.quietHours,
    };
    windows.push(...availabilityWindowsForDate(prefs, day));
  }
  const bounded = windows.map((w) => ({ start: Math.max(w.start, input.from), end: Math.min(w.end, input.to) })).filter((w) => w.end > w.start);
  return subtractIntervals(bounded, input.busy);
}

/** Computes next occurrence of a recurring rule within a bounded window (used for forecast/autopilot preview). */
export function expandRecurrenceDates(rule: RecurrenceRule, startAt: number, timeZone: string, range: { from: number; to: number; limit?: number }): number[] {
  const limit = Math.min(rule.count ?? range.limit ?? 60, range.limit ?? 60, 400);
  const out: number[] = [];
  const anchorParts = utcToZonedParts(startAt, timeZone);
  const anchorDate = localDateString(startAt, timeZone);
  const interval = Math.max(1, rule.interval ?? 1);
  let cursor = anchorDate; let guard = 0;
  while (out.length < limit && guard++ < 2000) {
    const [y, m, d] = cursor.split('-').map(Number) as [number, number, number];
    const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const include = rule.frequency === 'weekly' && rule.weekdays?.length ? rule.weekdays.includes(weekday) : true;
    if (include) {
      const ms = zonedTimeToUtc(y, m, d, anchorParts.hour, anchorParts.minute, timeZone);
      if (rule.until && ms > rule.until) break;
      if (ms >= range.from && ms <= range.to) out.push(ms);
      if (ms > range.to && cursor > anchorDate) break;
    }
    if (rule.frequency === 'daily') cursor = addDaysIso(cursor, interval);
    else if (rule.frequency === 'weekly') cursor = addDaysIso(cursor, 7 * interval);
    else if (rule.frequency === 'monthly') {
      const nm = m - 1 + interval; const ny = y + Math.floor(nm / 12); const mm = (nm % 12) + 1;
      const last = new Date(Date.UTC(ny, mm, 0)).getUTCDate();
      cursor = `${String(ny).padStart(4, '0')}-${String(mm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
    } else {
      const ny = y + interval; const last = new Date(Date.UTC(ny, m, 0)).getUTCDate();
      cursor = `${String(ny).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
    }
  }
  return out;
}
