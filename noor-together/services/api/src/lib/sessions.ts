/** Shared Quran reading session helpers (voluntary position sharing; no progress comparison). */
import type { SharedReadingSessionDto } from '@noor-together/types';
import type { Env } from '../env';
import { all, first } from './db';

export interface ReadingSessionRow {
  id: string; couple_id: string; surah: number; ayah_from: number; ayah_to: number | null; title: string | null;
  status: SharedReadingSessionDto['status']; started_by: string; partner_id: string | null; version: number;
  created_at: number; updated_at: number; completed_at: number | null;
}
export interface PositionRow { session_id: string; user_id: string; surah: number; ayah: number; share_position: number; updated_at: number }

export async function mapReadingSession(env: Env, row: ReadingSessionRow, userId: string): Promise<SharedReadingSessionDto> {
  const [positions, surah] = await Promise.all([
    all<PositionRow>(env, 'SELECT * FROM quran_reading_session_positions WHERE session_id=?', row.id),
    first<{ name_simple: string }>(env, 'SELECT name_simple FROM quran_surahs WHERE number=?', row.surah),
  ]);
  const mine = positions.find((p) => p.user_id === userId);
  const partner = positions.find((p) => p.user_id !== userId && p.share_position);
  return {
    id: row.id, surah: row.surah, surahName: surah?.name_simple, ayahFrom: row.ayah_from, ayahTo: row.ayah_to, title: row.title,
    status: row.status, startedBy: row.started_by, partnerId: row.partner_id, version: row.version,
    isInviter: row.started_by === userId,
    myPosition: mine ? { surah: mine.surah, ayah: mine.ayah, sharePosition: Boolean(mine.share_position), updatedAt: mine.updated_at } : null,
    partnerPosition: partner ? { surah: partner.surah, ayah: partner.ayah, updatedAt: partner.updated_at } : null,
    createdAt: row.created_at, updatedAt: row.updated_at, completedAt: row.completed_at,
  };
}

/** Most recent open listening or reading session for the shared daily screen (ids and status only). */
export type UpcomingSessionSummary = { kind: 'reading' | 'listening'; id: string; surah: number; status: string; title: string | null; environmentKey?: string; updatedAt?: number };
export async function activeUpcomingSession(env: Env, userId: string, coupleId: string): Promise<UpcomingSessionSummary | null> {
  const reading = await first<ReadingSessionRow>(env,
    "SELECT * FROM quran_reading_sessions WHERE couple_id=? AND status IN ('invited','active','paused') ORDER BY updated_at DESC LIMIT 1", coupleId);
  const listening = await first<{ id: string; surah: number; status: string; title: string | null; environment_key: string; updated_at: number }>(env,
    "SELECT id,surah,status,title,environment_key,updated_at FROM quran_listening_sessions WHERE couple_id=? AND status IN ('invited','active','paused') ORDER BY updated_at DESC LIMIT 1", coupleId);
  if (reading && (!listening || reading.updated_at >= listening.updated_at)) {
    const dto = await mapReadingSession(env, reading, userId);
    return { kind: 'reading', id: dto.id, surah: dto.surah, status: dto.status, title: dto.title, updatedAt: dto.updatedAt };
  }
  if (listening) return { kind: 'listening', id: listening.id, surah: listening.surah, status: listening.status, title: listening.title, environmentKey: listening.environment_key, updatedAt: listening.updated_at };
  return null;
}
