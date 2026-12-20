/**
 * Couple games. The engine (`@noor-together/game-engine`) owns the rules; this file owns who may
 * do what, persistence, concurrency, rewards and events. State changes only through `submit`.
 */
import { gameKeys } from '@noor-together/types';
import { GameError, getGame, roundStrokes, listGames, restore, rewardFor, serialize, startSession, submit, viewOf, type GameSession, type GameDefinition, type Pair, type PlayMode } from '@noor-together/game-engine';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { notifySafe } from '../lib/connection';
import { all, first, isUnique, run, stmt, track, uid } from '../lib/db';
import { ApiError, notFound, readBody } from '../lib/http';
import { register } from '../lib/router';

const TTL: Record<PlayMode, number> = { sync: 2 * 3_600_000, async: 7 * 86_400_000 };
const OPEN = ['invited', 'lobby', 'active'] as const;

interface Row {
  id: string; couple_id: string; game_key: string; game_version: number; mode: PlayMode; status: string; config: string; seed: number;
  state: string; seq: number; started_by: string; rematch_of: string | null; expires_at: number; started_at: number | null; completed_at: number | null; updated_at: number;
}
const columns = 'id,couple_id,game_key,game_version,mode,status,config,seed,state,seq,started_by,rematch_of,expires_at,started_at,completed_at,updated_at';

const createSchema = z.object({ gameKey: z.string().max(40), mode: z.enum(['sync', 'async']), config: z.record(z.string(), z.unknown()).optional() });
const readySchema = z.object({ ready: z.boolean() });
const actionSchema = z.object({ clientActionId: z.string().regex(/^[\w-]{8,64}$/), baseSeq: z.number().int().min(0).optional(), action: z.record(z.string(), z.unknown()) });

const gameOr404 = (key: string) => { const g = getGame(key); if (!g) throw notFound(); return g; };

async function loadRow(env: Env, coupleId: string, id: string): Promise<Row> {
  // Couple scoping in SQL: a session id from another couple is indistinguishable from a missing one.
  const row = await first<Row>(env, `SELECT ${columns} FROM game_sessions WHERE id=? AND couple_id=?`, id, coupleId);
  if (!row) throw notFound();
  if ((OPEN as readonly string[]).includes(row.status) && row.expires_at < Date.now()) {
    await run(env, "UPDATE game_sessions SET status='expired', updated_at=? WHERE id=? AND status IN ('invited','lobby','active')", Date.now(), id);
    return { ...row, status: 'expired' };
  }
  return row;
}

const engineSession = (row: Row, players: Pair): GameSession => restore({ id: row.id, gameKey: row.game_key, gameVersion: row.game_version, mode: row.mode, players, config: JSON.parse(row.config), seed: row.seed, seq: row.seq }, row.state);

async function playersOf(env: Env, id: string, startedBy: string): Promise<{ players: Pair; ready: Record<string, boolean> }> {
  const rows = await all<{ user_id: string; ready: number }>(env, 'SELECT user_id,ready FROM game_participants WHERE session_id=?', id);
  const other = rows.find((r) => r.user_id !== startedBy);
  if (rows.length !== 2 || !other) throw new ApiError(500, 'internal_error', 'Session is incomplete');
  return { players: [startedBy, other.user_id], ready: Object.fromEntries(rows.map((r) => [r.user_id, !!r.ready])) };
}

async function present(env: Env, row: Row, userId: string) {
  const { players, ready } = await playersOf(env, row.id, row.started_by);
  const def = getGame(row.game_key);
  const base = {
    id: row.id, gameKey: row.game_key, mode: row.mode, status: row.status, seq: row.seq, startedBy: row.started_by, rematchOf: row.rematch_of,
    expiresAt: row.expires_at, config: JSON.parse(row.config) as unknown, players: players.map((p) => ({ userId: p, ready: ready[p] ?? false })), me: userId,
  };
  const live = row.status === 'active' || row.status === 'completed';
  const result = row.status === 'completed' ? await first<{ scores: string; cooperative: number; rounds: number; highlights: string; coins: number; xp: number }>(env, 'SELECT scores,cooperative,rounds,highlights,coins,xp FROM game_results WHERE session_id=?', row.id) : null;
  return {
    ...base,
    view: live && def ? viewOf(def, engineSession(row, players), userId) : null,
    yourTurn: row.status === 'active' && def ? [null, userId].includes(def.turn(JSON.parse(row.state))) : false,
    result: result ? { scores: JSON.parse(result.scores) as Record<string, number>, cooperative: !!result.cooperative, rounds: result.rounds, highlights: JSON.parse(result.highlights) as string[], reward: { coins: result.coins, xp: result.xp } } : null,
  };
}

const emit = (c: { env: Env }, coupleId: string, actor: string, row: { id: string; seq: number; status: string }) =>
  publish(c.env, coupleId, 'game.updated', actor, { sessionId: row.id, seq: row.seq, status: row.status });

const fromEngine = (code: string, message: string): ApiError =>
  new ApiError(code === 'not_a_player' ? 403 : code === 'invalid_action' ? 400 : 409, code, message);

export function gameRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/games', summary: 'Game catalog', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const status = new Map((await all<{ key: string; status: string }>(c.env, 'SELECT key,status FROM game_definitions')).map((r) => [r.key, r.status]));
    const live = new Map(listGames().map((g) => [g.key, g]));
    return c.json({ items: gameKeys.map((key) => {
      const info = live.get(key);
      // A game is playable only when its rules are implemented AND it has not been switched off.
      return info ? { ...info, available: status.get(key) === 'live' } : { key, available: false, planned: true };
    }) });
  });

  register(app, { method: 'get', path: '/games/sessions', summary: 'Open and recent game sessions', auth: 'paired' }, requireUser, requireCouple(true), async (c) => {
    const coupleId = c.get('coupleId');
    const now = Date.now();
    // Recent history must never displace an older active game from the resume list.
    const [open, history] = await Promise.all([
      all<Row>(c.env, `SELECT ${columns} FROM game_sessions WHERE couple_id=? AND status IN ('invited','lobby','active') AND expires_at>=? ORDER BY updated_at DESC`, coupleId, now),
      all<Row>(c.env, `SELECT ${columns} FROM game_sessions WHERE couple_id=? AND (status NOT IN ('invited','lobby','active') OR expires_at<?) ORDER BY updated_at DESC LIMIT 30`, coupleId, now),
    ]);
    const brief = (r: Row) => ({ id: r.id, gameKey: r.game_key, mode: r.mode, status: (OPEN as readonly string[]).includes(r.status) && r.expires_at < now ? 'expired' : r.status, seq: r.seq, startedBy: r.started_by, updatedAt: r.updated_at, expiresAt: r.expires_at });
    return c.json({ open: open.map(brief), history: history.map(brief) });
  });

  register(app, { method: 'get', path: '/games/achievements', summary: 'Private game collection and completion milestones', auth: 'paired' }, requireUser, requireCouple(true), async (c) => {
    const rows = await all<{ game_key: string; count: number; last_completed: number }>(c.env, "SELECT game_key, COUNT(*) AS count, MAX(completed_at) AS last_completed FROM game_sessions WHERE couple_id=? AND status='completed' GROUP BY game_key", c.get('coupleId'));
    const total = rows.reduce((n, row) => n + row.count, 0);
    const milestones = [
      { key: 'first-game', title: 'First game together', description: 'Complete your first game.', earned: total >= 1 },
      { key: 'five-games', title: 'Playtime regulars', description: 'Complete five game sessions.', earned: total >= 5 },
      { key: 'ten-games', title: 'Cozy game nights', description: 'Complete ten game sessions.', earned: total >= 10 },
      { key: 'explorers', title: 'Game explorers', description: 'Complete five different games.', earned: rows.length >= 5 },
      { key: 'collection', title: 'Game collection', description: 'Complete all available games.', earned: rows.length >= listGames().length },
    ];
    return c.json({ total, games: rows.map(r => ({ key: r.game_key, completed: r.count, lastCompleted: r.last_completed })), milestones });
  });

  register(app, { method: 'post', path: '/games/sessions', summary: 'Invite your spouse to a game', auth: 'paired', body: createSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, createSchema);
    const def = gameOr404(input.gameKey);
    const availability = await first<{ status: string }>(c.env, 'SELECT status FROM game_definitions WHERE key=?', def.info.key);
    if (availability?.status !== 'live') throw new ApiError(409, 'game_unavailable', 'This game is not available right now');
    return create(c.env, def, c.get('userId'), c.get('coupleId'), c.get('partnerId')!, input.mode, input.config ?? {}, null).then(async ({ row, created }) => {
      if (!created) return c.json({ error: { code: 'game_in_progress', message: 'You already have this game open', requestId: c.get('requestId') }, sessionId: row.id }, 409);
      await track(c.env, 'game_invitation_sent', c.get('userId'), c.get('coupleId'));
      await notifySafe(c.env, { userId: c.get('partnerId'), coupleId: c.get('coupleId'), category: 'game_invite', route: '/play' });
      await emit(c, c.get('coupleId'), c.get('userId'), row);
      return c.json(await present(c.env, row, c.get('userId')), 201);
    });
  });

  register(app, { method: 'get', path: '/games/sessions/:id', summary: 'Session snapshot for this player (also used for reconnection)', auth: 'paired' }, requireUser, requireCouple(true), async (c) => {
    return c.json(await present(c.env, await loadRow(c.env, c.get('coupleId'), c.req.param('id')!), c.get('userId')));
  });

  register(app, { method: 'get', path: '/games/sessions/:id/drawing/:round', summary: 'Strokes of a finished drawing round (saved drawings)', auth: 'paired' }, requireUser, requireCouple(true), async (c) => {
    const row = await loadRow(c.env, c.get('coupleId'), c.req.param('id')!);
    if (row.game_key !== 'drawing') throw notFound();
    const round = Number(c.req.param('round'));
    const strokes = Number.isInteger(round) ? roundStrokes(JSON.parse(row.state), round) : null;
    // A round still being drawn is served only inside the live view, never through this route.
    if (!strokes) throw notFound();
    return c.json({ round, strokes });
  });

  register(app, { method: 'post', path: '/games/sessions/:id/accept', summary: 'Accept a game invitation', auth: 'paired' }, requireUser, requireCouple(true), async (c) => {
    const row = await loadRow(c.env, c.get('coupleId'), c.req.param('id')!);
    if (row.status !== 'invited') throw new ApiError(409, 'invalid_state', 'This invitation is no longer open');
    if (row.started_by === c.get('userId')) throw new ApiError(403, 'forbidden', 'Your spouse needs to accept your invitation');
    await transition(c.env, row, 'lobby', 'invited');
    return respond(c, row);
  });

  register(app, { method: 'post', path: '/games/sessions/:id/decline', summary: 'Decline a game invitation. No penalty.', auth: 'paired' }, requireUser, requireCouple(true), async (c) => {
    const row = await loadRow(c.env, c.get('coupleId'), c.req.param('id')!);
    if (row.status !== 'invited') throw new ApiError(409, 'invalid_state', 'This invitation is no longer open');
    if (row.started_by === c.get('userId')) throw new ApiError(403, 'forbidden', 'Use cancel to withdraw your own invitation');
    await transition(c.env, row, 'declined', 'invited');
    return respond(c, row);
  });

  register(app, { method: 'post', path: '/games/sessions/:id/cancel', summary: 'Leave or cancel an unfinished game', auth: 'paired' }, requireUser, requireCouple(true), async (c) => {
    const row = await loadRow(c.env, c.get('coupleId'), c.req.param('id')!);
    if (!(OPEN as readonly string[]).includes(row.status)) throw new ApiError(409, 'invalid_state', 'This game is already over');
    await transition(c.env, row, 'cancelled', row.status);
    return respond(c, row);
  });

  register(app, { method: 'post', path: '/games/sessions/:id/ready', summary: 'Mark yourself ready. The game starts when both are ready.', auth: 'paired', body: readySchema }, requireUser, requireCouple(true), async (c) => {
    const { ready } = await readBody(c, readySchema);
    const userId = c.get('userId');
    const row = await loadRow(c.env, c.get('coupleId'), c.req.param('id')!);
    if (row.status !== 'lobby') throw new ApiError(409, 'invalid_state', 'The game is not in its lobby');
    await run(c.env, 'UPDATE game_participants SET ready=? WHERE session_id=? AND user_id=?', ready ? 1 : 0, row.id, userId);
    const { players, ready: flags } = await playersOf(c.env, row.id, row.started_by);
    if (players.every((p) => flags[p])) {
      const def = gameOr404(row.game_key);
      const session = startSession(def, { id: row.id, players, mode: row.mode, config: JSON.parse(row.config), seed: row.seed });
      const now = Date.now();
      const res = await run(c.env, "UPDATE game_sessions SET status='active', state=?, started_at=?, expires_at=?, updated_at=? WHERE id=? AND status='lobby'", serialize(session), now, now + TTL[row.mode], now, row.id);
      if (res.meta.changes) {
        await track(c.env, 'game_started', userId, c.get('coupleId'));
        return respond(c, row);
      }
    }
    return respond(c, row);
  });

  register(app, { method: 'post', path: '/games/sessions/:id/actions', summary: 'Submit a player action. Validated and applied on the server.', auth: 'paired', body: actionSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, actionSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    let row = await loadRow(c.env, coupleId, c.req.param('id')!);
    const def = gameOr404(row.game_key);
    for (let attempt = 0; attempt < 4; attempt++) {
      const seen = await first<{ seq: number }>(c.env, 'SELECT seq FROM game_actions WHERE session_id=? AND user_id=? AND client_action_id=?', row.id, userId, input.clientActionId);
      // A retry of an action that already landed is a success, not an error.
      if (seen) return c.json({ ...(await present(c.env, row, userId)), duplicate: true });
      if (row.status !== 'active') throw new ApiError(409, 'invalid_state', 'This game is not active');
      if (input.baseSeq !== undefined && input.baseSeq > row.seq) throw new ApiError(409, 'seq_ahead', 'Your copy is ahead of the server');
      const { players } = await playersOf(c.env, row.id, row.started_by);
      const session = engineSession(row, players);
      // Drawing batches and simultaneous games may legitimately share a snapshot.
      // A stale turn-based move must be reselected against the authoritative board.
      if (input.baseSeq !== undefined && input.baseSeq < row.seq && row.game_key !== 'drawing' && def.turn(session.state) !== null) {
        throw new ApiError(409, 'stale_game_state', 'The game has moved on. Please try again.');
      }
      const result = submit(def as GameDefinition, session, userId, input.action);
      if (!result.ok) {
        // With simultaneous play a stale client can hit a rule that its newer view would have avoided.
        throw fromEngine(result.code, result.message);
      }
      const now = Date.now();
      const next = result.session;
      const status = result.complete ? 'completed' : 'active';
      const guard = 'EXISTS (SELECT 1 FROM game_sessions WHERE id=? AND seq=?)';
      const batch = [
        stmt(c.env, `UPDATE game_sessions SET state=?, seq=?, status=?, completed_at=?, expires_at=?, updated_at=? WHERE id=? AND seq=? AND status='active'`,
          serialize(next), next.seq, status, result.complete ? now : null, now + TTL[row.mode], now, row.id, row.seq),
        stmt(c.env, `INSERT INTO game_actions (id,session_id,user_id,seq,client_action_id,type,created_at) SELECT ?,?,?,?,?,?,? WHERE ${guard}`,
          uid(), row.id, userId, next.seq, input.clientActionId, String(input.action.type ?? ''), now, row.id, next.seq),
      ];
      if (result.complete && result.outcome) {
        const cfg = await first<{ amount: number; daily_limit: number }>(c.env, "SELECT amount,daily_limit FROM reward_definitions WHERE key=? AND currency='coins'", `game.${def.info.key}.complete`);
        const dailyLimit = cfg?.daily_limit ?? 5;
        const grant = rewardFor(def.info, result.outcome, 0, cfg ? { coins: cfg.amount, dailyLimit } : undefined);
        const done = "EXISTS (SELECT 1 FROM game_sessions WHERE id=? AND seq=? AND status='completed')";
        // Evaluate the cap inside the same D1 batch that completes the game.
        // This serializes concurrent completions of different games for a couple.
        const eligible = "(SELECT COUNT(*) FROM game_results r JOIN game_sessions s ON s.id=r.session_id WHERE s.couple_id=? AND r.created_at>? AND (r.coins>0 OR r.xp>0)) < ?";
        const cutoff = now - 86_400_000;
        batch.push(
          stmt(c.env, `INSERT OR IGNORE INTO game_results (session_id,scores,cooperative,rounds,highlights,coins,xp,created_at)
            SELECT ?,?,?,?,?,CASE WHEN ${eligible} THEN ? ELSE 0 END,CASE WHEN ${eligible} THEN ? ELSE 0 END,? WHERE ${done}`,
            row.id, JSON.stringify(result.outcome.scores), result.outcome.cooperative ? 1 : 0, result.outcome.rounds, JSON.stringify(result.outcome.highlights),
            coupleId, cutoff, dailyLimit, grant.coins, coupleId, cutoff, dailyLimit, grant.xp, now, row.id, next.seq),
        );
        for (const currency of ['coins', 'xp'] as const) {
          // Read the amount chosen by the atomic cap check. The dedupe key protects retries.
          batch.push(stmt(c.env, `INSERT OR IGNORE INTO reward_transactions (id,couple_id,actor_id,currency,amount,reason,dedupe_key,created_at)
            SELECT ?,?,?,?,${currency},?,?,? FROM game_results WHERE session_id=? AND ${currency}>0 AND ${done}`,
            uid(), coupleId, null, currency, 'game.complete', `game:${row.id}:${currency}`, now, row.id, row.id, next.seq));
        }
        for (const p of players) batch.push(stmt(c.env, `UPDATE game_participants SET score=? WHERE session_id=? AND user_id=? AND ${done}`, result.outcome.scores[p] ?? 0, row.id, p, row.id, next.seq));
      }
      try {
        await c.env.DB.batch(batch);
      } catch (error) {
        if (isUnique(error, 'game_actions.session_id') || `${error}`.includes('UNIQUE')) {
          row = await loadRow(c.env, coupleId, row.id);
          continue;
        }
        throw error;
      }
      const fresh = await first<Row>(c.env, `SELECT ${columns} FROM game_sessions WHERE id=?`, row.id);
      if (fresh?.seq !== next.seq) { row = await loadRow(c.env, coupleId, row.id); continue; }
      if (result.complete) await track(c.env, 'game_completed', userId, coupleId);
      const turn = result.complete ? null : def.turn(next.state);
      if (turn && turn !== userId && row.mode === 'async') await notifySafe(c.env, { userId: turn, coupleId, category: 'game_turn', route: '/play' });
      await emit(c, coupleId, userId, fresh);
      return c.json(await present(c.env, fresh, userId));
    }
    throw new ApiError(409, 'seq_conflict', 'The game moved on. Reload and try again.');
  });

  register(app, { method: 'post', path: '/games/sessions/:id/rematch', summary: 'Start a rematch of a finished game', auth: 'paired' }, requireUser, requireCouple(true), async (c) => {
    const old = await loadRow(c.env, c.get('coupleId'), c.req.param('id')!);
    if (old.status !== 'completed') throw new ApiError(409, 'invalid_state', 'Only a finished game can be replayed');
    const { row, created } = await create(c.env, gameOr404(old.game_key), c.get('userId'), c.get('coupleId'), c.get('partnerId')!, old.mode, JSON.parse(old.config), old.id);
    if (!created) return c.json({ error: { code: 'game_in_progress', message: 'You already have this game open', requestId: c.get('requestId') }, sessionId: row.id }, 409);
    await track(c.env, 'game_replayed', c.get('userId'), c.get('coupleId'));
    await notifySafe(c.env, { userId: c.get('partnerId'), coupleId: c.get('coupleId'), category: 'game_invite', route: '/play' });
    await emit(c, c.get('coupleId'), c.get('userId'), row);
    return c.json(await present(c.env, row, c.get('userId')), 201);
  });
}

async function create(env: Env, def: GameDefinition, userId: string, coupleId: string, partnerId: string, mode: PlayMode, rawConfig: unknown, rematchOf: string | null): Promise<{ row: Row; created: boolean }> {
  if (!def.info.modes.includes(mode)) throw new ApiError(400, 'mode_unsupported', `${def.info.title} does not support ${mode} play`);
  let config: unknown;
  try { config = def.parseConfig(rawConfig); } catch (e) { if (e instanceof GameError) throw new ApiError(400, e.code, e.message); throw e; }
  const id = uid();
  const now = Date.now();
  const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
  try {
    await env.DB.batch([
      stmt(env, "INSERT INTO game_sessions (id,couple_id,game_key,game_version,mode,status,config,seed,started_by,rematch_of,expires_at,created_at,updated_at) VALUES (?,?,?,?,?,'invited',?,?,?,?,?,?,?)",
        id, coupleId, def.info.key, def.info.version, mode, JSON.stringify(config), seed, userId, rematchOf, now + TTL[mode], now, now),
      stmt(env, 'INSERT INTO game_participants (session_id,user_id,ready) VALUES (?,?,1)', id, userId),
      stmt(env, 'INSERT INTO game_participants (session_id,user_id,ready) VALUES (?,?,0)', id, partnerId),
    ]);
  } catch (error) {
    if (!`${error} ${(error as Error).cause ?? ''}`.includes('UNIQUE')) throw error;
    // Also covers an expired-but-unswept invitation: sweep it, then the caller may retry.
    await run(env, "UPDATE game_sessions SET status='expired', updated_at=? WHERE couple_id=? AND game_key=? AND status IN ('invited','lobby','active') AND expires_at<?", now, coupleId, def.info.key, now);
    const existing = await first<Row>(env, `SELECT ${columns} FROM game_sessions WHERE couple_id=? AND game_key=? AND status IN ('invited','lobby','active')`, coupleId, def.info.key);
    if (existing) return { row: existing, created: false };
    return create(env, def, userId, coupleId, partnerId, mode, rawConfig, rematchOf);
  }
  return { row: (await first<Row>(env, `SELECT ${columns} FROM game_sessions WHERE id=?`, id))!, created: true };
}

async function transition(env: Env, row: Row, to: string, from: string): Promise<void> {
  const res = await run(env, 'UPDATE game_sessions SET status=?, updated_at=? WHERE id=? AND status=?', to, Date.now(), row.id, from);
  if (!res.meta.changes) throw new ApiError(409, 'invalid_state', 'The game changed. Reload and try again.');
}

async function respond(c: Parameters<Parameters<typeof register>[2]>[0] & { env: Env }, row: Row) {
  const fresh = (await first<Row>(c.env, `SELECT ${columns} FROM game_sessions WHERE id=?`, row.id))!;
  await emit(c, row.couple_id, c.get('userId'), fresh);
  return c.json(await present(c.env, fresh, c.get('userId')));
}
