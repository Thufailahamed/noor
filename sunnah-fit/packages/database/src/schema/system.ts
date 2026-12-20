import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { users } from './core';

const createdAt = () => integer('created_at', { mode: 'number' }).notNull();
const updatedAt = () => integer('updated_at', { mode: 'number' }).notNull();

export const notifications = sqliteTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body').notNull(),
    category: text('category', {
      enum: ['workout', 'nutrition', 'hydration', 'prayer', 'ramadan', 'system'],
    }).notNull(),
    scheduledFor: integer('scheduled_for', { mode: 'number' }),
    readAt: integer('read_at', { mode: 'number' }),
    createdAt: createdAt(),
  },
  (table) => [index('notifications_user_created_idx').on(table.userId, table.createdAt)],
);

export const deviceTokens = sqliteTable(
  'device_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    platform: text('platform', { enum: ['ios', 'android', 'web'] }).notNull(),
    tokenHash: text('token_hash').notNull(),
    lastSeenAt: integer('last_seen_at', { mode: 'number' }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('device_tokens_token_hash_unique').on(table.tokenHash),
    index('device_tokens_user_idx').on(table.userId),
  ],
);

export const achievements = sqliteTable(
  'achievements',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    icon: text('icon').notNull(),
    category: text('category', {
      enum: ['fitness', 'nutrition', 'hydration', 'consistency', 'ramadan', 'records'],
    }).notNull(),
    threshold: integer('threshold').notNull().default(1),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex('achievements_slug_unique').on(table.slug)],
);

export const userAchievements = sqliteTable(
  'user_achievements',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    achievementId: text('achievement_id')
      .notNull()
      .references(() => achievements.id, { onDelete: 'cascade' }),
    progress: integer('progress').notNull().default(0),
    unlockedAt: integer('unlocked_at', { mode: 'number' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex('user_achievements_unique').on(table.userId, table.achievementId)],
);

export const auditLogs = sqliteTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    actorUserId: text('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    actorRole: text('actor_role'),
    action: text('action').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id'),
    metadataJson: text('metadata_json', { mode: 'json' }).$type<unknown>(),
    createdAt: createdAt(),
  },
  (table) => [
    index('audit_logs_actor_idx').on(table.actorUserId, table.createdAt),
    index('audit_logs_resource_idx').on(table.resourceType, table.resourceId),
  ],
);
