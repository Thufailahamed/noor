import {
  addDays,
  diffCalendarDays,
  roundTo,
  uuid,
  type Equipment,
  type Exercise,
  type FitnessExperience,
  type ISODate,
  type PersonalRecord,
  type Workout,
  type WorkoutExercise,
  type WorkoutSession,
  type WorkoutSetLog,
} from '@sunnahfit/shared';

export interface RestTimer {
  endsAt: number;
  durationSeconds: number;
}

/** Starts a rest timer from an absolute timestamp so backgrounding never drifts. */
export function startRestTimer(restSeconds: number, nowMs: number): RestTimer {
  const durationSeconds = Math.max(0, Math.round(restSeconds));
  return { endsAt: nowMs + durationSeconds * 1000, durationSeconds };
}

/** Remaining rest seconds based on the device clock, not interval ticks. */
export function getRestRemainingSeconds(timer: RestTimer | null | undefined, nowMs: number): number {
  if (!timer) return 0;
  return Math.max(0, Math.ceil((timer.endsAt - nowMs) / 1000));
}

export function isRestComplete(timer: RestTimer | null | undefined, nowMs: number): boolean {
  return !timer || nowMs >= timer.endsAt;
}

/** Elapsed active workout seconds, excluding paused spans and accurate after backgrounding. */
export function getElapsedWorkoutSeconds(
  startedAtMs: number,
  nowMs: number,
  pausedAtMs?: number | null,
  totalPausedMs = 0,
): number {
  const end = pausedAtMs ?? nowMs;
  return Math.max(0, Math.floor((end - startedAtMs - totalPausedMs) / 1000));
}

export function createWorkoutSetsForExercise(
  sessionId: string,
  exercise: WorkoutExercise,
  previous?: { weightKg?: number; reps?: number },
): WorkoutSetLog[] {
  return Array.from({ length: exercise.sets }, (_, index) => ({
    id: uuid(),
    sessionId,
    workoutExerciseId: exercise.id,
    exerciseId: exercise.exerciseId,
    exerciseName: exercise.exerciseName,
    setNumber: index + 1,
    reps: previous?.reps ?? parseRepTarget(exercise.reps),
    weightKg: previous?.weightKg ?? exercise.targetWeightKg ?? 0,
    completed: false,
  }));
}

/** Parses the lower bound of prescriptions like "8-12", "8 / leg", "40 sec". */
export function parseRepTarget(reps: string): number {
  const match = /\d+/.exec(reps);
  return match ? Number(match[0]) : 10;
}

export function createWorkoutSession(
  workout: Workout,
  userId: string,
  localDate: ISODate,
  timezone: string,
  startedAt: Date = new Date(),
): WorkoutSession {
  const sessionId = uuid();
  const sets = workout.exercises.flatMap((exercise) =>
    createWorkoutSetsForExercise(sessionId, exercise),
  );
  const now = startedAt.toISOString();
  return {
    id: sessionId,
    userId,
    workoutId: workout.id,
    workoutTitle: workout.title,
    status: 'in_progress',
    startedAt: now,
    durationSeconds: 0,
    totalVolumeKg: 0,
    caloriesBurnedEstimated: 0,
    localDate,
    timezone,
    exercises: workout.exercises.map((exercise) => ({ ...exercise })),
    sets,
    createdAt: now,
    updatedAt: now,
  };
}

export function completeSet(
  sets: WorkoutSetLog[],
  setId: string,
  patch: Partial<Pick<WorkoutSetLog, 'reps' | 'weightKg'>>,
  completedAt: Date = new Date(),
): WorkoutSetLog[] {
  return sets.map((set) =>
    set.id === setId
      ? {
          ...set,
          ...patch,
          completed: true,
          completedAt: completedAt.toISOString(),
        }
      : set,
  );
}

export function uncompleteSet(sets: WorkoutSetLog[], setId: string): WorkoutSetLog[] {
  return sets.map((set) =>
    set.id === setId ? { ...set, completed: false, completedAt: undefined } : set,
  );
}

export function computeSetVolume(weightKg: number, reps: number): number {
  return Math.max(0, roundTo(weightKg * reps, 2));
}

export function sumWorkoutVolume(sets: WorkoutSetLog[]): number {
  return roundTo(
    sets
      .filter((set) => set.completed)
      .reduce((total, set) => total + computeSetVolume(set.weightKg, set.reps), 0),
    2,
  );
}

export function countCompletedSets(sets: WorkoutSetLog[]): number {
  return sets.filter((set) => set.completed).length;
}

/** Epley estimate, capped at 12 reps where the formula loses accuracy. */
export function estimateOneRepMax(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return roundTo(weightKg, 1);
  const capped = Math.min(reps, 12);
  return roundTo(weightKg * (1 + capped / 30), 1);
}

/** MET-based rough estimate; used only for demonstration summaries. */
export function estimateCaloriesBurned(
  durationSeconds: number,
  bodyWeightKg = 75,
  met = 4.5,
): number {
  const hours = Math.max(0, durationSeconds) / 3600;
  return Math.round(met * bodyWeightKg * hours);
}

export interface CompletionSummary {
  durationSeconds: number;
  totalVolumeKg: number;
  setsCompleted: number;
  exercisesCompleted: number;
  exercisesTotal: number;
  caloriesBurnedEstimated: number;
  personalRecords: PersonalRecord[];
}

export function completeWorkoutSession(
  session: WorkoutSession,
  completedAt: Date,
  nowMsForPause?: number,
  totalPausedMs = 0,
  bodyWeightKg = 75,
): { session: WorkoutSession; summary: CompletionSummary } {
  const startedMs = new Date(session.startedAt).getTime();
  const durationSeconds = getElapsedWorkoutSeconds(
    startedMs,
    nowMsForPause ?? completedAt.getTime(),
    null,
    totalPausedMs,
  );
  const totalVolumeKg = sumWorkoutVolume(session.sets);
  const completedSetList = session.sets.filter((set) => set.completed);
  const exercisesCompleted = new Set(completedSetList.map((set) => set.exerciseId)).size;
  const personalRecords = detectPersonalRecords([], session.sets, completedAt);
  const summary: CompletionSummary = {
    durationSeconds,
    totalVolumeKg,
    setsCompleted: completedSetList.length,
    exercisesCompleted,
    exercisesTotal: session.exercises.length,
    caloriesBurnedEstimated: estimateCaloriesBurned(durationSeconds, bodyWeightKg),
    personalRecords,
  };
  return {
    session: {
      ...session,
      status: 'completed',
      completedAt: completedAt.toISOString(),
      durationSeconds,
      totalVolumeKg,
      caloriesBurnedEstimated: summary.caloriesBurnedEstimated,
      sets: session.sets.map((set) => ({
        ...set,
        isPr: personalRecords.some(
          (record) => record.exerciseId === set.exerciseId && record.recordType === 'max_weight',
        )
          ? set.completed && set.weightKg > 0
          : set.isPr,
      })),
      updatedAt: completedAt.toISOString(),
    },
    summary,
  };
}

/** Finds new max-weight and max-rep records from completed sets. */
export function detectPersonalRecords(
  previous: PersonalRecord[],
  sets: WorkoutSetLog[],
  achievedAt: Date = new Date(),
  userId = 'local',
): PersonalRecord[] {
  const bestWeight = new Map<string, PersonalRecord>();
  const bestReps = new Map<string, PersonalRecord>();
  for (const record of previous) {
    if (record.recordType === 'max_weight') bestWeight.set(record.exerciseId, record);
    if (record.recordType === 'max_reps') bestReps.set(record.exerciseId, record);
  }
  const newRecords: PersonalRecord[] = [];
  for (const set of sets) {
    if (!set.completed) continue;
    if (set.weightKg > 0) {
      const current = bestWeight.get(set.exerciseId);
      if (!current || set.weightKg > current.value) {
        const record: PersonalRecord = {
          id: uuid(),
          userId,
          exerciseId: set.exerciseId,
          exerciseName: set.exerciseName,
          recordType: 'max_weight',
          value: set.weightKg,
          unit: 'kg',
          achievedAt: achievedAt.toISOString(),
          sessionId: set.sessionId,
        };
        bestWeight.set(set.exerciseId, record);
        newRecords.push(record);
      }
    }
    if (set.reps > 0) {
      const current = bestReps.get(set.exerciseId);
      if (!current || set.reps > current.value) {
        const record: PersonalRecord = {
          id: uuid(),
          userId,
          exerciseId: set.exerciseId,
          exerciseName: set.exerciseName,
          recordType: 'max_reps',
          value: set.reps,
          unit: 'reps',
          achievedAt: achievedAt.toISOString(),
          sessionId: set.sessionId,
        };
        bestReps.set(set.exerciseId, record);
        newRecords.push(record);
      }
    }
  }
  return newRecords;
}

export function replaceExercise(
  workout: Workout,
  exerciseIndex: number,
  replacement: Exercise,
): Workout {
  const current = workout.exercises[exerciseIndex];
  if (!current) return workout;
  const next: WorkoutExercise = {
    ...current,
    id: `${workout.id}_${replacement.slug}_${exerciseIndex}`,
    exerciseId: replacement.id,
    exerciseName: replacement.name,
  };
  return {
    ...workout,
    exercises: workout.exercises.map((exercise, index) =>
      index === exerciseIndex ? next : exercise,
    ),
  };
}

export interface WorkoutFilters {
  duration?: 'all' | 'under20' | '20to30' | 'over30';
  equipment?: 'all' | Equipment;
  level?: 'all' | FitnessExperience;
  location?: 'all' | 'home' | 'gym' | 'outdoors';
  query?: string;
}

export function filterWorkouts(workouts: Workout[], filters: WorkoutFilters): Workout[] {
  return workouts.filter((workout) => {
    if (filters.duration && filters.duration !== 'all') {
      if (filters.duration === 'under20' && workout.estimatedMinutes >= 20) return false;
      if (
        filters.duration === '20to30' &&
        (workout.estimatedMinutes < 20 || workout.estimatedMinutes > 30)
      )
        return false;
      if (filters.duration === 'over30' && workout.estimatedMinutes <= 30) return false;
    }
    if (filters.equipment && filters.equipment !== 'all') {
      if (!workout.equipment.includes(filters.equipment)) return false;
    }
    if (filters.level && filters.level !== 'all' && workout.level !== filters.level) return false;
    if (filters.location && filters.location !== 'all' && workout.location !== filters.location)
      return false;
    if (filters.query) {
      const query = filters.query.trim().toLowerCase();
      if (query) {
        const haystack = `${workout.title} ${workout.description} ${workout.tags.join(' ')}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
    }
    return true;
  });
}

export function getWorkoutCompletionDates(sessions: WorkoutSession[]): ISODate[] {
  return Array.from(
    new Set(sessions.filter((session) => session.status === 'completed').map((session) => session.localDate)),
  ).sort();
}

/** Consecutive days ending today (or yesterday if today is not yet active) with a completed workout. */
export function calculateWorkoutStreak(dates: ISODate[], today: ISODate): number {
  const unique = new Set(dates);
  let cursor = unique.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (unique.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function countWorkoutsInWeek(sessions: WorkoutSession[], today: ISODate, weekStartsOn: 0 | 1 | 6 = 0): number {
  const day = new Date(`${today}T00:00:00`);
  const offset = (day.getDay() - weekStartsOn + 7) % 7;
  const start = addDays(today, -offset);
  return sessions.filter(
    (session) =>
      session.status === 'completed' &&
      diffCalendarDays(start, session.localDate) >= 0 &&
      diffCalendarDays(start, session.localDate) < 7,
  ).length;
}

export function findFirstIncompleteSet(sets: WorkoutSetLog[]): WorkoutSetLog | undefined {
  return sets.find((set) => !set.completed);
}

export function findNextExerciseIndex(
  session: WorkoutSession,
  currentIndex: number,
): number | null {
  for (let index = currentIndex + 1; index < session.exercises.length; index += 1) {
    const exercise = session.exercises[index];
    if (!exercise) continue;
    const remaining = session.sets.some(
      (set) => set.workoutExerciseId === exercise.id && !set.completed,
    );
    if (remaining) return index;
  }
  return null;
}
