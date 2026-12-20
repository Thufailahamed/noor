/**
 * What a circle's screens show and allow, from the API's answer. Pure, so it is tested without the app.
 * People are listed in the order they joined; nothing here ranks or compares members.
 */

export type CircleKind = 'khatam' | 'ramadan';
export type CircleRole = 'owner' | 'member';

export interface CircleMember {
  id: string;
  displayName: string;
  role: CircleRole;
  joinedAt: number;
}

export interface CircleJuz {
  juz: number;
  memberId: string | null;
  completed: boolean;
  completedAt: number | null;
}

export interface CircleDetail {
  circle: {
    id: string;
    name: string;
    kind: CircleKind;
    inviteCode: string;
    hijriYear: number | null;
    startDay: string | null;
    endDay: string | null;
    round: number;
    roundsCompleted: number;
    createdAt: number;
  };
  me: { memberId: string; role: CircleRole; displayName: string };
  members: CircleMember[];
  juz: CircleJuz[];
  /** Member IDs that checked in, by day. */
  checkins: Record<string, string[]>;
}

export interface CircleListItem {
  id: string;
  name: string;
  kind: CircleKind;
  round: number;
  roundsCompleted: number;
  hijriYear: number | null;
  startDay: string | null;
  endDay: string | null;
  role: CircleRole;
  memberId: string;
  memberCount: number;
  juzDone: number;
  myOpen: number[];
  myDone: number[];
  checkedInToday: number;
  meCheckedIn: boolean;
}

export type JuzState = 'free' | 'mine' | 'mine-done' | 'taken' | 'done';

export function juzState(detail: CircleDetail, j: CircleJuz): JuzState {
  const mine = j.memberId === detail.me.memberId;
  if (j.completed) return mine ? 'mine-done' : 'done';
  if (mine) return 'mine';
  return j.memberId ? 'taken' : 'free';
}

export type JuzAction = 'read' | 'claim' | 'complete' | 'uncomplete' | 'release' | 'assign';

/** What the caller may do with a juz, in the order the sheet lists them. Mirrors the API's rules. */
export function juzActions(detail: CircleDetail, j: CircleJuz): JuzAction[] {
  const owner = detail.me.role === 'owner';
  const mine = j.memberId === detail.me.memberId;
  const actions: JuzAction[] = ['read'];
  if (j.completed) {
    if (mine || owner) actions.push('uncomplete');
    return actions;
  }
  if (!j.memberId) actions.push('claim', 'complete');
  else if (mine) actions.push('complete', 'release');
  else if (owner) actions.push('complete', 'release');
  if (owner && detail.members.length > 1) actions.push('assign');
  return actions;
}

export function circleSummary(detail: CircleDetail) {
  const done = detail.juz.filter((j) => j.completed).length;
  const taken = detail.juz.filter((j) => j.memberId && !j.completed).length;
  const mine = detail.juz.filter((j) => j.memberId === detail.me.memberId);
  return {
    done,
    taken,
    free: detail.juz.length - done - taken,
    total: detail.juz.length,
    complete: detail.juz.length > 0 && done === detail.juz.length,
    myOpen: mine.filter((j) => !j.completed).map((j) => j.juz),
    myDone: mine.filter((j) => j.completed).map((j) => j.juz),
  };
}

/** Each member's portion this round, in join order. Juz read by someone who has since left are "former". */
export function portions(detail: CircleDetail) {
  const list = detail.members.map((m) => ({
    member: m,
    open: detail.juz.filter((j) => j.memberId === m.id && !j.completed).map((j) => j.juz),
    done: detail.juz.filter((j) => j.memberId === m.id && j.completed).map((j) => j.juz),
  }));
  const former = detail.juz.filter((j) => j.completed && !j.memberId).map((j) => j.juz);
  return { list, former };
}

/** First letters of up to two words, for the small badge on a juz tile. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0]!, words[words.length - 1]!].map((w) => [...w][0]) : [...(words[0] ?? '?')].slice(0, 2);
  return letters.join('').toUpperCase();
}

/** The next free juz, to suggest to someone who has none. */
export const nextFree = (detail: CircleDetail) => detail.juz.find((j) => !j.memberId && !j.completed)?.juz ?? null;

const addDay = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The Ramadan challenge's days, each with how many checked in and whether the caller did. */
export function checkinDays(detail: CircleDetail, today: string) {
  const { startDay, endDay } = detail.circle;
  if (!startDay || !endDay) return [];
  const days: { day: string; night: number; count: number; me: boolean; future: boolean; today: boolean }[] = [];
  for (let d = startDay, night = 1; d <= endDay && night <= 30; d = addDay(d, 1), night++) {
    const ids = detail.checkins[d] ?? [];
    days.push({ day: d, night, count: ids.length, me: ids.includes(detail.me.memberId), future: d > today, today: d === today });
  }
  return days;
}

/** Whether today falls in the circle's Ramadan, so check-ins are open. */
export function checkinOpen(detail: CircleDetail, today: string): boolean {
  const { kind, startDay, endDay } = detail.circle;
  return kind === 'ramadan' && !!startDay && !!endDay && today >= startDay && today <= endDay;
}

/** Shown as XXXX-XXXX so it can be read aloud or typed. */
export const formatCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

export const inviteLink = (code: string) => `noorcompanion://circles/join?code=${code}`;
