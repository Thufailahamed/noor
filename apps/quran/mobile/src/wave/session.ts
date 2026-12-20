/**
 * The session timer, worked out from timestamps. Nothing here ticks: the screen asks where the session stands
 * now, so locking the phone, switching apps or restarting never loses or adds time.
 */
import { z } from 'zod';
import { isWaveId, waveById } from './catalog';
import type { DurationOption, SessionRecord, WaveId, WaveSession, WaveSessionStatus } from './types';

/** An open ended session closes itself after this much open time, as does one left paused this long. */
export const OPEN_LIMIT_MS = 4 * 60 * 60 * 1000;

export interface SessionView {
  status: WaveSessionStatus;
  elapsedMs: number;
  /** Null when open ended. */
  remainingMs: number | null;
  /** 0 to 1 through the chosen time; null when open ended. */
  progress: number | null;
}

export function beginSession(id: string, waveId: WaveId, minutes: DurationOption, now: number): WaveSession {
  return { id, waveId, startedAt: now, durationMs: minutes === null ? null : minutes * 60_000, pausedAt: null, pausedTotalMs: 0, endedAt: null, endedBy: null, private: true };
}

/** Open time so far. A clock set backwards reads as zero, never as negative time. */
function openTime(s: WaveSession, now: number): number {
  const until = s.endedAt ?? s.pausedAt ?? now;
  const open = Math.max(0, until - s.startedAt - s.pausedTotalMs);
  return Math.min(open, s.durationMs ?? OPEN_LIMIT_MS);
}

export function viewSession(s: WaveSession, now: number): SessionView {
  const elapsedMs = openTime(s, now);
  const remainingMs = s.durationMs === null ? null : s.durationMs - elapsedMs;
  const progress = s.durationMs === null ? null : elapsedMs / s.durationMs;
  let status: WaveSessionStatus;
  if (s.endedAt !== null) status = s.endedBy === 'time' ? 'elapsed' : s.endedBy === 'expiry' ? 'expired' : 'ended';
  else if (remainingMs === 0) status = 'elapsed';
  else if (s.durationMs === null && elapsedMs >= OPEN_LIMIT_MS) status = 'expired';
  else if (s.pausedAt !== null) status = now - s.pausedAt >= OPEN_LIMIT_MS ? 'expired' : 'paused';
  else status = 'active';
  return { status, elapsedMs, remainingMs, progress };
}

export const isRunning = (status: WaveSessionStatus) => status === 'active' || status === 'paused';

export function pauseSession(s: WaveSession, now: number): WaveSession {
  if (s.pausedAt !== null || !isRunning(viewSession(s, now).status) || !waveById(s.waveId)?.pausable) return s;
  return { ...s, pausedAt: now };
}

export function resumeSession(s: WaveSession, now: number): WaveSession {
  if (s.pausedAt === null || s.endedAt !== null) return s;
  return { ...s, pausedAt: null, pausedTotalMs: s.pausedTotalMs + Math.max(0, now - s.pausedAt) };
}

export function endSession(s: WaveSession, now: number): WaveSession {
  if (s.endedAt !== null) return s;
  return { ...s, endedAt: Math.max(s.startedAt, s.pausedAt ?? now), pausedAt: null, endedBy: 'person' };
}

/** Closes a session whose time has passed, at the moment it passed, however late the app finds out. */
export function settleSession(s: WaveSession, now: number): WaveSession {
  if (s.endedAt !== null) return s;
  const { status } = viewSession(s, now);
  if (isRunning(status)) return s;
  const endedAt = s.pausedAt ?? s.startedAt + s.pausedTotalMs + (s.durationMs ?? OPEN_LIMIT_MS);
  return { ...s, endedAt, pausedAt: null, endedBy: status === 'elapsed' ? 'time' : 'expiry' };
}

/** When a running, timed session will finish, for the quiet end notification. */
export const endsAt = (s: WaveSession): number | null =>
  s.durationMs === null || s.pausedAt !== null || s.endedAt !== null ? null : s.startedAt + s.pausedTotalMs + s.durationMs;

export const recordOf = (s: WaveSession): SessionRecord => ({ id: s.id, waveId: s.waveId, startedAt: s.startedAt, openMs: openTime(s, s.endedAt ?? s.startedAt) });

const waveId = z.custom<WaveId>(isWaveId);
const instant = z.number().finite().nonnegative();

export const sessionSchema = z.object({
  id: z.string().min(1),
  waveId,
  startedAt: instant,
  durationMs: z.number().positive().max(OPEN_LIMIT_MS).nullable(),
  pausedAt: instant.nullable(),
  pausedTotalMs: instant,
  endedAt: instant.nullable(),
  endedBy: z.enum(['person', 'time', 'expiry']).nullable(),
  private: z.boolean(),
});

/** A saved session, or null when it is missing, damaged or from a wave this version does not know. */
export function restoreSession(saved: unknown): WaveSession | null {
  const parsed = sessionSchema.safeParse(saved);
  return parsed.success ? parsed.data : null;
}

/** "12:05" or "1:02:05". */
export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  return h ? `${h}:${two(m)}:${two(total % 60)}` : `${two(m)}:${two(total % 60)}`;
}
