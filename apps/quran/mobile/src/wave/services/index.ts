/** Picks the adapters for this build. Screens import services from here only. */
import type { RemoteServices } from './contracts';
import { UNAVAILABLE } from './remote';

function pick(): { services: RemoteServices; sample: boolean } {
  // Metro removes this whole branch from production bundles, and the fixtures file with it.
  if (__DEV__ && process.env.EXPO_PUBLIC_WAVE_FIXTURES === '1') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- a static import would ship the fixtures.
    const { FIXTURES } = require('../dev/fixtures') as typeof import('../dev/fixtures');
    return { services: FIXTURES, sample: true };
  }
  return { services: UNAVAILABLE, sample: false };
}

const picked = pick();
export const remote = picked.services;
/** Sample data is on screen and must be labelled. Always false in production. */
export const usingSamples = picked.sample;

export * from './contracts';
export { withRetry } from './remote';
