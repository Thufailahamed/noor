import { Hono } from 'hono';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { aiConversations, aiMessages, aiUsage } from '@sunnahfit/database';
import { COACH_PERSONALITIES, type AiCard, type AiMessage, type CoachPersonalityId } from '@sunnahfit/shared';
import { createUsageRecord, AiService } from '@sunnahfit/ai';
import { aiFoodAnalysisSchema, coachMessageSchema } from '@sunnahfit/validation';
import { created, ok, parseJson } from '../http';
import type { AppEnv } from '../env';
import { getDb, requireAuth } from '../auth';
import { buildCoachContext } from '../services/dashboard';

export const coachRoute = new Hono<AppEnv>();
coachRoute.use('*', requireAuth);

coachRoute.get('/personalities', (c) => ok(c, COACH_PERSONALITIES));

coachRoute.get('/conversations', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const conversations = await db
    .select()
    .from(aiConversations)
    .where(eq(aiConversations.userId, userId))
    .orderBy(desc(aiConversations.updatedAt))
    .limit(20)
    .all();
  const ids = conversations.map((conversation) => conversation.id);
  const messages = ids.length
    ? await db
        .select()
        .from(aiMessages)
        .where(inArray(aiMessages.conversationId, ids))
        .orderBy(asc(aiMessages.createdAt))
        .all()
    : [];
  return ok(
    c,
    conversations.map((conversation) => ({
      id: conversation.id,
      userId: conversation.userId,
      title: conversation.title,
      personalityId: conversation.personalityId as CoachPersonalityId,
      createdAt: new Date(conversation.createdAt).toISOString(),
      updatedAt: new Date(conversation.updatedAt).toISOString(),
      messages: messages
        .filter((message) => message.conversationId === conversation.id)
        .map((message) => ({
          id: message.id,
          conversationId: message.conversationId,
          role: message.role,
          content: message.content,
          card: (message.structuredPayload as AiCard | null) ?? undefined,
          createdAt: new Date(message.createdAt).toISOString(),
          isDemo: message.isDemonstration,
        })),
    })),
  );
});

coachRoute.post('/messages', async (c) => {
  const input = await parseJson(c, coachMessageSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const now = Date.now();
  let conversationId = input.conversationId;
  if (conversationId) {
    const existing = await db
      .select({ id: aiConversations.id })
      .from(aiConversations)
      .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, userId)))
      .limit(1)
      .all();
    if (!existing[0]) {
      conversationId = undefined;
    }
  }
  if (!conversationId) {
    conversationId = crypto.randomUUID();
    await db
      .insert(aiConversations)
      .values({
        id: conversationId,
        userId,
        title: input.message.slice(0, 60),
        personalityId: input.personalityId,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  } else {
    await db
      .update(aiConversations)
      .set({ personalityId: input.personalityId, updatedAt: now })
      .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, userId)))
      .run();
  }

  const userMessageId = crypto.randomUUID();
  await db
    .insert(aiMessages)
    .values({
      id: userMessageId,
      conversationId,
      role: 'user',
      content: input.message,
      structuredPayload: null,
      provider: null,
      model: null,
      isDemonstration: true,
      createdAt: now,
    })
    .run();

  const context = await buildCoachContext(db, userId);
  const service = new AiService({ requestId: c.get('requestId') });
  const reply = await service.coach({
    userId,
    conversationId,
    personalityId: input.personalityId,
    message: input.message,
    context,
  });
  const assistantId = crypto.randomUUID();
  const assistantAt = Date.now();
  await db
    .insert(aiMessages)
    .values({
      id: assistantId,
      conversationId,
      role: 'assistant',
      content: reply.content,
      structuredPayload: reply.card ?? null,
      provider: reply.provider,
      model: reply.model,
      isDemonstration: true,
      createdAt: assistantAt,
    })
    .run();
  await db
    .update(aiConversations)
    .set({ updatedAt: assistantAt })
    .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, userId)))
    .run();

  const usage = createUsageRecord({
    userId,
    feature: 'coach_chat',
    provider: reply.provider,
    model: reply.model,
    inputTokens: reply.usage?.inputTokens ?? 0,
    outputTokens: reply.usage?.outputTokens ?? 0,
    imageCount: 0,
    latencyMs: reply.usage?.latencyMs ?? 40,
    status: reply.usage?.status ?? 'blocked',
    requestId: c.get('requestId'),
  });
  await db
    .insert(aiUsage)
    .values({
      id: crypto.randomUUID(),
      userId,
      feature: usage.feature,
      provider: usage.provider,
      model: usage.model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      imageCount: usage.imageCount,
      estimatedCostMicros: usage.estimatedCostMicros,
      latencyMs: usage.latencyMs,
      requestStatus: usage.status,
      requestId: c.get('requestId'),
      createdAt: assistantAt,
    })
    .run();

  const replyMessage: AiMessage = {
    id: assistantId,
    conversationId,
    role: 'assistant',
    content: reply.content,
    card: reply.card,
    createdAt: new Date(assistantAt).toISOString(),
    isDemo: true,
  };
  return created(c, { conversationId, reply: replyMessage, card: reply.card });
});

export const aiRoute = new Hono<AppEnv>();
aiRoute.use('*', requireAuth);

aiRoute.post('/food-analysis', async (c) => {
  const input = await parseJson(c, aiFoodAnalysisSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const service = new AiService({ requestId: c.get('requestId') });
  const result = await service.analyzeFoodSample(input, userId);
  const now = Date.now();
  const usage = createUsageRecord({
    userId,
    feature: 'food_recognition',
    provider: result.provider,
    model: 'mock-coach-v1',
    inputTokens: 120,
    outputTokens: 160,
    imageCount: input.hasImage ? 1 : 0,
    latencyMs: 45,
    status: 'success',
    requestId: c.get('requestId'),
  });
  await db
    .insert(aiUsage)
    .values({
      id: crypto.randomUUID(),
      userId,
      feature: usage.feature,
      provider: usage.provider,
      model: usage.model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      imageCount: usage.imageCount,
      estimatedCostMicros: usage.estimatedCostMicros,
      latencyMs: usage.latencyMs,
      requestStatus: usage.status,
      requestId: c.get('requestId'),
      createdAt: now,
    })
    .run();
  return ok(c, result);
});

aiRoute.get('/usage', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const rows = await db
    .select({
      requests: sql<number>`count(*)`,
      inputTokens: sql<number>`coalesce(sum(${aiUsage.inputTokens}), 0)`,
      outputTokens: sql<number>`coalesce(sum(${aiUsage.outputTokens}), 0)`,
      imageCount: sql<number>`coalesce(sum(${aiUsage.imageCount}), 0)`,
      estimatedCostMicros: sql<number>`coalesce(sum(${aiUsage.estimatedCostMicros}), 0)`,
      averageLatencyMs: sql<number>`coalesce(avg(${aiUsage.latencyMs}), 0)`,
    })
    .from(aiUsage)
    .where(eq(aiUsage.userId, userId))
    .all();
  const row = rows[0];
  return ok(c, {
    requests: Number(row?.requests ?? 0),
    inputTokens: Number(row?.inputTokens ?? 0),
    outputTokens: Number(row?.outputTokens ?? 0),
    imageCount: Number(row?.imageCount ?? 0),
    estimatedCostMicros: Number(row?.estimatedCostMicros ?? 0),
    averageLatencyMs: Math.round(Number(row?.averageLatencyMs ?? 0)),
  });
});
