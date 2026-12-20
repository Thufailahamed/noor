/**
 * NOOR Academy immersive learning (Phase 10.1): Our Stories, Conversation Simulator,
 * Relationship Skills Lab, Marriage Life Simulator, Financial Harmony Lab and Family
 * Decision Lab. Definitions are seeded data; progress/attempts are owner-scoped.
 * Subjective choices never produce scores; sims expose fictional resources only.
 */
import {
  FAMILY_DECISIONS, LIFE_SIM_ASSUMPTIONS, LIFE_WEEK_CHOICES,
  budgetAllocation, characterByKey, debtPayoffProjection, emergencyFundPlan,
  evaluateFamilyDecision, evaluateSkillExercise, housingAffordability,
  purchaseSavingsPlan, replayStorySession, runLifeSimulation, skillByKey,
  type AcademyCharacter, type StoryDefinition, type StoryNode, type StorySession,
} from '@noor-together/academy';
import type { AcademyStoryDetailDto, AcademyStorySummaryDto } from '@noor-together/types';
import {
  academyFamilyDecisionSchema, academyFinanceSchema, academyLifeSimSchema,
  academySkillAttemptSchema, academyStoryProgressSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody } from '../lib/http';
import { register } from '../lib/router';

const STORY_NOTICE = 'Fictional educational story with authored characters. Choices show perspectives and consequences — they never score your marriage, faith or compatibility.';
const FINANCE_NOTICE = 'General financial education with fictional/illustrative figures you enter. Not personalised financial, investment, legal or religious advice.';

interface StoryRow {
  key: string; kind: string; category: string | null; title: string; synopsis: string;
  objectives: string; duration_minutes: number; cover_key: string; environment_key: string;
  character_keys: string; chapters: string; definition: string; start_node_id: string;
  source_ids: string; skill_keys: string; status: string; review_status: string;
}
const safeJson = <T>(raw: string | null | undefined, fallback: T): T => { try { return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; } };

function summaryOf(r: StoryRow): AcademyStorySummaryDto {
  return {
    key: r.key, kind: r.kind as 'story' | 'simulation', category: r.category,
    title: r.title, synopsis: r.synopsis, durationMinutes: r.duration_minutes,
    environmentKey: r.environment_key, coverKey: r.cover_key, status: r.status,
    characterKeys: safeJson<string[]>(r.character_keys, []), chapters: safeJson(r.chapters, []),
  };
}

async function publishedStory(env: Env, key: string, includeDrafts = false): Promise<StoryRow> {
  const row = includeDrafts
    ? await first<StoryRow>(env, 'SELECT * FROM academy_stories WHERE key=?', key)
    : await first<StoryRow>(env, "SELECT * FROM academy_stories WHERE key=? AND status='published'", key);
  if (!row) throw notFound();
  return row;
}

async function charactersOf(env: Env, keys: string[]): Promise<AcademyCharacter[]> {
  const out: AcademyCharacter[] = [];
  for (const k of keys) {
    const row = await first<{ key: string; name: string; couple_key: string; bio: string; cultural_notes: string; palette: string; pose_notes: string }>(env, 'SELECT * FROM academy_characters WHERE key=?', k);
    if (row) out.push({ key: row.key, name: row.name, coupleKey: row.couple_key, bio: row.bio, culturalNotes: row.cultural_notes, palette: safeJson<AcademyCharacter['palette']>(row.palette, { skin: '#E8B98A', hair: '#2B2118', clothing: '#327A62', accent: '#C5A46D' }), poseNotes: row.pose_notes });
    else { const c = characterByKey(k); if (c) out.push(c); }
  }
  return out;
}

async function progressOf(env: Env, userId: string, storyKey: string): Promise<StorySession | null> {
  const r = await first<{ node_id: string; variables: string; history: string; completed_chapters: string; taken_choices: string; finished: number }>(env,
    'SELECT node_id,variables,history,completed_chapters,taken_choices,finished FROM academy_story_progress WHERE user_id=? AND story_key=?', userId, storyKey);
  if (!r) return null;
  return {
    storyKey, nodeId: r.node_id, variables: safeJson(r.variables, {}),
    history: safeJson(r.history, []), completedChapters: safeJson(r.completed_chapters, []),
    takenChoices: safeJson(r.taken_choices, []), finished: Boolean(r.finished),
  };
}

export function academyImmersiveRoutes(app: Hono<AppEnv>) {
  // ---- Registries ----------------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/academy/characters', summary: 'Fictional character universe registry', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ key: string; name: string; couple_key: string; bio: string; cultural_notes: string; palette: string; pose_notes: string }>(c.env, 'SELECT * FROM academy_characters ORDER BY couple_key,name');
    return c.json({ items: rows.map((r) => ({ key: r.key, name: r.name, coupleKey: r.couple_key, bio: r.bio, culturalNotes: r.cultural_notes, palette: safeJson(r.palette, {}), poseNotes: r.pose_notes })), notice: 'All characters are original fictional adults created for education. They are not real users, authorities or professionals.' });
  });

  register(app, { method: 'get', path: '/academy/environments', summary: 'Reusable cinematic environment registry', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ key: string; title: string; day: string; night: string; objects: string }>(c.env, 'SELECT * FROM academy_environments ORDER BY title');
    return c.json({ items: rows.map((r) => ({ key: r.key, title: r.title, day: safeJson(r.day, {}), night: safeJson(r.night, {}), objects: safeJson<string[]>(r.objects, []) })) });
  });

  // ---- Stories & simulations -------------------------------------------------------------------------------------------
  const storyList = (kind: string) => async (c: import('hono').Context<AppEnv>) => {
    const rows = await all<StoryRow>(c.env, 'SELECT * FROM academy_stories WHERE kind=? ORDER BY status,title', kind);
    const progressKeys = new Set((await all<{ story_key: string }>(c.env, 'SELECT story_key FROM academy_story_progress WHERE user_id=?', c.get('userId'))).map((r) => r.story_key));
    return c.json({
      items: rows.map((r) => ({ ...summaryOf(r), started: progressKeys.has(r.key), playable: r.status === 'published' })),
      notice: kind === 'story'
        ? 'Four flagship stories are published. Drafts show chapter previews honestly labelled in development — details open only once published.'
        : 'The simulated character is fictional. Nothing here impersonates your spouse or predicts their responses.',
    });
  };
  register(app, { method: 'get', path: '/academy/stories', summary: 'Our Stories catalogue (published playable; drafts labelled)', auth: 'user' }, requireUser, storyList('story'));
  register(app, { method: 'get', path: '/academy/simulations', summary: 'Conversation Simulator catalogue', auth: 'user' }, requireUser, storyList('simulation'));

  const storyDetail = async (c: import('hono').Context<AppEnv>) => {
    const key = c.req.param('key')!;
    const row = await publishedStory(c.env, key);
    const nodes = safeJson<StoryNode[]>(row.definition, []);
    const detail: AcademyStoryDetailDto = {
      ...summaryOf(row), objectives: safeJson<string[]>(row.objectives, []), nodes, startNodeId: row.start_node_id,
      sourceIds: safeJson<string[]>(row.source_ids, []), skillKeys: safeJson<string[]>(row.skill_keys, []),
      characters: await charactersOf(c.env, safeJson<string[]>(row.character_keys, [])),
      progress: await progressOf(c.env, c.get('userId'), row.key),
      notice: row.kind === 'simulation'
        ? 'Fictional conversation practice. The character is invented, is not your spouse, and cannot predict anyone. Reflections stay private.'
        : STORY_NOTICE,
    };
    return c.json({ story: detail });
  };
  register(app, { method: 'get', path: '/academy/stories/:key', summary: 'One published story/simulation with nodes and your checkpoint', auth: 'user' }, requireUser, storyDetail);
  register(app, { method: 'get', path: '/academy/simulations/:key', summary: 'One published conversation simulation', auth: 'user' }, requireUser, storyDetail);

  register(app, { method: 'put', path: '/academy/stories/:key/progress', summary: 'Save your private story checkpoint by replaying your choices (server-derived state)', auth: 'user', body: academyStoryProgressSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyStoryProgressSchema);
    const row = await publishedStory(c.env, c.req.param('key')!);
    const nodes = safeJson<StoryNode[]>(row.definition, []);
    if (!nodes.some((n) => n.id === input.nodeId)) throw new ApiError(422, 'unknown_node', 'That node does not exist in this story version.');
    // Replay the recorded choice sequence from the start. The client never supplies trusted
    // variables, history, chapter completion or a finished flag — all are derived server-side.
    const def = {
      key: row.key, kind: row.kind, title: row.title, synopsis: row.synopsis, objectives: [],
      durationMinutes: row.duration_minutes, coverKey: row.cover_key, environmentKey: row.environment_key,
      characterKeys: safeJson<string[]>(row.character_keys, []), chapters: safeJson(row.chapters, []),
      nodes, startNodeId: row.start_node_id, sourceIds: [], skillKeys: [], status: row.status,
      reviewStatus: row.review_status,
    } as unknown as StoryDefinition;
    const previous = await progressOf(c.env, c.get('userId'), row.key);
    const derived = replayStorySession(def, input.nodeId, input.takenChoices);
    if (!derived) throw new ApiError(422, 'invalid_path', 'That checkpoint does not match a valid path through the story choices.');
    if (input.finished && !derived.finished) throw new ApiError(422, 'incomplete_story', 'The story is not finished at this checkpoint.');
    const now = Date.now();
    await run(c.env,
      `INSERT INTO academy_story_progress (id,user_id,story_key,node_id,variables,history,completed_chapters,taken_choices,finished,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(user_id,story_key) DO UPDATE SET node_id=excluded.node_id, variables=excluded.variables, history=excluded.history,
         completed_chapters=excluded.completed_chapters, taken_choices=excluded.taken_choices, finished=excluded.finished, updated_at=excluded.updated_at`,
      uid(), c.get('userId'), row.key, derived.nodeId, JSON.stringify(derived.variables), JSON.stringify(derived.history),
      JSON.stringify(derived.completedChapters), JSON.stringify(derived.takenChoices), derived.finished ? 1 : 0, now);
    if (derived.finished && !previous?.finished) await track(c.env, row.kind === 'simulation' ? 'academy_simulation_completed' : 'academy_story_completed', c.get('userId'), null);
    return c.json({
      storyKey: row.key, nodeId: derived.nodeId, finished: derived.finished, updatedAt: now,
      derived: { variables: derived.variables, completedChapters: derived.completedChapters, history: derived.history },
    });
  });

  // ---- Skills Lab ------------------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/academy/skills', summary: 'Relationship Skills Lab catalogue', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ key: string; title: string; category: string; explanation: string; illustration_key: string; exercise_kind: string; prompt: string; example: string; activity: string; status: string }>(c.env, "SELECT key,title,category,explanation,illustration_key,exercise_kind,prompt,example,activity,status FROM academy_skills WHERE status='published' ORDER BY title");
    const attempted = new Set((await all<{ skill_key: string }>(c.env, 'SELECT DISTINCT skill_key FROM academy_skill_attempts WHERE user_id=?', c.get('userId'))).map((r) => r.skill_key));
    return c.json({ items: rows.map((r) => ({ ...r, attempted: attempted.has(r.key) })), notice: 'Practising a skill is education — never evidence that a relationship is healthy or safe.' });
  });

  register(app, { method: 'get', path: '/academy/skills/:key', summary: 'One skill with its interactive exercise', auth: 'user' }, requireUser, async (c) => {
    const key = c.req.param('key')!;
    const row = await first<{ key: string; title: string; category: string; explanation: string; illustration_key: string; exercise_kind: string; prompt: string; stimulus: string | null; options: string | null; steps: string | null; fields: string | null; example: string; activity: string; source_ids: string }>(c.env, "SELECT * FROM academy_skills WHERE key=? AND status='published'", key);
    if (!row) throw notFound();
    return c.json({ skill: { key: row.key, title: row.title, category: row.category, explanation: row.explanation, illustrationKey: row.illustration_key, exerciseKind: row.exercise_kind, prompt: row.prompt, stimulus: safeJson(row.stimulus, undefined), options: safeJson(row.options, undefined), steps: safeJson(row.steps, undefined), fields: safeJson(row.fields, undefined), example: row.example, activity: row.activity, sourceIds: safeJson<string[]>(row.source_ids, []) } });
  });

  register(app, { method: 'post', path: '/academy/skills/:key/attempt', summary: 'Evaluate a private skill exercise attempt (explanations, no relationship scoring)', auth: 'user', body: academySkillAttemptSchema }, requireUser, async (c) => {
    const input = await readBody(c, academySkillAttemptSchema);
    const key = c.req.param('key')!;
    const def = skillByKey(key);
    if (!def) throw notFound();
    const answer = input.kind === 'single' ? { kind: 'single' as const, optionId: input.optionId ?? '' }
      : input.kind === 'ordering' ? { kind: 'ordering' as const, order: input.order ?? [] }
      : input.kind === 'multi' ? { kind: 'multi' as const, optionIds: input.optionIds ?? [] }
      : { kind: 'builder' as const, fields: input.fields ?? {} };
    const result = evaluateSkillExercise(def, answer);
    await run(c.env, 'INSERT INTO academy_skill_attempts (id,user_id,skill_key,result,created_at) VALUES (?,?,?,?,?)', uid(), c.get('userId'), key, JSON.stringify({ correct: result.correct, kind: input.kind }), Date.now());
    await track(c.env, 'academy_skill_practised', c.get('userId'), null);
    return c.json(result);
  });

  // ---- Labs ----------------------------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/academy/labs/life-sim', summary: 'Marriage Life Simulator: fictional weeks and assumptions', auth: 'user' }, requireUser, async (c) => {
    return c.json({ assumptions: LIFE_SIM_ASSUMPTIONS, weeks: LIFE_WEEK_CHOICES, notice: 'Fictional household only. Outcomes are resources (savings, hours, task backlog) — never relationship scores. No real records are read.' });
  });

  register(app, { method: 'post', path: '/academy/labs/life-sim/run', summary: 'Run the deterministic fictional household simulation', auth: 'user', body: academyLifeSimSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyLifeSimSchema);
    const choices = input.choiceIndexes.map((idx, i) => {
      const week = LIFE_WEEK_CHOICES[i];
      const opt = week?.options[idx];
      if (!opt) throw new ApiError(422, 'invalid_choice', `Week ${i + 1} choice ${idx} does not exist.`);
      return opt;
    });
    const weeks = runLifeSimulation(choices);
    await run(c.env, 'INSERT INTO academy_lab_sessions (id,user_id,kind,state,created_at,updated_at) VALUES (?,?,?,?,?,?)', uid(), c.get('userId'), 'life_sim', JSON.stringify({ choiceIndexes: input.choiceIndexes, weeks: weeks.map((w) => w.savingsMinor) }), Date.now(), Date.now());
    await track(c.env, 'academy_life_sim_run', c.get('userId'), null);
    return c.json({ weeks, assumptions: LIFE_SIM_ASSUMPTIONS, notice: 'Fictional assumptions, deterministic rules. Resources only — no relationship-quality score exists in this simulator.' });
  });

  register(app, { method: 'post', path: '/academy/labs/finance/calc', summary: 'Financial Harmony Lab calculators (exact integer minor units)', auth: 'user', body: academyFinanceSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyFinanceSchema);
    let result: Record<string, unknown>;
    if (input.kind === 'budget') {
      if (!input.incomeMinor || !input.allocations) throw new ApiError(422, 'missing_inputs', 'Budget needs incomeMinor and allocations.');
      result = budgetAllocation(input.incomeMinor, input.allocations) as unknown as Record<string, unknown>;
    } else if (input.kind === 'emergency') {
      if (input.monthlyEssentialsMinor === undefined) throw new ApiError(422, 'missing_inputs', 'Emergency fund needs monthlyEssentialsMinor.');
      result = emergencyFundPlan(input.monthlyEssentialsMinor, input.currentMinor ?? 0, input.monthlyMinor ?? 0) as unknown as Record<string, unknown>;
    } else if (input.kind === 'debt') {
      if (!input.debts?.length) throw new ApiError(422, 'missing_inputs', 'Debt projection needs debts.');
      result = debtPayoffProjection(input.debts, input.extraMonthlyMinor ?? 0, input.strategy ?? 'avalanche') as unknown as Record<string, unknown>;
    } else if (input.kind === 'purchase') {
      if (input.priceMinor === undefined) throw new ApiError(422, 'missing_inputs', 'Purchase plan needs priceMinor.');
      result = purchaseSavingsPlan(input.priceMinor, input.currentMinor ?? 0, input.monthlyMinor ?? 0) as unknown as Record<string, unknown>;
    } else {
      if (!input.incomeMinor || input.housingMinor === undefined) throw new ApiError(422, 'missing_inputs', 'Housing needs incomeMinor and housingMinor.');
      result = housingAffordability(input.incomeMinor, input.housingMinor) as unknown as Record<string, unknown>;
    }
    await track(c.env, 'academy_finance_calc', c.get('userId'), null);
    return c.json({ kind: input.kind, result, notice: FINANCE_NOTICE });
  });

  register(app, { method: 'get', path: '/academy/family-decisions', summary: 'Family Decision Lab exercises', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ key: string; title: string; context: string; options: string; source_ids: string }>(c.env, "SELECT key,title,context,options,source_ids FROM academy_family_decisions WHERE status='published' ORDER BY title");
    return c.json({ items: rows.map((r) => ({ key: r.key, title: r.title, context: r.context, options: safeJson(r.options, []), sourceIds: safeJson<string[]>(r.source_ids, []) })), notice: 'Several options can be reasonable. Trade-offs are the lesson — there is no single correct family.' });
  });

  register(app, { method: 'post', path: '/academy/family-decisions/:key/evaluate', summary: 'Evaluate a fictional family decision (trade-offs, no verdict score)', auth: 'user', body: academyFamilyDecisionSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyFamilyDecisionSchema);
    const row = await first<{ key: string; title: string; context: string; options: string; source_ids: string }>(c.env, "SELECT * FROM academy_family_decisions WHERE key=? AND status='published'", c.req.param('key')!);
    if (!row) throw notFound();
    const decision = FAMILY_DECISIONS.find((d) => d.key === row.key);
    if (!decision) throw notFound();
    let result;
    try { result = evaluateFamilyDecision(decision, input.optionId); } catch { throw new ApiError(422, 'unknown_option', 'That option does not exist for this decision.'); }
    await track(c.env, 'academy_family_decision_evaluated', c.get('userId'), null);
    return c.json({ ...result, decisionKey: row.key, notice: 'Fictional exercise with illustrative minor units. Multiple reasonable solutions exist.' });
  });

}
