import {
  AI_DISCLAIMER,
  COACH_PERSONALITIES,
  RAMADAN_MEAL_PLAN,
  SHOPPING_LIST_PREVIEW,
  type AiCard,
  type CoachPersonalityId,
  type DashboardSummary,
} from '@sunnahfit/shared';

export interface LocalCoachInput {
  message: string;
  personalityId: CoachPersonalityId;
  dashboard: DashboardSummary;
  displayName: string;
  workoutsCompletedThisWeek: number;
  weeklyHydrationAverageMl: number;
  weeklyNutritionConsistencyPercent: number;
}

export interface LocalCoachReply {
  content: string;
  card?: AiCard;
}

/**
 * Phase 2 local demonstration provider. Deterministic, offline, clearly marked
 * as a demo, and never presented as real AI or medical advice.
 */
export function generateLocalCoachReply(input: LocalCoachInput): LocalCoachReply {
  const message = input.message.toLowerCase();
  const { dashboard } = input;

  if (/(suhoor|sehri|pre[- ]?dawn)/.test(message)) {
    return {
      content:
        'A balanced Suhoor pairs slow-release carbohydrates, protein and fluids so you feel steadier through the day. Here is a simple demonstration idea:',
      card: {
        kind: 'meal_recommendation',
        title: 'Suhoor idea: oats, dates & yogurt',
        summary: 'Slow-release energy with protein and fluids. Sample suggestion only.',
        items: [
          { name: 'Oats & dates', portion: '1 bowl (280 g)', calories: 340, proteinG: 10 },
          { name: 'Greek yogurt', portion: '1 cup (200 g)', calories: 130, proteinG: 12 },
          { name: 'Water', portion: '1–2 glasses', calories: 0, proteinG: 0 },
        ],
        totalCalories: 470,
        actionLabel: 'Log as Suhoor',
        actionHref: '/ramadan/suhoor',
      },
    };
  }

  if (/(20[- ]?minute|home workout|workout|train|exercise)/.test(message) && !/(adjust|schedule|reschedule)/.test(message)) {
    return {
      content:
        'Here is a 20-minute home session that needs no equipment. Move at a controlled pace and rest as needed. This is a demonstration plan, not a personalised programme.',
      card: {
        kind: 'workout_recommendation',
        title: '20-minute home workout',
        summary: 'Full body · Beginner friendly · No equipment',
        durationMinutes: 20,
        level: 'Beginner',
        exercises: [
          { name: 'Bodyweight squat', prescription: '3 × 12' },
          { name: 'Incline push-up', prescription: '3 × 10' },
          { name: 'Glute bridge', prescription: '3 × 12' },
          { name: 'Reverse lunge', prescription: '2 × 8 / leg' },
          { name: 'Dead bug', prescription: '2 × 10 / side' },
          { name: 'Plank', prescription: '3 × 20 sec' },
        ],
        actionLabel: 'Open exercise library',
        actionHref: '/fitness/exercises',
      },
    };
  }

  if (/(review my nutrition|nutrition today|calories|macros)/.test(message)) {
    const remaining = Math.max(0, dashboard.targets.dailyCalorieTarget - dashboard.nutrition.calories);
    return {
      content: `Here is today’s demonstration nutrition snapshot. You have ${remaining} kcal remaining in the example target. Focus on steady meals and hydration rather than chasing perfection.`,
      card: {
        kind: 'nutrition_summary',
        title: 'Today’s nutrition snapshot',
        caloriesConsumed: dashboard.nutrition.calories,
        calorieTarget: dashboard.targets.dailyCalorieTarget,
        proteinG: dashboard.nutrition.proteinG,
        proteinTargetG: dashboard.targets.proteinTargetG,
        carbsG: dashboard.nutrition.carbsG,
        carbsTargetG: dashboard.targets.carbTargetG,
        fatG: dashboard.nutrition.fatG,
        fatTargetG: dashboard.targets.fatTargetG,
        note: 'Based on local diary entries and demonstration targets. Not a medical assessment.',
      },
    };
  }

  if (/(adjust|schedule|move my|reschedule)/.test(message)) {
    return {
      content:
        'Here is a preview of a gentler training week. Nothing changes until you confirm, and you can keep your current schedule.',
      card: {
        kind: 'confirmation_request',
        title: 'Adjust workout schedule?',
        message:
          'Move Thursday’s session to Saturday morning and keep three sessions this week: Monday, Wednesday and Saturday.',
        confirmLabel: 'Apply preview',
        dismissLabel: 'Keep current',
        action: 'apply_schedule_preview',
      },
    };
  }

  if (/(shopping|grocery|groceries)/.test(message)) {
    return {
      content: 'Here is a starter grocery list based on the demonstration meal plan. Adjust quantities for your household.',
      card: {
        kind: 'shopping_list',
        title: 'Starter grocery list',
        sections: SHOPPING_LIST_PREVIEW,
      },
    };
  }

  if (/(plan my meals|meal plan|meals for|weekly meals)/.test(message)) {
    return {
      content:
        'Here is a simple seven-day structure built around familiar halal meals. It is a demonstration framework, not a personalised nutrition prescription.',
      card: {
        kind: 'suggested_schedule',
        title: 'Seven-day meal rhythm',
        days: RAMADAN_MEAL_PLAN.map((day) => ({
          day: `Day ${day.day}`,
          focus: `Suhoor: ${day.suhoor.slice(0, 2).join(', ')} · Iftar: ${day.iftar.slice(0, 2).join(', ')}`,
          durationMinutes: 0,
        })),
      },
    };
  }

  if (/(weekly progress|week|progress|how am i doing)/.test(message)) {
    const weightChange = dashboard.weightTrendKg ?? 0;
    return {
      content:
        'Here is your weekly demonstration summary from local records. Consistency is built one manageable choice at a time.',
      card: {
        kind: 'weekly_report',
        title: 'Weekly progress snapshot',
        workoutsCompleted: input.workoutsCompletedThisWeek,
        workoutsTarget: dashboard.targets.weeklyWorkoutTarget,
        hydrationAverageMl: input.weeklyHydrationAverageMl,
        nutritionConsistencyPercent: input.weeklyNutritionConsistencyPercent,
        weightChangeKg: weightChange,
        highlights: [
          `${input.workoutsCompletedThisWeek} of ${dashboard.targets.weeklyWorkoutTarget} workouts completed this week`,
          `${Math.round((dashboard.hydrationMl / Math.max(1, dashboard.hydrationTargetMl)) * 100)}% of today’s hydration target`,
          dashboard.nextPrayer ? `Next sample prayer: ${dashboard.nextPrayer.label} ${dashboard.nextPrayer.time}` : 'Prayer schedule hidden',
        ],
      },
    };
  }

  const personality = COACH_PERSONALITIES.find((coach) => coach.id === input.personalityId);
  return {
    content: `Salam ${input.displayName}. I’m ${personality?.name ?? 'your coach'} in demonstration mode. I can help with Suhoor ideas, a short home workout, a nutrition review, meal planning or your weekly progress. ${AI_DISCLAIMER}`,
  };
}


