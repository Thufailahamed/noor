/** Deterministic Academy engines (§20, §30, §31, §33, §36, §49, §54).
 *  Recommendations use ONLY explicit interests, life stage, completion and
 *  preferences. Private journals, moods, worship, intimacy and safety activity
 *  are never inputs. Safety/adult paths are excluded from recommendations. */
import { ACADEMY_COURSES, ACADEMY_PATHS, allPublishedLessons, courseByKey, courseLessons, publishedCourses, type AcademyCourse } from './catalog';
import type { LessonBlock, MultipleChoiceBlock } from './blocks';
import { isGradableBlock } from './blocks';
export { ACADEMY_PALETTE } from './design';

export const SAFETY_PATH_KEY = 'safety';
export const ADULT_PATH_KEY = 'intimacy-wellbeing';
export const SENSITIVE_PATH_KEYS = [SAFETY_PATH_KEY, ADULT_PATH_KEY] as const;

export function isSensitivePath(pathKey: string): boolean {
  return (SENSITIVE_PATH_KEYS as readonly string[]).includes(pathKey);
}
export function pathOfCourse(course: AcademyCourse) {
  return ACADEMY_PATHS.find((p) => p.key === course.pathKey);
}
/** Sensitive content must never appear in shared surfaces (spec §29). */
export function isShareableCourse(course: AcademyCourse): boolean {
  return !isSensitivePath(course.pathKey);
}

export interface LearnerPreferences {
  interests: string[]; lifeStage: string | null; preferredMinutes: number | null;
  preferredFormats: string[]; personalizationEnabled: boolean; dailyCategories: string[];
}

export interface RecommendationContext {
  completedCourseKeys: string[]; savedLessonIds: string[]; enrolledCourseKeys: string[];
}

export function recommendCourses(prefs: LearnerPreferences, ctx: RecommendationContext, limit = 5): AcademyCourse[] {
  if (!prefs.personalizationEnabled) return [];
  const completed = new Set(ctx.completedCourseKeys);
  const enrolled = new Set(ctx.enrolledCourseKeys);
  const scored = publishedCourses
    .filter((c) => !isSensitivePath(c.pathKey) && !completed.has(c.key))
    .map((c) => {
      let score = 0;
      if (enrolled.has(c.key)) score += 50;
      if (prefs.interests.includes(c.pathKey)) score += 30;
      if (prefs.interests.some((i) => c.title.toLowerCase().includes(i.toLowerCase()))) score += 12;
      if (prefs.lifeStage === 'preparing' && c.pathKey === 'foundations') score += 15;
      if (prefs.lifeStage === 'newlywed' && (c.pathKey === 'foundations' || c.pathKey === 'peaceful-home')) score += 15;
      if (prefs.lifeStage === 'parents' && c.pathKey === 'peaceful-home') score += 10;
      if (prefs.lifeStage === 'long_distance' && c.pathKey === 'communication') score += 10;
      const mins = courseLessons(c).reduce((a, l) => a + l.minutes, 0);
      if (prefs.preferredMinutes && mins / 10 <= prefs.preferredMinutes + 2) score += 4;
      // Stable deterministic tiebreak by catalog order (index preserved by sort stability of equal scores).
      return { c, score };
    })
    .filter((x) => x.score > 0);
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.c);
}

export function courseProgress(courseKey: string, completedLessonIds: string[]): { completed: number; total: number; percent: number } {
  const course = courseByKey(courseKey);
  if (!course) return { completed: 0, total: 0, percent: 0 };
  const lessons = courseLessons(course);
  const done = lessons.filter((l) => completedLessonIds.includes(l.id)).length;
  return { completed: done, total: lessons.length, percent: lessons.length ? Math.round((done / lessons.length) * 100) : 0 };
}

/** Course assessment = the lesson multiple-choice knowledge checks (factual only).
 *  Retries are unlimited; there is no relationship score anywhere in this engine. */
export function courseAssessmentBlocks(courseKey: string): MultipleChoiceBlock[] {
  const course = courseByKey(courseKey);
  if (!course) return [];
  const out: MultipleChoiceBlock[] = [];
  for (const lesson of courseLessons(course)) {
    for (const b of lesson.blocks) if (b.kind === 'multiple_choice') out.push(b);
  }
  return out;
}

export interface AssessmentResult { correct: number; total: number; passed: boolean; percent: number; explanations: { blockId: string; correct: boolean; explanation: string }[] }
export function evaluateAssessment(courseKey: string, answers: Record<string, number>, passPercent = 70): AssessmentResult {
  const blocks = courseAssessmentBlocks(courseKey);
  const explanations = blocks.map((b) => ({ blockId: b.id, correct: answers[b.id] === b.answerIndex, explanation: b.explanation }));
  const correct = explanations.filter((e) => e.correct).length;
  const percent = blocks.length ? Math.round((correct / blocks.length) * 100) : 0;
  return { correct, total: blocks.length, passed: percent >= passPercent, percent, explanations };
}

export function certificateEligible(courseKey: string, completedLessonIds: string[], assessmentPercent: number | null, passPercent = 70): boolean {
  const p = courseProgress(courseKey, completedLessonIds);
  return p.total > 0 && p.completed === p.total && assessmentPercent !== null && assessmentPercent >= passPercent;
}

/** Lightweight deterministic search over published titles/topics/objectives.
 *  Private journal content is never indexed here (spec §36). */
export function searchCatalog(query: string, limit = 20): { type: 'course' | 'lesson' | 'path'; id: string; title: string; snippet: string }[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: { type: 'course' | 'lesson' | 'path'; id: string; title: string; snippet: string; score: number }[] = [];
  for (const p of ACADEMY_PATHS) {
    if (isSensitivePath(p.key) || p.status !== 'published') continue;
    const hay = `${p.title} ${p.summary} ${p.topics.join(' ')}`.toLowerCase();
    const score = p.title.toLowerCase().includes(q) ? 3 : hay.includes(q) ? 1 : 0;
    if (score) hits.push({ type: 'path', id: p.key, title: p.title, snippet: p.summary, score });
  }
  for (const c of publishedCourses) {
    const hay = `${c.title} ${c.description} ${c.audience}`.toLowerCase();
    const score = c.title.toLowerCase().includes(q) ? 3 : hay.includes(q) ? 1 : 0;
    if (score) hits.push({ type: 'course', id: c.key, title: c.title, snippet: c.description, score });
  }
  for (const l of allPublishedLessons) {
    const hay = `${l.title} ${l.objective}`.toLowerCase();
    const score = l.title.toLowerCase().includes(q) ? 3 : hay.includes(q) ? 1 : 0;
    if (score) hits.push({ type: 'lesson', id: l.id, title: l.title, snippet: l.objective, score });
  }
  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, limit).map(({ score: _s, ...rest }) => rest);
}

/** Entitlement mapping (§49): foundational courses are free; safety content is
 *  always free and never paywalled. Premium tier is prepared, not enforced here. */
export function courseEntitlement(course: AcademyCourse): { tier: string; entitlement: string | null; alwaysFree: boolean } {
  if (course.pathKey === SAFETY_PATH_KEY) return { tier: 'free', entitlement: null, alwaysFree: true };
  return { tier: course.tier, entitlement: course.tier === 'premium_future' ? 'learning.programs' : null, alwaysFree: course.tier === 'free' };
}

export function gradableBlocksOf(lessonBlocks: LessonBlock[]): LessonBlock[] {
  return lessonBlocks.filter(isGradableBlock);
}




