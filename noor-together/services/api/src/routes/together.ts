/** Together Time: synchronized lightweight couple sessions coordinated through D1 + the couple channel. */
import type { TogetherSession, TogetherSessionDetails, TogetherStep } from '@noor-together/types';
import { togetherActionSchema, togetherStartSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { coupleDate, notifySafe } from '../lib/connection';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody } from '../lib/http';
import { register } from '../lib/router';

const step = (key: string, title: string, prompt: string, placeholder = 'Share a few words…'): TogetherStep => ({ key, title, prompt, placeholder });

async function stepsFor(env: Env, coupleId: string, kind: string, title?: string): Promise<{ title: string; steps: TogetherStep[] }> {
  const template = await first<{ title: string; steps: string }>(env, "SELECT title,steps FROM deen_session_templates WHERE key=? AND status='published'", kind);
  if (template) {
    try {
      const parsed = JSON.parse(template.steps) as TogetherStep[];
      if (Array.isArray(parsed) && parsed.length && parsed.every((s) => s && typeof s.key === 'string' && typeof s.title === 'string' && typeof s.prompt === 'string')) {
        return { title: title || template.title, steps: parsed };
      }
    } catch {
      // Fall through to the built-in steps.
    }
  }
  switch (kind) {
    case 'daily_question': {
      const date = await coupleDate(env, coupleId);
      const daily = await first<{ text: string }>(env, 'SELECT q.text FROM daily_questions d JOIN questions q ON q.id=d.question_id WHERE d.couple_id=? AND d.local_date=? ORDER BY d.created_at DESC LIMIT 1', coupleId, date);
      return {
        title: title || "Today's question, together",
        steps: [
          step('read', 'Read today\'s question', daily?.text ?? 'Take a quiet moment to think of one question you would love to ask each other.'),
          step('think', 'A quiet minute', 'Each of you thinks privately for a moment.'),
          step('share', 'Share together', 'Take turns sharing what came to mind.', 'Share your thought…'),
          step('appreciate', 'Close with appreciation', 'Name one thing you appreciated in what your spouse shared.', 'Thank you for…'),
        ],
      };
    }
    case 'shared_reflection':
      return { title: title || 'A shared reflection', steps: [step('settle', 'Settle in', 'Take one slow breath together.'), step('reflect', 'Reflect', 'What is one thing you are carrying today?'), step('listen', 'Listen', 'Thank each other for sharing without fixing.'), step('close', 'Close gently', 'Share one word for how this moment felt.', 'One word…')] };
    case 'appreciation':
      return { title: title || 'A short appreciation', steps: [step('choose', 'Choose one thing', 'Think of something your spouse did recently that you noticed.'), step('write', 'Write it down', 'Put your appreciation into a sentence or two.', 'I appreciate…'), step('share', 'Share it aloud', 'Take turns reading your appreciation.'), step('receive', 'Receive it', 'Say a simple thank you and let it settle.')] };
    case 'plan_date':
      return { title: title || 'Plan a date together', steps: [step('idea', 'Pick an idea', 'Choose something realistic that you would both enjoy.'), step('when', 'Choose a time', 'Find a time that works for both of you.'), step('prepare', 'Small preparation', 'Decide what you need to prepare.'), step('look', 'Look forward', 'Say what you are most looking forward to.')] };
    case 'memories':
      return { title: title || 'Look through a memory', steps: [step('pick', 'Pick a memory', 'Choose one shared memory you would like to revisit.'), step('tell', 'Tell it', 'Describe the memory in your own words.'), step('notice', 'Notice a detail', 'Share a small detail you remember.'), step('keep', 'Keep it', 'Say why this memory matters to you.')] };
    case 'quiet_moment':
      return { title: title || 'A quiet moment together', steps: [step('arrive', 'Arrive', 'Put distractions aside for a few minutes.'), step('breathe', 'Breathe', 'Take three slow breaths together.'), step('word', 'One gentle word', 'Share one word you want to carry into the rest of the day.', 'Peace…'), step('thank', 'Thank you', 'Close with one sentence of gratitude.')] };
    default:
      return { title: title || 'A guided conversation', steps: [step('start', 'Begin gently', 'Take turns sharing one thing from your day.'), step('listen', 'Listen well', 'Ask one curious question about what your spouse shared.'), step('care', 'Offer care', 'Share one way you can support each other this week.'), step('thank', 'Close with gratitude', 'Thank each other for this moment together.', 'Thank you…')] };
  }
}

interface SessionRow {
  id: string; kind: string; title: string | null; steps: string; current_step: number; status: TogetherSession['status'];
  started_by: string; partner_id: string | null; version: number; started_at: number; accepted_at: number | null; completed_at: number | null; ended_at: number | null;
}
const toSession = (r: SessionRow): TogetherSession => ({
  id: r.id, kind: r.kind, title: r.title ?? 'Together Time', status: r.status, steps: JSON.parse(r.steps) as TogetherStep[],
  currentStep: r.current_step, startedBy: r.started_by, partnerId: r.partner_id ?? '', version: r.version,
  startedAt: r.started_at, acceptedAt: r.accepted_at, completedAt: r.completed_at, endedAt: r.ended_at,
});
const sessionSelect = 'SELECT id,kind,title,steps,current_step,status,started_by,partner_id,version,started_at,accepted_at,completed_at,ended_at FROM together_sessions';

async function details(env: Env, coupleId: string, id: string, userId: string): Promise<TogetherSessionDetails | null> {
  const row = await first<SessionRow>(env, `${sessionSelect} WHERE id=? AND couple_id=?`, id, coupleId);
  if (!row) return null;
  const session = toSession(row);
  const responses = await all<{ step: number | null; user_id: string | null; response: string | null; created_at: number }>(env,
    "SELECT step,user_id,response,created_at FROM together_session_events WHERE session_id=? AND action='response' AND response IS NOT NULL ORDER BY created_at", id);
  return { ...session, isInviter: row.started_by === userId, isMyTurn: session.status === 'active' && row.started_by !== userId, responses: responses.map((r) => ({ step: r.step ?? 0, userId: r.user_id ?? '', response: r.response ?? '', createdAt: r.created_at })) };
}

export function togetherRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/together/sessions/active', summary: 'Current Together Time invitation or session', auth: 'paired' }, requireUser, requireCouple(true), async (c) => {
    const row = await first<{ id: string }>(c.env, "SELECT id FROM together_sessions WHERE couple_id=? AND status IN ('invited','active') ORDER BY updated_at DESC LIMIT 1", c.get('coupleId'));
    return c.json({ session: row ? await details(c.env, c.get('coupleId'), row.id, c.get('userId')) : null });
  });

  register(app, { method: 'get', path: '/together/sessions', summary: 'Recent Together Time sessions', auth: 'paired' }, requireUser, requireCouple(true), async (c) => {
    const rows = await all<SessionRow>(c.env, `${sessionSelect} WHERE couple_id=? ORDER BY updated_at DESC LIMIT 12`, c.get('coupleId'));
    return c.json({ items: rows.map(toSession) });
  });

  register(app, { method: 'post', path: '/together/sessions', summary: 'Invite your spouse to a Together Time session', auth: 'paired', body: togetherStartSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, togetherStartSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const existing = await first<{ id: string }>(c.env, "SELECT id FROM together_sessions WHERE couple_id=? AND status IN ('invited','active') ORDER BY updated_at DESC LIMIT 1", coupleId);
    if (existing) return c.json({ ...(await details(c.env, coupleId, existing.id, userId)), reused: true });
    const { title, steps } = await stepsFor(c.env, coupleId, input.kind, input.title);
    const id = uid();
    const now = Date.now();
    await run(c.env,
      "INSERT INTO together_sessions (id,couple_id,kind,title,steps,current_step,status,started_by,partner_id,version,started_at,updated_at) VALUES (?,?,?,?,?,0,'invited',?,?,0,?,?)",
      id, coupleId, input.kind, title, JSON.stringify(steps), userId, c.get('partnerId'), now, now);
    await run(c.env, "INSERT INTO together_session_events (id,session_id,user_id,action,created_at) VALUES (?,?,?,'invited',?)", uid(), id, userId, now);
    await track(c.env, 'together_session_started', userId, coupleId);
    await notifySafe(c.env, { userId: c.get('partnerId'), coupleId, category: 'together', route: '/connect/together' });
    await publish(c.env, coupleId, 'together.updated', userId, { sessionId: id, version: 0 });
    return c.json(await details(c.env, coupleId, id, userId), 201);
  });

  register(app, { method: 'get', path: '/together/sessions/:id', summary: 'Reconnect to a Together Time session', auth: 'paired' }, requireUser, requireCouple(true), async (c) => {
    const d = await details(c.env, c.get('coupleId'), c.req.param('id')!, c.get('userId'));
    if (!d) throw notFound();
    return c.json(d);
  });

  register(app, { method: 'post', path: '/together/sessions/:id/action', summary: 'Accept, decline, advance, complete or leave a session (optimistic version check)', auth: 'paired', body: togetherActionSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, togetherActionSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const row = await first<SessionRow>(c.env, `${sessionSelect} WHERE id=? AND couple_id=?`, id, coupleId);
    if (!row) throw notFound();
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'The session moved on. Reconnecting…');
    const now = Date.now();
    const partnerId = row.partner_id;
    if (input.action === 'accept') {
      if (row.status !== 'invited') throw new ApiError(409, 'invalid_state', 'This invitation is no longer open');
      if (userId !== partnerId) throw new ApiError(403, 'forbidden', 'Only the invited spouse can accept');
      await run(c.env, "UPDATE together_sessions SET status='active', accepted_at=?, version=version+1, updated_at=? WHERE id=? AND version=?", now, now, id, row.version);
    } else if (input.action === 'decline') {
      if (row.status !== 'invited' || userId !== partnerId) throw new ApiError(403, 'forbidden', 'Only the invited spouse can decline an invitation');
      await run(c.env, "UPDATE together_sessions SET status='declined', ended_at=?, version=version+1, updated_at=? WHERE id=?", now, now, id);
    } else if (input.action === 'advance' || input.action === 'complete') {
      if (row.status !== 'active') throw new ApiError(409, 'invalid_state', 'Session is not active');
      const steps = JSON.parse(row.steps) as TogetherStep[];
      if (input.response?.trim()) {
        await run(c.env, "INSERT INTO together_session_events (id,session_id,user_id,action,step,response,created_at) VALUES (?,?,?,'response',?,?,?)", uid(), id, userId, row.current_step, input.response.trim(), now);
      }
      const finishing = input.action === 'complete' || row.current_step >= steps.length - 1;
      if (finishing) {
        await run(c.env, "UPDATE together_sessions SET status='completed', completed_at=?, version=version+1, updated_at=? WHERE id=?", now, now, id);
        await track(c.env, 'together_session_completed', userId, coupleId);
        await publish(c.env, coupleId, 'together.updated', userId, { sessionId: id, version: row.version + 1, completed: true });
      } else {
        await run(c.env, "UPDATE together_sessions SET current_step=current_step+1, version=version+1, updated_at=? WHERE id=?", now, id);
      }
    } else if (input.action === 'leave' || input.action === 'restart') {
      if (input.action === 'restart') {
        if (row.status !== 'completed' && row.status !== 'cancelled' && row.status !== 'declined') throw new ApiError(409, 'invalid_state', 'Finish or leave the current session first');
        const { title, steps } = await stepsFor(c.env, coupleId, row.kind, row.title ?? undefined);
        const newId = uid();
        await run(c.env, "UPDATE together_sessions SET status=CASE WHEN status IN ('invited','active') THEN 'cancelled' ELSE status END, ended_at=COALESCE(ended_at,?), updated_at=? WHERE id=?", now, now, id);
        await run(c.env, "INSERT INTO together_sessions (id,couple_id,kind,title,steps,current_step,status,started_by,partner_id,version,started_at,updated_at) VALUES (?,?,?,?,?,0,'invited',?,?,0,?,?)", newId, coupleId, row.kind, title, JSON.stringify(steps), userId, partnerId, now, now);
        await notifySafe(c.env, { userId: partnerId, coupleId, category: 'together', route: '/connect/together' });
        await publish(c.env, coupleId, 'together.updated', userId, { sessionId: newId, version: 0 });
        return c.json(await details(c.env, coupleId, newId, userId), 201);
      }
      if (!['invited', 'active'].includes(row.status)) throw new ApiError(409, 'invalid_state', 'Nothing to leave');
      await run(c.env, "UPDATE together_sessions SET status='cancelled', ended_at=?, version=version+1, updated_at=? WHERE id=?", now, now, id);
    }
    await publish(c.env, coupleId, 'together.updated', userId, { sessionId: id, version: row.version + 1 });
    return c.json(await details(c.env, coupleId, id, userId));
  });
}

export { step as togetherStep };
