import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  toISODate,
  type Exercise,
  type Workout,
  type WorkoutSession,
  type WorkoutSetLog,
} from '@sunnahfit/shared';
import {
  completeWorkoutSession,
  createWorkoutSession,
  findNextExerciseIndex,
  getRestRemainingSeconds,
  startRestTimer,
  type CompletionSummary,
  type RestTimer,
} from '@sunnahfit/fitness';
import { sqliteStateStorage } from '@/database/localDb';
import { STORAGE_KEYS } from '@/constants';

interface WorkoutStoreState {
  session: WorkoutSession | null;
  startedAtMs: number | null;
  pausedAtMs: number | null;
  totalPausedMs: number;
  restTimer: RestTimer | null;
  pausedRestSeconds: number;
  currentExerciseIndex: number;
  startWorkout: (workout: Workout, userId: string, localDate?: string, timezone?: string) => void;
  updateSet: (setId: string, patch: Partial<Pick<WorkoutSetLog, 'reps' | 'weightKg'>>) => void;
  completeSet: (setId: string, nowMs: number) => void;
  startRest: (seconds: number, nowMs: number) => void;
  extendRest: (seconds: number, nowMs: number) => void;
  clearRest: () => void;
  pause: (nowMs: number) => void;
  resume: (nowMs: number) => void;
  goToExercise: (index: number) => void;
  skipExercise: () => number | null;
  replaceCurrentExercise: (replacement: Exercise) => void;
  finishWorkout: (nowMs: number, bodyWeightKg?: number) => { session: WorkoutSession; summary: CompletionSummary } | null;
  discardWorkout: () => void;
}

const EMPTY = {
  session: null,
  startedAtMs: null,
  pausedAtMs: null,
  totalPausedMs: 0,
  restTimer: null,
  pausedRestSeconds: 0,
  currentExerciseIndex: 0,
};

export const useWorkoutStore = create<WorkoutStoreState>()(
  persist(
    (set, get) => ({
      ...EMPTY,
      startWorkout: (workout, userId, localDate = toISODate(new Date()), timezone = 'UTC') => {
        const now = new Date();
        const session = createWorkoutSession(workout, userId, localDate, timezone, now);
        set({
          session,
          startedAtMs: now.getTime(),
          pausedAtMs: null,
          totalPausedMs: 0,
          restTimer: null,
          pausedRestSeconds: 0,
          currentExerciseIndex: 0,
        });
      },
      updateSet: (setId, patch) =>
        set((state) => {
          if (!state.session) return state;
          return {
            session: {
              ...state.session,
              sets: state.session.sets.map((item) => (item.id === setId ? { ...item, ...patch } : item)),
              updatedAt: new Date().toISOString(),
            },
          };
        }),
      completeSet: (setId, nowMs) =>
        set((state) => {
          if (!state.session) return state;
          const completedAt = new Date(nowMs).toISOString();
          return {
            session: {
              ...state.session,
              sets: state.session.sets.map((item) =>
                item.id === setId ? { ...item, completed: true, completedAt } : item,
              ),
              updatedAt: completedAt,
            },
          };
        }),
      startRest: (seconds, nowMs) => set({ restTimer: startRestTimer(seconds, nowMs), pausedRestSeconds: 0 }),
      extendRest: (seconds, nowMs) =>
        set((state) => {
          if (!state.restTimer) return state;
          const remaining = getRestRemainingSeconds(state.restTimer, nowMs);
          return { restTimer: startRestTimer(remaining + seconds, nowMs), pausedRestSeconds: 0 };
        }),
      clearRest: () => set({ restTimer: null, pausedRestSeconds: 0 }),
      pause: (nowMs) =>
        set((state) => {
          if (state.pausedAtMs != null) return state;
          const remainingRest = state.restTimer ? getRestRemainingSeconds(state.restTimer, nowMs) : state.pausedRestSeconds;
          return {
            pausedAtMs: nowMs,
            restTimer: null,
            pausedRestSeconds: remainingRest,
          };
        }),
      resume: (nowMs) =>
        set((state) => {
          if (state.pausedAtMs == null) return state;
          const addedPause = Math.max(0, nowMs - state.pausedAtMs);
          return {
            pausedAtMs: null,
            totalPausedMs: state.totalPausedMs + addedPause,
            restTimer:
              state.pausedRestSeconds > 0 ? startRestTimer(state.pausedRestSeconds, nowMs) : state.restTimer,
            pausedRestSeconds: 0,
          };
        }),
      goToExercise: (index) =>
        set((state) => {
          if (!state.session) return state;
          const clamped = Math.min(state.session.exercises.length - 1, Math.max(0, index));
          return { currentExerciseIndex: clamped, restTimer: null, pausedRestSeconds: 0 };
        }),
      skipExercise: () => {
        const state = get();
        if (!state.session) return null;
        const next = findNextExerciseIndex(state.session, state.currentExerciseIndex);
        if (next == null) return null;
        set({ currentExerciseIndex: next, restTimer: null, pausedRestSeconds: 0 });
        return next;
      },
      replaceCurrentExercise: (replacement) =>
        set((state) => {
          if (!state.session) return state;
          const index = state.currentExerciseIndex;
          const current = state.session.exercises[index];
          if (!current) return state;
          const newExerciseId = `${state.session.id}_${replacement.slug}_${index}`;
          const nextExercises = state.session.exercises.map((exercise, exerciseIndex) =>
            exerciseIndex === index
              ? {
                  ...exercise,
                  id: newExerciseId,
                  exerciseId: replacement.id,
                  exerciseName: replacement.name,
                  sets: exercise.sets,
                }
              : exercise,
          );
          const nextSets = state.session.sets.map((item) =>
            item.workoutExerciseId === current.id
              ? {
                  ...item,
                  id: `${item.id}_r${replacement.slug}`,
                  workoutExerciseId: newExerciseId,
                  exerciseId: replacement.id,
                  exerciseName: replacement.name,
                  completed: false,
                  completedAt: undefined,
                }
              : item,
          );
          return {
            session: {
              ...state.session,
              exercises: nextExercises,
              sets: nextSets,
              updatedAt: new Date().toISOString(),
            },
            restTimer: null,
            pausedRestSeconds: 0,
          };
        }),
      finishWorkout: (nowMs, bodyWeightKg = 75) => {
        const state = get();
        if (!state.session) return null;
        const extraPause = state.pausedAtMs != null ? Math.max(0, nowMs - state.pausedAtMs) : 0;
        const result = completeWorkoutSession(
          state.session,
          new Date(nowMs),
          nowMs,
          state.totalPausedMs + extraPause,
          bodyWeightKg,
        );
        set({ ...EMPTY });
        return result;
      },
      discardWorkout: () => set({ ...EMPTY }),
    }),
    {
      name: `${STORAGE_KEYS.appStore}.workout`,
      storage: createJSONStorage(() => sqliteStateStorage),
      partialize: (state) => ({
        session: state.session,
        startedAtMs: state.startedAtMs,
        pausedAtMs: state.pausedAtMs,
        totalPausedMs: state.totalPausedMs,
        restTimer: state.restTimer,
        pausedRestSeconds: state.pausedRestSeconds,
        currentExerciseIndex: state.currentExerciseIndex,
      }),
    },
  ),
);
