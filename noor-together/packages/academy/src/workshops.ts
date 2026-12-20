/** Our Shared Vision Workshop (Phase 10.2): a complete synchronized couples workshop.
 *  Steps are pure data. Individual preparation is private against the server schema; only
 *  responses a spouse explicitly marks shared are ever returned to the other participant.
 *  Educational and reflective — never therapy, counselling, diagnosis or a relationship score. */

export type WorkshopStepKind =
  | 'intro' | 'reflection_private' | 'shared_activity' | 'vision_statement' | 'commitment' | 'summary';

export interface WorkshopStep {
  key: string;
  kind: WorkshopStepKind;
  title: string;
  prompt: string;
  guidance: string;
  minutes: number;
  /** `private` steps can never be shared. `explicit` steps start private and are shared only by choice. */
  share: 'private' | 'explicit';
  maxLength: number;
  optional?: boolean;
}

export interface WorkshopDefinition {
  key: string;
  title: string;
  synopsis: string;
  objectives: string[];
  durationMinutes: number;
  coverKey: string;
  environmentKey: string;
  characterKeys: string[];
  steps: WorkshopStep[];
  sourceIds: string[];
  status: 'published' | 'draft';
  reviewStatus: string;
  /** Optional explicit action to the existing Our Life dream board (never automatic). */
  action?: { label: string; route: string };
}

const W = (step: WorkshopStep): WorkshopStep => step;

export const WORKSHOPS: WorkshopDefinition[] = [
  {
    key: 'our-shared-vision',
    title: 'Our Shared Vision Workshop',
    synopsis: 'A gentle guided workshop for two: prepare privately, share only what you choose, and shape a shared vision for the next chapter of your marriage.',
    objectives: [
      'Name the values each spouse wants the next season of marriage to express',
      'Practise private preparation before shared conversation',
      'Agree one shared vision statement and one small weekly rhythm together',
    ],
    durationMinutes: 35,
    coverKey: 'academy/workshop/our-shared-vision',
    environmentKey: 'cozy-living-room',
    characterKeys: ['adam', 'maryam'],
    steps: [
      W({
        key: 'welcome', kind: 'intro', title: 'A quiet beginning',
        prompt: 'Set aside about half an hour where neither of you is rushing. You can pause at any time.',
        guidance: 'This workshop is education and reflection, not counselling. Either spouse can pause, skip a prompt or leave without pressure. Nothing you write is shared until you choose to share it.',
        minutes: 3, share: 'private', maxLength: 0,
      }),
      W({
        key: 'my-values', kind: 'reflection_private', title: 'Your own values (private)',
        prompt: 'Which three values do you most want the next year of your marriage to express? Write freely in your own words.',
        guidance: 'This step is private. Your spouse cannot see it and it is never used for recommendations or scores. You can choose later what to bring into conversation.',
        minutes: 5, share: 'private', maxLength: 2000,
      }),
      W({
        key: 'one-value-shared', kind: 'shared_activity', title: 'Share one value, gently',
        prompt: 'If you wish, write one value from your private notes that you would like to share with your spouse. Sharing this response is optional and can be switched off again at any time.',
        guidance: 'Only this response is shared — your private notes stay private. If your spouse has not shared yet, that is not a rejection; they may still be preparing.',
        minutes: 5, share: 'explicit', maxLength: 1000, optional: true,
      }),
      W({
        key: 'home-picture', kind: 'reflection_private', title: 'Picture an ordinary week (private)',
        prompt: 'Imagine an ordinary week a year from now. What do mornings, evenings and one shared moment look like when the marriage feels steady?',
        guidance: 'Keep it ordinary and specific: who is there, what rhythm holds, what you hear. This prep is private.',
        minutes: 5, share: 'private', maxLength: 2000,
      }),
      W({
        key: 'shared-picture', kind: 'shared_activity', title: 'A small part of the picture',
        prompt: 'Write one sentence or image from your week that you would like your spouse to know. Share it if you are ready.',
        guidance: 'One sentence is enough. You can leave this blank and return later, or keep it private.',
        minutes: 5, share: 'explicit', maxLength: 1000, optional: true,
      }),
      W({
        key: 'vision-statement', kind: 'vision_statement', title: 'A shared vision statement',
        prompt: 'Propose one sentence that could sit at the top of your shared vision board: “In this next season of our marriage, we want to…”',
        guidance: 'A proposal is a starting point, not a verdict. Both spouses may propose different words. Only your own proposed sentence can be shared — never edit or speak for your spouse.',
        minutes: 6, share: 'explicit', maxLength: 500,
      }),
      W({
        key: 'one-rhythm', kind: 'commitment', title: 'One small shared rhythm',
        prompt: 'Choose one small weekly rhythm you could realistically protect for this vision (for example: a phone-free tea, a ten-minute walk, or reading one short lesson together).',
        guidance: 'Small and doable beats impressive and abandoned. You are not committing your spouse — you are offering one idea.',
        minutes: 4, share: 'explicit', maxLength: 300,
      }),
      W({
        key: 'closing', kind: 'summary', title: 'Closing review',
        prompt: 'Read what has been shared with you, notice one thing you appreciate, and mark your side complete when you are ready. Finish only when you both feel comfortable; there is no deadline.',
        guidance: 'If you want to keep these ideas in Our Life, you can open your shared dream board as a separate, explicit step. Nothing is created there automatically.',
        minutes: 2, share: 'private', maxLength: 0,
      }),
    ],
    sourceIds: ['src-original-editorial', 'src-gottman-general'],
    status: 'published',
    reviewStatus: 'editorial_approved',
    action: { label: 'Open our dream board (explicit step)', route: '/future/dreams' },
  },
  {
    key: 'money-conversation-reset',
    title: 'Money Conversation Reset',
    synopsis: 'A short workshop draft to open a calm money conversation through private preparation and explicit sharing.',
    objectives: ['Prepare privately for a calm money conversation', 'Share one priority without pressure'],
    durationMinutes: 20,
    coverKey: 'academy/workshop/money-conversation-reset',
    environmentKey: 'finance-workspace',
    characterKeys: ['zayd', 'layla-finance'],
    steps: [
      W({ key: 'intro', kind: 'intro', title: 'Before numbers, feelings', prompt: 'A brief check-in before a money conversation.', guidance: 'Draft — in development, never listed to learners.', minutes: 2, share: 'private', maxLength: 0 }),
      W({ key: 'priority', kind: 'reflection_private', title: 'One priority', prompt: 'What do you most hope your shared money makes possible this year?', guidance: 'Private preparation.', minutes: 5, share: 'private', maxLength: 1000 }),
    ],
    sourceIds: ['src-original-editorial'],
    status: 'draft',
    reviewStatus: 'draft',
  },
];

export const workshopByKey = (key: string): WorkshopDefinition | undefined => WORKSHOPS.find((w) => w.key === key);
export const publishedWorkshops = (): WorkshopDefinition[] => WORKSHOPS.filter((w) => w.status === 'published');

export interface WorkshopValidation { valid: boolean; errors: string[]; warnings: string[] }

/** Structure and privacy validation for workshops. Private steps may never be shareable;
 *  published workshops require approved review, assets and sources. */
export function validateWorkshopDefinition(
  def: WorkshopDefinition,
  registries: { characterKeys: string[]; environmentKeys: string[]; sourceIds: string[] },
): WorkshopValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!def || typeof def !== 'object') return { valid: false, errors: ['workshop definition missing'], warnings };
  if (!def.key) errors.push('workshop key required');
  if (!def.title) errors.push('workshop title required');
  if (!def.synopsis) errors.push('workshop synopsis required');
  if (!Array.isArray(def.objectives) || !def.objectives.length) errors.push('workshop needs objectives');
  if (!def.steps?.length) errors.push('workshop needs steps');
  if (!registries.environmentKeys.includes(def.environmentKey)) errors.push(`missing environment asset: ${def.environmentKey}`);
  for (const key of def.characterKeys ?? []) if (!registries.characterKeys.includes(key)) errors.push(`missing character asset: ${key}`);
  if (!def.sourceIds?.length) errors.push('workshop needs registered sources');
  for (const id of def.sourceIds ?? []) if (!registries.sourceIds.includes(id)) errors.push(`missing source: ${id}`);
  const seen = new Set<string>();
  for (const step of def.steps ?? []) {
    if (!step.key) errors.push('step key required');
    if (seen.has(step.key)) errors.push(`duplicate step: ${step.key}`);
    seen.add(step.key);
    if (!step.title || !step.prompt) errors.push(`${step.key}: title and prompt required`);
    if (step.kind === 'reflection_private' && step.share !== 'private') errors.push(`${step.key}: private reflection must stay private`);
    if (step.kind === 'intro' || step.kind === 'summary') {
      if (step.share !== 'private') errors.push(`${step.key}: ${step.kind} cannot be shareable`);
    }
    if (step.minutes < 1 || step.minutes > 60) errors.push(`${step.key}: minutes out of range`);
    if (step.share === 'explicit' && step.maxLength < 1) errors.push(`${step.key}: shareable step needs a response length`);
  }
  if (def.status === 'published') {
    if (!['editorial_approved', 'scholarly_approved', 'professionally_reviewed'].includes(def.reviewStatus)) errors.push('published workshop requires an approved review status');
    if (!def.coverKey) errors.push('published workshop requires cover artwork');
    if (!(def.steps ?? []).some((s) => s.kind === 'reflection_private' && s.share === 'private')) errors.push('workshop needs private preparation');
    if (!(def.steps ?? []).some((s) => s.share === 'explicit')) errors.push('workshop needs optional explicit sharing');
  }
  return { valid: errors.length === 0, errors, warnings };
}
