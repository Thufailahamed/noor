import { describe, expect, it } from 'vitest';
import {
  CHARACTERS, COUPLES, ENVIRONMENTS, FAMILY_DECISIONS, LIFE_WEEK_CHOICES, SIMULATIONS, SKILLS, STORIES,
  advanceStory, availableChoices, budgetAllocation, createStorySession, debtPayoffProjection,
  emergencyFundPlan, evaluateFamilyDecision, evaluateSkillExercise, housingAffordability,
  purchaseSavingsPlan, runLifeSimulation, storyByKey, validateStoryGraph,
  type StoryDefinition,
} from '../src/index.js';

const registries = {
  characterKeys: CHARACTERS.map((c) => c.key),
  environmentKeys: ENVIRONMENTS.map((e) => e.key),
  sourceIds: ['src-original-editorial', 'src-gottman-general', 'quran-30-21', 'quran-4-19', 'quran-2-228', 'quran-42-38', 'quran-49-10', 'hadith-tirmidhi-kindness'],
  skillKeys: SKILLS.map((s) => s.key),
};

describe('registries (§7–10)', () => {
  it('has six couples, twelve characters, twenty environments', () => {
    expect(COUPLES).toHaveLength(6);
    expect(CHARACTERS).toHaveLength(12);
    expect(ENVIRONMENTS).toHaveLength(20);
    for (const cpl of COUPLES) {
      const members = CHARACTERS.filter((c) => c.coupleKey === cpl.key);
      expect(members.map((m) => m.name).sort()).toEqual([...cpl.names].sort());
    }
    expect(new Set(ENVIRONMENTS.map((e) => e.key)).size).toBe(20);
  });
});

describe('narrative graph validation (§12)', () => {
  it('every story and simulation definition validates with zero errors', () => {
    expect(STORIES).toHaveLength(20);
    expect(SIMULATIONS).toHaveLength(12);
    for (const def of [...STORIES, ...SIMULATIONS]) {
      const v = validateStoryGraph(def, registries);
      expect(v.errors, `${def.key}: ${v.errors.join('; ')}`).toEqual([]);
    }
  });

  it('four flagship stories are published; the rest are honest drafts', () => {
    const published = STORIES.filter((s) => s.status === 'published');
    expect(published.map((s) => s.key)).toEqual([
      'the-unspoken-expectation', 'a-difficult-day', 'the-unexpected-expense', 'our-first-ramadan',
    ]);
    expect(STORIES.filter((s) => s.status === 'draft')).toHaveLength(16);
    expect(SIMULATIONS.every((s) => s.status === 'published')).toBe(true);
  });

  it('detects missing references, unreachable nodes, no ending, loops without exit, missing assets and unreviewed publish', () => {
    const base = storyByKey('the-unspoken-expectation')!;
    const clone = (mutate: (d: StoryDefinition) => void): StoryDefinition => {
      const d = structuredClone(base) as StoryDefinition;
      mutate(d);
      return d;
    };
    expect(validateStoryGraph(clone((d) => { d.nodes.find((n) => n.id === 'dec1')!.choices![0]!.nextNodeId = 'nowhere'; }), registries).errors.join(' ')).toContain('missing node reference');
    expect(validateStoryGraph(clone((d) => { d.nodes.push({ id: 'orphan', kind: 'narration', chapterId: 'ch1', text: 'x' }); }), registries).errors.join(' ')).toContain('unreachable node');
    expect(validateStoryGraph(clone((d) => { d.nodes = d.nodes.filter((n) => n.kind !== 'story_end'); d.nodes.forEach((n) => { if (n.nextNodeId === 'end') n.nextNodeId = null; }); }), registries).errors.join(' ')).toContain('missing ending');
    expect(validateStoryGraph(clone((d) => { d.nodes.find((n) => n.id === 'd1')!.nextNodeId = 'd1'; }), registries).errors.join(' ')).toContain('infinite loop');
    expect(validateStoryGraph(clone((d) => { d.environmentKey = 'nope'; }), registries).errors.join(' ')).toContain('missing environment');
    expect(validateStoryGraph(clone((d) => { d.reviewStatus = 'draft'; }), registries).errors.join(' ')).toContain('requires an approved review');
  });
});

describe('narrative runtime (§12–13)', () => {
  it('branches by choice, records variables, completes chapters in order and finishes', () => {
    const def = storyByKey('a-difficult-day')!;
    let session = createStorySession(def);
    // Walk linearly to the first decision.
    for (let i = 0; i < 10 && session.nodeId !== 'dec1'; i++) session = advanceStory(def, session).session;
    expect(session.nodeId).toBe('dec1');
    expect(availableChoices(def, session)).toHaveLength(3);
    const step = advanceStory(def, session, 'grant');
    expect(step.session.variables.grantedSpace).toBe(true);
    expect(step.explanation?.decisionKind).toBe('constructive');
    expect(step.explanation?.explanation).toBeTruthy();
    // No score-like fields anywhere on the session.
    expect(JSON.stringify(step.session)).not.toMatch(/score|compatible|health/i);
    // Drive to the end.
    let guard = 0;
    while (!session.finished && guard++ < 40) {
      const s2 = advanceStory(def, step.session).session;
      step.session = s2; session = s2;
      if (step.session.nodeId === 'dec2') {
        const picked = advanceStory(def, step.session, 'plan');
        step.session = picked.session; session = picked.session;
      }
    }
    expect(session.finished).toBe(true);
    expect(session.completedChapters).toContain('ch1');
  });

  it('conditions hide unavailable choices', () => {
    const def = storyByKey('the-unspoken-expectation')!;
    let session = createStorySession(def);
    for (let i = 0; i < 10 && session.nodeId !== 'dec1'; i++) session = advanceStory(def, session).session;
    expect(availableChoices(def, session).map((c) => c.id)).toEqual(['assume', 'ask', 'counter']);
  });

  it('resume state round-trips through JSON (checkpoint)', () => {
    const def = storyByKey('our-first-ramadan')!;
    let session = createStorySession(def);
    for (let i = 0; i < 10 && session.nodeId !== 'dec1'; i++) session = advanceStory(def, session).session;
    session = advanceStory(def, session, 'honest').session;
    const restored = JSON.parse(JSON.stringify(session)) as typeof session;
    expect(restored.nodeId).toBe(session.nodeId);
    expect(restored.variables.designed).toBe(true);
    expect(() => advanceStory(def, restored)).not.toThrow();
  });
});

describe('Skills Lab exercises (§18–19)', () => {
  it('has all fifteen skills, each with exercise, example and activity', () => {
    expect(SKILLS).toHaveLength(15);
    for (const s of SKILLS) {
      expect(s.exerciseKind, s.key).toBeTruthy();
      expect(s.example.length).toBeGreaterThan(3);
      expect(s.activity.length).toBeGreaterThan(3);
      expect(s.illustrationKey).toContain('academy/skill/');
    }
  });

  it('evaluates reframe, (assumptions multi-select), ordering, builder and boundary exercises', () => {
    const byKey = (k: string) => SKILLS.find((s) => s.key === k)!;
    const reframe = byKey('expressing-needs');
    expect(evaluateSkillExercise(reframe, { kind: 'single', optionId: 'need' }).correct).toBe(true);
    expect(evaluateSkillExercise(reframe, { kind: 'single', optionId: 'blame' }).correct).toBe(false);

    const assumptions = byKey('recognizing-assumptions');
    expect(evaluateSkillExercise(assumptions, { kind: 'multi', optionIds: ['a1', 'a2'] }).correct).toBe(true);
    expect(evaluateSkillExercise(assumptions, { kind: 'multi', optionIds: ['f1'] }).correct).toBe(false);

    const timing = byKey('conversation-timing');
    expect(evaluateSkillExercise(timing, { kind: 'ordering', order: [...(timing.steps ?? [])] }).correct).toBe(true);
    expect(evaluateSkillExercise(timing, { kind: 'ordering', order: [...(timing.steps ?? [])].reverse() }).correct).toBe(false);

    const builder = byKey('giving-appreciation');
    expect(evaluateSkillExercise(builder, { kind: 'builder', fields: { action: 'covered pickup', effect: 'I rested', meaning: 'teamwork' } }).correct).toBe(true);
    const result = evaluateSkillExercise(builder, { kind: 'builder', fields: { action: 'x' } });
    expect(result.correct).toBe(false);
    expect(result.notice).toContain('not evidence');
  });
});

describe('Financial Harmony Lab math (§22)', () => {
  it('allocations sum exactly and report leftover', () => {
    const r = budgetAllocation(100_000, { housing: 30_000, food: 25_000, saving: 20_000 });
    expect(r.ok).toBe(true);
    expect(r.leftoverMinor).toBe(25_000);
    expect(r.percentages.housing).toBe(30);
    expect(budgetAllocation(100_000, { housing: 120_000 }).ok).toBe(false);
  });

  it('emergency fund and purchase plans compute months exactly', () => {
    expect(emergencyFundPlan(100_000, 50_000, 10_000)).toEqual({ targetMinor: 300_000, monthsCoveredNow: 0, monthsToTarget: 25 });
    expect(purchaseSavingsPlan(90_000, 10_000, 20_000).months).toBe(4);
    expect(purchaseSavingsPlan(90_000, 100_000, 0).months).toBe(0);
    expect(housingAffordability(100_000, 35_000).ratioPercent).toBe(35);
  });

  it('debt payoff terminates with interest accounted and avalanche ordering', () => {
    const r = debtPayoffProjection([
      { id: 'card', balanceMinor: 50_000, aprPercent: 24, minPaymentMinor: 5_000 },
      { id: 'loan', balanceMinor: 30_000, aprPercent: 6, minPaymentMinor: 5_000 },
    ], 10_000, 'avalanche');
    expect(r.months).toBeGreaterThan(0);
    expect(r.months).toBeLessThan(600);
    expect(r.totalInterestMinor).toBeGreaterThan(0);
    expect(r.payoffOrder).toEqual(['card', 'loan']);
  });
});

describe('Life Simulator + Family Decisions (§21, §23)', () => {
  it('is deterministic, resource-only, and carries no relationship score', () => {
    const picks = LIFE_WEEK_CHOICES.map((w) => w.options[0]!);
    const a = runLifeSimulation(picks);
    const b = runLifeSimulation(picks);
    expect(a).toEqual(b);
    expect(a).toHaveLength(4);
    expect(a[3]!.savingsMinor).toBeGreaterThan(0);
    for (const week of a) {
      expect(Object.keys(week).sort()).toEqual(['note', 'savingsMinor', 'soloHours', 'taskBacklog', 'togetherHours', 'week']);
    }
    expect(JSON.stringify(a)).not.toMatch(/score|quality|compatible/i);
  });

  it('family decisions expose trade-offs for every option (multiple reasonable answers)', () => {
    expect(FAMILY_DECISIONS.length).toBeGreaterThanOrEqual(4);
    for (const d of FAMILY_DECISIONS) {
      expect(d.options.length).toBeGreaterThanOrEqual(3);
      const r = evaluateFamilyDecision(d, d.options[0]!.id);
      expect(r.chosen.benefits.length).toBeGreaterThan(0);
      expect(r.chosen.tradeoffs.length).toBeGreaterThan(0);
      expect(r.others).toHaveLength(d.options.length - 1);
      expect(r.note).toContain('Several options can be reasonable');
    }
  });
});
