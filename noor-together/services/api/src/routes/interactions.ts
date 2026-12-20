import type { Appreciation, EmotionalInteraction, EmotionalInteractionDefinition } from '@noor-together/types';
import { appreciationSchema, interactionReactionSchema, interactionSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { ensureConversation, notifySafe, recordConnectionEvent } from '../lib/connection';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody } from '../lib/http';
import { register } from '../lib/router';

interface InteractionRow {
  id: string; sender_id: string; recipient_id: string | null; interaction_key: string; message: string | null;
  delivery_state: EmotionalInteraction['deliveryState']; seen_at: number | null; reaction: string | null; reacted_at: number | null;
  home_visible: number; created_at: number;
}
const toInteraction = (r: InteractionRow): EmotionalInteraction => ({
  id: r.id, senderId: r.sender_id, recipientId: r.recipient_id, interactionKey: r.interaction_key, message: r.message,
  deliveryState: r.delivery_state, seenAt: r.seen_at, reaction: r.reaction, reactedAt: r.reacted_at,
  homeVisible: Boolean(r.home_visible), createdAt: r.created_at,
});

export function interactionRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/interactions/definitions', summary: 'Instant emotional interactions and hug variations', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ key: string; name: string; description: string; illustration_key: string; accent: string; animation: string; category: string; home_object: string | null; position: number }>(c.env,
      'SELECT key,name,description,illustration_key,accent,animation,category,home_object,position FROM emotional_interaction_definitions WHERE active=1 ORDER BY position');
    return c.json({
      items: rows.map((r): EmotionalInteractionDefinition => ({
        key: r.key, name: r.name, description: r.description, illustrationKey: r.illustration_key, accent: r.accent,
        animation: r.animation, category: r.category, homeObject: r.home_object, position: r.position,
      })),
    });
  });

  register(app, { method: 'get', path: '/interactions', summary: 'Recent emotional interactions between spouses', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<InteractionRow>(c.env,
      `SELECT id,sender_id,recipient_id,interaction_key,message,delivery_state,seen_at,reaction,reacted_at,home_visible,created_at
       FROM emotional_interactions WHERE couple_id=? ORDER BY created_at DESC LIMIT 50`, c.get('coupleId'));
    return c.json({ items: rows.map(toInteraction) });
  });

  register(app, { method: 'post', path: '/interactions', summary: 'Send a hug or thinking-of-you gesture', auth: 'paired', body: interactionSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, interactionSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const partnerId = c.get('partnerId')!;
    const def = await first<{ key: string; name: string; home_object: string | null }>(c.env, 'SELECT key,name,home_object FROM emotional_interaction_definitions WHERE key=? AND active=1', input.interactionKey);
    if (!def) throw new ApiError(400, 'validation_failed', 'Unknown interaction');
    const recent = await first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM emotional_interactions WHERE sender_id=? AND created_at>?', userId, Date.now() - 60_000);
    if ((recent?.n ?? 0) >= 45) throw new ApiError(429, 'rate_limited', 'You have sent many gestures in a short time. Try again shortly.');
    const id = uid();
    const now = Date.now();
    await run(c.env,
      `INSERT INTO emotional_interactions (id,couple_id,sender_id,recipient_id,interaction_key,message,delivery_state,home_visible,created_at)
       VALUES (?,?,?,?,?,?,'sent',?,?)`,
      id, coupleId, userId, partnerId, def.key, input.message ?? null, input.homeVisible === false ? 0 : 1, now);
    await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'interaction_sent', refId: id, title: `Sent: ${def.name}` });
    await track(c.env, 'emotional_interaction_sent', userId, coupleId);
    await notifySafe(c.env, { userId: partnerId, coupleId, category: 'interaction', route: '/connect/send-love' });
    await publish(c.env, coupleId, 'interaction.received', userId, { interactionId: id, interactionKey: def.key, homeObject: def.home_object ?? '' });
    await publish(c.env, coupleId, 'home.gift', userId, { interactionId: id, interactionKey: def.key });
    return c.json(toInteraction({
      id, sender_id: userId, recipient_id: partnerId, interaction_key: def.key, message: input.message ?? null, delivery_state: 'sent',
      seen_at: null, reaction: null, reacted_at: null, home_visible: input.homeVisible === false ? 0 : 1, created_at: now,
    }), 201);
  });

  register(app, { method: 'post', path: '/interactions/:id/seen', summary: 'Mark a received gesture as seen', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const row = await first<InteractionRow>(c.env, 'SELECT id,sender_id,recipient_id,interaction_key,message,delivery_state,seen_at,reaction,reacted_at,home_visible,created_at FROM emotional_interactions WHERE id=? AND couple_id=?', id, coupleId);
    if (!row) throw notFound();
    if (row.recipient_id !== userId) throw new ApiError(403, 'forbidden', 'Only the recipient can open this gesture');
    if (row.seen_at === null) {
      await run(c.env, "UPDATE emotional_interactions SET delivery_state=CASE WHEN delivery_state='sent' THEN 'seen' ELSE delivery_state END, seen_at=? WHERE id=? AND seen_at IS NULL", Date.now(), id);
    }
    const fresh = (await first<InteractionRow>(c.env, 'SELECT id,sender_id,recipient_id,interaction_key,message,delivery_state,seen_at,reaction,reacted_at,home_visible,created_at FROM emotional_interactions WHERE id=?', id))!;
    return c.json(toInteraction(fresh));
  });

  register(app, { method: 'post', path: '/interactions/:id/reaction', summary: 'React to a received gesture', auth: 'couple', body: interactionReactionSchema }, requireUser, requireCouple(), async (c) => {
    const { reaction, message } = await readBody(c, interactionReactionSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const row = await first<InteractionRow>(c.env, 'SELECT id,sender_id,recipient_id,interaction_key,message,delivery_state,seen_at,reaction,reacted_at,home_visible,created_at FROM emotional_interactions WHERE id=? AND couple_id=?', id, coupleId);
    if (!row) throw notFound();
    if (row.recipient_id !== userId) throw new ApiError(403, 'forbidden', 'Only the recipient can react to this gesture');
    const now = Date.now();
    await run(c.env, "UPDATE emotional_interactions SET delivery_state='reacted', seen_at=COALESCE(seen_at,?), reaction=?, reacted_at=? WHERE id=?", now, reaction, now, id);
    await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'interaction_reacted', refId: id, title: 'Responded to a gesture' });
    if (message?.trim()) {
      // Optional note is delivered as a real chat message so the conversation stays in one place.
      const conv = await ensureConversation(c.env, coupleId);
      const mid = uid();
      await run(c.env, "INSERT INTO messages (id,conversation_id,couple_id,sender_id,kind,body,created_at,delivered_at) VALUES (?,?,?,?,'interaction',?,?,?)", mid, conv, coupleId, userId, message.trim(), now, now);
      await publish(c.env, coupleId, 'message.received', userId, { conversationId: conv, messageId: mid });
    }
    await notifySafe(c.env, { userId: row.sender_id, coupleId, category: 'connection', route: '/connect/send-love' });
    await publish(c.env, coupleId, 'interaction.received', userId, { interactionId: id, reaction });
    return c.json(toInteraction({ ...row, delivery_state: 'reacted', seen_at: row.seen_at ?? now, reaction, reacted_at: now }));
  });

  register(app, { method: 'get', path: '/appreciation/prompts', summary: 'Original appreciation prompt categories', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ key: string; category: string; text: string }>(c.env, 'SELECT key,category,text FROM appreciation_prompts WHERE active=1 ORDER BY position');
    return c.json({ items: rows });
  });

  register(app, { method: 'get', path: '/appreciations', summary: 'Shared appreciation timeline', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ id: string; author_id: string; recipient_id: string | null; prompt_key: string | null; body: string; card_key: string; created_at: number; saved_by_recipient_at: number | null; pinned_at: number | null }>(c.env,
      'SELECT id,author_id,recipient_id,prompt_key,body,card_key,created_at,saved_by_recipient_at,pinned_at FROM appreciations WHERE couple_id=? ORDER BY created_at DESC LIMIT 100', c.get('coupleId'));
    return c.json({
      items: rows.map((r): Appreciation => ({
        id: r.id, authorId: r.author_id, recipientId: r.recipient_id, promptKey: r.prompt_key, body: r.body,
        cardKey: r.card_key, createdAt: r.created_at, savedByRecipientAt: r.saved_by_recipient_at, pinnedAt: r.pinned_at,
      })),
    });
  });

  register(app, { method: 'post', path: '/appreciations', summary: 'Send an appreciation message', auth: 'couple', body: appreciationSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, appreciationSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    if (input.promptKey && !(await first(c.env, 'SELECT 1 AS ok FROM appreciation_prompts WHERE key=? AND active=1', input.promptKey))) {
      throw new ApiError(400, 'validation_failed', 'Choose an available prompt');
    }
    const id = uid();
    const now = Date.now();
    const partnerId = c.get('partnerId');
    const cardKey = input.cardKey?.slice(0, 40) || 'classic';
    await run(c.env,
      'INSERT INTO appreciations (id,couple_id,author_id,recipient_id,prompt_key,body,card_key,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
      id, coupleId, userId, partnerId, input.promptKey ?? null, input.body, cardKey, now, now);
    await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'appreciation_sent', refId: id, title: 'Shared an appreciation' });
    await track(c.env, 'appreciation_sent', userId, coupleId);
    await notifySafe(c.env, { userId: partnerId, coupleId, category: 'appreciation', route: '/connect/appreciations' });
    await publish(c.env, coupleId, 'appreciation.received', userId, { appreciationId: id });
    return c.json<Appreciation>({
      id, authorId: userId, recipientId: partnerId, promptKey: input.promptKey ?? null, body: input.body, cardKey, createdAt: now, savedByRecipientAt: null,
    }, 201);
  });

  register(app, { method: 'post', path: '/appreciations/:id/save', summary: 'Save a received appreciation', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const row = await first<{ id: string; author_id: string }>(c.env, 'SELECT id,author_id FROM appreciations WHERE id=? AND couple_id=?', id, coupleId);
    if (!row) throw notFound();
    const now = Date.now();
    await run(c.env, 'UPDATE appreciations SET saved_by_recipient_at=COALESCE(saved_by_recipient_at,?), updated_at=? WHERE id=?', now, now, id);
    await run(c.env, "INSERT OR IGNORE INTO connection_memories (id,couple_id,created_by,source_type,source_id,title,created_at) VALUES (?,?,?,'appreciation',?,?,?)",
      uid(), coupleId, c.get('userId'), id, 'A saved appreciation', now);
    await publish(c.env, coupleId, 'activity.created', c.get('userId'), { appreciationId: id });
    return c.json({ saved: true, savedAt: now });
  });

  const pinSchema = z.object({ pinned: z.boolean().default(true) });
  register(app, { method: 'post', path: '/appreciations/:id/pin', summary: 'Pin or unpin an appreciation on your private gratitude wall', auth: 'couple', body: pinSchema }, requireUser, requireCouple(), async (c) => {
    const body = await readBody(c, pinSchema);
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const row = await first<{ id: string }>(c.env, 'SELECT id FROM appreciations WHERE id=? AND couple_id=?', id, coupleId);
    if (!row) throw notFound();
    const now = body.pinned ? Date.now() : null;
    await run(c.env, 'UPDATE appreciations SET pinned_at=?, updated_at=? WHERE id=?', now, Date.now(), id);
    await publish(c.env, coupleId, 'studio.updated', c.get('userId'), { appreciationId: id, pinned: body.pinned });
    return c.json({ id, pinned: body.pinned, pinnedAt: now });
  });
}
