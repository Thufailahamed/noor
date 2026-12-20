import { ApiFailure } from '@noor-together/api-client';
import type { Me, Preferences } from '@noor-together/types';
import { useMutation, useQuery, type QueryKey } from '@tanstack/react-query';
import { useNetworkState } from 'expo-network';
import { useToast } from '@noor-together/ui';
import { api, errorText, queryClient } from './api';
import { useSession } from './state';

export const useMe = () => {
  const status = useSession((s) => s.status);
  return useQuery({ queryKey: ['me'], queryFn: api.me, enabled: status === 'in' });
};
export const usePairing = () => useQuery({ queryKey: ['pairing'], queryFn: api.couple.status, refetchInterval: 15_000 });
export const useOffline = () => useNetworkState().isConnected === false;
export const refreshAll = () => queryClient.invalidateQueries();

/** A mutation that reports failure in words and refreshes what it touched. */
export function useAction<A, R>(fn: (arg: A) => Promise<R>, options: { invalidate?: QueryKey[]; onDone?: (result: R) => void } = {}) {
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (result) => {
      await Promise.all((options.invalidate ?? []).map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      options.onDone?.(result);
    },
    onError: (error) => toast({ message: errorText(error), tone: 'error' }),
  });
}
export const isCode = (error: unknown, code: string) => error instanceof ApiFailure && error.code === code;

/** Preference writes are optimistic: they are personal, reversible and have no conflicts. Theme changes apply at once. */
export function usePreferences() {
  return useAction(async (patch: Partial<Preferences>) => {
    const before = queryClient.getQueryData<Me>(['me']);
    queryClient.setQueryData<Me>(['me'], (me) => me && { ...me, preferences: { ...me.preferences, ...patch } });
    try {
      await api.updatePreferences(patch);
    } catch (error) {
      queryClient.setQueryData(['me'], before);
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      throw error;
    }
  });
}
