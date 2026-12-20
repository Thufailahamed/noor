/** Phase 10 NOOR Academy DTOs. Private reflections/journal bodies appear only in
 *  owner-scoped responses; shared surfaces use ids and flags only. */
import type { LessonBlock } from '@noor-together/academy';

export type { LessonBlock };

export interface AcademyPathDto {
  key: string; title: string; summary: string; topics: string[];
  status: string; sensitive: boolean; adultRequired: boolean; courseCount: number;
}
export interface AcademyCourseSummaryDto {
  id: string; title: string; description: string; pathKey: string; pathTitle: string;
  audience: string; difficulty: string; coverKey: string; tier: string;
  lessonCount: number; minutes: number; reviewStatus: string; religiousReview: string;
  enrolled: boolean; completedCount: number; percent: number;
}
export interface AcademyLessonSummaryDto {
  id: string; slug: string; title: string; objective: string; minutes: number;
  completedAt: number | null; saved: boolean; position: number;
}
export interface AcademyCourseDetailDto extends AcademyCourseSummaryDto {
  modules: { id: string; title: string; position: number; lessons: AcademyLessonSummaryDto[] }[];
  action: { label: string; route: string } | null;
}
export interface AcademySourceDto {
  id: string; type: string; title: string; reference: string; detail: string; reviewStatus: string;
}
export interface AcademyLessonDetailDto {
  id: string; slug: string; title: string; objective: string; minutes: number;
  courseId: string; courseTitle: string; pathKey: string; illustrationKey: string;
  blocks: LessonBlock[]; sources: AcademySourceDto[];
  version: number; reviewStatus: string; religiousReview: string; professionalReview: string;
  saved: boolean; completedAt: number | null; position: number; reflection: string | null;
  answers: unknown; timeSpentSeconds: number; audioPositionSeconds: number;
  action: { label: string; route: string } | null;
  notice: string;
}
export interface AcademyDashboardDto {
  greetingName: string;
  continueLearning: (AcademyLessonSummaryDto & { courseId: string; courseTitle: string })[];
  todaysLesson: { key: string; title: string; category: string; insight: string; example: string; activity: string; minutes: number; sourceId: string | null } | null;
  recommendedPath: AcademyPathDto | null;
  recommendedCourses: AcademyCourseSummaryDto[];
  featuredCourse: AcademyCourseSummaryDto | null;
  learnTogether: { available: boolean; pendingSessionId: string | null; activeSessionId: string | null };
  currentProgram: { id: string; programKey: string; title: string; currentDay: number; totalDays: number; status: string } | null;
  savedLessons: AcademyLessonSummaryDto[];
  recentlyCompleted: AcademyLessonSummaryDto[];
  totals: { enrolledCourses: number; completedLessons: number; savedLessons: number; certificates: number; journalEntries: number };
  notice: string;
}
export interface AcademyScenarioDto {
  key: string; title: string; context: string; characters: { name: string; description: string }[];
  illustrationKey: string; reflectionPrompt: string;
  nodes: { id: string; speaker: string; dialogue: string; choices: { id: string; label: string; explanation: string; perspective: string; nextNodeId: string | null }[] }[];
}
export interface AcademyProgramDto {
  key: string; title: string; days: number; courseKey: string; summary: string; shared: boolean; status: string; enrolled: boolean;
  enrollmentId: string | null; enrollmentStatus: string | null;
}
export interface AcademyProgramEnrollmentDto {
  id: string; programKey: string; title: string; status: string;
  currentDay: number; totalDays: number; completedDays: number[]; skippedDays: number[];
  today: { dayIndex: number; kind: string; lessonIndex: number | null; lesson: AcademyLessonSummaryDto | null };
}
export interface AcademyJournalEntryDto {
  id: string; title: string; body: string | null; lessonId: string | null;
  visibility: string; mine: boolean; createdAt: number; updatedAt: number;
}
export interface AcademySharedSessionDto {
  id: string; coupleId: string; courseId: string | null; lessonId: string; lessonTitle: string;
  status: string; currentBlock: number; revision: number; blockCount: number;
  invitedBy: string; isMine: boolean; participants: { userId: string; joined: boolean }[];
  sharedTakeaway: string | null; expiresAt: number; createdAt: number; updatedAt: number;
  expired: boolean;
}
export interface AcademyWorksheetDto {
  key: string; title: string; summary: string;
  fields: { key: string; label: string; type: string; hint: string }[];
  response: { answers: Record<string, unknown>; visibility: string; updatedAt: number } | null;
}
export interface AcademyCertificateDto {
  id: string; courseId: string; courseTitle: string; participantName: string;
  identifier: string; designKey: string; issuedAt: number;
  notice: string;
}
export interface AcademyPreferencesDto {
  interests: string[]; lifeStage: string | null; preferredMinutes: number | null;
  preferredFormats: string[]; personalizationEnabled: boolean; dailyCategories: string[];
  preferredSchedule: 'any' | 'morning' | 'evening' | 'weekend';
  preferredMode: 'individual' | 'shared' | 'either';
  adultConfirmed: boolean;
}

// ---- Phase 10.1 immersive learning ---------------------------------------------------------------------------------
import type {
  AcademyCharacter, AcademyEnvironment, CharacterExpression, FamilyDecision, LifeSimWeek, SkillDefinition, StoryDefinition, StoryNode, StorySession,
} from '@noor-together/academy';
export type {
  AcademyCharacter, AcademyEnvironment, CharacterExpression, FamilyDecision, LifeSimWeek, SkillDefinition, StoryDefinition, StoryNode, StorySession,
};

export interface AcademyStorySummaryDto {
  key: string; kind: 'story' | 'simulation'; category: string | null;
  title: string; synopsis: string; durationMinutes: number;
  environmentKey: string; coverKey: string; status: string;
  characterKeys: string[]; chapters: { id: string; title: string }[];
}
export interface AcademyStoryDetailDto extends AcademyStorySummaryDto {
  objectives: string[]; nodes: StoryNode[]; startNodeId: string;
  sourceIds: string[]; skillKeys: string[]; characters: AcademyCharacter[];
  progress: StorySession | null;
  notice: string;
}
export interface AcademySkillDto extends SkillDefinition { attempted: boolean }
export interface AcademyLifeSimResultDto {
  weeks: LifeSimWeek[];
  assumptions: { currencyLabel: string; monthlyIncomeMinor: number; monthlyEssentialsMinor: number };
  notice: string;
}
export interface AcademyFinanceResultDto {
  kind: string;
  result: Record<string, unknown>;
  notice: string;
}

// ---- Phase 10.2: couples workshops ---------------------------------------------------------------------------
import type { WorkshopStep } from '@noor-together/academy';
export interface AcademyWorkshopSummaryDto {
  key: string; title: string; synopsis: string; objectives: string[];
  durationMinutes: number; coverKey: string; environmentKey: string; characterKeys: string[];
  status: string; openRunId: string | null; completed: boolean;
}
export interface AcademyWorkshopDetailDto {
  key: string; title: string; synopsis: string; objectives: string[]; durationMinutes: number;
  coverKey: string; environmentKey: string; characterKeys: string[]; steps: WorkshopStep[];
  sourceIds: string[]; action: { label: string; route: string } | null;
  status: string; reviewStatus: string;
}
export interface AcademyWorkshopRunDto {
  id: string; workshopKey: string; title: string; status: 'invited' | 'active' | 'paused' | 'completed' | 'cancelled';
  currentStep: number; stepCount: number; revision: number; isHost: boolean; myRole: 'host' | 'guest';
  myCompleted: boolean; partnerCompleted: boolean; myJoined: boolean; partnerJoined: boolean;
  participants: { role: 'host' | 'guest'; joined: boolean; completed: boolean; mine: boolean }[];
  steps: WorkshopStep[]; action: { label: string; route: string } | null;
  ownResponses: { stepKey: string; body: string; visibility: 'private' | 'shared'; updatedAt: number }[];
  partnerShared: { stepKey: string; body: string; updatedAt: number }[];
  notice: string; updatedAt: number;
}
