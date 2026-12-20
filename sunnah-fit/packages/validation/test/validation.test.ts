import { describe, expect, it } from 'vitest';
import {
  createMealSchema,
  customFoodSchema,
  fastingLogSchema,
  onboardingProgressSchema,
  preferencesPatchSchema,
  registerSchema,
  weightCreateSchema,
  workoutSessionCreateSchema,
} from '../src';

describe('validation schemas', () => {
  it('validates registration input and normalises email', () => {
    const parsed = registerSchema.parse({
      email: '  THUFAIL@Example.COM ',
      password: 'strong-password',
      displayName: 'Thufail',
    });
    expect(parsed.email).toBe('thufail@example.com');
    expect(registerSchema.safeParse({ email: 'not-an-email', password: 'short', displayName: '' }).success).toBe(false);
    expect(registerSchema.safeParse({ email: 'a@b.co', password: '1234567', displayName: 'A' }).success).toBe(false);
  });

  it('validates meal creation with item nutrition and rejects empty items', () => {
    const valid = createMealSchema.safeParse({
      localDate: '2026-12-18',
      mealType: 'lunch',
      items: [
        {
          name: 'Chicken biryani',
          servingLabel: '1 plate',
          quantity: 1,
          grams: 350,
          nutrition: { calories: 600, proteinG: 38, carbsG: 73, fatG: 20 },
        },
      ],
    });
    expect(valid.success).toBe(true);
    const empty = createMealSchema.safeParse({ localDate: '2026-12-18', mealType: 'lunch', items: [] });
    expect(empty.success).toBe(false);
    const badDate = createMealSchema.safeParse({
      localDate: '2026-02-30',
      mealType: 'lunch',
      items: [{ name: 'x', servingLabel: '1', quantity: 1, grams: 100, nutrition: { calories: 1, proteinG: 0, carbsG: 0, fatG: 0 } }],
    });
    expect(badDate.success).toBe(false);
    const badType = createMealSchema.safeParse({ localDate: '2026-12-18', mealType: 'brunch', items: [] });
    expect(badType.success).toBe(false);
  });

  it('allows partial nested preferences patches', () => {
    const parsed = preferencesPatchSchema.parse({
      theme: 'dark',
      notificationPrefs: { weeklyReport: false },
      privacyPrefs: { aiProcessing: true },
    });
    expect(parsed.theme).toBe('dark');
    expect(parsed.notificationPrefs?.weeklyReport).toBe(false);
    expect(preferencesPatchSchema.safeParse({}).success).toBe(false);
    expect(preferencesPatchSchema.safeParse({ theme: 'neon' }).success).toBe(false);
  });

  it('validates onboarding progress and nested onboarding data', () => {
    const parsed = onboardingProgressSchema.parse({
      currentStep: 25,
      completed: true,
      data: {
        name: 'Thufail',
        age: 29,
        gender: 'male',
        goal: 'lose_fat',
        equipment: ['none', 'mat'],
        fastingPreferences: ['ramadan'],
        units: 'metric',
      },
    });
    expect(parsed.completed).toBe(true);
    expect(onboardingProgressSchema.safeParse({ currentStep: 26, completed: false, data: {} }).success).toBe(false);
    expect(onboardingProgressSchema.safeParse({ currentStep: 5, completed: false, data: { equipment: ['spaceship'] } }).success).toBe(false);
  });

  it('validates weight, fasting and workout session inputs', () => {
    expect(weightCreateSchema.safeParse({ weightKg: 78.4, localDate: '2026-12-18' }).success).toBe(true);
    expect(weightCreateSchema.safeParse({ weightKg: 5, localDate: '2026-12-18' }).success).toBe(false);
    expect(fastingLogSchema.safeParse({ localDate: '2026-12-18', fastingType: 'monday_thursday', status: 'not_fasted' }).success).toBe(true);
    expect(fastingLogSchema.safeParse({ localDate: '2026-12-18', fastingType: 'ramadan', status: 'cheated' }).success).toBe(false);
    expect(workoutSessionCreateSchema.safeParse({ workoutId: 'workout_full_body_foundation', localDate: '2026-12-18' }).success).toBe(true);
  });

  it('validates custom foods and rejects negative macros', () => {
    const ok = customFoodSchema.safeParse({
      name: 'Homemade soup',
      servingLabel: '1 bowl',
      servingGrams: 300,
      perServing: { calories: 210, proteinG: 12, carbsG: 32, fatG: 4 },
    });
    expect(ok.success).toBe(true);
    const bad = customFoodSchema.safeParse({
      name: 'Bad',
      servingLabel: '1',
      servingGrams: 100,
      perServing: { calories: -10, proteinG: 0, carbsG: 0, fatG: 0 },
    });
    expect(bad.success).toBe(false);
  });
});


