import { describe, expect, it } from 'vitest';
import { WORKOUT_BY_ID, EXERCISE_BY_ID, addDays, toISODate } from '@sunnahfit/shared';
import {
  calculateWorkoutStreak,
  completeSet,
  completeWorkoutSession,
  computeSetVolume,
  countWorkoutsInWeek,
  createWorkoutSession,
  createWorkoutSetsForExercise,
  detectPersonalRecords,
  estimateCaloriesBurned,
  estimateOneRepMax,
  filterWorkouts,
  findFirstIncompleteSet,
  findNextExerciseIndex,
  getElapsedWorkoutSeconds,
  getRestRemainingSeconds,
  isRestComplete,
  parseRepTarget,
  replaceExercise,
  startRestTimer,
  sumWorkoutVolume,
} from '../src';

const foundation = WORKOUT_BY_ID['workout_full_body_foundation']!;
const strength = WORKOUT_BY_ID['workout_strength_a']!;

describe('workout session state', () => {
  it('creates a session with the planned exercises and sets', () => {
    const start = new Date('2026-12-18T07:00:00.000Z');
    const session = createWorkoutSession(foundation, 'u1', '2026-12-18', 'UTC', start);
    expect(session.status).toBe('in_progress');
    expect(session.exercises).toHaveLength(foundation.exercises.length);
    expect(session.sets).toHaveLength(foundation.exercises.reduce((sum, exercise) => sum + exercise.sets, 0));
    expect(session.sets.every((set) => !set.completed)).toBe(true);
    expect(session.workoutId).toBe(foundation.id);
  });

  it('completes a set, preserves other sets and tracks the first incomplete set', () => {
    const session = createWorkoutSession(foundation, 'u1', '2026-12-18', 'UTC');
    const first = session.sets[0]!;
    const sets = completeSet(session.sets, first.id, { reps: 12, weightKg: 5 }, new Date('2026-12-18T07:02:00.000Z'));
    expect(sets[0]!.completed).toBe(true);
    expect(sets[0]!.reps).toBe(12);
    expect(sets[0]!.weightKg).toBe(5);
    expect(sets[1]!.completed).toBe(false);
    expect(findFirstIncompleteSet(sets)?.id).toBe(sets[1]!.id);
  });

  it('parses rep targets like 8 / leg, 12-15 and 40 sec', () => {
    expect(parseRepTarget('8 / leg')).toBe(8);
    expect(parseRepTarget('12-15')).toBe(12);
    expect(parseRepTarget('40 sec')).toBe(40);
  });

  it('computes volume only from completed weighted sets', () => {
    const session = createWorkoutSession(strength, 'u1', '2026-12-18', 'UTC');
    const squatSets = session.sets.filter((set) => set.exerciseId === 'ex_goblet_squat');
    let sets = completeSet(session.sets, squatSets[0]!.id, { reps: 10, weightKg: 20 });
    sets = completeSet(sets, squatSets[1]!.id, { reps: 8, weightKg: 20 });
    expect(sumWorkoutVolume(sets)).toBe(360);
    expect(computeSetVolume(12.5, 8)).toBe(100);
  });

  it('finds the next incomplete exercise and handles the final exercise', () => {
    const session = createWorkoutSession(foundation, 'u1', '2026-12-18', 'UTC');
    expect(findNextExerciseIndex(session, 0)).toBe(1);
    const lastIndex = session.exercises.length - 1;
    expect(findNextExerciseIndex(session, lastIndex)).toBeNull();
  });

  it('replaces an exercise while preserving prescription and resetting its sets', () => {
    const replacement = EXERCISE_BY_ID['ex_pushup']!;
    const updated = replaceExercise(foundation, 1, replacement);
    expect(updated.exercises[1]!.exerciseId).toBe(replacement.id);
    expect(updated.exercises[1]!.exerciseName).toBe(replacement.name);
    expect(updated.exercises[1]!.sets).toBe(foundation.exercises[1]!.sets);
    expect(updated.exercises[1]!.reps).toBe(foundation.exercises[1]!.reps);
    expect(updated.exercises[0]).toEqual(foundation.exercises[0]);
  });

  it('completes a workout and returns a consistent summary', () => {
    const start = new Date('2026-12-18T07:00:00.000Z');
    const session = createWorkoutSession(strength, 'u1', '2026-12-18', 'UTC', start);
    const firstSquat = session.sets.find((set) => set.exerciseId === 'ex_goblet_squat')!;
    const secondSquat = session.sets.filter((set) => set.exerciseId === 'ex_goblet_squat')[1]!;
    let sets = completeSet(session.sets, firstSquat.id, { reps: 10, weightKg: 20 }, new Date('2026-12-18T07:05:00.000Z'));
    sets = completeSet(sets, secondSquat.id, { reps: 10, weightKg: 20 }, new Date('2026-12-18T07:08:00.000Z'));
    const { session: completed, summary } = completeWorkoutSession(
      { ...session, sets },
      new Date('2026-12-18T07:20:00.000Z'),
      new Date('2026-12-18T07:20:00.000Z').getTime(),
      0,
      80,
    );
    expect(completed.status).toBe('completed');
    expect(completed.completedAt).toBe('2026-12-18T07:20:00.000Z');
    expect(completed.durationSeconds).toBe(1200);
    expect(summary.durationSeconds).toBe(1200);
    expect(summary.setsCompleted).toBe(2);
    expect(summary.totalVolumeKg).toBe(400);
    expect(summary.exercisesCompleted).toBe(1);
    expect(summary.caloriesBurnedEstimated).toBe(estimateCaloriesBurned(1200, 80));
    expect(summary.personalRecords.length).toBeGreaterThan(0);
  });
});

describe('rest timer and elapsed time', () => {
  it('uses absolute timestamps so backgrounding does not drift', () => {
    const now = 1_700_000_000_000;
    const timer = startRestTimer(60, now);
    expect(timer.endsAt).toBe(now + 60_000);
    expect(getRestRemainingSeconds(timer, now)).toBe(60);
    expect(getRestRemainingSeconds(timer, now + 25_500)).toBe(35);
    // Simulate the app being backgrounded for 5 minutes.
    expect(getRestRemainingSeconds(timer, now + 300_000)).toBe(0);
    expect(isRestComplete(timer, now + 59_999)).toBe(false);
    expect(isRestComplete(timer, now + 60_000)).toBe(true);
    expect(isRestComplete(null, now)).toBe(true);
  });

  it('handles zero or negative rest durations safely', () => {
    const timer = startRestTimer(-5, 1000);
    expect(timer.durationSeconds).toBe(0);
    expect(getRestRemainingSeconds(timer, 1000)).toBe(0);
  });

  it('computes elapsed workout time across pauses and backgrounding', () => {
    const start = 1_700_000_000_000;
    // 10 minutes in, paused for 2 minutes, then backgrounded for 20 minutes.
    expect(getElapsedWorkoutSeconds(start, start + 10 * 60_000, null, 0)).toBe(600);
    expect(getElapsedWorkoutSeconds(start, start + 30 * 60_000, null, 2 * 60_000)).toBe(1680);
    expect(getElapsedWorkoutSeconds(start, start + 15 * 60_000, start + 10 * 60_000, 0)).toBe(600);
    expect(getElapsedWorkoutSeconds(start, start + 60_000, null, 120_000)).toBe(0);
  });
});

describe('records, filters and streaks', () => {
  it('estimates one-rep max with Epley and caps high reps', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(100, 5)).toBe(116.7);
    expect(estimateOneRepMax(0, 5)).toBe(0);
    expect(estimateOneRepMax(100, 30)).toBe(estimateOneRepMax(100, 12));
  });

  it('detects new personal records only from completed sets', () => {
    const session = createWorkoutSession(strength, 'u1', '2026-12-18', 'UTC');
    const squatSets = session.sets.filter((set) => set.exerciseId === 'ex_goblet_squat');
    const sets = completeSet(
      completeSet(session.sets, squatSets[0]!.id, { reps: 10, weightKg: 22 }),
      squatSets[1]!.id,
      { reps: 8, weightKg: 18 },
    );
    const records = detectPersonalRecords([], sets, new Date('2026-12-18T08:00:00.000Z'), 'u1');
    const maxWeight = records.find((record) => record.exerciseId === 'ex_goblet_squat' && record.recordType === 'max_weight');
    expect(maxWeight?.value).toBe(22);
    const noBetter = detectPersonalRecords(records, sets, new Date('2026-12-19T08:00:00.000Z'), 'u1');
    expect(noBetter.some((record) => record.exerciseId === 'ex_goblet_squat' && record.recordType === 'max_weight')).toBe(false);
  });

  it('filters workouts by duration, equipment, level, location and query', () => {
    const all = Object.values(WORKOUT_BY_ID);
    expect(filterWorkouts(all, { duration: 'under20' }).every((workout) => workout.estimatedMinutes < 20)).toBe(true);
    expect(filterWorkouts(all, { level: 'beginner', location: 'home' }).every((workout) => workout.level === 'beginner' && workout.location === 'home')).toBe(true);
    expect(filterWorkouts(all, { equipment: 'kettlebell' }).length).toBe(0);
    expect(filterWorkouts(all, { query: 'ramadan' }).every((workout) => `${workout.title} ${workout.tags.join(' ')}`.toLowerCase().includes('ramadan'))).toBe(true);
  });

  it('calculates workout streaks from consecutive local dates', () => {
    const today = '2026-12-18';
    const dates = [addDays(today, -2), addDays(today, -1), today];
    expect(calculateWorkoutStreak(dates, today)).toBe(3);
    // Today not yet active but yesterday and the day before are: streak continues from yesterday.
    expect(calculateWorkoutStreak([addDays(today, -2), addDays(today, -1)], today)).toBe(2);
    expect(calculateWorkoutStreak([addDays(today, -3), addDays(today, -1)], today)).toBe(1);
    expect(calculateWorkoutStreak([], today)).toBe(0);
  });

  it('counts completed workouts in the current week', () => {
    const today = '2026-12-18';
    const sessions = [
      { ...createWorkoutSession(foundation, 'u1', today, 'UTC'), status: 'completed' as const },
      { ...createWorkoutSession(foundation, 'u1', addDays(today, -10), 'UTC'), status: 'completed' as const },
      { ...createWorkoutSession(foundation, 'u1', today, 'UTC'), status: 'in_progress' as const },
    ];
    expect(countWorkoutsInWeek(sessions, today, 0)).toBe(1);
  });

  it('creates sets for an exercise using previous performance when supplied', () => {
    const sets = createWorkoutSetsForExercise('session1', foundation.exercises[0]!, { weightKg: 12, reps: 9 });
    expect(sets).toHaveLength(foundation.exercises[0]!.sets);
    expect(sets.every((set) => set.weightKg === 12 && set.reps === 9 && !set.completed)).toBe(true);
    expect(toISODate(new Date())).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
