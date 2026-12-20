import type { RenderingPreferences } from '../types';

/** Whether the globe may move at all. The phone's reduced motion setting always wins. */
export const shouldMove = (prefs: Pick<RenderingPreferences, 'quality' | 'reduceMotion'>, systemReduced: boolean): boolean =>
  !systemReduced && prefs.reduceMotion !== 'always' && prefs.quality !== 'low';
