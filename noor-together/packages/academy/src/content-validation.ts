/** Phase 10.2 catalog/content validation pipeline: deterministic, dependency-free checks used
 *  by CI, tests and Academy Studio. Separate errors (block publication) from warnings. */
import type { LessonBlock, BlockValidation } from './blocks';
import { validateLessonBlocks } from './blocks';
import {
  ACADEMY_COURSES, ACADEMY_PATHS, ACADEMY_SOURCES, allAuthoredLessons, allPublishedLessons, draftCourses, publishedCourses, type AcademyLesson,
} from './catalog';
import { DAILY_LESSONS } from './programs';
import { PROGRAMS } from './programs';
import { WORKSHEETS } from './programs';
import { SCENARIOS } from './scenarios';
import { SKILLS } from './skills';
import { SIMULATIONS, STORIES } from './stories';
import { WORKSHOPS, validateWorkshopDefinition } from './workshops';
import { validateStoryGraph, storyBranchReport } from './immersive';
import { CHARACTERS, ENVIRONMENTS } from './immersive';

export interface ContentValidationReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
  counts: Record<string, number>;
}

/** The published conflict course intentionally carries one protective safety-awareness lesson;
 *  keep it explicit so audit reports do not claim the entire curriculum is insensitive. */
export const COURSE_CONTAINING_SENSITIVE_SAFETY_LESSON =
  ACADEMY_COURSES.find((c) => c.modules.some((m) => m.lessons.some((l) => l.slug === 'unhealthy-patterns')))!;

export function validateLessonContent(
  lesson: AcademyLesson,
  opts: { sourceIds: string[] },
): BlockValidation & { warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!lesson?.id || !lesson.slug) errors.push('lesson id and slug required');
  if (!lesson?.title?.trim()) errors.push('lesson title required');
  if (!lesson?.objective?.trim()) errors.push('lesson objective required');
  if (!(typeof lesson?.minutes === 'number' && lesson.minutes >= 1 && lesson.minutes <= 60)) errors.push('lesson minutes out of range');
  if (!lesson?.illustrationKey?.trim()) errors.push('lesson illustration key required');
  const sourceSet = new Set(opts.sourceIds);
  for (const sid of lesson?.sourceIds ?? []) if (!sourceSet.has(sid)) errors.push(`unknown source ${sid}`);
  const blocks = (lesson?.blocks ?? []) as LessonBlock[];
  const blocksResult = validateLessonBlocks(blocks);
  errors.push(...blocksResult.errors);
  for (const b of blocks) {
    if (b.kind === 'illustrated_reading' && b.altText.trim().length < 12) errors.push(`${b.id}: alt text is too short to describe the illustration`);
    if (b.kind === 'source_card') {
      if (!sourceSet.has(b.sourceId)) errors.push(`${b.id}: source_card references unknown source ${b.sourceId}`);
      if (!lesson.sourceIds.includes(b.sourceId)) errors.push(`${b.id}: source_card ${b.sourceId} is not listed in lesson.sourceIds`);
    }
    if (b.kind === 'audio' && !b.transcript?.trim()) errors.push(`${b.id}: audio transcript required`);
    if (b.kind === 'video' && (!b.transcript?.trim() || !b.captionsSrc)) errors.push(`${b.id}: video needs transcript and captions`);
  }
  if (!blocks.some((b) => b.kind === 'multiple_choice' || b.kind === 'true_false')) warnings.push('lesson has no factual knowledge check');
  if (!blocks.some((b) => b.kind === 'reflection_private' || b.kind === 'reflection_shared')) warnings.push('lesson has no reflection block');
  if (!blocks.some((b) => b.kind === 'practical_activity')) warnings.push('lesson has no practical activity');
  return { valid: errors.length === 0, errors, warnings };
}

export function validateAcademyCatalog(): ContentValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const sourceIds = ACADEMY_SOURCES.map((s) => s.id);
  const sourceSet = new Set(sourceIds);
  const pathKeys = new Set(ACADEMY_PATHS.map((p) => p.key));
  const characterKeys = CHARACTERS.map((c) => c.key);
  const environmentKeys = ENVIRONMENTS.map((e) => e.key);
  const skillKeys = SKILLS.map((s) => s.key);

  if (pathKeys.size !== ACADEMY_PATHS.length) errors.push('duplicate path keys');
  if (sourceSet.size !== ACADEMY_SOURCES.length) errors.push('duplicate source ids');
  for (const s of ACADEMY_SOURCES) {
    if (!s.reference?.trim() || !s.detail?.trim()) errors.push(`source ${s.id}: reference and detail required`);
    if (s.reviewStatus === 'scholarly_approved' && !s.lastVerified) errors.push(`source ${s.id}: scholarly approval requires lastVerified`);
  }
  for (const path of ACADEMY_PATHS) {
    const coursesForPath = ACADEMY_COURSES.filter((c) => c.pathKey === path.key);
    if (!coursesForPath.length) errors.push(`path ${path.key}: no authored course yet`);
    if (path.status === 'published' && !coursesForPath.some((c) => c.status === 'published')) errors.push(`published path ${path.key}: no published course`);
  }
  for (const c of ACADEMY_COURSES) {
    if (!pathKeys.has(c.pathKey)) errors.push(`course ${c.key}: unknown path ${c.pathKey}`);
    if (!c.coverKey) errors.push(`course ${c.key}: cover artwork required`);
    if (c.status === 'published' && !['editorial_approved', 'scholarly_approved', 'professionally_reviewed'].includes(c.reviewStatus)) errors.push(`published course ${c.key}: review not approved`);
    if (c.classification === 'religious' && c.status === 'published' && c.religiousReview !== 'scholarly_approved') errors.push(`published religious course ${c.key}: requires scholarly approval`);
    if (c.classification === 'professional' && c.status === 'published' && c.professionalReview !== 'professionally_reviewed') errors.push(`published professional course ${c.key}: requires professional review`);
    if (!c.modules.length) errors.push(`course ${c.key}: modules required`);
    for (const m of c.modules) {
      if (!m.title) errors.push(`module ${m.key}: title required`);
      for (const l of m.lessons) {
        const v = validateLessonContent(l, { sourceIds });
        for (const e of v.errors) errors.push(`${c.key}/${l.slug}: ${e}`);
        for (const w of v.warnings) warnings.push(`${c.key}/${l.slug}: ${w}`);
      }
    }
  }
  for (const sc of SCENARIOS) {
    if (!sc.nodes.length) errors.push(`scenario ${sc.key}: no nodes`);
    for (const n of sc.nodes) {
      for (const c of n.choices) {
        if (!c.explanation?.trim() || !c.perspective?.trim()) errors.push(`scenario ${sc.key}/${n.id}/${c.id}: explanation and perspective required`);
        if (c.nextNodeId && !sc.nodes.some((x) => x.id === c.nextNodeId)) errors.push(`scenario ${sc.key}/${n.id}/${c.id}: missing next node ${c.nextNodeId}`);
      }
    }
  }
  for (const d of DAILY_LESSONS) {
    if (!sourceSet.has(d.sourceId)) errors.push(`daily ${d.key}: unknown source ${d.sourceId}`);
    if (!d.insight?.trim() || !d.activity?.trim()) errors.push(`daily ${d.key}: insight and activity required`);
  }
  for (const p of PROGRAMS) {
    if (!ACADEMY_COURSES.some((c) => c.key === p.courseKey)) errors.push(`program ${p.key}: unknown course ${p.courseKey}`);
    if (![7, 14, 21, 30, 60, 90].includes(p.days)) errors.push(`program ${p.key}: invalid duration`);
  }
  for (const w of WORKSHEETS) {
    if (!w.fields.length) errors.push(`worksheet ${w.key}: no fields`);
    if (new Set(w.fields.map((f) => f.key)).size !== w.fields.length) errors.push(`worksheet ${w.key}: duplicate field keys`);
  }
  for (const s of SKILLS) {
    if (!s.explanation?.trim() || !s.prompt?.trim() || !s.activity?.trim()) errors.push(`skill ${s.key}: explanation, prompt and activity required`);
    if (!s.sourceIds.every((id) => sourceSet.has(id))) errors.push(`skill ${s.key}: unknown source`);
    if (['reframe_sentence', 'listen_identify', 'choose_question', 'find_boundary', 'solution_builder'].includes(s.exerciseKind)) {
      if (!s.options?.length || s.options.length < 2) errors.push(`skill ${s.key}: needs at least two options`);
      if (!s.options?.some((o) => o.kind === 'constructive' || o.kind === 'fact')) errors.push(`skill ${s.key}: needs a constructive option`);
    }
    if (s.exerciseKind === 'recognize_assumptions' && !s.options?.some((o) => o.kind === 'assumption')) errors.push(`skill ${s.key}: needs an assumption option`);
    if (s.exerciseKind === 'arrange_conversation' && (s.steps?.length ?? 0) < 2) errors.push(`skill ${s.key}: needs ordered steps`);
    if (s.exerciseKind === 'appreciation_builder' && !s.fields?.length) errors.push(`skill ${s.key}: needs builder fields`);
  }
  const registries = { characterKeys, environmentKeys, sourceIds, skillKeys };
  for (const def of [...STORIES, ...SIMULATIONS]) {
    const v = validateStoryGraph(def, registries);
    errors.push(...v.errors.map((e) => `${def.key}: ${e}`));
    warnings.push(...v.warnings.map((w) => `${def.key}: ${w}`));
    if (def.status === 'published') {
      const report = storyBranchReport(def, registries);
      if (!report.valid) errors.push(...report.errors.filter((e) => !v.errors.includes(e)).map((e) => `${def.key} branch: ${e}`));
      if (report.reachableChoices !== report.totalChoices) warnings.push(`${def.key}: ${report.totalChoices - report.reachableChoices} condition-gated choice(s) not reachable on static traversal`);
    }
  }
  for (const w of WORKSHOPS) {
    const v = validateWorkshopDefinition(w, registries);
    errors.push(...v.errors.map((e) => `workshop ${w.key}: ${e}`));
    warnings.push(...v.warnings.map((x) => `workshop ${w.key}: ${x}`));
  }
  return {
    valid: errors.length === 0, errors, warnings,
    counts: {
      paths: ACADEMY_PATHS.length, courses: ACADEMY_COURSES.length, publishedCourses: publishedCourses.length, draftCourses: draftCourses.length,
      authoredLessons: allAuthoredLessons.length, lessons: allPublishedLessons.length, draftLessons: allAuthoredLessons.length - allPublishedLessons.length,
      sources: ACADEMY_SOURCES.length, scenarios: SCENARIOS.length, dailyLessons: DAILY_LESSONS.length,
      programs: PROGRAMS.length, worksheets: WORKSHEETS.length, skills: SKILLS.length,
      stories: STORIES.length, publishedStories: STORIES.filter((s) => s.status === 'published').length,
      simulations: SIMULATIONS.length, workshops: WORKSHOPS.length,
      characters: CHARACTERS.length, couples: 6, environments: ENVIRONMENTS.length,
    },
  };
}
