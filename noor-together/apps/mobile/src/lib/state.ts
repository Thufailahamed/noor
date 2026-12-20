/** Local app state only. Server data lives in TanStack Query. */
import { create } from 'zustand';

export const useSession = create<{
  status: 'loading' | 'in' | 'out';
  pendingCode: string | null;
  presence: boolean;
}>(() => ({ status: 'loading', pendingCode: null, presence: false }));
