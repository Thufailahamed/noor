export const ANALYTICS_EVENTS = [
  'welcome_viewed',
  'onboarding_started',
  'onboarding_step_viewed',
  'onboarding_step_completed',
  'onboarding_step_skipped',
  'onboarding_resumed',
  'onboarding_completed',
  'guest_session_started',
  'registration_started',
  'registration_completed',
  'authentication_succeeded',
  'authentication_failed',
  'guest_conversion_started',
  'guest_conversion_completed',
  'dashboard_first_view',
  'subscription_offer_viewed',
] as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

/**
 * Strict property allow-list. Sensitive onboarding answers, health values,
 * religious preferences, allergies, locations, emails, names, passwords and
 * tokens can never enter analytics events.
 */
export const ANALYTICS_PROPERTY_ALLOWLIST = new Set([
  'step_id',
  'step_number',
  'total_steps',
  'method',
  'success',
  'error_code',
  'surface',
  'entry_point',
  'event_source',
  'record_count_bucket',
  'duration_bucket',
  'resumed',
  'skipped',
  'is_new_account',
]);

export interface AnalyticsEvent {
  name: AnalyticsEventName;
  properties: Record<string, string | number | boolean>;
  occurredAt: string;
}

const queue: AnalyticsEvent[] = [];
const MAX_QUEUE = 200;
let analyticsConsentOverride: boolean | null = null;
let consentProvider: (() => boolean) | null = null;

/** Registered once by the app shell so analytics stays independent from React Native imports in tests. */
export function setAnalyticsConsentProvider(provider: () => boolean): void {
  consentProvider = provider;
}

/** Test hook: analytics is a local queue until a provider is connected. */
export function setAnalyticsConsentForTests(value: boolean | null): void {
  analyticsConsentOverride = value;
}

export function getAnalyticsQueue(): ReadonlyArray<AnalyticsEvent> {
  return queue;
}

export function clearAnalyticsQueue(): void {
  queue.length = 0;
}

export function bucketCount(value: number): string {
  if (value <= 0) return '0';
  if (value <= 2) return '1-2';
  if (value <= 5) return '3-5';
  if (value <= 10) return '6-10';
  if (value <= 25) return '11-25';
  return '26+';
}

export function bucketDuration(seconds: number): string {
  if (seconds < 30) return '<30s';
  if (seconds < 120) return '30-119s';
  if (seconds < 300) return '2-5m';
  if (seconds < 900) return '5-15m';
  return '15m+';
}

function analyticsConsentGranted(): boolean {
  if (analyticsConsentOverride !== null) return analyticsConsentOverride;
  try {
    return consentProvider ? consentProvider() : false;
  } catch {
    return false;
  }
}

export function sanitizeAnalyticsProperties(input: Record<string, unknown> | undefined): Record<string, string | number | boolean> {
  const safe: Record<string, string | number | boolean> = {};
  if (!input) return safe;
  for (const [key, value] of Object.entries(input)) {
    if (!ANALYTICS_PROPERTY_ALLOWLIST.has(key)) continue;
    if (typeof value === 'string') {
      if (/@|https?:\/\/|\+?\d{7,}/.test(value)) continue;
      safe[key] = value.slice(0, 48);
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      safe[key] = Math.round(value);
    } else if (typeof value === 'boolean') {
      safe[key] = value;
    }
  }
  return safe;
}

export function trackEvent(
  name: AnalyticsEventName,
  properties?: Record<string, unknown>,
): AnalyticsEvent | null {
  if (!ANALYTICS_EVENTS.includes(name)) return null;
  if (!analyticsConsentGranted()) return null;
  const event: AnalyticsEvent = {
    name,
    properties: sanitizeAnalyticsProperties(properties),
    occurredAt: new Date().toISOString(),
  };
  queue.push(event);
  if (queue.length > MAX_QUEUE) queue.shift();
  return event;
}

export function trackOnboardingStepViewed(stepId: string, stepNumber: number, totalSteps: number): void {
  trackEvent('onboarding_step_viewed', { step_id: stepId, step_number: stepNumber, total_steps: totalSteps });
}

export function trackOnboardingStepCompleted(stepId: string, stepNumber: number, skipped = false): void {
  trackEvent('onboarding_step_completed', { step_id: stepId, step_number: stepNumber, skipped });
}
