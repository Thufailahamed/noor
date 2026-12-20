/** Circles over the API, signed in only. Held in memory by React Query; nothing about a circle is saved on the device. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AccountError, authed, type AccountFailure } from './account';
import { track } from './analytics/service';
import type { CircleDetail, CircleKind, CircleListItem } from './circle-logic';
import { useStore } from './store';

export type CircleFailure = AccountFailure | 'not_found' | 'full' | 'limit' | 'taken' | 'owner_only' | 'day';

export class CircleError extends Error {
  constructor(readonly reason: CircleFailure) {
    super(reason);
  }
}

async function json<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await authed(method, `/circles${path}`, body);
  } catch (error) {
    throw new CircleError(error instanceof AccountError ? error.reason : 'offline');
  }
  if (response.status === 204) return null as T;
  if (!response.ok) {
    const code = ((await response.json().catch(() => null)) as { error?: { code?: string } } | null)?.error?.code;
    const reason: CircleFailure =
      response.status === 404
        ? 'not_found'
        : code === 'circle_full'
          ? 'full'
          : code === 'circle_limit'
            ? 'limit'
            : code === 'juz_taken' || code === 'juz_completed'
              ? 'taken'
              : code === 'owner_only'
                ? 'owner_only'
                : code === 'checkin_day'
                  ? 'day'
                  : response.status === 429
                    ? 'busy'
                    : response.status === 400
                      ? 'invalid'
                      : 'failed';
    throw new CircleError(reason);
  }
  return (await response.json()) as T;
}

const signedIn = () => Boolean(useStore.getState().account);

export function useCircles(today: string) {
  const account = useStore((s) => s.account);
  return useQuery({
    queryKey: ['circles', account?.email, today],
    queryFn: async () => (await json<{ items: CircleListItem[] }>('GET', `?day=${today}`)).items,
    enabled: Boolean(account),
    networkMode: 'always',
    retry: false,
    staleTime: 30_000,
  });
}

export function useCircle(id: string) {
  const account = useStore((s) => s.account);
  return useQuery({
    queryKey: ['circle', account?.email, id],
    queryFn: () => json<CircleDetail>('GET', `/${id}`),
    enabled: Boolean(account) && Boolean(id),
    networkMode: 'always',
    retry: false,
    // Others change the circle too; it refreshes when opened and every half minute while on screen.
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
}

/** Every change answers with the whole circle, which replaces the cached copy at once. */
export function useCircleAction(id: string) {
  const client = useQueryClient();
  const email = useStore((s) => s.account?.email);
  return useMutation({
    mutationFn: ({ method, path, body }: { method: string; path: string; body?: unknown }) =>
      json<CircleDetail | null>(method, `/${id}${path}`, body),
    networkMode: 'always',
    onSuccess: (detail) => {
      if (detail) client.setQueryData(['circle', email, id], detail);
      void client.invalidateQueries({ queryKey: ['circles'] });
    },
  });
}

export async function createCircle(
  input: { kind: 'khatam'; name: string; displayName: string } | { kind: 'ramadan'; name: string; displayName: string; hijriYear: number; startDay: string; endDay: string },
): Promise<CircleDetail> {
  if (!signedIn()) throw new CircleError('expired');
  const detail = await json<CircleDetail>('POST', '', input);
  track('circle_created', { kind: input.kind });
  useStore.setState({ circleName: input.displayName });
  return detail;
}

export async function joinCircle(code: string, displayName: string): Promise<CircleDetail> {
  if (!signedIn()) throw new CircleError('expired');
  const detail = await json<CircleDetail>('POST', '/join', { code, displayName });
  track('circle_joined', { kind: detail.circle.kind });
  useStore.setState({ circleName: displayName });
  return detail;
}

/** Marks today checked in, or not, in every Ramadan circle under way. Best effort: the local tick stands either way. */
export async function shareCheckin(day: string, checkedIn: boolean, circles: CircleListItem[]): Promise<void> {
  const open = circles.filter((c) => c.kind === 'ramadan' && c.startDay && c.endDay && day >= c.startDay && day <= c.endDay);
  await Promise.allSettled(
    open
      .filter((c) => c.meCheckedIn !== checkedIn)
      .map((c) => (checkedIn ? json('POST', `/${c.id}/checkins`, { day }) : json('DELETE', `/${c.id}/checkins/${day}`))),
  );
}

export const CIRCLE_KIND_ICON: Record<CircleKind, 'people-outline' | 'moon-outline'> = { khatam: 'people-outline', ramadan: 'moon-outline' };
