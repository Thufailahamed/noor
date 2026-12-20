/**
 * Privacy-preserving product analytics allowlist for Creative Studio.
 * Events measure aggregate adoption/performance only. Content fields (captions, letters, filenames,
 * locations, media ids, titles, voice transcripts) are never accepted or transmitted.
 */

export const CREATIVE_ANALYTICS_EVENTS = [
  'creative_project_created',
  'creative_template_selected',
  'creative_editor_opened',
  'creative_film_project_created',
  'creative_export_started',
  'creative_export_succeeded',
  'creative_export_failed',
  'creative_export_duration_bucket',
  'creative_template_popularity',
  'creative_scrapbook_completed',
  'creative_collaborative_edit_started',
  'creative_render_performance_sample',
] as const;

export type CreativeAnalyticsEvent = (typeof CREATIVE_ANALYTICS_EVENTS)[number];

export type CreativeAnalyticsProperty =
  | 'category' | 'kind' | 'format' | 'resolution' | 'aspect' | 'templateKey' | 'deviceTier' | 'success'
  | 'durationMs' | 'durationBucket' | 'frameDropPct' | 'avgFps' | 'peakMemoryMb' | 'pageCount' | 'sceneCount'
  | 'projectCount' | 'exportCount' | 'tier' | 'platform';

const ALLOWED_PROPERTIES: CreativeAnalyticsProperty[] = [
  'category', 'kind', 'format', 'resolution', 'aspect', 'templateKey', 'deviceTier', 'success',
  'durationMs', 'durationBucket', 'frameDropPct', 'avgFps', 'peakMemoryMb', 'pageCount', 'sceneCount',
  'projectCount', 'exportCount', 'tier', 'platform',
];

const ALLOWED_STRING_PROPERTIES: Partial<Record<CreativeAnalyticsProperty, RegExp>> = {
  category: /^[a-z0-9_]{1,40}$/, kind: /^[a-z0-9_]{1,40}$/, format: /^[a-z0-9_]{1,16}$/, resolution: /^(720p|1080p|4k|print)$/,
  aspect: /^[0-9a-z:]{1,12}$/, templateKey: /^[a-z0-9][a-z0-9._-]{1,80}$/, deviceTier: /^(low|mid|high)$/,
  durationBucket: /^(0_15s|15_60s|1_3m|3_5m|5m_plus)$/, tier: /^(free|plus)$/, platform: /^(ios|android|web)$/,
};

export interface SanitizedAnalyticsEvent {
  name: CreativeAnalyticsEvent;
  properties: Partial<Record<CreativeAnalyticsProperty, string | number | boolean>>;
}

/** Returns null when the event is not allowlisted or contains disallowed free-text fields. */
export function sanitizeCreativeAnalyticsEvent(name: string, raw: Record<string, unknown>): SanitizedAnalyticsEvent | null {
  if (!CREATIVE_ANALYTICS_EVENTS.includes(name as CreativeAnalyticsEvent)) return null;
  const properties: SanitizedAnalyticsEvent['properties'] = {};
  for (const key of ALLOWED_PROPERTIES) {
    if (!(key in raw)) continue;
    const value = raw[key];
    if (typeof value === 'number') {
      if (Number.isFinite(value) && value >= 0 && value <= 10_000_000) properties[key] = Math.round(value * 100) / 100;
    } else if (typeof value === 'boolean') {
      properties[key] = value;
    } else if (typeof value === 'string') {
      const pattern = ALLOWED_STRING_PROPERTIES[key];
      if (pattern && pattern.test(value)) properties[key] = value;
    }
  }
  return { name: name as CreativeAnalyticsEvent, properties };
}

export function durationBucket(durationMs: number): '0_15s' | '15_60s' | '1_3m' | '3_5m' | '5m_plus' {
  if (durationMs < 15_000) return '0_15s';
  if (durationMs < 60_000) return '15_60s';
  if (durationMs < 180_000) return '1_3m';
  if (durationMs < 300_000) return '3_5m';
  return '5m_plus';
}

export const PRIVACY_ANALYTICS_NOTICE = 'Analytics are aggregate and technical only. NOOR Together never collects photograph or video contents, captions, letters, voice recordings, religious content, filenames, locations or relationship details, and private creative content is never used for advertising.';
