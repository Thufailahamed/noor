import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { users } from './core';

const createdAt = () => integer('created_at', { mode: 'number' }).notNull();
const updatedAt = () => integer('updated_at', { mode: 'number' }).notNull();

export const aiConversations = sqliteTable(
  'ai_conversations',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull().default('New conversation'),
    personalityId: text('personality_id').notNull().default('maryam'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('ai_conversations_user_idx').on(table.userId, table.updatedAt)],
);

export const aiMessages = sqliteTable(
  'ai_messages',
  {
    id: text('id').primaryKey(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => aiConversations.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['user', 'assistant', 'system'] }).notNull(),
    content: text('content').notNull(),
    structuredPayload: text('structured_payload', { mode: 'json' }).$type<unknown>(),
    provider: text('provider'),
    model: text('model'),
    isDemonstration: integer('is_demonstration', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
  },
  (table) => [index('ai_messages_conversation_idx').on(table.conversationId, table.createdAt)],
);

export const aiUsage = sqliteTable(
  'ai_usage',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    feature: text('feature').notNull(),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    imageCount: integer('image_count').notNull().default(0),
    estimatedCostMicros: integer('estimated_cost_micros').notNull().default(0),
    latencyMs: integer('latency_ms').notNull().default(0),
    requestStatus: text('request_status').notNull().default('success'),
    requestId: text('request_id'),
    createdAt: createdAt(),
  },
  (table) => [index('ai_usage_user_created_idx').on(table.userId, table.createdAt)],
);

export const subscriptions = sqliteTable(
  'subscriptions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    plan: text('plan', { enum: ['free', 'monthly', 'annual', 'ramadan_pass'] }).notNull().default('free'),
    status: text('status', { enum: ['active', 'trialing', 'canceled', 'expired', 'past_due'] })
      .notNull()
      .default('active'),
    provider: text('provider', { enum: ['demo', 'app_store', 'play_store', 'stripe'] }).notNull().default('demo'),
    providerSubscriptionId: text('provider_subscription_id'),
    currentPeriodStart: integer('current_period_start', { mode: 'number' }),
    currentPeriodEnd: integer('current_period_end', { mode: 'number' }),
    autoRenew: integer('auto_renew', { mode: 'boolean' }).notNull().default(false),
    priceCents: integer('price_cents').notNull().default(0),
    currency: text('currency').notNull().default('USD'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('subscriptions_user_status_idx').on(table.userId, table.status),
    uniqueIndex('subscriptions_provider_id_unique').on(table.provider, table.providerSubscriptionId),
  ],
);

export const entitlements = sqliteTable(
  'entitlements',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    feature: text('feature').notNull(),
    source: text('source').notNull().default('demo'),
    active: integer('active', { mode: 'boolean' }).notNull().default(false),
    expiresAt: integer('expires_at', { mode: 'number' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex('entitlements_user_feature_unique').on(table.userId, table.feature)],
);

export const subscriptionEvents = sqliteTable(
  'subscription_events',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    subscriptionId: text('subscription_id').references(() => subscriptions.id, { onDelete: 'set null' }),
    eventType: text('event_type').notNull(),
    payloadJson: text('payload_json', { mode: 'json' }).$type<unknown>(),
    createdAt: createdAt(),
  },
  (table) => [index('subscription_events_user_idx').on(table.userId, table.createdAt)],
);
