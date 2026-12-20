/** Widget privacy: conservative defaults, per-person (one spouse never overrides the other). */
import { LOCK_SCREEN_SIZES, PRIVACY_KEYS, type PrivacyState, type WidgetPrivacy, type WidgetSize } from './contracts';
import type { WidgetDefinition } from './registry';

/** Everything personal starts hidden. Spouse name is off too: widgets are visible to anyone near the phone. */
export const DEFAULT_WIDGET_PRIVACY: WidgetPrivacy = Object.fromEntries(PRIVACY_KEYS.map((k) => [k, false])) as WidgetPrivacy;

export function mergePrivacy(stored: Partial<WidgetPrivacy> | null | undefined): WidgetPrivacy {
  const out = { ...DEFAULT_WIDGET_PRIVACY };
  for (const k of PRIVACY_KEYS) if (typeof stored?.[k] === 'boolean') out[k] = stored[k]!;
  return out;
}

export const isLockScreen = (size: WidgetSize) => LOCK_SCREEN_SIZES.includes(size);

/**
 * Decides how much a widget may show.
 * - `visible`: content allowed.
 * - `neutral`: widget renders a content-free placeholder (e.g. "A note is waiting").
 */
export function privacyStateFor(def: Pick<WidgetDefinition, 'privacy' | 'sensitive'>, size: WidgetSize, privacy: WidgetPrivacy): PrivacyState {
  if (def.privacy.some((k) => !privacy[k])) return 'neutral';
  if (def.sensitive && isLockScreen(size) && !privacy.lockScreenSensitive) return 'neutral';
  return 'visible';
}

/** A display name only when the viewer allowed spouse names on widgets. */
export const spouseLabel = (name: string | null | undefined, privacy: WidgetPrivacy) => (privacy.showSpouseName && name ? name : null);
