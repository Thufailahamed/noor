/** Routes a notification or link may open. Anything else is ignored. */
const allowedPath = /^\/(home|connect|play|journey|profile|onboarding\/(invite|join)|(home|connect|play|deen|memories|future|widgets|learn|ai|rewards|notifications|store|settings)\/[a-z-]+)$/;
// Server notification routes carry ids as query params (e.g. /memories/capsule?id=…). Allow a
// restricted query charset only: no whitespace, fragments, backslashes or scheme separators.
const allowedQuery = /^[a-zA-Z0-9_\-.~%+=&]*$/;

export const safeRoute = (route: unknown): string | null => {
  if (typeof route !== 'string') return null;
  const [path, ...queryParts] = route.split('?');
  if (!allowedPath.test(path ?? '')) return null;
  if (queryParts.length > 1) return null;
  const query = queryParts[0];
  if (query !== undefined && !allowedQuery.test(query)) return null;
  return route;
};

export function nextOnboardingRoute(state: { emailVerified: boolean; onboarded: boolean; hasCouple: boolean; pendingCode: string | null }): string {
  if (!state.onboarded) return state.emailVerified ? '/onboarding/profile' : '/onboarding/verify';
  return state.pendingCode && !state.hasCouple ? '/onboarding/join' : '/home';
}
