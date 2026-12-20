import { QueryClient } from '@tanstack/react-query';

/** Shared query cache. Cleared on every account switch/sign-out to prevent cross-account leaks. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
