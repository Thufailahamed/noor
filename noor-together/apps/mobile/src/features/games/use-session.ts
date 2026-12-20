import type { GameSessionDto } from '@noor-together/types';
import { useToast, useTheme } from '@noor-together/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { api, errorText, queryClient } from '../../lib/api';

export const useGameSession = (id: string | undefined) =>
  useQuery({
    queryKey: ['gameSession', id], enabled: !!id, queryFn: () => api.games.get(id!),
    staleTime: 0,
    // Realtime hints do the work; this only covers a dropped socket while a game is open.
    refetchInterval: (q) => (q.state.data?.status === 'active' || q.state.data?.status === 'lobby' || q.state.data?.status === 'invited' ? 12_000 : false),
  });

const put = (s: GameSessionDto) => {
  queryClient.setQueryData<GameSessionDto>(['gameSession', s.id], current => current && current.seq > s.seq ? current : s);
  void queryClient.invalidateQueries({ queryKey: ['gameSessions'] });
  if (s.status === 'completed') void queryClient.invalidateQueries({ queryKey: ['gameAchievements'] });
};

export function useGameActions(id: string, baseSeq?: number, play?: (cue: 'move'|'complete'|'hint')=>void) {
  const toast = useToast();
  const {feedback}=useTheme();
  const onError = (e: unknown) => { toast({ message: errorText(e), tone: 'error' }); void queryClient.invalidateQueries({ queryKey: ['gameSession', id] }); };
  const lifecycle = useMutation({
    mutationFn: (kind: 'accept' | 'decline' | 'cancel' | 'rematch' | 'ready' | 'unready') =>
      kind === 'ready' ? api.games.ready(id, true) : kind === 'unready' ? api.games.ready(id, false) : api.games[kind](id),
    onSuccess: put, onError,
  });
  // A retry reuses the same clientActionId, so a lost response can never apply an action twice.
  const act = useMutation({
    mutationFn: (v: { action: Record<string, unknown>; clientActionId: string; baseSeq?: number }) => api.games.action(id, v.clientActionId, v.action, v.baseSeq),
    retry: 2, retryDelay: (n) => 400 * 2 ** n,
    onSuccess: (session, variables) => {
      put(session);
      if (session.duplicate || variables.action.type === 'stroke') return;
      if (session.status === 'completed') { feedback.success(); play?.('complete'); }
      else { feedback.light(); play?.(variables.action.type === 'hint' ? 'hint' : 'move'); }
    }, onError,
  });
  const send = (action: Record<string, unknown>) => act.mutateAsync({ action, clientActionId: randomUUID(), baseSeq }).catch(() => undefined);
  return { lifecycle, send, sending: act.isPending };
}

export const nameOf = (userId: string, me: string, partnerName: string, myName: string) => (userId === me ? myName : partnerName);
export interface GameProps { s: GameSessionDto; send: (a: Record<string, unknown>) => Promise<unknown>; sending: boolean; partnerName: string }
