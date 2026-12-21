/**
 * D1 (SQLite) schema. IDs are UUID text. Timestamps are integer epoch milliseconds, UTC.
 * Canonical Quran text is deliberately not stored here.
 */
import { sql } from 'drizzle-orm';
import { check, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const id = () => text('id').primaryKey();
const createdAt = () => integer('created_at').notNull();
const updatedAt = () => integer('updated_at').notNull();
const userId = () =>
  text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' });

// Identity

export const users = sqliteTable(
  'users',
  {
    id: id(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    googleSubject: text('google_subject'),
    emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
    accountStatus: text('account_status', { enum: ['active', 'suspended'] }).notNull().default('active'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('users_email_unique').on(t.email),
    uniqueIndex('users_google_subject_unique').on(t.googleSubject),
  ],
);

export const googleAuthAttempts = sqliteTable(
  'google_auth_attempts',
  {
    state: text('state').primaryKey(),
    appChallenge: text('app_challenge').notNull(),
    googleVerifier: text('google_verifier'),
    subject: text('subject'),
    email: text('email'),
    expiresAt: integer('expires_at').notNull(),
  },
  (t) => [index('google_auth_attempts_expiry_idx').on(t.expiresAt)],
);

export const profiles = sqliteTable(
  'profiles',
  {
    id: id(),
    userId: userId(),
    displayName: text('display_name'),
    avatarKey: text('avatar_key'),
    preferredLanguage: text('preferred_language').notNull().default('en'),
    timezone: text('timezone').notNull().default('UTC'),
    createdAt: createdAt(),
  },
  (t) => [index('profiles_user_idx').on(t.userId)],
);

export const userPreferences = sqliteTable('user_preferences', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  arabicScript: text('arabic_script', { enum: ['uthmani', 'indopak'] }).notNull().default('uthmani'),
  translationLanguage: text('translation_language').notNull().default('en'),
  theme: text('theme', { enum: ['system', 'light', 'dark'] }).notNull().default('system'),
  dailyReadingTarget: integer('daily_reading_target').notNull().default(10),
  reminderSettings: text('reminder_settings', { mode: 'json' }),
  notificationPreferences: text('notification_preferences', { mode: 'json' }),
  updatedAt: updatedAt(),
});

export const sessions = sqliteTable(
  'sessions',
  {
    id: id(),
    userId: userId(),
    /** Rotations of one login share a family so that token reuse can revoke all of them. */
    familyId: text('family_id').notNull(),
    accessTokenHash: text('access_token_hash').notNull(),
    refreshTokenHash: text('refresh_token_hash').notNull(),
    accessExpiresAt: integer('access_expires_at').notNull(),
    refreshExpiresAt: integer('refresh_expires_at').notNull(),
    rotatedAt: integer('rotated_at'),
    revokedAt: integer('revoked_at'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('sessions_access_unique').on(t.accessTokenHash),
    uniqueIndex('sessions_refresh_unique').on(t.refreshTokenHash),
    index('sessions_user_idx').on(t.userId),
    index('sessions_family_idx').on(t.familyId),
  ],
);

export const devices = sqliteTable(
  'devices',
  {
    id: id(),
    userId: userId(),
    platform: text('platform', { enum: ['ios', 'android', 'web'] }).notNull(),
    pushToken: text('push_token'),
    lastActiveAt: integer('last_active_at').notNull(),
  },
  (t) => [index('devices_user_idx').on(t.userId), uniqueIndex('devices_push_unique').on(t.pushToken)],
);

// Quran content metadata

export const contentProviders = sqliteTable('content_providers', {
  id: id(),
  name: text('name').notNull(),
  providerType: text('provider_type').notNull(),
  baseUrl: text('base_url').notNull(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
});

export const contentSources = sqliteTable(
  'content_sources',
  {
    id: id(),
    providerId: text('provider_id')
      .notNull()
      .references(() => contentProviders.id),
    externalId: text('external_id').notNull(),
    contentType: text('content_type', { enum: ['quran_text', 'translation', 'tafsir', 'recitation', 'lesson'] }).notNull(),
    language: text('language').notNull(),
    license: text('license').notNull(),
    attribution: text('attribution').notNull(),
    version: text('version').notNull(),
    retrievedAt: integer('retrieved_at').notNull(),
    verificationStatus: text('verification_status', { enum: ['pending', 'approved', 'disabled'] })
      .notNull()
      .default('pending'),
  },
  (t) => [uniqueIndex('content_sources_unique').on(t.providerId, t.contentType, t.externalId, t.version)],
);

// Reader

export const bookmarks = sqliteTable(
  'bookmarks',
  {
    id: id(),
    userId: userId(),
    surahNumber: integer('surah_number').notNull(),
    ayahNumber: integer('ayah_number').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('bookmarks_user_ref_unique').on(t.userId, t.surahNumber, t.ayahNumber),
    index('bookmarks_user_created_idx').on(t.userId, t.createdAt),
    check('bookmarks_surah_range', sql`${t.surahNumber} between 1 and 114`),
  ],
);

export const bookmarkCollections = sqliteTable(
  'bookmark_collections',
  { id: id(), userId: userId(), name: text('name').notNull(), createdAt: createdAt() },
  (t) => [uniqueIndex('collections_user_name_unique').on(t.userId, t.name)],
);

export const collectionItems = sqliteTable(
  'collection_items',
  {
    collectionId: text('collection_id')
      .notNull()
      .references(() => bookmarkCollections.id, { onDelete: 'cascade' }),
    surahNumber: integer('surah_number').notNull(),
    ayahNumber: integer('ayah_number').notNull(),
  },
  (t) => [primaryKey({ columns: [t.collectionId, t.surahNumber, t.ayahNumber] })],
);

export const readingPositions = sqliteTable('reading_positions', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  surahNumber: integer('surah_number').notNull(),
  ayahNumber: integer('ayah_number').notNull(),
  mushafPage: integer('mushaf_page'),
  updatedAt: updatedAt(),
});

export const readingSessions = sqliteTable(
  'reading_sessions',
  {
    id: id(),
    userId: userId(),
    startSurah: integer('start_surah').notNull(),
    startAyah: integer('start_ayah').notNull(),
    endSurah: integer('end_surah').notNull(),
    endAyah: integer('end_ayah').notNull(),
    durationSeconds: integer('duration_seconds').notNull(),
    startedAt: integer('started_at').notNull(),
    endedAt: integer('ended_at').notNull(),
  },
  (t) => [index('reading_sessions_user_started_idx').on(t.userId, t.startedAt)],
);

export const userNotes = sqliteTable(
  'user_notes',
  {
    id: id(),
    userId: userId(),
    surahNumber: integer('surah_number').notNull(),
    ayahNumber: integer('ayah_number').notNull(),
    note: text('note').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('notes_user_ref_idx').on(t.userId, t.surahNumber, t.ayahNumber)],
);

// Circles: family or friend groups that share a khatam, or a Ramadan group challenge.
// Members see each other's portions and check-ins inside the circle only. There are no counts across
// circles, no rankings and no public listing: a circle is reached only through its invite code.

export const circles = sqliteTable(
  'circles',
  {
    id: id(),
    name: text('name').notNull(),
    /** khatam: the group splits the 30 juz. ramadan: the same, plus a daily check-in through Ramadan. */
    kind: text('kind', { enum: ['khatam', 'ramadan'] }).notNull(),
    /** Unambiguous characters only; replaced when the owner resets it, which stops the old link working. */
    inviteCode: text('invite_code').notNull(),
    /** For a Ramadan challenge: the Hijri year and its first and last day (YYYY-MM-DD), as the creator's app saw them. */
    hijriYear: integer('hijri_year'),
    startDay: text('start_day'),
    endDay: text('end_day'),
    /** Each full reading of the 30 juz is a round; a new round starts with every juz free again. */
    round: integer('round').notNull().default(1),
    roundsCompleted: integer('rounds_completed').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('circles_invite_unique').on(t.inviteCode)],
);

export const circleMembers = sqliteTable(
  'circle_members',
  {
    /** Opaque: other members see this ID, never the account's user ID or email. */
    id: id(),
    circleId: text('circle_id')
      .notNull()
      .references(() => circles.id, { onDelete: 'cascade' }),
    userId: userId(),
    /** The name shown to this circle only. */
    displayName: text('display_name').notNull(),
    role: text('role', { enum: ['owner', 'member'] }).notNull(),
    joinedAt: integer('joined_at').notNull(),
  },
  (t) => [
    uniqueIndex('circle_members_unique').on(t.circleId, t.userId),
    index('circle_members_user_idx').on(t.userId),
  ],
);

export const circleJuz = sqliteTable(
  'circle_juz',
  {
    circleId: text('circle_id')
      .notNull()
      .references(() => circles.id, { onDelete: 'cascade' }),
    round: integer('round').notNull(),
    juz: integer('juz').notNull(),
    /** Who took it. Cleared when they leave; a juz already read stays read. */
    memberId: text('member_id').references(() => circleMembers.id, { onDelete: 'set null' }),
    claimedAt: integer('claimed_at'),
    completedAt: integer('completed_at'),
  },
  (t) => [
    primaryKey({ columns: [t.circleId, t.round, t.juz] }),
    index('circle_juz_member_idx').on(t.memberId),
    check('circle_juz_range', sql`${t.juz} between 1 and 30`),
  ],
);

export const circleCheckins = sqliteTable(
  'circle_checkins',
  {
    circleId: text('circle_id')
      .notNull()
      .references(() => circles.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => circleMembers.id, { onDelete: 'cascade' }),
    /** The member's own calendar day, YYYY-MM-DD. Only the fact of a check-in is shared, never what was done. */
    day: text('day').notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.circleId, t.memberId, t.day] }), index('circle_checkins_day_idx').on(t.circleId, t.day)],
);

// Billing

export const subscriptionPlans = sqliteTable('subscription_plans', {
  id: id(),
  tier: text('tier', { enum: ['free', 'plus', 'premium', 'family'] }).notNull(),
  name: text('name').notNull(),
  billingPeriod: text('billing_period', { enum: ['none', 'month', 'year'] }).notNull(),
  referencePriceUsdCents: integer('reference_price_usd_cents').notNull(),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
});

export const entitlements = sqliteTable(
  'entitlements',
  { id: id(), code: text('code').notNull(), description: text('description').notNull() },
  (t) => [uniqueIndex('entitlements_code_unique').on(t.code)],
);

export const planEntitlements = sqliteTable(
  'plan_entitlements',
  {
    planId: text('plan_id')
      .notNull()
      .references(() => subscriptionPlans.id, { onDelete: 'cascade' }),
    entitlementId: text('entitlement_id')
      .notNull()
      .references(() => entitlements.id, { onDelete: 'cascade' }),
    /** Monthly quota or seat count. 1 means "enabled" for boolean features. */
    allowance: integer('allowance').notNull(),
  },
  (t) => [primaryKey({ columns: [t.planId, t.entitlementId] })],
);

export const subscriptions = sqliteTable(
  'subscriptions',
  {
    id: id(),
    userId: userId(),
    planId: text('plan_id')
      .notNull()
      .references(() => subscriptionPlans.id),
    provider: text('provider', { enum: ['apple', 'google'] }).notNull(),
    externalSubscriptionId: text('external_subscription_id').notNull(),
    status: text('status', { enum: ['active', 'grace', 'billing_retry', 'expired', 'refunded'] }).notNull(),
    autoRenew: integer('auto_renew', { mode: 'boolean' }).notNull().default(true),
    currentPeriodStart: integer('current_period_start').notNull(),
    currentPeriodEnd: integer('current_period_end').notNull(),
    graceEndsAt: integer('grace_ends_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('subscriptions_external_unique').on(t.provider, t.externalSubscriptionId),
    index('subscriptions_user_idx').on(t.userId),
  ],
);

export interface RevenueCatSubscription {
  planId: 'premium_month' | 'premium_year';
  provider: 'apple' | 'google' | 'test_store';
  status: 'active' | 'grace' | 'billing_retry' | 'expired';
  autoRenew: boolean;
  currentPeriodEnd: number;
  graceEndsAt: number | null;
}

export const revenueCatCustomers = sqliteTable('revenuecat_customers', {
  userId: userId().primaryKey(),
  items: text('items', { mode: 'json' }).$type<RevenueCatSubscription[]>().notNull(),
  checkedAt: integer('checked_at').notNull(),
});

export const purchases = sqliteTable(
  'purchases',
  {
    id: id(),
    // Financial records outlive the account, with the link to the person removed.
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    provider: text('provider', { enum: ['apple', 'google'] }).notNull(),
    externalTransactionId: text('external_transaction_id').notNull(),
    productId: text('product_id').notNull(),
    status: text('status', { enum: ['verified', 'refunded', 'revoked'] }).notNull(),
    verifiedAt: integer('verified_at').notNull(),
  },
  (t) => [uniqueIndex('purchases_external_unique').on(t.provider, t.externalTransactionId)],
);

export const subscriptionEvents = sqliteTable(
  'subscription_events',
  {
    id: id(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    provider: text('provider', { enum: ['apple', 'google'] }).notNull(),
    eventType: text('event_type').notNull(),
    /** Store notification ID. Unique, so a replayed webhook is a no-op. */
    eventReference: text('event_reference').notNull(),
    processedAt: integer('processed_at').notNull(),
  },
  (t) => [uniqueIndex('subscription_events_unique').on(t.provider, t.eventReference)],
);

export const usagePeriods = sqliteTable(
  'usage_periods',
  {
    userId: userId(),
    entitlementId: text('entitlement_id')
      .notNull()
      .references(() => entitlements.id),
    periodStart: integer('period_start').notNull(),
    periodEnd: integer('period_end').notNull(),
    usageCount: integer('usage_count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.entitlementId, t.periodStart] })],
);

// Audit

export const auditLogs = sqliteTable(
  'audit_logs',
  {
    id: id(),
    actorId: text('actor_id'),
    action: text('action').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id'),
    metadata: text('metadata', { mode: 'json' }),
    createdAt: createdAt(),
  },
  (t) => [index('audit_created_idx').on(t.createdAt), index('audit_actor_idx').on(t.actorId, t.createdAt)],
);

// Product analytics

/**
 * Anonymous usage events, for retention and feature use. Deliberately not linked to users: an install ID
 * (random, made on the device, reset by reinstalling) instead of a user ID, and no IP address, email, ayah
 * text or free text. Rows older than ANALYTICS_RETENTION_DAYS are deleted daily.
 */
export const analyticsEvents = sqliteTable(
  'analytics_events',
  {
    /** Client generated, so a retried batch is stored once. */
    id: id(),
    installId: text('install_id').notNull(),
    name: text('name').notNull(),
    /** Small flat object of allow-listed values (see @noor/validation eventSchema). */
    props: text('props', { mode: 'json' }),
    /** The device's local calendar day, YYYY-MM-DD, so retention follows the reader's own days. */
    day: text('day').notNull(),
    occurredAt: integer('occurred_at').notNull(),
    receivedAt: integer('received_at').notNull(),
    platform: text('platform', { enum: ['ios', 'android', 'web'] }).notNull(),
    appVersion: text('app_version').notNull(),
    language: text('language').notNull(),
  },
  (t) => [
    index('analytics_name_day_idx').on(t.name, t.day),
    index('analytics_install_day_idx').on(t.installId, t.day),
    index('analytics_received_idx').on(t.receivedAt),
  ],
);

// Progress sync

/**
 * The reader's progress, one row per record: a Hifz ayah, a khatam plan, a day's activity, the ayahs read in
 * a surah, a fast, a milestone, the goals. The app merges; the server only stores and refuses stale writes.
 * `version` comes from one counter per user, so "changes since N" is a single query, and a write must name
 * the version it replaces. Deleted records stay as tombstones (data null) so other devices learn of them.
 */
export const progressRecords = sqliteTable(
  'progress_records',
  {
    userId: userId(),
    kind: text('kind', { enum: ['hifz', 'plan', 'day', 'read', 'fast', 'milestone', 'goals'] }).notNull(),
    key: text('key').notNull(),
    data: text('data', { mode: 'json' }),
    version: integer('version').notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.kind, t.key] }),
    index('progress_user_version_idx').on(t.userId, t.version),
  ],
);

export const immersiveAssetLicenses = sqliteTable('immersive_asset_licenses', {
  id: id(),
  source: text('source').notNull(),
  creator: text('creator').notNull(),
  license: text('license').notNull(),
  attribution: text('attribution').notNull(),
  acquiredAt: integer('acquired_at').notNull(),
  verifiedAt: integer('verified_at'),
  commercial: integer('commercial', { mode: 'boolean' }).notNull().default(false),
  redistribution: integer('redistribution', { mode: 'boolean' }).notNull().default(false),
});

const reviewStates = ['draft', 'review', 'approved', 'published', 'archived'] as const;

export const immersiveThemes = sqliteTable('immersive_themes', {
  id: id(),
  name: text('name').notNull(),
  collection: text('collection').notNull(),
  state: text('state', { enum: reviewStates }).notNull().default('draft'),
  premium: integer('premium', { mode: 'boolean' }).notNull().default(false),
  featured: integer('featured', { mode: 'boolean' }).notNull().default(false),
  publishedAt: integer('published_at'),
}, (t) => [index('immersive_themes_public_idx').on(t.state, t.publishedAt)]);

export const immersiveAssets = sqliteTable('immersive_theme_assets', {
  id: id(),
  themeId: text('theme_id').notNull().references(() => immersiveThemes.id, { onDelete: 'cascade' }),
  licenseId: text('license_id').notNull().references(() => immersiveAssetLicenses.id),
  objectKey: text('object_key').notNull(),
  kind: text('kind', { enum: ['poster', 'loop-720', 'loop-1080'] }).notNull(),
  mime: text('mime', { enum: ['image/webp', 'image/jpeg', 'image/png', 'video/mp4'] }).notNull(),
  sha256: text('sha256').notNull(),
  bytes: integer('bytes').notNull(),
  silentVerifiedAt: integer('silent_verified_at'),
}, (t) => [
  uniqueIndex('immersive_asset_variant_idx').on(t.themeId, t.kind),
  uniqueIndex('immersive_asset_object_idx').on(t.objectKey),
  check('immersive_asset_bytes_check', sql`${t.bytes} BETWEEN 1 AND 20000000`),
]);

export const immersiveTopics = sqliteTable('immersive_topics', {
  id: id(),
  title: text('title').notNull(),
  language: text('language').notNull(),
  state: text('state', { enum: reviewStates }).notNull().default('draft'),
  /** Private approval evidence. Never returned to the app. */
  reviewedBy: text('reviewed_by'),
  reviewedAt: integer('reviewed_at'),
  reviewReference: text('review_reference'),
}, (t) => [index('immersive_topics_public_idx').on(t.state, t.language)]);

export const immersiveTopicPassages = sqliteTable('immersive_topic_passages', {
  topicId: text('topic_id').notNull().references(() => immersiveTopics.id, { onDelete: 'cascade' }),
  ordinal: integer('ordinal').notNull(),
  surah: integer('surah').notNull(),
  from: integer('from_ayah').notNull(),
  to: integer('to_ayah').notNull(),
}, (t) => [
  primaryKey({ columns: [t.topicId, t.ordinal] }),
  check('immersive_topic_passage_check', sql`${t.surah} BETWEEN 1 AND 114 AND ${t.from} BETWEEN 1 AND ${t.to} AND ${t.to} <= 286`),
]);

/** Grants refer to exact recordings and pack versions, with evidence in the shared license registry. */
export const studioRecitationGrants = sqliteTable('immersive_studio_recitation_grants', {
  reciter: integer('reciter').notNull(),
  surah: integer('surah').notNull(),
  sha256: text('sha256').notNull(),
  bytes: integer('bytes').notNull(),
  licenseId: text('license_id').notNull().references(() => immersiveAssetLicenses.id),
}, (t) => [
  primaryKey({ columns: [t.reciter, t.surah] }),
  check('studio_recitation_size_check', sql`${t.bytes} BETWEEN 1 AND 50000000`),
  check('studio_recitation_reference_check', sql`${t.surah} BETWEEN 1 AND 114 AND ${t.reciter} > 0`),
]);

export const studioTranslationGrants = sqliteTable('immersive_studio_translation_grants', {
  translationKey: text('translation_key').notNull(),
  sha256: text('sha256').notNull(),
  licenseId: text('license_id').notNull().references(() => immersiveAssetLicenses.id),
}, (t) => [primaryKey({ columns: [t.translationKey, t.sha256] })]);

export const immersiveUserPreferences = sqliteTable('immersive_user_preferences', {
  userId: text('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  preferences: text('preferences').notNull(),
  updatedAt: updatedAt(),
});

// NOOR Wave presence (Phase 4)

/**
 * Anonymous participation identities: one per app install that has chosen to join a public session. Holds no
 * session, wave, place or time of worship. `user_id` is set only when the person was signed in when the identity
 * was made, so that one account on several devices counts as one person. `last_used_at` is rounded to the day.
 * Unused identities are deleted after 90 days (cron), and with the account.
 */
export const waveParticipants = sqliteTable(
  'wave_participants',
  {
    id: id(),
    credentialHash: text('credential_hash').notNull(),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    lastUsedAt: integer('last_used_at').notNull(),
    revokedAt: integer('revoked_at'),
  },
  (t) => [uniqueIndex('wave_participants_credential_idx').on(t.credentialHash), index('wave_participants_user_idx').on(t.userId), index('wave_participants_used_idx').on(t.lastUsedAt)],
);
