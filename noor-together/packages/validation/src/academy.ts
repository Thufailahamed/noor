/** Phase 10 NOOR Academy request validation. Private content (reflections, journal
 *  bodies, assessment answers) is validated for size only and is never logged. */
import { z } from 'zod';

export const academyId = z.string().trim().min(1).max(120);
export const academyBlockAnswerSchema = z.object({
  blockId: z.string().trim().min(1).max(120),
  kind: z.enum(['multiple_choice', 'true_false', 'ordering', 'matching', 'categorize', 'text']),
  selectedIndex: z.number().int().min(0).max(20).optional(),
  value: z.boolean().optional(),
  order: z.array(z.string().max(500)).max(30).optional(),
  mapping: z.record(z.string(), z.string().max(500)).optional(),
  assignment: z.record(z.string(), z.string().max(200)).optional(),
  text: z.string().max(4000).optional(),
});

export const academyLessonProgressSchema = z.object({
  completed: z.boolean().optional(),
  saved: z.boolean().optional(),
  position: z.number().int().min(0).max(200).optional(),
  reflection: z.string().max(4000).nullable().optional(),
  answers: z.array(academyBlockAnswerSchema).max(40).optional(),
  timeSpentSeconds: z.number().int().min(0).max(86400).optional(),
  audioPositionSeconds: z.number().int().min(0).max(86400).optional(),
});

export const academyCheckSchema = z.object({ answers: z.array(academyBlockAnswerSchema).min(1).max(40) });
export const academyAssessmentSchema = z.object({ answers: z.record(z.string(), z.number().int().min(0).max(20)) });
export const academyEnrollSchema = z.object({}).default({});

export const academyScenarioRespondSchema = z.object({
  nodeId: z.string().trim().min(1).max(40),
  choiceId: z.string().trim().min(1).max(40),
});

export const academyPreferencesSchema = z.object({
  interests: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  lifeStage: z.enum(['preparing', 'newlywed', 'established', 'parents', 'expecting', 'long_distance']).nullable().optional(),
  preferredMinutes: z.number().int().min(1).max(120).nullable().optional(),
  preferredFormats: z.array(z.string().trim().max(40)).max(20).optional(),
  personalizationEnabled: z.boolean().optional(),
  dailyCategories: z.array(z.string().trim().max(60)).max(20).optional(),
  preferredSchedule: z.enum(['any', 'morning', 'evening', 'weekend']).optional(),
  preferredMode: z.enum(['individual', 'shared', 'either']).optional(),
  resetPersonalization: z.boolean().optional(),
  adultConfirmed: z.boolean().optional(),
});

export const academyJournalSchema = z.object({
  title: z.string().trim().max(160).optional(),
  body: z.string().trim().min(1).max(8000),
  lessonId: academyId.nullable().optional(),
});
export const academyJournalUpdateSchema = z.object({
  title: z.string().trim().max(160).optional(),
  body: z.string().trim().min(1).max(8000).optional(),
  visibility: z.enum(['private', 'shared']).optional(),
});

export const academySharedSessionCreateSchema = z.object({
  lessonId: academyId,
  scheduledAt: z.number().int().min(0).optional(),
});
export const academySharedSessionActionSchema = z.object({
  action: z.enum(['accept', 'decline', 'start', 'advance', 'pause', 'resume', 'complete', 'cancel', 'leave']),
  baseRevision: z.number().int().min(0).optional(),
  currentBlock: z.number().int().min(0).max(200).optional(),
  sharedTakeaway: z.string().trim().max(2000).nullable().optional(),
});

export const academyProgramEnrollSchema = z.object({}).default({});
export const academyProgramActionSchema = z.object({
  action: z.enum(['complete_day', 'skip_day', 'pause', 'resume', 'abandon']),
});

export const academyWorksheetResponseSchema = z.object({
  answers: z.record(z.string().max(80), z.union([z.string().max(4000), z.number(), z.boolean()])),
  visibility: z.enum(['private', 'shared']).optional(),
});

export const academyCertificateSchema = z.object({
  participantName: z.string().trim().min(1).max(120).optional(),
  designKey: z.string().trim().max(80).optional(),
});

export const academyDownloadSchema = z.object({
  contentType: z.enum(['course', 'lesson', 'article', 'audio', 'video', 'worksheet']),
  contentId: academyId,
  version: z.number().int().min(1).optional(),
});

export const academyAdminLessonSchema = z.object({
  courseId: academyId,
  slug: z.string().trim().min(1).max(80).regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(1).max(160),
  objective: z.string().trim().max(500).optional(),
  minutes: z.number().int().min(1).max(60).optional(),
  illustrationKey: z.string().trim().max(160).optional(),
  blocks: z.array(z.record(z.string(), z.unknown())).min(1).max(60),
  sourceIds: z.array(z.string().trim().max(80)).max(10).optional(),
  classification: z.enum(['editorial', 'religious', 'professional']).optional(),
});
export const academyAdminReviewSchema = z.object({
  reviewType: z.enum(['editorial', 'religious', 'professional']),
  status: z.enum(['approved', 'changes_requested', 'rejected']),
  note: z.string().trim().max(1000).optional(),
});
// ---- Phase 10.1 immersive -------------------------------------------------------------------------------------
export const academyStoryProgressSchema = z.object({
  nodeId: z.string().trim().min(1).max(80),
  variables: z.record(z.string(), z.union([z.string().max(200), z.number(), z.boolean()])),
  history: z.array(z.string().max(80)).max(300),
  completedChapters: z.array(z.string().max(80)).max(40),
  takenChoices: z.array(z.string().max(80)).max(300),
  finished: z.boolean(),
});
export const academySkillAttemptSchema = z.object({
  kind: z.enum(['single', 'ordering', 'multi', 'builder']),
  optionId: z.string().trim().max(80).optional(),
  optionIds: z.array(z.string().trim().max(80)).max(20).optional(),
  order: z.array(z.string().trim().max(300)).max(30).optional(),
  fields: z.record(z.string().max(80), z.string().max(4000)).optional(),
});
export const academyLifeSimSchema = z.object({ choiceIndexes: z.array(z.number().int().min(0).max(2)).min(1).max(8) });
export const academyFinanceSchema = z.object({
  kind: z.enum(['budget', 'emergency', 'debt', 'purchase', 'housing']),
  incomeMinor: z.number().int().min(0).max(1_000_000_000_000).optional(),
  allocations: z.record(z.string().max(40), z.number().int().min(0).max(1_000_000_000_000)).optional(),
  monthlyEssentialsMinor: z.number().int().min(0).max(1_000_000_000_000).optional(),
  currentMinor: z.number().int().min(0).max(1_000_000_000_000).optional(),
  monthlyMinor: z.number().int().min(0).max(1_000_000_000_000).optional(),
  priceMinor: z.number().int().min(0).max(1_000_000_000_000).optional(),
  housingMinor: z.number().int().min(0).max(1_000_000_000_000).optional(),
  extraMonthlyMinor: z.number().int().min(0).max(1_000_000_000_000).optional(),
  strategy: z.enum(['avalanche', 'snowball']).optional(),
  debts: z.array(z.object({
    id: z.string().trim().min(1).max(40), balanceMinor: z.number().int().min(0).max(1_000_000_000_000),
    aprPercent: z.number().min(0).max(100), minPaymentMinor: z.number().int().min(0).max(1_000_000_000_000),
  })).max(20).optional(),
});
export const academyFamilyDecisionSchema = z.object({ optionId: z.string().trim().min(1).max(80) });
export const academyStoryValidateSchema = z.object({ definition: z.record(z.string(), z.unknown()) });

export const academyAdminCorrectSchema = z.object({
  reason: z.string().trim().min(1).max(500),
  blocks: z.array(z.record(z.string(), z.unknown())).min(1).max(60).optional(),
  title: z.string().trim().min(1).max(160).optional(),
});

// ---- Phase 10.2 mastery: workshops, onboarding and Studio workflows --------------------------------------------
export const academyWorkshopActionSchema = z.object({
  action: z.enum(['accept', 'decline', 'cancel', 'advance', 'pause', 'resume', 'complete', 'leave']),
  baseRevision: z.number().int().min(1).optional(),
  currentStep: z.number().int().min(0).max(200).optional(),
});
export const academyWorkshopResponseSchema = z.object({
  body: z.string().trim().max(4000).default(''),
  visibility: z.enum(['private', 'shared']).default('private'),
});
export const academyAdminStorySchema = z.object({ definition: z.record(z.string(), z.unknown()) });
export const academyAdminWorkshopValidateSchema = z.object({ definition: z.record(z.string(), z.unknown()) });
