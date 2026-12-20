/** Typed lesson-block schema for the NOOR Academy Learning Engine (Phase 10, §10).
 *  Every interactive format is data, never executable code, so lessons can be
 *  authored in Academy Studio, reviewed, and published without an app update. */

export type LessonBlockKind =
  | 'illustrated_reading' | 'educational_cards' | 'audio' | 'video' | 'interactive_diagram'
  | 'multiple_choice' | 'true_false' | 'scenario_question' | 'categorize' | 'ordering'
  | 'matching' | 'reflection_private' | 'reflection_shared' | 'guided_conversation'
  | 'practical_activity' | 'timeline' | 'flashcards' | 'source_card' | 'summary' | 'knowledge_check_intro';

export interface BlockBase { id: string; kind: LessonBlockKind }
export interface IllustratedReadingBlock extends BlockBase { kind: 'illustrated_reading'; title: string; body: string; illustrationKey: string; altText: string }
export interface EducationalCardsBlock extends BlockBase { kind: 'educational_cards'; title: string; cards: { heading: string; body: string }[] }
export interface AudioBlock extends BlockBase { kind: 'audio'; title: string; src: string | null; durationSeconds: number; transcript: string; syntheticNarration: boolean }
export interface VideoBlock extends BlockBase { kind: 'video'; title: string; src: string | null; durationSeconds: number; captionsSrc: string | null; transcript: string }
export interface DiagramBlock extends BlockBase { kind: 'interactive_diagram'; title: string; body: string; points: { label: string; detail: string }[] }
export interface MultipleChoiceBlock extends BlockBase { kind: 'multiple_choice'; prompt: string; options: string[]; answerIndex: number; explanation: string }
export interface TrueFalseBlock extends BlockBase { kind: 'true_false'; statement: string; answer: boolean; explanation: string }
export interface ScenarioQuestionBlock extends BlockBase { kind: 'scenario_question'; scenarioKey: string; prompt: string; explanation: string }
export interface CategorizeBlock extends BlockBase { kind: 'categorize'; prompt: string; categories: string[]; items: { label: string; category: string }[]; explanation: string }
export interface OrderingBlock extends BlockBase { kind: 'ordering'; prompt: string; steps: string[]; explanation: string }
export interface MatchingBlock extends BlockBase { kind: 'matching'; prompt: string; pairs: { left: string; right: string }[]; explanation: string }
export interface ReflectionBlock extends BlockBase { kind: 'reflection_private' | 'reflection_shared'; prompt: string; placeholder: string }
export interface GuidedConversationBlock extends BlockBase { kind: 'guided_conversation'; title: string; prompts: string[]; revealMode: 'none' | 'optional_mutual' }
export interface PracticalActivityBlock extends BlockBase { kind: 'practical_activity'; title: string; body: string; actionKey: string | null; minutes: number }
export interface TimelineBlock extends BlockBase { kind: 'timeline'; title: string; events: { label: string; detail: string }[] }
export interface FlashcardsBlock extends BlockBase { kind: 'flashcards'; cards: { front: string; back: string }[] }
export interface SourceCardBlock extends BlockBase { kind: 'source_card'; sourceId: string; note: string }
export interface SummaryBlock extends BlockBase { kind: 'summary'; title: string; points: string[] }
export interface KnowledgeCheckIntroBlock extends BlockBase { kind: 'knowledge_check_intro'; title: string; body: string }

export type LessonBlock =
  | IllustratedReadingBlock | EducationalCardsBlock | AudioBlock | VideoBlock | DiagramBlock
  | MultipleChoiceBlock | TrueFalseBlock | ScenarioQuestionBlock | CategorizeBlock | OrderingBlock
  | MatchingBlock | ReflectionBlock | GuidedConversationBlock | PracticalActivityBlock
  | TimelineBlock | FlashcardsBlock | SourceCardBlock | SummaryBlock | KnowledgeCheckIntroBlock;

export const LESSON_BLOCK_KINDS: LessonBlockKind[] = [
  'illustrated_reading', 'educational_cards', 'audio', 'video', 'interactive_diagram',
  'multiple_choice', 'true_false', 'scenario_question', 'categorize', 'ordering',
  'matching', 'reflection_private', 'reflection_shared', 'guided_conversation',
  'practical_activity', 'timeline', 'flashcards', 'source_card', 'summary', 'knowledge_check_intro',
];

export interface BlockValidation { valid: boolean; errors: string[] }

const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 1;

export function validateLessonBlock(block: LessonBlock): BlockValidation {
  const errors: string[] = [];
  if (!block || typeof block !== 'object') return { valid: false, errors: ['block is missing'] };
  if (!nonEmpty((block as BlockBase).id)) errors.push('block id is required');
  if (!LESSON_BLOCK_KINDS.includes(block.kind)) errors.push(`unknown block kind: ${String((block as BlockBase).kind)}`);
  switch (block.kind) {
    case 'illustrated_reading':
      if (!nonEmpty(block.title)) errors.push('reading title required');
      if (!nonEmpty(block.body)) errors.push('reading body required');
      if (!nonEmpty(block.illustrationKey)) errors.push('illustration key required');
      if (!nonEmpty(block.altText)) errors.push('alt text required for accessibility');
      break;
    case 'educational_cards':
      if (!block.cards?.length) errors.push('at least one card required');
      for (const c of block.cards ?? []) if (!nonEmpty(c.heading) || !nonEmpty(c.body)) errors.push('every card needs heading and body');
      break;
    case 'audio':
      if (!nonEmpty(block.transcript)) errors.push('audio transcript required');
      if (block.src === null && block.durationSeconds > 0) errors.push('audio with duration needs a source or must be transcript-only');
      break;
    case 'video':
      if (!nonEmpty(block.transcript)) errors.push('video transcript required');
      break;
    case 'interactive_diagram':
      if (!block.points?.length) errors.push('diagram needs at least one point');
      break;
    case 'multiple_choice':
      if (!block.options || block.options.length < 2) errors.push('multiple choice needs at least two options');
      if (!Number.isInteger(block.answerIndex) || block.answerIndex < 0 || block.answerIndex >= (block.options?.length ?? 0)) errors.push('answerIndex out of range');
      if (!nonEmpty(block.explanation)) errors.push('explanation required');
      break;
    case 'true_false':
      if (!nonEmpty(block.statement) || !nonEmpty(block.explanation)) errors.push('statement and explanation required');
      break;
    case 'scenario_question':
      if (!nonEmpty(block.scenarioKey) || !nonEmpty(block.prompt)) errors.push('scenario key and prompt required');
      break;
    case 'categorize': {
      if (!block.categories?.length || !block.items?.length) errors.push('categorize needs categories and items');
      const cats = new Set(block.categories ?? []);
      for (const item of block.items ?? []) if (!cats.has(item.category)) errors.push(`item "${item.label}" has unknown category`);
      break;
    }
    case 'ordering':
      if (!block.steps || block.steps.length < 2) errors.push('ordering needs at least two steps');
      break;
    case 'matching':
      if (!block.pairs?.length) errors.push('matching needs at least one pair');
      break;
    case 'reflection_private':
    case 'reflection_shared':
      if (!nonEmpty(block.prompt)) errors.push('reflection prompt required');
      break;
    case 'guided_conversation':
      if (!block.prompts?.length) errors.push('guided conversation needs prompts');
      break;
    case 'practical_activity':
      if (!nonEmpty(block.title) || !nonEmpty(block.body)) errors.push('activity title and body required');
      break;
    case 'timeline':
      if (!block.events?.length) errors.push('timeline needs events');
      break;
    case 'flashcards':
      if (!block.cards?.length) errors.push('flashcards need cards');
      break;
    case 'source_card':
      if (!nonEmpty(block.sourceId)) errors.push('source id required');
      break;
    case 'summary':
      if (!block.points?.length) errors.push('summary needs points');
      break;
    case 'knowledge_check_intro':
      if (!nonEmpty(block.title)) errors.push('knowledge check title required');
      break;
  }
  return { valid: errors.length === 0, errors };
}

export function validateLessonBlocks(blocks: LessonBlock[]): BlockValidation {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const b of blocks) {
    errors.push(...validateLessonBlock(b).errors.map((e) => `${b?.id ?? '?'}: ${e}`));
    if (b?.id) { if (seen.has(b.id)) errors.push(`duplicate block id ${b.id}`); seen.add(b.id); }
  }
  if (!blocks.some((b) => b.kind === 'illustrated_reading' || b.kind === 'educational_cards')) errors.push('lesson needs reading or cards content');
  if (!blocks.some((b) => b.kind === 'summary')) errors.push('lesson needs a summary block');
  return { valid: errors.length === 0, errors };
}

/** A block answer as submitted by a client. Reflections carry free text and are never graded. */
export type BlockAnswer =
  | { blockId: string; kind: 'multiple_choice'; selectedIndex: number }
  | { blockId: string; kind: 'true_false'; value: boolean }
  | { blockId: string; kind: 'ordering'; order: string[] }
  | { blockId: string; kind: 'matching'; mapping: Record<string, string> }
  | { blockId: string; kind: 'categorize'; assignment: Record<string, string> }
  | { blockId: string; kind: 'text'; text: string };

export interface ExerciseResult { blockId: string; correct: boolean | null; explanation: string }

export function evaluateExercise(block: LessonBlock, answer: BlockAnswer | undefined): ExerciseResult {
  const explanation = 'explanation' in block ? block.explanation : '';
  if (!answer) return { blockId: block.id, correct: null, explanation };
  switch (block.kind) {
    case 'multiple_choice':
      return answer.kind === 'multiple_choice'
        ? { blockId: block.id, correct: answer.selectedIndex === block.answerIndex, explanation }
        : { blockId: block.id, correct: false, explanation };
    case 'true_false':
      return answer.kind === 'true_false'
        ? { blockId: block.id, correct: answer.value === block.answer, explanation }
        : { blockId: block.id, correct: false, explanation };
    case 'ordering':
      return answer.kind === 'ordering'
        ? { blockId: block.id, correct: JSON.stringify(answer.order) === JSON.stringify(block.steps), explanation }
        : { blockId: block.id, correct: false, explanation };
    case 'matching': {
      if (answer.kind !== 'matching') return { blockId: block.id, correct: false, explanation };
      const ok = block.pairs.every((p) => answer.mapping[p.left] === p.right);
      return { blockId: block.id, correct: ok, explanation };
    }
    case 'categorize': {
      if (answer.kind !== 'categorize') return { blockId: block.id, correct: false, explanation };
      const ok = block.items.every((i) => answer.assignment[i.label] === i.category);
      return { blockId: block.id, correct: ok, explanation };
    }
    default:
      // Reflections, reading, media and activities are participation, never graded.
      return { blockId: block.id, correct: null, explanation };
  }
}

export function isGradableBlock(block: LessonBlock): boolean {
  return ['multiple_choice', 'true_false', 'ordering', 'matching', 'categorize'].includes(block.kind);
}
