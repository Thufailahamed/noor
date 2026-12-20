/** Builder for the Phase 10.3 authored curriculum expansion (all 20 learning paths).
 *  Lessons remain pure typed data in the same structure as the first-release builder:
 *  illustrated reading, cards, knowledge check intro, MCQ, true/false, skill block,
 *  private reflection, practical activity, source cards and summary. */
import type { LessonBlock } from './blocks';
import type { AcademyCourse, AcademyLesson, ContentTier, ReviewStatus } from './catalog';

export type CompactLesson = {
  slug: string; title: string; objective: string;
  /** Three compact teaching points written as "Heading — explanation sentence." */
  points: [string, string, string];
  practice: string;
  mcq: { prompt: string; options: [string, string, string]; answer: 0 | 1 | 2; explanation: string };
  tf: { statement: string; answer: boolean; explanation: string };
};

export type ExtraCourseSpec = {
  key: string; title: string; description: string; pathKey: string; audience: string;
  coverKey: string; tier?: ContentTier; status: 'published' | 'draft';
  classification: AcademyCourse['classification'];
  modules: [string, string];
  sourceIds: string[];
  religiousReview?: ReviewStatus; professionalReview?: ReviewStatus;
  lessons: CompactLesson[];
};

const splitHeading = (point: string): [string, string] => {
  const [heading, ...rest] = point.split('—');
  return [heading!.trim(), rest.join('—').trim() || point];
};

function skillBlock(lesson: CompactLesson, index: number): LessonBlock {
  const id = `${lesson.slug}-skill`;
  const kind = (['ordering', 'matching', 'categorize', 'flashcards'] as const)[index % 4]!;
  const headings = lesson.points.map((p) => splitHeading(p)[0]);
  if (kind === 'ordering') {
    return { id, kind, prompt: 'Put these three steps in a helpful order.', steps: headings, explanation: 'Start with understanding, practise it in a small moment, then review how it went together.' };
  }
  if (kind === 'matching') {
    return { id, kind, prompt: 'Match each idea to what it asks of you.', pairs: headings.map((h, i) => ({ left: h, right: ['Notice and name it', 'Choose one small practice', 'Review together gently'][i]! })), explanation: 'Each idea pairs with a concrete way to notice, practise and review it.' };
  }
  if (kind === 'categorize') {
    return { id, kind, prompt: 'Sort each habit: understanding or daily practice?', categories: ['Understanding', 'Practice'], items: [{ label: lesson.objective, category: 'Understanding' }, { label: lesson.practice, category: 'Practice' }], explanation: 'Understanding guides the practice; one small action keeps it real.' };
  }
  return { id, kind, cards: lesson.points.map((p) => { const [h, b] = splitHeading(p); return { front: h, back: b }; }) };
}

function buildLesson(courseKey: string, sourceIds: string[], o: CompactLesson, index: number): AcademyLesson {
  const blocks: LessonBlock[] = [
    { id: `${o.slug}-read`, kind: 'illustrated_reading', title: o.title, body: o.points.join(' '), illustrationKey: `academy/${courseKey}/${o.slug}`, altText: `Illustrated lesson scene for “${o.title}”, showing a Muslim couple learning and talking together at home.` },
    { id: `${o.slug}-cards`, kind: 'educational_cards', title: 'Three things to carry with you', cards: o.points.map((p) => { const [heading, body] = splitHeading(p); return { heading, body }; }) },
    { id: `${o.slug}-check`, kind: 'knowledge_check_intro', title: 'Quick knowledge check', body: 'Two short questions on the lesson ideas. Retries are free, and nothing here scores your marriage or faith.' },
    { id: `${o.slug}-mcq`, kind: 'multiple_choice', prompt: o.mcq.prompt, options: o.mcq.options, answerIndex: o.mcq.answer, explanation: o.mcq.explanation },
    { id: `${o.slug}-tf`, kind: 'true_false', statement: o.tf.statement, answer: o.tf.answer, explanation: o.tf.explanation },
    skillBlock(o, index),
    { id: `${o.slug}-reflect`, kind: 'reflection_private', prompt: 'Private reflection: where could this week’s small practice fit naturally in your day? What would make it easier?', placeholder: 'Only you can see this. It is never shared automatically.' },
    { id: `${o.slug}-activity`, kind: 'practical_activity', title: 'Try it this week', body: o.practice, actionKey: null, minutes: 5 },
    ...sourceIds.map((sourceId, i) => ({ id: `${o.slug}-src-${i}`, kind: 'source_card' as const, sourceId, note: 'See the source registry for review status. Religious references are paraphrases pending qualified review, never rulings.' })),
    { id: `${o.slug}-summary`, kind: 'summary', title: 'Remember', points: o.points.map((p) => splitHeading(p)[0]) },
  ];
  return {
    id: `lesson-${courseKey}-${o.slug}`, slug: o.slug, title: o.title, objective: o.objective,
    minutes: 4 + (index % 3), illustrationKey: `academy/${courseKey}/${o.slug}`, sourceIds, blocks,
  };
}

export function buildExtraCourses(specs: ExtraCourseSpec[]): AcademyCourse[] {
  return specs.map((spec) => {
    const lessons = spec.lessons.map((lesson, i) => buildLesson(spec.key, spec.sourceIds, lesson, i));
    const half = Math.ceil(lessons.length / 2);
    const published = spec.status === 'published';
    return {
      key: spec.key, title: spec.title, description: spec.description, pathKey: spec.pathKey,
      audience: spec.audience, difficulty: 'introductory', coverKey: spec.coverKey,
      tier: spec.tier ?? 'free', classification: spec.classification, status: spec.status,
      reviewStatus: published ? 'editorial_approved' : 'draft',
      religiousReview: spec.religiousReview ?? 'verification_pending',
      professionalReview: spec.professionalReview ?? 'verification_pending',
      modules: [
        { key: `${spec.key}-m1`, title: spec.modules[0], lessons: lessons.slice(0, half) },
        { key: `${spec.key}-m2`, title: spec.modules[1], lessons: lessons.slice(half) },
      ],
    };
  });
}
