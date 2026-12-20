/**
 * Personal vs shared religious data rules.
 *
 * Private by default: prayer records, fasting records, personal Quran reading history, personal duas,
 * personal reflections, dhikr sessions, individual charity/savings contributions, financial/Zakat
 * information, location and personal preferences. Nothing here is exposed through realtime events,
 * notifications, analytics, admin listings or shared home state.
 */

export const PRIVATE_DOMAINS = [
  'prayer_records',
  'fasting_records',
  'quran_reading_history',
  'personal_duas',
  'personal_reflections',
  'dhikr_sessions',
  'charity_contributions',
  'savings_contributions',
  'zakat_plans',
  'location',
  'deen_preferences',
] as const;
export type PrivateDomain = (typeof PRIVATE_DOMAINS)[number];

export const EXPLICITLY_SHAREABLE = [
  'quran_goal',
  'quran_goal_progress',
  'shared_dua',
  'shared_reflection',
  'shared_meal_plan',
  'shared_pilgrimage_plan',
  'shared_charity_goal',
  'shared_learning_activity',
  'shared_ramadan_plan',
  'shared_eid_plan',
  'shared_savings_goal',
] as const;
export type ShareableDomain = (typeof EXPLICITLY_SHAREABLE)[number];

/** Domains where an item-level `visibility='shared'` is the only way a spouse can read it. */
export const OPT_IN_TABLES: Record<string, { table: string; ownerColumn: string; visibilityColumn: string }> = {
  dua: { table: 'deen_duas', ownerColumn: 'user_id', visibilityColumn: 'visibility' },
  reflection: { table: 'quran_reflections', ownerColumn: 'user_id', visibilityColumn: 'visibility' },
  fasting: { table: 'fasting_records', ownerColumn: 'user_id', visibilityColumn: 'visibility' },
  charity_contribution: { table: 'charity_contributions', ownerColumn: 'user_id', visibilityColumn: 'visibility' },
  savings_contribution: { table: 'deen_savings_contributions', ownerColumn: 'user_id', visibilityColumn: 'visibility' },
  zakat: { table: 'zakat_plans', ownerColumn: 'user_id', visibilityColumn: 'visibility' },
  prayer_record: { table: 'prayer_records', ownerColumn: 'user_id', visibilityColumn: 'visibility' },
  dua_garden_marker: { table: 'deen_dua_garden_markers', ownerColumn: 'user_id', visibilityColumn: 'visibility' },
  spiritual_journey_entry: { table: 'deen_spiritual_journey_entries', ownerColumn: 'user_id', visibilityColumn: 'visibility' },
};

/** Only the owner can read a private row, even when the viewer is their spouse. */
export const canViewPrivateRow = (row: { user_id: string; visibility?: string | null }, viewerId: string, partnerId: string | null): boolean => {
  if (row.user_id === viewerId) return true;
  return Boolean(partnerId) && row.user_id === partnerId && row.visibility === 'shared';
};

/** Realtime events must only carry identifiers and neutral state, never these fields. */
export const FORBIDDEN_EVENT_KEYS = [
  'body', 'note', 'notes', 'reflection', 'arabic', 'translation', 'text', 'title', 'email', 'amount', 'amountMinor',
  'latitude', 'longitude', 'lat', 'lng', 'location', 'medical', 'reason', 'fastingStatus', 'prayerStatus',
] as const;

const FORBIDDEN = new Set<string>(FORBIDDEN_EVENT_KEYS);

/** Strips anything that could leak private worship content from a realtime payload. */
export function safeEventData(data: Record<string, string | number | boolean>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(data)) {
    if (FORBIDDEN.has(key)) continue;
    out[key] = value;
  }
  return out;
}

/** What a spouse sees when sharing is revoked: nothing. Used in API responses and tests. */
export const revokedVisibility = 'private' as const;

export interface SharingScope {
  key: string;
  title: string;
  description: string;
  defaultEnabled: boolean;
  items: string[];
}

/** User-facing explanation of exactly what each sharing switch controls. */
export const SHARING_SCOPES: readonly SharingScope[] = [
  { key: 'quran_goal_progress', title: 'Shared Quran goals', description: 'Progress you record inside a goal you both accepted.', defaultEnabled: false, items: ['selected_goal_progress'] },
  { key: 'quran_reflections', title: 'Quran reflections', description: 'Only reflections you explicitly mark as shared.', defaultEnabled: false, items: ['shared_reflections'] },
  { key: 'duas', title: 'Duas and journal', description: 'Only duas you explicitly share with your spouse.', defaultEnabled: false, items: ['shared_duas'] },
  { key: 'quran_listening', title: 'Synchronized listening', description: 'Session state (surah, ayah, play/pause) while you take part.', defaultEnabled: false, items: ['listening_session_state'] },
  { key: 'fasting', title: 'Fasting records', description: 'Only days you choose to share; private by default.', defaultEnabled: false, items: ['shared_fasting_days'] },
  { key: 'charity', title: 'Charity and savings', description: 'Only contributions you choose to share; amounts stay private otherwise.', defaultEnabled: false, items: ['shared_contributions'] },
  { key: 'learning', title: 'Learning together', description: 'Shared learning activity and discussions you opt into.', defaultEnabled: false, items: ['shared_learning_progress'] },
  { key: 'prayer_records', title: 'Prayer journal', description: 'Prayer records are always private. This switch stays off unless you explicitly enable sharing of a record.', defaultEnabled: false, items: ['shared_prayer_records'] },
  { key: 'dua_garden', title: 'Dua Garden', description: 'Only garden markers you explicitly share with your spouse.', defaultEnabled: false, items: ['shared_garden_markers'] },
  { key: 'spiritual_journey', title: 'Our Spiritual Journey', description: 'Only journey entries you explicitly mark as shared.', defaultEnabled: false, items: ['shared_journey_entries'] },
] as const;
