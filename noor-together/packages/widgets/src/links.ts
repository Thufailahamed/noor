/**
 * Widget deep links: `noortogether://w/<route>?cfg=<id>&src=widget`. The app strips the prefix and
 * passes the route through its existing `safeRoute` allow-list, so a crafted link can only open a
 * screen the user could open anyway; every screen re-checks authorization with the API.
 */
export const WIDGET_SCHEME = 'noortogether';
const ROUTE = /^\/(home|connect|play|deen|memories|future|widgets|learn)\/[a-z-]+$/;
const QUERY_VALUE = /^[\w-]{1,64}$/;

export function widgetLink(route: string, params: Record<string, string> = {}): string {
  if (!ROUTE.test(route)) throw new Error(`Invalid widget route ${route}`);
  const query = Object.entries(params).filter(([, v]) => QUERY_VALUE.test(v)).map(([k, v]) => `${k}=${v}`);
  return `${WIDGET_SCHEME}://w${route}${query.length ? `?${query.join('&')}` : ''}`;
}

/** Parses a widget link into an app route; returns null for anything unexpected. */
export function routeFromWidgetLink(url: string): { route: string; configurationId: string | null } | null {
  const match = /^noortogether:\/\/w(\/[a-z-]+\/[a-z-]+)(?:\?([\w=&-]*))?$/.exec(url);
  if (!match || !ROUTE.test(match[1]!)) return null;
  const params = new URLSearchParams(match[2] ?? '');
  const keep = [...params.entries()].filter(([k, v]) => ['id', 'cfg'].includes(k) && QUERY_VALUE.test(v));
  const configurationId = keep.find(([k]) => k === 'cfg')?.[1] ?? null;
  const query = keep.filter(([k]) => k === 'id').map(([k, v]) => `${k}=${v}`).join('&');
  return { route: query ? `${match[1]}?${query}` : match[1]!, configurationId };
}
