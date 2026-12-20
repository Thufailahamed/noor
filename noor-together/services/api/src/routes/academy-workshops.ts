/** NOOR Academy couples workshops (Phase 10.2): synchronized guided workshops for two.
 *  Privacy is enforced here, server-side: individual preparation responses are returned only
 *  to their author, and partner responses only when visibility='shared' on an explicitly
 *  shareable step. Runs are couple-scoped and cancelled immediately on unlink. */
import { validateWorkshopDefinition, CHARACTERS, ENVIRONMENTS, ACADEMY_SOURCES, type WorkshopStep } from '@noor-together/academy';
import type { AcademyWorkshopDetailDto, AcademyWorkshopRunDto, AcademyWorkshopSummaryDto } from '@noor-together/types';
import { academyWorkshopActionSchema, academyWorkshopResponseSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { membershipOf, publish, requireCouple } from '../lib/couple';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody } from '../lib/http';
import { register } from '../lib/router';

const NOTICE = 'Education and reflection for two — not counselling, therapy or a relationship assessment. Each spouse prepares privately; only responses you explicitly share are visible to your spouse. Either spouse can pause or leave at any time without pressure.';
const RUN_NOTICE = 'Private preparation stays visible only to you. Shared responses can be made private again at any time. Completing your side does not complete your spouse’s side.';

const safeJson = <T>(raw: string | null | undefined, fallback: T): T => { try { return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; } };

interface WorkshopRow {
  key: string; title: string; synopsis: string; objectives: string; duration_minutes: number; cover_key: string;
  environment_key: string; character_keys: string; steps: string; source_ids: string; action_label: string | null;
  action_route: string | null; status: string; review_status: string; version: number;
}
interface RunRow {
  id: string; couple_id: string; workshop_key: string; invited_by: string; status: string; current_step: number;
  revision: number; created_at: number; updated_at: number; title: string; steps: string; action_label: string | null; action_route: string | null;
}
interface ParticipantRow { run_id: string; user_id: string; role: 'host' | 'guest'; joined_at: number | null; completed_at: number | null }
interface ResponseRow { id: string; run_id: string; user_id: string; step_key: string; body: string; visibility: 'private' | 'shared'; created_at: number; updated_at: number }

async function publishedWorkshop(env: Env, key: string): Promise<WorkshopRow> {
  const row = await first<WorkshopRow>(env, "SELECT * FROM academy_workshops WHERE key=? AND status='published'", key);
  if (!row) throw notFound();
  return row;
}

async function runRow(env: Env, id: string): Promise<RunRow> {
  const row = await first<RunRow>(env,
    `SELECT r.id,r.couple_id,r.workshop_key,r.invited_by,r.status,r.current_step,r.revision,r.created_at,r.updated_at,
            w.title,w.steps,w.action_label,w.action_route
     FROM academy_workshop_runs r JOIN academy_workshops w ON w.key=r.workshop_key WHERE r.id=?`, id);
  if (!row) throw notFound();
  return row;
}

async function runAccess(env: Env, userId: string, id: string) {
  const runData = await runRow(env, id);
  const membership = await membershipOf(env, userId);
  if (!membership || membership.coupleId !== runData.couple_id) throw notFound();
  const participants = await all<ParticipantRow>(env, 'SELECT * FROM academy_workshop_participants WHERE run_id=? ORDER BY CASE role WHEN \'host\' THEN 0 ELSE 1 END', id);
  const mine = participants.find((p) => p.user_id === userId);
  if (!mine) throw notFound();
  const partner = participants.find((p) => p.user_id !== userId) ?? null;
  return { run: runData, membership, participants, mine, partner };
}

function stepsOf(run: RunRow | WorkshopRow): WorkshopStep[] {
  const steps = safeJson<WorkshopStep[]>(run.steps, []);
  return Array.isArray(steps) ? steps : [];
}

async function runView(env: Env, userId: string, id: string): Promise<AcademyWorkshopRunDto> {
  const ctx = await runAccess(env, userId, id);
  const { run: r, participants, mine, partner } = ctx;
  const steps = stepsOf(r);
  const ownRows = await all<ResponseRow>(env, 'SELECT * FROM academy_workshop_responses WHERE run_id=? AND user_id=? ORDER BY step_key', r.id, userId);
  const partnerRows = partner
    ? await all<ResponseRow>(env, "SELECT * FROM academy_workshop_responses WHERE run_id=? AND user_id=? AND visibility='shared' ORDER BY step_key", r.id, partner.user_id)
    : [];
  const shareable = new Set(steps.filter((s) => s.share === 'explicit').map((s) => s.key));
  return {
    id: r.id, workshopKey: r.workshop_key, title: r.title,
    status: r.status as AcademyWorkshopRunDto['status'],
    currentStep: Math.min(Math.max(0, r.current_step), Math.max(0, steps.length - 1)),
    stepCount: steps.length, revision: r.revision, isHost: mine.role === 'host', myRole: mine.role,
    myCompleted: mine.completed_at !== null, partnerCompleted: Boolean(partner?.completed_at),
    myJoined: mine.joined_at !== null, partnerJoined: Boolean(partner?.joined_at),
    participants: participants.map((p) => ({ role: p.role, joined: p.joined_at !== null, completed: p.completed_at !== null, mine: p.user_id === userId })),
    steps,
    action: r.action_label && r.action_route ? { label: r.action_label, route: r.action_route } : null,
    ownResponses: ownRows.map((row) => ({ stepKey: row.step_key, body: row.body, visibility: row.visibility, updatedAt: row.updated_at })),
    partnerShared: partnerRows
      .filter((row) => shareable.has(row.step_key))
      .map((row) => ({ stepKey: row.step_key, body: row.body, updatedAt: row.updated_at })),
    notice: RUN_NOTICE,
    updatedAt: r.updated_at,
  };
}

export function academyWorkshopRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/academy/workshops', summary: 'Published couples workshops (guided, private prep, explicit sharing)', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<WorkshopRow>(c.env, "SELECT * FROM academy_workshops WHERE status='published' ORDER BY title");
    const m = await membershipOf(c.env, c.get('userId'));
    const openRuns = m
      ? await all<{ id: string; workshop_key: string }>(c.env, "SELECT id,workshop_key FROM academy_workshop_runs WHERE couple_id=? AND status IN ('invited','active','paused') ORDER BY updated_at DESC", m.coupleId)
      : [];
    const openByWorkshop = new Map(openRuns.map((r) => [r.workshop_key, r.id]));
    const completedRows = await all<{ workshop_key: string }>(c.env,
      `SELECT DISTINCT r.workshop_key FROM academy_workshop_runs r JOIN academy_workshop_participants p ON p.run_id=r.id
       WHERE p.user_id=? AND r.status='completed'`, c.get('userId'));
    const completed = new Set(completedRows.map((r) => r.workshop_key));
    const items: AcademyWorkshopSummaryDto[] = rows.map((r) => ({
      key: r.key, title: r.title, synopsis: r.synopsis, objectives: safeJson<string[]>(r.objectives, []),
      durationMinutes: r.duration_minutes, coverKey: r.cover_key, environmentKey: r.environment_key,
      characterKeys: safeJson<string[]>(r.character_keys, []), status: r.status,
      openRunId: openByWorkshop.get(r.key) ?? null, completed: completed.has(r.key),
    }));
    return c.json({ items, notice: NOTICE });
  });

  register(app, { method: 'get', path: '/academy/workshops/:key', summary: 'One published workshop with its guided steps', auth: 'user' }, requireUser, async (c) => {
    const row = await publishedWorkshop(c.env, c.req.param('key')!);
    const detail: AcademyWorkshopDetailDto = {
      key: row.key, title: row.title, synopsis: row.synopsis, objectives: safeJson<string[]>(row.objectives, []),
      durationMinutes: row.duration_minutes, coverKey: row.cover_key, environmentKey: row.environment_key,
      characterKeys: safeJson<string[]>(row.character_keys, []), steps: stepsOf(row),
      sourceIds: safeJson<string[]>(row.source_ids, []),
      action: row.action_label && row.action_route ? { label: row.action_label, route: row.action_route } : null,
      status: row.status, reviewStatus: row.review_status,
    };
    return c.json({ workshop: detail, notice: NOTICE });
  });

  register(app, { method: 'post', path: '/academy/workshops/:key/start', summary: 'Invite your spouse to a workshop (one open run per workshop)', auth: 'couple' }, requireUser, requireCouple(true), async (c) => {
    const row = await publishedWorkshop(c.env, c.req.param('key')!);
    const coupleId = c.get('coupleId')!;
    const open = await first<{ id: string }>(c.env, "SELECT id FROM academy_workshop_runs WHERE couple_id=? AND workshop_key=? AND status IN ('invited','active','paused')", coupleId, row.key);
    if (open) throw new ApiError(409, 'workshop_already_open', 'You already have an open workshop invitation. Continue or leave it before starting again.');
    const id = uid();
    const now = Date.now();
    await run(c.env,
      `INSERT INTO academy_workshop_runs (id,couple_id,workshop_key,invited_by,status,current_step,revision,created_at,updated_at)
       VALUES (?,?,?,?, 'invited', 0, 1, ?, ?)`, id, coupleId, row.key, c.get('userId'), now, now);
    await run(c.env, 'INSERT INTO academy_workshop_participants (run_id,user_id,role,joined_at,completed_at) VALUES (?,?, \'host\', ?, NULL)', id, c.get('userId'), now);
    await run(c.env, 'INSERT INTO academy_workshop_participants (run_id,user_id,role,joined_at,completed_at) VALUES (?,?, \'guest\', NULL, NULL)', id, c.get('partnerId')!);
    await publish(c.env, coupleId, 'academy.workshop.updated', c.get('userId'), { runId: id, revision: 1, status: 'invited', currentStep: 0 });
    await track(c.env, 'academy_workshop_started', c.get('userId'), coupleId);
    return c.json(await runView(c.env, c.get('userId'), id), 201);
  });

  register(app, { method: 'get', path: '/academy/workshops/runs/:id', summary: 'Your private preparation plus your spouse’s explicitly shared responses', auth: 'couple' }, requireUser, async (c) => {
    return c.json(await runView(c.env, c.get('userId'), c.req.param('id')!));
  });

  register(app, { method: 'put', path: '/academy/workshops/runs/:id/responses/:stepKey', summary: 'Save your own workshop response (private by default; explicit share only on shareable steps)', auth: 'couple', body: academyWorkshopResponseSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyWorkshopResponseSchema);
    const ctx = await runAccess(c.env, c.get('userId'), c.req.param('id')!);
    const stepKey = c.req.param('stepKey')!;
    if (ctx.run.status === 'completed' || ctx.run.status === 'cancelled') throw new ApiError(409, 'workshop_ended', 'This workshop has ended.');
    if (ctx.mine.joined_at === null) throw new ApiError(409, 'not_joined', 'Accept the workshop invitation before adding responses.');
    const step = stepsOf(ctx.run).find((s) => s.key === stepKey);
    if (!step) throw notFound();
    if (step.kind === 'intro' || step.kind === 'summary') throw new ApiError(422, 'step_has_no_response', 'This step has no written response.');
    if (input.visibility === 'shared' && step.share !== 'explicit') throw new ApiError(422, 'step_not_shareable', 'This step is private preparation and cannot be shared.');
    if (input.body.length > step.maxLength) throw new ApiError(422, 'response_too_long', `This response allows up to ${step.maxLength} characters.`);
    if (input.visibility === 'shared' && !input.body.trim()) throw new ApiError(422, 'empty_shared_response', 'Write something before sharing this response.');
    const existing = await first<ResponseRow>(c.env, 'SELECT * FROM academy_workshop_responses WHERE run_id=? AND user_id=? AND step_key=?', ctx.run.id, c.get('userId'), stepKey);
    const now = Date.now();
    await run(c.env,
      `INSERT INTO academy_workshop_responses (id,run_id,user_id,step_key,body,visibility,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)
       ON CONFLICT(run_id,user_id,step_key) DO UPDATE SET body=excluded.body, visibility=excluded.visibility, updated_at=excluded.updated_at`,
      existing?.id ?? uid(), ctx.run.id, c.get('userId'), stepKey, input.body, input.visibility, now, now);
    const sharedChanged = step.share === 'explicit' && (existing?.visibility === 'shared' || input.visibility === 'shared');
    if (sharedChanged) {
      await publish(c.env, ctx.run.couple_id, 'academy.workshop.updated', c.get('userId'), { runId: ctx.run.id, revision: ctx.run.revision, currentStep: ctx.run.current_step });
    }
    return c.json({ stepKey, body: input.body, visibility: input.visibility, updatedAt: now });
  });

  register(app, { method: 'post', path: '/academy/workshops/runs/:id/action', summary: 'Accept, advance, pause, resume, complete or leave a workshop (server revision checked)', auth: 'couple', body: academyWorkshopActionSchema }, requireUser, async (c) => {
    const input = await readBody(c, academyWorkshopActionSchema);
    const ctx = await runAccess(c.env, c.get('userId'), c.req.param('id')!);
    const { run: r, mine, partner } = ctx;
    // Idempotent guest accept: already accepted -> return current state unchanged.
    if (input.action === 'accept' && mine.role === 'guest' && r.status === 'active' && mine.joined_at !== null) {
      return c.json(await runView(c.env, c.get('userId'), r.id));
    }
    if (r.status === 'completed' || r.status === 'cancelled') throw new ApiError(409, 'workshop_ended', 'This workshop has already ended.');
    if (input.baseRevision === undefined) throw new ApiError(400, 'revision_required', 'Send the workshop revision you loaded so concurrent changes are not overwritten.');
    if (input.baseRevision !== r.revision) throw new ApiError(409, 'revision_conflict', 'This workshop changed since you loaded it. Refresh and try again.');
    const fail = (code: string, message: string): never => { throw new ApiError(409, code, message); };
    const now = Date.now();
    let status = r.status;
    let step = r.current_step;
    const bothJoined = Boolean(mine.joined_at !== null && partner?.joined_at);
    if (input.action === 'accept') {
      if (mine.role !== 'guest') throw new ApiError(403, 'host_cannot_accept', 'Only the invited spouse can accept this workshop.');
      if (r.status !== 'invited') fail('invalid_transition', 'This invitation is no longer waiting for acceptance.');
      await run(c.env, 'UPDATE academy_workshop_participants SET joined_at=? WHERE run_id=? AND user_id=?', now, r.id, c.get('userId'));
      status = 'active';
    } else if (input.action === 'decline') {
      if (mine.role !== 'guest') throw new ApiError(403, 'host_cannot_decline', 'Only the invited spouse can decline this invitation.');
      if (r.status !== 'invited') fail('invalid_transition', 'Only an open invitation can be declined.');
      status = 'cancelled';
    } else if (input.action === 'cancel') {
      if (mine.role !== 'host') throw new ApiError(403, 'host_only', 'Only the host can cancel; use Leave to step away.');
      if (!['invited', 'active', 'paused'].includes(r.status)) fail('invalid_transition', 'This workshop cannot be cancelled now.');
      status = 'cancelled';
    } else if (input.action === 'advance') {
      if (r.status !== 'active') fail('workshop_not_active', 'Advance is available only while the workshop is active.');
      if (!bothJoined) fail('workshop_not_active', 'Both spouses must accept before advancing together.');
      const count = stepsOf(r).length;
      step = Math.min(Math.max(0, input.currentStep ?? r.current_step + 1), Math.max(0, count - 1));
      status = 'active';
    } else if (input.action === 'pause') {
      if (r.status !== 'active') fail('invalid_transition', 'Only an active workshop can be paused.');
      status = 'paused';
    } else if (input.action === 'resume') {
      if (r.status !== 'paused') fail('invalid_transition', 'Only a paused workshop can be resumed.');
      status = 'active';
    } else if (input.action === 'complete') {
      if (!['active', 'paused'].includes(r.status)) fail('workshop_not_active', 'Only an active workshop can be completed.');
      if (mine.joined_at === null) fail('not_joined', 'Accept the invitation before completing your side.');
      await run(c.env, 'UPDATE academy_workshop_participants SET completed_at=COALESCE(completed_at, ?) WHERE run_id=? AND user_id=?', now, r.id, c.get('userId'));
      const after = await all<{ completed_at: number | null; joined_at: number | null }>(c.env, 'SELECT completed_at, joined_at FROM academy_workshop_participants WHERE run_id=?', r.id);
      if (after.length >= 2 && after.every((p) => p.joined_at !== null && p.completed_at !== null)) status = 'completed';
    } else if (input.action === 'leave') {
      if (!['invited', 'active', 'paused'].includes(r.status)) fail('invalid_transition', 'This workshop has already ended.');
      await run(c.env, 'UPDATE academy_workshop_participants SET joined_at=NULL WHERE run_id=?', r.id);
      status = 'cancelled';
    }
    await run(c.env, 'UPDATE academy_workshop_runs SET status=?,current_step=?,revision=revision+1,updated_at=? WHERE id=? AND couple_id=?', status, step, now, r.id, r.couple_id);
    await publish(c.env, r.couple_id, 'academy.workshop.updated', c.get('userId'), { runId: r.id, revision: r.revision + 1, status, currentStep: step });
    if (status === 'completed') await track(c.env, 'academy_workshop_completed', c.get('userId'), r.couple_id);
    return c.json(await runView(c.env, c.get('userId'), r.id));
  });

  // Admin-only validation helper is registered in academy-admin.ts; this export is used there.
  return { runView };
}

/** Shared by Academy Studio: validate a workshop definition against live registries. */
export async function validateWorkshopForAdmin(env: Env, definition: unknown) {
  const charKeys = (await all<{ key: string }>(env, 'SELECT key FROM academy_characters')).map((r) => r.key);
  const envKeys = (await all<{ key: string }>(env, 'SELECT key FROM academy_environments')).map((r) => r.key);
  const sourceIds = (await all<{ id: string }>(env, 'SELECT id FROM academy_sources')).map((r) => r.id);
  // Fall back to the domain registries if the DB registry is empty in a minimal test env.
  const registries = {
    characterKeys: charKeys.length ? charKeys : CHARACTERS.map((c) => c.key),
    environmentKeys: envKeys.length ? envKeys : ENVIRONMENTS.map((e) => e.key),
    sourceIds: sourceIds.length ? sourceIds : ACADEMY_SOURCES.map((s) => s.id),
  };
  const def = definition as Parameters<typeof validateWorkshopDefinition>[0];
  if (!def || typeof def !== 'object' || !Array.isArray(def.steps)) {
    return { key: null, valid: false, errors: ['definition must be a workshop object with a steps array'], warnings: [] };
  }
  const result = validateWorkshopDefinition(def, registries);
  return { key: def.key ?? null, ...result };
}
