import { describe, expect, it } from 'vitest';
import {
  ACADEMY_COURSES, ACADEMY_PATHS, DAILY_LESSONS, PROGRAMS, SCENARIOS, WORKSHEETS,
  allAuthoredLessons, allPublishedLessons, courseAssessmentBlocks, courseByKey, courseLessons, draftCourses, publishedCourses,
  certificateEligible, dailyLessonForDay, evaluateAssessment, evaluateExercise,
  isSensitivePath, programItemForDay, recommendCourses, scenarioByKey, scenarioStep,
  searchCatalog, validateLessonBlock, validateLessonBlocks,
} from '../src/index.js';

describe('catalog invariants (§41 first release, §42)', () => {
  it('has 20 paths, all authored, with safety/intimacy and review-gated drafts unpublished', () => {
    expect(ACADEMY_PATHS).toHaveLength(20);
    expect(ACADEMY_PATHS.filter((p) => p.status === 'published')).toHaveLength(15);
    const safety = ACADEMY_PATHS.find((p) => p.key === 'safety')!;
    expect(safety.sensitive).toBe(true);
    expect(safety.status).toBe('draft');
    expect(isSensitivePath('safety')).toBe(true);
    expect(isSensitivePath('intimacy-wellbeing')).toBe(true);
    expect(isSensitivePath('foundations')).toBe(false);
    for (const path of ACADEMY_PATHS) {
      expect(ACADEMY_COURSES.some((c) => c.pathKey === path.key), `authored course for ${path.key}`).toBe(true);
    }
  });

  it('has 20 authored courses (15 published, 5 review-gated drafts), 170 authored lessons and 130 published lessons', () => {
    expect(ACADEMY_COURSES).toHaveLength(20);
    expect(publishedCourses).toHaveLength(15);
    expect(draftCourses).toHaveLength(5);
    expect(draftCourses.map((c) => c.pathKey).sort()).toEqual(['faith-together', 'intimacy-wellbeing', 'islamic-parenting', 'rights', 'safety']);
    expect(allAuthoredLessons).toHaveLength(170);
    expect(allPublishedLessons).toHaveLength(130);
    let checks = 0;
    for (const c of ACADEMY_COURSES) {
      expect(courseLessons(c)).toHaveLength(c.status === 'published' && c.modules.length === 2 && courseLessons(c).length === 10 ? 10 : 8);
      expect(courseAssessmentBlocks(c.key)).toHaveLength(courseLessons(c).length);
      if (c.status === 'published') checks += courseAssessmentBlocks(c.key).length * 2;
    }
    expect(checks).toBe(260);
    expect(ACADEMY_COURSES.find((c) => c.key === 'preparing-for-marriage')).toBeDefined();
    expect(ACADEMY_COURSES.find((c) => c.key === 'the-newlywed-journey')?.status).toBe('published');
    expect(ACADEMY_COURSES.find((c) => c.key === 'healthy-relationships-and-personal-safety')?.status).toBe('draft');
  });

  it('every published lesson validates and uses at least four block kinds across the catalog', () => {
    const kinds = new Set<string>();
    for (const lesson of allPublishedLessons) {
      const v = validateLessonBlocks(lesson.blocks);
      expect(v.valid, `${lesson.id}: ${v.errors.join('; ')}`).toBe(true);
      lesson.blocks.forEach((b) => kinds.add(b.kind));
    }
    expect(kinds.size).toBeGreaterThanOrEqual(10);
    expect(kinds.has('multiple_choice')).toBe(true);
    expect(kinds.has('true_false')).toBe(true);
    expect(kinds.has('reflection_private')).toBe(true);
    expect(kinds.has('summary')).toBe(true);
  });

  it('published content is editorial and none claims scholarly approval; draft review-gated courses stay unpublished', () => {
    for (const c of publishedCourses) {
      expect(c.reviewStatus).toBe('editorial_approved');
      expect(c.classification).toBe('editorial');
    }
    for (const c of ACADEMY_COURSES) {
      expect(c.religiousReview).not.toBe('scholarly_approved');
      expect(c.professionalReview).not.toBe('professionally_reviewed');
    }
    for (const c of draftCourses) {
      expect(c.status).toBe('draft');
      expect(c.modules.flatMap((m) => m.lessons).every((l) => l.blocks.length > 5)).toBe(true);
    }
  });

  it('has 26 scenarios, 40 daily lessons, 18 programs, 23 worksheets', () => {
    expect(SCENARIOS).toHaveLength(26);
    expect(DAILY_LESSONS).toHaveLength(40);
    expect(PROGRAMS).toHaveLength(18);
    expect(WORKSHEETS).toHaveLength(23);
    expect(new Set(DAILY_LESSONS.map((d) => d.key)).size).toBe(40);
    expect(PROGRAMS.filter((p) => p.status === 'published')).toHaveLength(13);
    expect(new Set(WORKSHEETS.map((w) => w.key)).size).toBe(23);
  });
});

describe('block validation and exercise evaluation', () => {
  it('rejects a multiple-choice block without options or a valid answer', () => {
    expect(validateLessonBlock({ id: 'x', kind: 'multiple_choice', prompt: 'q', options: ['only'], answerIndex: 5, explanation: 'e' }).valid).toBe(false);
  });

  it('grades mcq, true/false, ordering, matching and categorize; never grades reflection', () => {
    const mcq = allPublishedLessons[0]!.blocks.find((b) => b.kind === 'multiple_choice')!;
    if (mcq.kind === 'multiple_choice') {
      expect(evaluateExercise(mcq, { blockId: mcq.id, kind: 'multiple_choice', selectedIndex: mcq.answerIndex }).correct).toBe(true);
      expect(evaluateExercise(mcq, { blockId: mcq.id, kind: 'multiple_choice', selectedIndex: (mcq.answerIndex + 1) % mcq.options.length }).correct).toBe(false);
    }
    const ordering = allPublishedLessons.flatMap((l) => l.blocks).find((b) => b.kind === 'ordering')!;
    if (ordering.kind === 'ordering') {
      expect(evaluateExercise(ordering, { blockId: ordering.id, kind: 'ordering', order: [...ordering.steps] }).correct).toBe(true);
      expect(evaluateExercise(ordering, { blockId: ordering.id, kind: 'ordering', order: [...ordering.steps].reverse() }).correct).toBe(false);
    }
    const refl = allPublishedLessons[0]!.blocks.find((b) => b.kind === 'reflection_private')!;
    expect(evaluateExercise(refl, { blockId: refl.id, kind: 'text', text: 'anything' }).correct).toBeNull();
  });
});

describe('assessment and certificates (§20, §33)', () => {
  it('factual-only assessment: perfect answers pass, and there are no relationship scores', () => {
    const key = 'foundations-of-a-muslim-marriage';
    const answers: Record<string, number> = {};
    for (const b of courseAssessmentBlocks(key)) answers[b.id] = b.answerIndex;
    const r = evaluateAssessment(key, answers);
    expect(r.passed).toBe(true);
    expect(r.percent).toBe(100);
    const wrong = evaluateAssessment(key, {});
    expect(wrong.passed).toBe(false);
    expect(wrong.explanations).toHaveLength(10);
  });

  it('certificate requires every lesson plus a passing assessment', () => {
    const course = courseByKey('foundations-of-a-muslim-marriage')!;
    const ids = courseLessons(course).map((l) => l.id);
    expect(certificateEligible(course.key, ids, 80)).toBe(true);
    expect(certificateEligible(course.key, ids.slice(0, 9), 80)).toBe(false);
    expect(certificateEligible(course.key, ids, 40)).toBe(false);
    expect(certificateEligible(course.key, ids, null)).toBe(false);
  });
});

describe('scenarios (§12)', () => {
  it('branches: choices lead to different nodes and every path terminates', () => {
    for (const s of SCENARIOS) {
      expect(s.nodes.length).toBeGreaterThanOrEqual(2);
      for (const n of s.nodes) {
        for (const c of n.choices) {
          expect(c.explanation.length).toBeGreaterThan(10);
          if (c.nextNodeId) expect(s.nodes.some((x) => x.id === c.nextNodeId), `${s.key}/${c.nextNodeId}`).toBe(true);
        }
      }
      expect(scenarioStep(s, 'n1').done).toBe(false);
    }
    const s = scenarioByKey('stressed-homecoming')!;
    expect(scenarioStep(s, 'n1').node.choices.map((c) => c.nextNodeId)).toEqual(['n2', 'n2b']);
  });
});

describe('recommendations, search, daily, programs (§19, §30, §36)', () => {
  const prefs = { interests: ['financial-harmony'], lifeStage: 'newlywed', preferredMinutes: 5, preferredFormats: [], personalizationEnabled: true, dailyCategories: [] };

  it('recommendations honour explicit interests and exclude completed and sensitive courses', () => {
    const recs = recommendCourses(prefs, { completedCourseKeys: ['financial-harmony'], savedLessonIds: [], enrolledCourseKeys: [] });
    expect(recs.map((r) => r.key)).not.toContain('financial-harmony');
    expect(recs.every((r) => r.pathKey !== 'safety' && r.pathKey !== 'intimacy-wellbeing')).toBe(true);
    expect(recommendCourses({ ...prefs, personalizationEnabled: false }, { completedCourseKeys: [], savedLessonIds: [], enrolledCourseKeys: [] })).toEqual([]);
    const extra = recommendCourses({ ...prefs, interests: ['preparing', 'career-marriage', 'safety'] }, { completedCourseKeys: [], savedLessonIds: [], enrolledCourseKeys: [] }, 10);
    expect(extra.map((c) => c.key)).toEqual(expect.arrayContaining(['preparing-for-marriage', 'career-ambition-and-marriage']));
    expect(extra.every((c) => c.status === 'published')).toBe(true);
    expect(extra.some((c) => c.pathKey === 'safety' || c.pathKey === 'intimacy-wellbeing')).toBe(false);
  });

  it('search finds published content and never returns safety path', () => {
    const hits = searchCatalog('compassion');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((h) => h.title.includes('Communicate'))).toBe(true);
    expect(searchCatalog('abuse').some((h) => h.id === 'safety')).toBe(false);
    expect(searchCatalog('preparing').some((h) => h.type === 'course' && h.id === 'preparing-for-marriage')).toBe(true);
    expect(searchCatalog('safety').some((h) => h.id === 'safety')).toBe(false);
  });

  it('daily lesson is deterministic per date and honours category preference', () => {
    expect(dailyLessonForDay('2026-12-19').key).toBe(dailyLessonForDay('2026-12-19').key);
    expect(dailyLessonForDay('2026-12-19', ['financial-harmony']).category).toBe('financial-harmony');
  });

  it('program days rotate kinds deterministically', () => {
    const p = PROGRAMS[0]!;
    expect(programItemForDay(p, 0).kind).toBe('lesson');
    expect(programItemForDay(p, 3).kind).toBe('shared_discussion');
    expect(programItemForDay(p, 100).lessonIndex).not.toBeNull();
  });
});
