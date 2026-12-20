import { describe, expect, it } from 'vitest';
import { call, newUser, pair, testEnv } from './helpers';

const makeAdmin = async (userId: string) => {
  await testEnv.DB.prepare("INSERT INTO admin_users (user_id,role_key,created_at) VALUES (?,'owner',1)").bind(userId).run();
};

describe('Our Stories (Phase 10.1)', () => {
  it('lists published flagships playable and drafts honestly labelled', async () => {
    const u = await newUser();
    const list = await call('GET', '/academy/stories', { token: u.token });
    expect(list.status).toBe(200);
    const published = list.body.items.filter((i: { playable: boolean }) => i.playable);
    const drafts = list.body.items.filter((i: { status: string }) => i.status === 'draft');
    expect(published.map((i: { key: string }) => i.key)).toEqual([
      'a-difficult-day', 'our-first-ramadan', 'the-unexpected-expense', 'the-unspoken-expectation',
    ]);
    expect(drafts.length).toBeGreaterThanOrEqual(16);

    const detail = await call('GET', '/academy/stories/a-difficult-day', { token: u.token });
    expect(detail.status).toBe(200);
    expect(detail.body.story.nodes.length).toBeGreaterThan(8);
    expect(detail.body.story.characters.map((c: { key: string }) => c.key)).toEqual(expect.arrayContaining(['yusuf', 'amina-fintech']));
    expect(detail.body.story.notice).toContain('never score your marriage');

    // Draft story detail is not learner-accessible.
    expect((await call('GET', '/academy/stories/the-busy-week', { token: u.token })).status).toBe(404);
  });

  it('saves checkpoints privately, validates node/choice ids, and never leaks to spouse or third users', async () => {
    const { a, b } = await pair();
    const third = await newUser();

    const badNode = await call('PUT', '/academy/stories/a-difficult-day/progress', { token: a.token, body: { nodeId: 'nope', variables: {}, history: [], completedChapters: [], takenChoices: [], finished: false } });
    expect(badNode.status).toBe(422);

    const badChoice = await call('PUT', '/academy/stories/a-difficult-day/progress', { token: a.token, body: { nodeId: 'dec1', variables: {}, history: ['s1'], completedChapters: [], takenChoices: ['not-a-choice'], finished: false } });
    expect(badChoice.status).toBe(422);

    const saved = await call('PUT', '/academy/stories/a-difficult-day/progress', { token: a.token, body: { nodeId: 'b-grant', variables: { grantedSpace: true }, history: ['s1', 'd1', 'dec1', 'b-grant'], completedChapters: [], takenChoices: ['grant'], finished: false } });
    expect(saved.status).toBe(200);

    const mine = await call('GET', '/academy/stories/a-difficult-day', { token: a.token });
    expect(mine.body.story.progress.nodeId).toBe('b-grant');
    expect(mine.body.story.progress.variables.grantedSpace).toBe(true);

    const spouse = await call('GET', '/academy/stories/a-difficult-day', { token: b.token });
    expect(spouse.body.story.progress).toBeNull();
    const thirdView = await call('GET', '/academy/stories/a-difficult-day', { token: third.token });
    expect(thirdView.body.story.progress).toBeNull();

    const finished = await call('PUT', '/academy/stories/a-difficult-day/progress', { token: a.token, body: { nodeId: 'end', variables: { grantedSpace: true }, history: ['end'], completedChapters: ['ch1', 'ch2'], takenChoices: ['grant', 'plan'], finished: true } });
    expect(finished.body.finished).toBe(true);
  });
});

describe('Conversation Simulator', () => {
  it('exposes twelve published simulations with fiction labelling', async () => {
    const u = await newUser();
    const list = await call('GET', '/academy/simulations', { token: u.token });
    expect(list.body.items).toHaveLength(12);
    expect(list.body.items.every((i: { playable: boolean }) => i.playable)).toBe(true);
    expect(list.body.notice).toContain('impersonates your spouse');

    const detail = await call('GET', '/academy/simulations/sim-active-listening', { token: u.token });
    expect(detail.body.story.kind).toBe('simulation');
    expect(detail.body.story.nodes.some((n: { kind: string }) => n.kind === 'decision')).toBe(true);
    // No score fields in simulation payloads.
    expect(JSON.stringify(detail.body)).not.toMatch(/compatibilityScore|marriageScore|healthScore/);
  });
});

describe('Skills Lab', () => {
  it('evaluates exercises privately with explanations and no relationship verdicts', async () => {
    const { a, b } = await pair();
    const list = await call('GET', '/academy/skills', { token: a.token });
    expect(list.body.items).toHaveLength(15);

    const ok = await call('POST', '/academy/skills/expressing-needs/attempt', { token: a.token, body: { kind: 'single', optionId: 'need' } });
    expect(ok.status).toBe(200);
    expect(ok.body.correct).toBe(true);
    expect(ok.body.notice).toContain('not evidence');

    const wrong = await call('POST', '/academy/skills/expressing-needs/attempt', { token: a.token, body: { kind: 'single', optionId: 'blame' } });
    expect(wrong.body.correct).toBe(false);
    expect(wrong.body.explanation.length).toBeGreaterThan(5);

    const builder = await call('POST', '/academy/skills/giving-appreciation/attempt', { token: a.token, body: { kind: 'builder', fields: { action: 'covered pickup', effect: 'I rested', meaning: 'teamwork' } } });
    expect(builder.body.correct).toBe(true);

    // Spouse attempts are separate rows; neither sees the other's list state as theirs.
    const spouseList = await call('GET', '/academy/skills', { token: b.token });
    expect(spouseList.body.items.find((i: { key: string }) => i.key === 'expressing-needs').attempted).toBe(false);
  });
});

describe('Labs: life simulator, finance, family decisions', () => {
  it('runs the fictional life simulator with resource-only outcomes', async () => {
    const u = await newUser();
    const meta = await call('GET', '/academy/labs/life-sim', { token: u.token });
    expect(meta.body.weeks).toHaveLength(4);
    expect(meta.body.assumptions.currencyLabel).toContain('fictional');

    const run = await call('POST', '/academy/labs/life-sim/run', { token: u.token, body: { choiceIndexes: [0, 0, 0, 0] } });
    expect(run.status).toBe(200);
    expect(run.body.weeks).toHaveLength(4);
    expect(run.body.weeks[3].savingsMinor).toBe(run.body.weeks[2].savingsMinor + 5_000);
    for (const week of run.body.weeks) {
      expect(Object.keys(week).sort()).toEqual(['note', 'savingsMinor', 'soloHours', 'taskBacklog', 'togetherHours', 'week']);
    }
    expect(run.body.notice).toContain('no relationship-quality score');

    const bad = await call('POST', '/academy/labs/life-sim/run', { token: u.token, body: { choiceIndexes: [9] } });
    expect(bad.status).toBe(400); // zod range validation rejects out-of-range indexes
  });

  it('finance calculators are exact', async () => {
    const u = await newUser();
    const budget = await call('POST', '/academy/labs/finance/calc', { token: u.token, body: { kind: 'budget', incomeMinor: 100_000, allocations: { housing: 30_000, food: 25_000, saving: 20_000 } } });
    expect(budget.body.result.leftoverMinor).toBe(25_000);
    expect(budget.body.result.percentages.housing).toBe(30);

    const emergency = await call('POST', '/academy/labs/finance/calc', { token: u.token, body: { kind: 'emergency', monthlyEssentialsMinor: 100_000, currentMinor: 50_000, monthlyMinor: 10_000 } });
    expect(emergency.body.result.monthsToTarget).toBe(25);

    const debt = await call('POST', '/academy/labs/finance/calc', { token: u.token, body: { kind: 'debt', extraMonthlyMinor: 10_000, strategy: 'avalanche', debts: [
      { id: 'card', balanceMinor: 50_000, aprPercent: 24, minPaymentMinor: 5_000 },
      { id: 'loan', balanceMinor: 30_000, aprPercent: 6, minPaymentMinor: 5_000 },
    ] } });
    expect(debt.body.result.payoffOrder).toEqual(['card', 'loan']);
    expect(debt.body.result.totalInterestMinor).toBeGreaterThan(0);
    expect(debt.body.notice).toContain('Not personalised');
  });

  it('family decisions return trade-offs without a verdict', async () => {
    const u = await newUser();
    const list = await call('GET', '/academy/family-decisions', { token: u.token });
    expect(list.body.items.length).toBeGreaterThanOrEqual(4);
    const evaluated = await call('POST', '/academy/family-decisions/divide-household-tasks/evaluate', { token: u.token, body: { optionId: 'own-whole' } });
    expect(evaluated.body.chosen.id).toBe('own-whole');
    expect(evaluated.body.chosen.tradeoffs.length).toBeGreaterThan(0);
    expect(evaluated.body.note).toContain('Several options can be reasonable');
    expect((await call('POST', '/academy/family-decisions/divide-household-tasks/evaluate', { token: u.token, body: { optionId: 'nope' } })).status).toBe(422);
  });
});

describe('Registries + admin story validation', () => {
  it('serves character/environment registries labelled fictional', async () => {
    const u = await newUser();
    const chars = await call('GET', '/academy/characters', { token: u.token });
    expect(chars.body.items).toHaveLength(12);
    expect(chars.body.notice).toContain('fictional');
    const envs = await call('GET', '/academy/environments', { token: u.token });
    expect(envs.body.items).toHaveLength(20);
  });

  it('admin validation accepts a sound graph and rejects a broken one; publish gate holds', async () => {
    const admin = await newUser('Admin');
    await makeAdmin(admin.id);
    const u = await newUser();

    const detail = await call('GET', '/academy/stories/a-difficult-day', { token: u.token });
    const s = detail.body.story;
    const scheme = {
      key: s.key, kind: s.kind, title: s.title, synopsis: s.synopsis, objectives: s.objectives,
      durationMinutes: s.durationMinutes, coverKey: s.coverKey, environmentKey: s.environmentKey,
      characterKeys: s.characterKeys, chapters: s.chapters, nodes: s.nodes, startNodeId: s.startNodeId,
      sourceIds: s.sourceIds, skillKeys: s.skillKeys, status: 'published', reviewStatus: 'editorial_approved',
    };
    const valid = await call('POST', '/admin/academy/stories/validate', { token: admin.token, body: { definition: scheme } });
    expect(valid.body.valid).toBe(true);

    const broken = structuredClone(scheme);
    broken.nodes.find((n: { id: string }) => n.id === 'dec1').choices[0].nextNodeId = 'nowhere';
    const invalid = await call('POST', '/admin/academy/stories/validate', { token: admin.token, body: { definition: broken } });
    expect(invalid.body.valid).toBe(false);
    expect(invalid.body.errors.join(' ')).toContain('missing node reference');

    // Draft story cannot publish (review is draft) via the gated endpoint.
    const blocked = await call('POST', '/admin/academy/stories/the-busy-week/publish', { token: admin.token });
    expect(blocked.status).toBe(422);

    // Non-admin cannot validate.
    expect((await call('POST', '/admin/academy/stories/validate', { token: u.token, body: { definition: scheme } })).status).toBe(403);
  });
});
