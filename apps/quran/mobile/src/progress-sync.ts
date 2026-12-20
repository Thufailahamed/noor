/**
 * Progress sync rules: how the device's progress becomes records, and how two changed copies of a record
 * merge. Pure, for tests; the network side is in account.ts.
 *
 * Each sync is a three-way merge against `base`, the copy both sides last agreed on: a record changed on one
 * side only is copied to the other; changed on both, it is merged by its kind. Merges never lose progress:
 * a change beats a deletion, reading marks are combined, and a day's counts take the larger of each.
 */
import type { HifzItem, KhatamPlan } from '@noor/quran-content';
import type { FastEntry } from '@noor/lifestyle';
import type { ProgressKind, ProgressRecord } from '@noor/validation';
import type { Habit, HabitLog } from './habits/engine';

export interface DayCounts {
  ayahsRead: number;
  hifzReviewed: number;
  tafsirViewed: number;
  audioSeconds: number;
  aiExplained: number;
}

export interface Goals {
  goal: string;
  dailyTarget: number;
  listeningTarget: number;
  streaksEnabled: boolean;
  qadaCarried: number;
}

/** The parts of the saved data that sync. */
export interface Progress {
  hifz: Record<string, HifzItem>;
  plans: KhatamPlan[];
  dailyActivity: Record<string, DayCounts>;
  readAyahs: Record<string, number[]>;
  fasts: Record<string, FastEntry>;
  milestonesAt: Record<string, string>;
  habits: Habit[];
  habitLog: HabitLog;
  goals: Goals;
}

/** "kind/key" */
export type RecordId = string;
export const idOf = (kind: ProgressKind, key: string): RecordId => `${kind}/${key}`;
export function splitId(id: RecordId): { kind: ProgressKind; key: string } {
  const at = id.indexOf('/');
  return { kind: id.slice(0, at) as ProgressKind, key: id.slice(at + 1) };
}

/** JSON with sorted keys, so the same value always gives the same text. */
export function stable(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(',')}}`;
}

const KEY = /^[A-Za-z0-9:_-]{1,64}$/;

export function toRecords(p: Progress): Map<RecordId, string> {
  const out = new Map<RecordId, string>();
  const put = (kind: ProgressKind, key: string, value: unknown) => {
    if (KEY.test(key)) out.set(idOf(kind, key), stable(value));
  };
  for (const [key, item] of Object.entries(p.hifz)) put('hifz', key, item);
  for (const plan of p.plans) put('plan', plan.id, plan);
  for (const [day, counts] of Object.entries(p.dailyActivity)) put('day', day, counts);
  for (const [surah, ayahs] of Object.entries(p.readAyahs)) if (ayahs.length) put('read', surah, ayahs);
  for (const [day, entry] of Object.entries(p.fasts)) put('fast', day, entry);
  for (const [id, day] of Object.entries(p.milestonesAt)) put('milestone', id, day);
  for (const habit of p.habits) put('habit', habit.id, habit);
  for (const [day, counts] of Object.entries(p.habitLog)) if (Object.keys(counts).length) put('habitdays', day, counts);
  put('goals', 'goals', p.goals);
  return out;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Values from another device are checked before they touch the saved data. */
export function valid(kind: ProgressKind, v: unknown): boolean {
  switch (kind) {
    case 'hifz':
      return isObj(v) && typeof v.stage === 'number' && isDay(v.due) && (v.reviewed === undefined || isDay(v.reviewed));
    case 'plan':
      return isObj(v) && typeof v.id === 'string' && isDay(v.startDay) && isDay(v.endDay) && typeof v.marks === 'string';
    case 'day':
      return isObj(v) && Object.values(v).every((n) => typeof n === 'number' && n >= 0);
    case 'read':
      return Array.isArray(v) && v.every((n) => Number.isInteger(n) && n > 0);
    case 'fast':
      return isObj(v) && typeof v.kind === 'string' && typeof v.status === 'string';
    case 'milestone':
      return isDay(v);
    case 'goals':
      return isObj(v) && typeof v.dailyTarget === 'number' && typeof v.goal === 'string';
    case 'habit': {
      if (!isObj(v) || typeof v.id !== 'string' || typeof v.title !== 'string' || !isDay(v.createdDay)) return false;
      if (typeof v.target !== 'number' || !Number.isFinite(v.target) || v.target < 1) return false;
      if (v.reminder !== null && (typeof v.reminder !== 'string' || !/^\d{2}:\d{2}$/.test(v.reminder))) return false;
      if (!Array.isArray(v.pauses) || !v.pauses.every((p) => isObj(p) && isDay(p.from) && (p.to === undefined || isDay(p.to)))) return false;
      const s = v.schedule;
      if (!isObj(s)) return false;
      if (s.kind === 'daily') return true;
      if (s.kind === 'weekdays') return Array.isArray(s.days) && s.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6);
      if (s.kind === 'monthly') return typeof s.date === 'number' && Number.isInteger(s.date) && s.date >= 1 && s.date <= 31;
      return false;
    }
    case 'habitdays':
      return isObj(v) && Object.entries(v).every(([id, n]) => KEY.test(id) && typeof n === 'number' && Number.isFinite(n) && n >= 0);
  }
}

const later = (a?: string, b?: string) => (a ?? '') > (b ?? '');

function orMarks(a: string, b: string): string {
  if (a.length !== b.length) return a.length >= b.length ? a : b;
  let out = '';
  for (let i = 0; i < a.length; i++) out += (parseInt(a[i]!, 16) | parseInt(b[i]!, 16)).toString(16);
  return out;
}

/** Both sides changed the record. null is a deletion. Returns the value both should keep. */
export function merge(kind: ProgressKind, local: unknown, remote: unknown): unknown {
  // A change beats a deletion: progress is never lost to a delete on another device.
  if (local === null) return remote;
  if (remote === null) return local;
  switch (kind) {
    case 'hifz': {
      const l = local as HifzItem;
      const r = remote as HifzItem;
      // The later review is the truth about the ayah.
      if (l.reviewed !== r.reviewed) return later(l.reviewed, r.reviewed) ? l : r;
      if (l.due !== r.due) return later(l.due, r.due) ? l : r;
      return l.stage >= r.stage ? l : r;
    }
    case 'plan': {
      const l = local as KhatamPlan;
      const r = remote as KhatamPlan;
      const completed = [l.completedDay, r.completedDay].filter(Boolean).sort()[0];
      return {
        ...l,
        startDay: l.startDay < r.startDay ? l.startDay : r.startDay,
        endDay: l.endDay > r.endDay ? l.endDay : r.endDay,
        marks: orMarks(l.marks, r.marks),
        ...(completed ? { completedDay: completed } : null),
      };
    }
    case 'day':
    case 'habitdays': {
      const l = local as Record<string, number>;
      const r = remote as Record<string, number>;
      const out: Record<string, number> = { ...r };
      for (const [k, n] of Object.entries(l)) out[k] = Math.max(n, r[k] ?? 0);
      return out;
    }
    case 'read':
      return [...new Set([...(local as number[]), ...(remote as number[])])].sort((a, b) => a - b);
    case 'milestone':
      return (local as string) < (remote as string) ? local : remote;
    case 'habit':
    case 'fast':
    case 'goals':
      return local;
  }
}

export interface BaseEntry {
  /** stable() text, or null for a deletion. */
  json: string | null;
  version: number;
}

export interface Plan {
  /** Writes to send, each naming the version it replaces. */
  push: { id: RecordId; json: string | null; base: number }[];
  /** Values to put into the saved data (null removes). */
  apply: { id: RecordId; json: string | null }[];
  /** New base entries for records already settled. */
  settle: Record<RecordId, BaseEntry>;
}

export function planProgress(
  local: Map<RecordId, string>,
  base: Record<RecordId, BaseEntry>,
  remote: Map<RecordId, BaseEntry>,
): Plan {
  const plan: Plan = { push: [], apply: [], settle: {} };
  const ids = new Set<RecordId>([...local.keys(), ...Object.keys(base), ...remote.keys()]);
  for (const id of ids) {
    const { kind } = splitId(id);
    const l = local.get(id) ?? null;
    const b = base[id]?.json ?? null;
    const fromRemote = remote.get(id);
    // A value that fails the checks is treated as unchanged, so it never reaches the saved data.
    const remoteUsable = fromRemote && (fromRemote.json === null || valid(kind, JSON.parse(fromRemote.json)));
    const r = remoteUsable ? fromRemote.json : b;
    const version = fromRemote?.version ?? base[id]?.version ?? 0;
    const localChanged = l !== b;
    const remoteChanged = r !== b;

    if (!localChanged && !remoteChanged) {
      if (fromRemote) plan.settle[id] = { json: b, version };
      continue;
    }
    if (!localChanged) {
      plan.apply.push({ id, json: r });
      plan.settle[id] = { json: r, version };
      continue;
    }
    if (!remoteChanged) {
      plan.push.push({ id, json: l, base: version });
      continue;
    }
    if (l === r) {
      plan.settle[id] = { json: r, version };
      continue;
    }
    const merged = merge(kind, l === null ? null : JSON.parse(l), r === null ? null : JSON.parse(r));
    const m = merged === null ? null : stable(merged);
    if (m !== l) plan.apply.push({ id, json: m });
    if (m === r) plan.settle[id] = { json: r, version };
    else plan.push.push({ id, json: m, base: version });
  }
  return plan;
}

/** The saved data with `apply` written in, as a patch of only the parts that changed. */
export function applyRecords(p: Progress, apply: Plan['apply']): Partial<Progress> {
  if (!apply.length) return {};
  const patch: Partial<Progress> = {};
  const touch = <K extends keyof Progress>(k: K): Progress[K] => {
    if (!(k in patch)) {
      const v = p[k];
      patch[k] = (Array.isArray(v) ? [...v] : { ...v }) as Progress[K];
    }
    return patch[k] as Progress[K];
  };
  const setIn = (map: Record<string, unknown>, key: string, value: unknown) => {
    if (value === null) delete map[key];
    else map[key] = value;
  };
  for (const { id, json } of apply) {
    const { kind, key } = splitId(id);
    const value: unknown = json === null ? null : JSON.parse(json);
    switch (kind) {
      case 'hifz':
        setIn(touch('hifz'), key, value);
        break;
      case 'day':
        setIn(touch('dailyActivity'), key, value);
        break;
      case 'read':
        setIn(touch('readAyahs'), key, value);
        break;
      case 'fast':
        setIn(touch('fasts'), key, value);
        break;
      case 'milestone':
        setIn(touch('milestonesAt'), key, value);
        break;
      case 'goals':
        if (value !== null) patch.goals = value as Goals;
        break;
      case 'habit': {
        const habits = touch('habits').filter((habit) => habit.id !== key);
        if (value !== null) habits.push(value as Habit);
        patch.habits = habits;
        break;
      }
      case 'habitdays':
        setIn(touch('habitLog'), key, value);
        break;
      case 'plan': {
        const plans = touch('plans').filter((plan) => plan.id !== key);
        if (value !== null) plans.push(value as KhatamPlan);
        // The active plan (not completed) first, as the store expects.
        plans.sort((a, b) => Number(Boolean(a.completedDay)) - Number(Boolean(b.completedDay)) || b.createdAt - a.createdAt);
        patch.plans = plans;
        break;
      }
    }
  }
  return patch;
}

/** Splits writes into requests the API accepts: at most 200 changes and well under its 64 KB body limit. */
export function chunk<T extends { json: string | null }>(items: T[], maxItems = 200, maxBytes = 48_000): T[][] {
  const out: T[][] = [];
  let current: T[] = [];
  let bytes = 0;
  for (const item of items) {
    const size = (item.json?.length ?? 4) + 80;
    if (current.length && (current.length >= maxItems || bytes + size > maxBytes)) {
      out.push(current);
      current = [];
      bytes = 0;
    }
    current.push(item);
    bytes += size;
  }
  if (current.length) out.push(current);
  return out;
}

export const recordOf = (r: ProgressRecord): [RecordId, BaseEntry] => [
  idOf(r.kind, r.key),
  { json: r.data === null ? null : stable(r.data), version: r.version },
];
