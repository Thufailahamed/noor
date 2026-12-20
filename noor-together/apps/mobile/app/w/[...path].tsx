/**
 * Widget taps arrive as `noortogether://w/<module>/<screen>?…`, which expo-router maps here.
 * The link is re-parsed strictly and passed through the same allow-list as notifications; it only
 * chooses a screen, and that screen's own API calls decide what the person may see.
 */
import { routeFromWidgetLink } from '@noor-together/widgets';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useMe } from '../../src/lib/hooks';
import { safeRoute } from '../../src/lib/routes';
import { useSession } from '../../src/lib/state';

export default function WidgetLink() {
  const { path, ...params } = useLocalSearchParams<{ path?: string | string[]; id?: string; cfg?: string }>();
  const status = useSession((s) => s.status);
  const me = useMe();
  if (status === 'loading' || (status === 'in' && me.isLoading)) return null;
  if (status !== 'in' || !me.data?.onboardedAt) return <Redirect href="/" />;
  const parts = (Array.isArray(path) ? path : [path ?? '']).join('/');
  const query = Object.entries(params).filter(([, v]) => typeof v === 'string').map(([k, v]) => `${k}=${v}`).join('&');
  const route = safeRoute(routeFromWidgetLink(`noortogether://w/${parts}${query ? `?${query}` : ''}`)?.route);
  return <Redirect href={(route ?? '/home') as never} />;
}
