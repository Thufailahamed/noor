/** Request contracts shared by the API, mobile app and admin app. */
import { isValidAyah } from '@noor/quran-content';
import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const password = z.string().min(10, 'Use at least 10 characters').max(128);

export const registerSchema = z.object({
  email,
  password,
  displayName: z.string().trim().min(1).max(60).optional(),
});
export const loginSchema = z.object({ email, password: z.string().min(1).max(128) });
export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(200) });
export const deleteAccountSchema = z.object({ password: z.string().min(1).max(128) });

const ayahShape = { surah: z.number().int(), ayah: z.number().int() };
const validAyah = (v: { surah: number; ayah: number }) => isValidAyah(v.surah, v.ayah);
const ayahMessage = { message: 'That ayah does not exist', path: ['ayah'] };

export const ayahRefSchema = z.object(ayahShape).refine(validAyah, ayahMessage);

export const collectionSchema = z.object({ name: z.string().trim().min(1).max(60) });

export const positionSchema = z
  .object({
    ...ayahShape,
    mushafPage: z.number().int().min(1).max(620).nullable().optional(),
    /** Device clock, epoch ms. The newest write wins across devices. */
    updatedAt: z.number().int().positive(),
  })
  .refine(validAyah, ayahMessage);

export const noteCreateSchema = z
  .object({ ...ayahShape, note: z.string().trim().min(1).max(5000), id: z.uuid().optional() })
  .refine(validAyah, ayahMessage);
export const noteUpdateSchema = z.object({ note: z.string().trim().min(1).max(5000) });

export const readingSessionSchema = z
  .object({
    /** Client generated so that an offline retry cannot create a duplicate. */
    id: z.uuid(),
    start: ayahRefSchema,
    end: ayahRefSchema,
    startedAt: z.number().int().positive(),
    endedAt: z.number().int().positive(),
  })
  .refine((v) => v.endedAt >= v.startedAt && v.endedAt - v.startedAt <= 86_400_000, {
    message: 'Invalid session duration',
    path: ['endedAt'],
  });

export const pageQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

// Circles

/** Letters and digits that cannot be misread for one another (no 0/O, 1/I/L). */
export const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const INVITE_LENGTH = 8;
export const CIRCLE_MEMBER_LIMIT = 60;
/** How many circles one account may be in at once. */
export const CIRCLE_MEMBERSHIP_LIMIT = 20;

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const circleName = z.string().trim().min(1).max(60);
const memberName = z.string().trim().min(1).max(40);

/** Accepts the code as typed or pasted: spaces and dashes removed, any case. */
export const inviteCodeSchema = z
  .string()
  .transform((v) => v.replace(/[\s-]/g, '').toUpperCase())
  .pipe(z.string().length(INVITE_LENGTH).regex(new RegExp(`^[${INVITE_ALPHABET}]+$`), 'That code is not valid'));

export const circleCreateSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('khatam'), name: circleName, displayName: memberName }),
  z
    .object({
      kind: z.literal('ramadan'),
      name: circleName,
      displayName: memberName,
      hijriYear: z.number().int().min(1440).max(1600),
      startDay: isoDay,
      endDay: isoDay,
    })
    .refine((v) => v.endDay >= v.startDay && Date.parse(v.endDay) - Date.parse(v.startDay) <= 30 * 86_400_000, {
      message: 'Ramadan is 29 or 30 days',
      path: ['endDay'],
    }),
]);

export const circleJoinSchema = z.object({ code: inviteCodeSchema, displayName: memberName });
export const circleRenameSchema = z.object({ name: circleName });
export const circleMemberNameSchema = z.object({ displayName: memberName });
/** The owner may give a juz to another member; otherwise it goes to the caller. */
export const circleClaimSchema = z.object({ memberId: z.uuid().optional() });
export const circleCheckinSchema = z.object({ day: isoDay });
export const juzParamSchema = z.coerce.number().int().min(1).max(30);

export type CircleCreateInput = z.infer<typeof circleCreateSchema>;

/**
 * Analytics events the app may send. Anything else is rejected, so a typo or a new event cannot quietly
 * start collecting something nobody reviewed. Add a name here, and to docs/ANALYTICS.md, before sending it.
 */
export const ANALYTICS_EVENTS = [
  'app_opened',
  'onboarding_completed',
  'reader_opened',
  'daily_goal_met',
  'audio_played',
  'tafsir_opened',
  'ai_explained',
  'bookmark_added',
  'reflection_saved',
  'ayah_shared',
  'hifz_added',
  'hifz_review_completed',
  'khatam_started',
  'khatam_completed',
  'milestone_reached',
  'notification_opened',
  'prayer_times_opened',
  'adhkar_opened',
  'account_created',
  'signed_in',
  'circle_created',
  'circle_joined',
  'circle_juz_completed',
  'ramadan_checked_in',
  'share_card_shared',
  'immersive_opened',
  'immersive_theme_applied',
  'immersive_journey_started',
  'immersive_journey_completed',
  'immersive_theme_downloaded',
] as const;
export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

/** Short codes only (modes, kinds, IDs of app features), never free text. */
const propValue = z.union([
  z.string().regex(/^[a-z0-9_.:-]{1,40}$/i, 'Use a short code, not free text'),
  z.number().finite(),
  z.boolean(),
]);

const DAY_MS = 86_400_000;

export const analyticsEventSchema = z.object({
  /** Client generated, so a retried batch is stored once. */
  id: z.uuid(),
  name: z.enum(ANALYTICS_EVENTS),
  props: z
    .record(z.string().regex(/^[a-z][a-zA-Z0-9]{0,30}$/), propValue)
    .refine((v) => Object.keys(v).length <= 8, 'At most 8 properties')
    .optional(),
  /** The device's local day. */
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  occurredAt: z.number().int().positive(),
});

export const analyticsBatchSchema = z
  .object({
    /** Random, made on the device; not linked to an account. */
    installId: z.uuid(),
    platform: z.enum(['ios', 'android', 'web']),
    appVersion: z.string().regex(/^[0-9A-Za-z.+-]{1,32}$/),
    language: z.string().regex(/^[a-z]{2,3}$/),
    events: z.array(analyticsEventSchema).min(1).max(50),
  })
  .superRefine((batch, ctx) => {
    // Queued offline events are kept a while; anything far older, or from the future, is a broken clock.
    const now = Date.now();
    batch.events.forEach((e, i) => {
      if (e.occurredAt < now - 30 * DAY_MS || e.occurredAt > now + DAY_MS) {
        ctx.addIssue({ code: 'custom', message: 'Event time is out of range', path: ['events', i, 'occurredAt'] });
      }
    });
  });

export type AnalyticsEvent = z.infer<typeof analyticsEventSchema>;
export type AnalyticsBatch = z.infer<typeof analyticsBatchSchema>;

export const PROGRESS_KINDS = ['hifz', 'plan', 'day', 'read', 'fast', 'milestone', 'goals', 'habit', 'habitdays'] as const;
export type ProgressKind = (typeof PROGRESS_KINDS)[number];

/** Largest stored value, as JSON. A khatam plan's read marks are about 1.6 KB. */
export const PROGRESS_DATA_MAX = 4096;

export const progressChangeSchema = z
  .object({
    kind: z.enum(PROGRESS_KINDS),
    key: z.string().regex(/^[A-Za-z0-9:_-]{1,64}$/),
    /** The new value; null deletes. */
    data: z.json().nullable(),
    /** The version this write replaces: 0 for a record the device has never seen. */
    base: z.number().int().min(0),
  })
  .refine((c) => c.data === null || JSON.stringify(c.data).length <= PROGRESS_DATA_MAX, {
    message: 'Value is too large',
    path: ['data'],
  });

export const progressPushSchema = z.object({ changes: z.array(progressChangeSchema).min(1).max(200) });

export const progressPullQuerySchema = z.object({
  since: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(1000).default(500),
});

export type ProgressChange = z.infer<typeof progressChangeSchema>;

/** A stored record as the API returns it. */
export interface ProgressRecord {
  kind: ProgressKind;
  key: string;
  data: unknown;
  version: number;
}

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type AyahRef = z.infer<typeof ayahRefSchema>;
export type PositionInput = z.infer<typeof positionSchema>;

export interface ApiErrorBody {
  error: { code: string; message: string; requestId: string; details?: { path: string; message: string }[] };
}

export interface SessionTokens {
  accessToken: string;
  accessExpiresAt: number;
  refreshToken: string;
  refreshExpiresAt: number;
}

export * from './wave-presence';
