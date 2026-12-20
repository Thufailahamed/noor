import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import {
  ACHIEVEMENT_CATALOG,
  toISODate,
  type Achievement,
  type CreateMealInput,
  type DashboardSummary,
  type FastingLog,
  type ISODate,
  type MealLog,
  type NotificationItem,
  type UserAchievement,
} from '@sunnahfit/shared';
import { useAppStore } from '@/stores/useAppStore';
import { repository, type DashboardContext } from '@/repositories';
import { usePersonalizationContext } from '@/hooks/usePersonalization';
import type { AchievementSeed } from '@/mocks/fixtures';

function assertNotSimulatedNetworkError(): void {
  if (useAppStore.getState().devFlags.simulateNetworkErrors) {
    throw new Error('Simulated network error. Turn it off in Developer tools.');
  }
}

export function useAccountScope(): string {
  const auth = useAppStore((state) => state.auth);
  return `${auth.mode ?? 'none'}:${auth.userId ?? auth.guestId ?? 'anon'}`;
}

export function useDashboardContext(): DashboardContext {
  const profile = useAppStore((state) => state.profile);
  const preferences = useAppStore((state) => state.preferences);
  const goals = useAppStore((state) => state.goals);
  const simulateEmptyStates = useAppStore((state) => state.devFlags.simulateEmptyStates);
  const personalization = usePersonalizationContext();
  return {
    displayName: profile.displayName,
    timezone: profile.timezone,
    hijriOffsetDays: profile.hijriOffsetDays,
    weekStartsOn: preferences.weekStartsOn,
    ramadanModeEnabled: preferences.ramadanModeEnabled,
    goals,
    simulateEmptyStates,
    personalization,
  };
}

export function useDashboard(date: ISODate) {
  const context = useDashboardContext();
  const scope = useAccountScope();
  return useQuery({
    queryKey: ['dashboard', scope, date, context],
    queryFn: () => repository.getDashboard(date, context),
    placeholderData: keepPreviousData,
  });
}

export function useMeals(date: ISODate) {
  const scope = useAccountScope();
  return useQuery({
    queryKey: ['meals', scope, date],
    queryFn: () => repository.getMeals(date),
  });
}

export function useHydration(date: ISODate) {
  const scope = useAccountScope();
  return useQuery({
    queryKey: ['hydration', scope, date],
    queryFn: () => repository.getHydration(date),
  });
}

export function useMealsInRange(start: ISODate, end: ISODate) {
  const scope = useAccountScope();
  return useQuery({
    queryKey: ['meals-range', scope, start, end],
    queryFn: () => repository.getMealsInRange(start, end),
  });
}

export function useHydrationInRange(start: ISODate, end: ISODate) {
  const scope = useAccountScope();
  return useQuery({
    queryKey: ['hydration-range', scope, start, end],
    queryFn: () => repository.getHydrationInRange(start, end),
  });
}

export function useActivityLogs() {
  const scope = useAccountScope();
  return useQuery({ queryKey: ['activity-logs', scope], queryFn: () => repository.getActivityLogs() });
}

export function useSleepLogs() {
  const scope = useAccountScope();
  return useQuery({ queryKey: ['sleep-logs', scope], queryFn: () => repository.getSleepLogs() });
}

export function useWeights() {
  const scope = useAccountScope();
  return useQuery({ queryKey: ['weights', scope], queryFn: () => repository.getWeights() });
}

export function useWorkoutSessions() {
  const scope = useAccountScope();
  return useQuery({ queryKey: ['workout-sessions', scope], queryFn: () => repository.getWorkoutSessions() });
}

export function useFoods() {
  const scope = useAccountScope();
  return useQuery({ queryKey: ['foods', scope], queryFn: () => repository.getFoods() });
}

export function useFavorites() {
  const scope = useAccountScope();
  return useQuery({ queryKey: ['favorites', scope], queryFn: () => repository.getFavorites() });
}

export function useNotifications() {
  const scope = useAccountScope();
  return useQuery({ queryKey: ['notifications', scope], queryFn: () => repository.getNotifications() });
}

export function usePersonalRecords() {
  const scope = useAccountScope();
  return useQuery({ queryKey: ['personal-records', scope], queryFn: () => repository.getPersonalRecords() });
}

export function useFastingLogs() {
  const scope = useAccountScope();
  return useQuery({ queryKey: ['fasting-logs', scope], queryFn: () => repository.getFastingLogs() });
}

export function useAchievements() {
  const scope = useAccountScope();
  return useQuery({
    queryKey: ['achievements', scope],
    queryFn: async (): Promise<Array<{ achievement: Achievement; progress: UserAchievement }>> => {
      const seed = await repository.getAchievementProgress();
      const byId = new Map<string, AchievementSeed>(seed.map((item) => [item.achievementId, item]));
      return ACHIEVEMENT_CATALOG.map((achievement) => {
        const entry = byId.get(achievement.id);
        return {
          achievement,
          progress: {
            achievementId: achievement.id,
            progress: entry?.progress ?? 0,
            target: achievement.threshold,
            unlockedAt: entry?.unlockedAt,
          },
        };
      });
    },
  });
}

export function useChallengeProgress() {
  const scope = useAccountScope();
  return useQuery({ queryKey: ['challenge-progress', scope], queryFn: () => repository.getChallengeProgress() });
}

function useInvalidate() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries();
  };
}

export function useAddHydration() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (input: { amountMl: number; localDate: ISODate }) => {
      assertNotSimulatedNetworkError();
      const timezone = useAppStore.getState().profile.timezone;
      return repository.addHydration({ ...input, timezone, source: 'quick_add' });
    },
    onSuccess: invalidate,
  });
}

export function useDeleteHydration() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => {
      assertNotSimulatedNetworkError();
      return repository.deleteHydration(id);
    },
    onSuccess: invalidate,
  });
}

export function useAddMeal() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (input: CreateMealInput) => {
      assertNotSimulatedNetworkError();
      return repository.addMeal(input);
    },
    onSuccess: invalidate,
  });
}

export function useDeleteMeal() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (mealId: string) => {
      assertNotSimulatedNetworkError();
      return repository.deleteMeal(mealId);
    },
    onSuccess: invalidate,
  });
}

export function useRemoveMealItem() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (input: { mealId: string; itemId: string }) => {
      assertNotSimulatedNetworkError();
      return repository.removeMealItem(input.mealId, input.itemId);
    },
    onSuccess: invalidate,
  });
}

export function useUpdateMealItemQuantity() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (input: { mealId: string; itemId: string; quantity: number }) => {
      assertNotSimulatedNetworkError();
      return repository.updateMealItemQuantity(input.mealId, input.itemId, input.quantity);
    },
    onSuccess: invalidate,
  });
}

export function useAddWeight() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (input: { weightKg: number; localDate: ISODate; note?: string }) => {
      assertNotSimulatedNetworkError();
      const timezone = useAppStore.getState().profile.timezone;
      return repository.addWeight({ ...input, timezone });
    },
    onSuccess: invalidate,
  });
}

export function useSaveWorkoutSession() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (session: Parameters<typeof repository.saveWorkoutSession>[0]) => {
      return repository.saveWorkoutSession(session);
    },
    onSuccess: invalidate,
  });
}

export function useMarkNotificationsRead() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (ids?: string[]) => repository.markNotificationsRead(ids),
    onSuccess: invalidate,
  });
}

export function useToggleFavorite() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (foodId: string) => repository.toggleFavorite(foodId),
    onSuccess: invalidate,
  });
}

export function useSaveFastingLog() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (log: FastingLog) => repository.saveFastingLog(log),
    onSuccess: invalidate,
  });
}

export function useMarkChallengeComplete() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (challengeId: string) => repository.markChallengeComplete(challengeId),
    onSuccess: invalidate,
  });
}

export function useResetDemoData() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => repository.resetDemoData(),
    onSuccess: () => {
      void queryClient.invalidateQueries();
    },
  });
}

export function todayISO(): ISODate {
  return toISODate(new Date());
}

export type { DashboardSummary, MealLog, NotificationItem };
