/** Shared helpers for Our Deen routes. Visibility is always enforced here, never trusted from clients. */
import {
  DEFAULT_PRAYER_SETTINGS, HIGH_LATITUDE_RULES, MADHHABS, METHODS,
  hijriConverter, prayerMethodInfo, type HijriMethod, type PrayerSettings,
} from '@noor-together/deen';
import { notify, type Category } from '@noor-together/notifications';
import type { DeenContentItemDto, DeenPreferencesDto, DeenSourceDto, HijriDateDto, PrayerNameDto, Visibility } from '@noor-together/types';
import { dateInZone } from '@noor-together/shared-utils';
import type { Env } from '../env';
import { first } from './db';
import { safeEventData } from '@noor-together/deen';

export const PRAYER_NAMES: readonly PrayerNameDto[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

export interface DeenPrefsRow {
  user_id: string; location_mode: 'none' | 'manual' | 'device'; latitude: number | null; longitude: number | null; location_label: string | null;
  time_zone: string; prayer_method: string; madhab: 'shafi' | 'hanafi'; high_latitude: 'auto' | 'middle' | 'seventh' | 'angle';
  adjustments: string; hijri_method: HijriMethod; hijri_offset_days: number; imsak_minutes: number; tracking_enabled: number;
  quran_font_size: number; quran_translation_key: string | null; quran_show_translation: number; quran_layout: 'ayah' | 'continuous' | 'mushaf';
  quran_theme: 'paper' | 'night' | 'sage' | 'rose'; tasbih_style: 'wood' | 'emerald' | 'pearl' | 'midnight' | 'blossom' | 'minimal';
  tasbih_haptics: number; tasbih_sound: number; ramadan_theme: number; updated_at: number;
  ramadan_countdown_enabled?: number; personalization_enabled?: number; personalization_topics?: string;
  quran_immersion_environment?: string; quran_immersion_static?: number; tasbih_style_v2?: string | null;
}

export function parseAdjustments(raw: string | null | undefined): Record<PrayerNameDto, number> {
  const out: Record<PrayerNameDto, number> = { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 };
  try {
    const value = JSON.parse(raw ?? '{}') as Record<string, unknown>;
    for (const name of PRAYER_NAMES) {
      const n = Number(value[name]);
      if (Number.isFinite(n)) out[name] = Math.max(-60, Math.min(60, Math.round(n)));
    }
  } catch {
    // Malformed stored value falls back to zero; no user input is trusted.
  }
  return out;
}

export function prefsToDto(row: DeenPrefsRow): DeenPreferencesDto {
  return {
    locationMode: row.location_mode,
    latitude: row.latitude,
    longitude: row.longitude,
    timeZone: row.time_zone,
    locationLabel: row.location_label,
    prayerMethod: row.prayer_method,
    madhab: row.madhab,
    highLatitude: row.high_latitude,
    adjustments: parseAdjustments(row.adjustments),
    hijriMethod: row.hijri_method,
    hijriOffsetDays: row.hijri_offset_days,
    imsakMinutes: row.imsak_minutes,
    trackingEnabled: Boolean(row.tracking_enabled),
    quranFontSize: row.quran_font_size,
    quranTranslationKey: row.quran_translation_key,
    quranShowTranslation: Boolean(row.quran_show_translation),
    quranLayout: row.quran_layout,
    quranTheme: row.quran_theme,
    tasbihStyle: (row.tasbih_style_v2 ?? row.tasbih_style) as DeenPreferencesDto['tasbihStyle'],
    tasbihHaptics: Boolean(row.tasbih_haptics),
    tasbihSound: Boolean(row.tasbih_sound),
    ramadanTheme: Boolean(row.ramadan_theme),
    ramadanCountdownEnabled: row.ramadan_countdown_enabled === undefined ? true : Boolean(row.ramadan_countdown_enabled),
    personalizationEnabled: row.personalization_enabled === undefined ? true : Boolean(row.personalization_enabled),
    personalizationTopics: safeJson<string[]>(row.personalization_topics, []),
    quranImmersionEnvironment: row.quran_immersion_environment ?? 'galaxy-stars',
    quranImmersionStatic: Boolean(row.quran_immersion_static),
    updatedAt: row.updated_at,
  };
}

export async function ensureDeenPrefs(env: Env, userId: string): Promise<DeenPrefsRow> {
  let row = await first<DeenPrefsRow>(env, 'SELECT * FROM user_deen_preferences WHERE user_id=?', userId);
  if (row) return row;
  const profile = await first<{ time_zone: string }>(env, 'SELECT time_zone FROM user_profiles WHERE user_id=?', userId);
  const tz = profile?.time_zone || 'UTC';
  const now = Date.now();
  await env.DB.prepare(
    `INSERT OR IGNORE INTO user_deen_preferences (user_id, time_zone, updated_at) VALUES (?,?,?)`,
  ).bind(userId, tz, now).run();
  row = await first<DeenPrefsRow>(env, 'SELECT * FROM user_deen_preferences WHERE user_id=?', userId);
  return row!;
}

export function prayerSettingsFromDto(dto: Pick<DeenPreferencesDto, 'prayerMethod' | 'madhab' | 'highLatitude' | 'adjustments'>): PrayerSettings {
  return {
    method: (METHODS as readonly string[]).includes(dto.prayerMethod) ? (dto.prayerMethod as PrayerSettings['method']) : DEFAULT_PRAYER_SETTINGS.method,
    madhab: MADHHABS.includes(dto.madhab) ? dto.madhab : 'shafi',
    highLatitude: HIGH_LATITUDE_RULES.includes(dto.highLatitude) ? dto.highLatitude : 'auto',
    adjustments: { ...parseAdjustments(JSON.stringify(dto.adjustments)) },
  };
}

export function coordsFromPrefs(prefs: DeenPreferencesDto): { latitude: number; longitude: number; tz: string } | null {
  if (prefs.locationMode === 'none' || prefs.latitude === null || prefs.longitude === null) return null;
  return { latitude: prefs.latitude, longitude: prefs.longitude, tz: prefs.timeZone };
}

export const todayIn = (timeZone: string, now = Date.now()) => dateInZone(now, timeZone || 'UTC');

export function hijriFor(prefs: Pick<DeenPreferencesDto, 'hijriMethod' | 'hijriOffsetDays'>, day: string) {
  return hijriConverter(prefs.hijriMethod, prefs.hijriOffsetDays).convert(day);
}

export const prayerMethodsResponse = () => ({ items: prayerMethodInfo(), madhhabs: MADHHABS, highLatitude: HIGH_LATITUDE_RULES });

/** SQL predicate for content that may appear in public catalogue responses. */
export const PUBLISHED_CONTENT_SQL = `publication_status='published' AND review_status='approved' AND workflow_status='published' AND source_id IS NOT NULL
  AND (content_type NOT IN ('marriage_lesson','pilgrimage_guide','zakat_education','ramadan_content','eid_content') OR approval_kind='scholarly')`;

export function safeJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export interface ContentJoinRow {
  id: string; content_type: string; classification: string; title: string; summary: string | null; body: string; language: string;
  source_id: string | null; source_reference: string | null; version: number; workflow_status: string; review_status: string; publication_status: string;
  approval_kind: string | null; approval_notes?: string | null; scholarly_review: string; sensitivity: string; tags: string; metadata: string; published_at: number | null;
  source_title?: string | null;
}

export function mapContentRow(row: ContentJoinRow): DeenContentItemDto {
  return {
    id: row.id,
    contentType: row.content_type,
    classification: row.classification,
    title: row.title,
    summary: row.summary,
    body: row.body,
    language: row.language,
    sourceId: row.source_id,
    sourceTitle: row.source_title ?? null,
    sourceReference: row.source_reference,
    version: row.version,
    workflowStatus: row.workflow_status,
    reviewStatus: row.review_status,
    approvalKind: row.approval_kind,
    scholarlyReview: row.scholarly_review,
    sensitivity: row.sensitivity,
    tags: safeJson<string[]>(row.tags, []),
    metadata: safeJson<Record<string, unknown>>(row.metadata, {}),
    publishedAt: row.published_at,
  };
}

export interface SourceRow {
  id: string; kind: string; title: string; author: string | null; publisher: string | null; edition: string | null; language: string;
  reference: string; license: string | null; license_url: string | null; url: string | null; verification_status: string;
  verified_by: string | null; verified_at: string | null; content_version: string | null; notes: string | null;
}

export function mapSourceRow(row: SourceRow): DeenSourceDto {
  return {
    id: row.id, kind: row.kind, title: row.title, author: row.author, publisher: row.publisher, edition: row.edition,
    language: row.language, referenceFormat: row.reference, license: row.license ?? 'Not recorded', licenseUrl: row.license_url,
    url: row.url, verificationStatus: row.verification_status, verifiedBy: row.verified_by, verifiedAt: row.verified_at,
    contentVersion: row.content_version, notes: row.notes,
  };
}

export function hijriDto(day: string, method: HijriMethod, offsetDays: number): { date: HijriDateDto; formatted: string; offsetDays: number; method: string; fallback: boolean; note: string } {
  const { convert, fallback } = hijriConverter(method, offsetDays);
  const date = convert(day);
  const months = ['Muharram', 'Safar', "Rabi' al-Awwal", "Rabi' al-Thani", 'Jumada al-Ula', 'Jumada al-Akhirah', 'Rajab', "Sha'ban", 'Ramadan', 'Shawwal', "Dhu al-Qa'dah", 'Dhu al-Hijjah'];
  return {
    date,
    formatted: `${date.day} ${months[date.month - 1] ?? ''} ${date.year} AH`,
    offsetDays, method, fallback,
    note: 'Islamic dates are calculated and may differ from your local moon sighting or authority.',
  };
}

/** Safe realtime publish: strips any accidentally-passed private fields. */
export async function publishDeen(env: Env, coupleId: string, type: Parameters<typeof import('./couple').publish>[2], actorId: string | null, data: Record<string, string | number | boolean> = {}) {
  const { publish } = await import('./couple');
  return publish(env, coupleId, type, actorId, safeEventData(data));
}

/** Category preferences are checked inside notify(); failures never break the action. */
export async function notifyDeen(env: Env, input: { userId: string | null; coupleId: string | null; category: Category; route?: string }): Promise<string | null> {
  if (!input.userId) return null;
  try {
    return await notify(env, { userId: input.userId, coupleId: input.coupleId, category: input.category, route: input.route });
  } catch {
    return null;
  }
}

/** Verifies a private media asset belongs to the current user (for voice duas/notes). */
export async function mediaOwnedBy(env: Env, userId: string, mediaId: string | null | undefined): Promise<boolean> {
  if (!mediaId) return true;
  const row = await first<{ id: string }>(env, 'SELECT id FROM media_assets WHERE id=? AND owner_id=?', mediaId, userId);
  return Boolean(row);
}

export const visibilityOrPrivate = (value: unknown): Visibility => (value === 'shared' ? 'shared' : 'private');

export const isUniqueViolation = (error: unknown) => String(error).includes('UNIQUE constraint failed');

/** Records that a sharing scope has been explicitly turned on (used when a user shares an item). */
export async function enableSharingScope(env: Env, userId: string, scope: string): Promise<void> {
  await env.DB.prepare(
    'INSERT INTO deen_sharing_permissions (user_id,scope,enabled,updated_at) VALUES (?,?,1,?) ON CONFLICT(user_id,scope) DO UPDATE SET enabled=1, updated_at=excluded.updated_at',
  ).bind(userId, scope, Date.now()).run();
}
