/**
 * Daily planning, Morning Briefing, Evening Review and weekly/annual planning builders.
 * Pure deterministic functions; API routes load only authorized records and pass them in.
 */

import { addDaysIso, localDateString, utcToZonedParts, zonedTimeToUtc, type RecurrenceRule } from './calendar';

export interface DailyEventInput {
  id: string; title: string | null; masked?: boolean; startAt: number; endAt?: number | null; occurrenceStart?: number; occurrenceEnd?: number | null;
  allDay?: boolean; location?: string | null; category?: string | null; visibility: string;
}
export interface DailyTaskInput {
  id: string; title: string; status: string; priority?: string; dueDate?: string | null; dueAt?: number | null; category?: string | null;
  assignedTo?: string | null; createdBy?: string | null; visibility?: string; estimatedMinutes?: number | null; scope?: string;
}
export interface DailyTimeBlockInput {
  id: string; title: string; startAt: number; endAt: number; blockType: string; taskId?: string | null; flexible?: boolean; status?: string; color?: string | null; notes?: string | null;
}
export interface DailyMealInput { id: string; meal: string; title: string; servings?: number; status?: string; recipeId?: string | null }
export interface DailyRoutineInput { id: string; title: string; cadence: string; timeOfDay?: string | null; completed?: boolean; items?: Array<{ id: string; title: string; done?: boolean }> }
export interface DailyReminderInput { id: string; title: string; dueAt: number; category: string; status?: string }
export interface DailySuggestionInput { id: string; title: string; startAt?: number | null; endAt?: number | null; durationMinutes?: number; kind?: string; taskId?: string | null; hidden?: boolean }

export type TimelineItemKind = 'event' | 'task' | 'time_block' | 'meal' | 'routine' | 'reminder' | 'suggestion' | 'break';

export interface TimelineItem {
  id: string;
  kind: TimelineItemKind;
  sourceId: string;
  title: string;
  subtitle: string | null;
  startAt: number | null;
  endAt: number | null;
  allDay: boolean;
  fixed: boolean;
  movable: boolean;
  optional: boolean;
  status: 'planned' | 'done' | 'overdue' | 'suggestion' | 'masked';
  category: string | null;
  masked?: boolean;
  icon: string;
}

export interface DailyTimeline {
  date: string;
  timeZone: string;
  items: TimelineItem[];
  fixedCount: number;
  flexibleCount: number;
  completedCount: number;
  assumptions: string[];
  privacy: string;
}

const MEAL_DEFAULT_TIME: Record<string, string> = { breakfast: '08:00', suhoor: '05:00', lunch: '13:00', dinner: '19:00', iftar: '18:30', snack: '16:00', custom: '12:00' };

function atLocal(dateIso: string, time: string, tz: string): number {
  const [y, m, d] = dateIso.split('-').map(Number) as [number, number, number];
  const [h, min] = time.split(':').map(Number) as [number, number];
  return zonedTimeToUtc(y, m, d, h, min, tz);
}

/** Builds the chronological daily timeline. Fixed appointments are distinct from flexible tasks/suggestions. */
export function buildDailyTimeline(input: {
  date: string;
  timeZone: string;
  now: number;
  events: DailyEventInput[];
  tasks: DailyTaskInput[];
  timeBlocks?: DailyTimeBlockInput[];
  meals?: DailyMealInput[];
  routines?: DailyRoutineInput[];
  reminders?: DailyReminderInput[];
  suggestions?: DailySuggestionInput[];
  hideOptionalSuggestions?: boolean;
}): DailyTimeline {
  const tz = input.timeZone;
  const items: TimelineItem[] = [];
  const dayStart = atLocal(input.date, '00:00', tz);
  const dayEnd = atLocal(addDaysIso(input.date, 1), '00:00', tz);

  for (const e of input.events) {
    const start = e.occurrenceStart ?? e.startAt;
    const end = e.occurrenceEnd ?? e.endAt ?? start;
    if (end <= dayStart || start >= dayEnd) continue;
    items.push({
      id: `event:${e.id}:${start}`, kind: 'event', sourceId: e.id, title: e.masked ? 'Busy' : e.title ?? 'Event',
      subtitle: e.masked ? 'Details private' : e.location ?? null, startAt: start, endAt: end, allDay: Boolean(e.allDay),
      fixed: true, movable: false, optional: false, status: e.masked ? 'masked' : 'planned',
      category: e.masked ? null : e.category ?? null, masked: Boolean(e.masked), icon: 'calendar-outline',
    });
  }

  for (const b of input.timeBlocks ?? []) {
    if (b.endAt <= dayStart || b.startAt >= dayEnd) continue;
    items.push({
      id: `block:${b.id}`, kind: b.blockType === 'break' ? 'break' : 'time_block', sourceId: b.id, title: b.title,
      subtitle: b.notes ?? null, startAt: b.startAt, endAt: b.endAt, allDay: false, fixed: !b.flexible,
      movable: Boolean(b.flexible), optional: false, status: b.status === 'completed' ? 'done' : 'planned',
      category: b.blockType, icon: b.blockType === 'break' ? 'cafe-outline' : 'time-outline',
    });
  }

  for (const t of input.tasks) {
    const done = t.status === 'done';
    const overdue = !done && Boolean(t.dueDate && t.dueDate < input.date);
    const start = t.dueAt ?? (t.dueDate === input.date ? atLocal(input.date, '09:00', tz) : null);
    if (t.dueDate !== input.date && t.dueAt === null && !overdue) continue;
    const durationMinutes = t.estimatedMinutes && t.estimatedMinutes > 0 ? t.estimatedMinutes : 30;
    items.push({
      id: `task:${t.id}`, kind: 'task', sourceId: t.id, title: t.title,
      subtitle: [t.category?.replaceAll('_', ' '), t.priority === 'high' ? 'High priority' : null].filter(Boolean).join(' · ') || null,
      startAt: start, endAt: start !== null ? start + durationMinutes * 60_000 : null, allDay: start === null,
      fixed: false, movable: true, optional: false, status: done ? 'done' : overdue ? 'overdue' : 'planned',
      category: t.category ?? null, icon: 'checkbox-outline',
    });
  }

  for (const m of input.meals ?? []) {
    const time = MEAL_DEFAULT_TIME[m.meal] ?? '12:00';
    const start = atLocal(input.date, time, tz);
    items.push({
      id: `meal:${m.id}`, kind: 'meal', sourceId: m.id, title: m.title,
      subtitle: `${m.meal}${m.servings ? ` · ${m.servings} servings` : ''}`, startAt: start, endAt: start + 45 * 60_000,
      allDay: false, fixed: false, movable: true, optional: m.status === 'skipped', status: m.status === 'prepared' ? 'done' : 'planned',
      category: 'meal', icon: 'restaurant-outline',
    });
  }

  for (const r of input.routines ?? []) {
    if (r.cadence === 'weekly' && new Date(`${input.date}T00:00:00Z`).getUTCDay() !== 0) continue;
    if (r.cadence === 'monthly' && !input.date.endsWith('-01')) continue;
    const start = atLocal(input.date, r.timeOfDay || '08:00', tz);
    items.push({
      id: `routine:${r.id}`, kind: 'routine', sourceId: r.id, title: r.title,
      subtitle: r.items?.length ? `${r.items.filter((i) => i.done).length}/${r.items.length} steps` : r.cadence,
      startAt: start, endAt: start + 30 * 60_000, allDay: false, fixed: false, movable: true,
      optional: true, status: r.completed ? 'done' : 'planned', category: 'routine', icon: 'repeat-outline',
    });
  }

  for (const rem of input.reminders ?? []) {
    if (rem.dueAt < dayStart || rem.dueAt >= dayEnd) continue;
    items.push({
      id: `reminder:${rem.id}`, kind: 'reminder', sourceId: rem.id, title: rem.title, subtitle: rem.category.replaceAll('_', ' '),
      startAt: rem.dueAt, endAt: rem.dueAt + 15 * 60_000, allDay: false, fixed: false, movable: true, optional: false,
      status: rem.status === 'completed' ? 'done' : 'planned', category: rem.category, icon: 'notifications-outline',
    });
  }

  if (!input.hideOptionalSuggestions) {
    for (const s of input.suggestions ?? []) {
      if (s.hidden) continue;
      if (!s.startAt) continue;
      const end = s.endAt ?? s.startAt + (s.durationMinutes ?? 30) * 60_000;
      if (end <= dayStart || s.startAt >= dayEnd) continue;
      items.push({
        id: `suggestion:${s.id}`, kind: 'suggestion', sourceId: s.id, title: s.title, subtitle: 'Suggested — not confirmed',
        startAt: s.startAt, endAt: end, allDay: false, fixed: false, movable: true, optional: true, status: 'suggestion',
        category: s.kind ?? 'suggestion', icon: 'sparkles-outline',
      });
    }
  }

  items.sort((a, b) => {
    const as = a.startAt ?? a.endAt ?? 0; const bs = b.startAt ?? b.endAt ?? 0;
    if (as !== bs) return as - bs;
    if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
    const order: Record<TimelineItemKind, number> = { event: 0, time_block: 1, task: 2, meal: 3, routine: 4, reminder: 5, suggestion: 6, break: 7 };
    return order[a.kind] - order[b.kind];
  });

  return {
    date: input.date, timeZone: tz, items,
    fixedCount: items.filter((i) => i.fixed).length,
    flexibleCount: items.filter((i) => i.movable && !i.optional).length,
    completedCount: items.filter((i) => i.status === 'done').length,
    assumptions: ['Only records you are authorized to see are included.', 'Fixed appointments are never moved without your confirmation.'],
    privacy: 'Private appointments of your spouse are never shown; masked busy blocks show only that time is unavailable.',
  };
}

/** Reorders flexible time blocks only. Fixed appointments and meal/routine anchors are rejected. */
export function reorderTimelineItem(items: TimelineItem[], sourceId: string, direction: 'earlier' | 'later'): { ok: boolean; items: TimelineItem[]; reason?: string } {
  const index = items.findIndex((i) => i.sourceId === sourceId || i.id === sourceId);
  if (index < 0) return { ok: false, items, reason: 'not_found' };
  const current = items[index]!;
  if (!current.movable) return { ok: false, items, reason: 'fixed_items_cannot_be_moved' };
  // Swap with nearest movable neighbour in the requested direction.
  let swapIndex = -1;
  for (let j = index + (direction === 'earlier' ? -1 : 1); j >= 0 && j < items.length; j += direction === 'earlier' ? -1 : 1) {
    if (items[j]!.movable) { swapIndex = j; break; }
  }
  if (swapIndex < 0) return { ok: false, items, reason: 'nothing_to_swap_with' };
  const next = [...items];
  const a = next[index]!; const b = next[swapIndex]!;
  const aStart = a.startAt; const aEnd = a.endAt; const bStart = b.startAt; const bEnd = b.endAt;
  // Reassign time slots between the two flexible items while preserving durations as far as possible.
  if (aStart !== null && aEnd !== null && bStart !== null && bEnd !== null) {
    const aDur = aEnd - aStart; const bDur = bEnd - bStart;
    next[index] = { ...b, startAt: aStart, endAt: aStart + bDur };
    next[swapIndex] = { ...a, startAt: bStart, endAt: bStart + aDur };
    if (direction === 'earlier') {
      // Ensure stable chronological order after swap.
      next.sort((x, y) => (x.startAt ?? 0) - (y.startAt ?? 0));
    }
  }
  return { ok: true, items: next };
}

/* ---------------------------------------------------------------- Morning Briefing ---------------------------- */

export const briefingSections = ['schedule', 'reminders', 'household', 'meal', 'sharedActivities', 'deadlines', 'goals', 'reflection'] as const;
export type BriefingSectionKey = (typeof briefingSections)[number];

export interface BriefingPreferences {
  enabled: boolean;
  deliveryTime: string; // local HH:MM, per spouse
  sections: BriefingSectionKey[];
  includeReflection: boolean;
  notify: boolean;
  timeZone: string;
}

export const defaultBriefingPreferences: BriefingPreferences = {
  enabled: true, deliveryTime: '07:30', sections: [...briefingSections], includeReflection: true, notify: false, timeZone: 'UTC',
};

/** Original, non-religious, non-clinical short reflections. Marked as approved editorial content by NOOR Together. */
export const approvedReflections: Array<{ id: string; text: string; attribution: string }> = [
  { id: 'reflect-1', text: 'A calm start is a gift you can give your household today.', attribution: 'Original NOOR Together reflection' },
  { id: 'reflect-2', text: 'Small shared routines often carry the warmest memories.', attribution: 'Original NOOR Together reflection' },
  { id: 'reflect-3', text: 'Leave a little room in today for something unexpected and kind.', attribution: 'Original NOOR Together reflection' },
  { id: 'reflect-4', text: 'One unhurried conversation can make a whole week feel lighter.', attribution: 'Original NOOR Together reflection' },
  { id: 'reflect-5', text: 'Progress gently: steady care is its own kind of strength.', attribution: 'Original NOOR Together reflection' },
  { id: 'reflect-6', text: 'Today is a good day to notice something your partner did well.', attribution: 'Original NOOR Together reflection' },
  { id: 'reflect-7', text: 'Plan a little, breathe a little, and let the rest unfold.', attribution: 'Original NOOR Together reflection' },
];

export interface MorningBriefingInput {
  userId: string; displayName?: string | null; now: number; timeZone: string; preferences: BriefingPreferences;
  schedule: Array<{ id: string; title: string | null; masked?: boolean; startAt: number; endAt?: number | null; allDay?: boolean; category?: string | null; visibility?: string }>;
  reminders: Array<{ id: string; title: string; dueAt: number; category: string }>;
  householdTasks: Array<{ id: string; title: string; assignedTo?: string | null; dueDate?: string | null }>;
  meal?: { meal: string; title: string; servings?: number } | null;
  sharedActivities: Array<{ id: string; title: string; startAt: number; source?: string }>;
  deadlines: Array<{ id: string; title: string; dueAt: number; source?: string }>;
  goals?: Array<{ id: string; title: string; progress: number; targetDate?: string | null }>;
  /** Optional approved reflection chosen deterministically by local date. */
  reflection?: { text: string; attribution: string } | null;
}

export interface MorningBriefing {
  generatedAt: number;
  localDate: string;
  timeZone: string;
  greeting: string;
  sections: Array<{ key: BriefingSectionKey; title: string; included: boolean; count: number }>;
  schedule: MorningBriefingInput['schedule'];
  reminders: MorningBriefingInput['reminders'];
  householdTasks: MorningBriefingInput['householdTasks'];
  meal: MorningBriefingInput['meal'];
  sharedActivities: MorningBriefingInput['sharedActivities'];
  deadlines: MorningBriefingInput['deadlines'];
  goals: NonNullable<MorningBriefingInput['goals']>;
  reflection: { text: string; attribution: string } | null;
  notification: { title: string; body: string; privacySafe: boolean };
  privacy: string;
}

/** Builds a deterministic morning briefing. Notifications use counts only — never titles, amounts or religious details. */
export function buildMorningBriefing(input: MorningBriefingInput): MorningBriefing {
  const prefs = { ...defaultBriefingPreferences, ...input.preferences };
  const included = new Set(prefs.sections);
  const parts = utcToZonedParts(input.now, input.timeZone);
  const hour = parts.hour;
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const localDate = `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
  const seed = Number(localDate.replaceAll('-', '')) % approvedReflections.length;
  const reflection = prefs.includeReflection && included.has('reflection') ? (input.reflection ?? approvedReflections[seed]!) : null;
  const counts: Record<BriefingSectionKey, number> = {
    schedule: input.schedule.length, reminders: input.reminders.length, household: input.householdTasks.length,
    meal: input.meal ? 1 : 0, sharedActivities: input.sharedActivities.length, deadlines: input.deadlines.length,
    goals: input.goals?.length ?? 0, reflection: reflection ? 1 : 0,
  };
  const titles: Record<BriefingSectionKey, string> = {
    schedule: "Today's schedule", reminders: 'Important reminders', household: 'Household tasks',
    meal: "Today's meal", sharedActivities: 'Shared activities', deadlines: 'Deadlines', goals: 'Shared goals', reflection: 'A short reflection',
  };
  const summaryBits: string[] = [];
  if (included.has('schedule')) summaryBits.push(`${counts.schedule} scheduled item${counts.schedule === 1 ? '' : 's'}`);
  if (included.has('reminders')) summaryBits.push(`${counts.reminders} reminder${counts.reminders === 1 ? '' : 's'}`);
  if (included.has('household')) summaryBits.push(`${counts.household} household task${counts.household === 1 ? '' : 's'}`);
  if (included.has('meal') && input.meal) summaryBits.push('a meal planned');
  const body = summaryBits.length ? `Today: ${summaryBits.join(', ')}. Open NOOR Together when you are ready.` : 'Open NOOR Together when you are ready for a calm look at today.';
  return {
    generatedAt: input.now, localDate, timeZone: input.timeZone, greeting,
    sections: briefingSections.map((key) => ({ key, title: titles[key], included: included.has(key), count: counts[key] })),
    schedule: included.has('schedule') ? input.schedule : [],
    reminders: included.has('reminders') ? input.reminders : [],
    householdTasks: included.has('household') ? input.householdTasks : [],
    meal: included.has('meal') ? input.meal ?? null : null,
    sharedActivities: included.has('sharedActivities') ? input.sharedActivities : [],
    deadlines: included.has('deadlines') ? input.deadlines : [],
    goals: included.has('goals') ? input.goals ?? [] : [],
    reflection,
    notification: {
      title: `${greeting} — your briefing is ready`,
      body,
      privacySafe: true,
    },
    privacy: 'Notifications contain only neutral counts. Financial amounts, private religious activity, relationship notes and private calendar titles are never included in briefing notifications.',
  };
}

/* ---------------------------------------------------------------- Evening Review ----------------------------- */

export interface EveningReviewInput {
  date: string; timeZone: string; now: number;
  completed: Array<{ id: string; title: string; kind: string; completedAt?: number }>;
  unfinished: Array<{ id: string; title: string; kind: string; dueDate?: string | null; sourceId?: string }>;
  tomorrow: Array<{ id: string; title: string; startAt: number | null; kind: string; fixed?: boolean }>;
  householdNeeds: Array<{ id: string; title: string; category?: string | null }>;
  prepChecklist?: Array<{ id: string; title: string; done?: boolean }>;
  reflectionPrompt?: string | null;
}

export interface EveningReview {
  date: string;
  generatedAt: number;
  completed: EveningReviewInput['completed'];
  unfinished: Array<EveningReviewInput['unfinished'][number] & { canReschedule: boolean }>;
  tomorrow: EveningReviewInput['tomorrow'];
  householdNeeds: EveningReviewInput['householdNeeds'];
  prepChecklist: Array<{ id: string; title: string; done: boolean }>;
  tomorrowPriorities: Array<{ id: string; title: string; reason: string }>;
  reflectionPrompt: string | null;
  tone: { scores: false; language: string };
  summary: string;
}

/** Peaceful evening review. No productivity scores, streaks or shame language. */
export function buildEveningReview(input: EveningReviewInput): EveningReview {
  const unfinished = input.unfinished.map((u) => ({ ...u, canReschedule: true }));
  const priorities = [...input.tomorrow]
    .sort((a, b) => (a.startAt ?? Number.MAX_SAFE_INTEGER) - (b.startAt ?? Number.MAX_SAFE_INTEGER))
    .slice(0, 3)
    .map((t) => ({ id: t.id, title: t.title, reason: t.fixed ? 'Scheduled appointment' : 'Planned for tomorrow' }));
  const prompts = [
    'What is one thing from today you would like to remember?',
    'What would make tomorrow feel calm and manageable?',
    'Is there anything you would like to prepare tonight so tomorrow starts gently?',
    'What are you looking forward to this week?',
  ];
  const promptIndex = Number(input.date.replaceAll('-', '')) % prompts.length;
  const prep = (input.prepChecklist ?? []).map((p) => ({ ...p, done: Boolean(p.done) }));
  // Gentle, nonjudgmental summaries only.
  const summary = input.completed.length || unfinished.length
    ? `Today holds ${input.completed.length} finished ${input.completed.length === 1 ? 'item' : 'items'} and ${unfinished.length} open ${unfinished.length === 1 ? 'item' : 'items'}. Anything unfinished can be moved to another day whenever it suits you.`
    : 'A quiet day. Tomorrow is ready whenever you are.';
  return {
    date: input.date, generatedAt: input.now, completed: input.completed, unfinished,
    tomorrow: input.tomorrow, householdNeeds: input.householdNeeds, prepChecklist: prep,
    tomorrowPriorities: priorities,
    reflectionPrompt: input.reflectionPrompt ?? prompts[promptIndex] ?? null,
    tone: { scores: false, language: 'gentle, non-judgmental' },
    summary,
  };
}

/* ---------------------------------------------------------------- Weekly Review 2.0 --------------------------- */

export const weeklyReviewFlowSections = ['events', 'household', 'meals', 'shopping', 'budget', 'bills', 'projects', 'goals', 'dates', 'reflection'] as const;
export type WeeklyReviewSectionKey = (typeof weeklyReviewFlowSections)[number];

export function buildWeeklyReviewFlow(input: {
  periodStart: string; periodEnd: string;
  sectionOrder?: WeeklyReviewSectionKey[];
  includedSections?: WeeklyReviewSectionKey[];
  counts: Partial<Record<WeeklyReviewSectionKey, number>>;
  reflectionPrompt?: string | null;
}): { periodStart: string; periodEnd: string; sections: Array<{ key: WeeklyReviewSectionKey; title: string; included: boolean; count: number; order: number }>; reflectionPrompt: string; mode: 'guided'; autoAssignsTasks: false; autoChangesAppointments: false } {
  const order = input.sectionOrder?.length ? input.sectionOrder : [...weeklyReviewFlowSections];
  const uniqueOrder = Array.from(new Set(order));
  for (const s of weeklyReviewFlowSections) if (!uniqueOrder.includes(s)) uniqueOrder.push(s);
  const included = new Set(input.includedSections ?? weeklyReviewFlowSections);
  const titles: Record<WeeklyReviewSectionKey, string> = {
    events: 'Upcoming calendar events', household: 'Household responsibilities', meals: 'Meal plans', shopping: 'Shopping needs',
    budget: 'Shared budget overview', bills: 'Upcoming bills', projects: 'Active projects', goals: 'Shared goals',
    dates: 'Date planning', reflection: 'Optional reflection',
  };
  return {
    periodStart: input.periodStart, periodEnd: input.periodEnd, mode: 'guided',
    sections: uniqueOrder.map((key, index) => ({ key, title: titles[key], included: included.has(key), count: input.counts[key] ?? 0, order: index })),
    reflectionPrompt: input.reflectionPrompt ?? 'What felt supportive this week, and what would you like to make room for next week?',
    autoAssignsTasks: false, autoChangesAppointments: false,
  };
}

/* ---------------------------------------------------------------- Annual planning --------------------------- */

export interface AnnualPlanSection {
  key: 'memories' | 'goals' | 'milestones' | 'roadmap' | 'majorExpenses' | 'travel' | 'home' | 'projects' | 'dreamBoard';
  title: string; included: boolean; items: Array<Record<string, unknown>>;
}

/** Editorial annual planning book data. Caller supplies only explicitly selected records. */
export function buildAnnualPlanningBook(input: {
  year: number; title?: string; selected: Partial<Record<AnnualPlanSection['key'], Array<Record<string, unknown>>>>;
  include?: AnnualPlanSection['key'][];
}): { title: string; year: number; generatedAt: number; sections: AnnualPlanSection[]; privacy: string; exportNote: string; provenance: string } {
  const order: AnnualPlanSection['key'][] = ['memories', 'goals', 'milestones', 'roadmap', 'majorExpenses', 'travel', 'home', 'projects', 'dreamBoard'];
  const titles: Record<AnnualPlanSection['key'], string> = {
    memories: 'Selected memories', goals: 'Shared goals', milestones: 'Upcoming milestones', roadmap: 'Future roadmap',
    majorExpenses: 'Major expenses to plan', travel: 'Travel aspirations', home: 'Household improvements',
    projects: 'Shared projects', dreamBoard: 'New dream board',
  };
  const include = input.include ? new Set(input.include) : null;
  return {
    title: input.title ?? `${input.year} — Our Year Ahead`,
    year: input.year, generatedAt: Date.now(),
    sections: order.map((key) => ({ key, title: titles[key], included: include ? include.has(key) : true, items: input.selected[key] ?? [] })),
    privacy: 'Only records you explicitly select are included. Private finances, religious practice and relationship notes are never included automatically.',
    exportNote: 'Export selected planning summaries as structured JSON or pass to Creative Studio to lay out a printable book.',
    provenance: 'Original NOOR Together annual planning template',
  };
}

/** Deterministic local date helpers used by API routes. */
export function weekRangeFor(dateIso: string): { start: string; end: string } {
  const [y, m, d] = dateIso.split('-').map(Number) as [number, number, number];
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const start = addDaysIso(dateIso, -((dow + 6) % 7));
  return { start, end: addDaysIso(start, 6) };
}

export function monthRangeFor(dateIso: string): { start: string; end: string } {
  const [y, m] = dateIso.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${dateIso.slice(0, 7)}-01`, end: `${dateIso.slice(0, 7)}-${String(last).padStart(2, '0')}` };
}

export { localDateString };
